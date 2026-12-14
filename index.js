import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import NativeDashXReactNative from './src/NativeDashXReactNative';
import { createTouchCapture, DashXNoCapture } from './src/touchCapture';

function getLinkingError() {
  return (
    `The package 'dashx-react-native' doesn't seem to be linked. Make sure: \n\n` +
    Platform.select({ ios: "- You have run 'pod install'\n", default: '' }) +
    '- You rebuilt the app after installing the package\n' +
    '- You are not using Expo Go\n'
  );
}

let _nativeDashX = null;
function getNativeDashX() {
  if (!_nativeDashX) {
    const nativeModule =
      NativeDashXReactNative || NativeModules.DashXReactNative;
    _nativeDashX = nativeModule
      ? nativeModule
      : new Proxy(
          {},
          {
            get() {
              throw new Error(getLinkingError());
            },
          }
        );
  }
  return _nativeDashX;
}

let _onMessageReceivedDeprecationWarned = false;

let _configured = false;
let _destination = null;
let _currentScreen = null;

let _eventEmitter = null;
let _notificationClickListenerCount = 0;
// The emitter's count covers every copy of this module in the bundle; the
// local count is the fallback for an emitter without `listenerCount`.
function notificationClickListenerCount(emitter) {
  return typeof emitter.listenerCount === 'function'
    ? emitter.listenerCount('notificationClicked')
    : _notificationClickListenerCount;
}

function signalNotificationClickListenerReady(ready) {
  const native = getNativeDashX();
  if (typeof native.setNotificationClickListenerReady === 'function') {
    native.setNotificationClickListenerReady(ready);
  }
}

function getEventEmitter() {
  if (!_eventEmitter) {
    _eventEmitter = new NativeEventEmitter(getNativeDashX());
  }
  return _eventEmitter;
}

// Mirrors DashX: keys are 1 to 255 characters once trimmed, a dismissal delay is 1 to 14400
// seconds (four hours, as long as iOS keeps an ended activity), and a dismissal hold is 1 to
// 2592000 seconds (30 days).
const MAX_NOTIFICATION_KEY_LENGTH = 255;
const MAX_DISMISS_AFTER_SECONDS = 14400;
const DISMISS_POLICY_KINDS = ['DEFAULT', 'IMMEDIATE', 'AFTER_SECONDS'];
const MAX_DISMISSAL_HOLD_SECONDS = 2592000;
const DISMISSAL_SCOPES = ['RUN', 'KEY'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Returns the key trimmed, as DashX stores it, so the card on the device carries the same one. */
function requireNotificationKey(method, notificationKey) {
  const trimmed =
    typeof notificationKey === 'string' ? notificationKey.trim() : '';
  if (!trimmed || trimmed.length > MAX_NOTIFICATION_KEY_LENGTH) {
    throw new Error(
      `DashX.${method}: notificationKey must be a string of 1 to ${MAX_NOTIFICATION_KEY_LENGTH} characters`
    );
  }
  return trimmed;
}

function requireState(method, state) {
  if (!isPlainObject(state)) {
    throw new Error(`DashX.${method}: state must be an object`);
  }
  requireFiniteNumbers(method, 'state', state);
}

// NaN and Infinity have no JSON form: iOS cannot serialize them and DashX cannot store them.
function requireFiniteNumbers(method, name, value) {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(
      `DashX.${method}: ${name} must hold only finite numbers, not ${value}`
    );
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      requireFiniteNumbers(method, `${name}.${key}`, nested);
    }
  }
}

function checkedDismissPolicy(dismissPolicy) {
  const kind = isPlainObject(dismissPolicy) ? dismissPolicy.kind : undefined;
  if (!DISMISS_POLICY_KINDS.includes(kind)) {
    throw new Error(
      `DashX.endLiveNotification: dismissPolicy.kind must be one of ${DISMISS_POLICY_KINDS.join(
        ', '
      )}`
    );
  }
  const { afterSeconds } = dismissPolicy;
  if (kind === 'AFTER_SECONDS') {
    if (
      !Number.isInteger(afterSeconds) ||
      afterSeconds < 1 ||
      afterSeconds > MAX_DISMISS_AFTER_SECONDS
    ) {
      throw new Error(
        `DashX.endLiveNotification: dismissPolicy.afterSeconds must be a whole number from 1 to ${MAX_DISMISS_AFTER_SECONDS}`
      );
    }
    return { kind, afterSeconds };
  }
  if (afterSeconds != null) {
    throw new Error(
      'DashX.endLiveNotification: dismissPolicy.afterSeconds applies only to AFTER_SECONDS'
    );
  }
  return { kind };
}

function checkedLiveNotificationOptions(options) {
  if (!isPlainObject(options)) {
    throw new Error('DashX.startLiveNotification: options must be an object');
  }
  const dismissalScope = options.dismissalScope ?? 'RUN';
  if (!DISMISSAL_SCOPES.includes(dismissalScope)) {
    throw new Error(
      `DashX.startLiveNotification: options.dismissalScope must be one of ${DISMISSAL_SCOPES.join(
        ', '
      )}`
    );
  }
  const { dismissalHoldSeconds } = options;
  if (dismissalHoldSeconds == null) return { dismissalScope };
  if (dismissalScope !== 'KEY') {
    throw new Error(
      'DashX.startLiveNotification: options.dismissalHoldSeconds applies only to the KEY dismissal scope'
    );
  }
  if (
    !Number.isInteger(dismissalHoldSeconds) ||
    dismissalHoldSeconds < 1 ||
    dismissalHoldSeconds > MAX_DISMISSAL_HOLD_SECONDS
  ) {
    throw new Error(
      `DashX.startLiveNotification: options.dismissalHoldSeconds must be a whole number from 1 to ${MAX_DISMISSAL_HOLD_SECONDS}`
    );
  }
  return { dismissalScope, dismissalHoldSeconds };
}

const DashX = {
  configure(options) {
    if (!options || typeof options !== 'object') {
      throw new Error('DashX.configure: options must be an object');
    }
    if (!options.publicKey || typeof options.publicKey !== 'string') {
      throw new Error(
        'DashX.configure: publicKey is required and must be a string'
      );
    }
    const result = getNativeDashX().configure(options);
    const destination = JSON.stringify([
      options.publicKey,
      options.targetEnvironment ?? null,
      options.baseURI ?? null,
    ]);
    if (destination !== _destination) _currentScreen = null;
    _destination = destination;
    _configured = true;
    return result;
  },

  identify(options) {
    if (!options || typeof options !== 'object') {
      throw new Error('DashX.identify: options must be an object');
    }
    return getNativeDashX().identify(options);
  },

  setIdentity(uid, token) {
    // Both uid and token are nullable passthroughs to the native SDK. Only
    // validate TYPE here — the native side decides semantics. `undefined` is
    // normalized to `null` because the RN bridge can't carry undefined.
    if (uid !== null && uid !== undefined && typeof uid !== 'string') {
      throw new Error('DashX.setIdentity: uid must be a string or null');
    }
    if (token !== null && token !== undefined && typeof token !== 'string') {
      throw new Error('DashX.setIdentity: token must be a string or null');
    }
    return getNativeDashX().setIdentity(uid ?? null, token ?? null);
  },

  reset() {
    return getNativeDashX().reset();
  },

  track(event, data) {
    if (!event || typeof event !== 'string') {
      throw new Error('DashX.track: event is required and must be a string');
    }
    return getNativeDashX().track(event, data || null);
  },

  screen(screenName, data) {
    if (!screenName || typeof screenName !== 'string') {
      throw new Error(
        'DashX.screen: screenName is required and must be a string'
      );
    }
    const result = getNativeDashX().screen(screenName, data || null);
    _currentScreen = screenName;
    return result;
  },

  setCampaign(campaign) {
    if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign)) {
      throw new Error('DashX.setCampaign: campaign must be an object');
    }
    // Only string values cross the bridge; anything else counts as absent.
    const values = {};
    for (const key of ['source', 'medium', 'name', 'term', 'content']) {
      if (typeof campaign[key] === 'string') values[key] = campaign[key];
    }
    return getNativeDashX().setCampaign(values);
  },

  setCampaignFromUrl(url) {
    if (!url || typeof url !== 'string') {
      throw new Error(
        'DashX.setCampaignFromUrl: url is required and must be a string'
      );
    }
    return getNativeDashX().setCampaignFromUrl(url);
  },

  clearCampaign() {
    return getNativeDashX().clearCampaign();
  },

  fetchRecord(urn, options = {}) {
    if (!urn || typeof urn !== 'string') {
      throw new Error(
        'DashX.fetchRecord: urn is required and must be a string (e.g. "article/123")'
      );
    }
    if (options !== null && typeof options !== 'object') {
      throw new Error('DashX.fetchRecord: options must be an object');
    }
    return getNativeDashX().fetchRecord(urn, options || null);
  },

  searchRecords(resource, options = {}) {
    if (!resource || typeof resource !== 'string') {
      throw new Error(
        'DashX.searchRecords: resource is required and must be a string'
      );
    }
    if (options !== null && typeof options !== 'object') {
      throw new Error('DashX.searchRecords: options must be an object');
    }
    return getNativeDashX().searchRecords(resource, options || null);
  },

  fetchStoredPreferences() {
    return getNativeDashX().fetchStoredPreferences();
  },

  saveStoredPreferences(preferenceData) {
    if (!preferenceData || typeof preferenceData !== 'object') {
      throw new Error(
        'DashX.saveStoredPreferences: preferenceData is required and must be an object'
      );
    }
    return getNativeDashX().saveStoredPreferences(preferenceData);
  },

  subscribe() {
    return getNativeDashX().subscribe();
  },

  unsubscribe() {
    return getNativeDashX().unsubscribe();
  },

  setLogLevel(level) {
    if (typeof level !== 'number') {
      throw new Error('DashX.setLogLevel: level must be a number');
    }
    return getNativeDashX().setLogLevel(level);
  },

  onPushNotificationReceived(callback) {
    if (typeof callback !== 'function') {
      throw new Error(
        'DashX.onPushNotificationReceived: callback must be a function'
      );
    }
    return getEventEmitter().addListener('messageReceived', callback);
  },

  onMessageReceived(callback) {
    if (!_onMessageReceivedDeprecationWarned) {
      console.warn(
        'DashX.onMessageReceived is deprecated and will be removed in the next major version. Use DashX.onPushNotificationReceived instead.'
      );
      _onMessageReceivedDeprecationWarned = true;
    }
    return DashX.onPushNotificationReceived(callback);
  },

  uploadAsset(filePath, resource, attribute) {
    if (!filePath || typeof filePath !== 'string') {
      throw new Error('DashX.uploadAsset: filePath must be a string');
    }
    if (!resource || typeof resource !== 'string') {
      throw new Error('DashX.uploadAsset: resource must be a string');
    }
    if (!attribute || typeof attribute !== 'string') {
      throw new Error('DashX.uploadAsset: attribute must be a string');
    }
    return getNativeDashX().uploadAsset(filePath, resource, attribute);
  },

  fetchAsset(assetId) {
    if (!assetId || typeof assetId !== 'string') {
      throw new Error('DashX.fetchAsset: assetId must be a string');
    }
    return getNativeDashX().fetchAsset(assetId);
  },

  enableLifecycleTracking() {
    return getNativeDashX().enableLifecycleTracking();
  },

  trackNavigation(navigationRef) {
    if (!navigationRef || typeof navigationRef !== 'object') {
      throw new Error(
        'DashX.trackNavigation: navigationRef must be a NavigationContainer ref'
      );
    }

    // A ref from createNavigationContainerRef / useNavigationContainerRef
    // queues listeners until the container mounts; a plain useRef does not.
    const navigation =
      typeof navigationRef.addListener === 'function'
        ? navigationRef
        : navigationRef.current;

    if (!navigation) {
      console.warn(
        'DashX.trackNavigation: navigationRef.current is null. Call it from NavigationContainer onReady, or pass a ref from useNavigationContainerRef().'
      );
      return () => {};
    }
    if (
      typeof navigation.addListener !== 'function' ||
      typeof navigation.getCurrentRoute !== 'function'
    ) {
      throw new Error(
        'DashX.trackNavigation: navigationRef must be a NavigationContainer ref'
      );
    }

    let lastRouteId = null;
    let active = true;

    const trackCurrentRoute = () => {
      if (!active) return;
      // getCurrentRoute() logs an error on a container ref that is not ready.
      if (typeof navigation.isReady === 'function' && !navigation.isReady()) {
        return;
      }
      const route = navigation.getCurrentRoute();
      const routeName = route && route.name;
      if (!routeName) return;
      // By key, so pushing a second instance of a screen (or going back to the
      // first) is a new view; params changes keep the key and are not.
      const routeId = route.key || routeName;
      if (routeId === lastRouteId) return;
      lastRouteId = routeId;
      DashX.screen(routeName);
    };

    const removeListener = navigation.addListener('state', trackCurrentRoute);
    trackCurrentRoute();

    return () => {
      active = false;
      if (typeof removeListener === 'function') removeListener();
    };
  },

  enableAdTracking() {
    if (Platform.OS !== 'ios') return;
    return getNativeDashX().enableAdTracking();
  },

  processURL(url, options = {}) {
    if (Platform.OS !== 'ios') return;
    if (!url || typeof url !== 'string') {
      throw new Error('DashX.processURL: url is required and must be a string');
    }
    return getNativeDashX().processURL(
      url,
      options.source || null,
      options.forwardToLinkHandler !== false
    );
  },

  trackNotificationNavigation(action, notificationId) {
    if (Platform.OS !== 'ios') return;
    if (action != null && typeof action !== 'object') {
      throw new Error(
        'DashX.trackNotificationNavigation: action must be an object or null'
      );
    }
    return getNativeDashX().trackNotificationNavigation(
      action || null,
      notificationId || null
    );
  },

  requestNotificationPermission(options) {
    const fallbackToSettings = Boolean(options && options.fallbackToSettings);
    return getNativeDashX().requestNotificationPermission(fallbackToSettings);
  },

  getNotificationPermissionStatus() {
    return getNativeDashX().getNotificationPermissionStatus();
  },

  setupLiveNotifications() {
    return getNativeDashX().setupLiveNotifications();
  },

  startLiveNotification(
    notificationKey,
    attributes,
    state,
    notificationType,
    options
  ) {
    const key = requireNotificationKey(
      'startLiveNotification',
      notificationKey
    );
    if (attributes != null && !isPlainObject(attributes)) {
      throw new Error(
        'DashX.startLiveNotification: attributes must be an object'
      );
    }
    if (attributes != null) {
      requireFiniteNumbers('startLiveNotification', 'attributes', attributes);
    }
    requireState('startLiveNotification', state);
    let type = null;
    if (notificationType != null) {
      type =
        typeof notificationType === 'string' ? notificationType.trim() : '';
      if (!type || type.length > MAX_NOTIFICATION_KEY_LENGTH) {
        throw new Error(
          `DashX.startLiveNotification: notificationType must be a string of 1 to ${MAX_NOTIFICATION_KEY_LENGTH} characters`
        );
      }
    }
    const checkedOptions =
      options == null ? null : checkedLiveNotificationOptions(options);
    // Android shows no Live Notification before configure() and reports nothing; iOS shows the card and
    // reports it once configured.
    if (Platform.OS === 'android' && !_configured) {
      return Promise.reject(
        new Error(
          'DashX.startLiveNotification: call DashX.configure() first; Android shows no Live Notification before it'
        )
      );
    }
    return getNativeDashX().startLiveNotification(
      key,
      attributes || {},
      state,
      type,
      checkedOptions
    );
  },

  isLiveNotificationDismissed(notificationKey) {
    const key = requireNotificationKey(
      'isLiveNotificationDismissed',
      notificationKey
    );
    return getNativeDashX().isLiveNotificationDismissed(key);
  },

  updateLiveNotification(notificationKey, state) {
    const key = requireNotificationKey(
      'updateLiveNotification',
      notificationKey
    );
    requireState('updateLiveNotification', state);
    return getNativeDashX().updateLiveNotification(key, state);
  },

  endLiveNotification(notificationKey, state, dismissPolicy) {
    const key = requireNotificationKey('endLiveNotification', notificationKey);
    if (state != null) requireState('endLiveNotification', state);
    return getNativeDashX().endLiveNotification(
      key,
      state ?? null,
      dismissPolicy == null ? null : checkedDismissPolicy(dismissPolicy)
    );
  },

  canPostPromotedNotifications() {
    if (Platform.OS !== 'android') return Promise.resolve(false);
    return getNativeDashX().canPostPromotedNotifications();
  },

  openPromotedNotificationSettings() {
    if (Platform.OS !== 'android') return Promise.resolve();
    return getNativeDashX().openPromotedNotificationSettings();
  },

  onLiveNotificationDismissed(callback) {
    if (typeof callback !== 'function') {
      throw new Error(
        'DashX.onLiveNotificationDismissed: callback must be a function'
      );
    }
    return getEventEmitter().addListener('liveNotificationDismissed', callback);
  },

  onLinkReceived(callback) {
    if (typeof callback !== 'function') {
      throw new Error('DashX.onLinkReceived: callback must be a function');
    }
    return getEventEmitter().addListener('linkReceived', callback);
  },

  onNotificationClicked(callback) {
    if (typeof callback !== 'function') {
      throw new Error(
        'DashX.onNotificationClicked: callback must be a function'
      );
    }
    const emitter = getEventEmitter();
    // Native treats a listener added before any explicit signal as ready, for
    // older bundles. Signalling first keeps it buffering until the callback
    // below is registered.
    if (notificationClickListenerCount(emitter) === 0) {
      signalNotificationClickListenerReady(false);
    }
    const subscription = emitter.addListener('notificationClicked', callback);
    _notificationClickListenerCount += 1;
    try {
      signalNotificationClickListenerReady(true);
    } catch (error) {
      _notificationClickListenerCount -= 1;
      subscription.remove();
      throw error;
    }

    let removed = false;
    return {
      remove() {
        if (removed) return;
        removed = true;
        // Counted before this listener is removed, so the last one sees 1.
        const isLast = notificationClickListenerCount(emitter) <= 1;
        _notificationClickListenerCount = Math.max(
          0,
          _notificationClickListenerCount - 1
        );
        try {
          if (isLast) signalNotificationClickListenerReady(false);
        } finally {
          subscription.remove();
        }
      },
    };
  },
};

export const DashXTouchCapture = createTouchCapture({
  isEnabled: () => _configured,
  currentScreen: () => _currentScreen,
  track: (event, data) => DashX.track(event, data),
});

export { DashXNoCapture };

export default DashX;

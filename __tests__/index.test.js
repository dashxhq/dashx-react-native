const mockNativeModule = {
  configure: jest.fn(),
  identify: jest.fn(),
  setIdentity: jest.fn(),
  reset: jest.fn(),
  track: jest.fn(),
  screen: jest.fn(),
  setCampaign: jest.fn(),
  setCampaignFromUrl: jest.fn(),
  clearCampaign: jest.fn(),
  fetchRecord: jest.fn(),
  searchRecords: jest.fn(),
  fetchStoredPreferences: jest.fn(),
  saveStoredPreferences: jest.fn(),
  subscribe: jest.fn(),
  unsubscribe: jest.fn(),
  setLogLevel: jest.fn(),
  uploadAsset: jest.fn(),
  fetchAsset: jest.fn(),
  enableLifecycleTracking: jest.fn(),
  enableAdTracking: jest.fn(),
  processURL: jest.fn(),
  trackNotificationNavigation: jest.fn(),
  requestNotificationPermission: jest.fn(),
  getNotificationPermissionStatus: jest.fn(),
  setNotificationClickListenerReady: jest.fn(),
  setupLiveNotifications: jest.fn(),
  startLiveNotification: jest.fn(),
  isLiveNotificationDismissed: jest.fn(),
  updateLiveNotification: jest.fn(),
  endLiveNotification: jest.fn(),
  canPostPromotedNotifications: jest.fn(),
  openPromotedNotificationSettings: jest.fn(),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};

const mockAddListener = jest.fn(() => ({ remove: jest.fn() }));
let mockListenerCount;

jest.mock('react-native', () => ({
  NativeModules: {
    DashXReactNative: mockNativeModule,
  },
  NativeEventEmitter: jest.fn().mockImplementation(() => ({
    addListener: mockAddListener,
    get listenerCount() {
      return mockListenerCount;
    },
  })),
  Platform: {
    OS: 'ios',
    select: jest.fn((obj) => obj.default || ''),
  },
  TurboModuleRegistry: {
    get: jest.fn(() => mockNativeModule),
    getEnforcing: jest.fn(() => mockNativeModule),
  },
}));

jest.mock('../src/NativeDashXReactNative', () => ({
  __esModule: true,
  default: mockNativeModule,
}));

const DashX = require('../index').default;

beforeEach(() => {
  jest.clearAllMocks();
});

// --- configure ---

describe('configure', () => {
  it('calls native configure with options', () => {
    DashX.configure({ publicKey: 'pk_test' });
    expect(mockNativeModule.configure).toHaveBeenCalledWith({
      publicKey: 'pk_test',
    });
  });

  it('throws if options is not an object', () => {
    expect(() => DashX.configure(null)).toThrow('options must be an object');
    expect(() => DashX.configure('string')).toThrow(
      'options must be an object'
    );
  });

  it('throws if publicKey is missing', () => {
    expect(() => DashX.configure({})).toThrow('publicKey is required');
  });

  it('throws if publicKey is not a string', () => {
    expect(() => DashX.configure({ publicKey: 123 })).toThrow(
      'publicKey is required and must be a string'
    );
  });
});

// --- identify ---

describe('identify', () => {
  it('calls native identify with options', () => {
    DashX.identify({ email: 'test@example.com' });
    expect(mockNativeModule.identify).toHaveBeenCalledWith({
      email: 'test@example.com',
    });
  });

  it('throws if options is not an object', () => {
    expect(() => DashX.identify(null)).toThrow('options must be an object');
  });
});

// --- setIdentity ---

describe('setIdentity', () => {
  it('calls native setIdentity with uid and token', () => {
    DashX.setIdentity('user-1', 'token-abc');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith(
      'user-1',
      'token-abc'
    );
  });

  it('passes null uid through to native', () => {
    DashX.setIdentity(null, 'token');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith(null, 'token');
  });

  it('normalizes undefined uid to null', () => {
    DashX.setIdentity(undefined, 'token');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith(null, 'token');
  });

  it('passes empty-string uid through to native without coercing to null', () => {
    DashX.setIdentity('', 'token');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith('', 'token');
  });

  it('throws if uid is not a string or null', () => {
    expect(() => DashX.setIdentity(42, 'token')).toThrow(
      'uid must be a string or null'
    );
  });

  it('passes null token through to native', () => {
    DashX.setIdentity('uid', null);
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith('uid', null);
  });

  it('passes empty-string token through to native without coercing to null', () => {
    DashX.setIdentity('uid', '');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith('uid', '');
  });

  it('passes undefined token as null to native', () => {
    DashX.setIdentity('uid');
    expect(mockNativeModule.setIdentity).toHaveBeenCalledWith('uid', null);
  });

  it('throws if token is not a string or null', () => {
    expect(() => DashX.setIdentity('uid', 42)).toThrow(
      'token must be a string or null'
    );
  });
});

// --- reset ---

describe('reset', () => {
  it('calls native reset', () => {
    DashX.reset();
    expect(mockNativeModule.reset).toHaveBeenCalled();
  });
});

// --- track ---

describe('track', () => {
  it('calls native track with event and data', () => {
    DashX.track('purchase', { amount: 100 });
    expect(mockNativeModule.track).toHaveBeenCalledWith('purchase', {
      amount: 100,
    });
  });

  it('calls native track with null data when omitted', () => {
    DashX.track('page_view');
    expect(mockNativeModule.track).toHaveBeenCalledWith('page_view', null);
  });

  it('throws if event is missing', () => {
    expect(() => DashX.track(null)).toThrow('event is required');
  });

  it('throws if event is not a string', () => {
    expect(() => DashX.track(42)).toThrow(
      'event is required and must be a string'
    );
  });
});

// --- screen ---

describe('screen', () => {
  it('calls native screen with name and data', () => {
    DashX.screen('Home', { section: 'top' });
    expect(mockNativeModule.screen).toHaveBeenCalledWith('Home', {
      section: 'top',
    });
  });

  it('calls native screen with null data when omitted', () => {
    DashX.screen('Settings');
    expect(mockNativeModule.screen).toHaveBeenCalledWith('Settings', null);
  });

  it('throws if screenName is missing', () => {
    expect(() => DashX.screen(null)).toThrow('screenName is required');
  });
});

// --- campaign ---

describe('campaign', () => {
  it('forwards every string campaign field to native setCampaign', () => {
    const campaign = {
      source: 'newsletter',
      medium: 'email',
      name: 'spring',
      term: 'shoes',
      content: 'banner',
    };
    DashX.setCampaign(campaign);
    expect(mockNativeModule.setCampaign).toHaveBeenCalledWith(campaign);
  });

  it('drops non-string and unknown campaign fields', () => {
    DashX.setCampaign({
      source: 'newsletter',
      name: 'spring',
      medium: null,
      term: 3,
      extra: 'x',
    });
    expect(mockNativeModule.setCampaign).toHaveBeenCalledWith({
      source: 'newsletter',
      name: 'spring',
    });
  });

  it('throws if campaign is not a plain object', () => {
    expect(() => DashX.setCampaign(null)).toThrow('campaign must be an object');
    expect(() => DashX.setCampaign('spring')).toThrow(
      'campaign must be an object'
    );
    expect(() => DashX.setCampaign([])).toThrow('campaign must be an object');
    expect(mockNativeModule.setCampaign).not.toHaveBeenCalled();
  });

  it('forwards URLs and clears through native', () => {
    DashX.setCampaignFromUrl('myapp://home?utm_source=ads');
    DashX.clearCampaign();
    expect(mockNativeModule.setCampaignFromUrl).toHaveBeenCalledWith(
      'myapp://home?utm_source=ads'
    );
    expect(mockNativeModule.clearCampaign).toHaveBeenCalled();
  });

  it('throws if url is missing or not a string', () => {
    for (const url of ['', null, undefined, 42, {}]) {
      expect(() => DashX.setCampaignFromUrl(url)).toThrow(
        'url is required and must be a string'
      );
    }
    expect(mockNativeModule.setCampaignFromUrl).not.toHaveBeenCalled();
  });

  it('calls native on Android as well as iOS', () => {
    const { Platform } = require('react-native');
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      DashX.setCampaign({ source: 'ads' });
      DashX.setCampaignFromUrl('myapp://home?utm_source=ads');
      DashX.clearCampaign();
    } finally {
      Platform.OS = os;
    }
    expect(mockNativeModule.setCampaign).toHaveBeenCalledWith({
      source: 'ads',
    });
    expect(mockNativeModule.setCampaignFromUrl).toHaveBeenCalled();
    expect(mockNativeModule.clearCampaign).toHaveBeenCalled();
  });
});

// --- fetchRecord ---

describe('fetchRecord', () => {
  it('calls native fetchRecord with urn and options', () => {
    mockNativeModule.fetchRecord.mockResolvedValue({ id: '123' });
    const result = DashX.fetchRecord('article/123', { preview: true });
    expect(mockNativeModule.fetchRecord).toHaveBeenCalledWith('article/123', {
      preview: true,
    });
    return expect(result).resolves.toEqual({ id: '123' });
  });

  it('calls native fetchRecord with empty options when omitted', () => {
    mockNativeModule.fetchRecord.mockResolvedValue({});
    DashX.fetchRecord('article/456');
    expect(mockNativeModule.fetchRecord).toHaveBeenCalledWith(
      'article/456',
      {}
    );
  });

  it('throws if urn is missing', () => {
    expect(() => DashX.fetchRecord(null)).toThrow('urn is required');
  });
});

// --- searchRecords ---

describe('searchRecords', () => {
  it('calls native searchRecords with resource and options', () => {
    mockNativeModule.searchRecords.mockResolvedValue([{ id: '1' }]);
    const result = DashX.searchRecords('articles', { limit: 10 });
    expect(mockNativeModule.searchRecords).toHaveBeenCalledWith('articles', {
      limit: 10,
    });
    return expect(result).resolves.toEqual([{ id: '1' }]);
  });

  it('throws if resource is missing', () => {
    expect(() => DashX.searchRecords(null)).toThrow('resource is required');
  });
});

// --- fetchStoredPreferences ---

describe('fetchStoredPreferences', () => {
  it('calls native fetchStoredPreferences', () => {
    mockNativeModule.fetchStoredPreferences.mockResolvedValue({
      email: true,
    });
    const result = DashX.fetchStoredPreferences();
    expect(mockNativeModule.fetchStoredPreferences).toHaveBeenCalled();
    return expect(result).resolves.toEqual({ email: true });
  });
});

// --- saveStoredPreferences ---

describe('saveStoredPreferences', () => {
  it('calls native saveStoredPreferences with data', () => {
    mockNativeModule.saveStoredPreferences.mockResolvedValue({ success: true });
    const result = DashX.saveStoredPreferences({ email: false });
    expect(mockNativeModule.saveStoredPreferences).toHaveBeenCalledWith({
      email: false,
    });
    return expect(result).resolves.toEqual({ success: true });
  });

  it('throws if preferenceData is not an object', () => {
    expect(() => DashX.saveStoredPreferences(null)).toThrow(
      'preferenceData is required'
    );
  });
});

// --- subscribe / unsubscribe ---

describe('subscribe', () => {
  it('calls native subscribe', () => {
    DashX.subscribe();
    expect(mockNativeModule.subscribe).toHaveBeenCalled();
  });
});

describe('unsubscribe', () => {
  it('calls native unsubscribe and forwards the resolved success payload', async () => {
    mockNativeModule.unsubscribe.mockResolvedValue({ success: true });
    const result = await DashX.unsubscribe();
    expect(mockNativeModule.unsubscribe).toHaveBeenCalled();
    expect(result).toEqual({ success: true });
  });

  it('forwards `success: false` (the no-matching-contact non-error outcome)', async () => {
    mockNativeModule.unsubscribe.mockResolvedValue({ success: false });
    const result = await DashX.unsubscribe();
    expect(result).toEqual({ success: false });
  });

  it('propagates the native rejection to the caller', async () => {
    mockNativeModule.unsubscribe.mockRejectedValue(new Error('EUNSPECIFIED'));
    await expect(DashX.unsubscribe()).rejects.toThrow('EUNSPECIFIED');
  });
});

// --- setLogLevel ---

describe('setLogLevel', () => {
  it('calls native setLogLevel with level', () => {
    DashX.setLogLevel(2);
    expect(mockNativeModule.setLogLevel).toHaveBeenCalledWith(2);
  });

  it('throws if level is not a number', () => {
    expect(() => DashX.setLogLevel('debug')).toThrow('level must be a number');
  });
});

// --- onPushNotificationReceived ---

describe('onPushNotificationReceived', () => {
  it('throws if callback is not a function', () => {
    expect(() => DashX.onPushNotificationReceived('not a function')).toThrow(
      'callback must be a function'
    );
  });

  it('registers a listener for messageReceived events', () => {
    const callback = jest.fn();
    const subscription = DashX.onPushNotificationReceived(callback);
    expect(mockAddListener).toHaveBeenCalledWith('messageReceived', callback);
    expect(subscription).toBeDefined();
  });
});

// --- onMessageReceived (deprecated alias) ---

describe('onMessageReceived (deprecated)', () => {
  let warnSpy;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('registers a listener and emits a deprecation warning on first call', () => {
    const callback = jest.fn();
    const subscription = DashX.onMessageReceived(callback);
    expect(mockAddListener).toHaveBeenCalledWith('messageReceived', callback);
    expect(subscription).toBeDefined();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('onMessageReceived is deprecated')
    );
  });

  it('warns only once across repeated calls', () => {
    warnSpy.mockClear();
    DashX.onMessageReceived(jest.fn());
    DashX.onMessageReceived(jest.fn());
    DashX.onMessageReceived(jest.fn());
    // The first call across the whole test run already consumed the one-shot
    // warning (from the previous test). No new warnings should fire.
    expect(warnSpy).not.toHaveBeenCalled();
  });
});

// --- uploadAsset ---

describe('uploadAsset', () => {
  it('calls native uploadAsset with filePath, resource, attribute', () => {
    mockNativeModule.uploadAsset.mockResolvedValue({ status: 'ready' });
    const result = DashX.uploadAsset('/path/to/file.jpg', 'products', 'image');
    expect(mockNativeModule.uploadAsset).toHaveBeenCalledWith(
      '/path/to/file.jpg',
      'products',
      'image'
    );
    return expect(result).resolves.toEqual({ status: 'ready' });
  });

  it('throws if filePath is missing', () => {
    expect(() => DashX.uploadAsset(null, 'r', 'a')).toThrow(
      'filePath must be a string'
    );
  });

  it('throws if resource is missing', () => {
    expect(() => DashX.uploadAsset('/path', null, 'a')).toThrow(
      'resource must be a string'
    );
  });

  it('throws if attribute is missing', () => {
    expect(() => DashX.uploadAsset('/path', 'r', null)).toThrow(
      'attribute must be a string'
    );
  });
});

// --- fetchAsset ---

describe('fetchAsset', () => {
  it('calls native fetchAsset with assetId', () => {
    mockNativeModule.fetchAsset.mockResolvedValue({ status: 'ready' });
    const result = DashX.fetchAsset('asset-123');
    expect(mockNativeModule.fetchAsset).toHaveBeenCalledWith('asset-123');
    return expect(result).resolves.toEqual({ status: 'ready' });
  });

  it('throws if assetId is missing', () => {
    expect(() => DashX.fetchAsset(null)).toThrow('assetId must be a string');
  });
});

// --- processURL ---

describe('processURL', () => {
  it('calls native processURL with defaults', () => {
    DashX.processURL('https://example.com/path');
    expect(mockNativeModule.processURL).toHaveBeenCalledWith(
      'https://example.com/path',
      null,
      true
    );
  });

  it('passes source option', () => {
    DashX.processURL('https://example.com', { source: 'universal_link' });
    expect(mockNativeModule.processURL).toHaveBeenCalledWith(
      'https://example.com',
      'universal_link',
      true
    );
  });

  it('passes forwardToLinkHandler as false', () => {
    DashX.processURL('https://example.com', { forwardToLinkHandler: false });
    expect(mockNativeModule.processURL).toHaveBeenCalledWith(
      'https://example.com',
      null,
      false
    );
  });

  it('throws if url is missing', () => {
    expect(() => DashX.processURL(null)).toThrow('url is required');
  });

  it('throws if url is not a string', () => {
    expect(() => DashX.processURL(123)).toThrow(
      'url is required and must be a string'
    );
  });

  it('no-ops on Android', () => {
    const { Platform } = require('react-native');
    Platform.OS = 'android';
    DashX.processURL('https://example.com');
    expect(mockNativeModule.processURL).not.toHaveBeenCalled();
    Platform.OS = 'ios';
  });
});

// --- trackNotificationNavigation ---

describe('trackNotificationNavigation', () => {
  it('calls native with deepLink action', () => {
    DashX.trackNotificationNavigation(
      { type: 'deepLink', url: 'https://example.com' },
      'notif-1'
    );
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      { type: 'deepLink', url: 'https://example.com' },
      'notif-1'
    );
  });

  it('calls native with screen action', () => {
    DashX.trackNotificationNavigation(
      { type: 'screen', name: 'Home', data: { ref: 'banner' } },
      'notif-2'
    );
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      { type: 'screen', name: 'Home', data: { ref: 'banner' } },
      'notif-2'
    );
  });

  it('calls native with richLanding action', () => {
    DashX.trackNotificationNavigation(
      { type: 'richLanding', url: 'https://promo.example.com' },
      'notif-3'
    );
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      { type: 'richLanding', url: 'https://promo.example.com' },
      'notif-3'
    );
  });

  it('calls native with clickAction action', () => {
    DashX.trackNotificationNavigation(
      { type: 'clickAction', action: 'OPEN_SETTINGS' },
      'notif-4'
    );
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      { type: 'clickAction', action: 'OPEN_SETTINGS' },
      'notif-4'
    );
  });

  it('calls native with null action when omitted', () => {
    DashX.trackNotificationNavigation(null, 'notif-5');
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      null,
      'notif-5'
    );
  });

  it('calls native with null for both when both omitted', () => {
    DashX.trackNotificationNavigation();
    expect(mockNativeModule.trackNotificationNavigation).toHaveBeenCalledWith(
      null,
      null
    );
  });

  it('throws if action is not an object', () => {
    expect(() => DashX.trackNotificationNavigation('bad')).toThrow(
      'action must be an object or null'
    );
  });

  it('no-ops on Android', () => {
    const { Platform } = require('react-native');
    Platform.OS = 'android';
    DashX.trackNotificationNavigation({
      type: 'deepLink',
      url: 'https://example.com',
    });
    expect(mockNativeModule.trackNotificationNavigation).not.toHaveBeenCalled();
    Platform.OS = 'ios';
  });
});

// --- requestNotificationPermission / getNotificationPermissionStatus ---

describe('requestNotificationPermission', () => {
  it('calls native requestNotificationPermission', () => {
    mockNativeModule.requestNotificationPermission.mockResolvedValue(2);
    const result = DashX.requestNotificationPermission();
    expect(mockNativeModule.requestNotificationPermission).toHaveBeenCalled();
    return expect(result).resolves.toBe(2);
  });
});

describe('getNotificationPermissionStatus', () => {
  it('calls native getNotificationPermissionStatus', () => {
    mockNativeModule.getNotificationPermissionStatus.mockResolvedValue(1);
    const result = DashX.getNotificationPermissionStatus();
    expect(mockNativeModule.getNotificationPermissionStatus).toHaveBeenCalled();
    return expect(result).resolves.toBe(1);
  });
});

// --- onLinkReceived ---

describe('onLinkReceived', () => {
  it('throws if callback is not a function', () => {
    expect(() => DashX.onLinkReceived('not a function')).toThrow(
      'callback must be a function'
    );
  });

  it('registers a listener for linkReceived events', () => {
    const callback = jest.fn();
    const subscription = DashX.onLinkReceived(callback);
    expect(mockAddListener).toHaveBeenCalledWith('linkReceived', callback);
    expect(subscription).toBeDefined();
  });
});

// --- onNotificationClicked ---

describe('onNotificationClicked', () => {
  const subscriptions = [];
  const listen = (callback = jest.fn()) => {
    const sub = DashX.onNotificationClicked(callback);
    subscriptions.push(sub);
    return sub;
  };

  afterEach(() => {
    mockListenerCount = undefined;
    mockNativeModule.setNotificationClickListenerReady = jest.fn();
    subscriptions.splice(0).forEach((sub) => sub.remove());
    mockNativeModule.setNotificationClickListenerReady.mockClear();
  });

  it('throws if callback is not a function', () => {
    expect(() => DashX.onNotificationClicked('not a function')).toThrow(
      'callback must be a function'
    );
  });

  it('signals not ready, registers the listener, signals ready, and signals false before removing', () => {
    const order = [];
    const innerRemove = jest.fn(() => order.push('innerRemove'));
    mockAddListener.mockImplementationOnce(() => {
      order.push('addListener');
      return { remove: innerRemove };
    });
    mockNativeModule.setNotificationClickListenerReady.mockImplementation(
      (ready) => order.push(`ready:${ready}`)
    );

    const callback = jest.fn();
    const sub = listen(callback);

    expect(mockAddListener).toHaveBeenCalledWith(
      'notificationClicked',
      callback
    );
    expect(order).toEqual(['ready:false', 'addListener', 'ready:true']);

    sub.remove();
    expect(order).toEqual([
      'ready:false',
      'addListener',
      'ready:true',
      'ready:false',
      'innerRemove',
    ]);
  });

  it('rolls back the listener and count when signaling ready throws', () => {
    const innerRemove = jest.fn();
    mockAddListener.mockImplementationOnce(() => ({ remove: innerRemove }));
    mockNativeModule.setNotificationClickListenerReady.mockImplementation(
      (ready) => {
        if (ready) throw new Error('native failure');
      }
    );

    expect(() => DashX.onNotificationClicked(jest.fn())).toThrow(
      'native failure'
    );
    expect(innerRemove).toHaveBeenCalledTimes(1);

    mockNativeModule.setNotificationClickListenerReady = jest.fn();
    listen();
    expect(
      mockNativeModule.setNotificationClickListenerReady.mock.calls
    ).toEqual([[false], [true]]);
  });

  it('does not register the listener when the first not-ready signal throws', () => {
    mockAddListener.mockClear();
    mockNativeModule.setNotificationClickListenerReady.mockImplementationOnce(
      () => {
        throw new Error('native failure');
      }
    );

    expect(() => DashX.onNotificationClicked(jest.fn())).toThrow(
      'native failure'
    );
    expect(mockAddListener).not.toHaveBeenCalled();
  });

  it('removes the JS listener even when signaling not ready throws', () => {
    const innerRemove = jest.fn();
    mockAddListener.mockImplementationOnce(() => ({ remove: innerRemove }));
    const sub = DashX.onNotificationClicked(jest.fn());
    mockNativeModule.setNotificationClickListenerReady.mockImplementationOnce(
      () => {
        throw new Error('native failure');
      }
    );

    expect(() => sub.remove()).toThrow('native failure');
    expect(innerRemove).toHaveBeenCalledTimes(1);
  });

  it('works against a native module without setNotificationClickListenerReady', () => {
    delete mockNativeModule.setNotificationClickListenerReady;
    const innerRemove = jest.fn();
    mockAddListener.mockImplementationOnce(() => ({ remove: innerRemove }));

    const sub = DashX.onNotificationClicked(jest.fn());
    expect(() => sub.remove()).not.toThrow();
    expect(innerRemove).toHaveBeenCalledTimes(1);
  });

  it('signals ready for each listener, not ready only for the last removal, and makes remove() idempotent', () => {
    const sub1 = listen();
    const sub2 = listen();

    expect(
      mockNativeModule.setNotificationClickListenerReady.mock.calls
    ).toEqual([[false], [true], [true]]);

    sub1.remove();
    sub1.remove();
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).toHaveBeenCalledTimes(3);

    sub2.remove();
    expect(
      mockNativeModule.setNotificationClickListenerReady.mock.calls
    ).toEqual([[false], [true], [true], [false]]);
  });

  it('keeps native ready while another copy of the module still listens', () => {
    mockListenerCount = jest.fn(() => 2);
    const sub1 = listen();
    sub1.remove();
    expect(mockListenerCount).toHaveBeenCalledWith('notificationClicked');
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).not.toHaveBeenCalledWith(false);

    mockListenerCount = jest.fn(() => 0);
    const sub2 = listen();
    expect(
      mockNativeModule.setNotificationClickListenerReady.mock.calls
    ).toEqual([[true], [false], [true]]);

    mockListenerCount = jest.fn(() => 1);
    sub2.remove();
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).toHaveBeenLastCalledWith(false);
  });

  it('signals false when the tap listener is removed even if other event listeners stay active', () => {
    const msgSub = DashX.onPushNotificationReceived(jest.fn());
    const linkSub = DashX.onLinkReceived(jest.fn());
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).not.toHaveBeenCalled();

    const clickSub = listen();
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).toHaveBeenCalledWith(true);

    clickSub.remove();
    expect(
      mockNativeModule.setNotificationClickListenerReady
    ).toHaveBeenLastCalledWith(false);

    msgSub.remove();
    linkSub.remove();
  });
});

// --- enableLifecycleTracking ---

describe('enableLifecycleTracking', () => {
  it.each(['ios', 'android'])('calls native on %s', (os) => {
    const { Platform } = require('react-native');
    Platform.OS = os;
    DashX.enableLifecycleTracking();
    expect(mockNativeModule.enableLifecycleTracking).toHaveBeenCalledTimes(1);
    Platform.OS = 'ios';
  });
});

// --- trackNavigation ---

function createNavigationRef({ ready = true, routeName = 'Home' } = {}) {
  const listeners = [];
  const ref = {
    ready,
    route: routeName ? { name: routeName } : undefined,
    addListener: jest.fn((event, callback) => {
      listeners.push({ event, callback });
      return jest.fn(() => {
        const index = listeners.findIndex((l) => l.callback === callback);
        if (index !== -1) listeners.splice(index, 1);
      });
    }),
    getCurrentRoute: jest.fn(() => ref.route),
    isReady: jest.fn(() => ref.ready),
    navigate(name, params, key) {
      ref.route = { name, params, key };
      ref.emitState();
    },
    emitState() {
      listeners
        .filter((l) => l.event === 'state')
        .forEach((l) => l.callback({ data: { state: {} } }));
    },
  };
  return ref;
}

describe('trackNavigation', () => {
  it('sends the current route once when the ref is ready', () => {
    const ref = createNavigationRef();
    DashX.trackNavigation(ref);
    expect(mockNativeModule.screen).toHaveBeenCalledTimes(1);
    expect(mockNativeModule.screen).toHaveBeenCalledWith('Home', null);
    expect(ref.addListener).toHaveBeenCalledWith('state', expect.any(Function));
  });

  it('waits for readiness before sending the first screen', () => {
    const ref = createNavigationRef({ ready: false });
    DashX.trackNavigation(ref);
    expect(ref.getCurrentRoute).not.toHaveBeenCalled();
    expect(mockNativeModule.screen).not.toHaveBeenCalled();

    ref.ready = true;
    ref.emitState();
    expect(mockNativeModule.screen).toHaveBeenCalledTimes(1);
    expect(mockNativeModule.screen).toHaveBeenCalledWith('Home', null);
  });

  it('does not resend when the route name is unchanged', () => {
    const ref = createNavigationRef();
    DashX.trackNavigation(ref);
    ref.emitState();
    ref.navigate('Home', { tab: 'feed' });
    expect(mockNativeModule.screen).toHaveBeenCalledTimes(1);
  });

  it('sends the new route name on a route change, without params', () => {
    const ref = createNavigationRef();
    DashX.trackNavigation(ref);
    ref.navigate('Profile', { userId: 'u_1' });
    ref.navigate('Home');
    expect(mockNativeModule.screen.mock.calls).toEqual([
      ['Home', null],
      ['Profile', null],
      ['Home', null],
    ]);
  });

  it('sends a view per route instance when routes have keys, even with the same name', () => {
    const ref = createNavigationRef({ routeName: null });
    DashX.trackNavigation(ref);
    ref.navigate('Topic', { id: 'a' }, 'Topic-a');
    ref.navigate('Topic', { id: 'b' }, 'Topic-b');
    ref.navigate('Topic', { id: 'a' }, 'Topic-a');
    expect(mockNativeModule.screen.mock.calls).toEqual([
      ['Topic', null],
      ['Topic', null],
      ['Topic', null],
    ]);
  });

  it('does not resend when the focused route keeps its key', () => {
    const ref = createNavigationRef({ routeName: null });
    DashX.trackNavigation(ref);
    ref.navigate('Topic', { id: 'a' }, 'Topic-a');
    ref.emitState();
    ref.navigate('Topic', { id: 'a', tab: 'notes' }, 'Topic-a');
    expect(mockNativeModule.screen).toHaveBeenCalledTimes(1);
  });

  it('stops sending after unsubscribe', () => {
    const ref = createNavigationRef();
    const stop = DashX.trackNavigation(ref);
    stop();
    ref.navigate('Profile');
    expect(mockNativeModule.screen).toHaveBeenCalledTimes(1);
  });

  it('resolves a plain React ref through current', () => {
    const navigation = createNavigationRef();
    DashX.trackNavigation({ current: navigation });
    navigation.navigate('Profile');
    expect(mockNativeModule.screen.mock.calls).toEqual([
      ['Home', null],
      ['Profile', null],
    ]);
  });

  it('warns and returns a no-op when a plain ref has a null current', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const stop = DashX.trackNavigation({ current: null });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('navigationRef.current is null')
    );
    expect(() => stop()).not.toThrow();
    expect(mockNativeModule.screen).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('throws on a value that is not a navigation ref', () => {
    expect(() => DashX.trackNavigation(null)).toThrow(
      'navigationRef must be a NavigationContainer ref'
    );
    expect(() => DashX.trackNavigation({ current: {} })).toThrow(
      'navigationRef must be a NavigationContainer ref'
    );
  });
});

// --- Live Notifications ---
describe('Live Notifications', () => {
  const state = { title: 'Preparing', progress: { current: 25, total: 100 } };

  it('passes a start to native, with missing optional arguments as null', () => {
    DashX.startLiveNotification(
      'order_1',
      { orderNumber: '#1' },
      state,
      'Order'
    );
    DashX.startLiveNotification('order_2', null, state);
    expect(mockNativeModule.startLiveNotification.mock.calls).toEqual([
      ['order_1', { orderNumber: '#1' }, state, 'Order', null],
      ['order_2', {}, state, null, null],
    ]);
  });

  it('accepts every start option DashX accepts and nothing else', () => {
    DashX.startLiveNotification('order_1', {}, state, null, {});
    DashX.startLiveNotification('order_1', {}, state, null, {
      dismissalScope: 'KEY',
    });
    DashX.startLiveNotification('order_1', {}, state, undefined, {
      dismissalScope: 'KEY',
      dismissalHoldSeconds: 2592000,
    });
    DashX.startLiveNotification('order_1', {}, state, null, {
      dismissalScope: 'RUN',
      dismissalHoldSeconds: null,
    });
    expect(
      mockNativeModule.startLiveNotification.mock.calls.map((call) => call[4])
    ).toEqual([
      { dismissalScope: 'RUN' },
      { dismissalScope: 'KEY' },
      { dismissalScope: 'KEY', dismissalHoldSeconds: 2592000 },
      { dismissalScope: 'RUN' },
    ]);

    const refused = [
      ['KEY', 'options must be an object'],
      [[], 'options must be an object'],
      [{ dismissalScope: 'key' }, 'dismissalScope must be one of RUN, KEY'],
      [
        { dismissalHoldSeconds: 60 },
        'dismissalHoldSeconds applies only to the KEY dismissal scope',
      ],
      [
        { dismissalScope: 'RUN', dismissalHoldSeconds: 60 },
        'dismissalHoldSeconds applies only to the KEY dismissal scope',
      ],
      ...[0, 2592001, 1.5, '60', NaN].map((dismissalHoldSeconds) => [
        { dismissalScope: 'KEY', dismissalHoldSeconds },
        'dismissalHoldSeconds must be a whole number from 1 to 2592000',
      ]),
    ];
    for (const [options, message] of refused) {
      expect(() =>
        DashX.startLiveNotification('order_1', {}, state, null, options)
      ).toThrow(message);
    }
    expect(mockNativeModule.startLiveNotification).toHaveBeenCalledTimes(4);
  });

  it('asks native whether a trimmed key is dismissed', async () => {
    mockNativeModule.isLiveNotificationDismissed.mockResolvedValueOnce(true);
    await expect(DashX.isLiveNotificationDismissed(' order_1 ')).resolves.toBe(
      true
    );
    expect(mockNativeModule.isLiveNotificationDismissed).toHaveBeenCalledWith(
      'order_1'
    );
    for (const key of [undefined, '', 'k'.repeat(256)]) {
      expect(() => DashX.isLiveNotificationDismissed(key)).toThrow(
        'notificationKey must be a string of 1 to 255 characters'
      );
    }
    expect(mockNativeModule.isLiveNotificationDismissed).toHaveBeenCalledTimes(
      1
    );
  });

  it('registers a listener for liveNotificationDismissed events', () => {
    expect(() => DashX.onLiveNotificationDismissed('not a function')).toThrow(
      'callback must be a function'
    );
    const callback = jest.fn();
    const subscription = DashX.onLiveNotificationDismissed(callback);
    expect(mockAddListener).toHaveBeenCalledWith(
      'liveNotificationDismissed',
      callback
    );
    expect(subscription).toBeDefined();
  });

  it('refuses an Android start before configure, which would show nothing', async () => {
    const { Platform } = require('react-native');
    const os = Platform.OS;
    Platform.OS = 'android';
    let unconfigured;
    jest.isolateModules(() => {
      unconfigured = require('../index').default;
    });
    try {
      await expect(
        unconfigured.startLiveNotification('order_1', {}, state)
      ).rejects.toThrow('call DashX.configure() first');
      expect(mockNativeModule.startLiveNotification).not.toHaveBeenCalled();
    } finally {
      Platform.OS = os;
    }
  });

  it('passes keys and types trimmed, as DashX stores them', () => {
    DashX.startLiveNotification(' order_1 ', {}, state, ' Order ');
    DashX.updateLiveNotification('order_1\n', state);
    DashX.endLiveNotification('\torder_1', null);

    const [started] = mockNativeModule.startLiveNotification.mock.calls;
    expect([started[0], started[3]]).toEqual(['order_1', 'Order']);
    const [updated] = mockNativeModule.updateLiveNotification.mock.calls;
    const [ended] = mockNativeModule.endLiveNotification.mock.calls;
    expect([updated[0], ended[0]]).toEqual(['order_1', 'order_1']);
  });

  it('refuses a key or state DashX would refuse, before calling native', () => {
    for (const key of [undefined, '', '   ', 'k'.repeat(256), 42]) {
      expect(() => DashX.startLiveNotification(key, {}, state)).toThrow(
        'notificationKey must be a string of 1 to 255 characters'
      );
    }
    expect(() => DashX.startLiveNotification('order_1', [], state)).toThrow(
      'attributes must be an object'
    );
    for (const bad of [null, [], 'title']) {
      expect(() => DashX.updateLiveNotification('order_1', bad)).toThrow(
        'state must be an object'
      );
    }
    for (const type of [7, '', '  ', 't'.repeat(256)]) {
      expect(() =>
        DashX.startLiveNotification('order_1', {}, state, type)
      ).toThrow('notificationType must be a string of 1 to 255 characters');
    }
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(() =>
        DashX.startLiveNotification(
          'order_1',
          {},
          { progress: { current: bad } }
        )
      ).toThrow('state.progress.current must hold only finite numbers');
      expect(() =>
        DashX.startLiveNotification('order_1', { points: [1, bad] }, state)
      ).toThrow('attributes.points.1 must hold only finite numbers');
      expect(() => DashX.endLiveNotification('order_1', { eta: bad })).toThrow(
        'state.eta must hold only finite numbers'
      );
    }
    expect(mockNativeModule.startLiveNotification).not.toHaveBeenCalled();
    expect(mockNativeModule.updateLiveNotification).not.toHaveBeenCalled();
  });

  it('accepts every dismiss policy DashX accepts and nothing else', () => {
    DashX.endLiveNotification('order_1');
    DashX.endLiveNotification('order_1', state, { kind: 'IMMEDIATE' });
    DashX.endLiveNotification('order_1', null, {
      kind: 'AFTER_SECONDS',
      afterSeconds: 14400,
    });
    expect(mockNativeModule.endLiveNotification.mock.calls).toEqual([
      ['order_1', null, null],
      ['order_1', state, { kind: 'IMMEDIATE' }],
      ['order_1', null, { kind: 'AFTER_SECONDS', afterSeconds: 14400 }],
    ]);

    const refused = [
      [
        { kind: 'LATER' },
        'kind must be one of DEFAULT, IMMEDIATE, AFTER_SECONDS',
      ],
      ['IMMEDIATE', 'kind must be one of'],
      [{ kind: 'AFTER_SECONDS' }, 'whole number from 1 to 14400'],
      [
        { kind: 'AFTER_SECONDS', afterSeconds: 14401 },
        'whole number from 1 to 14400',
      ],
      [
        { kind: 'AFTER_SECONDS', afterSeconds: 1.5 },
        'whole number from 1 to 14400',
      ],
      [
        { kind: 'IMMEDIATE', afterSeconds: 30 },
        'applies only to AFTER_SECONDS',
      ],
    ];
    for (const [policy, message] of refused) {
      expect(() => DashX.endLiveNotification('order_1', null, policy)).toThrow(
        message
      );
    }
    expect(mockNativeModule.endLiveNotification).toHaveBeenCalledTimes(3);
  });

  it('answers promotion questions natively on Android only', async () => {
    const { Platform } = require('react-native');
    await expect(DashX.canPostPromotedNotifications()).resolves.toBe(false);
    await expect(
      DashX.openPromotedNotificationSettings()
    ).resolves.toBeUndefined();
    expect(
      mockNativeModule.canPostPromotedNotifications
    ).not.toHaveBeenCalled();

    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      mockNativeModule.canPostPromotedNotifications.mockResolvedValueOnce(true);
      await expect(DashX.canPostPromotedNotifications()).resolves.toBe(true);
      DashX.openPromotedNotificationSettings();
    } finally {
      Platform.OS = os;
    }
    expect(
      mockNativeModule.openPromotedNotificationSettings
    ).toHaveBeenCalled();
  });
});

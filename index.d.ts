import type { ComponentType, ReactNode } from 'react';
import {
  EmitterSubscription,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native';

/**
 * Error codes returned by native SDKs in promise rejections.
 * Consistent across iOS and Android.
 */
export enum DashXErrorCode {
  /** An unspecified error occurred. */
  EUNSPECIFIED = 'EUNSPECIFIED',
  /** The operation is not supported on this platform. */
  EUNSUPPORTED = 'EUNSUPPORTED',
}

export interface ConfigureOptions {
  publicKey: string;
  baseURI?: string;
  targetEnvironment?: string;
}

export interface IdentifyOptions {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  [key: string]: string | undefined;
}

export type LogLevel = 0 | 1 | 2;

/** utm_* values, by the event context's `campaign` field names. */
export interface CampaignOptions {
  source?: string;
  medium?: string;
  /** utm_campaign */
  name?: string;
  term?: string;
  content?: string;
}

export interface FetchRecordOptions {
  preview?: boolean;
  language?: string;
  fields?: Record<string, unknown>[];
  include?: Record<string, unknown>[];
  exclude?: Record<string, unknown>[];
}

export interface SearchRecordsOptions {
  filter?: Record<string, unknown>;
  order?: Record<string, unknown>[];
  limit?: number;
  page?: number;
  preview?: boolean;
  language?: string;
  fields?: Record<string, unknown>[];
  include?: Record<string, unknown>[];
  exclude?: Record<string, unknown>[];
}

export interface AssetData {
  status?: string;
  url?: string;
  playbackIds?: { id?: string; policy?: string }[];
}

export interface AssetResponse {
  status?: string;
  data?: { asset?: AssetData };
}

/**
 * Mirrors UNAuthorizationStatus integer values:
 * 0 = notDetermined, 1 = denied, 2 = authorized, 3 = provisional, 4 = ephemeral
 */
export type NotificationPermissionStatus = 0 | 1 | 2 | 3 | 4;

export interface NotificationMessage {
  [key: string]: unknown;
}

export type NavigationAction =
  | { type: 'deepLink'; url: string }
  | { type: 'screen'; name: string; data?: Record<string, string> }
  | { type: 'richLanding'; url: string }
  | { type: 'clickAction'; action: string };

export interface NotificationClickedEvent {
  notification: NotificationMessage;
  action: NavigationAction | null;
  actionIdentifier: string;
}

export interface ProcessURLOptions {
  source?: string;
  forwardToLinkHandler?: boolean;
}

export interface NavigationRouteLike {
  name: string;
  /** Identifies the route instance; React Navigation always sets it. */
  key?: string;
  params?: object;
}

/**
 * The subset of a React Navigation `NavigationContainer` ref used by
 * `trackNavigation`, so this package does not depend on `@react-navigation/*`.
 */
export interface NavigationContainerLike {
  addListener(event: 'state', callback: (event: unknown) => void): () => void;
  getCurrentRoute(): NavigationRouteLike | undefined;
  isReady?(): boolean;
}

export interface DashXTouchCaptureOptions {
  /**
   * Drop text and accessibility labels from captured taps. A component with a
   * truthy `dx-capture-text` prop keeps the text rendered inside it and its own
   * accessibility label. Defaults to `false`.
   */
  maskAllText?: boolean;
  /**
   * Labels (`dx-label`, or the component's display name) to leave out of the
   * recorded element chain.
   */
  ignoreLabels?: string[];
  /**
   * Most elements recorded in `selector`. Defaults to 20, at most 100. The
   * touchable is always included, then the components around it; components
   * inside it, such as the tapped `Text`, only while room remains.
   */
  maxElements?: number;
}

export interface DashXTouchCaptureProps extends DashXTouchCaptureOptions {
  children?: ReactNode;
  /** Merged over the root view's `{ flex: 1 }`. */
  style?: StyleProp<ViewStyle>;
}

/**
 * Data sent with each `$autocapture` tap. Every value is a string so the
 * event is identical on iOS and Android.
 */
export interface TouchAutocaptureData {
  eventType: 'touch';
  /** `dx-label`, or the tapped component's display name. */
  label: string;
  text?: string;
  testID?: string;
  accessibilityLabel?: string;
  role?: string;
  nativeID?: string;
  /** Element chain, outermost first, e.g. `Pressable[testID=book-btn] > Text`. */
  selector: string;
  /**
   * The last screen name passed to `DashX.screen`, cleared when `configure`
   * is called with a different public key, environment or base URI.
   */
  screen?: string;
  /** The touch's React Native `pageX` and `pageY` when the finger lifted, rounded. */
  x: string;
  y: string;
}

/**
 * Wrap the app's root to send each tap on a touchable element as
 * `$autocapture` (see `TouchAutocaptureData`). Drags and multi-touch gestures
 * are ignored, nothing is sent until `DashX.configure` has been called, and
 * capture never blocks or alters touch handling.
 *
 * It renders a `View` with `flex: 1` around its children, so place it at the
 * app root, outside `SafeAreaProvider` and the navigation container. On React
 * Native Web it captures nothing.
 *
 * Props on any element inside it:
 * - `dx-no-capture`: send nothing for taps inside this element. Prefer
 *   `DashXNoCapture`, which cannot be flattened away natively.
 * - `dx-label`: name this element in `label` and `selector`.
 * - `dx-capture-text`: keep the text rendered inside this element, and its own
 *   accessibility label, when `maskAllText` is set.
 *
 * @example
 * <DashXTouchCapture maskAllText>
 *   <SafeAreaProvider>
 *     <App />
 *   </SafeAreaProvider>
 * </DashXTouchCapture>
 */
export declare const DashXTouchCapture: ComponentType<DashXTouchCaptureProps>;

/**
 * A `View` that `DashXTouchCapture` never captures taps or text inside.
 * Renders with `collapsable={false}` so React Native cannot flatten the
 * boundary out of the native hierarchy; every other prop is passed through.
 */
export declare const DashXNoCapture: ComponentType<ViewProps>;

/**
 * The state of a Live Notification. DashX reads the standard fields
 * below; any other key is kept and reaches the app's own rendering.
 */
export interface LiveNotificationState {
  title?: string;
  body?: string;
  /** Short text Android 16 shows in the status bar chip. */
  shortCriticalText?: string;
  /** Epoch seconds; Android counts down to it. */
  etaTimestamp?: number;
  progress?: {
    current?: number;
    total?: number;
    indeterminate?: boolean;
    color?: string;
    trackerIcon?: string;
    segments?: { length: number; color?: string }[];
    points?: { position: number; color?: string }[];
  };
  custom?: Record<string, unknown>;
  [key: string]: unknown;
}

/** When an ended notification leaves the screen. `afterSeconds` is 1 to 14400. */
export type LiveNotificationDismissPolicy =
  | { kind: 'DEFAULT' }
  | { kind: 'IMMEDIATE' }
  | { kind: 'AFTER_SECONDS'; afterSeconds: number };

/**
 * What a user's dismissal of a Live Notification hides on this device: `RUN`, the run dismissed;
 * `KEY`, every run of its key until DashX ends the key, the hold passes or the user signs out.
 */
export type LiveNotificationDismissalScope = 'RUN' | 'KEY';

/** Settings for the run DashX creates when the start is the first of its key; ignored otherwise. */
export interface LiveNotificationOptions {
  /** Defaults to `RUN`. */
  dismissalScope?: LiveNotificationDismissalScope;
  /**
   * How long a `KEY` dismissal holds, from 1 to 2592000 seconds (30 days). Only with `KEY`;
   * 30 days when omitted.
   */
  dismissalHoldSeconds?: number;
}

export interface LiveNotificationDismissedEvent {
  notificationKey: string;
  /** The DashX run the card showed, or `null` when DashX had not named it yet. */
  liveNotificationId: string | null;
}

export interface DashXInstance {
  /**
   * Initialize the SDK with your public key and optional configuration.
   * Call this as early as possible, e.g. in your root component.
   */
  configure(options: ConfigureOptions): void;

  /**
   * Identify the current user with traits such as name and email.
   */
  identify(options: IdentifyOptions): void;

  /**
   * Set user identity using a UID and authentication token. Both are
   * nullable; empty strings are forwarded as-is (no coercion to `null`).
   *
   * - `(uid, token)`: sets both UID and token.
   * - `(currentUid, null)`: keeps the held token on both iOS and Android;
   *   use `reset()` (or `setIdentity(null, null)`) to clear it.
   * - `(null, token)`: clears the UID while retaining the supplied token
   *   (token-only identity).
   * - `(null)` / `(null, null)`: clears both UID and token without resetting
   *   the rest of SDK state (anonymous UID, push subscription, campaign).
   */
  setIdentity(uid: string | null, token?: string | null): void;

  /**
   * Clear the current user identity and reset SDK state.
   */
  reset(): void;

  /**
   * Track a named event with optional metadata.
   */
  track(event: string, data?: Record<string, unknown>): void;

  /**
   * Track a screen view with optional metadata.
   */
  screen(screenName: string, data?: Record<string, unknown>): void;

  /**
   * Attribute this session's events to a campaign, as the web SDK does with a
   * landing page's utm_* parameters. The campaign replaces any earlier one and
   * is sent as the event context's `campaign` until the session ends: 30
   * minutes without an event, 24 hours after it started, or `reset()`. Does
   * nothing when every value is empty.
   */
  setCampaign(campaign: CampaignOptions): void;

  /**
   * Set the campaign from a URL's utm_source, utm_medium, utm_campaign,
   * utm_term and utm_content query parameters, as `setCampaign` does. A URL
   * with none of them keeps the current campaign. Deep links and notification
   * taps the native SDKs process set the campaign themselves, so call this
   * only for links that reach the app another way.
   */
  setCampaignFromUrl(url: string): void;

  /**
   * Stop attributing events to the campaign set by `setCampaign` or
   * `setCampaignFromUrl`.
   */
  clearCampaign(): void;

  /**
   * Fetch a single record by URN (e.g. "article/123") with optional preview, language, fields, include, exclude.
   * Returns a promise resolving to the record object.
   */
  fetchRecord(
    urn: string,
    options?: FetchRecordOptions
  ): Promise<Record<string, unknown>>;

  /**
   * Search records by resource with optional filter, order, limit, preview, language, fields, include, exclude.
   * Returns a promise resolving to an array of record objects.
   */
  searchRecords(
    resource: string,
    options?: SearchRecordsOptions
  ): Promise<Record<string, unknown>[]>;

  /**
   * Subscribe the current device to push notifications.
   */
  subscribe(): void;

  /**
   * Unsubscribe the current device from push notifications.
   *
   * Resolves with `{ success: true }` when the backend found and updated a
   * matching subscribed contact, or `{ success: false }` when no match was
   * found (anonymous UID rotated since subscribe, FCM token is stale,
   * contact already unsubscribed, or this device never subscribed in the
   * current session). The device ends up unsubscribed in both cases; the
   * boolean is useful for diagnostics and analytics.
   *
   * Rejects on transport / SDK-state failures: native module not configured,
   * Firebase token-delete failure, GraphQL or network error.
   */
  unsubscribe(): Promise<{ success: boolean }>;

  /**
   * Fetch stored notification preferences for the current user.
   */
  fetchStoredPreferences(): Promise<Record<string, unknown>>;

  /**
   * Save notification preferences for the current user.
   */
  saveStoredPreferences(
    data: Record<string, unknown>
  ): Promise<Record<string, unknown>>;

  /**
   * Set SDK log verbosity. 0 = off, 1 = errors, 2 = debug.
   */
  setLogLevel(level: LogLevel): void;

  /**
   * Register a listener for incoming push notifications.
   * Returns a subscription that can be removed via `.remove()`.
   */
  onPushNotificationReceived(
    callback: (message: NotificationMessage) => void
  ): EmitterSubscription;

  /**
   * @deprecated Use `onPushNotificationReceived` instead.
   * Will be removed in the next major version.
   */
  onMessageReceived(
    callback: (message: NotificationMessage) => void
  ): EmitterSubscription;

  /**
   * Upload a local file to DashX. Returns an AssetResponse with the asset status and URL.
   * @param filePath Absolute path to the local file.
   */
  uploadAsset(
    filePath: string,
    resource: string,
    attribute: string
  ): Promise<AssetResponse>;

  /**
   * Fetch details of a previously uploaded asset by its ID.
   */
  fetchAsset(assetId: string): Promise<AssetResponse>;

  /**
   * Enable automatic app lifecycle events (install, update, open, background)
   * on iOS and Android. Call after `configure`.
   */
  enableLifecycleTracking(): void;

  /**
   * Send a screen view for each React Navigation route change. Sends the
   * current route once the container is ready, then `screen(route.name)`
   * whenever a different route instance gains focus, told apart by
   * `route.key` (or the name, for a route without one). Pushing a second
   * instance of a screen, or going back to the first, is a new view; a params
   * change is not, and params are not sent. Returns a function that stops
   * tracking.
   *
   * Call it from `NavigationContainer`'s `onReady` so the first screen is
   * captured. A ref from `useNavigationContainerRef()` or
   * `createNavigationContainerRef()` may also be passed before the container
   * mounts.
   *
   * @example
   * const navigationRef = useNavigationContainerRef();
   *
   * <NavigationContainer
   *   ref={navigationRef}
   *   onReady={() => DashX.trackNavigation(navigationRef)}
   * >
   *   ...
   * </NavigationContainer>
   */
  trackNavigation(
    navigationRef:
      | NavigationContainerLike
      | { current: NavigationContainerLike | null }
  ): () => void;

  /**
   * Enable IDFA/ATT ad tracking and request the App Tracking Transparency permission (iOS only).
   */
  enableAdTracking(): void;

  /**
   * Track a deep link open event and optionally forward the URL to the link handler (iOS only).
   * @param url The deep link URL string.
   * @param options.source Optional attribution source (e.g. "universal_link", "notification").
   * @param options.forwardToLinkHandler Whether to forward to the link handler callback (default: true).
   */
  processURL(url: string, options?: ProcessURLOptions): void;

  /**
   * Track a notification navigation event when the user taps a notification (iOS only).
   * @param action The navigation action taken, or null/undefined for default.
   * @param notificationId Optional notification ID to associate with the event.
   */
  trackNotificationNavigation(
    action?: NavigationAction | null,
    notificationId?: string
  ): void;

  /**
   * Request push notification permission from the user.
   *
   * @param options.fallbackToSettings — when `true`, if the user has previously
   *   granted or denied permission, opens the system notification settings
   *   page so they can enable Time Sensitive notifications (or re-enable
   *   notifications). Defaults to `false`. Use this to recover users who
   *   granted permission before the SDK started requesting `.timeSensitive`,
   *   since iOS won't silently add new options to an existing grant.
   *
   * Resolves with a NotificationPermissionStatus integer.
   */
  requestNotificationPermission(options?: {
    fallbackToSettings?: boolean
  }): Promise<NotificationPermissionStatus>;

  /**
   * Get the current push notification permission status without prompting.
   * Resolves with a NotificationPermissionStatus integer.
   */
  getNotificationPermissionStatus(): Promise<NotificationPermissionStatus>;

  /**
   * Connects Live Notifications to DashX (iOS 16.1+): reports their push tokens and, on iOS 17.2+,
   * lets DashX start one by push. Call once at launch, after `configure`. The app's widget
   * extension renders `DashXDefaultActivityAttributes` from `DashX/WidgetAttributes`. Android
   * needs no setup.
   */
  setupLiveNotifications(): Promise<void>;

  /**
   * Starts a Live Notification on this device, and records it in DashX
   * for the identified user so the server can update and end it.
   *
   * Shows nothing while the key is dismissed on this device (see `isLiveNotificationDismissed`);
   * on Android, only while a `KEY` dismissal holds it.
   *
   * @param notificationType On Android, the type the notification is recorded and rendered as
   *   (default `DashXDefaultActivityAttributes`). iOS always starts
   *   `DashXDefaultActivityAttributes`.
   */
  startLiveNotification(
    notificationKey: string,
    attributes: Record<string, unknown> | null,
    state: LiveNotificationState,
    notificationType?: string | null,
    options?: LiveNotificationOptions | null
  ): Promise<{ notificationKey: string }>;

  /**
   * Whether the user dismissed the key's Live Notification on this device: a `KEY` dismissal
   * holds it, or the user dismissed its latest run (on Android, until that run ends; on iOS,
   * until another activity of the key starts, for up to 7 days). `false` before iOS 16.1, and on
   * Android before `configure`.
   */
  isLiveNotificationDismissed(notificationKey: string): Promise<boolean>;

  /**
   * Shows a new state on this device only; DashX is not told. Does nothing when no notification
   * with the key is running.
   */
  updateLiveNotification(notificationKey: string, state: LiveNotificationState): Promise<void>;

  /**
   * Ends the notification on this device only, showing `state` when given; DashX is not told.
   * Does nothing when no notification with the key is running.
   */
  endLiveNotification(
    notificationKey: string,
    state?: LiveNotificationState | null,
    dismissPolicy?: LiveNotificationDismissPolicy | null
  ): Promise<void>;

  /**
   * Whether Android 16 may promote Live Notifications to the status bar and lock screen.
   * Always `false` on iOS and before Android 16.
   */
  canPostPromotedNotifications(): Promise<boolean>;

  /** Opens Android's setting for promoted Live Notifications. Does nothing on iOS. */
  openPromotedNotificationSettings(): Promise<void>;

  /**
   * Register a listener for each Live Notification the user dismisses on this device. Dismissals
   * while no listener is registered are not replayed. Returns a subscription that can be removed
   * via `.remove()`.
   */
  onLiveNotificationDismissed(
    callback: (event: LiveNotificationDismissedEvent) => void
  ): EmitterSubscription;

  /**
   * Register a listener for links the SDK passes on (iOS only). In apps that
   * handle notifications with `DashXNotificationHandler`, that is only
   * `processURL` calls whose `forwardToLinkHandler` is not `false`: a
   * notification tap fires `onNotificationClicked`, not this listener. In
   * apps that subclass `DashXAppDelegate`, its default tap handling also
   * passes on the URL of a deep link action, and the notification's URL for a
   * tap on the body with no action. A rich landing action opens the in-app
   * browser and is not passed here. Links iOS delivers to the app (universal
   * links, custom schemes) are not passed here; route them with `Linking`.
   * Returns a subscription that can be removed via `.remove()`.
   */
  onLinkReceived(callback: (url: string) => void): EmitterSubscription;

  /**
   * Register a listener for notification tap events. Fired when the user taps
   * a DashX notification or one of its action buttons, including a tap that
   * cold-started the app before JavaScript attached a listener (buffered in
   * memory natively and delivered once the first listener registers; replay is
   * best-effort across mid-flight listener removal and bridge reloads). The
   * callback receives the full notification payload, the resolved
   * `NavigationAction` (parsed from the payload; `null` if no navigation
   * intent could be resolved), and the raw `actionIdentifier` (`""` for body
   * taps on Android). Returns a subscription that can be removed via
   * `.remove()`.
   */
  onNotificationClicked(
    callback: (event: NotificationClickedEvent) => void
  ): EmitterSubscription;
}

declare const DashX: DashXInstance;
export default DashX;

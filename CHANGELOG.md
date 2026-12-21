# Changelog

All notable changes to `@dashx/react-native` are documented in this file. Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

## [1.9.0] - 2026-12-21

### Required upgrade steps

1. **Bump dashx-ios and dashx-android to 1.10.0.** In the Podfile, point `DashX/SDK` and `DashX/WidgetAttributes` at the `1.10.0` tag; the podspec now requires it, and `com.dashx:dashx-android:1.10.0` comes in through Gradle. The bridge calls `DashXLiveNotifications.end`, `isHeld(notificationKey:)`, `isDismissed(notificationKey:)` and `dismissals()` on iOS, and `DashX.isLiveNotificationDismissed` and `DashXLiveNotificationOptions` on Android, none of which the native 1.9.0 releases have.

### Added

- **Dismissals that hold a Live Notification key.** `DashX.startLiveNotification(notificationKey, attributes, state, notificationType?, options?)` takes `options.dismissalScope` (`'RUN'`, the default, or `'KEY'`) and `options.dismissalHoldSeconds` (1 to 2592000, only with `'KEY'`), which DashX applies to the run it creates. Once the user dismisses a `KEY` run, no run of its key shows on the device until DashX ends the key, the hold passes (30 days by default) or the user signs out. The options are checked before the native call, as the dismiss policy is. Existing calls are unchanged.
- `DashX.isLiveNotificationDismissed(notificationKey)` resolves whether the user dismissed the key's Live Notification on this device.
- `DashX.onLiveNotificationDismissed(callback)` receives `{ notificationKey, liveNotificationId }` for each Live Notification the user dismisses.

### Changed

- `startLiveNotification` shows nothing for a key a `KEY` dismissal holds, and resolves as before; on iOS it requests no activity. A start for a key already running still brings that card to the new state.

### Fixed

- **On iOS, a card `endLiveNotification` removes is no longer reported as dismissed by the user.** The bridge ended the activity itself, and ActivityKit reports an `IMMEDIATE` end exactly as a swipe, so DashX stopped updating that run on the device and a `KEY` run held its key. It now ends the card through `DashXLiveNotifications.end`.

## [1.8.0] - 2026-12-12

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.9.0 in your `ios/Podfile`**. `pod install` refuses the upgrade otherwise, because the podspec floor is now `>= 1.9.0`:

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.9.0'
   ```

2. **For Live Notifications, add `DashX/WidgetAttributes` to your widget extension target** and render `DashXDefaultActivityAttributes` there. ActivityKit matches attributes across the app and the extension by module and type name, so both must link this one module; the app gets it through this package.

   ```ruby
   target 'YourWidgetExtension' do
     pod 'DashX/WidgetAttributes', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.9.0'
   end
   ```

### Added

- **Live Notifications (iOS 16.1+ and Android).**
  - `DashX.setupLiveNotifications()` connects iOS Live Notifications to DashX: it reports their push tokens and, on iOS 17.2+, lets DashX start them by push. Android needs no setup.
  - `DashX.startLiveNotification(notificationKey, attributes, state, notificationType?)` starts one on the device and records it in DashX for the identified user, so the server can update and end it. iOS starts `DashXDefaultActivityAttributes`; `notificationType` applies on Android. Keys and types are trimmed, as DashX stores them, and a start for a key already running on iOS brings that card to the new state instead of adding a second. On Android a start before `configure()` is rejected, as it would show nothing.
  - `DashX.updateLiveNotification(notificationKey, state)` and `DashX.endLiveNotification(notificationKey, state?, dismissPolicy?)` change the notification on the device only. They do nothing when no notification with the key is running.
  - `DashX.canPostPromotedNotifications()` and `DashX.openPromotedNotificationSettings()` cover Android 16's promoted Live Notifications. On iOS they resolve `false` and do nothing.
  - The key, state and dismiss policy are checked as DashX checks them, before the native call: a key of 1 to 255 characters, a state object, and `afterSeconds` from 1 to 14400 only with `AFTER_SECONDS`.
- A Live Notification tap on Android reaches `onNotificationClicked` like any DashX notification, with the notification key as the payload's id and its `deepLinkUrl` as the url.
- The module depends on dashx-android 1.9.0 (was 1.8.1), which adds Live Notifications.

## [1.7.1] - 2026-12-08

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.8.2 in your `ios/Podfile`**. `pod install` refuses the upgrade otherwise, because the podspec floor is now `>= 1.8.2`:

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.8.2'
   ```

### Fixed

- **`DashX.onNotificationClicked` now delivers taps that occur before JavaScript attaches a listener, including cold-start launches from a killed state.** On iOS, `DashXEventEmitter` buffers up to 10 `notificationClicked` events until `DashX.onNotificationClicked` is active and flushes them in FIFO order when it attaches, and clears the weak emitter reference on invalidation across reloads. On Android, `DashXNotificationClickInitProvider` registers the bridge's notification listener at process startup and buffers up to 10 taps in memory until the React instance is active and `DashX.onNotificationClicked` is attached (while the process remains alive). Removing the last `onNotificationClicked` listener re-enables buffering even when other event listeners remain subscribed (for a bundle that sends the explicit readiness signal; an older bundle stops receiving taps only once all its event listeners are removed), warm taps delivered directly to an active listener are not replayed, and replay is best-effort across mid-flight listener removal or bridge reload. A JavaScript bundle older than this release, running on a binary that has it (for example after an over-the-air rollback), still receives taps: adding the `notificationClicked` listener counts as ready until the bundle sends the explicit signal. On Android, each React context keeps its own listener state, so a second context no longer silences the first; a tap goes to every context that is listening, and each buffered tap goes to one context only. Two copies of this module in one bundle no longer stop each other's delivery when one removes its last listener.
- **iOS: `onNotificationClicked` fires only for DashX notifications.** `DashXNotificationHandler.handleNotificationResponse` used to emit it for every notification response the app forwarded, including other providers' and local notifications, which could then be buffered and replayed as DashX taps. It now emits only for a payload with a `dashx` block, as Android does. `onPushNotificationReceived` still fires for every forwarded response.
- **iOS: a DashX notification without a title or without a body is handled like any other.** dashx-ios 1.8.1 recognises it, where 1.8.0 could not read its `dashx` block: its delivered, clicked and dismissed statuses are tracked, and a tap reaches `onNotificationClicked` with its navigation action. `DashXNotificationHandler.handleRemoteNotification` still shows nothing for a silent push with no title, body or image, though it records that push as delivered, and holds its result for iOS until the delivered status of a silent push is sent, for up to 3 seconds, so the app is not suspended first. It attaches an image only from an absolute `http` or `https` URL. A push with only an image is skipped when that image cannot be downloaded or attached, rather than scheduled empty, and the handler then reports `.failed` to iOS, as it does when the notification cannot be scheduled or scheduling is not confirmed within 25 seconds; at that point the image download is cancelled and nothing further is submitted, though a request already handed to iOS may still be shown. The image download is limited to 20 seconds, so a notification with text is scheduled without its image rather than timing out. An HTTP error response is no longer attached as the image, and a downloaded file that cannot be attached is deleted.
- **iOS: a notification presented in the foreground is recorded as delivered once.** `DashXNotificationHandler.handleForegroundNotification` tracked the delivered status again for the notification `handleRemoteNotification` had scheduled for a silent push, and for an alert push the Notification Service Extension had already tracked. Both now carry `dashx_delivery_tracked: true` (dashx-ios 1.8.2), and a notification with that key is not tracked again. The key appears in the notification payload passed to `onPushNotificationReceived` and `onNotificationClicked`.
- **Android: a DashX push without a title and a body is recorded as delivered.** The module now depends on dashx-android 1.8.1 (was 1.8.0), which tracks the delivered status as soon as the payload is parsed, before deciding whether to show a notification.

## [1.7.0] - 2026-12-07

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.8.0 in your `ios/Podfile`**. `pod install` refuses the upgrade otherwise, because the podspec floor is now `>= 1.8.0`, the first release with the campaign API:

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.8.0'
   ```

2. **Raise the iOS deployment target to 15.0** (was 13.0) in your `ios/Podfile` (`platform :ios, '15.0'`) and in the app target. dashx-ios dropped earlier versions in 1.7.0, and this module's podspec now declares 15.0 as well.

3. **iOS: route incoming deep links yourself if you relied on `onLinkReceived` for them.** See Breaking below.

### Breaking

- **iOS: `onLinkReceived` no longer fires for links iOS delivers to the app.** With dashx-ios 1.8.0, `DashXSceneDelegate`'s `scene(_:openURLContexts:)` and `scene(_:continue:)`, and `handleUserActivity(userActivity:)`, record `Deep Link Opened` and set the link's campaign, but no longer pass the link on. Route universal and custom-scheme links with React Native's `Linking`, or in your scene delegate. `DashX.processURL(url)` from JavaScript still forwards to `onLinkReceived` unless `forwardToLinkHandler` is `false`. In apps that handle notifications with `DashXNotificationHandler`, those `processURL` calls are the only source of `onLinkReceived`: a notification tap fires `onNotificationClicked`. In apps that subclass `DashXAppDelegate`, its default tap handling also passes on the URL of a deep link action, and the notification's URL for a tap on the body with no action; a rich landing action opens the in-app browser and does not reach `onLinkReceived`.
- **iOS: `DashXSceneDelegate` does not see the link that launches the app.** It records links delivered to a running app, through `scene(_:openURLContexts:)` and `scene(_:continue:)`. A link that cold-starts a scene-based app arrives in `scene(_:willConnectTo:options:)`: call `DashX.processConnectionOptions(connectionOptions)` there. Otherwise that link is neither recorded nor attributed to its campaign. `Linking.getInitialURL()` is not a substitute on its own: React Native reads it from the application's launch options, so in a scene-based app it can resolve to `null` for a link iOS delivered to the scene. Pass its result to `DashX.processURL` or `DashX.setCampaignFromUrl` only if your app already hands the scene's launch URL to React Native, and only when it is not `null`.
- **iOS: `setIdentity(uid, null)` for the current uid keeps the held token** (dashx-ios 1.6.x cleared it). `reset()` clears it, but signs the user out as a whole. This comes from dashx-ios 1.7.0.

### Added

- **Campaign attribution.** `setCampaign({ source, medium, name, term, content })`, `setCampaignFromUrl(url)` and `clearCampaign()` attribute the session's events to a campaign, sent as the event context's `campaign` as the web SDK does with a landing page's utm_* parameters. The campaign lasts until the session ends (30 minutes without an event, 24 hours after it started, or `reset()`), and a new one replaces it.
- **Deep links and notification taps set the campaign themselves.** On iOS, `processURL`, `trackNotificationNavigation` and the links `DashXSceneDelegate` records set it from the link's utm_* parameters (dashx-ios 1.8.0); `DashXNotificationHandler.handleNotificationResponse` sets it from the tapped notification's link, without recording `Push Notification Tapped` a second time for apps that call `trackNotificationNavigation` from JavaScript. On Android, both deep link processing and notification taps set it (dashx-android 1.7.0 and later). Call `setCampaignFromUrl` only for links that do not go through these, and call `DashX.processConnectionOptions` in `scene(_:willConnectTo:options:)` for the link that cold-starts a scene-based iOS app.

### Changed

- **Android: dashx-android 1.8.0.** The module now depends on dashx-android 1.8.0 (was 1.5.3). `configure` opens encrypted preferences and loads the stored identity off the main thread, avoiding startup ANRs from a stalled Android Keystore; `setIdentity`, `reset`, `subscribe` and `unsubscribe` no longer block the main thread on it either. A logout interrupted before its identity write completed is recovered on the next launch. `subscribe()` registers the device for the account current when it was called: a `reset()`, `unsubscribe()` or account switch made before Firebase returns the token drops that subscribe, so call `subscribe()` again for the new account. `subscribe()` right after `reset()` or `unsubscribe()` waits for their cleanup instead of being dropped, and `subscribe()` after switching accounts with `setIdentity` registers the new account.

## [1.6.0] - 2026-12-05

### Added

- **`DashXTouchCapture`** for automatic tap capture. Wrap the app's root in it to send each tap on a touchable element as `$autocapture` with `eventType: 'touch'`, the element's `label`, `text`, `testID`, `accessibilityLabel`, `role` and `nativeID`, a readable `selector` such as `Pressable[testID=book-btn] > Text`, the last `screen` and the tap's `x` and `y`. Drags and multi-finger gestures are ignored, and nothing is sent until `configure` has been called. Options `maskAllText`, `ignoreLabels` and `maxElements`, and element props `dx-no-capture`, `dx-label` and `dx-capture-text`, control what is recorded. Text and accessibility labels are captured by default; `maskAllText`, `dx-capture-text`, `dx-no-capture` and `DashXNoCapture` control them. Text is read only from what the element renders. Inputs built on `TextInput`, native text input views and `secureTextEntry` fields are skipped automatically, as is text containing a card number or a hyphenated social security number. Fields that show typed or sensitive values outside a `TextInput`, such as OTP fields that render digits in their own views, must be wrapped in `DashXNoCapture`. `x` and `y` are the touch's rounded `pageX` and `pageY`. All values are strings, because the Android bridge sends event data as flat strings. The wrapper renders a `flex: 1` view, so it belongs at the app root. `DashXNoCapture` renders an opt-out boundary that React Native cannot flatten away. React Native Web is not supported; there the wrapper captures nothing.

## [1.5.5] — 2026-10-30

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.6.2 in your `ios/Podfile`**. `pod install` refuses the upgrade otherwise, because the podspec floor is now `>= 1.6.2`:

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.6.2'
   ```

### Fixed

- **iOS: no crash on a network interface without an address.** dashx-ios 1.6.2 skips an interface whose address is null when it collects the device's IP address for each event's system context. Before, that was a fatal Swift error, which JavaScript cannot catch. The dashx-ios floor is raised to 1.6.2 so apps cannot stay on the version with the crash.
- **Events tracked while signed out stay anonymous when they are retried after sign-in.** Both native SDKs replayed a queued event that had no account uid with the uid of whoever had signed in by then, crediting their account with it. dashx-android 1.5.3 and dashx-ios 1.6.2 keep the identity the event was queued with. The module now depends on dashx-android 1.5.3 (was 1.5.2).

## [1.5.4] — 2026-10-30

### Fixed

- **`trackNavigation` sends a screen view for each route instance.** It compared route names, so opening a second instance of the same screen (topic A → topic B, both `Topic`) and going back to the first sent one `$screen` instead of three. It now compares `route.key`, which React Navigation sets per instance, and falls back to the name for a route without one. A params change on the focused route still sends nothing, and the reported `$screen_name` is unchanged.

## [1.5.3] — 2026-10-30

### Fixed

- **Android: dashx-android 1.5.2.** The module now depends on dashx-android 1.5.2 (was 1.5.1). An unreadable value in the SDK's encrypted preferences no longer crashes the app from the advertising info refresh, which runs at `configure` and on every event in a background coroutine, and no longer makes `configure` fail on every launch; an unreadable stored user leaves the device anonymous until the next `identify`. Push `image` and `large_icon` are downsampled before decoding, so a large image cannot run the app out of memory, and the notification still shows its text when an image cannot be loaded. An exception from a notification tap or dismiss listener, including this module's bridge to `DashX.onNotificationClicked`, is now logged instead of crashing the app.

## [1.5.2] — 2026-10-30

### Fixed

- **Android: dashx-android 1.5.1.** The module now depends on dashx-android 1.5.1 (was 1.5.0). An unreadable value in the SDK's encrypted preferences no longer crashes the app: `subscribe()` threw from Firebase's token callback on the main thread, outside any JavaScript `try`/`catch`. Events that fail to send are retried during the session instead of at the next app launch, and the offline event queue no longer throws or drops events under concurrent use. Apps that declared dashx-android 1.5.1 themselves to get these fixes can drop that override.

## [1.5.1] — 2026-10-28

### Fixed

- **iOS: no more "JSON value '<null>' of type NSNull cannot be converted" errors in debug builds.** Under the new architecture, React Native logged one for every `null` argument passed to the native module. That included `screen()` and `track()` without data, so each `trackNavigation` screen view, and `setIdentity(null, …)`. Nullable arguments are now typed `id` on the native side. Events were always sent correctly; only the log noise is gone.
- **npm package contains only the SDK sources.** 1.5.0 was published with `yarn publish`, which ignores the `!` exclusions in `files` and shipped about 190 stray files. Publishing now goes through `npm publish`, guarded by `scripts/check-package.js`. The Gradle wrapper and Android unit tests are no longer in the package either.

## [1.5.0] — 2026-10-28

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.6.1 in your `ios/Podfile`**. `pod install` refuses the upgrade otherwise, because the podspec floor is now `>= 1.6.1`:

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.6.1'
   ```

### Breaking

- **Automatic events are renamed by the native SDKs**, now dashx-ios 1.6.1 and dashx-android 1.5.0. Screen views are `$screen` with the screen name in `$screen_name` (was `Screen Viewed` with `name`), `dx_deep_link_opened` is `Deep Link Opened` and `dx_notification_navigated` is `Push Notification Tapped`, with their data unchanged. Reports, flows or filters on the old names or the `name` key need updating. Lifecycle event names and keys are unchanged.

### Added

- **`DashX.enableLifecycleTracking()` on Android.** Previously iOS only (a no-op on Android). It now registers the dashx-android activity lifecycle callbacks with the application context. Call it after `configure`. With dashx-android 1.5.0 these are app-level: one launch event per cold start, `Application Opened` with `from_background` on return and `Application Backgrounded` on leaving, not one per Activity change.
- **`DashX.trackNavigation(navigationRef)`** for React Navigation. Sends a screen view for the current route once the `NavigationContainer` is ready, then one per change of the focused route's name, and returns a function that stops tracking. Screen views go through `DashX.screen`, which the native SDKs record as `$screen` with the route name in `$screen_name`. Route params are not sent. Works with any React Navigation version through its container ref, without a dependency on `@react-navigation/*`. Prefer it over native screen tracking: React Native screens are routes, not native view controllers or activities.

## [1.4.1] — 2026-05-06

### Required upgrade steps

1. **Bump the dashx-ios pod tag to 1.5.1 in your `ios/Podfile`** — `pod install` will refuse the upgrade otherwise (the podspec floor is now `>= 1.5.1`):

   ```ruby
   pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.5.1'
   ```

   The floor is required because earlier dashx-ios versions either fall back to silent-push on the backend (pre-1.3.0, throttled by iOS) or omit `.timeSensitive` from the authorization request (pre-1.5.1, causing `interruption-level: time-sensitive` payloads to silently downgrade and stay filterable by Focus / Reduce Interruptions / Scheduled Summary on iOS 18 / 26).

2. **Wire `fallbackToSettings: true` somewhere in your permission UI** to recover existing iOS users — fresh installs are auto-fixed by the upgrade, but users who already granted notification permission under the old SDK keep an `.authorized` state without the time-sensitive entitlement, and Apple's `requestAuthorization` is a one-shot grant that can't be silently upgraded. They have to flip the **Time Sensitive Notifications** toggle in iOS Settings themselves.

   ```js
   // From a "Notifications acting up?" affordance, or as a one-time
   // post-upgrade prompt:
   await DashX.requestNotificationPermission({ fallbackToSettings: true });
   ```

   When the user is already determined (granted or denied on iOS / permanently denied on Android), this opens the system notification settings page instead of firing a futile `requestAuthorization`. Without this step, your existing iOS users will keep experiencing the original "intermittent / second attempt works" symptom even after upgrading to 1.4.1.

### Migration

- **Consumers who subclass `DashXReactNativeModuleImpl`** and override `requestNotificationPermission(promise:)` need to update the override signature to `requestNotificationPermission(fallbackToSettings: Boolean, promise: Promise)`. Otherwise Kotlin's override resolution silently drops to the impl's version and your custom logic stops running. Same applies to anyone subclassing the new-arch / old-arch `DashXReactNativeModule` wrappers. Most consumers don't subclass these — flagged here for the few that do.

### Added

- **`DashX.requestNotificationPermission({ fallbackToSettings })`.** Optional flag, default `false`. When `true`, the SDK detects platform-specific dead-ends and opens the system notification-settings page instead of firing a futile prompt:
  - **iOS** — already granted or denied (iOS no-ops `requestAuthorization` in that state).
  - **Android** — `POST_NOTIFICATIONS` permanently denied (Android 13+, two-strikes rule). `requestPermissions()` auto-resolves DENIED without UI in that state.

  Existing call sites (`DashX.requestNotificationPermission()` with no arguments) compile and behave unchanged.

### Fixed

- **Foreground push duplicate-display race in `DashXNotificationHandler.handleRemoteNotification`.** Now short-circuits when the payload already carries `aps.alert`, letting iOS render the notification natively via NSE / `willPresent` instead of racing a duplicate `UNUserNotificationCenter.add(...)` against it. Without the short-circuit the local re-add could clobber the NSE-attached image or briefly flicker on screen.
- **Suspension race in the image-attached reconstruction path.** The `fetchCompletionHandler` now fires only after the async image download and the local `add()` both complete, with a 25-second budget under iOS's background-push limit. Previously the handler fired immediately while the download was still in flight, letting iOS suspend the process before the notification actually displayed.

## [1.4.0] — 2026-04-27

### Changed

- **`DashX.unsubscribe()` now returns `Promise<{ success: boolean }>`** (was `void`). Matches `@dashx/browser`'s shape exactly — apps using a Metro `.web.ts` resolver can now share a single typed callsite across web and native.

  **Migration**

  Most existing call sites continue to work unchanged:

  ```ts
  DashX.unsubscribe()                          // ✓ fire-and-forget still works
  await DashX.unsubscribe()                    // ✓ still works (return value just unused)
  const { success } = await DashX.unsubscribe()  // new capability
  ```

  Two situations to watch for after upgrading:

  - **Unhandled-rejection warnings.** Previously the native module surfaced errors only in its own logs; the JS API was silent. Now JS-side promise rejections fire on SDK-state problems (Firebase Messaging dependency missing, `configure()` not yet called) and transport failures (Firebase `deleteToken` failure, GraphQL / network errors). If you never caught errors before because there was nothing to catch, a fire-and-forget `DashX.unsubscribe()` may now surface "Possible Unhandled Promise Rejection" warnings in your console. Wrap with `.catch(...)` or `try / await` if those warnings are noisy.
  - **TypeScript `: void` annotations.** `const x: void = DashX.unsubscribe()` no longer compiles. Vanishingly rare in practice but worth a grep.

  **What the resolved value means**

  - **`success: true`** — backend found and unsubscribed a matching contact.
  - **`success: false`** — non-error outcome meaning "no matching contact found"; typically the anonymous UID rotated since subscribe, the FCM token is stale, the contact is already unsubscribed, or `unsubscribe()` was called on a device that never subscribed in this session. The device ends up unsubscribed in either case; the boolean is useful for diagnostics and analytics.
  - **Promise rejection** — distinct from `success: false` so callers can branch on SDK-misuse vs legitimate no-match.

- **Native pin bumps to pick up the underlying schema change:**
  - `android/build.gradle` → `com.dashx:dashx-android` `1.2.7` → `1.2.8`. The bridge now passes `onSuccess` / `onError(DashXError)` callbacks to the native `DashX.unsubscribe(...)` and resolves/rejects the JS promise accordingly.
  - iOS pod consumers should bump `pod 'DashX/SDK'` to `:tag => '1.5.0'` in their Podfile. The bridge now calls `DashX.unsubscribe { result in ... }` and resolves/rejects the JS promise from the `Result<Bool, Error>` completion.

## [1.3.2] — 2026-04-22

### Added
- **`DashX.onPushNotificationReceived(callback)`** — new name for registering a foreground push listener. Same signature, same subscription shape; matches the `@dashx/browser` API so cross-platform apps using a Metro `.web.ts` wrapper can share the callsite.

### Deprecated
- **`DashX.onMessageReceived(callback)`** is now a deprecated alias of `onPushNotificationReceived` and logs a one-time `console.warn` on first call. The name leaked up from Android's Firebase `FirebaseMessagingService.onMessageReceived` override and was ambiguous in the DashX domain ("message" overloaded with `trackMessage` and in-app notifications). Scheduled for removal in the next major version.

## [1.3.1] — 2026-04-21

### Added
- **`DashX.onNotificationClicked` now fires on Android.** Previously only wired on iOS — the Android bridge didn't register a `DashXNotificationListener` with the SDK, so JS listeners never received tap events. The bridge now registers a listener in `DashXReactNativeModuleImpl.initialize()` and emits a `notificationClicked` event matching the iOS shape: `{ notification, action, actionIdentifier }`. `actionIdentifier` is the tapped button's identifier (body tap → empty string, matching iOS's always-a-string contract).
- Android JVM unit tests for the kotlinx-serialization conversion helpers (`Utils.kt`) — 16 tests covering all primitive types, nested objects/arrays, null handling, round-trips, and regression cases for the two pre-migration crash paths. Runs as a dedicated `android-test` CI job on PRs to `develop` and pushes to `main`.

### Changed
- **Android JSON handling consolidated on kotlinx-serialization.** Removed the Gson dependency and the `org.json`-shaped helpers (`MapUtil.java`, `ArrayUtil.java`), rewrote `Utils.kt` to use kotlinx `JsonObject` / `JsonArray` end-to-end. Matches how dashx-android itself serializes (its Apollo scalar mapping is `kotlinx.serialization.json.JsonObject`), eliminates the string round-trips the previous cross-library code was doing, and removes a class of bugs where three JSON libraries coexisted. Internal helper signatures changed (`convertMapToJson` now returns `JsonObject?`, `convertJsonToMap` now takes `JsonObject?`); consumer JS API is unchanged.
- `android/build.gradle` dep on `com.dashx:dashx-android` bumped `1.2.6` → `1.2.7` to receive the new 3-arg `onNotificationClicked(payload, action, actionIdentifier)` listener overload.

### Fixed
- `uploadAsset` / `fetchAsset` on Android previously failed to compile against `@dashx/react-native` due to a type mismatch in the TurboModule-migration callsite (`org.json.JSONObject` passed to a Gson `JsonObject`-typed helper, introduced in 1.2.0's TurboModule PR and never caught because no Android consumer had built the bridge since). Fixed by the Gson → kotlinx migration described above.

## [1.3.0] — 2026-04-20

### Breaking
- **`DashX` pod → `DashX/SDK`.** The podspec now depends on the `DashX/SDK` subspec of [dashx-ios 1.4.0+](https://github.com/dashxhq/dashx-ios) with no version constraint. Consumers must update their Podfile:
  ```ruby
  # before
  pod 'DashX', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.1.9'

  # after
  pod 'DashX/SDK', :git => 'https://github.com/dashxhq/dashx-ios.git', :tag => '1.4.0'
  ```
- **`FirebaseMessaging` is now a hard dependency.** Previously the bridge guarded Firebase usage with `#if canImport(FirebaseMessaging)`, but `canImport` doesn't see consumer-Podfile pods at this pod's compile time, so the guard silently elided every FCM code path — push registration stopped working on fresh installs. Consumers must enable modular headers in their Podfile:
  ```ruby
  use_modular_headers!
  # or, per-pod:
  pod 'FirebaseMessaging', :modular_headers => true
  ```

### Added
- `DashX.onNotificationClicked(callback)` — fires when the user taps a DashX notification or one of its action buttons. Callback receives `{ notification, action, actionIdentifier }` where `action` is a resolved `NavigationAction` (`deepLink` / `screen` / `richLanding` / `clickAction`) or `null`.
- `DashXNotificationResponseResult.navigationAction` — new Swift-only field on the helper result type returned by `DashXNotificationHandler.handleNotificationResponse(_:)`.
- `NotificationClickedEvent` exported from `index.d.ts`.

### Fixed
- **iOS dev builds silently failing to receive pushes.** `Messaging.messaging().setAPNSToken(_, type: .unknown)` sometimes mis-tagged the APNs environment on dev-signed binaries, producing an FCM token whose pushes 410'd at Apple. The bridge now forces `.sandbox` in `DEBUG` configurations and `.prod` otherwise.
- **`DashX.setIdentity(uid, token)` now passes `null` / `""` / `undefined` through to the native SDK unchanged** (apart from normalizing `undefined → null`, since the RN bridge can't carry `undefined`). Previously the JS wrapper threw on `null` / `""` / `undefined` for `uid`, contradicting the nullable signatures on iOS (`NSString?`) and Android (`String?`). TypeScript signature updated: `setIdentity(uid: string | null, token?: string | null): void`.

## [1.2.0] — 2026-04-16

Previous release — see git log.

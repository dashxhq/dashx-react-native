package com.dashx.rn.sdk

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.dashx.rn.sdk.util.*
import com.dashx.android.DashX
import com.dashx.android.DashXActivityLifecycleCallbacks
import com.dashx.android.DashXLog
import com.dashx.android.DashXLog.LogLevel
import com.dashx.android.data.Asset
import com.dashx.android.push.DashXLiveNotificationDismissPolicy
import com.dashx.android.push.DashXLiveNotificationDismissalScope
import com.dashx.android.push.DashXLiveNotificationOptions
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject

class DashXReactNativeModuleImpl(private val reactContext: ReactApplicationContext) {
    private val tag = DashXReactNativeModuleImpl::class.java.simpleName

    private val lifecycleEventListener = object : LifecycleEventListener {
        override fun onHostResume() {
            DashXNotificationClickedListener.flushIfReady(reactContext)
        }

        override fun onHostPause() {}

        override fun onHostDestroy() {}
    }

    fun initialize() {
        MessageReceivedEventHolder.reactContext = reactContext
        reactContext.addLifecycleEventListener(lifecycleEventListener)
        DashXNotificationClickedListener.attach(reactContext)
        DashX.registerNotificationListener(DashXNotificationClickedListener)
    }

    fun invalidate() {
        MessageReceivedEventHolder.reactContext = null
        reactContext.removeLifecycleEventListener(lifecycleEventListener)
        DashXNotificationClickedListener.detach(reactContext)
    }

    fun setNotificationClickListenerReady(ready: Boolean) {
        DashXNotificationClickedListener.setListenerReady(reactContext, ready)
    }

    fun addListener(eventName: String) {
        DashXNotificationClickedListener.onListenerAdded(reactContext, eventName)
    }

    fun removeListeners(count: Double) {
        DashXNotificationClickedListener.onListenersRemoved(reactContext, count.toInt())
    }

    fun setLogLevel(level: Double) {
        // JS contract: 0 = off, 1 = errors, 2 = debug
        // Native SDK:  OFF = -1, ERROR = 0, INFO = 1, DEBUG = 2
        val logLevel = when (level.toInt()) {
            0 -> LogLevel.OFF
            1 -> LogLevel.ERROR
            2 -> LogLevel.DEBUG
            else -> LogLevel.OFF
        }
        DashXLog.setLogLevel(logLevel)
    }

    fun configure(options: ReadableMap) {
        createDefaultNotificationChannel()
        DashX.configure(
            reactContext,
            options.getString("publicKey")!!,
            options.getStringIfPresent("baseURI"),
            options.getStringIfPresent("targetEnvironment")
        )
    }

    private fun createDefaultNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val notificationManager = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        val existing = notificationManager.getNotificationChannel(DEFAULT_CHANNEL_ID)
        if (existing != null) return

        val channel = NotificationChannel(
            DEFAULT_CHANNEL_ID,
            DEFAULT_CHANNEL_NAME,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            enableVibration(true)
            setShowBadge(true)
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        }
        notificationManager.createNotificationChannel(channel)
    }

    fun identify(options: ReadableMap?) {
        val optionsHashMap = options?.toHashMap()
            ?.filterValues { it != null }
            ?.mapValues { it.value.toString() }
        DashX.identify(optionsHashMap?.let { HashMap(it) })
    }

    fun setIdentity(uid: String?, token: String?) {
        DashX.setIdentity(uid, token)
    }

    fun reset() {
        DashX.reset()
    }

    fun track(event: String, data: ReadableMap?) {
        val jsonData = try {
            data?.toHashMap()
                ?.filterValues { it != null }
                ?.mapValues { it.value.toString() }
                ?.let { HashMap(it) }
        } catch (e: Exception) {
            DashXLog.d(tag, "Failed to convert track data, sending event without data: ${e.message}")
            null
        }

        DashX.track(event, jsonData)
    }

    fun screen(screenName: String, data: ReadableMap?) {
        val screenData = data?.toHashMap()
            ?.filterValues { it != null }
            ?.mapValues { it.value.toString() }
            ?.let { HashMap(it) }
            ?: HashMap()
        DashX.screen(screenName, screenData)
    }

    fun setCampaign(campaign: ReadableMap) {
        fun value(key: String) = if (campaign.hasKey(key) && campaign.getType(key) == ReadableType.String) campaign.getString(key) else null
        DashX.setCampaign(
            source = value("source"),
            medium = value("medium"),
            name = value("name"),
            term = value("term"),
            content = value("content")
        )
    }

    fun setCampaignFromUrl(url: String) {
        DashX.setCampaignFromUrl(url)
    }

    fun clearCampaign() {
        DashX.clearCampaign()
    }

    fun fetchRecord(urn: String, options: ReadableMap?, promise: Promise) {
        val preview = options?.getBooleanIfPresent("preview")
        val language = options?.getStringIfPresent("language")
        val fields = try {
            convertReadableArrayToKJsonList(options?.getArray("fields"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing fields: ${e.message}")
            return
        }
        val include = try {
            convertReadableArrayToKJsonList(options?.getArray("include"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing include: ${e.message}")
            return
        }
        val exclude = try {
            convertReadableArrayToKJsonList(options?.getArray("exclude"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing exclude: ${e.message}")
            return
        }

        DashX.fetchRecord(
            urn = urn,
            preview = preview,
            language = language,
            fields = fields,
            include = include,
            exclude = exclude,
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            },
            onSuccess = {
                promise.resolve(convertJsonToMap(it))
            }
        )
    }

    fun searchRecords(resource: String, options: ReadableMap?, promise: Promise) {
        val jsonFilter = try {
            convertMapToJson(options?.getMap("filter"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing filter: ${e.message}")
            return
        }
        val order = try {
            convertReadableArrayToKJsonList(options?.getArray("order"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing order: ${e.message}")
            return
        }
        val limit = options?.getIntIfPresent("limit")
        val preview = options?.getBooleanIfPresent("preview")
        val language = options?.getStringIfPresent("language")
        val fields = try {
            convertReadableArrayToKJsonList(options?.getArray("fields"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing fields: ${e.message}")
            return
        }
        val include = try {
            convertReadableArrayToKJsonList(options?.getArray("include"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing include: ${e.message}")
            return
        }
        val exclude = try {
            convertReadableArrayToKJsonList(options?.getArray("exclude"))
        } catch (e: Exception) {
            DashXLog.d(tag, e.message)
            promise.reject(E_UNSPECIFIED, "Error parsing exclude: ${e.message}")
            return
        }

        DashX.searchRecords(
            resource = resource,
            filter = jsonFilter,
            order = order,
            limit = limit,
            preview = preview,
            language = language,
            fields = fields,
            include = include,
            exclude = exclude,
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            },
            onSuccess = { records ->
                val readableArray = Arguments.createArray()
                records.forEach {
                    readableArray.pushMap(convertJsonToMap(it))
                }
                promise.resolve(readableArray)
            }
        )
    }

    fun fetchStoredPreferences(promise: Promise) {
        DashX.fetchStoredPreferences(
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            },
            // The SDK hands back a typed wrapper whose `preferenceData`
            // field is the raw kotlinx `JsonObject`. Unwrap and flatten so
            // the JS side receives the prefs directly — matches how the iOS
            // bridge resolves `DashXClient.fetchStoredPreferences`.
            onSuccess = { content ->
                promise.resolve(convertJsonToMap(content.preferenceData))
            }
        )
    }

    fun saveStoredPreferences(preferenceData: ReadableMap?, promise: Promise) {
        // A null/empty payload maps to an empty JSON object — matches the
        // SDK's "I received preferences but they're empty" contract and
        // replaces a pre-migration NPE path that crashed when the caller
        // passed `null`.
        val preferencesJson = convertMapToJson(preferenceData) ?: buildJsonObject { }

        DashX.saveStoredPreferences(
            preferencesJson,
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            },
            // Mutation response is just `{ success: Boolean }` — resolve the
            // Promise with that Boolean, matching what the iOS bridge does.
            onSuccess = { content ->
                promise.resolve(content.success)
            }
        )
    }

    fun subscribe() {
        DashX.subscribe()
    }

    fun unsubscribe(promise: Promise) {
        DashX.unsubscribe(
            onSuccess = { didUnsubscribe ->
                val result = Arguments.createMap().apply {
                    putBoolean("success", didUnsubscribe)
                }
                promise.resolve(result)
            },
            onError = { promise.reject(E_UNSPECIFIED, it.message) }
        )
    }

    fun enableLifecycleTracking() {
        // The SDK's tracking flags are unsynchronized statics read on the main thread.
        val application = reactContext.applicationContext
        UiThreadUtil.runOnUiThread {
            DashXActivityLifecycleCallbacks.enableActivityLifecycleTracking(application)
        }
    }

    // --- iOS-only methods: no-op stubs on Android (JS guards prevent these from being called) ---

    fun enableAdTracking() {
        // iOS-only; no-op on Android
    }

    fun processURL(url: String, source: String?, forwardToLinkHandler: Boolean) {
        // iOS-only; no-op on Android
    }

    fun trackNotificationNavigation(action: ReadableMap?, notificationId: String?) {
        // iOS-only; no-op on Android
    }

    fun uploadAsset(filePath: String, resource: String, attribute: String, promise: Promise) {
        val file = java.io.File(filePath)
        DashX.uploadAsset(
            file = file,
            resource = resource,
            attribute = attribute,
            onSuccess = { asset ->
                try {
                    // `Asset` is `@Serializable` — go straight to a
                    // `JsonElement` tree without the string + parser hop.
                    promise.resolve(convertJsonToMap(Json.encodeToJsonElement(asset).jsonObject))
                } catch (e: Exception) {
                    promise.resolve(null)
                }
            },
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            }
        )
    }

    fun fetchAsset(assetId: String, promise: Promise) {
        DashX.fetchAsset(
            assetId = assetId,
            onSuccess = { asset ->
                try {
                    promise.resolve(convertJsonToMap(Json.encodeToJsonElement(asset).jsonObject))
                } catch (e: Exception) {
                    promise.resolve(null)
                }
            },
            onError = {
                promise.reject(E_UNSPECIFIED, it.message)
            }
        )
    }

    fun requestNotificationPermission(fallbackToSettings: Boolean, promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            promise.resolve(PERMISSION_AUTHORIZED)
            return
        }

        val alreadyGranted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (alreadyGranted) {
            promise.resolve(PERMISSION_AUTHORIZED)
            return
        }

        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject(E_UNSPECIFIED, "No current activity to request permission from")
            return
        }

        // "Permanently denied" detection on Android 13+: we asked at least
        // once before AND the system says we shouldn't show a rationale.
        // In that state `requestPermissions()` auto-resolves DENIED without
        // any UI, so re-prompting is futile — Settings is the only path.
        val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val previouslyRequested = prefs.getBoolean(KEY_PERMISSION_REQUESTED, false)
        val permanentlyDenied = previouslyRequested && !ActivityCompat.shouldShowRequestPermissionRationale(
            activity,
            Manifest.permission.POST_NOTIFICATIONS
        )

        if (fallbackToSettings && permanentlyDenied) {
            openAppNotificationSettings()
            promise.resolve(PERMISSION_DENIED)
            return
        }

        val permAwareActivity = activity as? PermissionAwareActivity
        if (permAwareActivity == null) {
            promise.reject(E_UNSPECIFIED, "Activity does not support permission requests")
            return
        }

        prefs.edit()
            .putBoolean(KEY_PERMISSION_REQUESTED, true)
            .apply()

        val listener = PermissionListener { requestCode, _, grantResults ->
            if (requestCode != NOTIFICATION_PERMISSION_REQUEST_CODE) return@PermissionListener false
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            promise.resolve(if (granted) PERMISSION_AUTHORIZED else PERMISSION_DENIED)
            true
        }

        permAwareActivity.requestPermissions(
            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
            NOTIFICATION_PERMISSION_REQUEST_CODE,
            listener
        )
    }

    private fun openAppNotificationSettings() {
        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    fun getNotificationPermissionStatus(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            promise.resolve(PERMISSION_AUTHORIZED)
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            promise.resolve(PERMISSION_AUTHORIZED)
        } else {
            val wasRequested = reactContext
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_PERMISSION_REQUESTED, false)
            promise.resolve(if (wasRequested) PERMISSION_DENIED else PERMISSION_NOT_DETERMINED)
        }
    }

    /** Live Notifications need no setup on Android: DashX pushes them to the device's push contact. */
    fun setupLiveNotifications(promise: Promise) {
        promise.resolve(null)
    }

    fun startLiveNotification(
        notificationKey: String,
        attributes: ReadableMap?,
        state: ReadableMap,
        notificationType: String?,
        options: ReadableMap?,
        promise: Promise
    ) {
        val stateJson = convertMapToJson(state) ?: JsonObject(emptyMap())
        DashX.startLiveNotification(
            notificationKey,
            notificationType ?: DEFAULT_NOTIFICATION_TYPE,
            stateJson,
            convertMapToJson(attributes),
            liveNotificationOptions(options)
        )
        promise.resolve(WritableFactory.createMap().apply { putString("notificationKey", notificationKey) })
    }

    fun isLiveNotificationDismissed(notificationKey: String, promise: Promise) {
        promise.resolve(DashX.isLiveNotificationDismissed(notificationKey))
    }

    fun updateLiveNotification(notificationKey: String, state: ReadableMap, promise: Promise) {
        DashX.updateLiveNotification(notificationKey, convertMapToJson(state) ?: JsonObject(emptyMap()))
        promise.resolve(null)
    }

    fun endLiveNotification(notificationKey: String, state: ReadableMap?, dismissPolicy: ReadableMap?, promise: Promise) {
        DashX.endLiveNotification(notificationKey, convertMapToJson(state), dismissPolicy(dismissPolicy))
        promise.resolve(null)
    }

    fun canPostPromotedNotifications(promise: Promise) {
        promise.resolve(DashX.canPostPromotedNotifications())
    }

    fun openPromotedNotificationSettings(promise: Promise) {
        DashX.openPromotedNotificationSettings(reactContext.currentActivity ?: reactContext)
        promise.resolve(null)
    }

    companion object {
        const val NAME = "DashXReactNative"
        private const val E_UNSPECIFIED = "EUNSPECIFIED"

        /** The type DashX starts notifications with by default, rendered by `DashXDefaultActivityAttributes` on iOS. */
        private const val DEFAULT_NOTIFICATION_TYPE = "DashXDefaultActivityAttributes"

        internal fun dismissPolicy(policy: ReadableMap?): DashXLiveNotificationDismissPolicy {
            val kind = policy?.getStringIfPresent("kind")
            return when (kind) {
                "IMMEDIATE" -> DashXLiveNotificationDismissPolicy.IMMEDIATE
                "AFTER_SECONDS" -> policy?.getIntIfPresent("afterSeconds")
                    ?.let { DashXLiveNotificationDismissPolicy.afterSeconds(it) }
                    ?: DashXLiveNotificationDismissPolicy.DEFAULT
                else -> DashXLiveNotificationDismissPolicy.DEFAULT
            }
        }

        internal fun liveNotificationOptions(options: ReadableMap?): DashXLiveNotificationOptions {
            if (options == null) return DashXLiveNotificationOptions.DEFAULT
            val scope = when (options.getStringIfPresent("dismissalScope")) {
                "KEY" -> DashXLiveNotificationDismissalScope.KEY
                else -> DashXLiveNotificationDismissalScope.RUN
            }
            return DashXLiveNotificationOptions(scope, options.getIntIfPresent("dismissalHoldSeconds"))
        }

        private const val DEFAULT_CHANNEL_ID = "default_dashx_notification_channel"
        private const val DEFAULT_CHANNEL_NAME = "Notifications"

        private const val NOTIFICATION_PERMISSION_REQUEST_CODE = 3571

        private const val PREFS_NAME = "dashx_rn_prefs"
        private const val KEY_PERMISSION_REQUESTED = "notification_permission_requested"

        // Mirrors iOS UNAuthorizationStatus values used by the JS layer.
        private const val PERMISSION_NOT_DETERMINED = 0
        private const val PERMISSION_DENIED = 1
        private const val PERMISSION_AUTHORIZED = 2
    }
}

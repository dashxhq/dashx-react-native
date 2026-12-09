package com.dashx.rn.sdk

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

class DashXReactNativeModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val impl = DashXReactNativeModuleImpl(reactContext)

    override fun getName(): String = DashXReactNativeModuleImpl.NAME

    override fun initialize() {
        super.initialize()
        impl.initialize()
    }

    override fun invalidate() {
        impl.invalidate()
        super.invalidate()
    }

    @ReactMethod
    fun configure(options: ReadableMap) = impl.configure(options)

    @ReactMethod
    fun identify(options: ReadableMap?) = impl.identify(options)

    @ReactMethod
    fun setIdentity(uid: String?, token: String?) = impl.setIdentity(uid, token)

    @ReactMethod
    fun reset() = impl.reset()

    @ReactMethod
    fun track(event: String, data: ReadableMap?) = impl.track(event, data)

    @ReactMethod
    fun screen(screenName: String, data: ReadableMap?) = impl.screen(screenName, data)

    @ReactMethod
    fun setCampaign(campaign: ReadableMap) = impl.setCampaign(campaign)

    @ReactMethod
    fun setCampaignFromUrl(url: String) = impl.setCampaignFromUrl(url)

    @ReactMethod
    fun clearCampaign() = impl.clearCampaign()

    @ReactMethod
    fun fetchRecord(urn: String, options: ReadableMap?, promise: Promise) =
        impl.fetchRecord(urn, options, promise)

    @ReactMethod
    fun searchRecords(resource: String, options: ReadableMap?, promise: Promise) =
        impl.searchRecords(resource, options, promise)

    @ReactMethod
    fun fetchStoredPreferences(promise: Promise) = impl.fetchStoredPreferences(promise)

    @ReactMethod
    fun saveStoredPreferences(preferenceData: ReadableMap?, promise: Promise) =
        impl.saveStoredPreferences(preferenceData, promise)

    @ReactMethod
    fun subscribe() = impl.subscribe()

    @ReactMethod
    fun unsubscribe(promise: Promise) = impl.unsubscribe(promise)

    @ReactMethod
    fun setLogLevel(level: Double) = impl.setLogLevel(level)

    @ReactMethod
    fun enableLifecycleTracking() = impl.enableLifecycleTracking()

    @ReactMethod
    fun enableAdTracking() = impl.enableAdTracking()

    @ReactMethod
    fun processURL(url: String, source: String?, forwardToLinkHandler: Boolean) =
        impl.processURL(url, source, forwardToLinkHandler)

    @ReactMethod
    fun trackNotificationNavigation(action: ReadableMap?, notificationId: String?) =
        impl.trackNotificationNavigation(action, notificationId)

    @ReactMethod
    fun uploadAsset(filePath: String, resource: String, attribute: String, promise: Promise) =
        impl.uploadAsset(filePath, resource, attribute, promise)

    @ReactMethod
    fun fetchAsset(assetId: String, promise: Promise) = impl.fetchAsset(assetId, promise)

    @ReactMethod
    fun requestNotificationPermission(fallbackToSettings: Boolean, promise: Promise) =
        impl.requestNotificationPermission(fallbackToSettings, promise)

    @ReactMethod
    fun getNotificationPermissionStatus(promise: Promise) =
        impl.getNotificationPermissionStatus(promise)

    @ReactMethod
    fun setNotificationClickListenerReady(ready: Boolean) =
        impl.setNotificationClickListenerReady(ready)

    @ReactMethod
    fun setupLiveActivities(promise: Promise) = impl.setupLiveActivities(promise)

    @ReactMethod
    fun startLiveActivity(
        activityKey: String,
        attributes: ReadableMap?,
        state: ReadableMap,
        activityType: String?,
        promise: Promise
    ) = impl.startLiveActivity(activityKey, attributes, state, activityType, promise)

    @ReactMethod
    fun updateLiveActivity(activityKey: String, state: ReadableMap, promise: Promise) =
        impl.updateLiveActivity(activityKey, state, promise)

    @ReactMethod
    fun endLiveActivity(activityKey: String, state: ReadableMap?, dismissPolicy: ReadableMap?, promise: Promise) =
        impl.endLiveActivity(activityKey, state, dismissPolicy, promise)

    @ReactMethod
    fun canPostPromotedNotifications(promise: Promise) = impl.canPostPromotedNotifications(promise)

    @ReactMethod
    fun openPromotedNotificationSettings(promise: Promise) = impl.openPromotedNotificationSettings(promise)

    @ReactMethod
    fun addListener(eventName: String) = impl.addListener(eventName)

    @ReactMethod
    fun removeListeners(count: Double) = impl.removeListeners(count)
}

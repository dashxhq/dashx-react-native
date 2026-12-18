package com.dashx.rn.sdk

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap

class DashXReactNativeModule(reactContext: ReactApplicationContext) :
    NativeDashXReactNativeSpec(reactContext) {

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

    override fun configure(options: ReadableMap) = impl.configure(options)

    override fun identify(options: ReadableMap?) = impl.identify(options)

    override fun setIdentity(uid: String?, token: String?) = impl.setIdentity(uid, token)

    override fun reset() = impl.reset()

    override fun track(event: String, data: ReadableMap?) = impl.track(event, data)

    override fun screen(screenName: String, data: ReadableMap?) = impl.screen(screenName, data)

    override fun setCampaign(campaign: ReadableMap) = impl.setCampaign(campaign)

    override fun setCampaignFromUrl(url: String) = impl.setCampaignFromUrl(url)

    override fun clearCampaign() = impl.clearCampaign()

    override fun fetchRecord(urn: String, options: ReadableMap?, promise: Promise) =
        impl.fetchRecord(urn, options, promise)

    override fun searchRecords(resource: String, options: ReadableMap?, promise: Promise) =
        impl.searchRecords(resource, options, promise)

    override fun fetchStoredPreferences(promise: Promise) = impl.fetchStoredPreferences(promise)

    override fun saveStoredPreferences(preferenceData: ReadableMap?, promise: Promise) =
        impl.saveStoredPreferences(preferenceData, promise)

    override fun subscribe() = impl.subscribe()

    override fun unsubscribe(promise: Promise) = impl.unsubscribe(promise)

    override fun setLogLevel(level: Double) = impl.setLogLevel(level)

    override fun enableLifecycleTracking() = impl.enableLifecycleTracking()

    override fun enableAdTracking() = impl.enableAdTracking()

    override fun processURL(url: String, source: String?, forwardToLinkHandler: Boolean) =
        impl.processURL(url, source, forwardToLinkHandler)

    override fun trackNotificationNavigation(action: ReadableMap?, notificationId: String?) =
        impl.trackNotificationNavigation(action, notificationId)

    override fun uploadAsset(
        filePath: String,
        resource: String,
        attribute: String,
        promise: Promise
    ) = impl.uploadAsset(filePath, resource, attribute, promise)

    override fun fetchAsset(assetId: String, promise: Promise) = impl.fetchAsset(assetId, promise)

    override fun requestNotificationPermission(fallbackToSettings: Boolean, promise: Promise) =
        impl.requestNotificationPermission(fallbackToSettings, promise)

    override fun getNotificationPermissionStatus(promise: Promise) =
        impl.getNotificationPermissionStatus(promise)

    override fun setNotificationClickListenerReady(ready: Boolean) =
        impl.setNotificationClickListenerReady(ready)

    override fun setupLiveNotifications(promise: Promise) = impl.setupLiveNotifications(promise)

    override fun startLiveNotification(
        notificationKey: String,
        attributes: ReadableMap,
        state: ReadableMap,
        notificationType: String?,
        options: ReadableMap?,
        promise: Promise
    ) = impl.startLiveNotification(notificationKey, attributes, state, notificationType, options, promise)

    override fun isLiveNotificationDismissed(notificationKey: String, promise: Promise) =
        impl.isLiveNotificationDismissed(notificationKey, promise)

    override fun updateLiveNotification(notificationKey: String, state: ReadableMap, promise: Promise) =
        impl.updateLiveNotification(notificationKey, state, promise)

    override fun endLiveNotification(
        notificationKey: String,
        state: ReadableMap?,
        dismissPolicy: ReadableMap?,
        promise: Promise
    ) = impl.endLiveNotification(notificationKey, state, dismissPolicy, promise)

    override fun canPostPromotedNotifications(promise: Promise) = impl.canPostPromotedNotifications(promise)

    override fun openPromotedNotificationSettings(promise: Promise) =
        impl.openPromotedNotificationSettings(promise)

    override fun addListener(eventName: String) = impl.addListener(eventName)

    override fun removeListeners(count: Double) = impl.removeListeners(count)
}

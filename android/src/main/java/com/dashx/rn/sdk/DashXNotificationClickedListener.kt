package com.dashx.rn.sdk

import com.dashx.android.DashXLog
import com.dashx.android.DashXNotificationListener
import com.dashx.android.DashXPayload
import com.dashx.android.NavigationAction
import com.dashx.rn.sdk.util.WritableFactory
import com.dashx.rn.sdk.util.convertJsonToMap
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject

internal const val MAX_PENDING_NOTIFICATION_CLICKS = 10

internal data class PendingNotificationClick(
    val payload: DashXPayload,
    val action: NavigationAction?,
    val actionIdentifier: String?
)

internal interface NotificationClickSink {
    fun isActive(): Boolean
    fun emit(eventName: String, body: WritableMap): Boolean
}

internal class NotificationClickDispatcher(
    private val maxPending: Int = MAX_PENDING_NOTIFICATION_CLICKS
) {
    private val lock = Any()
    private var owner: Any? = null
    private var sink: NotificationClickSink? = null
    private var listenerReady = false
    private var flushing = false
    private val pending = ArrayDeque<PendingNotificationClick>()

    fun onNotificationClicked(
        payload: DashXPayload,
        action: NavigationAction?,
        actionIdentifier: String?
    ): Boolean {
        val click = PendingNotificationClick(payload, action, actionIdentifier)
        val shouldDrain = synchronized(lock) {
            if (pending.size >= maxPending) {
                pending.removeFirst()
            }
            pending.addLast(click)
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }

        return false
    }

    fun attach(owner: Any, sink: NotificationClickSink) {
        synchronized(lock) {
            this.owner = owner
            this.sink = sink
            this.listenerReady = false
        }
    }

    fun detach(owner: Any) {
        synchronized(lock) {
            if (this.owner === owner) {
                this.owner = null
                this.sink = null
                this.listenerReady = false
            }
        }
    }

    fun setListenerReady(owner: Any, ready: Boolean) {
        val shouldDrain = synchronized(lock) {
            if (this.owner !== owner) return
            this.listenerReady = ready
            if (!ready) return
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }
    }

    fun flushIfReady(owner: Any) {
        val shouldDrain = synchronized(lock) {
            if (this.owner !== owner) return
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }
    }

    private fun startDrainLocked(): Boolean {
        val current = sink
        if (flushing || pending.isEmpty() || current == null || !listenerReady || !current.isActive()) {
            return false
        }
        flushing = true
        return true
    }

    private fun drain() {
        while (true) {
            val target: NotificationClickSink
            val click: PendingNotificationClick
            synchronized(lock) {
                val current = sink
                if (current == null || !listenerReady || !current.isActive() || pending.isEmpty()) {
                    flushing = false
                    return
                }
                target = current
                click = pending.removeFirst()
            }

            val body = buildEventBodyOrNull(click) ?: continue

            if (!emitBody(target, body)) {
                val retryOnReplacement = synchronized(lock) {
                    if (pending.size < maxPending) {
                        pending.addFirst(click)
                    }
                    val current = sink
                    if (current != null && current !== target && listenerReady && current.isActive()) {
                        true
                    } else {
                        flushing = false
                        false
                    }
                }
                if (!retryOnReplacement) {
                    return
                }
            }
        }
    }

    private fun buildEventBodyOrNull(click: PendingNotificationClick): WritableMap? {
        return try {
            buildEventBody(click)
        } catch (t: Throwable) {
            runCatching {
                DashXLog.e(TAG, "Dropping $EVENT_NAME with unconvertible payload: ${t.message}")
            }
            null
        }
    }

    private fun emitBody(target: NotificationClickSink, body: WritableMap): Boolean {
        return try {
            target.emit(EVENT_NAME, body)
        } catch (t: Throwable) {
            runCatching {
                DashXLog.e(TAG, "Failed to emit $EVENT_NAME: ${t.message}")
            }
            false
        }
    }

    internal fun buildEventBody(click: PendingNotificationClick): WritableMap {
        return WritableFactory.createMap().apply {
            putMap("notification", payloadToMap(click.payload))
            if (click.action != null) {
                putMap("action", actionToMap(click.action))
            } else {
                putNull("action")
            }
            putString("actionIdentifier", click.actionIdentifier ?: "")
        }
    }

    private fun payloadToMap(payload: DashXPayload): WritableMap {
        val jsonObject = Json.encodeToJsonElement(DashXPayload.serializer(), payload).jsonObject
        return convertJsonToMap(jsonObject) ?: WritableFactory.createMap()
    }

    private fun actionToMap(action: NavigationAction): WritableMap {
        val map = WritableFactory.createMap()
        when (action) {
            is NavigationAction.DeepLink -> {
                map.putString("type", "deepLink")
                map.putString("url", action.url)
            }
            is NavigationAction.Screen -> {
                map.putString("type", "screen")
                map.putString("name", action.name)
                action.data?.let { data ->
                    val dataMap = WritableFactory.createMap()
                    for ((key, value) in data) {
                        dataMap.putString(key, value)
                    }
                    map.putMap("data", dataMap)
                }
            }
            is NavigationAction.RichLanding -> {
                map.putString("type", "richLanding")
                map.putString("url", action.url)
            }
            is NavigationAction.ClickAction -> {
                map.putString("type", "clickAction")
                map.putString("action", action.action)
            }
        }
        return map
    }

    companion object {
        const val EVENT_NAME = "notificationClicked"
        private const val TAG = "DashXNotificationClickedListener"
    }
}

/**
 * Bridges dashx-android's [DashXNotificationListener.onNotificationClicked]
 * hook to JS `DashX.onNotificationClicked(...)`. Registered at process startup
 * by [DashXNotificationClickInitProvider] (and idempotently in
 * [DashXReactNativeModuleImpl.initialize]) so taps that arrive before JS
 * registers a listener are buffered in memory and flushed once JS is ready.
 *
 * Returns `false` so the native SDK's default handling still runs.
 */
object DashXNotificationClickedListener : DashXNotificationListener {
    private val dispatcher = NotificationClickDispatcher()

    override fun onNotificationClicked(
        payload: DashXPayload,
        action: NavigationAction?,
        actionIdentifier: String?
    ): Boolean = dispatcher.onNotificationClicked(payload, action, actionIdentifier)

    fun attach(reactContext: ReactApplicationContext) {
        dispatcher.attach(
            owner = reactContext,
            sink = object : NotificationClickSink {
                override fun isActive(): Boolean = reactContext.hasActiveReactInstance()

                override fun emit(eventName: String, body: WritableMap): Boolean {
                    if (!reactContext.hasActiveReactInstance()) return false
                    reactContext
                        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit(eventName, body)
                    return true
                }
            }
        )
    }

    fun detach(reactContext: ReactApplicationContext) {
        dispatcher.detach(reactContext)
    }

    fun setListenerReady(reactContext: ReactApplicationContext, ready: Boolean) {
        dispatcher.setListenerReady(reactContext, ready)
    }

    fun flushIfReady(reactContext: ReactApplicationContext) {
        dispatcher.flushIfReady(reactContext)
    }
}

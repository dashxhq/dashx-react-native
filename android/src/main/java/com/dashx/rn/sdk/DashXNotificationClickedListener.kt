package com.dashx.rn.sdk

import android.os.Handler
import android.os.Looper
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
    val actionIdentifier: String?,
    // Tapped while no context was listening: goes to one context, not to each.
    val buffered: Boolean = false
)

internal interface NotificationClickSink {
    fun isActive(): Boolean
    fun emit(eventName: String, body: WritableMap): Boolean
}

internal class NotificationClickDispatcher(
    private val maxPending: Int = MAX_PENDING_NOTIFICATION_CLICKS,
    private val defer: (() -> Unit) -> Unit = { it() }
) {
    private class Registration(val sink: NotificationClickSink) {
        var explicitReadinessUsed = false
        var explicitReady = false
        // A JS bundle older than `setNotificationClickListenerReady` only adds
        // its listener, so that counts as ready until the first explicit signal.
        var legacyReady = false
        var listenerCount = 0
        // Bumped when the last listener goes, so an activation deferred before
        // that cannot apply to listeners added after it.
        var listenerGeneration = 0

        val ready: Boolean get() = if (explicitReadinessUsed) explicitReady else legacyReady
        val canReceive: Boolean get() = ready && sink.isActive()
    }

    private val lock = Any()
    private val registrations = LinkedHashMap<Any, Registration>()
    private var flushing = false
    private val pending = ArrayDeque<PendingNotificationClick>()

    fun onNotificationClicked(
        payload: DashXPayload,
        action: NavigationAction?,
        actionIdentifier: String?
    ): Boolean {
        val shouldDrain = synchronized(lock) {
            val click = PendingNotificationClick(
                payload,
                action,
                actionIdentifier,
                buffered = receiversLocked().isEmpty()
            )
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
            registrations[owner] = Registration(sink)
        }
    }

    fun detach(owner: Any) {
        synchronized(lock) {
            registrations.remove(owner)
        }
    }

    fun setListenerReady(owner: Any, ready: Boolean) {
        val shouldDrain = synchronized(lock) {
            val registration = registrations[owner] ?: return
            registration.explicitReadinessUsed = true
            registration.legacyReady = false
            registration.explicitReady = ready
            if (!ready) return
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }
    }

    fun onListenerAdded(owner: Any, eventName: String) {
        val registration: Registration
        val generation: Int
        synchronized(lock) {
            registration = registrations[owner] ?: return
            registration.listenerCount += 1
            if (eventName != EVENT_NAME || registration.explicitReadinessUsed) return
            generation = registration.listenerGeneration
        }
        // Native hears of the listener before JS has registered its callback, and a
        // current bundle sends the explicit signal instead, so the listener counts
        // as ready only later.
        defer { activateLegacyListener(owner, registration, generation) }
    }

    private fun activateLegacyListener(owner: Any, registration: Registration, generation: Int) {
        val shouldDrain = synchronized(lock) {
            if (registrations[owner] !== registration) return
            if (registration.explicitReadinessUsed || registration.listenerGeneration != generation) return
            registration.legacyReady = true
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }
    }

    fun onListenersRemoved(owner: Any, count: Int) {
        if (count <= 0) return
        synchronized(lock) {
            val registration = registrations[owner] ?: return
            registration.listenerCount = (registration.listenerCount - count).coerceAtLeast(0)
            if (registration.listenerCount == 0) {
                registration.legacyReady = false
                registration.explicitReady = false
                registration.listenerGeneration += 1
            }
        }
    }

    fun flushIfReady(owner: Any) {
        val shouldDrain = synchronized(lock) {
            if (!registrations.containsKey(owner)) return
            startDrainLocked()
        }

        if (shouldDrain) {
            drain()
        }
    }

    private fun receiversLocked(): List<NotificationClickSink> =
        registrations.values.filter { it.canReceive }.map { it.sink }

    private fun startDrainLocked(): Boolean {
        if (flushing || pending.isEmpty() || receiversLocked().isEmpty()) {
            return false
        }
        flushing = true
        return true
    }

    private fun drain() {
        // Receivers that failed to take the click at the head of the queue.
        val failed = mutableSetOf<NotificationClickSink>()
        while (true) {
            val targets: List<NotificationClickSink>
            val click: PendingNotificationClick
            synchronized(lock) {
                val candidates = receiversLocked().filter { it !in failed }
                if (candidates.isEmpty() || pending.isEmpty()) {
                    flushing = false
                    return
                }
                click = pending.removeFirst()
                targets = if (click.buffered) candidates.take(1) else candidates
            }

            // A map is consumed by the emit that sends it, so each receiver gets its own.
            val bodies = targets.map { buildEventBodyOrNull(click) }
            if (bodies.any { it == null }) {
                failed.clear()
                continue
            }

            var delivered = false
            for ((index, target) in targets.withIndex()) {
                if (emitBody(target, bodies[index]!!)) {
                    delivered = true
                }
            }
            if (delivered) {
                failed.clear()
                continue
            }

            failed.addAll(targets)
            synchronized(lock) {
                if (pending.size < maxPending) {
                    pending.addFirst(click.copy(buffered = true))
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
 * hook to JS `DashX.onNotificationClicked(...)`, and
 * [DashXNotificationListener.onLiveNotificationDismissed] to JS
 * `DashX.onLiveNotificationDismissed(...)`. Registered at process startup
 * by [DashXNotificationClickInitProvider] (and idempotently in
 * [DashXReactNativeModuleImpl.initialize]) so taps that arrive before JS
 * registers a listener are buffered in memory and flushed once JS is ready.
 *
 * Returns `false` so the native SDK's default handling still runs.
 */
object DashXNotificationClickedListener : DashXNotificationListener {
    private val dispatcher = NotificationClickDispatcher(
        defer = { task -> Handler(Looper.getMainLooper()).post(task) }
    )

    override fun onNotificationClicked(
        payload: DashXPayload,
        action: NavigationAction?,
        actionIdentifier: String?
    ): Boolean = dispatcher.onNotificationClicked(payload, action, actionIdentifier)

    override fun onLiveNotificationDismissed(notificationKey: String, liveNotificationId: String?) {
        val context = MessageReceivedEventHolder.reactContext ?: return
        if (!context.hasActiveReactInstance()) return
        context
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(LIVE_NOTIFICATION_DISMISSED_EVENT, liveNotificationDismissedBody(notificationKey, liveNotificationId))
    }

    internal fun liveNotificationDismissedBody(notificationKey: String, liveNotificationId: String?): WritableMap =
        WritableFactory.createMap().apply {
            putString("notificationKey", notificationKey)
            if (liveNotificationId != null) putString("liveNotificationId", liveNotificationId) else putNull("liveNotificationId")
        }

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

    fun onListenerAdded(reactContext: ReactApplicationContext, eventName: String) {
        dispatcher.onListenerAdded(reactContext, eventName)
    }

    fun onListenersRemoved(reactContext: ReactApplicationContext, count: Int) {
        dispatcher.onListenersRemoved(reactContext, count)
    }

    fun flushIfReady(reactContext: ReactApplicationContext) {
        dispatcher.flushIfReady(reactContext)
    }

    const val LIVE_NOTIFICATION_DISMISSED_EVENT = "liveNotificationDismissed"
}

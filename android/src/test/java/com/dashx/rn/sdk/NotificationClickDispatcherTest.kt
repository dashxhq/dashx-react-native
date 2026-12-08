package com.dashx.rn.sdk

import com.dashx.android.DashXPayload
import com.dashx.android.NavigationAction
import com.dashx.rn.sdk.util.WritableFactory
import com.facebook.react.bridge.JavaOnlyArray
import com.facebook.react.bridge.JavaOnlyMap
import com.facebook.react.bridge.WritableMap
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class NotificationClickDispatcherTest {

    private class FakeSink(
        var active: Boolean = true,
        private val onEmit: ((String, JavaOnlyMap) -> Boolean)? = null
    ) : NotificationClickSink {
        val emitted = mutableListOf<Pair<String, JavaOnlyMap>>()

        override fun isActive(): Boolean = active

        override fun emit(eventName: String, body: WritableMap): Boolean {
            val map = body as JavaOnlyMap
            if (onEmit != null && !onEmit.invoke(eventName, map)) {
                return false
            }
            emitted.add(eventName to map)
            return true
        }
    }

    @Before
    fun setUp() {
        WritableFactory.createMap = { JavaOnlyMap() }
        WritableFactory.createArray = { JavaOnlyArray() }
    }

    @After
    fun tearDown() {
        WritableFactory.createMap = { error("WritableNativeMap not available in JVM tests") }
        WritableFactory.createArray = { error("WritableNativeArray not available in JVM tests") }
    }

    private fun emittedIds(sink: FakeSink): List<String?> =
        sink.emitted.map { (it.second.getMap("notification") as JavaOnlyMap).getString("id") }

    @Test
    fun buffersColdStartClicksUntilAttachedAndListenerReady() {
        val dispatcher = NotificationClickDispatcher()
        val payload = DashXPayload(id = "notif-1", title = "Order Ready", screenName = "OrderDetails")
        val action = NavigationAction.Screen("OrderDetails", mapOf("orderId" to "42"))

        val suppressed = dispatcher.onNotificationClicked(payload, action, null)
        assertFalse(suppressed)

        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        assertTrue("attach alone must not flush before JS listener is ready", sink.emitted.isEmpty())

        dispatcher.setListenerReady(owner, true)
        assertEquals(1, sink.emitted.size)
        val (eventName, body) = sink.emitted[0]
        assertEquals("notificationClicked", eventName)
        assertEquals("", body.getString("actionIdentifier"))

        val notification = body.getMap("notification") as JavaOnlyMap
        assertEquals("notif-1", notification.getString("id"))
        assertEquals("Order Ready", notification.getString("title"))

        val emittedAction = body.getMap("action") as JavaOnlyMap
        assertEquals("screen", emittedAction.getString("type"))
        assertEquals("OrderDetails", emittedAction.getString("name"))
        val data = emittedAction.getMap("data") as JavaOnlyMap
        assertEquals("42", data.getString("orderId"))
    }

    @Test
    fun warmTapIsDeliveredOnceAndNotReplayed() {
        val dispatcher = NotificationClickDispatcher()
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)

        val payload = DashXPayload(id = "warm-1", url = "https://example.com/item")
        val action = NavigationAction.DeepLink("https://example.com/item")
        dispatcher.onNotificationClicked(payload, action, "OPEN_BTN")

        assertEquals(1, sink.emitted.size)
        val (_, body) = sink.emitted[0]
        assertEquals("OPEN_BTN", body.getString("actionIdentifier"))
        assertEquals("deepLink", (body.getMap("action") as JavaOnlyMap).getString("type"))

        dispatcher.setListenerReady(owner, false)
        dispatcher.setListenerReady(owner, true)
        assertEquals("warm tap must not be buffered or replayed", 1, sink.emitted.size)
    }

    @Test
    fun reBuffersAfterListenerRemovedWhileReactRemainsActive() {
        val dispatcher = NotificationClickDispatcher()
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)
        dispatcher.setListenerReady(owner, false)

        dispatcher.onNotificationClicked(
            DashXPayload(id = "between-listeners"),
            NavigationAction.RichLanding("https://promo.example.com"),
            null
        )
        assertTrue(sink.emitted.isEmpty())

        dispatcher.setListenerReady(owner, true)
        assertEquals(1, sink.emitted.size)
        val body = sink.emitted[0].second
        assertEquals("between-listeners", (body.getMap("notification") as JavaOnlyMap).getString("id"))
        assertEquals("richLanding", (body.getMap("action") as JavaOnlyMap).getString("type"))
        assertEquals("https://promo.example.com", (body.getMap("action") as JavaOnlyMap).getString("url"))
    }

    @Test
    fun flushesQueuedColdStartTapViaFlushIfReadyOnceReactBecomesActive() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(
            DashXPayload(id = "cold-1"),
            NavigationAction.ClickAction("OPEN_SETTINGS"),
            "SETTINGS"
        )

        val owner = Any()
        val sink = FakeSink(active = false)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)
        assertTrue(sink.emitted.isEmpty())

        sink.active = true
        dispatcher.flushIfReady(owner)

        assertEquals(listOf("cold-1"), emittedIds(sink))
        val action = sink.emitted[0].second.getMap("action") as JavaOnlyMap
        assertEquals("clickAction", action.getString("type"))
        assertEquals("OPEN_SETTINGS", action.getString("action"))
    }

    @Test
    fun warmTapDoesNotOvertakeColdStartTapQueuedWhileInactive() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-1"), null, null)

        val owner = Any()
        val sink = FakeSink(active = false)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)
        assertTrue(sink.emitted.isEmpty())

        sink.active = true
        dispatcher.onNotificationClicked(DashXPayload(id = "warm-2"), null, null)

        assertEquals(listOf("cold-1", "warm-2"), emittedIds(sink))
    }

    @Test
    fun tapArrivingMidFlushPreservesFifoOrder() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "queued-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "queued-2"), null, null)

        val owner = Any()
        var injected = false
        val sink = FakeSink(active = true) { _, body ->
            if (!injected && (body.getMap("notification") as JavaOnlyMap).getString("id") == "queued-1") {
                injected = true
                dispatcher.onNotificationClicked(DashXPayload(id = "warm-3"), null, null)
            }
            true
        }

        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)

        assertEquals(listOf("queued-1", "queued-2", "warm-3"), emittedIds(sink))
    }

    @Test
    fun detachMidFlushPreservesRemainingClicksForReplacementBridge() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-3"), null, null)

        val firstOwner = Any()
        val firstSink = FakeSink(active = true) { _, body ->
            if ((body.getMap("notification") as JavaOnlyMap).getString("id") == "tap-1") {
                dispatcher.detach(firstOwner)
            }
            true
        }

        dispatcher.attach(firstOwner, firstSink)
        dispatcher.setListenerReady(firstOwner, true)
        assertEquals(listOf("tap-1"), emittedIds(firstSink))

        val secondOwner = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(secondOwner, secondSink)
        dispatcher.setListenerReady(secondOwner, true)
        assertEquals(listOf("tap-2", "tap-3"), emittedIds(secondSink))
    }

    @Test
    fun failedEmitRequeuesClickAtFrontForReplacementBridge() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)

        val firstOwner = Any()
        val firstSink = FakeSink(active = true) { _, _ -> false }

        dispatcher.attach(firstOwner, firstSink)
        dispatcher.setListenerReady(firstOwner, true)
        assertTrue(firstSink.emitted.isEmpty())

        val secondOwner = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(secondOwner, secondSink)
        dispatcher.setListenerReady(secondOwner, true)
        assertEquals(listOf("tap-1", "tap-2"), emittedIds(secondSink))
    }

    @Test
    fun throwingEmitRequeuesClickAtFrontForReplacementBridge() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)

        val firstOwner = Any()
        val firstSink = FakeSink(active = true) { _, _ -> throw IllegalStateException("bridge gone") }

        dispatcher.attach(firstOwner, firstSink)
        dispatcher.setListenerReady(firstOwner, true)
        assertTrue(firstSink.emitted.isEmpty())

        val secondOwner = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(secondOwner, secondSink)
        dispatcher.setListenerReady(secondOwner, true)
        assertEquals(listOf("tap-1", "tap-2"), emittedIds(secondSink))
    }

    @Test
    fun replacementBridgeReadyDuringFailedEmitReceivesClicksInSameDrain() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)

        val secondOwner = Any()
        val secondSink = FakeSink(active = true)
        val firstOwner = Any()
        val firstSink = FakeSink(active = true) { _, _ ->
            dispatcher.attach(secondOwner, secondSink)
            dispatcher.setListenerReady(secondOwner, true)
            false
        }

        dispatcher.attach(firstOwner, firstSink)
        dispatcher.setListenerReady(firstOwner, true)

        assertTrue(firstSink.emitted.isEmpty())
        assertEquals(listOf("tap-1", "tap-2"), emittedIds(secondSink))
    }

    @Test
    fun dropsClickWhosePayloadCannotBeConvertedWithoutBlockingLaterClicks() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "poison"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)

        var failNextCreate = true
        WritableFactory.createMap = {
            if (failNextCreate) {
                failNextCreate = false
                error("conversion failed")
            }
            JavaOnlyMap()
        }

        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)

        assertEquals(listOf("tap-2"), emittedIds(sink))

        dispatcher.onNotificationClicked(DashXPayload(id = "tap-3"), null, null)
        assertEquals(listOf("tap-2", "tap-3"), emittedIds(sink))
    }

    @Test
    fun dropsOldestWhenBufferExceedsCapacity() {
        val dispatcher = NotificationClickDispatcher(maxPending = 3)
        for (i in 1..5) {
            dispatcher.onNotificationClicked(DashXPayload(id = "n-$i"), null, null)
        }

        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.setListenerReady(owner, true)

        assertEquals(listOf("n-3", "n-4", "n-5"), emittedIds(sink))
        assertTrue(sink.emitted[0].second.isNull("action"))
    }

    @Test
    fun staleOwnerDetachDoesNotClearNewerOwner() {
        val dispatcher = NotificationClickDispatcher()
        val oldOwner = Any()
        val newOwner = Any()
        val oldSink = FakeSink(active = true)
        val newSink = FakeSink(active = true)

        dispatcher.attach(oldOwner, oldSink)
        dispatcher.attach(newOwner, newSink)
        dispatcher.setListenerReady(newOwner, true)

        dispatcher.detach(oldOwner)
        dispatcher.setListenerReady(oldOwner, false)

        dispatcher.onNotificationClicked(DashXPayload(id = "after-reload"), null, null)
        assertTrue(oldSink.emitted.isEmpty())
        assertEquals(listOf("after-reload"), emittedIds(newSink))
    }

    @Test
    fun preservesPendingClicksAcrossDetachAndReattach() {
        val dispatcher = NotificationClickDispatcher()
        val firstOwner = Any()
        val firstSink = FakeSink(active = true)
        dispatcher.attach(firstOwner, firstSink)
        dispatcher.detach(firstOwner)

        dispatcher.onNotificationClicked(DashXPayload(id = "during-reload"), null, null)

        val secondOwner = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(secondOwner, secondSink)
        dispatcher.setListenerReady(secondOwner, true)

        assertEquals(listOf("during-reload"), emittedIds(secondSink))
    }

    @Test
    fun secondContextDoesNotDisableTheFirstContextsListener() {
        val dispatcher = NotificationClickDispatcher()
        val foreground = Any()
        val foregroundSink = FakeSink(active = true)
        dispatcher.attach(foreground, foregroundSink)
        dispatcher.setListenerReady(foreground, true)

        val background = Any()
        val backgroundSink = FakeSink(active = true)
        dispatcher.attach(background, backgroundSink)

        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        assertEquals(listOf("tap-1"), emittedIds(foregroundSink))
        assertTrue(backgroundSink.emitted.isEmpty())

        dispatcher.detach(background)
        dispatcher.onNotificationClicked(DashXPayload(id = "tap-2"), null, null)
        assertEquals(listOf("tap-1", "tap-2"), emittedIds(foregroundSink))
    }

    @Test
    fun warmTapReachesEveryReadyContextOnce() {
        val dispatcher = NotificationClickDispatcher()
        val first = Any()
        val firstSink = FakeSink(active = true)
        val second = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(first, firstSink)
        dispatcher.attach(second, secondSink)
        dispatcher.setListenerReady(first, true)
        dispatcher.setListenerReady(second, true)

        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)

        assertEquals(listOf("tap-1"), emittedIds(firstSink))
        assertEquals(listOf("tap-1"), emittedIds(secondSink))
    }

    @Test
    fun coldStartQueueIsDrainedOnceByTheFirstReadyContext() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-1"), null, null)

        val first = Any()
        val firstSink = FakeSink(active = true)
        val second = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(first, firstSink)
        dispatcher.attach(second, secondSink)

        dispatcher.setListenerReady(first, true)
        dispatcher.setListenerReady(second, true)

        assertEquals(listOf("cold-1"), emittedIds(firstSink))
        assertTrue(secondSink.emitted.isEmpty())
    }

    @Test
    fun olderBundleThatOnlyAddsItsListenerStillReceivesWarmTaps() {
        val deferred = mutableListOf<() -> Unit>()
        val dispatcher = NotificationClickDispatcher(defer = { deferred.add(it) })
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)

        dispatcher.onListenerAdded(owner, "messageReceived")
        dispatcher.onNotificationClicked(DashXPayload(id = "before-listener"), null, null)
        assertTrue(sink.emitted.isEmpty())

        dispatcher.onListenerAdded(owner, "notificationClicked")
        assertTrue("adding the listener must not flush synchronously", sink.emitted.isEmpty())

        dispatcher.onNotificationClicked(DashXPayload(id = "before-callback"), null, null)
        dispatcher.flushIfReady(owner)
        assertTrue(
            "the listener is not ready until the deferred activation runs",
            sink.emitted.isEmpty()
        )

        deferred.removeAt(0).invoke()
        assertEquals(listOf("before-listener", "before-callback"), emittedIds(sink))

        dispatcher.onNotificationClicked(DashXPayload(id = "warm"), null, null)
        assertEquals(listOf("before-listener", "before-callback", "warm"), emittedIds(sink))

        dispatcher.onListenersRemoved(owner, 2)
        dispatcher.onNotificationClicked(DashXPayload(id = "after-removal"), null, null)
        assertEquals(listOf("before-listener", "before-callback", "warm"), emittedIds(sink))
    }

    @Test
    fun explicitReadinessOverridesTheListenerFallback() {
        val deferred = mutableListOf<() -> Unit>()
        val dispatcher = NotificationClickDispatcher(defer = { deferred.add(it) })
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-1"), null, null)

        dispatcher.onListenerAdded(owner, "notificationClicked")
        dispatcher.setListenerReady(owner, true)
        assertEquals(listOf("cold-1"), emittedIds(sink))

        deferred.removeAt(0).invoke()
        assertEquals("the deferred flush must not replay", listOf("cold-1"), emittedIds(sink))

        dispatcher.setListenerReady(owner, false)
        dispatcher.onNotificationClicked(DashXPayload(id = "buffered"), null, null)
        dispatcher.onListenerAdded(owner, "notificationClicked")
        assertEquals(
            "a listener added after an explicit signal does not count as ready",
            listOf("cold-1"),
            emittedIds(sink)
        )
        assertTrue("no flush is scheduled once readiness is explicit", deferred.isEmpty())
    }

    @Test
    fun bufferedTapGoesToOneContextEvenWhenAnotherBecomesReadyMidDrain() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-1"), null, null)
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-2"), null, null)

        val second = Any()
        val secondSink = FakeSink(active = true)
        val first = Any()
        val firstSink = FakeSink(active = true) { _, _ ->
            dispatcher.setListenerReady(second, true)
            true
        }
        dispatcher.attach(first, firstSink)
        dispatcher.attach(second, secondSink)

        dispatcher.setListenerReady(first, true)

        assertEquals(listOf("cold-1", "cold-2"), emittedIds(firstSink))
        assertTrue(secondSink.emitted.isEmpty())

        dispatcher.onNotificationClicked(DashXPayload(id = "warm-3"), null, null)
        assertEquals(listOf("cold-1", "cold-2", "warm-3"), emittedIds(firstSink))
        assertEquals(listOf("warm-3"), emittedIds(secondSink))
    }

    @Test
    fun bufferedTapFallsBackToTheNextContextWhenTheFirstFails() {
        val dispatcher = NotificationClickDispatcher()
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-1"), null, null)

        val first = Any()
        val firstSink = FakeSink(active = true) { _, _ -> false }
        val second = Any()
        val secondSink = FakeSink(active = true)
        dispatcher.attach(first, firstSink)
        dispatcher.attach(second, secondSink)
        dispatcher.setListenerReady(second, true)
        assertEquals(listOf("cold-1"), emittedIds(secondSink))

        dispatcher.setListenerReady(second, false)
        dispatcher.onNotificationClicked(DashXPayload(id = "cold-2"), null, null)
        dispatcher.setListenerReady(first, true)
        assertTrue(firstSink.emitted.isEmpty())
        dispatcher.setListenerReady(second, true)

        assertEquals(listOf("cold-1", "cold-2"), emittedIds(secondSink))
    }

    @Test
    fun listenerRemovedBeforeTheDeferredActivationStaysNotReady() {
        val deferred = mutableListOf<() -> Unit>()
        val dispatcher = NotificationClickDispatcher(defer = { deferred.add(it) })
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)

        dispatcher.onListenerAdded(owner, "notificationClicked")
        dispatcher.onListenersRemoved(owner, 1)
        dispatcher.onListenerAdded(owner, "messageReceived")
        deferred.removeAt(0).invoke()

        dispatcher.onNotificationClicked(DashXPayload(id = "tap-1"), null, null)
        assertTrue(sink.emitted.isEmpty())
    }

    @Test
    fun removingTheLastListenerBuffersAgainWithoutTheNotReadySignal() {
        val dispatcher = NotificationClickDispatcher()
        val owner = Any()
        val sink = FakeSink(active = true)
        dispatcher.attach(owner, sink)
        dispatcher.onListenerAdded(owner, "notificationClicked")
        dispatcher.setListenerReady(owner, true)

        dispatcher.onListenersRemoved(owner, 0)
        dispatcher.onNotificationClicked(DashXPayload(id = "warm"), null, null)
        assertEquals(listOf("warm"), emittedIds(sink))

        dispatcher.onListenersRemoved(owner, 1)
        dispatcher.onNotificationClicked(DashXPayload(id = "buffered"), null, null)
        assertEquals(listOf("warm"), emittedIds(sink))

        dispatcher.onListenerAdded(owner, "notificationClicked")
        assertEquals(
            "readiness stays explicit, so the listener alone does not flush",
            listOf("warm"),
            emittedIds(sink)
        )

        dispatcher.setListenerReady(owner, true)
        assertEquals(listOf("warm", "buffered"), emittedIds(sink))
    }

    @Test
    fun warmTapThatEveryContextFailedIsRetainedForOneContext() {
        val dispatcher = NotificationClickDispatcher()
        val failing = Any()
        dispatcher.attach(failing, FakeSink(active = true) { _, _ -> false })
        dispatcher.setListenerReady(failing, true)

        dispatcher.onNotificationClicked(DashXPayload(id = "warm"), null, null)
        dispatcher.detach(failing)

        val first = Any()
        val firstSink = FakeSink(active = false)
        val second = Any()
        val secondSink = FakeSink(active = false)
        dispatcher.attach(first, firstSink)
        dispatcher.attach(second, secondSink)
        dispatcher.setListenerReady(first, true)
        dispatcher.setListenerReady(second, true)

        firstSink.active = true
        secondSink.active = true
        dispatcher.flushIfReady(first)
        assertEquals(listOf("warm"), emittedIds(firstSink) + emittedIds(secondSink))
    }
}

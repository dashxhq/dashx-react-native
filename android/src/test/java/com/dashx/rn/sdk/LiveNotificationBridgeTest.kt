package com.dashx.rn.sdk

import com.dashx.android.push.DashXLiveNotificationDismissPolicy
import com.dashx.android.push.DashXLiveNotificationDismissalScope
import com.dashx.android.push.DashXLiveNotificationOptions
import com.dashx.rn.sdk.util.WritableFactory
import com.facebook.react.bridge.JavaOnlyMap
import com.facebook.react.bridge.ReadableType
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

class LiveNotificationBridgeTest {
    @Before
    fun setUp() {
        WritableFactory.createMap = { JavaOnlyMap() }
    }

    @After
    fun tearDown() {
        WritableFactory.createMap = { error("WritableNativeMap not available in JVM tests") }
    }

    @Test
    fun `a dismiss policy from JavaScript becomes the SDK's`() {
        fun policy(vararg entries: Any?) = DashXReactNativeModuleImpl.dismissPolicy(JavaOnlyMap.of(*entries))

        assertEquals(DashXLiveNotificationDismissPolicy.DEFAULT, DashXReactNativeModuleImpl.dismissPolicy(null))
        assertEquals(DashXLiveNotificationDismissPolicy.IMMEDIATE, policy("kind", "IMMEDIATE"))
        assertEquals(
            DashXLiveNotificationDismissPolicy.afterSeconds(300),
            policy("kind", "AFTER_SECONDS", "afterSeconds", 300.0)
        )
        assertEquals(
            "an AFTER_SECONDS without seconds falls back rather than ending at once",
            DashXLiveNotificationDismissPolicy.DEFAULT,
            policy("kind", "AFTER_SECONDS")
        )
    }

    @Test
    fun `start options from JavaScript become the SDK's`() {
        fun options(vararg entries: Any?) = DashXReactNativeModuleImpl.liveNotificationOptions(JavaOnlyMap.of(*entries))

        assertEquals(DashXLiveNotificationOptions.DEFAULT, DashXReactNativeModuleImpl.liveNotificationOptions(null))
        assertEquals(DashXLiveNotificationOptions.DEFAULT, options("dismissalScope", "RUN"))
        assertEquals(
            DashXLiveNotificationOptions(DashXLiveNotificationDismissalScope.KEY),
            options("dismissalScope", "KEY")
        )
        assertEquals(
            DashXLiveNotificationOptions(DashXLiveNotificationDismissalScope.KEY, 3600),
            options("dismissalScope", "KEY", "dismissalHoldSeconds", 3600.0)
        )
    }

    @Test
    fun `a dismissal reaches JavaScript with its run, or null`() {
        val named = DashXNotificationClickedListener.liveNotificationDismissedBody("order_1", "run_1")
        assertEquals("order_1", named.getString("notificationKey"))
        assertEquals("run_1", named.getString("liveNotificationId"))

        val unnamed = DashXNotificationClickedListener.liveNotificationDismissedBody("order_2", null)
        assertEquals("order_2", unnamed.getString("notificationKey"))
        assertEquals(ReadableType.Null, unnamed.getType("liveNotificationId"))
    }
}

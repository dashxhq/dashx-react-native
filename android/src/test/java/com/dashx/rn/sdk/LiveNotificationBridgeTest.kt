package com.dashx.rn.sdk

import com.dashx.android.push.DashXLiveNotificationDismissPolicy
import com.facebook.react.bridge.JavaOnlyMap
import org.junit.Assert.assertEquals
import org.junit.Test

class LiveNotificationBridgeTest {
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
}

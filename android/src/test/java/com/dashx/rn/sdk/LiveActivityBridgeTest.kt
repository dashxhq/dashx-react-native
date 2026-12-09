package com.dashx.rn.sdk

import com.dashx.android.push.DashXLiveUpdateDismissPolicy
import com.facebook.react.bridge.JavaOnlyMap
import org.junit.Assert.assertEquals
import org.junit.Test

class LiveActivityBridgeTest {
    @Test
    fun `a dismiss policy from JavaScript becomes the SDK's`() {
        fun policy(vararg entries: Any?) = DashXReactNativeModuleImpl.dismissPolicy(JavaOnlyMap.of(*entries))

        assertEquals(DashXLiveUpdateDismissPolicy.DEFAULT, DashXReactNativeModuleImpl.dismissPolicy(null))
        assertEquals(DashXLiveUpdateDismissPolicy.IMMEDIATE, policy("kind", "IMMEDIATE"))
        assertEquals(
            DashXLiveUpdateDismissPolicy.afterSeconds(300),
            policy("kind", "AFTER_SECONDS", "afterSeconds", 300.0)
        )
        assertEquals(
            "an AFTER_SECONDS without seconds falls back rather than ending at once",
            DashXLiveUpdateDismissPolicy.DEFAULT,
            policy("kind", "AFTER_SECONDS")
        )
    }
}

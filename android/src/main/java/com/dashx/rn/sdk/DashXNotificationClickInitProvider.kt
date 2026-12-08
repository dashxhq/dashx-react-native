package com.dashx.rn.sdk

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import com.dashx.android.DashX

/**
 * Registers [DashXNotificationClickedListener] at process startup, before any
 * Activity (including `NotificationReceiver` on a cold-start tap) executes.
 */
class DashXNotificationClickInitProvider : ContentProvider() {
    override fun onCreate(): Boolean {
        DashX.registerNotificationListener(DashXNotificationClickedListener)
        return true
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor? = null

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?
    ): Int = 0
}

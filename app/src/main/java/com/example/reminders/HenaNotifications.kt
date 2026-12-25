package com.example.reminders

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R

object HenaNotifications {
    private const val CHANNEL_ID = "hena_channel_id"
    private const val TEST_ID = 100
    private const val NEUTRAL_TEXT = "Keni një përkujtues të ri."

    /** Whether a notification sent now would reach the user. */
    fun allowed(context: Context): Boolean {
        if (needsPermission(context)) return false
        val manager = NotificationManagerCompat.from(context)
        if (!manager.areNotificationsEnabled()) return false
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            manager.getNotificationChannel(CHANNEL_ID)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    /** Android 13 and newer show nothing until the user grants this permission. */
    fun needsPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED

    /** The system screen where the user can turn this app's notifications back on. */
    fun systemSettingsIntent(context: Context): Intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
        }

    /** With a PIN set, the text says nothing about health, because anyone can read a notification. */
    fun show(context: Context, reminder: Reminder, pinEnabled: Boolean): Boolean =
        post(context, reminder.ordinal, "Hëna 🌙", if (pinEnabled) NEUTRAL_TEXT else reminder.text)

    fun showTest(context: Context, text: String): Boolean =
        post(context, TEST_ID, "Hëna 🌙 Testimi i Njoftimeve", text)

    private fun post(context: Context, id: Int, title: String, text: String): Boolean {
        createChannel(context)
        if (!allowed(context)) return false
        val open = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val lockScreenVersion = builder(context, "Hëna 🌙", NEUTRAL_TEXT).build()
        val notification = builder(context, title, text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(lockScreenVersion)
            .setContentIntent(open)
            .build()
        return try {
            NotificationManagerCompat.from(context).notify(id, notification)
            true
        } catch (_: SecurityException) {
            false // The permission was withdrawn after the check above.
        }
    }

    private fun builder(context: Context, title: String, text: String) =
        NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID, "Përkujtuesit e Hënës", NotificationManager.IMPORTANCE_HIGH
        ).apply { description = "Njoftimet për ciklin menstrual, ditët pjellore dhe ditarin" }
        NotificationManagerCompat.from(context).createNotificationChannel(channel)
    }
}

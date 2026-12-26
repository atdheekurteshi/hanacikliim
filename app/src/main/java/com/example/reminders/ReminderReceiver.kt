package com.example.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.data.DatabaseProvider
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * Keeps one alarm set, for the next reminder time. Which reminders are switched on is read
 * when the alarm goes off, so changing a switch never has to touch the alarm.
 */
object ReminderAlarm {
    const val ACTION = "com.example.reminders.SLOT"
    const val EXTRA_SLOT = "slot"

    /**
     * Sets the alarm when the app opens or the phone restarts. Android drops alarms on a restart
     * or force stop without saying so, so this never assumes that an earlier one is still there.
     */
    fun restore(context: Context, now: LocalDateTime = LocalDateTime.now()) {
        val waiting = prefs(context).getString(EXTRA_SLOT, null)?.let(::parseSlot)
        set(context, ReminderPlanner.slotToRestore(waiting, now))
    }

    fun setNext(context: Context, now: LocalDateTime = LocalDateTime.now()) =
        set(context, ReminderPlanner.nextSlot(now))

    fun parseSlot(text: String): LocalDateTime? = runCatching { LocalDateTime.parse(text) }.getOrNull()

    private fun set(context: Context, slot: LocalDateTime) {
        prefs(context).edit().putString(EXTRA_SLOT, slot.toString()).apply()
        val pending = PendingIntent.getBroadcast(
            context, 0,
            Intent(context, ReminderReceiver::class.java).setAction(ACTION).putExtra(EXTRA_SLOT, slot.toString()),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        // Android may deliver this up to an hour late. An exact alarm would need another permission.
        (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).setAndAllowWhileIdle(
            AlarmManager.RTC_WAKEUP,
            slot.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(),
            pending
        )
    }

    private fun prefs(context: Context) = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)
}

/** Shows the reminders that are due, and sets the alarm again after a restart, update or clock change. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ReminderAlarm.ACTION) return ReminderAlarm.restore(context)
        ReminderAlarm.setNext(context)
        val slot = intent.getStringExtra(ReminderAlarm.EXTRA_SLOT)?.let(ReminderAlarm::parseSlot) ?: return
        if (slot.toLocalDate() != LocalDate.now()) return

        val result = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                showDue(context.applicationContext, slot)
            } catch (e: Exception) {
                Log.w("HenaReminders", "Could not read the reminder settings", e)
            } finally {
                result.finish()
            }
        }
    }

    private suspend fun showDue(context: Context, slot: LocalDateTime) {
        val settings = DatabaseProvider.getRepository(context).allSettings.first()
            .associate { it.key to it.value }
        val pinEnabled = settings["pin_enabled"] == "true"
        ReminderPlanner.due(slot, settings).forEach { HenaNotifications.show(context, it, pinEnabled) }
    }
}

package com.example

import android.Manifest
import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.HenaDatabase
import com.example.data.PeriodRepository
import com.example.reminders.HenaNotifications
import com.example.reminders.Reminder
import com.example.reminders.ReminderAlarm
import com.example.reminders.ReminderPlanner
import com.example.reminders.ReminderReceiver
import com.example.viewmodel.HenaViewModel
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ReminderTest {
    private val app = ApplicationProvider.getApplicationContext<Application>()
    private val start = LocalDate.of(2026, 12, 1)
    private val cycle = mapOf(
        "last_period_start" to "2026-12-01", "cycle_length" to "28", "period_length" to "5"
    )

    private fun due(date: LocalDate, hour: Int, settings: Map<String, String>) =
        ReminderPlanner.due(date.atTime(hour, 0), settings)

    @Test
    fun `the next slot is always later than now`() {
        fun next(text: String) = ReminderPlanner.nextSlot(LocalDateTime.parse(text)).toString()
        assertEquals("2026-12-25T09:00", next("2026-12-25T00:10"))
        assertEquals("2026-12-25T11:00", next("2026-12-25T09:00"))
        assertEquals("2026-12-25T20:00", next("2026-12-25T17:30"))
        assertEquals("2027-01-01T09:00", next("2026-12-31T20:00"))
    }

    @Test
    fun `a slot missed earlier today is kept, an older or future one is not`() {
        val now = LocalDateTime.parse("2026-12-25T09:30")
        fun restored(waiting: String?) =
            ReminderPlanner.slotToRestore(waiting?.let(LocalDateTime::parse), now).toString()
        assertEquals("2026-12-25T09:00", restored("2026-12-25T09:00"))
        assertEquals("2026-12-25T11:00", restored("2026-12-24T20:00"))
        assertEquals("2026-12-25T11:00", restored("2026-12-26T09:00"))
        assertEquals("2026-12-25T11:00", restored(null))
    }

    @Test
    fun `opening the app sets the alarm again after Android dropped it`() {
        val manager = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        ReminderAlarm.restore(app)
        shadowOf(manager).scheduledAlarms.clear() // what a force stop does
        ReminderAlarm.restore(app)
        assertEquals(1, shadowOf(manager).scheduledAlarms.size)
    }

    @Test
    fun `the period reminder comes two days before each predicted period`() {
        val days = (0L..60L).filter { Reminder.PERIOD in due(start.plusDays(it), 9, cycle) }
        assertEquals(listOf(26L, 54L), days) // periods predicted on days 28 and 56
    }

    @Test
    fun `cycle reminders agree with the dashboard for every cycle length`() {
        val db = Room.inMemoryDatabaseBuilder(app, HenaDatabase::class.java).build()
        val viewModel = HenaViewModel(PeriodRepository(db.periodDao()))
        for (length in 15..45) for (period in 2..10) {
            val settings = cycle + mapOf("cycle_length" to "$length", "period_length" to "$period")
            var fertileYesterday = false
            for (offset in 0L until length) {
                val date = start.plusDays(offset)
                val shown = viewModel.getCycleState(date, start.toString(), length, period)
                val due = due(date, 9, settings)
                assertEquals(shown.nextPeriodDaysLeft == 2, Reminder.PERIOD in due)
                assertEquals(shown.isFertile && !fertileYesterday, Reminder.FERTILE in due)
                fertileYesterday = shown.isFertile
            }
        }
        db.close()
    }

    @Test
    fun `switches and missing cycle data are respected`() {
        assertEquals(listOf(Reminder.DAILY), due(start, 20, emptyMap()))
        assertTrue(due(start, 20, mapOf("remind_daily" to "false")).isEmpty())
        assertTrue(due(start, 11, emptyMap()).isEmpty())
        assertEquals(listOf(Reminder.WATER), due(start, 14, mapOf("remind_water" to "true")))
        val periodDay = start.plusDays(26)
        assertTrue(due(periodDay, 9, cycle + ("remind_period" to "false")).isEmpty())
        assertTrue(due(periodDay, 9, cycle - "last_period_start").isEmpty())
        assertTrue(due(periodDay, 9, cycle + ("last_period_start" to "2027-02-01")).isEmpty())
    }

    @Test
    fun `nothing is shown until Android 13 permission is given`() {
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        assertFalse(HenaNotifications.show(app, Reminder.DAILY, pinEnabled = false))
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        assertTrue(HenaNotifications.show(app, Reminder.DAILY, pinEnabled = false))
        assertEquals(Reminder.DAILY.text, onlyNotificationText())
    }

    @Test
    fun `with a PIN the notification says nothing about health`() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        HenaNotifications.show(app, Reminder.PERIOD, pinEnabled = true)
        assertEquals("Keni një përkujtues të ri.", onlyNotificationText())
    }

    @Test
    fun `a restart sets one alarm for the next reminder time`() {
        ReminderReceiver().onReceive(app, Intent(Intent.ACTION_BOOT_COMPLETED))
        ReminderAlarm.restore(app)
        val alarms = shadowOf(app.getSystemService(Context.ALARM_SERVICE) as AlarmManager).scheduledAlarms
        val expected = ReminderPlanner.nextSlot(LocalDateTime.now())
            .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        assertEquals(listOf(expected), alarms.map { it.triggerAtMs })
    }

    private fun onlyNotificationText(): String {
        val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val shown = shadowOf(manager).allNotifications.single()
        assertNotNull(shown.publicVersion)
        return shown.extras.getCharSequence(Notification.EXTRA_TEXT).toString()
    }
}

package com.example.reminders

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/** The reminders offered in the settings. Each one is a stored setting with a default. */
enum class Reminder(
    val settingKey: String,
    val onByDefault: Boolean,
    val hours: List<Int>,
    val text: String
) {
    PERIOD("remind_period", true, listOf(9), "Menstruacionet parashikohen pas 2 ditësh."),
    FERTILE("remind_fertile", true, listOf(9), "Sot fillojnë ditët pjellore të parashikuara."),
    DAILY("remind_daily", true, listOf(20), "Mos harroni të regjistroni simptomat e sotme."),
    WATER("remind_water", false, listOf(11, 14, 17), "Koha për një gotë ujë.");

    fun isOn(settings: Map<String, String>): Boolean =
        settings[settingKey]?.let { it == "true" } ?: onByDefault
}

/** Decides when to wake up and what to remind about. Holds no Android code. */
object ReminderPlanner {
    private val hours = Reminder.entries.flatMap { it.hours }.distinct().sorted()

    /** The first reminder time strictly after [now]. */
    fun nextSlot(now: LocalDateTime): LocalDateTime =
        hours.map { now.toLocalDate().atTime(LocalTime.of(it, 0)) }.firstOrNull { it.isAfter(now) }
            ?: now.toLocalDate().plusDays(1).atTime(LocalTime.of(hours.first(), 0))

    /** Keeps a [waiting] slot from earlier today that never went off. Otherwise takes the next one. */
    fun slotToRestore(waiting: LocalDateTime?, now: LocalDateTime): LocalDateTime =
        waiting?.takeIf { it.toLocalDate() == now.toLocalDate() && !it.isAfter(now) } ?: nextSlot(now)

    /** The reminders to show for [slot], given the stored [settings]. */
    fun due(slot: LocalDateTime, settings: Map<String, String>): List<Reminder> =
        Reminder.entries.filter { reminder ->
            slot.hour in reminder.hours && reminder.isOn(settings) && when (reminder) {
                Reminder.PERIOD -> periodIsTwoDaysAway(slot.toLocalDate(), settings)
                Reminder.FERTILE -> fertileDaysStart(slot.toLocalDate(), settings)
                Reminder.DAILY, Reminder.WATER -> true
            }
        }

    private fun periodIsTwoDaysAway(date: LocalDate, settings: Map<String, String>): Boolean {
        val cycle = Cycle.from(settings) ?: return false
        val day = cycle.dayOn(date) ?: return false
        return cycle.length - day + 1 == 2
    }

    private fun fertileDaysStart(date: LocalDate, settings: Map<String, String>): Boolean {
        val cycle = Cycle.from(settings) ?: return false
        val day = cycle.dayOn(date) ?: return false
        return cycle.isFertile(day) && !cycle.isFertile(day - 1)
    }

    /** The same prediction the dashboard shows (HenaViewModel.getCycleState). */
    private class Cycle(val lastStart: LocalDate, val length: Int, val periodLength: Int) {
        fun dayOn(date: LocalDate): Int? {
            val days = ChronoUnit.DAYS.between(lastStart, date)
            return if (days < 0) null else (days % length).toInt() + 1
        }

        fun isFertile(day: Int): Boolean {
            val ovulation = length - 14
            return day > periodLength && day in (ovulation - 3)..(ovulation + 1)
        }

        companion object {
            fun from(settings: Map<String, String>): Cycle? {
                val start = settings["last_period_start"]
                    ?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: return null
                val length = settings["cycle_length"]?.toIntOrNull() ?: 28
                val periodLength = settings["period_length"]?.toIntOrNull() ?: 5
                if (length !in 15..45 || periodLength !in 2..10) return null
                return Cycle(start, length, periodLength)
            }
        }
    }
}

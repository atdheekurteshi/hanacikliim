package com.example

import com.example.data.CyclePeriod
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class PhaseDaysTest {
    private val start = LocalDate.of(2026, 3, 10)

    @Test
    fun usualCycleHasTheDaysTheDashboardUses() {
        val days = PhaseDays(cycleLength = 28, periodLength = 5)
        assertEquals(listOf(1..5, 6..10, 11..15, 16..28), listOf(days.menstrual, days.follicular, days.fertile, days.luteal))
    }

    @Test
    fun everyDayOfEveryAllowedCycleIsInExactlyOnePhase() {
        for (length in 15..45) for (period in 2..10) {
            val days = PhaseDays(length, period)
            val phases = listOf(days.menstrual, days.follicular, days.fertile, days.luteal)
            for (day in 1..length) assertEquals("$length/$period day $day", 1, phases.count { day in it })
        }
    }

    @Test
    fun closedCycleCoversItsOwnDays() {
        val cycle = CyclePeriod(startDateString = "2026-03-10", endDateString = "2026-03-12")
        val covered = (-1L..3L).map { cycle.covers(start.plusDays(it), 5, start.plusDays(30)) }
        assertEquals(listOf(false, true, true, true, false), covered)
    }

    @Test
    fun openCycleStopsAtThePeriodLengthAndAtToday() {
        val cycle = CyclePeriod(startDateString = "2026-03-10", endDateString = null)
        assertEquals(5, (0L..20L).count { cycle.covers(start.plusDays(it), 5, start.plusDays(30)) })
        assertEquals(2, (0L..20L).count { cycle.covers(start.plusDays(it), 5, start.plusDays(1)) })
    }
}

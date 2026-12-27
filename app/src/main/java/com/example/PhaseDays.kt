package com.example

import com.example.data.CyclePeriod
import java.time.LocalDate

/** First and last cycle day of each phase. An empty range means the phase has no days of its own. */
class PhaseDays(cycleLength: Int, periodLength: Int) {
    private val ovulationDay = cycleLength - 14
    private val fertileStart = ovulationDay - 3
    private val fertileEnd = ovulationDay + 1

    val menstrual = 1..periodLength
    val follicular = (periodLength + 1) until fertileStart
    val fertile = maxOf(periodLength + 1, fertileStart)..fertileEnd
    val luteal = (maxOf(periodLength, fertileEnd) + 1)..cycleLength
}

/**
 * Whether this saved cycle covers [date]. One without an end date counts for the usual
 * [periodLength], and never past [today].
 */
fun CyclePeriod.covers(date: LocalDate, periodLength: Int, today: LocalDate): Boolean {
    val start = parseDate(startDateString) ?: return false
    val end = endDateString?.let { parseDate(it) ?: return false }
        ?: minOf(start.plusDays(periodLength - 1L), today)
    return date in start..end
}

private fun parseDate(text: String): LocalDate? = runCatching { LocalDate.parse(text) }.getOrNull()

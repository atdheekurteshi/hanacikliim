package com.example

import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.example.data.HenaDatabase
import com.example.data.PeriodDay
import com.example.data.AppSetting
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Prepared real-Room instrumentation cases. NOT RUN without Android prerequisites. */
class NativeDailySaveTest {
    private fun day(note: String = "draft") = PeriodDay("2026-11-14", 2, 0, "", "", note)
    private fun database() = Room.inMemoryDatabaseBuilder(
        InstrumentationRegistry.getInstrumentation().targetContext, HenaDatabase::class.java).build()

    @Test fun explicitDateAndAnchorPersistTogether() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            assertTrue(dao.saveConfirmedDay(day(), null))
            assertEquals(day(), dao.getPeriodDay("2026-11-14"))
            assertEquals("2026-11-14", dao.getSetting("last_period_start")?.value)
        } finally { db.close() }
    }

    @Test fun changedOrNewRecordCannotBeOverwritten() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            dao.insertPeriodDay(day("other"))
            assertFalse(dao.saveConfirmedDay(day(), null))
            assertFalse(dao.saveConfirmedDay(day(), day("old")))
            assertEquals(day("other"), dao.getPeriodDay("2026-11-14"))
            assertNull(dao.getSetting("last_period_start"))
        } finally { db.close() }
    }

    @Test fun deletedBaselineCannotBeSilentlyRecreated() = runBlocking {
        val db = database()
        try {
            assertFalse(db.periodDao().saveConfirmedDay(day(), day("old")))
            assertNull(db.periodDao().getPeriodDay("2026-11-14"))
        } finally { db.close() }
    }

    @Test fun anchorFailureRollsBackInsertedDay() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            dao.insertSetting(AppSetting("last_period_start", "invalid-date"))
            var failed = false
            try { dao.saveConfirmedDay(day(), null) } catch (_: Exception) { failed = true }
            assertTrue(failed)
            assertNull(dao.getPeriodDay("2026-11-14"))
            assertEquals("invalid-date", dao.getSetting("last_period_start")?.value)
        } finally { db.close() }
    }
}

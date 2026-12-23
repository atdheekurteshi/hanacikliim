package com.example

import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.example.data.AppSetting
import com.example.data.CyclePeriod
import com.example.data.HenaDatabase
import com.example.data.PeriodDay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import java.util.UUID

/** Synthetic Room instrumentation acceptance cases. NOT RUN without Android prerequisites.
 * Uses isolated test databases; no user database, credentials or provider required.
 * DAO evidence only: confirmation/Cancel/access/lifecycle still need Compose/device tests.
 */
class NativeDailyDeleteTest {
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private fun database() = Room.inMemoryDatabaseBuilder(context, HenaDatabase::class.java).build()
    private fun day() = PeriodDay("2026-11-19", 2, 1, "test mood", "test symptom", "synthetic note")

    @Test fun exactDeletionPreservesOtherDayCycleAndSettings() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            val target = day()
            val other = target.copy(dateString = "2026-11-18", notes = "retained")
            dao.insertPeriodDay(target)
            dao.insertPeriodDay(other)
            val cycleId = dao.insertCyclePeriod(CyclePeriod(0, "2026-11-01", "2026-11-05")).toInt()
            val cycle = dao.getCyclePeriod(cycleId)
            dao.insertSetting(AppSetting("last_period_start", "2026-11-19"))
            dao.insertSetting(AppSetting("username", "synthetic"))
            assertTrue(dao.deleteConfirmedDay(target))
            assertNull(dao.getPeriodDay(target.dateString))
            assertEquals(listOf(other), dao.getAllPeriodDays())
            assertEquals(cycle, dao.getCyclePeriod(cycleId))
            assertEquals("2026-11-19", dao.getSetting("last_period_start")?.value)
            assertEquals("synthetic", dao.getSetting("username")?.value)
        } finally { db.close() }
    }

    @Test fun everyChangedFieldRejectsOldConfirmation() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            val old = day()
            val changes = listOf(old.copy(flow = 0), old.copy(pain = 3),
                old.copy(mood = "changed"), old.copy(symptoms = "changed"), old.copy(notes = "changed"))
            for (changed in changes) {
                dao.insertPeriodDay(changed)
                assertFalse(dao.deleteConfirmedDay(old))
                assertEquals(changed, dao.getPeriodDay(old.dateString))
            }
        } finally { db.close() }
    }

    @Test fun absentOrAlreadyDeletedDayIsConflict() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            assertFalse(dao.deleteConfirmedDay(day()))
            dao.insertPeriodDay(day())
            assertTrue(dao.deleteConfirmedDay(day()))
            assertFalse(dao.deleteConfirmedDay(day()))
            assertTrue(dao.getAllPeriodDays().isEmpty())
        } finally { db.close() }
    }

    @Test fun failedAbsenceReadbackRollsBackDeleteAndTriggerSideEffects() = runBlocking {
        val db = database()
        try {
            val dao = db.periodDao()
            dao.insertPeriodDay(day())
            dao.insertSetting(AppSetting("username", "before"))
            // Deliberately contradict absence after DELETE; production DAO must throw,
            // and its Room transaction must restore both row and trigger side effects.
            db.openHelper.writableDatabase.execSQL("""
                CREATE TRIGGER test_reinsert AFTER DELETE ON period_days BEGIN
                  INSERT INTO period_days(dateString,flow,pain,mood,symptoms,notes)
                    VALUES(OLD.dateString,OLD.flow,OLD.pain,OLD.mood,OLD.symptoms,'trigger changed');
                  UPDATE app_settings SET value='trigger changed' WHERE `key`='username';
                END
            """.trimIndent())
            var failure: IllegalStateException? = null
            try { dao.deleteConfirmedDay(day()) } catch (e: IllegalStateException) { failure = e }
            assertNotNull("Readback mismatch must fail instead of returning DELETED", failure)
            assertEquals(day(), dao.getPeriodDay(day().dateString))
            assertEquals("before", dao.getSetting("username")?.value)
        } finally { db.close() }
    }

    @Test fun savedDayDeletionSurvivesDatabaseCloseAndReopen() = runBlocking {
        val name = "hena-daily-delete-test-${UUID.randomUUID()}.db"
        fun open() = Room.databaseBuilder(context, HenaDatabase::class.java, name).build()
        try {
            val initial = open()
            try { assertTrue(initial.periodDao().saveConfirmedDay(day(), null)) }
            finally { initial.close() }
            val deleting = open()
            try {
                assertEquals(day(), deleting.periodDao().getPeriodDay(day().dateString))
                assertTrue(deleting.periodDao().deleteConfirmedDay(day()))
            } finally { deleting.close() }
            val reopened = open()
            try {
                assertNull(reopened.periodDao().getPeriodDay(day().dateString))
                assertEquals("2026-11-19", reopened.periodDao().getSetting("last_period_start")?.value)
            } finally { reopened.close() }
        } finally { context.deleteDatabase(name) } // Only this unique synthetic test DB.
    }
}

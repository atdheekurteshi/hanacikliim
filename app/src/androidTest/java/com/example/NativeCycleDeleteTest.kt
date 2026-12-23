package com.example

import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.example.data.HenaDatabase
import com.example.data.CyclePeriod
import com.example.data.PeriodDay
import com.example.data.AppSetting
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Prepared synthetic real-Room cases, NOT RUN without Android prerequisites. */
class NativeCycleDeleteTest {
    private fun database()=Room.inMemoryDatabaseBuilder(
        InstrumentationRegistry.getInstrumentation().targetContext,HenaDatabase::class.java).build()

    @Test fun deletesOnlyExactCycleAndPreservesDayAnchorAndOtherCycle()=runBlocking {
        val db=database()
        try {
            val dao=db.periodDao()
            val id=dao.insertCyclePeriod(CyclePeriod(0,"2026-11-16",null)).toInt()
            val other=dao.insertCyclePeriod(CyclePeriod(0,"2026-10-16",null)).toInt()
            val day=PeriodDay("2026-11-16",1,0,"","","retained")
            dao.insertPeriodDay(day);dao.insertSetting(AppSetting("last_period_start","2026-11-16"))
            assertTrue(dao.deleteConfirmedCycle(dao.getCyclePeriod(id)!!))
            assertNull(dao.getCyclePeriod(id));assertNotNull(dao.getCyclePeriod(other))
            assertEquals(day,dao.getPeriodDay("2026-11-16"))
            assertEquals("2026-11-16",dao.getSetting("last_period_start")?.value)
        } finally { db.close() }
    }

    @Test fun changedTargetCannotBeDeletedUsingOldConfirmation()=runBlocking {
        val db=database()
        try {
            val dao=db.periodDao();val id=dao.insertCyclePeriod(CyclePeriod(0,"2026-11-16",null)).toInt()
            val old=dao.getCyclePeriod(id)!!;val changed=old.copy(endDateString="2026-11-18")
            dao.insertCyclePeriod(changed)
            assertFalse(dao.deleteConfirmedCycle(old));assertEquals(changed,dao.getCyclePeriod(id))
        } finally { db.close() }
    }

    @Test fun missingTargetIsConflictRatherThanFalseDeletionReceipt()=runBlocking {
        val db=database()
        try {
            assertFalse(db.periodDao().deleteConfirmedCycle(CyclePeriod(999,"2026-11-16",null)))
        } finally { db.close() }
    }
}

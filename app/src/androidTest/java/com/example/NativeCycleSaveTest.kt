package com.example

import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.example.data.HenaDatabase
import com.example.data.CyclePeriod
import com.example.data.AppSetting
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Prepared real-Room cases. NOT RUN without Android/KSP/device prerequisites. */
class NativeCycleSaveTest {
    private fun database() = Room.inMemoryDatabaseBuilder(
        InstrumentationRegistry.getInstrumentation().targetContext, HenaDatabase::class.java).build()

    @Test fun createsThenUpdatesWithOriginalBaseline() = runBlocking {
        val db=database()
        try {
            val dao=db.periodDao()
            assertTrue(dao.saveConfirmedCycle(CyclePeriod(0,"2026-11-16",null),null))
            val original=dao.getCyclesStarting("2026-11-16").single()
            assertEquals("2026-11-16",dao.getSetting("last_period_start")?.value)
            val updated=original.copy(endDateString="2026-11-18")
            assertTrue(dao.saveConfirmedCycle(updated,original))
            assertEquals(updated,dao.getCyclePeriod(original.id))
        } finally { db.close() }
    }

    @Test fun duplicateCreateAfterUncertainAcknowledgementDoesNotReplay() = runBlocking {
        val db=database()
        try {
            val dao=db.periodDao();val draft=CyclePeriod(0,"2026-11-16",null)
            assertTrue(dao.saveConfirmedCycle(draft,null))
            assertFalse(dao.saveConfirmedCycle(draft,null))
            assertEquals(1,dao.getCyclesStarting("2026-11-16").size)
        } finally { db.close() }
    }

    @Test fun changedAndDeletedBaselinesReject() = runBlocking {
        val db=database()
        try {
            val dao=db.periodDao();val id=dao.insertCyclePeriod(CyclePeriod(0,"2026-11-16",null)).toInt()
            val old=dao.getCyclePeriod(id)!!;val other=old.copy(endDateString="2026-11-17")
            dao.insertCyclePeriod(other)
            assertFalse(dao.saveConfirmedCycle(old.copy(endDateString="2026-11-18"),old))
            assertEquals(other,dao.getCyclePeriod(id))
            dao.deleteCyclePeriod(id)
            assertFalse(dao.saveConfirmedCycle(other,old))
            assertNull(dao.getCyclePeriod(id))
        } finally { db.close() }
    }

    @Test fun invalidAnchorExceptionRollsBackCycleInsert() = runBlocking {
        val db=database()
        try {
            val dao=db.periodDao();dao.insertSetting(AppSetting("last_period_start","invalid"))
            var failed=false
            try { dao.saveConfirmedCycle(CyclePeriod(0,"2026-11-16",null),null) }
            catch (_: Exception) { failed=true }
            assertTrue(failed)
            assertTrue(dao.getCyclesStarting("2026-11-16").isEmpty())
            assertEquals("invalid",dao.getSetting("last_period_start")?.value)
        } finally { db.close() }
    }
}

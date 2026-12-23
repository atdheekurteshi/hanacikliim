package com.example

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import com.example.data.DatabaseProvider
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DatabaseUpdateTest {
    /** A missing migration must fail loudly while developing, never silently delete the diary. */
    @Test
    fun `a version without a migration does not delete the user's data`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val file = context.getDatabasePath("hena_database").apply { parentFile!!.mkdirs() }
        SQLiteDatabase.openOrCreateDatabase(file, null).use {
            it.execSQL("CREATE TABLE period_days (dateString TEXT PRIMARY KEY NOT NULL)")
            it.execSQL("INSERT INTO period_days VALUES ('2026-12-01')")
            it.version = 1
        }

        assertThrows(IllegalStateException::class.java) {
            runBlocking { DatabaseProvider.getRepository(context).getSetting("username") }
        }

        SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY).use { db ->
            db.rawQuery("SELECT COUNT(*) FROM period_days", null).use {
                it.moveToFirst()
                assertEquals(1, it.getInt(0))
            }
        }
    }
}

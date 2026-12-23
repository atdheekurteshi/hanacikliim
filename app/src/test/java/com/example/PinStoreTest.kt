package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.HenaDatabase
import com.example.data.PeriodRepository
import com.example.data.PinHasher
import com.example.data.PinResult
import com.example.data.PinStore
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PinStoreTest {
    private lateinit var db: HenaDatabase
    private lateinit var repository: PeriodRepository
    private lateinit var store: PinStore
    private var now = 1_000_000L

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, HenaDatabase::class.java).build()
        repository = PeriodRepository(db.periodDao())
        store = PinStore(repository) { now }
    }

    @After
    fun tearDown() = db.close()

    @Test
    fun `the saved PIN is hashed and only the right PIN is accepted`() = runBlocking {
        store.save("0427")
        assertFalse(repository.getSetting("pin_hash")!!.contains("0427:"))
        assertNull(repository.getSetting("pin_code"))
        assertEquals(PinResult.Wrong, store.check("0428"))
        assertEquals(PinResult.Correct, store.check("0427"))
        assertNotEquals(PinHasher.hash("0427"), PinHasher.hash("0427"))
    }

    @Test
    fun `a plain text PIN from an older version is replaced and still works`() = runBlocking {
        repository.insertSetting("pin_enabled", "true")
        repository.insertSetting("pin_code", "0427")
        store.migratePlainTextPin()
        assertNull(repository.getSetting("pin_code"))
        assertEquals("true", repository.getSetting("pin_enabled"))
        assertEquals(PinResult.Correct, store.check("0427"))
    }

    @Test
    fun `repeated wrong PINs lock even the right PIN out for a while`() = runBlocking {
        store.save("0427")
        repeat(4) { assertEquals(PinResult.Wrong, store.check("0000")) }
        assertEquals(PinResult.Wait(30), store.check("0000"))
        assertEquals(PinResult.Wait(30), store.check("0427"))
        now += 30_000
        assertEquals(PinResult.Wait(60), store.check("0000"))
        now += 60_000
        assertEquals(PinResult.Correct, store.check("0427"))
        assertEquals(PinResult.Wrong, store.check("0000"))
    }

    @Test
    fun `turning the lock off removes the hash`() = runBlocking {
        store.save("0427")
        store.disable()
        assertEquals("false", repository.getSetting("pin_enabled"))
        assertNull(repository.getSetting("pin_hash"))
        assertTrue(store.check("0427") != PinResult.Correct)
    }
}

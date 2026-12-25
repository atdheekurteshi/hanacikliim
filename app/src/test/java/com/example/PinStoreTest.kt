package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.HenaDatabase
import com.example.data.PeriodRepository
import com.example.data.PinHasher
import com.example.data.PinResult
import com.example.data.PinStore
import com.example.viewmodel.NativeAccessGate
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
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

    /** The lock screen's gate, loaded with the settings now in the database. */
    private suspend fun gate() = NativeAccessGate().apply {
        settings(repository.allSettings.first().associate { it.key to it.value })
        foreground(true)
    }

    private suspend fun opens(pin: String) = gate().run { unlock(pin, state.epoch) }

    @Test
    fun `the saved PIN is hashed and only the right PIN opens the app`() = runBlocking {
        store.save("0427")
        assertFalse(PinHasher.isPlainText(repository.getSetting("pin_code")!!))
        assertFalse(opens("0428"))
        assertTrue(opens("0427"))
        assertNotEquals(PinHasher.hash("0427"), PinHasher.hash("0427"))
    }

    @Test
    fun `a plain text PIN from an older version is replaced and still works`() = runBlocking {
        repository.insertSettings(mapOf("pin_enabled" to "true", "pin_code" to "0427"))
        assertTrue(opens("0427"))
        store.hashPlainTextPin()
        assertFalse(PinHasher.isPlainText(repository.getSetting("pin_code")!!))
        assertTrue(opens("0427"))
    }

    @Test
    fun `turning the lock off removes the PIN and opens the app`() = runBlocking {
        store.save("0427")
        store.disable()
        assertEquals("", repository.getSetting("pin_code"))
        assertTrue(gate().state.canShowContent)
    }

    @Test
    fun `repeated wrong PINs make even the right PIN wait`() = runBlocking {
        repeat(4) { assertEquals(PinResult.Wrong, store.attempt { false }) }
        assertEquals(PinResult.Wait(30), store.attempt { false })
        assertEquals(PinResult.Wait(30), store.attempt { true })
        now += 30_000
        assertEquals(PinResult.Wait(60), store.attempt { false })
        now += 60_000
        assertEquals(PinResult.Correct, store.attempt { true })
        assertEquals(PinResult.Wrong, store.attempt { false })
    }
}

package com.example.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

sealed interface PinResult {
    data object Correct : PinResult
    data object Wrong : PinResult
    data class Wait(val seconds: Long) : PinResult
}

/** Saves and checks the app lock PIN, and slows down repeated wrong guesses. */
class PinStore(
    private val repository: PeriodRepository,
    private val now: () -> Long = System::currentTimeMillis
) {
    private val mutex = Mutex()

    suspend fun save(pin: String) = mutex.withLock {
        val hash = withContext(Dispatchers.Default) { PinHasher.hash(pin) }
        repository.insertSetting(KEY_HASH, hash)
        repository.deleteSetting(KEY_LEGACY_PLAIN_TEXT)
        clearAttempts()
        repository.insertSetting(KEY_ENABLED, "true")
    }

    suspend fun disable() = mutex.withLock {
        repository.insertSetting(KEY_ENABLED, "false")
        repository.deleteSetting(KEY_HASH)
        repository.deleteSetting(KEY_LEGACY_PLAIN_TEXT)
        clearAttempts()
    }

    /** Earlier versions saved the PIN as plain text. Replaces it with a hash of the same PIN. */
    suspend fun migratePlainTextPin() = mutex.withLock { migrate() }

    suspend fun check(pin: String): PinResult = mutex.withLock {
        val waitMs = (repository.getSetting(KEY_LOCKED_UNTIL)?.toLongOrNull() ?: 0L) - now()
        if (waitMs > 0) return@withLock PinResult.Wait((waitMs + 999) / 1000)

        migrate()
        val hash = repository.getSetting(KEY_HASH).orEmpty()
        if (withContext(Dispatchers.Default) { PinHasher.verify(pin, hash) }) {
            clearAttempts()
            return@withLock PinResult.Correct
        }

        val failed = (repository.getSetting(KEY_FAILED)?.toIntOrNull() ?: 0) + 1
        repository.insertSetting(KEY_FAILED, failed.toString())
        if (failed < FREE_ATTEMPTS) return@withLock PinResult.Wrong

        // 30 s, 1 min, 2 min... up to 1 hour
        val seconds = (FIRST_WAIT_SECONDS shl (failed - FREE_ATTEMPTS).coerceAtMost(7))
            .coerceAtMost(MAX_WAIT_SECONDS)
        repository.insertSetting(KEY_LOCKED_UNTIL, (now() + seconds * 1000).toString())
        PinResult.Wait(seconds)
    }

    private suspend fun migrate() {
        val plainText = repository.getSetting(KEY_LEGACY_PLAIN_TEXT) ?: return
        if (plainText.isNotEmpty() && repository.getSetting(KEY_HASH) == null) {
            val hash = withContext(Dispatchers.Default) { PinHasher.hash(plainText) }
            repository.insertSetting(KEY_HASH, hash)
        }
        repository.deleteSetting(KEY_LEGACY_PLAIN_TEXT)
    }

    private suspend fun clearAttempts() {
        repository.deleteSetting(KEY_FAILED)
        repository.deleteSetting(KEY_LOCKED_UNTIL)
    }

    companion object {
        const val KEY_ENABLED = "pin_enabled"
        const val KEY_HASH = "pin_hash"
        const val KEY_LEGACY_PLAIN_TEXT = "pin_code"
        private const val KEY_FAILED = "pin_failed_attempts"
        private const val KEY_LOCKED_UNTIL = "pin_locked_until"
        private const val FREE_ATTEMPTS = 5
        private const val FIRST_WAIT_SECONDS = 30L
        private const val MAX_WAIT_SECONDS = 3600L
    }
}

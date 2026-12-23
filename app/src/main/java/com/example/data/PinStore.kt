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

/** Saves the app lock PIN as a hash, and slows down repeated wrong guesses. */
class PinStore(
    private val repository: PeriodRepository,
    private val now: () -> Long = System::currentTimeMillis
) {
    private val mutex = Mutex()

    suspend fun save(pin: String) {
        val hash = withContext(Dispatchers.Default) { PinHasher.hash(pin) }
        repository.insertSettings(mapOf("pin_code" to hash, "pin_enabled" to "true") + NO_ATTEMPTS)
    }

    suspend fun disable() {
        repository.insertSettings(mapOf("pin_code" to "", "pin_enabled" to "false") + NO_ATTEMPTS)
    }

    /** Earlier versions saved the PIN as plain digits. Replaces them with a hash of the same PIN. */
    suspend fun hashPlainTextPin() {
        val stored = repository.getSetting("pin_code") ?: return
        if (!PinHasher.isPlainText(stored)) return
        val hash = withContext(Dispatchers.Default) { PinHasher.hash(stored) }
        repository.insertSetting("pin_code", hash)
    }

    /** Runs [isCorrect] unless the user has to wait, and counts wrong PINs in a row. */
    suspend fun attempt(isCorrect: suspend () -> Boolean): PinResult = mutex.withLock {
        val waitMs = (repository.getSetting(KEY_WAIT_UNTIL)?.toLongOrNull() ?: 0L) - now()
        if (waitMs > 0) return@withLock PinResult.Wait((waitMs + 999) / 1000)

        val failed = repository.getSetting(KEY_FAILED)?.toIntOrNull() ?: 0
        if (isCorrect()) {
            if (failed > 0) repository.insertSettings(NO_ATTEMPTS)
            return@withLock PinResult.Correct
        }

        val total = failed + 1
        if (total < FREE_ATTEMPTS) {
            repository.insertSetting(KEY_FAILED, total.toString())
            return@withLock PinResult.Wrong
        }
        // 30 s, 1 min, 2 min... up to 1 hour
        val seconds = (30L shl (total - FREE_ATTEMPTS).coerceAtMost(7)).coerceAtMost(3600L)
        repository.insertSettings(
            mapOf(KEY_FAILED to total.toString(), KEY_WAIT_UNTIL to (now() + seconds * 1000).toString())
        )
        PinResult.Wait(seconds)
    }

    private companion object {
        const val KEY_FAILED = "pin_failed_attempts"
        const val KEY_WAIT_UNTIL = "pin_wait_until"
        const val FREE_ATTEMPTS = 5
        val NO_ATTEMPTS = mapOf(KEY_FAILED to "0", KEY_WAIT_UNTIL to "0")
    }
}

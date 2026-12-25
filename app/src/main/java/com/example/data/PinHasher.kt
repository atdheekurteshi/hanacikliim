package com.example.data

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Settings keep the PIN in `pin_code` as a salted PBKDF2 hash: "pbkdf2:salt:hash".
 * Earlier versions stored the 4 digits themselves; [PinStore.hashPlainTextPin] converts those.
 *
 * A 4-digit PIN has only 10,000 possibilities, so this keeps the PIN itself from being
 * read (people reuse them), but it does not protect the diary from someone who can
 * already read the app's database.
 */
object PinHasher {
    // PBKDF2 with SHA-256 needs API 26, and the app supports API 24.
    private const val ALGORITHM = "PBKDF2WithHmacSHA1"
    // Kept low because old phones run this slowly at every unlock, and a higher number would
    // barely slow down trying all 10,000 PINs. Changing it makes every saved PIN stop working.
    private const val ITERATIONS = 20_000
    private const val HASH_BITS = 160
    private val plainText = Regex("[0-9]{4}")
    private val hashed = Regex("pbkdf2:([0-9a-f]{32}):([0-9a-f]{40})")

    fun isPlainText(stored: String) = stored.matches(plainText)

    fun isValidStoredPin(stored: String) = isPlainText(stored) || stored.matches(hashed)

    fun hash(pin: String): String {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        return "pbkdf2:${salt.toHex()}:${derive(pin, salt).toHex()}"
    }

    fun verify(pin: String, stored: String): Boolean {
        if (isPlainText(stored)) return pin == stored
        val (salt, hash) = hashed.matchEntire(stored)?.destructured ?: return false
        return MessageDigest.isEqual(derive(pin, salt.fromHex()), hash.fromHex())
    }

    private fun derive(pin: String, salt: ByteArray): ByteArray =
        SecretKeyFactory.getInstance(ALGORITHM)
            .generateSecret(PBEKeySpec(pin.toCharArray(), salt, ITERATIONS, HASH_BITS))
            .encoded

    private fun ByteArray.toHex() = joinToString("") { "%02x".format(java.util.Locale.ROOT, it) }

    private fun String.fromHex() = chunked(2).map { it.toInt(16).toByte() }.toByteArray()
}

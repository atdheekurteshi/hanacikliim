package com.example.data

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Turns the PIN into a salted PBKDF2 hash, stored as "iterations:salt:hash".
 *
 * A 4-digit PIN has only 10,000 possibilities, so this keeps the PIN itself from being
 * read (people reuse them), but it does not protect the diary from someone who can
 * already read the app's database.
 */
object PinHasher {
    // PBKDF2 with SHA-256 needs API 26, and the app supports API 24.
    private const val ALGORITHM = "PBKDF2WithHmacSHA1"
    private const val ITERATIONS = 120_000
    private const val SALT_BYTES = 16
    private const val HASH_BITS = 160

    fun hash(pin: String): String {
        val salt = ByteArray(SALT_BYTES).also { SecureRandom().nextBytes(it) }
        return "$ITERATIONS:${salt.toHex()}:${derive(pin, salt, ITERATIONS).toHex()}"
    }

    fun verify(pin: String, stored: String): Boolean {
        val parts = stored.split(":")
        val iterations = parts.first().toIntOrNull()
        if (pin.isEmpty() || parts.size != 3 || iterations == null) return false
        return MessageDigest.isEqual(derive(pin, parts[1].fromHex(), iterations), parts[2].fromHex())
    }

    private fun derive(pin: String, salt: ByteArray, iterations: Int): ByteArray =
        SecretKeyFactory.getInstance(ALGORITHM)
            .generateSecret(PBEKeySpec(pin.toCharArray(), salt, iterations, HASH_BITS))
            .encoded

    private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }

    private fun String.fromHex() = chunked(2).map { it.toInt(16).toByte() }.toByteArray()
}

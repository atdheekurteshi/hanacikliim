package com.example

import com.example.viewmodel.NativeAccessGate
import org.junit.Assert.*
import org.junit.Test

/** Prepared native unit cases; require the existing Android/JDK build prerequisites. */
class NativeAccessGateTest {
    private fun enabled(pin: String = "1234") = mapOf("pin_enabled" to "true", "pin_code" to pin)

    @Test fun loadingAndFailureNeverShowContent() {
        val gate = NativeAccessGate()
        gate.foreground(true)
        assertFalse(gate.state.canShowContent)
        assertFalse(gate.unlock("", gate.state.epoch))
        gate.fail()
        assertTrue(gate.state.failed)
        assertFalse(gate.state.canShowContent)
    }

    @Test fun explicitDisabledAndEmptyFirstInstallCanOpenOnlyInForeground() {
        for (settings in listOf(emptyMap(), mapOf("pin_enabled" to "false"))) {
            val gate = NativeAccessGate()
            gate.settings(settings)
            assertFalse(gate.state.canShowContent)
            gate.foreground(true)
            assertTrue(gate.state.canShowContent)
        }
    }

    @Test fun savedPinMustMatchAndBeFourAsciiDigits() {
        val gate = NativeAccessGate()
        gate.settings(enabled()); gate.foreground(true)
        for (bad in listOf("", "123", "abcd", "9999", "１２３４")) {
            assertFalse(gate.unlock(bad, gate.state.epoch))
            assertFalse(gate.state.canShowContent)
        }
        assertTrue(gate.unlock("1234", gate.state.epoch))
        assertTrue(gate.state.canShowContent)
    }

    @Test fun backgroundAndReturnRequireFreshEntryAndRejectDelayedAttempt() {
        val gate = NativeAccessGate()
        gate.settings(enabled()); gate.foreground(true)
        val old = gate.state.epoch
        assertTrue(gate.unlock("1234", old))
        gate.foreground(false)
        assertFalse(gate.state.canShowContent)
        assertFalse(gate.unlock("1234", gate.state.epoch))
        gate.foreground(true)
        assertFalse(gate.state.canShowContent)
        assertFalse(gate.unlock("1234", old))
        assertTrue(gate.unlock("1234", gate.state.epoch))
    }

    @Test fun changedPinRelocksAndInvalidatesOldAttempt() {
        val gate = NativeAccessGate()
        gate.settings(enabled()); gate.foreground(true)
        val old = gate.state.epoch
        gate.unlock("1234", old)
        gate.settings(enabled("5678"))
        assertFalse(gate.state.canShowContent)
        assertFalse(gate.unlock("1234", gate.state.epoch))
        assertFalse(gate.unlock("5678", old))
        assertTrue(gate.unlock("5678", gate.state.epoch))
    }

    @Test fun unrelatedSettingsDoNotResetConfirmedUnlock() {
        val gate = NativeAccessGate()
        gate.settings(enabled()); gate.foreground(true)
        gate.unlock("1234", gate.state.epoch)
        gate.settings(enabled() + ("username" to "Changed"))
        assertTrue(gate.state.canShowContent)
    }

    @Test fun malformedOrPartialEnabledPolicyFailsClosed() {
        for (settings in listOf(mapOf("pin_enabled" to "TRUE"),
            mapOf("pin_enabled" to "true"), mapOf("pin_code" to "1234"), enabled("bad"))) {
            val gate = NativeAccessGate()
            gate.foreground(true); gate.settings(settings)
            assertTrue(gate.state.failed)
            assertFalse(gate.state.canShowContent)
        }
    }

    @Test fun retryAndReadFailureInvalidateOldUnlock() {
        val gate = NativeAccessGate()
        gate.settings(enabled()); gate.foreground(true)
        val old = gate.state.epoch
        gate.unlock("1234", old); gate.fail(); gate.loading()
        assertFalse(gate.state.canShowContent)
        gate.settings(enabled())
        assertFalse(gate.unlock("1234", old))
        assertFalse(gate.state.canShowContent)
        assertTrue(gate.unlock("1234", gate.state.epoch))
    }
}

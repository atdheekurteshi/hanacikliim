package com.example.viewmodel

import com.example.data.PinHasher

/** In-memory screen gate, not encryption or an authentication boundary. Main-thread owned. */
data class NativeAccessState(
    val loaded: Boolean = false,
    val failed: Boolean = false,
    val foreground: Boolean = false,
    val pinRequired: Boolean = true,
    val unlocked: Boolean = false,
    val epoch: Long = 0
) {
    val canShowContent: Boolean
        get() = loaded && !failed && foreground && (!pinRequired || unlocked)
}

class NativeAccessGate {
    var state = NativeAccessState()
        private set
    @Volatile private var savedPin = ""
    private var policy: Pair<Boolean, String>? = null

    fun settings(values: Map<String, String>): NativeAccessState {
        val enabled = values["pin_enabled"]
        val pin = values["pin_code"].orEmpty()
        if (enabled !in listOf(null, "true", "false") ||
            (enabled == "true" && !PinHasher.isValidStoredPin(pin)) ||
            (enabled == null && pin.isNotEmpty())) return fail()
        val required = enabled == "true"
        val next = required to if (required) pin else ""
        val changed = policy != next
        savedPin = next.second
        policy = next
        state = state.copy(loaded = true, failed = false, pinRequired = required,
            unlocked = if (changed) false else state.unlocked,
            epoch = state.epoch + if (changed) 1 else 0)
        return state
    }

    fun fail(): NativeAccessState {
        savedPin = ""
        policy = null
        state = state.copy(loaded = false, failed = true, pinRequired = true,
            unlocked = false, epoch = state.epoch + 1)
        return state
    }

    fun loading(): NativeAccessState {
        fail()
        state = state.copy(failed = false)
        return state
    }

    fun foreground(active: Boolean): NativeAccessState {
        state = state.copy(foreground = active, unlocked = false, epoch = state.epoch + 1)
        return state
    }

    fun lock(): NativeAccessState {
        state = state.copy(unlocked = false, epoch = state.epoch + 1)
        return state
    }

    /** Slow on purpose (see [PinHasher]): call it off the main thread. */
    fun matches(pin: String): Boolean = pin.matches(Regex("[0-9]{4}")) && PinHasher.verify(pin, savedPin)

    /** Opens the screen for an attempt that [matches], unless the app was locked or changed meanwhile. */
    fun unlockMatched(epoch: Long): Boolean {
        if (!state.loaded || state.failed || !state.foreground || !state.pinRequired ||
            state.epoch != epoch) return false
        state = state.copy(unlocked = true)
        return true
    }

    fun unlock(pin: String, epoch: Long): Boolean = matches(pin) && unlockMatched(epoch)
}

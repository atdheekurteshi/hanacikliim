package com.example.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.data.DatabaseProvider
import com.example.data.PeriodDay
import com.example.data.CyclePeriod
import com.example.data.PeriodRepository
import com.example.data.PinResult
import com.example.data.PinStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

class HenaViewModel(private val repository: PeriodRepository) : ViewModel() {

    // Current date selected by user for viewing/logging
    private val _selectedDate = MutableStateFlow(LocalDate.now())
    val selectedDate: StateFlow<LocalDate> = _selectedDate.asStateFlow()

    // Stream of logged period days from DB
    val allPeriodDays: StateFlow<List<PeriodDay>> = repository.allPeriodDays
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // Stream of logged cycle periods (start & end dates)
    val allCyclePeriods: StateFlow<List<CyclePeriod>> = repository.allCyclePeriods
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // Stream of application settings from DB
    val allSettings: StateFlow<Map<String, String>> = repository.allSettings
        .combine(MutableStateFlow(emptyMap<String, String>())) { settingsList, _ ->
            settingsList.associate { it.key to it.value }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyMap())

    // UI state derived from settings and logs
    val username: StateFlow<String> = repository.allSettings
        .combine(MutableStateFlow("")) { list, _ ->
            list.firstOrNull { it.key == "username" }?.value?.takeIf { it != "Vajzë" } ?: "" // "Vajzë" was the old default
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), "")

    val cycleLength: StateFlow<Int> = repository.allSettings
        .combine(MutableStateFlow(28)) { list, _ ->
            list.firstOrNull { it.key == "cycle_length" }?.value?.toIntOrNull() ?: 28
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 28)

    val periodLength: StateFlow<Int> = repository.allSettings
        .combine(MutableStateFlow(5)) { list, _ ->
            list.firstOrNull { it.key == "period_length" }?.value?.toIntOrNull() ?: 5
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), 5)

    val lastPeriodStart: StateFlow<String> = repository.allSettings
        .combine(MutableStateFlow("")) { list, _ ->
            list.firstOrNull { it.key == "last_period_start" }?.value ?: ""
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), "")

    // PIN State Management
    val isPinEnabled: StateFlow<Boolean> = repository.allSettings
        .combine(MutableStateFlow(false)) { list, _ ->
            list.firstOrNull { it.key == "pin_enabled" }?.value == "true"
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), false)

    private val pinStore = PinStore(repository)

    private val accessGate = NativeAccessGate()
    private val _accessState = MutableStateFlow(accessGate.state)
    val accessState: StateFlow<NativeAccessState> = _accessState.asStateFlow()
    private var accessJob: Job? = null

    fun retryAccessSettings() {
        accessJob?.cancel()
        _accessState.value = accessGate.loading()
        accessJob = viewModelScope.launch {
            try {
                repository.allSettings.collect { rows ->
                    _accessState.value = accessGate.settings(rows.associate { it.key to it.value })
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _accessState.value = accessGate.fail()
            }
        }
    }

    fun setAppForeground(active: Boolean) {
        _accessState.value = accessGate.foreground(active)
    }

    // Reminder State Management
    val remindPeriod: StateFlow<Boolean> = repository.allSettings
        .combine(MutableStateFlow(true)) { list, _ ->
            list.firstOrNull { it.key == "remind_period" }?.value != "false"
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), true)

    val remindFertile: StateFlow<Boolean> = repository.allSettings
        .combine(MutableStateFlow(true)) { list, _ ->
            list.firstOrNull { it.key == "remind_fertile" }?.value != "false"
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), true)

    val remindDaily: StateFlow<Boolean> = repository.allSettings
        .combine(MutableStateFlow(true)) { list, _ ->
            list.firstOrNull { it.key == "remind_daily" }?.value != "false"
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), true)

    val remindWater: StateFlow<Boolean> = repository.allSettings
        .combine(MutableStateFlow(false)) { list, _ ->
            list.firstOrNull { it.key == "remind_water" }?.value == "true"
        }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), false)

    // Null until the settings are read, so the question is never asked on a guess.
    val notificationsAsked: StateFlow<Boolean?> = repository.allSettings
        .map { list -> list.any { it.key == "notifications_asked" && it.value == "true" } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    // Selected day's log if it exists
    val selectedPeriodDay: StateFlow<PeriodDay?> = combine(selectedDate, allPeriodDays) { date, logs ->
        val dateStr = date.format(DateTimeFormatter.ISO_LOCAL_DATE)
        logs.firstOrNull { it.dateString == dateStr }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    init {
        retryAccessSettings()
        // Pre-populate some settings if empty
        viewModelScope.launch {
            try {
                if (repository.getSetting("username") == null) {
                    repository.insertSetting("username", "Vajzë")
                }
                if (repository.getSetting("cycle_length") == null) {
                    repository.insertSetting("cycle_length", "28")
                }
                if (repository.getSetting("period_length") == null) {
                    repository.insertSetting("period_length", "5")
                }
                pinStore.hashPlainTextPin()
                // A period-start date must come from an explicit record/settings
                // action. Never seed a health-history date for a new installation.
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _accessState.value = accessGate.fail()
            }
        }
    }

    fun selectDate(date: LocalDate) {
        _selectedDate.value = date
    }

    fun navigateMonth(delta: Long) {
        _selectedDate.value = _selectedDate.value.plusMonths(delta)
    }

    enum class DailySaveResult { SAVED, CONFLICT, FAILED }

    // A nullable stream default is not an observed empty day. Read the requested
    // date before mounting an editor and capturing its immutable save baseline.
    suspend fun loadDayForEdit(date: LocalDate): PeriodDay? {
        check(accessState.value.canShowContent)
        val day = repository.getPeriodDay(date.format(DateTimeFormatter.ISO_LOCAL_DATE))
        currentCoroutineContext().ensureActive()
        check(accessState.value.canShowContent)
        return day
    }

    suspend fun saveLog(date: LocalDate, expected: PeriodDay?, flow: Int, pain: Int,
                        mood: String, symptoms: List<String>, notes: String): DailySaveResult {
        if (!accessState.value.canShowContent || flow !in 0..3 || pain !in 0..3) return DailySaveResult.FAILED
        val log = PeriodDay(date.format(DateTimeFormatter.ISO_LOCAL_DATE), flow, pain,
            mood, symptoms.joinToString(","), notes)
        return try {
            if (repository.saveConfirmedDay(log, expected)) DailySaveResult.SAVED
            else DailySaveResult.CONFLICT
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            DailySaveResult.FAILED
        }
    }

    enum class DailyDeleteResult { DELETED, CONFLICT, FAILED }

    suspend fun deleteLog(expected: PeriodDay): DailyDeleteResult {
        if (!accessState.value.canShowContent) return DailyDeleteResult.FAILED
        return try {
            LocalDate.parse(expected.dateString)
            if (repository.deleteConfirmedDay(expected)) DailyDeleteResult.DELETED
            else DailyDeleteResult.CONFLICT
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            DailyDeleteResult.FAILED
        }
    }

    enum class CycleSaveResult { SAVED, CONFLICT, FAILED }

    suspend fun saveCyclePeriod(startDate: LocalDate, endDate: LocalDate?,
                                expected: CyclePeriod?): CycleSaveResult {
        if (!accessState.value.canShowContent ||
            (endDate != null && endDate.isBefore(startDate))) return CycleSaveResult.FAILED
        val cycle = CyclePeriod(expected?.id ?: 0,
            startDate.format(DateTimeFormatter.ISO_LOCAL_DATE),
            endDate?.format(DateTimeFormatter.ISO_LOCAL_DATE))
        return try {
            if (repository.saveConfirmedCycle(cycle, expected)) CycleSaveResult.SAVED
            else CycleSaveResult.CONFLICT
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            CycleSaveResult.FAILED
        }
    }

    enum class CycleDeleteResult { DELETED, CONFLICT, FAILED }

    suspend fun deleteCyclePeriod(expected: CyclePeriod): CycleDeleteResult {
        if (!accessState.value.canShowContent || expected.id <= 0) return CycleDeleteResult.FAILED
        return try {
            if (repository.deleteConfirmedCycle(expected)) CycleDeleteResult.DELETED
            else CycleDeleteResult.CONFLICT
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            CycleDeleteResult.FAILED
        }
    }

    fun updateSettings(name: String, cLength: Int, pLength: Int, lastStartStr: String) {
        viewModelScope.launch {
            repository.insertSetting("username", name.trim().ifEmpty { "Vajzë" })
            repository.insertSetting("cycle_length", cLength.coerceIn(15, 45).toString())
            repository.insertSetting("period_length", pLength.coerceIn(2, 10).toString())
            if (lastStartStr.isNotEmpty()) {
                repository.insertSetting("last_period_start", lastStartStr)
            }
        }
    }

    fun updateReminderSetting(key: String, enabled: Boolean) {
        viewModelScope.launch {
            repository.insertSetting(key, enabled.toString())
        }
    }

    fun updateSetting(key: String, value: String) {
        viewModelScope.launch {
            repository.insertSetting(key, value)
        }
    }

    suspend fun unlockWithPin(enteredPin: String, epoch: Long): PinResult {
        val result = pinStore.attempt {
            withContext(Dispatchers.Default) { accessGate.matches(enteredPin) }
        }
        if (result != PinResult.Correct) return result
        val accepted = accessGate.unlockMatched(epoch)
        _accessState.value = accessGate.state
        return if (accepted) result else PinResult.Wrong
    }

    fun lockApp() {
        _accessState.value = accessGate.lock()
    }

    fun savePin(pin: String) {
        viewModelScope.launch {
            pinStore.save(pin)
            // Unlock only through a confirmed settings emission and PIN entry.
        }
    }

    /** Turns the lock off if [enteredPin] is the current PIN. */
    suspend fun disablePin(enteredPin: String): PinResult {
        val result = pinStore.attempt {
            withContext(Dispatchers.Default) { accessGate.matches(enteredPin) }
        }
        if (result == PinResult.Correct) {
            pinStore.disable()
            lockApp()
        }
        return result
    }

    // --- Helper calculations for state variables ---

    // Get calculated cycle details
    data class CycleState(
        val cycleDay: Int,
        val phaseName: String,
        val phaseDescription: String,
        val nextPeriodDaysLeft: Int,
        val nextPeriodDateFormatted: String,
        val ovulationDayLeft: Int,
        val isFertile: Boolean,
        val colorHex: String
    )

    fun getCycleState(today: LocalDate = LocalDate.now(),
                      lastStartStr: String = lastPeriodStart.value,
                      cLen: Int = cycleLength.value,
                      pLen: Int = periodLength.value): CycleState {
        val lastStart = try { LocalDate.parse(lastStartStr) }
                        catch (_: Exception) { null }
        if (lastStart == null || cLen !in 15..45 || pLen !in 2..10) {
            return CycleState(
                cycleDay = 0,
                phaseName = "E pa konfiguruar",
                phaseDescription = "Shënoni ditën e parë të menstruacioneve të fundit. Pastaj këtu shfaqen dita e ciklit dhe parashikimi.",
                nextPeriodDaysLeft = 0,
                nextPeriodDateFormatted = "-",
                ovulationDayLeft = 0,
                isFertile = false,
                colorHex = "#9CA3AF"
            )
        }

        val daysBetween = ChronoUnit.DAYS.between(lastStart, today)
        
        // Menstrual cycles recur every `cLen` days.
        val cycleDay = if (daysBetween >= 0) {
            ((daysBetween % cLen).toInt()) + 1
        } else {
            // Future initial date or negative math:
            val absDays = Math.abs(daysBetween)
            val rem = (absDays % cLen).toInt()
            if (rem == 0) 1 else cLen - rem + 1
        }

        // Ovulation is usually 14 days before the end of the cycle
        val ovulationDay = cLen - 14
        val fertileStart = ovulationDay - 3
        val fertileEnd = ovulationDay + 1

        var phaseName = ""
        var phaseDescription = ""
        var colorHex = ""
        var isFertile = false

        when {
            cycleDay in 1..pLen -> {
                phaseName = "Faza menstruale"
                phaseDescription = "Ditët e menstruacioneve. Dhimbjet e lehta dhe lodhja janë të zakonshme; ngrohtësia te barku mund të ndihmojë."
                colorHex = "#FF3366"
            }
            cycleDay in (pLen + 1) until fertileStart -> {
                phaseName = "Faza folikulare"
                phaseDescription = "Estrogjeni rritet pas menstruacioneve. Mund të keni më shumë energji se në ditët e para."
                colorHex = "#B9A4FF"
            }
            cycleDay in fertileStart..fertileEnd -> {
                phaseName = "Faza ovuluese"
                phaseDescription = "Sipas datave tuaja, këto janë ditët më pjellore të ciklit. Është vetëm një vlerësim dhe nuk duhet përdorur si kontracepsion."
                colorHex = "#F2B84B"
                isFertile = true
            }
            else -> {
                phaseName = "Faza luteale"
                phaseDescription = "Progesteroni rritet pas ovulimit. Mund të shfaqen shenja të PMS, si fryrje ose ndryshime humori."
                colorHex = "#8FB0D6"
            }
        }

        // Days left to next period
        val daysToNext = if (cycleDay <= cLen) {
            cLen - cycleDay + 1
        } else {
            cLen
        }

        val nextPeriodDate = today.plusDays(daysToNext.toLong())
        val nextPeriodDateFormatted = formatToAlbanianDate(nextPeriodDate)

        // Days left to ovulation
        val daysToOvulation = when {
            cycleDay < ovulationDay -> ovulationDay - cycleDay
            cycleDay == ovulationDay -> 0
            else -> (cLen - cycleDay) + ovulationDay
        }

        return CycleState(
            cycleDay = cycleDay,
            phaseName = phaseName,
            phaseDescription = phaseDescription,
            nextPeriodDaysLeft = daysToNext,
            nextPeriodDateFormatted = nextPeriodDateFormatted,
            ovulationDayLeft = daysToOvulation,
            isFertile = isFertile,
            colorHex = colorHex
        )
    }

    // Static Albanian utility to format Dates
    fun formatToAlbanianDate(date: LocalDate): String {
        val daysOfWeek = mapOf(
            "MONDAY" to "E Hënë",
            "TUESDAY" to "E Martë",
            "WEDNESDAY" to "E Mërkurë",
            "THURSDAY" to "E Enjte",
            "FRIDAY" to "E Premte",
            "SATURDAY" to "E Shtunë",
            "SUNDAY" to "E Diel"
        )

        val months = mapOf(
            1 to "Janar",
            2 to "Shkurt",
            3 to "Mars",
            4 to "Prill",
            5 to "Maj",
            6 to "Qershor",
            7 to "Korrik",
            8 to "Gusht",
            9 to "Shtator",
            10 to "Tetor",
            11 to "Nëntor",
            12 to "Dhjetor"
        )

        val dayName = daysOfWeek[date.dayOfWeek.name] ?: ""
        val monthName = months[date.monthValue] ?: ""
        return "$dayName, ${date.dayOfMonth} $monthName"
    }

    fun getMonthYearAlbanian(date: LocalDate): String {
        val months = mapOf(
            1 to "Janar",
            2 to "Shkurt",
            3 to "Mars",
            4 to "Prill",
            5 to "Maj",
            6 to "Qershor",
            7 to "Korrik",
            8 to "Gusht",
            9 to "Shtator",
            10 to "Tetor",
            11 to "Nëntor",
            12 to "Dhjetor"
        )
        val monthName = months[date.monthValue] ?: ""
        return "$monthName ${date.year}"
    }

    class Factory(private val context: Context) : ViewModelProvider.Factory {
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            if (modelClass.isAssignableFrom(HenaViewModel::class.java)) {
                @Suppress("UNCHECKED_CAST")
                return HenaViewModel(DatabaseProvider.getRepository(context)) as T
            }
            throw IllegalArgumentException("Unknown ViewModel class")
        }
    }
}

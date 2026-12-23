package com.example

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.room.Room
import androidx.test.platform.app.InstrumentationRegistry
import com.example.data.AppSetting
import com.example.data.HenaDatabase
import com.example.data.PeriodDay
import com.example.data.PeriodRepository
import com.example.ui.theme.MyApplicationTheme
import com.example.viewmodel.HenaViewModel
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import java.time.LocalDate

/** Prepared Compose + production ViewModel/Room journeys; NOT COMPILED OR RUN here.
 * Uses only an isolated in-memory database, never DatabaseProvider/user storage.
 * Does not establish full access/PIN/rotation/process-death/device acceptance.
 */
class NativeDailyJourneyTest {
    @get:Rule val compose = createComposeRule()
    private lateinit var db: HenaDatabase
    private lateinit var vm: HenaViewModel
    private val store = ViewModelStore()
    private val date = LocalDate.of(2026, 11, 22)
    private val original = PeriodDay("2026-11-22", 2, 1, "synthetic mood", "synthetic symptom", "before")
    private var screen by mutableStateOf(0)
    private var deleting by mutableStateOf<PeriodDay?>(null)

    @Before fun prepare() {
        db = Room.inMemoryDatabaseBuilder(
            InstrumentationRegistry.getInstrumentation().targetContext,
            HenaDatabase::class.java).build()
        runBlocking {
            val dao = db.periodDao()
            dao.insertSetting(AppSetting("pin_enabled", "false"))
            dao.insertSetting(AppSetting("username", "synthetic"))
        }
        compose.runOnIdle {
            vm = ViewModelProvider(store, object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    HenaViewModel(PeriodRepository(db.periodDao())) as T
            })[HenaViewModel::class.java]
            vm.setAppForeground(true)
        }
        compose.waitUntil(5_000) { vm.accessState.value.canShowContent }
        compose.setContent {
            MyApplicationTheme {
                if (screen == 1) LoadSymptomLogDialog(vm, date) { screen = 0 }
                if (screen == 2) deleting?.let { DailyLogDeleteButton(vm, it) }
            }
        }
    }

    @After fun finish() {
        compose.runOnIdle { screen = 0 }
        compose.waitForIdle()
        compose.runOnIdle { store.clear() }
        db.close()
    }

    private fun openEditor() {
        compose.runOnIdle { screen = 1 }
        compose.waitUntil(5_000) {
            compose.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().size == 1
        }
    }
    private fun editNotes(text: String) {
        compose.onNode(hasSetTextAction()).performTextReplacement(text)
    }
    private fun awaitClosed() = compose.waitUntil(5_000) { screen == 0 }
    private fun saved() = runBlocking { db.periodDao().getPeriodDay(date.toString()) }

    @Test fun cancelDraftKeepsSavedDayAndSettings() {
        runBlocking { db.periodDao().insertPeriodDay(original) }
        openEditor()
        editNotes("discarded draft")
        compose.onNodeWithText("Anulo").performClick()
        awaitClosed()
        assertEquals(original, saved())
        assertEquals("synthetic", runBlocking { db.periodDao().getSetting("username")?.value })
    }

    @Test fun explicitSaveReopensExactDateWithoutSeedingFlow() {
        openEditor()
        editNotes("Përshëndetje — synthetic draft")
        compose.onNodeWithText("Ruaj").performClick()
        awaitClosed()
        val expected = PeriodDay(date.toString(), 0, 0, "", "", "Përshëndetje — synthetic draft")
        assertEquals(expected, saved())
        assertNull(runBlocking { db.periodDao().getSetting("last_period_start") })
        openEditor()
        compose.onNode(hasSetTextAction()).assertTextContains(expected.notes)
        compose.onNodeWithText("Anulo").performClick()
        awaitClosed()
        assertEquals(expected, saved())
    }

    @Test fun changedRowConflictThenReviewedDeleteCancelAndConfirm() {
        val other = original.copy(dateString = "2026-11-21", notes = "retained other day")
        runBlocking { db.periodDao().insertPeriodDay(original); db.periodDao().insertPeriodDay(other) }
        openEditor()
        editNotes("retained unsaved draft")
        val changed = original.copy(notes = "independently changed")
        runBlocking { db.periodDao().insertPeriodDay(changed) }
        compose.onNodeWithText("Ruaj").performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText("Regjistri ka ndryshuar.", substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNode(hasSetTextAction()).assertTextContains("retained unsaved draft")
        assertEquals(changed, saved())
        compose.onNodeWithText("Anulo").performClick()
        awaitClosed()
        openEditor()
        compose.onNode(hasSetTextAction()).assertTextContains(changed.notes)
        compose.onNodeWithText("Anulo").performClick()
        awaitClosed()
        compose.runOnIdle { deleting = changed; screen = 2 }
        compose.onNodeWithContentDescription("Fshi shënimin e datës ${date}").performClick()
        compose.onNodeWithText("Anulo").performClick()
        assertEquals(changed, saved())
        compose.onNodeWithContentDescription("Fshi shënimin e datës ${date}").performClick()
        compose.onNodeWithText("Fshi shënimin", substring = false).performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText("Fshi shënimin", substring = false)
                .fetchSemanticsNodes().isEmpty()
        }
        assertNull(saved())
        assertEquals(listOf(other), runBlocking { db.periodDao().getAllPeriodDays() })
        assertEquals("synthetic", runBlocking { db.periodDao().getSetting("username")?.value })
    }
}

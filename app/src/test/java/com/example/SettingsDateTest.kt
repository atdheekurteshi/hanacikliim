package com.example

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import com.example.data.AppSetting
import com.example.data.DatabaseProvider
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.rules.RuleChain
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], qualifiers = "w390dp-h2100dp")
class SettingsDateTest {
    private val compose = createAndroidComposeRule<MainActivity>()
    private val settings = object : ExternalResource() {
        // The provider keeps one database for the whole run; an earlier test's one no longer opens.
        private fun forgetDatabase() = DatabaseProvider::class.java.declaredFields
            .filter { !java.lang.reflect.Modifier.isFinal(it.modifiers) }
            .forEach { it.isAccessible = true; it.set(null, null) }

        override fun after() = forgetDatabase()

        override fun before() = runBlocking {
            forgetDatabase()
            val dao = DatabaseProvider.getDatabase(ApplicationProvider.getApplicationContext()).periodDao()
            dao.insertSetting(AppSetting("notifications_asked", "true"))
            dao.insertSetting(AppSetting("last_period_start", "2026-05-24"))
        }
    }

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(settings).around(compose)

    @Test
    fun aDateThatCannotBeReadKeepsTheSettingsOpenAndSaysWhy() {
        compose.waitUntilAtLeastOneExists(hasContentDescription("Cilësimet"), 15_000)
        compose.onNodeWithContentDescription("Cilësimet").performClick()
        compose.waitUntilAtLeastOneExists(hasText("2026-05-24") and hasSetTextAction(), 5_000)
        compose.onNode(hasText("2026-05-24") and hasSetTextAction()).performTextReplacement("24.05.2026")
        compose.onNodeWithText("Ruaj").performScrollTo().performClick()
        compose.onNodeWithText("Cilësimet nuk u ruajtën", substring = true).assertExists()

        compose.onNode(hasText("24.05.2026") and hasSetTextAction()).performTextReplacement("2026-05-25")
        compose.onNodeWithText("Cilësimet nuk u ruajtën", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Ruaj").performClick()
        compose.onNodeWithText("Emri juaj").assertDoesNotExist()
    }
}

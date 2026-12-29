package com.example

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PlainWordingTest {
    @Test
    fun daysSavedByEarlierVersionsShowThePlainLabels() {
        assertEquals("E lumtur", currentLabel("😊 E lumtur"))
        assertEquals("E qetë", currentLabel("E qetë"))
        assertEquals("diçka tjetër", currentLabel("diçka tjetër"))
        assertEquals(
            listOf("Dhimbje barku", "Pagjumësi", "Lodhje fizike"),
            symptomLabels("Dhimbje barku 🩸,Mungesë gjumi 💤,Dhimbje barku,Lodhje fizike")
        )
        assertEquals(emptyList<String>(), symptomLabels(""))
    }

    @Test
    fun screensHaveNoEmojiGradientsOrShadows() {
        val sources = File("src/main/java/com/example").walk().filter { it.extension == "kt" && it.name != "Labels.kt" }.toList()
        assertTrue(sources.size > 5)
        val decoration = Regex("[\\x{1F300}-\\x{1FAFF}\\x{2600}-\\x{27BF}]|Gradient\\(|\\.shadow\\(")
        val found = sources.flatMap { file -> file.readLines().filter { decoration.containsMatchIn(it) }.map { "${file.name}: ${it.trim()}" } }
        assertEquals(emptyList<String>(), found)
    }
}

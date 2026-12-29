package com.example

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp

/** The pictures used in the design. Labels and saved values never contain them. */
object Pictures {
    const val MOON = "🌙"
    const val WATER = "💧"
    const val DIARY = "📖"
    const val FLOW = "🩸"
    const val PAIN = "⚡"

    val moods = mapOf(
        "E lumtur" to "😊",
        "E qetë" to "🌸",
        "E lodhur" to "😴",
        "E irrituar" to "⚡",
        "E ndjeshme" to "🥺",
        "Me dhimbje" to "🤒"
    )

    val phases = mapOf(
        "Faza menstruale" to "🩸",
        "Faza folikulare" to "🌸",
        "Faza ovuluese" to "✨",
        "Faza luteale" to "🌙"
    )
}

/** Decoration only: screen readers skip it, so the text beside it must say everything. */
@Composable
fun Picture(symbol: String?, fontSize: TextUnit = 14.sp) {
    if (!symbol.isNullOrEmpty()) Text(symbol, fontSize = fontSize, modifier = Modifier.clearAndSetSemantics { })
}

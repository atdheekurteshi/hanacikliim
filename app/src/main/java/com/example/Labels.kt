package com.example

// Earlier versions saved these choices with emoji in them. Saved days keep the old text until
// they are edited, so every screen reads them through currentLabel.
private val RENAMED_LABELS = mapOf(
    "😊 E lumtur" to "E lumtur",
    "🌸 E qetë" to "E qetë",
    "😴 E lodhur" to "E lodhur",
    "⚡ E irrituar" to "E irrituar",
    "🥺 E ndjeshme" to "E ndjeshme",
    "🤒 Me dhimbje" to "Me dhimbje",
    "Dhimbje barku 🩸" to "Dhimbje barku",
    "Dhimbje koke 🧠" to "Dhimbje koke",
    "Fryrje 🎈" to "Fryrje",
    "Luhatje humori ⚡" to "Luhatje humori",
    "Lodhje 😴" to "Lodhje",
    "Puçrra 🌸" to "Puçrra",
    "Dhimbje gjoksi ☕" to "Dhimbje gjoksi",
    "Mungesë gjumi 💤" to "Pagjumësi",
    "Ushqim epsh 🍫" to "Dëshirë për ëmbëlsira"
)

fun currentLabel(saved: String): String = RENAMED_LABELS[saved] ?: saved

/** The distinct symptoms in a saved comma-separated list. */
fun symptomLabels(saved: String): List<String> =
    saved.split(",").map { currentLabel(it.trim()) }.filter { it.isNotEmpty() }.distinct()

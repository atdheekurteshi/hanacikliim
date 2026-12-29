package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary = CrimsonRoseSoft,
    onPrimary = Ink,
    secondary = TwilightPurple,
    onSecondary = Ink,
    tertiary = BlossomGold,
    background = Ink,
    onBackground = Paper,
    surface = Panel,
    onSurface = Paper,
    outline = Paper,
    surfaceContainerHigh = Panel,
    surfaceContainerHighest = PanelRaised,
    surfaceVariant = PanelRaised,
    onSurfaceVariant = MutedOnDark
)

private val LightColorScheme = lightColorScheme(
    primary = CrimsonRoseStrong,
    onPrimary = Color.White,
    secondary = TwilightPurpleStrong,
    onSecondary = Color.White,
    tertiary = BlossomGold,
    background = Paper,
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    outline = Ink,
    surfaceContainerHigh = Color.White,
    surfaceContainerHighest = Color(0xFFDFDBE7),
    surfaceVariant = Color(0xFFDFDBE7),
    onSurfaceVariant = MutedOnLight
)

@Composable
fun MyApplicationTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}

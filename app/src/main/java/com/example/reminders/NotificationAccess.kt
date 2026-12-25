package com.example.reminders

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

/** Whether notifications can reach the user, and how to ask for that. */
class NotificationAccess(
    val allowed: Boolean,
    /** Shows Android's permission question if Android will still show it. Otherwise does nothing. */
    val ask: () -> Unit,
    /** Like [ask], but opens the system's notification settings when Android will not ask again. */
    val askOrOpenSettings: () -> Unit
)

@SuppressLint("InlinedApi") // needsPermission is only true on Android 13 and newer.
@Composable
fun rememberNotificationAccess(askedBefore: Boolean, onAsked: () -> Unit): NotificationAccess {
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(HenaNotifications.allowed(context)) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        allowed = HenaNotifications.allowed(context)
    }

    // The answer can also change in the system settings while the app is in the background.
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) allowed = HenaNotifications.allowed(context)
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    fun tryAsk(): Boolean {
        if (!HenaNotifications.needsPermission(context)) return false
        // Android stops showing the question after a second refusal.
        val activity = context.findActivity() ?: return false
        val canAsk = !askedBefore || ActivityCompat.shouldShowRequestPermissionRationale(
            activity, Manifest.permission.POST_NOTIFICATIONS
        )
        if (canAsk) {
            onAsked()
            launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        return canAsk
    }

    return NotificationAccess(
        allowed = allowed,
        ask = { tryAsk() },
        askOrOpenSettings = {
            if (!tryAsk()) context.startActivity(HenaNotifications.systemSettingsIntent(context))
        }
    )
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

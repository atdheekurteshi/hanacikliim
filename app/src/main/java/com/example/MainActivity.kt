package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.material.icons.filled.Lock
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.data.PeriodDay
import com.example.data.CyclePeriod
import com.example.data.PinResult
import com.example.ui.theme.*
import com.example.viewmodel.HenaViewModel
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import com.example.reminders.HenaNotifications
import com.example.reminders.NotificationAccess
import com.example.reminders.ReminderAlarm
import com.example.reminders.rememberNotificationAccess
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        ReminderAlarm.restore(applicationContext)
        setContent {
            MyApplicationTheme {
                HenaApp()
            }
        }
    }
}

enum class HenaTab {
    SOT, KALENDARI, DITARI, KESHILLA
}

@Composable
fun HenaApp() {
    val context = LocalContext.current
    val viewModel: HenaViewModel = viewModel(factory = HenaViewModel.Factory(context))

    val access by viewModel.accessState.collectAsState()
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, viewModel) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_START) viewModel.setAppForeground(true)
            if (event == Lifecycle.Event.ON_STOP) viewModel.setAppForeground(false)
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        viewModel.setAppForeground(lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED))
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            viewModel.setAppForeground(false)
        }
    }

    var currentTab by remember { mutableStateOf(HenaTab.SOT) }
    var showSettingsDialog by remember { mutableStateOf(false) }

    val notificationsAsked by viewModel.notificationsAsked.collectAsState()
    val notificationAccess = rememberNotificationAccess(
        askedBefore = notificationsAsked == true,
        onAsked = { viewModel.updateSetting("notifications_asked", "true") }
    )

    if (!access.loaded || access.failed || !access.foreground) {
        Column(Modifier.fillMaxSize().statusBarsPadding().padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally) {
            Text(if (access.failed) "Cilësimet e privatësisë nuk u lexuan. Të dhënat mbeten të fshehura."
                 else "Duke kontrolluar cilësimet e privatësisë…")
            if (access.failed) Button(onClick = { viewModel.retryAccessSettings() }) {
                Text("Provo përsëri")
            }
        }
    } else if (!access.canShowContent) {
        key(access.epoch) { PinLockScreen(viewModel = viewModel) }
    } else {
        // Most reminders are on from the start, so ask once, when there is a cycle to remind about.
        val lastPeriodStart by viewModel.lastPeriodStart.collectAsState()
        LaunchedEffect(notificationsAsked, lastPeriodStart) {
            if (notificationsAsked == false && lastPeriodStart.isNotEmpty()) notificationAccess.ask()
        }
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
                HenaBottomNavigation(
                    currentTab = currentTab,
                    onTabSelected = { currentTab = it }
                )
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.background)
                    .padding(bottom = innerPadding.calculateBottomPadding())
            ) {
                when (currentTab) {
                    HenaTab.SOT -> SotDashboard(
                        viewModel = viewModel,
                        onOpenSettings = { showSettingsDialog = true }
                    )
                    HenaTab.KALENDARI -> KalendariView(viewModel = viewModel)
                    HenaTab.DITARI -> DitariView(viewModel = viewModel)
                    HenaTab.KESHILLA -> KeshillaView(viewModel)
                }

                if (showSettingsDialog) {
                    SettingsDialog(
                        viewModel = viewModel,
                        notificationAccess = notificationAccess,
                        onDismiss = { showSettingsDialog = false }
                    )
                }
            }
        }
    }
}

@Composable
fun HenaBottomNavigation(
    currentTab: HenaTab,
    onTabSelected: (HenaTab) -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .shadow(
                elevation = 20.dp,
                shape = RoundedCornerShape(28.dp),
                spotColor = CrimsonRose.copy(alpha = 0.25f),
                ambientColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.15f)
            )
            .border(
                width = 1.2.dp,
                brush = Brush.verticalGradient(
                    colors = listOf(
                        MaterialTheme.colorScheme.outline.copy(alpha = 0.15f),
                        MaterialTheme.colorScheme.primary.copy(alpha = 0.15f)
                    )
                ),
                shape = RoundedCornerShape(28.dp)
            ),
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
        tonalElevation = 12.dp,
        shape = RoundedCornerShape(28.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(vertical = 8.dp, horizontal = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            HenaNavItem(
                icon = Icons.Filled.Home,
                label = "Sot",
                isSelected = currentTab == HenaTab.SOT,
                onClick = { onTabSelected(HenaTab.SOT) },
                testTag = "sot_tab"
            )
            HenaNavItem(
                icon = Icons.Filled.DateRange,
                label = "Kalendari",
                isSelected = currentTab == HenaTab.KALENDARI,
                onClick = { onTabSelected(HenaTab.KALENDARI) },
                testTag = "kalendari_tab"
            )
            HenaNavItem(
                icon = Icons.AutoMirrored.Filled.List,
                label = "Ditari",
                isSelected = currentTab == HenaTab.DITARI,
                onClick = { onTabSelected(HenaTab.DITARI) },
                testTag = "ditari_tab"
            )
            HenaNavItem(
                icon = Icons.Filled.Info,
                label = "Këshilla",
                isSelected = currentTab == HenaTab.KESHILLA,
                onClick = { onTabSelected(HenaTab.KESHILLA) },
                testTag = "keshilla_tab"
            )
        }
    }
}

@Composable
fun RowScope.HenaNavItem(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    isSelected: Boolean,
    onClick: () -> Unit,
    testTag: String
) {
    val contentColor = if (isSelected) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.onSurfaceVariant
    }

    val backgroundColor = if (isSelected) {
        MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
    } else {
        Color.Transparent
    }

    Box(
        modifier = Modifier
            .weight(1f)
            .testTag(testTag)
            .clip(RoundedCornerShape(20.dp))
            .background(backgroundColor)
            .selectable(selected = isSelected, role = Role.Tab, onClick = onClick)
            .padding(vertical = 8.dp, horizontal = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(24.dp)
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                color = contentColor
            )
        }
    }
}

// --- TAB 1: SOT DASHBOARD ---
@Composable
fun SotDashboard(
    viewModel: HenaViewModel,
    onOpenSettings: () -> Unit
) {
    val username by viewModel.username.collectAsStateWithLifecycle()
    val cycleLengthVal by viewModel.cycleLength.collectAsStateWithLifecycle()
    val periodLengthVal by viewModel.periodLength.collectAsStateWithLifecycle()
    val lastPeriodStartStr by viewModel.lastPeriodStart.collectAsStateWithLifecycle()

    var selectedDashboardDate by remember { mutableStateOf(LocalDate.now()) }
    var quickLogDate by remember { mutableStateOf<LocalDate?>(null) }
    val today = LocalDate.now()

    val cycleState = viewModel.getCycleState(selectedDashboardDate, lastPeriodStartStr, cycleLengthVal, periodLengthVal)
    val hasCycle = cycleState.cycleDay > 0
    val phaseColor = Color(android.graphics.Color.parseColor(cycleState.colorHex))
    val dateFormatted = viewModel.formatToAlbanianDate(selectedDashboardDate)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 16.dp, bottom = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(modifier = Modifier.weight(1f).padding(end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(Brush.linearGradient(listOf(phaseColor, phaseColor.copy(alpha = 0.4f))))
                        .padding(2.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.surface),
                    contentAlignment = Alignment.Center
                ) {
                    Picture(Pictures.MOON, 22.sp)
                }
                Spacer(modifier = Modifier.width(12.dp))
                Column {
                    Text(
                        text = if (username.isNotBlank()) "Përshëndetje, $username" else "Përshëndetje",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    Text(
                        text = if (selectedDashboardDate == today) "Sot, $dateFormatted" else dateFormatted,
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            IconButton(
                onClick = onOpenSettings,
                colors = IconButtonDefaults.iconButtonColors(
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.primary
                ),
                modifier = Modifier
                    .size(48.dp)
                    .shadow(4.dp, CircleShape, spotColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.2f))
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.15f), CircleShape)
            ) {
                Icon(
                    imageVector = Icons.Filled.Settings,
                    contentDescription = "Cilësimet",
                    modifier = Modifier.size(22.dp)
                )
            }
        }

        val datesList = remember {
            (-4..6).map { today.plusDays(it.toLong()) }
        }

        LazyRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(datesList) { date ->
                val isSelected = date == selectedDashboardDate
                val isCurrentToday = date == today
                val stateForDate = viewModel.getCycleState(date, lastPeriodStartStr, cycleLengthVal, periodLengthVal)

                val stateColor = if (stateForDate.cycleDay > 0) {
                    Color(android.graphics.Color.parseColor(stateForDate.colorHex))
                } else {
                    MaterialTheme.colorScheme.onSurface
                }
                val selectedTextColor = if (stateColor.luminance() > 0.18f) Ink else Color.White

                val dayOfWeekStr = when (date.dayOfWeek.value) {
                    1 -> "Hën"
                    2 -> "Mar"
                    3 -> "Mër"
                    4 -> "Enj"
                    5 -> "Pre"
                    6 -> "Sht"
                    7 -> "Die"
                    else -> ""
                }

                Column(
                    modifier = Modifier
                        .width(56.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(
                            when {
                                isSelected -> stateColor
                                isCurrentToday -> MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                                else -> MaterialTheme.colorScheme.surface
                            }
                        )
                        .border(
                            1.dp,
                            if (isCurrentToday) stateColor else MaterialTheme.colorScheme.outline.copy(alpha = 0.12f),
                            RoundedCornerShape(16.dp)
                        )
                        .selectable(selected = isSelected) { selectedDashboardDate = date }
                        .padding(vertical = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = dayOfWeekStr,
                        fontSize = 14.sp,
                        color = if (isSelected) selectedTextColor else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = date.dayOfMonth.toString(),
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isSelected) selectedTextColor else MaterialTheme.colorScheme.onSurface
                    )
                    if (stateForDate.cycleDay > 0) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .background(if (isSelected) selectedTextColor else stateColor, CircleShape)
                        )
                    }
                }
            }
        }

        if (selectedDashboardDate != today) {
            TextButton(
                onClick = { selectedDashboardDate = today },
                contentPadding = PaddingValues(0.dp)
            ) {
                Text(
                    text = "Kthehu te e sotmja",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Where the selected day falls in the cycle
        Box(
            modifier = Modifier
                .align(Alignment.CenterHorizontally)
                .size(265.dp)
                .background(
                    Brush.radialGradient(
                        listOf(phaseColor.copy(alpha = 0.28f), phaseColor.copy(alpha = 0.08f), Color.Transparent)
                    ),
                    CircleShape
                )
                .border(
                    1.5.dp,
                    Brush.sweepGradient(listOf(phaseColor, phaseColor.copy(alpha = 0.3f), phaseColor)),
                    CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                IFMoonPhaseCanvas(
                    cycleDay = cycleState.cycleDay,
                    cycleLength = cycleLengthVal,
                    phaseColor = phaseColor
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = if (hasCycle) "Dita ${cycleState.cycleDay}" else "Ende pa të dhëna",
                    fontSize = if (hasCycle) 28.sp else 18.sp,
                    fontWeight = FontWeight.Black,
                    color = MaterialTheme.colorScheme.onBackground
                )
                if (hasCycle) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = cycleState.phaseName,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = tagTextColor(phaseColor),
                        modifier = Modifier
                            .background(phaseColor.copy(alpha = 0.18f), RoundedCornerShape(14.dp))
                            .border(1.dp, phaseColor.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                            .padding(horizontal = 12.dp, vertical = 5.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .border(
                    1.dp,
                    Brush.verticalGradient(
                        listOf(MaterialTheme.colorScheme.outline.copy(alpha = 0.15f), phaseColor.copy(alpha = 0.3f))
                    ),
                    RoundedCornerShape(24.dp)
                ),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = cycleState.phaseDescription,
                    fontSize = 16.sp,
                    lineHeight = 24.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )
                if (cycleState.cycleDay > 0) {
                    Spacer(modifier = Modifier.height(16.dp))
                    Row(
                        modifier = Modifier.height(IntrinsicSize.Min),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CycleIndicatorItem(
                            title = "Menstruacionet e ardhshme",
                            value = inDays(cycleState.nextPeriodDaysLeft),
                            subtitle = cycleState.nextPeriodDateFormatted.substringAfter(", "),
                            icon = Icons.Filled.DateRange,
                            accentColor = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                        CycleIndicatorItem(
                            title = "Ovulimi i parashikuar",
                            value = inDays(cycleState.ovulationDayLeft),
                            subtitle = if (cycleState.isFertile) "Ditë pjellore" else null,
                            icon = Icons.Filled.Info,
                            accentColor = BlossomGold,
                            modifier = Modifier.weight(1f).fillMaxHeight()
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        // Open the confirmed daily editor; opening/cancelling never writes.
        Button(
            onClick = {
                if (quickLogDate == null) quickLogDate = LocalDate.now()
            },
            colors = ButtonDefaults.buttonColors(
                containerColor = CrimsonRoseStrong,
                contentColor = Color.White
            ),
            shape = RoundedCornerShape(20.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp)
                .shadow(
                    elevation = 12.dp,
                    shape = RoundedCornerShape(20.dp),
                    spotColor = CrimsonRose.copy(alpha = 0.5f),
                    ambientColor = CrimsonRose.copy(alpha = 0.2f)
                )
                .testTag("submit_button")
        ) {
            Icon(imageVector = Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(22.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = "Regjistro të dhënat e sotme",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold
            )
        }
        quickLogDate?.let { date ->
            key(date) {
                LoadSymptomLogDialog(viewModel, date, onDismiss = { quickLogDate = null })
            }
        }

        Spacer(modifier = Modifier.height(24.dp))

        CycleLoggingComponent(viewModel = viewModel)

        Spacer(modifier = Modifier.height(16.dp))

        WaterTrackerCard(selectedDate = selectedDashboardDate, viewModel = viewModel)

        Spacer(modifier = Modifier.height(24.dp))
    }
}

private fun inDays(days: Int) = when (days) {
    0 -> "Sot"
    1 -> "Pas 1 dite"
    else -> "Pas $days ditësh"
}

@Composable
fun WaterTrackerCard(
    selectedDate: LocalDate,
    viewModel: HenaViewModel
) {
    val allSettings by viewModel.allSettings.collectAsStateWithLifecycle()
    val dateStr = selectedDate.format(DateTimeFormatter.ISO_LOCAL_DATE)
    val waterKey = "water_ml_$dateStr"
    val loggedWater = allSettings[waterKey]?.toIntOrNull() ?: 0
    val targetWater = 2000
    val progress = (loggedWater.toFloat() / targetWater).coerceIn(0f, 1f)

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .border(
                1.dp,
                Brush.horizontalGradient(
                    listOf(AquaHydrate.copy(alpha = 0.3f), MaterialTheme.colorScheme.outline.copy(alpha = 0.12f))
                ),
                RoundedCornerShape(24.dp)
            ),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier.size(36.dp).background(AquaHydrate.copy(alpha = 0.12f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Picture(Pictures.WATER, 18.sp)
                    }
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = "Uji",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Text(
                    text = "$loggedWater / $targetWater ml",
                    maxLines = 1,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = tagTextColor(AquaHydrate),
                    modifier = Modifier
                        .background(AquaHydrate.copy(alpha = 0.12f), RoundedCornerShape(12.dp))
                        .border(1.dp, AquaHydrate.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                )
            }

            Spacer(modifier = Modifier.height(14.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(12.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.12f))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(fraction = progress)
                        .clip(CircleShape)
                        .background(Brush.horizontalGradient(listOf(AquaHydrate, Color(0xFF0088FF))))
                )
            }
            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(250, 500).forEach { ml ->
                    Button(
                        onClick = { viewModel.updateSetting(waterKey, (loggedWater + ml).toString()) },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF3B82F6).copy(alpha = 0.15f),
                            contentColor = tagTextColor(Color(0xFF8AB4FF))
                        ),
                        modifier = Modifier.weight(1f).height(48.dp)
                    ) {
                        Text("+$ml ml", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    }
                }

                if (loggedWater > 0) {
                    Button(
                        onClick = { viewModel.updateSetting(waterKey, (loggedWater - 250).coerceAtLeast(0).toString()) },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.08f),
                            contentColor = MaterialTheme.colorScheme.onSurface
                        ),
                        contentPadding = PaddingValues(0.dp),
                        modifier = Modifier.size(48.dp).semantics { contentDescription = "Hiq 250 ml" }
                    ) {
                        Text("−", fontSize = 20.sp, modifier = Modifier.clearAndSetSemantics { })
                    }
                }
            }
        }
    }
}

@Composable
fun CycleLoggingComponent(viewModel: HenaViewModel) {
    val allCyclePeriods by viewModel.allCyclePeriods.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val saveScope = rememberCoroutineScope()
    var saving by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<CyclePeriod?>(null) }
    var deleteEpoch by remember { mutableLongStateOf(0L) }
    var deleteError by remember { mutableStateOf("") }
    var editingBaseline by remember { mutableStateOf<CyclePeriod?>(null) }

    // Form Inputs State
    var startDateInput by remember { mutableStateOf(LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)) }
    var endDateInput by remember { mutableStateOf("") }
    var isOngoing by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf("") }
    var successMessage by remember { mutableStateOf("") }

    // Editing state: if editingCycleId is not null, we are editing that cycle ID
    var editingCycleId by remember { mutableStateOf<Int?>(null) }

    // Quick logging state / check
    val activeOngoingCycle = allCyclePeriods.find { it.endDateString == null }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface
        )
    ) {
        Column(
            modifier = Modifier
                .padding(20.dp)
                .animateContentSize()
        ) {
            // Header with icon and adaptive mode indicator
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Filled.DateRange,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(24.dp)
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(
                        text = if (editingCycleId != null) "Ndrysho ciklin" else "Menstruacionet",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }

                // If editing, show editing badge
                if (editingCycleId != null) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = "Po ndryshoni",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = if (editingCycleId != null) {
                    "Ndryshoni datën e fillimit ose të mbarimit."
                } else {
                    "Shënoni ditën e parë dhe të fundit."
                },
                fontSize = 14.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(modifier = Modifier.height(16.dp))

            // Quick log helper actions when NOT in editing mode
            if (editingCycleId == null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (activeOngoingCycle != null) {
                        // There's an active ongoing cycle, offer a single button to CLOSE it today
                        Button(
                            enabled = !saving && deleteTarget == null,
                            onClick = {
                                if (saving || deleteTarget != null) return@Button
                                try {
                                    val startLocal = LocalDate.parse(activeOngoingCycle.startDateString)
                                    val today = LocalDate.now()
                                    if (today.isBefore(startLocal)) {
                                        throw IllegalArgumentException("Data e sotme është para datës së fillimit të ciklit.")
                                    }
                                    editingCycleId = activeOngoingCycle.id
                                    editingBaseline = activeOngoingCycle
                                    startDateInput = activeOngoingCycle.startDateString
                                    endDateInput = today.format(DateTimeFormatter.ISO_LOCAL_DATE)
                                    isOngoing = false
                                    successMessage = "Kontrolloni datat dhe shtypni Ruaj."
                                    errorMessage = ""
                                } catch (e: Exception) {
                                    errorMessage = e.message ?: "Gabim gjatë mbylljes së ciklit."
                                    successMessage = ""
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = CrimsonRose.copy(alpha = 0.12f),
                                contentColor = MaterialTheme.colorScheme.primary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(vertical = 10.dp)
                        ) {
                            Text(
                                text = "Mbaruan sot",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    } else {
                        // No active ongoing cycle, offer a single button to START one today
                        Button(
                            enabled = !saving && deleteTarget == null,
                            onClick = {
                                if (saving || deleteTarget != null) return@Button
                                try {
                                    val today = LocalDate.now()
                                    editingBaseline = null
                                    startDateInput = today.format(DateTimeFormatter.ISO_LOCAL_DATE)
                                    endDateInput = ""
                                    isOngoing = true
                                    successMessage = "Kontrolloni datat dhe shtypni Ruaj."
                                    errorMessage = ""
                                } catch (e: Exception) {
                                    errorMessage = e.message ?: "Gabim gjatë fillimit të ciklit."
                                    successMessage = ""
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = CrimsonRose.copy(alpha = 0.12f),
                                contentColor = MaterialTheme.colorScheme.primary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(vertical = 10.dp)
                        ) {
                            Text(
                                text = "Filluan sot",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            // Start Date Input
            Text(
                text = "Data e fillimit (VVVV-MM-DD)",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(4.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    enabled = !saving && deleteTarget == null,
                    value = startDateInput,
                    onValueChange = {
                        if (saving || deleteTarget != null) return@OutlinedTextField
                        startDateInput = it
                        errorMessage = ""
                        successMessage = ""
                    },
                    placeholder = { Text("Shembull: 2026-06-14") },
                    modifier = Modifier.weight(1f),
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    trailingIcon = {
                        IconButton(enabled = !saving && deleteTarget == null, onClick = {
                            if (saving || deleteTarget != null) return@IconButton
                            val initialDate = try { LocalDate.parse(startDateInput.trim()) } catch (e: Exception) { LocalDate.now() }
                            android.app.DatePickerDialog(
                                context,
                                { _, year, month, dayOfMonth ->
                                    if (!saving && deleteTarget == null) {
                                        startDateInput = LocalDate.of(year, month + 1, dayOfMonth).format(DateTimeFormatter.ISO_LOCAL_DATE)
                                        errorMessage = ""
                                        successMessage = ""
                                    }
                                },
                                initialDate.year,
                                initialDate.monthValue - 1,
                                initialDate.dayOfMonth
                            ).show()
                        }) {
                            Icon(
                                imageVector = Icons.Filled.DateRange,
                                contentDescription = "Zgjidh datën",
                                tint = MaterialTheme.colorScheme.primary
                            )
                        }
                    },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                    )
                )
                Button(
                    enabled = !saving && deleteTarget == null,
                    onClick = {
                        if (saving || deleteTarget != null) return@Button
                        startDateInput = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
                        errorMessage = ""
                        successMessage = ""
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        contentColor = MaterialTheme.colorScheme.primary
                    ),
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp)
                ) {
                    Text("Sot", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Is Ongoing Checkbox
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(enabled = !saving && deleteTarget == null) {
                        if (saving || deleteTarget != null) return@clickable
                        isOngoing = !isOngoing
                        if (isOngoing) endDateInput = ""
                        errorMessage = ""
                        successMessage = ""
                    }
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Checkbox(
                    enabled = !saving && deleteTarget == null,
                    checked = isOngoing,
                    onCheckedChange = {
                        if (saving || deleteTarget != null) return@Checkbox
                        isOngoing = it
                        if (isOngoing) endDateInput = ""
                        errorMessage = ""
                        successMessage = ""
                    },
                    colors = CheckboxDefaults.colors(checkedColor = CrimsonRoseStrong)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = "Ende nuk kanë mbaruar",
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }

            // End Date Input (only shown if not ongoing, with smooth AnimatedVisibility transition)
            AnimatedVisibility(visible = !isOngoing) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "Data e mbarimit (VVVV-MM-DD)",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            enabled = !saving && deleteTarget == null,
                            value = endDateInput,
                            onValueChange = {
                                if (saving || deleteTarget != null) return@OutlinedTextField
                                endDateInput = it
                                errorMessage = ""
                                successMessage = ""
                            },
                            placeholder = { Text("Shembull: 2026-06-19") },
                            modifier = Modifier.weight(1f),
                            textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            trailingIcon = {
                                IconButton(enabled = !saving && deleteTarget == null, onClick = {
                            if (saving || deleteTarget != null) return@IconButton
                                    val initialDate = try {
                                        if (endDateInput.trim().isNotEmpty()) LocalDate.parse(endDateInput.trim()) else LocalDate.now()
                                    } catch (e: Exception) {
                                        LocalDate.now()
                                    }
                                    android.app.DatePickerDialog(
                                        context,
                                        { _, year, month, dayOfMonth ->
                                            if (!saving && deleteTarget == null) {
                                                endDateInput = LocalDate.of(year, month + 1, dayOfMonth).format(DateTimeFormatter.ISO_LOCAL_DATE)
                                                errorMessage = ""
                                                successMessage = ""
                                            }
                                        },
                                        initialDate.year,
                                        initialDate.monthValue - 1,
                                        initialDate.dayOfMonth
                                    ).show()
                                }) {
                                    Icon(
                                        imageVector = Icons.Filled.DateRange,
                                        contentDescription = "Zgjidh datën",
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                }
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                            )
                        )
                        Button(
                            enabled = !saving && deleteTarget == null,
                            onClick = {
                                if (saving || deleteTarget != null) return@Button
                                endDateInput = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
                                errorMessage = ""
                                successMessage = ""
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                                contentColor = MaterialTheme.colorScheme.primary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp)
                        ) {
                            Text("Sot", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // Real-time calculation feedback
            val calculatedDays = remember(startDateInput, endDateInput, isOngoing) {
                try {
                    val s = LocalDate.parse(startDateInput.trim())
                    val e = if (isOngoing || endDateInput.trim().isEmpty()) null else LocalDate.parse(endDateInput.trim())
                    if (s != null && e != null) {
                        ChronoUnit.DAYS.between(s, e) + 1
                    } else null
                } catch (ex: Exception) {
                    null
                }
            }

            if (calculatedDays != null && calculatedDays > 0) {
                Spacer(modifier = Modifier.height(12.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(CrimsonRose.copy(alpha = 0.08f))
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Text(
                        text = "Zgjatën $calculatedDays ditë.",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }

            // Error or Success Messages
            if (errorMessage.isNotEmpty()) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = errorMessage,
                    color = MaterialTheme.colorScheme.error,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            if (successMessage.isNotEmpty()) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = successMessage,
                    color = MaterialTheme.colorScheme.onSurface,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Form Action Buttons Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // If editing, show dynamic Cancel button
                if (editingCycleId != null) {
                    OutlinedButton(
                        enabled = !saving && deleteTarget == null,
                        onClick = {
                            if (saving || deleteTarget != null) return@OutlinedButton
                            // Reset editing mode
                            editingCycleId = null
                            editingBaseline = null
                            startDateInput = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
                            endDateInput = ""
                            isOngoing = true
                            errorMessage = ""
                            successMessage = ""
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            contentColor = MaterialTheme.colorScheme.onSurfaceVariant
                        ),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                    ) {
                        Text(
                            text = "Anulo",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                // Main Save/Update button
                Button(
                    enabled = !saving && deleteTarget == null,
                    onClick = {
                        if (saving || deleteTarget != null) return@Button
                        try {
                            val parsedStart = LocalDate.parse(startDateInput.trim())
                            val parsedEnd = if (isOngoing) null else {
                                if (endDateInput.trim().isEmpty()) {
                                    throw IllegalArgumentException("Ju lutem plotësoni datën e mbarimit ose zgjidhni 'në vazhdim'.")
                                }
                                LocalDate.parse(endDateInput.trim())
                            }

                            if (parsedEnd != null && parsedEnd.isBefore(parsedStart)) {
                                throw IllegalArgumentException("Data e mbarimit nuk mund të jetë para datës së fillimit.")
                            }

                            val submittedBaseline = editingBaseline
                            if (editingCycleId != null && submittedBaseline?.id != editingCycleId) {
                                throw IllegalArgumentException("Rihapni ciklin para ruajtjes.")
                            }
                            saving = true
                            successMessage = ""
                            errorMessage = ""
                            saveScope.launch {
                                try {
                                    when (viewModel.saveCyclePeriod(parsedStart, parsedEnd, submittedBaseline)) {
                                        HenaViewModel.CycleSaveResult.SAVED -> {
                                            successMessage = "Ruajtja e ciklit u konfirmua."
                                            editingCycleId = null
                                            editingBaseline = null
                                            endDateInput = ""
                                            isOngoing = true
                                        }
                                        HenaViewModel.CycleSaveResult.CONFLICT -> errorMessage =
                                            "Cikli ka ndryshuar ose kjo datë ekziston. Drafti mbetet; kontrolloni historikun dhe rihapni ciklin."
                                        HenaViewModel.CycleSaveResult.FAILED -> errorMessage =
                                            "Ruajtja nuk u konfirmua. Drafti mbetet; kontrolloni historikun para një prove tjetër."
                                    }
                                } catch (e: kotlinx.coroutines.CancellationException) {
                                    throw e
                                } finally {
                                    saving = false
                                }
                            }
                        } catch (e: java.time.format.DateTimeParseException) {
                            errorMessage = "Format i pasaktë. Përdorni formatin VVVV-MM-DD (shembull: 2026-06-14)."
                            successMessage = ""
                        } catch (e: IllegalArgumentException) {
                            errorMessage = e.message ?: "Gabim."
                            successMessage = ""
                        }
                    },
                    modifier = Modifier
                        .weight(if (editingCycleId != null) 1.5f else 1f)
                        .height(48.dp)
                        .testTag("save_cycle_button"),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = CrimsonRoseStrong,
                        contentColor = Color.White
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(
                        text = if (saving && deleteTarget != null) "Duke fshirë…" else if (saving) "Duke ruajtur…" else if (editingCycleId != null) "Ruaj ndryshimet" else "Ruaj ciklin",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            // Divider and history list
            Spacer(modifier = Modifier.height(20.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.15f))
            )
            Spacer(modifier = Modifier.height(16.dp))

            Text(
                text = "Ciklet e regjistruara",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Spacer(modifier = Modifier.height(8.dp))

            if (allCyclePeriods.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Ende nuk keni regjistruar asnjë cikël.",
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                }
            } else {
                Column(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    allCyclePeriods.take(5).forEach { cycle ->
                        val startLocal = try { LocalDate.parse(cycle.startDateString) } catch(e: Exception) { null }
                        val endLocal = if (cycle.endDateString != null) {
                            try { LocalDate.parse(cycle.endDateString) } catch(e: Exception) { null }
                        } else null

                        val formattedStart = if (startLocal != null) {
                            viewModel.formatToAlbanianDate(startLocal).substringAfter(", ")
                        } else cycle.startDateString

                        val formattedEnd = if (cycle.endDateString == null) {
                            "Në vazhdim"
                        } else if (endLocal != null) {
                            viewModel.formatToAlbanianDate(endLocal).substringAfter(", ")
                        } else cycle.endDateString

                        val durationText = if (startLocal != null && endLocal != null) {
                            val days = ChronoUnit.DAYS.between(startLocal, endLocal) + 1
                            "$days ditë"
                        } else "Aktiv"

                        val isCurrentEditing = editingCycleId == cycle.id

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(
                                    if (isCurrentEditing) CrimsonRose.copy(alpha = 0.08f)
                                    else MaterialTheme.colorScheme.background.copy(alpha = 0.5f)
                                )
                                .border(
                                    width = if (isCurrentEditing) 1.5.dp else 0.dp,
                                    color = if (isCurrentEditing) CrimsonRose else Color.Transparent,
                                    shape = RoundedCornerShape(12.dp)
                                )
                                .clickable(enabled = !saving && deleteTarget == null) {
                        if (saving || deleteTarget != null) return@clickable
                                    // Clicking row loads cycle into state for editing
                                    editingCycleId = cycle.id
                                    editingBaseline = cycle
                                    startDateInput = cycle.startDateString
                                    endDateInput = cycle.endDateString ?: ""
                                    isOngoing = (cycle.endDateString == null)
                                    errorMessage = ""
                                    successMessage = "Po ndryshoni $formattedStart – $formattedEnd."
                                }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(6.dp)
                                            .clip(CircleShape)
                                            .background(if (cycle.endDateString == null) Color(0xFF10B981) else CrimsonRose)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "$formattedStart – $formattedEnd",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = if (cycle.endDateString == null) "Vazhdon" else durationText,
                                    fontSize = 14.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                // Edit icon/button
                                IconButton(
                                    enabled = !saving && deleteTarget == null,
                                    onClick = {
                                        if (saving || deleteTarget != null) return@IconButton
                                        editingCycleId = cycle.id
                                        editingBaseline = cycle
                                        startDateInput = cycle.startDateString
                                        endDateInput = cycle.endDateString ?: ""
                                        isOngoing = (cycle.endDateString == null)
                                        errorMessage = ""
                                        successMessage = "Po ndryshoni $formattedStart – $formattedEnd."
                                    },
                                    modifier = Modifier.size(48.dp),
                                    colors = IconButtonDefaults.iconButtonColors(
                                        contentColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.8f)
                                    )
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Edit,
                                        contentDescription = "Redakto ciklin",
                                        modifier = Modifier.size(16.dp)
                                    )
                                }

                                // Delete icon/button
                                IconButton(
                                    enabled = !saving && deleteTarget == null,
                                    onClick = {
                                        if (saving || deleteTarget != null) return@IconButton
                                        deleteEpoch += 1
                                        deleteTarget = cycle
                                        deleteError = ""
                                        successMessage = ""
                                    },
                                    modifier = Modifier.size(48.dp),
                                    colors = IconButtonDefaults.iconButtonColors(
                                        contentColor = MaterialTheme.colorScheme.error.copy(alpha = 0.7f)
                                    )
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Delete,
                                        contentDescription = "Fshij ciklin",
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                    if (allCyclePeriods.size > 5) {
                        Text(
                            text = "+ edhe ${allCyclePeriods.size - 5} cikle të tjera në historik",
                            fontSize = 14.sp,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(top = 4.dp),
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
    deleteTarget?.let { target ->
        val targetEpoch = deleteEpoch
        AlertDialog(
            onDismissRequest = {
                if (!saving && deleteTarget === target && deleteEpoch == targetEpoch) {
                    deleteTarget = null
                    deleteError = ""
                }
            },
            title = { Text("Fshi këtë cikël?") },
            text = {
                Column {
                    Text("Fillimi: ${target.startDateString}; mbarimi: ${target.endDateString ?: "në vazhdim"}.")
                    Text("Kjo heq vetëm këtë regjistër cikli. Shënimet ditore dhe cilësimet nuk fshihen. Fshirja nuk mund të zhbëhet këtu.")
                    if (editingCycleId == target.id) Text("Drafti i këtij cikli hiqet vetëm pasi fshirja të konfirmohet.")
                    if (deleteError.isNotEmpty()) Text(deleteError, color = MaterialTheme.colorScheme.error)
                    if (saving) Text("Duke fshirë…")
                }
            },
            confirmButton = {
                TextButton(enabled = !saving, onClick = {
                    if (saving || deleteTarget !== target || deleteEpoch != targetEpoch) return@TextButton
                    saving = true
                    deleteError = ""
                    saveScope.launch {
                        try {
                            when (viewModel.deleteCyclePeriod(target)) {
                                HenaViewModel.CycleDeleteResult.DELETED -> {
                                    if (editingCycleId == target.id) {
                                        editingCycleId = null
                                        editingBaseline = null
                                        startDateInput = LocalDate.now().format(DateTimeFormatter.ISO_LOCAL_DATE)
                                        endDateInput = ""
                                        isOngoing = true
                                    }
                                    deleteTarget = null
                                    errorMessage = ""
                                    successMessage = "Fshirja e ciklit me fillim ${target.startDateString} u konfirmua."
                                }
                                HenaViewModel.CycleDeleteResult.CONFLICT -> deleteError =
                                    "Regjistri ka ndryshuar ose mungon. Anuloni dhe kontrolloni historikun para se të zgjidhni përsëri."
                                HenaViewModel.CycleDeleteResult.FAILED -> deleteError =
                                    "Fshirja nuk u konfirmua. Drafti mbetet. Anuloni dhe kontrolloni historikun para një prove tjetër."
                            }
                        } catch (e: kotlinx.coroutines.CancellationException) {
                            throw e
                        } finally {
                            saving = false
                        }
                    }
                }) { Text("Fshi ciklin") }
            },
            dismissButton = {
                TextButton(enabled = !saving, onClick = {
                    if (!saving && deleteTarget === target && deleteEpoch == targetEpoch) {
                        deleteTarget = null
                        deleteError = ""
                    }
                }) { Text("Anulo") }
            }
        )
    }

}

@Composable
fun CycleIndicatorItem(
    title: String,
    value: String,
    subtitle: String?,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    accentColor: Color,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.06f), RoundedCornerShape(16.dp))
            .padding(12.dp)
    ) {
        Icon(imageVector = icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(20.dp))
        Spacer(modifier = Modifier.height(4.dp))
        Text(text = title, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            text = value,
            fontSize = 16.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface
        )
        if (subtitle != null) {
            Text(text = subtitle, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** The accent colours are only bright enough for text on the dark background. */
@Composable
private fun tagTextColor(accent: Color): Color = when {
    MaterialTheme.colorScheme.background.luminance() > 0.5f -> MaterialTheme.colorScheme.onSurface
    accent == CrimsonRose -> CrimsonRoseSoft
    else -> accent
}

@Composable
fun MiniTag(text: String, color: Color, picture: String? = null) {
    Row(
        modifier = Modifier
            .background(color.copy(alpha = 0.15f), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text = text, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = tagTextColor(color))
        Picture(picture, 12.sp)
    }
}

/** The moon is new at the start of the cycle and full halfway through. Day 0 means no cycle is known. */
@Composable
fun IFMoonPhaseCanvas(
    cycleDay: Int,
    cycleLength: Int,
    phaseColor: Color
) {
    val unlit = MaterialTheme.colorScheme.surfaceVariant
    val orbit = MaterialTheme.colorScheme.outline.copy(alpha = 0.15f)

    Canvas(modifier = Modifier.size(130.dp)) {
        val radius = size.minDimension * 0.38f
        val orbitRadius = radius + 9.dp.toPx()

        // How much of the cycle has passed
        drawCircle(color = orbit, radius = orbitRadius, style = Stroke(1.dp.toPx()))
        if (cycleDay > 0) {
            drawArc(
                color = phaseColor.copy(alpha = 0.8f),
                startAngle = -90f,
                sweepAngle = (cycleDay.toFloat() / cycleLength).coerceIn(0f, 1f) * 360f,
                useCenter = false,
                style = Stroke(2.dp.toPx(), cap = StrokeCap.Round),
                topLeft = Offset(center.x - orbitRadius, center.y - orbitRadius),
                size = androidx.compose.ui.geometry.Size(orbitRadius * 2, orbitRadius * 2)
            )
        }

        drawCircle(color = phaseColor.copy(alpha = 0.15f), radius = radius + 3.dp.toPx())
        drawCircle(color = unlit, radius = radius)

        if (cycleDay > 0) {
            val progress = (cycleDay - 1).toFloat() / cycleLength
            val waxing = progress <= 0.5f
            // Half the width of the line between light and shadow; negative once more than half is lit.
            val terminator = kotlin.math.cos(2 * Math.PI * progress).toFloat() * radius
            val halfWidth = kotlin.math.abs(terminator)
            val lit = Path().apply {
                arcTo(Rect(center, radius), -90f, if (waxing) 180f else -180f, true)
                val curve = Rect(center.x - halfWidth, center.y - radius, center.x + halfWidth, center.y + radius)
                arcTo(curve, 90f, if (waxing == (terminator > 0)) -180f else 180f, false)
                close()
            }
            drawPath(lit, phaseColor)
        }

        // Craters
        listOf(Triple(-0.3f, -0.2f, 0.2f), Triple(0.4f, 0.3f, 0.12f), Triple(-0.1f, 0.5f, 0.08f)).forEach { (x, y, r) ->
            drawCircle(
                color = Color.White.copy(alpha = 0.12f),
                radius = radius * r,
                center = Offset(center.x + radius * x, center.y + radius * y)
            )
        }
    }
}

private enum class DayMark(val label: String) {
    RECORDED("Menstruacione të regjistruara"),
    PREDICTED("Menstruacione të parashikuara"),
    FERTILE("Ditët pjellore të parashikuara")
}

private fun Modifier.dayMark(mark: DayMark?): Modifier = when (mark) {
    DayMark.RECORDED -> background(CrimsonRoseStrong, CircleShape)
    DayMark.PREDICTED -> drawBehind {
        val stroke = 2.dp.toPx()
        drawCircle(
            color = CrimsonRose,
            radius = (size.minDimension - stroke) / 2,
            style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx())))
        )
    }
    DayMark.FERTILE -> background(BlossomGold.copy(alpha = 0.35f), CircleShape)
    null -> this
}

@Composable
private fun CalendarKey() {
    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        DayMark.entries.forEach { mark ->
            CalendarKeyRow(mark.label) { Box(Modifier.size(20.dp).dayMark(mark)) }
        }
        CalendarKeyRow("Simptoma të regjistruara") {
            Box(Modifier.size(6.dp).background(MaterialTheme.colorScheme.secondary, CircleShape))
        }
    }
}

@Composable
private fun CalendarKeyRow(label: String, sample: @Composable () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(modifier = Modifier.size(20.dp), contentAlignment = Alignment.Center) { sample() }
        Spacer(modifier = Modifier.width(10.dp))
        Text(text = label, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurface)
    }
}

// --- TAB 2: KALENDARI VIEW ---
@Composable
fun KalendariView(viewModel: HenaViewModel) {
    val selectedDate by viewModel.selectedDate.collectAsStateWithLifecycle()
    val allPeriodDays by viewModel.allPeriodDays.collectAsStateWithLifecycle()
    val cycleLengthVal by viewModel.cycleLength.collectAsStateWithLifecycle()
    val periodLengthVal by viewModel.periodLength.collectAsStateWithLifecycle()
    val lastPeriodStartStr by viewModel.lastPeriodStart.collectAsStateWithLifecycle()

    val cyclePeriods by viewModel.allCyclePeriods.collectAsStateWithLifecycle()
    val today = LocalDate.now()

    var showLogDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .padding(horizontal = 16.dp)
            .verticalScroll(rememberScrollState())
    ) {
        Spacer(modifier = Modifier.height(16.dp))
        Text(
            text = "Kalendari",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground
        )

        Spacer(modifier = Modifier.height(12.dp))

        // Month Selector Card
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(
                containerColor = MaterialTheme.colorScheme.surface
            )
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Month Selector Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = { viewModel.navigateMonth(-1) }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                            contentDescription = "Muaji i kaluar"
                        )
                    }
                    Text(
                        text = viewModel.getMonthYearAlbanian(selectedDate),
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    IconButton(onClick = { viewModel.navigateMonth(1) }) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            contentDescription = "Muaji tjetër"
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Days of Week labels (Albanian)
                Row(modifier = Modifier.fillMaxWidth()) {
                    val daysHeader = listOf("H", "M", "M", "E", "P", "S", "D")
                    daysHeader.forEach { dayLetter ->
                        Text(
                            text = dayLetter,
                            modifier = Modifier.weight(1f),
                            textAlign = TextAlign.Center,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                // Calendar Grid calculation
                val firstDayOfMonth = selectedDate.withDayOfMonth(1)
                val daysInMonth = selectedDate.lengthOfMonth()
                
                // DayOfWeek value: 1 = Monday, 7 = Sunday
                val firstDayOfWeekIndex = firstDayOfMonth.dayOfWeek.value
                val leadingEmptyCells = firstDayOfWeekIndex - 1

                val totalCells = leadingEmptyCells + daysInMonth
                val rowsCount = (totalCells + 6) / 7

                for (r in 0 until rowsCount) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        for (c in 0..6) {
                            val cellIndex = r * 7 + c
                            val dayNumber = cellIndex - leadingEmptyCells + 1

                            if (cellIndex < leadingEmptyCells || dayNumber > daysInMonth) {
                                // Empty placeholder cell
                                Spacer(modifier = Modifier.weight(1f))
                            } else {
                                val cellDate = selectedDate.withDayOfMonth(dayNumber)
                                val cellDateStr = cellDate.format(DateTimeFormatter.ISO_LOCAL_DATE)

                                // Determine logs & predictions
                                val loggedDay = allPeriodDays.firstOrNull { it.dateString == cellDateStr }
                                val isRecordedPeriod = (loggedDay != null && loggedDay.flow > 0) ||
                                    cyclePeriods.any { it.covers(cellDate, periodLengthVal, today) }

                                // Cycle prediction logic inside cell
                                var isPredictedPeriod = false
                                var isPredictedFertile = false

                                val lastStart = try { LocalDate.parse(lastPeriodStartStr) }
                                                catch (_: Exception) { null }
                                if (lastStart != null && cycleLengthVal in 15..45 && periodLengthVal in 2..10) {
                                    val daysDiff = ChronoUnit.DAYS.between(lastStart, cellDate)
                                    if (daysDiff >= 0) {
                                        val cycleDay = (daysDiff % cycleLengthVal).toInt() + 1
                                        val phaseDays = PhaseDays(cycleLengthVal, periodLengthVal)
                                        isPredictedPeriod = cycleDay in phaseDays.menstrual
                                        isPredictedFertile = cycleDay in phaseDays.fertile
                                    }
                                }
                                val dayMark = when {
                                    isRecordedPeriod -> DayMark.RECORDED
                                    isPredictedPeriod -> DayMark.PREDICTED
                                    isPredictedFertile -> DayMark.FERTILE
                                    else -> null
                                }

                                val isToday = cellDate.isEqual(today)
                                val isSelected = cellDate.isEqual(selectedDate)

                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .aspectRatio(1f)
                                        .padding(2.dp)
                                        .clip(CircleShape)
                                        .then(
                                            if (dayMark == null && isToday) {
                                                Modifier.background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f))
                                            } else {
                                                Modifier.dayMark(dayMark)
                                            }
                                        )
                                        .border(
                                            2.dp,
                                            if (isSelected) MaterialTheme.colorScheme.onSurface else Color.Transparent,
                                            CircleShape
                                        )
                                        .semantics { dayMark?.let { stateDescription = it.label } }
                                        .clickable {
                                            viewModel.selectDate(cellDate)
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text(
                                            text = dayNumber.toString(),
                                            fontSize = 14.sp,
                                            fontWeight = if (isSelected || isToday) FontWeight.Bold else FontWeight.Normal,
                                            color = if (dayMark == DayMark.RECORDED) Color.White else MaterialTheme.colorScheme.onSurface
                                        )

                                        // Indicators row below day number
                                        Row(
                                            horizontalArrangement = Arrangement.Center,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            if (loggedDay != null && loggedDay.symptoms.isNotEmpty()) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(4.dp)
                                                        .clip(CircleShape)
                                                        .background(if (dayMark == DayMark.RECORDED) Color.White else MaterialTheme.colorScheme.secondary)
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                CalendarKey()
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Selected Date Log Details card
        val selectedDayLog = allPeriodDays.firstOrNull {
            it.dateString == selectedDate.format(DateTimeFormatter.ISO_LOCAL_DATE)
        }
        val formattedSelectedDate = viewModel.formatToAlbanianDate(selectedDate)

        Card(
            modifier = Modifier.fillMaxWidth().animateContentSize(),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(
                containerColor = MaterialTheme.colorScheme.surface
            )
        ) {
            Column(
                modifier = Modifier.padding(16.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = formattedSelectedDate,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (selectedDate.isEqual(LocalDate.now())) "Sot" else "Dita e zgjedhur",
                            fontSize = 14.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    Button(
                        onClick = { showLogDialog = true },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = CrimsonRose.copy(alpha = 0.12f),
                            contentColor = MaterialTheme.colorScheme.primary
                        ),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Edit,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = if (selectedDayLog == null) "Regjistro" else "Ndrysho",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                if (selectedDayLog == null) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Asgjë e regjistruar për këtë ditë.",
                            fontSize = 14.sp,
                            textAlign = TextAlign.Center,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 16.dp)
                        )
                    }
                } else {
                    val log = selectedDayLog!!
                    DayDetails(log)

                    Spacer(modifier = Modifier.height(10.dp))
                    // Delete Button
                    DailyLogDeleteButton(viewModel, log,
                        Modifier.align(Alignment.End).size(48.dp))
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        if (showLogDialog) {
            key(selectedDate) { LoadSymptomLogDialog(
                viewModel = viewModel,
                logDate = selectedDate,
                onDismiss = { showLogDialog = false }
            ) }
        }
    }
}

@Composable
private fun DetailBadgeRow(label: String, value: String, color: Color, picture: String?) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text = label, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        MiniTag(value, color, picture)
    }
}

private val LEVELS = listOf("Asnjë", "Lehtë", "Mesatare", "Shumë")

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SymptomTags(log: PeriodDay) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        symptomLabels(log.symptoms).forEach { MiniTag(it, CrimsonRose) }
    }
}

@Composable
private fun DayNotes(log: PeriodDay) {
    Text(
        text = log.notes,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.06f), RoundedCornerShape(8.dp))
            .padding(10.dp)
    )
}

/** Everything recorded on the day chosen in the calendar. */
@Composable
private fun DayDetails(log: PeriodDay) {
    if (log.flow > 0) DetailBadgeRow("Rrjedhja", LEVELS[log.flow], CrimsonRose, Pictures.FLOW.repeat(log.flow))
    if (log.pain > 0) DetailBadgeRow("Dhimbja", LEVELS[log.pain], TwilightPurple, Pictures.PAIN.repeat(log.pain))
    if (log.mood.isNotEmpty()) {
        val mood = currentLabel(log.mood)
        DetailBadgeRow("Humori", mood, BlossomGold, Pictures.moods[mood])
    }
    if (log.symptoms.isNotEmpty()) {
        Text(
            text = "Simptomat",
            fontSize = 16.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 4.dp, bottom = 6.dp)
        )
        SymptomTags(log)
    }
    if (log.notes.isNotBlank()) {
        Spacer(modifier = Modifier.height(10.dp))
        DayNotes(log)
    }
}

/** The same, shortened to tags for the diary list. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DayTags(log: PeriodDay) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (log.flow > 0) MiniTag("Rrjedhja: ${LEVELS[log.flow]}", CrimsonRose, Pictures.FLOW.repeat(log.flow))
        if (log.pain > 0) MiniTag("Dhimbja: ${LEVELS[log.pain]}", TwilightPurple, Pictures.PAIN.repeat(log.pain))
        if (log.mood.isNotEmpty()) {
            val mood = currentLabel(log.mood)
            MiniTag(mood, BlossomGold, Pictures.moods[mood])
        }
    }
    if (log.symptoms.isNotEmpty()) {
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = symptomLabels(log.symptoms).joinToString(", "),
            fontSize = 14.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
    if (log.notes.isNotBlank()) {
        Spacer(modifier = Modifier.height(8.dp))
        DayNotes(log)
    }
}

// --- TAB 3: DITARI (LOGS VIEW) ---
enum class DitariSubTab {
    LISTA, STATISTIKAT
}

@Composable
fun DitariView(viewModel: HenaViewModel) {
    val allPeriodDays by viewModel.allPeriodDays.collectAsStateWithLifecycle()
    var activeSubTab by remember { mutableStateOf(DitariSubTab.LISTA) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .padding(horizontal = 16.dp)
    ) {
        Spacer(modifier = Modifier.height(16.dp))
        Text(
            text = "Ditari",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground
        )
        Spacer(modifier = Modifier.height(12.dp))

        // Switch Tabs Between Checklist and Statistics
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (activeSubTab == DitariSubTab.LISTA) CrimsonRoseStrong else Color.Transparent)
                    .clickable { activeSubTab = DitariSubTab.LISTA }
                    .padding(vertical = 14.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Regjistrimet",
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    color = if (activeSubTab == DitariSubTab.LISTA) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (activeSubTab == DitariSubTab.STATISTIKAT) CrimsonRoseStrong else Color.Transparent)
                    .clickable { activeSubTab = DitariSubTab.STATISTIKAT }
                    .padding(vertical = 14.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Statistikat",
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    color = if (activeSubTab == DitariSubTab.STATISTIKAT) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        if (activeSubTab == DitariSubTab.LISTA) {
            if (allPeriodDays.isEmpty()) {
                EmptyDiary("Ditari është bosh", "Zgjidhni një ditë te kalendari dhe shtypni Regjistro.")
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(allPeriodDays, key = { it.dateString }) { log ->
                        val parsedDate = LocalDate.parse(log.dateString)
                        val formattedDate = viewModel.formatToAlbanianDate(parsedDate)

                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.surface
                            )
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = formattedDate,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )

                                    DailyLogDeleteButton(viewModel, log, Modifier.size(48.dp))
                                }

                                Spacer(modifier = Modifier.height(8.dp))

                                DayTags(log)
                            }
                        }
                    }
                }
            }
        } else {
            HenaStatisticsSection(allPeriodDays = allPeriodDays, viewModel = viewModel)
        }
    }
}

@Composable
fun HenaStatisticsSection(allPeriodDays: List<PeriodDay>, viewModel: HenaViewModel) {
    if (allPeriodDays.isEmpty()) {
        EmptyDiary("Ende pa statistika", "Statistikat shfaqen pasi të regjistroni ditët e para.")
        return
    }

    val totalDays = allPeriodDays.size
    val averagePain = String.format("%.1f", allPeriodDays.sumOf { it.pain }.toDouble() / totalDays)
    val symptomCounts = remember(allPeriodDays) {
        allPeriodDays.flatMap { symptomLabels(it.symptoms) }.countsByFrequency().take(4)
    }
    val moodCounts = remember(allPeriodDays) {
        allPeriodDays.filter { it.mood.isNotEmpty() }.map { currentLabel(it.mood) }.countsByFrequency()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
    ) {
        Row(
            modifier = Modifier.height(IntrinsicSize.Min),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatCard("Ditë të regjistruara", "$totalDays", CrimsonRose)
            StatCard("Ditë me rrjedhje", "${allPeriodDays.count { it.flow > 0 }}", CrimsonRose)
            StatCard("Dhimbja mesatare", "$averagePain nga 3", TwilightPurple)
        }

        val recentDays = allPeriodDays.take(7)
        StatSection {
            Text(
                text = "Rrjedhja dhe dhimbja",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Row(
                modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf("Rrjedhja" to CrimsonRose, "Dhimbja" to MaterialTheme.colorScheme.secondary).forEach { (name, color) ->
                    Box(modifier = Modifier.size(10.dp).background(color, CircleShape))
                    Text(
                        text = name,
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(start = 6.dp, end = 16.dp)
                    )
                }
            }
            recentDays.forEach { day ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp)
                        .clearAndSetSemantics {
                            contentDescription = "${viewModel.formatToAlbanianDate(LocalDate.parse(day.dateString))}. " +
                                "Rrjedhja: ${LEVELS[day.flow]}. Dhimbja: ${LEVELS[day.pain]}."
                        },
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = viewModel.formatToAlbanianDate(LocalDate.parse(day.dateString)).substringAfter(", "),
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.width(112.dp)
                    )
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        LevelBar(day.flow, CrimsonRose)
                        LevelBar(day.pain, MaterialTheme.colorScheme.secondary)
                    }
                }
            }
        }

        FrequencyList("Simptomat më të shpeshta", symptomCounts, totalDays)
        FrequencyList("Humori", moodCounts, totalDays)
        Spacer(modifier = Modifier.height(24.dp))
    }
}

@Composable
private fun RowScope.StatCard(label: String, value: String, color: Color) {
    Card(
        modifier = Modifier.weight(1f).fillMaxHeight(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Column(
            modifier = Modifier.padding(12.dp).fillMaxSize(),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Text(label, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(modifier = Modifier.height(4.dp))
            Text(value, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = tagTextColor(color))
        }
    }
}

@Composable
private fun StatSection(content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().padding(top = 14.dp),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Column(modifier = Modifier.padding(16.dp), content = content)
    }
}

private fun List<String>.countsByFrequency(): List<Pair<String, Int>> =
    groupingBy { it }.eachCount().toList().sortedByDescending { it.second }

@Composable
private fun LevelBar(level: Int, color: Color) {
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        for (step in 1..3) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(6.dp)
                    .background(
                        if (step <= level) color else MaterialTheme.colorScheme.outline.copy(alpha = 0.12f),
                        CircleShape
                    )
            )
        }
    }
}

@Composable
private fun FrequencyList(title: String, counts: List<Pair<String, Int>>, totalDays: Int) {
    if (counts.isEmpty()) return
    StatSection {
        Text(
            text = title,
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface
        )
        counts.forEach { (name, count) ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Picture(Pictures.moods[name])
                Text(name, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
                Text("$count nga $totalDays ditë", fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.12f))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(count.toFloat() / totalDays)
                        .clip(CircleShape)
                        .background(Brush.horizontalGradient(listOf(CrimsonRose, TwilightPurple)))
                )
            }
        }
    }
}

@Composable
private fun EmptyDiary(title: String, text: String) {
    Column(
        modifier = Modifier.fillMaxWidth().padding(top = 48.dp, start = 24.dp, end = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Picture(Pictures.DIARY, 40.sp)
        Spacer(modifier = Modifier.height(12.dp))
        Text(
            text = title,
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = text,
            fontSize = 16.sp,
            lineHeight = 24.sp,
            textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}


// --- TAB 4: KESHILLA (HEALTH INSIGHTS VIEW) ---
private class PhaseAdvice(
    val name: String,
    val color: Color,
    val days: IntRange,
    val overview: String,
    val sections: List<Pair<String, List<String>>>
)

@Composable
fun KeshillaView(viewModel: HenaViewModel) {
    val cycleLength by viewModel.cycleLength.collectAsStateWithLifecycle()
    val periodLength by viewModel.periodLength.collectAsStateWithLifecycle()
    val lastPeriodStart by viewModel.lastPeriodStart.collectAsStateWithLifecycle()
    val phaseDays = PhaseDays(cycleLength, periodLength)
    val cycleDay = viewModel.getCycleState(LocalDate.now(), lastPeriodStart, cycleLength, periodLength).cycleDay

    val advice = listOf(
        PhaseAdvice(
            "Faza menstruale", CrimsonRose, phaseDays.menstrual,
            "Estrogjeni dhe progesteroni janë në nivelin më të ulët. Lodhja dhe dhimbjet e lehta janë të zakonshme.",
            listOf(
                "Ushqimi" to listOf(
                    "Ushqime me hekur: mish i kuq, spinaq, thjerrëza, bizele",
                    "Ujë dhe çaj i ngrohtë, sipas dëshirës"
                ),
                "Lëvizja" to listOf(
                    "Ecje, joga e lehtë ose shtrirje, nëse ju bëjnë mirë",
                    "Mund të stërviteni si zakonisht kur ndiheni mirë"
                ),
                "Kujdesi" to listOf(
                    "Ngrohtësi te barku për dhimbjet",
                    "Ndërroni tamponin çdo 4 deri në 8 orë dhe pecetën kur lagët",
                    "Lani duart para dhe pas ndërrimit"
                )
            )
        ),
        PhaseAdvice(
            "Faza folikulare", TwilightPurple, phaseDays.follicular,
            "Estrogjeni rritet dhe vezorja përgatit një vezë. Disa veta kanë më shumë energji në këto ditë.",
            listOf(
                "Ushqimi" to listOf(
                    "Vakte të rregullta me perime, drithëra dhe proteina",
                    "Vazhdoni me ushqime me hekur pas menstruacioneve të shumta"
                ),
                "Lëvizja" to listOf("Vrap, çiklizëm, kërcim ose forcë, sipas dëshirës"),
                "Kujdesi" to listOf("Sekrecionet bëhen gradualisht më të lëngshme; kjo është normale")
            )
        ),
        PhaseAdvice(
            "Faza ovuluese", BlossomGold, phaseDays.fertile,
            "Vezorja lëshon një vezë. Këto janë ditët kur shtatzënia ka më shumë gjasa. Data është vlerësim dhe mund të lëvizë nga muaji në muaj.",
            listOf(
                "Ushqimi" to listOf("Vazhdoni me vakte të rregullta dhe mjaftueshëm ujë"),
                "Lëvizja" to listOf("Çdo ushtrim që bëni zakonisht"),
                "Kujdesi" to listOf(
                    "Sekrecionet e tejdukshme, si e bardha e vezës, janë normale",
                    "Mund të ndieni një dhimbje të lehtë në njërën anë të barkut",
                    "Mos u mbështetni te kjo datë si kontracepsion"
                )
            )
        ),
        PhaseAdvice(
            "Faza luteale", BubblegumPink, phaseDays.luteal,
            "Progesteroni rritet pas ovulimit. Para menstruacioneve mund të shfaqen fryrje, gjoks i ndjeshëm ose ndryshime humori.",
            listOf(
                "Ushqimi" to listOf(
                    "Më pak kripë nëse fryheni",
                    "Më pak kafeinë nëse flini keq ose ndiheni në ankth"
                ),
                "Lëvizja" to listOf("Ecje, not ose biçikletë me ritëm që ju përshtatet"),
                "Kujdesi" to listOf(
                    "Gjumë në orar të rregullt",
                    "Shënoni simptomat, që të shihni nëse përsëriten çdo muaj"
                )
            )
        )
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
    ) {
        Spacer(modifier = Modifier.height(16.dp))
        Text(
            text = "Këshilla",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground
        )
        Spacer(modifier = Modifier.height(8.dp))

        advice.forEach { phase ->
            // Start with today's phase open; it is only known once the saved dates are read.
            key(phase.name, cycleDay) { PhaseAdviceSection(phase, isCurrent = cycleDay in phase.days) }
            Spacer(modifier = Modifier.height(12.dp))
        }

        StatSection {
        Text(
            text = "Kur të flisni me mjekun",
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "Nëse keni dhimbje të forta që nuk lehtësohen me qetësues, gjakderdhje më shumë se 8 ditë ose mungesë menstruacionesh për më shumë se 3 muaj, flisni me gjinekologun. Këto këshilla janë informacion i përgjithshëm, jo këshillë mjekësore.",
            fontSize = 16.sp,
            lineHeight = 24.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        }
        Spacer(modifier = Modifier.height(24.dp))
    }
}

@Composable
private fun PhaseAdviceSection(phase: PhaseAdvice, isCurrent: Boolean) {
    var expanded by remember { mutableStateOf(isCurrent) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(MaterialTheme.colorScheme.surface)
            .border(
                1.dp,
                if (expanded) phase.color.copy(alpha = 0.4f) else MaterialTheme.colorScheme.outline.copy(alpha = 0.08f),
                RoundedCornerShape(20.dp)
            )
            .animateContentSize()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(onClickLabel = if (expanded) "Mbyll" else "Hap") { expanded = !expanded }
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier.size(40.dp).background(phase.color.copy(alpha = 0.15f), RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center
            ) {
                Picture(Pictures.phases[phase.name], 20.sp)
            }
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = phase.name,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                if (!phase.days.isEmpty()) {
                    Text(
                        text = "Ditët ${phase.days.first}–${phase.days.last} të ciklit" + if (isCurrent) ", jeni këtu sot" else "",
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(24.dp).rotate(if (expanded) -90f else 90f)
            )
        }

        if (expanded) {
            Column(modifier = Modifier.padding(horizontal = 16.dp)) {
            Text(
                text = phase.overview,
                fontSize = 16.sp,
                lineHeight = 24.sp,
                color = MaterialTheme.colorScheme.onSurface
            )
            phase.sections.forEach { (title, items) ->
                Spacer(modifier = Modifier.height(14.dp))
                Text(
                    text = title,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = tagTextColor(phase.color)
                )
                items.forEach { item ->
                    Row(modifier = Modifier.padding(top = 4.dp)) {
                        Text("•", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = phase.color)
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(item, fontSize = 16.sp, lineHeight = 24.sp, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
            Spacer(modifier = Modifier.height(18.dp))
            }
        }
    }
}


// --- DIALOGS SECTION ---

// Confirmation is owned by this exact rendered daily row and dialog opening.
@Composable
fun DailyLogDeleteButton(viewModel: HenaViewModel, log: PeriodDay, modifier: Modifier = Modifier) {
    var alive by remember(log, viewModel) { mutableStateOf(true) }
    var confirmOpen by remember(log, viewModel) { mutableStateOf(false) }
    var pending by remember(log, viewModel) { mutableStateOf(false) }
    var epoch by remember(log, viewModel) { mutableIntStateOf(0) }
    var deleteError by remember(log, viewModel) { mutableStateOf("") }
    val deleteScope = rememberCoroutineScope()
    DisposableEffect(log, viewModel) {
        onDispose { alive = false; epoch += 1 }
    }
    val renderedEpoch = epoch
    val close = {
        if (alive && !pending && epoch == renderedEpoch) {
            confirmOpen = false
            epoch += 1
            deleteError = ""
        }
    }
    IconButton(enabled = alive && !pending && !confirmOpen, modifier = modifier,
        onClick = {
            if (alive && !pending && !confirmOpen && epoch == renderedEpoch) {
                epoch += 1
                confirmOpen = true
                deleteError = ""
            }
        }, colors = IconButtonDefaults.iconButtonColors(contentColor = MaterialTheme.colorScheme.error)) {
        Icon(Icons.Filled.Delete, contentDescription = "Fshi shënimin e datës ${log.dateString}")
    }
    if (alive && confirmOpen) {
        AlertDialog(
            onDismissRequest = close,
            title = { Text("Fshi shënimin e datës ${log.dateString}?") },
            text = {
                Column {
                    Text("Kjo heq vetëm këtë shënim ditor. Ciklet, cilësimet, kopjet rezervë dhe skedarët e eksportuar nuk fshihen. Kjo nuk mund të zhbëhet këtu.")
                    if (pending) Text("Duke fshirë…")
                    if (deleteError.isNotEmpty()) Text(deleteError, color = MaterialTheme.colorScheme.error)
                }
            },
            confirmButton = {
                TextButton(enabled = !pending, onClick = {
                    if (!alive || !confirmOpen || pending || epoch != renderedEpoch) return@TextButton
                    pending = true
                    deleteError = ""
                    deleteScope.launch {
                        try {
                            val result = viewModel.deleteLog(log)
                            if (!alive || epoch != renderedEpoch) return@launch
                            when (result) {
                                HenaViewModel.DailyDeleteResult.DELETED -> {
                                    pending = false
                                    confirmOpen = false
                                    epoch += 1
                                }
                                HenaViewModel.DailyDeleteResult.CONFLICT -> deleteError =
                                    "Shënimi ka ndryshuar ose mungon. Anuloni dhe kontrolloni datën para se ta zgjidhni përsëri."
                                HenaViewModel.DailyDeleteResult.FAILED -> deleteError =
                                    "Fshirja nuk u konfirmua. Anuloni dhe kontrolloni shënimin para një prove tjetër."
                            }
                        } catch (e: kotlinx.coroutines.CancellationException) {
                            throw e
                        } finally {
                            if (alive && epoch == renderedEpoch) pending = false
                        }
                    }
                }) { Text("Fshi shënimin") }
            },
            dismissButton = { TextButton(enabled = !pending, onClick = close) { Text("Anulo") } }
        )
    }
}

// 1. SYMPTOM LOG DIALOG (For Calendar screen logging)
@Composable
fun LoadSymptomLogDialog(viewModel: HenaViewModel, logDate: LocalDate, onDismiss: () -> Unit) {
    var loaded by remember(logDate, viewModel) { mutableStateOf(false) }
    var failed by remember(logDate, viewModel) { mutableStateOf(false) }
    var baseline by remember(logDate, viewModel) { mutableStateOf<PeriodDay?>(null) }
    var retry by remember(logDate, viewModel) { mutableIntStateOf(0) }
    var loaderOpen by remember(logDate, viewModel) { mutableStateOf(true) }
    DisposableEffect(logDate, viewModel) {
        onDispose { loaderOpen = false }
    }
    val closeLoader = { if (loaderOpen) { loaderOpen = false; onDismiss() } }
    val dismissLoading = { if (loaderOpen && !loaded) closeLoader() }
    val renderedRetry = retry
    LaunchedEffect(logDate, viewModel, retry) {
        if (!loaderOpen) return@LaunchedEffect
        val attempt = retry
        loaded = false
        failed = false
        try {
            val savedBaseline = viewModel.loadDayForEdit(logDate)
            if (!loaderOpen || retry != attempt) return@LaunchedEffect
            baseline = savedBaseline
            loaded = true
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            if (loaderOpen && retry == attempt) failed = true
        }
    }
    if (loaderOpen && loaded) {
        SymptomLogDialog(viewModel, logDate, baseline, closeLoader)
    } else if (loaderOpen) {
        AlertDialog(
            onDismissRequest = dismissLoading,
            title = { Text(viewModel.formatToAlbanianDate(logDate)) },
            text = {
                Text(if (failed) "Dita nuk u lexua. Provoni përsëri; asgjë nuk u ruajt."
                     else "Duke lexuar të dhënat e ditës…")
            },
            confirmButton = {
                if (failed) TextButton(onClick = {
                    if (loaderOpen && !loaded && failed && retry == renderedRetry) {
                        failed = false; retry += 1
                    }
                }) {
                    Text("Provo përsëri")
                }
            },
            dismissButton = { TextButton(onClick = dismissLoading) { Text("Anulo") } }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SymptomLogDialog(
    viewModel: HenaViewModel,
    logDate: LocalDate,
    existingLog: PeriodDay?,
    onDismiss: () -> Unit
) {
    val baseline = remember(logDate, viewModel) { existingLog }
    val saveScope = rememberCoroutineScope()
    var saving by remember(logDate, viewModel) { mutableStateOf(false) }
    var saveError by remember(logDate, viewModel) { mutableStateOf<String?>(null) }
    var editorOpen by remember(logDate, viewModel) { mutableStateOf(true) }
    DisposableEffect(logDate, viewModel) {
        onDispose { editorOpen = false }
    }
    val dismiss = { if (editorOpen && !saving) { editorOpen = false; onDismiss() } }
    var flow by remember(logDate, viewModel) { mutableIntStateOf(existingLog?.flow ?: 0) }
    var pain by remember(logDate, viewModel) { mutableIntStateOf(existingLog?.pain ?: 0) }
    var mood by remember(logDate, viewModel) { mutableStateOf(currentLabel(existingLog?.mood ?: "")) }
    var notes by remember(logDate, viewModel) { mutableStateOf(existingLog?.notes ?: "") }

    val activeSymptoms = remember(logDate, viewModel) {
        mutableStateListOf<String>().apply {
            addAll(symptomLabels(existingLog?.symptoms ?: ""))
        }
    }

    val availableSymptoms = listOf(
        "Dhimbje barku", "Dhimbje koke", "Fryrje", "Luhatje humori", "Lodhje",
        "Puçrra", "Dhimbje gjoksi", "Pagjumësi", "Dëshirë për ëmbëlsira"
    )

    val availableMoods = listOf(
        "E lumtur", "E qetë", "E lodhur", "E irrituar", "E ndjeshme", "Me dhimbje"
    )

    Dialog(onDismissRequest = dismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp)
                .shadow(24.dp, RoundedCornerShape(24.dp)),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.Top
            ) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Regjistro ditën",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    IconButton(onClick = dismiss, enabled = editorOpen && !saving, modifier = Modifier.size(48.dp)) {
                        Icon(imageVector = Icons.Filled.Close, contentDescription = "Mbyll")
                    }
                }

                Text(
                    text = viewModel.formatToAlbanianDate(logDate),
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Spacer(modifier = Modifier.height(14.dp))

                // Flow picker
                Text(
                    text = "Rrjedhja",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf("S'ka", "Lehtë", "Mesatare", "Shumë").forEachIndexed { index, label ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    if (flow == index) CrimsonRoseStrong else MaterialTheme.colorScheme.background
                                )
                                .border(
                                    1.dp,
                                    if (flow == index) CrimsonRoseStrong else MaterialTheme.colorScheme.outline.copy(alpha = 0.2f),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable(enabled = editorOpen && !saving) { if (editorOpen && !saving) flow = index }
                                .padding(vertical = 14.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (flow == index) Color.White else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Pain picker
                Text(
                    text = "Dhimbja",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf("S'kam", "Lehtë", "Mesatare", "Shumë").forEachIndexed { index, label ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    if (pain == index) TwilightPurpleStrong else MaterialTheme.colorScheme.background
                                )
                                .border(
                                    1.dp,
                                    if (pain == index) TwilightPurpleStrong else MaterialTheme.colorScheme.outline.copy(alpha = 0.15f),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable(enabled = editorOpen && !saving) { if (editorOpen && !saving) pain = index }
                                .padding(vertical = 14.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (pain == index) Color.White else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Mood Selection
                Text(
                    text = "Humori",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    availableMoods.forEach { m ->
                        val isSelected = mood == m
                        Box(
                            modifier = Modifier
                                .padding(bottom = 4.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    if (isSelected) BlossomGold else MaterialTheme.colorScheme.background
                                )
                                .border(
                                    1.dp,
                                    if (isSelected) BlossomGold else MaterialTheme.colorScheme.outline.copy(alpha = 0.2f),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable(enabled = editorOpen && !saving) { if (editorOpen && !saving) mood = m }
                                .padding(horizontal = 10.dp, vertical = 14.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Picture(Pictures.moods[m])
                                Text(
                                    text = m,
                                    fontSize = 14.sp,
                                    color = if (isSelected) Ink else MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Symptoms Multipicker
                Text(
                    text = "Simptomat",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    availableSymptoms.forEach { s ->
                        val isSelected = activeSymptoms.contains(s)
                        Box(
                            modifier = Modifier
                                .padding(bottom = 4.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.15f) else MaterialTheme.colorScheme.background
                                )
                                .border(
                                    1.dp,
                                    if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = 0.2f),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable(enabled = editorOpen && !saving) {
                                    if (!editorOpen || saving) return@clickable
                                    if (isSelected) activeSymptoms.remove(s) else activeSymptoms.add(s)
                                }
                                .padding(horizontal = 10.dp, vertical = 14.dp)
                        ) {
                            Text(
                                text = s,
                                fontSize = 14.sp,
                                color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Notes Textbox
                Text(
                    text = "Shënime",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                OutlinedTextField(
                    value = notes,
                    onValueChange = { if (editorOpen && !saving) notes = it },
                    enabled = editorOpen && !saving,
                    placeholder = { Text("Çdo gjë që doni të mbani mend", fontSize = 14.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                    maxLines = 3,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                    )
                )

                Spacer(modifier = Modifier.height(20.dp))

                saveError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                // Action Buttons
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = dismiss,
                        enabled = editorOpen && !saving,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.12f),
                            contentColor = MaterialTheme.colorScheme.onSurface
                        ),
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(text = "Anulo", fontSize = 14.sp)
                    }

                    Button(
                        enabled = editorOpen && !saving,
                        onClick = {
                            if (editorOpen && !saving) {
                                saving = true
                                saveError = null
                                val submittedFlow = flow
                                val submittedPain = pain
                                val submittedMood = mood
                                val submittedSymptoms = activeSymptoms.toList()
                                val submittedNotes = notes
                                saveScope.launch {
                                    try {
                                        val result = viewModel.saveLog(logDate, baseline, submittedFlow, submittedPain, submittedMood,
                                                submittedSymptoms, submittedNotes)
                                        if (!editorOpen) return@launch
                                        when (result) {
                                            HenaViewModel.DailySaveResult.SAVED -> {
                                                saving = false
                                                dismiss()
                                            }
                                            HenaViewModel.DailySaveResult.CONFLICT -> saveError =
                                                "Regjistri ka ndryshuar. Drafti mbetet këtu. Kopjoni shënimet dhe rihapni datën para se të provoni përsëri."
                                            HenaViewModel.DailySaveResult.FAILED -> saveError =
                                                "Ruajtja nuk u konfirmua. Drafti mbetet këtu. Kontrolloni regjistrin pas rihapjes; mos supozoni se u ruajt."
                                        }
                                    } finally {
                                        if (editorOpen) saving = false
                                    }
                                }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = CrimsonRoseStrong
                        ),
                        modifier = Modifier.weight(1.5f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(text = if (saving) "Duke ruajtur…" else "Ruaj", fontSize = 14.sp, color = Color.White)
                    }
                }
            }
        }
    }
}

// 2. CONFIG SETTINGS DIALOG (Toggled from dashboard gear click)
@Composable
fun SettingsDialog(
    viewModel: HenaViewModel,
    notificationAccess: NotificationAccess,
    onDismiss: () -> Unit
) {
    val username by viewModel.username.collectAsStateWithLifecycle()
    val cycleLengthVal by viewModel.cycleLength.collectAsStateWithLifecycle()
    val periodLengthVal by viewModel.periodLength.collectAsStateWithLifecycle()
    val lastPeriodStartStr by viewModel.lastPeriodStart.collectAsStateWithLifecycle()

    val isPinEnabled by viewModel.isPinEnabled.collectAsStateWithLifecycle()

    val remindPeriod by viewModel.remindPeriod.collectAsStateWithLifecycle()
    val remindFertile by viewModel.remindFertile.collectAsStateWithLifecycle()
    val remindDaily by viewModel.remindDaily.collectAsStateWithLifecycle()
    val remindWater by viewModel.remindWater.collectAsStateWithLifecycle()

    var nameInput by remember { mutableStateOf(username) }
    var cycleSlider by remember { mutableIntStateOf(cycleLengthVal) }
    var periodSlider by remember { mutableIntStateOf(periodLengthVal) }
    
    // Simplifies selecting date: text input for birth/reference date
    var lastStartInput by remember { mutableStateOf(lastPeriodStartStr) }
    var lastStartInvalid by remember { mutableStateOf(false) }

    var isPinSetupVisible by remember { mutableStateOf(false) }
    var pinSetupStep by remember { mutableIntStateOf(1) } // 1 = Enter new PIN, 2 = Confirm new PIN, 3 = Enter existing PIN to disable
    var tempPinInput by remember { mutableStateOf("") }
    var tempPinConfirmInput by remember { mutableStateOf("") }
    var existingPinVerifyInput by remember { mutableStateOf("") }
    val pinScope = rememberCoroutineScope()
    var pinErrorText by remember { mutableStateOf("") }
    var pinSuccessText by remember { mutableStateOf("") }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp)
                .shadow(24.dp, RoundedCornerShape(24.dp)),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.Top
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Cilësimet",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    IconButton(onClick = onDismiss, modifier = Modifier.size(48.dp)) {
                        Icon(imageVector = Icons.Filled.Close, contentDescription = "Mbyll")
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Name field
                Text(
                    text = "Emri juaj",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(4.dp))
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it },
                    placeholder = { Text("Shkruani emrin") },
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                    )
                )

                Spacer(modifier = Modifier.height(14.dp))

                // Cycle duration setting
                Text(
                    text = "Gjatësia e ciklit",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Nga dita e parë e menstruacioneve deri te fillimi tjetër, zakonisht 28 ditë.",
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    lineHeight = 20.sp
                )
                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = { if (cycleSlider > 18) cycleSlider-- },
                        colors = IconButtonDefaults.iconButtonColors(
                            containerColor = MaterialTheme.colorScheme.background
                        ),
                        modifier = Modifier.size(48.dp)
                    ) {
                        Text("-", fontWeight = FontWeight.Black, fontSize = 20.sp)
                    }

                    Text(
                        text = "$cycleSlider ditë",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )

                    IconButton(
                        onClick = { if (cycleSlider < 45) cycleSlider++ },
                        colors = IconButtonDefaults.iconButtonColors(
                            containerColor = MaterialTheme.colorScheme.background
                        ),
                        modifier = Modifier.size(48.dp)
                    ) {
                        Text("+", fontWeight = FontWeight.Black, fontSize = 18.sp)
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Period duration setting
                Text(
                    text = "Sa ditë zgjasin menstruacionet",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Zakonisht 3 deri në 7 ditë.",
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    lineHeight = 20.sp
                )
                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = { if (periodSlider > 2) periodSlider-- },
                        colors = IconButtonDefaults.iconButtonColors(
                            containerColor = MaterialTheme.colorScheme.background
                        ),
                        modifier = Modifier.size(48.dp)
                    ) {
                        Text("-", fontWeight = FontWeight.Black, fontSize = 20.sp)
                    }

                    Text(
                        text = "$periodSlider ditë",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )

                    IconButton(
                        onClick = { if (periodSlider < 10) periodSlider++ },
                        colors = IconButtonDefaults.iconButtonColors(
                            containerColor = MaterialTheme.colorScheme.background
                        ),
                        modifier = Modifier.size(48.dp)
                    ) {
                        Text("+", fontWeight = FontWeight.Black, fontSize = 18.sp)
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Last Period Start Date
                Text(
                    text = "Kur filluan menstruacionet e fundit",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Shkruani viti-muaji-dita, p.sh. 2026-05-24.",
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(4.dp))
                OutlinedTextField(
                    value = lastStartInput,
                    onValueChange = { lastStartInput = it; lastStartInvalid = false },
                    isError = lastStartInvalid,
                    placeholder = { Text("Shembull: 2026-05-24") },
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                    )
                )

                Spacer(modifier = Modifier.height(18.dp))
                HorizontalDivider(modifier = Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.outline.copy(alpha = 0.15f))
                Spacer(modifier = Modifier.height(14.dp))

                // PIN Security System Setup (Albanian)
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(
                            width = 1.dp,
                            color = MaterialTheme.colorScheme.outline.copy(alpha = 0.15f),
                            shape = RoundedCornerShape(16.dp)
                        ),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.2f)
                    )
                ) {
                    Column(
                        modifier = Modifier
                            .padding(14.dp)
                            .animateContentSize()
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Lock,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Kodi PIN",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "Kërkohet një kod me 4 shifra sa herë hapet aplikacioni.",
                            fontSize = 14.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            lineHeight = 20.sp
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        if (isPinEnabled) {
                            // PIN is Active status
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFF10B981))
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "PIN-i është aktiv",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }

                                TextButton(
                                    onClick = {
                                        isPinSetupVisible = !isPinSetupVisible
                                        pinSetupStep = 3 // verify existing PIN to disable
                                        existingPinVerifyInput = ""
                                        tempPinInput = ""
                                        tempPinConfirmInput = ""
                                        pinErrorText = ""
                                        pinSuccessText = ""
                                    },
                                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                                ) {
                                    Text("Çaktivizo", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        } else {
                            // PIN is Inactive status
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(MaterialTheme.colorScheme.error)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "PIN-i nuk është aktiv",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                Button(
                                    onClick = {
                                        isPinSetupVisible = !isPinSetupVisible
                                        pinSetupStep = 1 // start setup
                                        tempPinInput = ""
                                        tempPinConfirmInput = ""
                                        pinErrorText = ""
                                        pinSuccessText = ""
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = CrimsonRoseStrong,
                                        contentColor = Color.White
                                    ),
                                    shape = RoundedCornerShape(8.dp),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                    modifier = Modifier.defaultMinSize(minWidth = 1.dp, minHeight = 1.dp)
                                ) {
                                    Text("Aktivizo", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        if (pinSuccessText.isNotEmpty()) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = pinSuccessText,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        // Sliding/Visible Inputs for Config
                        if (isPinSetupVisible) {
                            Spacer(modifier = Modifier.height(10.dp))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(1.dp)
                                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.1f))
                            )
                            Spacer(modifier = Modifier.height(10.dp))

                            if (pinSetupStep == 1) {
                                // Step 1: Input new PIN
                                Text(
                                    text = "Vendosni PIN-in e ri (4 shifra):",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedTextField(
                                        value = tempPinInput,
                                        onValueChange = { input ->
                                            if (input.all { it.isDigit() } && input.length <= 4) {
                                                tempPinInput = input
                                                pinErrorText = ""
                                            }
                                        },
                                        placeholder = { Text("P.sh. 1234") },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        visualTransformation = PasswordVisualTransformation(),
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                                            unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                                        )
                                    )
                                    Button(
                                        onClick = {
                                            if (tempPinInput.length != 4) {
                                                pinErrorText = "Kodi PIN duhet të ketë saktësisht 4 shifra."
                                            } else {
                                                pinSetupStep = 2 // proceed to confirm
                                                tempPinConfirmInput = ""
                                                pinErrorText = ""
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Vazhdo", fontSize = 14.sp)
                                    }
                                }
                            } else if (pinSetupStep == 2) {
                                // Step 2: Confirm new PIN
                                Text(
                                    text = "Konfirmoni PIN-in e ri:",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedTextField(
                                        value = tempPinConfirmInput,
                                        onValueChange = { input ->
                                            if (input.all { it.isDigit() } && input.length <= 4) {
                                                tempPinConfirmInput = input
                                                pinErrorText = ""
                                            }
                                        },
                                        placeholder = { Text("Përsërit PIN") },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        visualTransformation = PasswordVisualTransformation(),
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                                            unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                                        )
                                    )
                                    Button(
                                        onClick = {
                                            if (tempPinConfirmInput != tempPinInput) {
                                                pinErrorText = "Kodet PIN nuk përputhen. Provoni përsëri."
                                            } else {
                                                viewModel.savePin(tempPinInput)
                                                pinSuccessText = "PIN-i u aktivizua."
                                                isPinSetupVisible = false
                                                pinErrorText = ""
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = CrimsonRoseStrong),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Ruaj", fontSize = 14.sp)
                                    }
                                }
                            } else if (pinSetupStep == 3) {
                                // Step 3: Enter existing PIN to disable
                                Text(
                                    text = "Shkruani PIN-in aktual për çaktivizim:",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedTextField(
                                        value = existingPinVerifyInput,
                                        onValueChange = { input ->
                                            if (input.all { it.isDigit() } && input.length <= 4) {
                                                existingPinVerifyInput = input
                                                pinErrorText = ""
                                            }
                                        },
                                        placeholder = { Text("Kodi aktual") },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                                        visualTransformation = PasswordVisualTransformation(),
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                                            unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)
                                        )
                                    )
                                    Button(
                                        onClick = {
                                            pinScope.launch {
                                                when (val result = viewModel.disablePin(existingPinVerifyInput)) {
                                                    PinResult.Correct -> {
                                                        pinSuccessText = "PIN-i u çaktivizua."
                                                        isPinSetupVisible = false
                                                        pinErrorText = ""
                                                    }
                                                    PinResult.Wrong -> pinErrorText = "Kodi i pasaktë. Provoni përsëri."
                                                    is PinResult.Wait -> pinErrorText = pinWaitMessage(result.seconds)
                                                }
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("Konfirmo", fontSize = 14.sp)
                                    }
                                }
                            }

                            if (pinErrorText.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = pinErrorText,
                                    color = MaterialTheme.colorScheme.error,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Custom Notifications Section (Albanian)
                val contextReg = LocalContext.current
                val setReminder = { key: String, on: Boolean ->
                    viewModel.updateReminderSetting(key, on)
                    if (on && !notificationAccess.allowed) notificationAccess.ask()
                }
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(
                            width = 1.dp,
                            color = MaterialTheme.colorScheme.outline.copy(alpha = 0.15f),
                            shape = RoundedCornerShape(16.dp)
                        ),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.2f)
                    )
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Info,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Përkujtuesit",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "Zgjidhni për çfarë doni të njoftoheni.",
                            fontSize = 14.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            lineHeight = 20.sp
                        )

                        if (!notificationAccess.allowed) {
                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = "Njoftimet janë të bllokuara, prandaj përkujtuesit nuk do të shfaqen.",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary,
                                lineHeight = 20.sp
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Button(
                                onClick = notificationAccess.askOrOpenSettings,
                                colors = ButtonDefaults.buttonColors(containerColor = CrimsonRoseStrong),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Lejo njoftimet", fontSize = 14.sp, color = Color.White)
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        // Toggle 1: Period Reminder
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                Text(
                                    text = "Fillimi i menstruacioneve",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "2 ditë para datës së parashikuar.",
                                    fontSize = 14.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = remindPeriod,
                                onCheckedChange = { setReminder("remind_period", it) },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = CrimsonRoseStrong,
                                    uncheckedThumbColor = MaterialTheme.colorScheme.outline,
                                    uncheckedTrackColor = MaterialTheme.colorScheme.surface
                                )
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.1f))
                        Spacer(modifier = Modifier.height(10.dp))

                        // Toggle 2: Fertile Days Reminder
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                Text(
                                    text = "Ditët pjellore",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Ditën kur parashikohet të fillojnë.",
                                    fontSize = 14.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = remindFertile,
                                onCheckedChange = { setReminder("remind_fertile", it) },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = CrimsonRoseStrong,
                                    uncheckedThumbColor = MaterialTheme.colorScheme.outline,
                                    uncheckedTrackColor = MaterialTheme.colorScheme.surface
                                )
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.1f))
                        Spacer(modifier = Modifier.height(10.dp))

                        // Toggle 3: Daily log Reminder
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                Text(
                                    text = "Ditari",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Çdo mbrëmje, për të regjistruar ditën.",
                                    fontSize = 14.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = remindDaily,
                                onCheckedChange = { setReminder("remind_daily", it) },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = CrimsonRoseStrong,
                                    uncheckedThumbColor = MaterialTheme.colorScheme.outline,
                                    uncheckedTrackColor = MaterialTheme.colorScheme.surface
                                )
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.1f))
                        Spacer(modifier = Modifier.height(10.dp))

                        // Toggle 4: Hydration Tracker
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                                Text(
                                    text = "Uji",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "Tri herë gjatë ditës.",
                                    fontSize = 14.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Switch(
                                checked = remindWater,
                                onCheckedChange = { setReminder("remind_water", it) },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = CrimsonRoseStrong,
                                    uncheckedThumbColor = MaterialTheme.colorScheme.outline,
                                    uncheckedTrackColor = MaterialTheme.colorScheme.surface
                                )
                            )
                        }

                        Spacer(modifier = Modifier.height(14.dp))

                        // Trigger Tester Button
                        Button(
                            onClick = {
                                val activeToggles = mutableListOf<String>()
                                if (remindPeriod) activeToggles.add("fillimi i menstruacioneve")
                                if (remindFertile) activeToggles.add("ditët pjellore")
                                if (remindDaily) activeToggles.add("ditari")
                                if (remindWater) activeToggles.add("uji")
                                
                                val contentText = if (activeToggles.isEmpty()) {
                                    "Të gjithë përkujtuesit janë të fikur."
                                } else {
                                    "Përkujtuesit e ndezur: ${activeToggles.joinToString(", ")}."
                                }
                                if (!HenaNotifications.showTest(contextReg, contentText)) {
                                    Toast.makeText(
                                        contextReg, "Njoftimet janë të bllokuara.", Toast.LENGTH_LONG
                                    ).show()
                                    notificationAccess.askOrOpenSettings()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = CrimsonRose.copy(alpha = 0.12f),
                                contentColor = MaterialTheme.colorScheme.primary
                            ),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Dërgo një njoftim prove", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                Spacer(modifier = Modifier.height(20.dp))

                if (lastStartInvalid) {
                    Text(
                        text = "Cilësimet nuk u ruajtën. Data e menstruacioneve të fundit duhet shkruar viti-muaji-dita, p.sh. 2026-05-24.",
                        fontSize = 14.sp,
                        lineHeight = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.padding(bottom = 12.dp)
                    )
                }

                // Config save/dismiss
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = onDismiss,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.12f),
                            contentColor = MaterialTheme.colorScheme.onSurface
                        ),
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(text = "Anulo", fontSize = 14.sp)
                    }

                    Button(
                        onClick = {
                            // Empty keeps the saved date. Anything else must be a real date.
                            val typedDate = lastStartInput.trim()
                            if (typedDate.isNotEmpty() && runCatching { LocalDate.parse(typedDate) }.isFailure) {
                                lastStartInvalid = true
                                return@Button
                            }
                            viewModel.updateSettings(
                                name = nameInput,
                                cLength = cycleSlider,
                                pLength = periodSlider,
                                lastStartStr = typedDate
                            )
                            onDismiss()
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = CrimsonRoseStrong
                        ),
                        modifier = Modifier.weight(1.5f),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text(text = "Ruaj", fontSize = 14.sp, color = Color.White)
                    }
                }
            }
        }
    }
}

private fun pinWaitMessage(seconds: Long) =
    "Shumë përpjekje të pasakta. Provoni përsëri pas $seconds sekondash."

@Composable
fun PinLockScreen(viewModel: HenaViewModel) {
    var enteredCode by remember { mutableStateOf("") }
    var showPinHelp by remember { mutableStateOf(false) }
    var isError by remember { mutableStateOf(false) }
    var feedbackMessage by remember { mutableStateOf("Shkruani PIN-in për të hapur aplikacionin") }

    LaunchedEffect(enteredCode) {
        if (enteredCode.length == 4) {
            val attemptEpoch = viewModel.accessState.value.epoch
            kotlinx.coroutines.delay(150)
            when (val result = viewModel.unlockWithPin(enteredCode, attemptEpoch)) {
                PinResult.Correct -> {
                    isError = false
                    feedbackMessage = "U hap."
                }
                PinResult.Wrong -> {
                    isError = true
                    feedbackMessage = "Kodi PIN është i pasaktë. Provoni përsëri."
                    enteredCode = ""
                }
                is PinResult.Wait -> {
                    isError = true
                    feedbackMessage = pinWaitMessage(result.seconds)
                    enteredCode = ""
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(listOf(MaterialTheme.colorScheme.surface, MaterialTheme.colorScheme.background))
            )
            .statusBarsPadding()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Spacer(modifier = Modifier.weight(0.8f))

        // Secure Padlock & Brand Icon
        Box(
            modifier = Modifier
                .size(80.dp)
                .clip(CircleShape)
                .background(CrimsonRose.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Filled.Lock,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(36.dp)
            )
        }

        Spacer(modifier = Modifier.height(16.dp))

        Text(
            text = "Hëna",
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface
        )

        Spacer(modifier = Modifier.height(8.dp))

        // Status Feedback Message
        Text(
            text = feedbackMessage,
            fontSize = 14.sp,
            textAlign = TextAlign.Center,
            color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            fontWeight = if (isError) FontWeight.Bold else FontWeight.Normal,
            modifier = Modifier
                .padding(horizontal = 32.dp)
                .height(36.dp)
        )

        Spacer(modifier = Modifier.height(16.dp))

        // 4 PIN Dots (Indicators)
        Row(
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            for (i in 0 until 4) {
                val isFilled = i < enteredCode.length
                val dotColor = if (isError) {
                    MaterialTheme.colorScheme.error
                } else if (isFilled) {
                    CrimsonRose
                } else {
                    MaterialTheme.colorScheme.onSurface.copy(alpha = 0.2f)
                }

                Box(
                    modifier = Modifier
                        .size(16.dp)
                        .clip(CircleShape)
                        .background(dotColor)
                        .border(
                            width = 1.5.dp,
                            color = if (isFilled) Color.Transparent else MaterialTheme.colorScheme.outline.copy(alpha = 0.3f),
                            shape = CircleShape
                        )
                )
            }
        }

        Spacer(modifier = Modifier.weight(1f))

        // Elegant custom circular dial keypad
        val keys = listOf(
            listOf("1", "2", "3"),
            listOf("4", "5", "6"),
            listOf("7", "8", "9"),
            listOf("⌫", "0", "C")
        )

        Column(
            verticalArrangement = Arrangement.spacedBy(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.widthIn(max = 280.dp)
        ) {
            keys.forEach { rowKeys ->
                Row(
                    horizontalArrangement = Arrangement.spacedBy(24.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    rowKeys.forEach { key ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .aspectRatio(1f)
                                .clip(CircleShape)
                                .background(
                                    if (key.isNotEmpty()) {
                                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
                                    } else {
                                        Color.Transparent
                                    }
                                )
                                .clickable(enabled = key.isNotEmpty()) {
                                    if (isError) {
                                        isError = false
                                        feedbackMessage = "Shkruani PIN-in për të hapur aplikacionin"
                                    }
                                    when (key) {
                                        "⌫" -> {
                                            if (enteredCode.isNotEmpty()) {
                                                enteredCode = enteredCode.dropLast(1)
                                            }
                                        }
                                        "C" -> {
                                            enteredCode = ""
                                        }
                                        else -> {
                                            if (enteredCode.length < 4) {
                                                enteredCode += key
                                            }
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = key,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (key == "⌫" || key == "C") {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                } else {
                                    MaterialTheme.colorScheme.onSurface
                                }
                            )
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))
        TextButton(onClick = { showPinHelp = true }) {
            Text(text = "E harrova PIN-in", fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurface)
        }
        Spacer(modifier = Modifier.weight(0.4f))
    }

    if (showPinHelp) ForgottenPinDialog(onDismiss = { showPinHelp = false })
}

/** The PIN cannot be recovered, so the only way back in is Android's own "clear data" for this app. */
@Composable
private fun ForgottenPinDialog(onDismiss: () -> Unit) {
    val context = LocalContext.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("E harruat PIN-in?") },
        text = {
            Text(
                "PIN-i nuk mund të rikthehet. Mënyra e vetme për ta hapur përsëri Hënën është të fshini " +
                    "të dhënat e aplikacionit. Kjo fshin përgjithmonë të gjitha shënimet, ciklet dhe cilësimet " +
                    "në këtë telefon.\n\nNëse jeni e sigurt, hapni cilësimet e telefonit, zgjidhni hapësirën " +
                    "ruajtëse dhe fshini të dhënat e Hënës."
            )
        },
        confirmButton = {
            TextButton(onClick = {
                onDismiss()
                context.startActivity(
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
                )
            }) { Text("Hap cilësimet e telefonit") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Anulo") } }
    )
}

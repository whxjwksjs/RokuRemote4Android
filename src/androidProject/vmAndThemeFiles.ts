import type { ProjectFile } from '../utils/rokuEcp';

export const VM_AND_THEME_FILES: ProjectFile[] = [
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/viewmodel/RokuRemoteViewModel.kt',
    group: 'ViewModel & Theme',
    language: 'kotlin',
    description: 'MVVM ViewModel managing StateFlow, press-and-hold repeats, SSDP scans, keyboard diffs, and Wi-Fi callbacks.',
    content: `package com.rokucompose.remote.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.rokucompose.remote.data.model.RemoteResult
import com.rokucompose.remote.data.model.RemoteTab
import com.rokucompose.remote.data.model.RokuApp
import com.rokucompose.remote.data.model.RokuDevice
import com.rokucompose.remote.data.model.RokuError
import com.rokucompose.remote.data.model.RokuRemoteUiState
import com.rokucompose.remote.data.model.RokuTvInput
import com.rokucompose.remote.data.network.RokuEcpClient
import com.rokucompose.remote.data.network.SsdpDiscoveryService
import com.rokucompose.remote.data.storage.DevicePreferencesRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class RokuRemoteViewModel(
    private val ecpClient: RokuEcpClient,
    private val ssdpDiscovery: SsdpDiscoveryService,
    private val deviceRepository: DevicePreferencesRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(RokuRemoteUiState())
    val uiState: StateFlow<RokuRemoteUiState> = _uiState.asStateFlow()

    private var holdRepeatJob: Job? = null
    private var scanJob: Job? = null
    private var autoReconnectJob: Job? = null
    private var previousKeyboardText = ""

    init {
        viewModelScope.launch {
            deviceRepository.savedDevicesFlow.collect { saved ->
                _uiState.update { state ->
                    val updatedActive = state.activeDevice?.let { active ->
                        saved.firstOrNull { it.id == active.id } ?: active
                    } ?: saved.firstOrNull { it.isDefault } ?: saved.firstOrNull()
                    state.copy(
                        savedDevices = saved,
                        activeDevice = updatedActive
                    )
                }
            }
        }

        viewModelScope.launch {
            deviceRepository.preferencesFlow.collect { prefs ->
                _uiState.update { it.copy(preferences = prefs) }
            }
        }

        viewModelScope.launch {
            val prefs = deviceRepository.preferencesFlow.first()
            val saved = deviceRepository.savedDevicesFlow.first()
            val lastId = deviceRepository.lastActiveDeviceIdFlow.first()
            val initial = saved.firstOrNull { it.isDefault }
                ?: saved.firstOrNull { it.id == lastId }
                ?: saved.firstOrNull()
            if (initial != null) {
                selectDevice(initial, persist = false)
            }
            if (prefs.autoScanOnLaunch) {
                scanForDevices()
            }
        }
    }

    fun onWifiStateChanged(connected: Boolean) {
        _uiState.update { state ->
            state.copy(
                isWifiConnected = connected,
                activeError = if (!connected) {
                    RokuError.WifiDisconnected
                } else if (state.activeError is RokuError.WifiDisconnected) {
                    null
                } else {
                    state.activeError
                }
            )
        }
        if (connected) {
            if (_uiState.value.activeDevice != null && _uiState.value.preferences.autoReconnect) {
                scheduleAutoReconnect()
            } else if (_uiState.value.activeDevice == null) {
                scanForDevices()
            }
        } else {
            cancelAutoReconnect()
        }
    }

    fun selectTab(tab: RemoteTab) {
        _uiState.update { it.copy(activeTab = tab) }
        if (tab == RemoteTab.APPS && _uiState.value.apps.isEmpty()) {
            loadApps()
        }
    }

    fun toggleTouchpadMode() {
        _uiState.update { it.copy(touchpadMode = !it.touchpadMode) }
    }

    fun setDeviceSheetVisible(visible: Boolean) {
        _uiState.update {
            it.copy(
                isDeviceSheetVisible = visible,
                manualIpError = if (!visible) null else it.manualIpError
            )
        }
    }

    fun setInputSheetVisible(visible: Boolean) {
        _uiState.update { it.copy(isInputSheetVisible = visible) }
    }

    fun setKeyboardDialogVisible(visible: Boolean) {
        if (visible) {
            previousKeyboardText = ""
        }
        _uiState.update {
            it.copy(
                isKeyboardDialogVisible = visible,
                keyboardText = if (visible) "" else it.keyboardText
            )
        }
    }

    fun updateAppSearchQuery(query: String) {
        _uiState.update { it.copy(appSearchQuery = query) }
    }

    fun updateManualIpInput(input: String) {
        _uiState.update { it.copy(manualIpInput = input, manualIpError = null) }
    }

    fun scanForDevices() {
        if (!_uiState.value.isWifiConnected) {
            _uiState.update { it.copy(activeError = RokuError.WifiDisconnected) }
            return
        }
        scanJob?.cancel()
        scanJob = viewModelScope.launch {
            _uiState.update { it.copy(isScanning = true) }
            val discovered = ssdpDiscovery.discoverDevices()
            _uiState.update { state ->
                val active = state.activeDevice ?: discovered.firstOrNull()
                state.copy(
                    isScanning = false,
                    discoveredDevices = discovered,
                    activeDevice = active,
                    activeError = when {
                        active?.isSleeping == true -> RokuError.DeviceSleeping(active.friendlyName)
                        discovered.isEmpty() && active == null -> RokuError.UnreachableIp("239.255.255.250")
                        else -> null
                    }
                )
            }
            val currentActive = _uiState.value.activeDevice
            if (currentActive != null && _uiState.value.apps.isEmpty()) {
                loadApps()
            }
        }
    }

    fun selectDevice(device: RokuDevice, persist: Boolean = true) {
        _uiState.update {
            it.copy(
                activeDevice = device,
                isPoweredOn = !device.isSleeping,
                activeError = if (device.isSleeping) {
                    RokuError.DeviceSleeping(device.friendlyName)
                } else {
                    null
                },
                isDeviceSheetVisible = false,
                apps = emptyList()
            )
        }
        if (persist) {
            viewModelScope.launch {
                deviceRepository.saveDevice(device)
            }
        }
        loadApps()
    }

    fun connectManualIp() {
        val ip = _uiState.value.manualIpInput.trim()
        if (!RokuEcpClient.isPrivateLanIp(ip)) {
            _uiState.update {
                it.copy(manualIpError = "Enter a valid local IPv4 (192.168.x.x, 10.x.x.x, or 172.16–31.x.x).")
            }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isConnectingManualIp = true, manualIpError = null) }
            when (val result = ecpClient.fetchDeviceInfo(ip, isManual = true)) {
                is RemoteResult.Success -> {
                    _uiState.update { it.copy(isConnectingManualIp = false, manualIpInput = "") }
                    selectDevice(result.data, persist = true)
                }
                is RemoteResult.Failure -> {
                    _uiState.update {
                        it.copy(
                            isConnectingManualIp = false,
                            manualIpError = result.error.message
                        )
                    }
                }
            }
        }
    }

    fun removeSavedDevice(deviceId: String) {
        viewModelScope.launch {
            deviceRepository.removeDevice(deviceId)
        }
    }

    fun saveDevice(device: RokuDevice) {
        viewModelScope.launch {
            deviceRepository.saveDevice(device)
        }
    }

    fun renameDevice(deviceId: String, nickname: String) {
        viewModelScope.launch {
            deviceRepository.renameDevice(deviceId, nickname)
        }
    }

    fun setDefaultDevice(deviceId: String) {
        viewModelScope.launch {
            deviceRepository.setDefaultDevice(deviceId)
        }
    }

    fun updatePreferences(transform: (com.rokucompose.remote.data.model.RemotePreferences) -> com.rokucompose.remote.data.model.RemotePreferences) {
        val next = transform(_uiState.value.preferences)
        _uiState.update { it.copy(preferences = next) }
        viewModelScope.launch {
            deviceRepository.updatePreferences(next)
        }
        if (!next.autoReconnect) {
            cancelAutoReconnect()
        }
    }

    fun scheduleAutoReconnect() {
        val device = _uiState.value.activeDevice ?: return
        if (!_uiState.value.preferences.autoReconnect || !_uiState.value.isWifiConnected) return
        autoReconnectJob?.cancel()
        val maxAttempts = _uiState.value.preferences.maxReconnectAttempts
        autoReconnectJob = viewModelScope.launch {
            for (attempt in 1..maxAttempts) {
                val delayMs = minOf(10_000L, 1_500L * (1L shl (attempt - 1)))
                _uiState.update { it.copy(isReconnecting = true, reconnectAttempt = attempt) }
                delay(delayMs)
                when (val result = ecpClient.fetchDeviceInfo(device.ip, device.isManual)) {
                    is RemoteResult.Success -> {
                        val refreshed = result.data.copy(
                            nickname = device.nickname,
                            isDefault = device.isDefault
                        )
                        _uiState.update {
                            it.copy(
                                isReconnecting = false,
                                reconnectAttempt = 0,
                                activeDevice = refreshed,
                                isPoweredOn = !refreshed.isSleeping,
                                activeError = null
                            )
                        }
                        deviceRepository.saveDevice(refreshed)
                        loadApps()
                        return@launch
                    }
                    is RemoteResult.Failure -> {
                        _uiState.update { it.copy(activeError = result.error) }
                    }
                }
            }
            _uiState.update { it.copy(isReconnecting = false, reconnectAttempt = 0) }
        }
    }

    fun cancelAutoReconnect() {
        autoReconnectJob?.cancel()
        autoReconnectJob = null
        _uiState.update { it.copy(isReconnecting = false, reconnectAttempt = 0) }
    }

    fun retryActiveConnection() {
        cancelAutoReconnect()
        if (!_uiState.value.isWifiConnected) {
            _uiState.update { it.copy(activeError = RokuError.WifiDisconnected) }
            return
        }
        val active = _uiState.value.activeDevice
        if (active == null) {
            scanForDevices()
            return
        }
        viewModelScope.launch {
            when (val result = ecpClient.fetchDeviceInfo(active.ip, active.isManual)) {
                is RemoteResult.Success -> {
                    val refreshed = result.data.copy(
                        nickname = active.nickname,
                        isDefault = active.isDefault
                    )
                    _uiState.update {
                        it.copy(
                            activeDevice = refreshed,
                            isPoweredOn = !refreshed.isSleeping,
                            activeError = if (refreshed.isSleeping) {
                                RokuError.DeviceSleeping(refreshed.displayName)
                            } else {
                                null
                            }
                        )
                    }
                    deviceRepository.saveDevice(refreshed)
                    loadApps()
                }
                is RemoteResult.Failure -> {
                    _uiState.update { it.copy(activeError = result.error) }
                    if (_uiState.value.preferences.autoReconnect) {
                        scheduleAutoReconnect()
                    }
                }
            }
        }
    }

    fun loadApps() {
        val device = _uiState.value.activeDevice ?: return
        if (!_uiState.value.isWifiConnected) {
            _uiState.update { it.copy(activeError = RokuError.WifiDisconnected) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingApps = true) }
            when (val result = ecpClient.fetchApps(device)) {
                is RemoteResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isLoadingApps = false,
                            apps = result.data,
                            activeError = if (device.isSleeping) it.activeError else null
                        )
                    }
                }
                is RemoteResult.Failure -> {
                    _uiState.update {
                        it.copy(isLoadingApps = false, activeError = result.error)
                    }
                }
            }
        }
    }

    fun sendKey(key: String) {
        val device = requireActiveDevice() ?: return
        viewModelScope.launch {
            when (val result = ecpClient.sendKeyPress(device, key)) {
                is RemoteResult.Success -> {
                    _uiState.update { state ->
                        val nextMuted = if (key == "VolumeMute") !state.isMuted else state.isMuted
                        state.copy(
                            isMuted = nextMuted,
                            lastCommandLabel = "POST /keypress/\$key",
                            activeError = null
                        )
                    }
                }
                is RemoteResult.Failure -> {
                    _uiState.update { it.copy(activeError = result.error) }
                }
            }
        }
    }

    fun togglePower() {
        val device = requireActiveDevice() ?: return
        val nextOn = !_uiState.value.isPoweredOn
        val key = if (device.isTv) {
            if (nextOn) "PowerOn" else "PowerOff"
        } else {
            "Power"
        }
        viewModelScope.launch {
            when (val result = ecpClient.sendKeyPress(device, key)) {
                is RemoteResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isPoweredOn = nextOn,
                            activeDevice = device.copy(powerMode = if (nextOn) "PowerOn" else "Standby"),
                            lastCommandLabel = "POST /keypress/\$key",
                            activeError = if (!nextOn) {
                                RokuError.DeviceSleeping(device.friendlyName)
                            } else {
                                null
                            }
                        )
                    }
                }
                is RemoteResult.Failure -> {
                    _uiState.update { it.copy(activeError = result.error) }
                }
            }
        }
    }

    fun startKeyHold(key: String) {
        val device = requireActiveDevice() ?: return
        holdRepeatJob?.cancel()
        holdRepeatJob = viewModelScope.launch {
            when (val downResult = ecpClient.sendKeyDown(device, key)) {
                is RemoteResult.Success -> {
                    _uiState.update { it.copy(lastCommandLabel = "POST /keydown/\$key", activeError = null) }
                }
                is RemoteResult.Failure -> {
                    _uiState.update { it.copy(activeError = downResult.error) }
                    return@launch
                }
            }
            // Initial press-and-hold delay before repeating
            delay(360L)
            while (isActive) {
                ecpClient.sendKeyPress(device, key)
                _uiState.update { it.copy(lastCommandLabel = "POST /keypress/\$key (repeat)") }
                delay(140L)
            }
        }
    }

    fun stopKeyHold(key: String) {
        val device = _uiState.value.activeDevice ?: return
        holdRepeatJob?.cancel()
        holdRepeatJob = null
        viewModelScope.launch {
            ecpClient.sendKeyUp(device, key)
            _uiState.update { it.copy(lastCommandLabel = "POST /keyup/\$key") }
        }
    }

    fun switchInput(input: RokuTvInput) {
        _uiState.update { it.copy(isInputSheetVisible = false) }
        sendKey(input.ecpKey)
    }

    fun launchApp(app: RokuApp) {
        val device = requireActiveDevice() ?: return
        viewModelScope.launch {
            when (val result = ecpClient.launchApp(device, app.id)) {
                is RemoteResult.Success -> {
                    _uiState.update {
                        it.copy(
                            lastCommandLabel = "POST /launch/\${app.id} (\${app.name})",
                            activeTab = RemoteTab.REMOTE,
                            activeError = null
                        )
                    }
                }
                is RemoteResult.Failure -> {
                    _uiState.update { it.copy(activeError = result.error) }
                }
            }
        }
    }

    fun onKeyboardTextChanged(next: String) {
        val device = requireActiveDevice() ?: return
        val prev = previousKeyboardText
        previousKeyboardText = next
        _uiState.update { it.copy(keyboardText = next) }

        viewModelScope.launch {
            var prefix = 0
            while (prefix < prev.length && prefix < next.length && prev[prefix] == next[prefix]) {
                prefix++
            }
            repeat(prev.length - prefix) {
                ecpClient.sendKeyPress(device, "Backspace")
            }
            for (ch in next.substring(prefix)) {
                ecpClient.sendLiteralChar(device, ch)
            }
            _uiState.update { it.copy(lastCommandLabel = "POST /keypress/Lit_...") }
        }
    }

    fun sendKeyboardBackspace() = sendKey("Backspace")

    fun sendKeyboardEnter() {
        sendKey("Enter")
        setKeyboardDialogVisible(false)
    }

    private fun requireActiveDevice(): RokuDevice? {
        if (!_uiState.value.isWifiConnected) {
            _uiState.update { it.copy(activeError = RokuError.WifiDisconnected) }
            return null
        }
        val device = _uiState.value.activeDevice
        if (device == null) {
            setDeviceSheetVisible(true)
            return null
        }
        return device
    }

    override fun onCleared() {
        holdRepeatJob?.cancel()
        scanJob?.cancel()
        autoReconnectJob?.cancel()
        super.onCleared()
    }

    class Factory(
        private val ecpClient: RokuEcpClient,
        private val ssdpDiscovery: SsdpDiscoveryService,
        private val deviceRepository: DevicePreferencesRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return RokuRemoteViewModel(ecpClient, ssdpDiscovery, deviceRepository) as T
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/theme/Theme.kt',
    group: 'ViewModel & Theme',
    language: 'kotlin',
    description: 'Dark-mode first Material 3 color scheme, shapes, and typographic scale.',
    content: `package com.rokucompose.remote.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val ObsidianCanvas = Color(0xFF0A0B0F)
val SlateSurface = Color(0xFF141720)
val SlateSurfaceElevated = Color(0xFF1D212C)
val HairlineBorder = Color(0x14FFFFFF)
val RokuViolet = Color(0xFF7C3AED)
val RokuVioletPressed = Color(0xFF6D28D9)
val TextPrimary = Color(0xFFF1F3F7)
val TextSecondary = Color(0xFF94A3B8)
val StatusEmerald = Color(0xFF22C55E)
val StatusAmber = Color(0xFFF59E0B)
val StatusRose = Color(0xFFEF4444)

private val RokuDarkColorScheme = darkColorScheme(
    primary = RokuViolet,
    onPrimary = Color.White,
    secondary = SlateSurfaceElevated,
    onSecondary = TextPrimary,
    background = ObsidianCanvas,
    onBackground = TextPrimary,
    surface = SlateSurface,
    onSurface = TextPrimary,
    surfaceVariant = SlateSurfaceElevated,
    onSurfaceVariant = TextSecondary,
    outline = HairlineBorder,
    error = StatusRose,
    onError = Color.White
)

private val RokuTypography = Typography(
    titleMedium = TextStyle(
        fontSize = 16.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.2).sp,
        color = TextPrimary
    ),
    titleSmall = TextStyle(
        fontSize = 14.sp,
        fontWeight = FontWeight.SemiBold,
        color = TextPrimary
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        fontWeight = FontWeight.Normal,
        color = TextPrimary
    ),
    bodySmall = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Normal,
        color = TextSecondary
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.2.sp,
        color = TextSecondary
    )
)

@Composable
fun RokuComposeTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RokuDarkColorScheme,
        typography = RokuTypography,
        content = content
    )
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/MainActivity.kt',
    group: 'ViewModel & Theme',
    language: 'kotlin',
    description: 'Edge-to-edge host activity with Wi-Fi ConnectivityManager callback, TopAppBar dropdown, and bottom navigation.',
    content: `package com.rokucompose.remote

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.SettingsRemote
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.rokucompose.remote.data.model.RemoteTab
import com.rokucompose.remote.ui.components.DeviceSwitcherSheet
import com.rokucompose.remote.ui.components.InputSwitcherSheet
import com.rokucompose.remote.ui.components.KeyboardInputDialog
import com.rokucompose.remote.ui.screens.AppsScreen
import com.rokucompose.remote.ui.screens.RemoteScreen
import com.rokucompose.remote.ui.theme.ObsidianCanvas
import com.rokucompose.remote.ui.theme.RokuComposeTheme
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary
import com.rokucompose.remote.ui.viewmodel.RokuRemoteViewModel

class MainActivity : ComponentActivity() {
    private val app by lazy { application as RokuRemoteApplication }
    private val viewModel by viewModels<RokuRemoteViewModel> {
        RokuRemoteViewModel.Factory(
            ecpClient = app.ecpClient,
            ssdpDiscovery = app.ssdpDiscoveryService,
            deviceRepository = app.deviceRepository
        )
    }

    private lateinit var connectivityManager: ConnectivityManager
    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            runOnUiThread { viewModel.onWifiStateChanged(true) }
        }

        override fun onLost(network: Network) {
            runOnUiThread { viewModel.onWifiStateChanged(isCurrentlyOnWifi()) }
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        connectivityManager = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        viewModel.onWifiStateChanged(isCurrentlyOnWifi())
        val wifiRequest = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .build()
        connectivityManager.registerNetworkCallback(wifiRequest, networkCallback)

        setContent {
            RokuComposeTheme {
                val state by viewModel.uiState.collectAsStateWithLifecycle()
                val haptics = LocalHapticFeedback.current

                Scaffold(
                    modifier = Modifier.fillMaxSize(),
                    containerColor = ObsidianCanvas,
                    topBar = {
                        TopAppBar(
                            colors = TopAppBarDefaults.topAppBarColors(
                                containerColor = ObsidianCanvas
                            ),
                            title = {
                                Surface(
                                    onClick = {
                                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        viewModel.setDeviceSheetVisible(true)
                                    },
                                    color = Color.Transparent
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            imageVector = Icons.Rounded.Tv,
                                            contentDescription = null,
                                            tint = RokuViolet,
                                            modifier = Modifier.size(20.dp)
                                        )
                                        Spacer(Modifier.width(10.dp))
                                        Column {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Text(
                                                    text = state.activeDevice?.displayName ?: "Select Roku",
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                    color = TextPrimary
                                                )
                                                Spacer(Modifier.width(4.dp))
                                                Icon(
                                                    imageVector = Icons.Rounded.ExpandMore,
                                                    contentDescription = "Switch Roku device",
                                                    tint = TextSecondary,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                            }
                                            Text(
                                                text = state.activeDevice?.ip ?: "Tap to scan Wi-Fi",
                                                color = TextSecondary,
                                                fontSize = androidx.compose.ui.unit.TextUnit(
                                                    12f,
                                                    androidx.compose.ui.unit.TextUnitType.Sp
                                                )
                                            )
                                        }
                                    }
                                }
                            }
                        )
                    },
                    bottomBar = {
                        NavigationBar(containerColor = SlateSurface) {
                            NavigationBarItem(
                                selected = state.activeTab == RemoteTab.REMOTE,
                                onClick = {
                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    viewModel.selectTab(RemoteTab.REMOTE)
                                },
                                icon = {
                                    Icon(Icons.Rounded.SettingsRemote, contentDescription = "Remote")
                                },
                                label = { Text("Remote") },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = Color.White,
                                    selectedTextColor = TextPrimary,
                                    indicatorColor = RokuViolet,
                                    unselectedIconColor = TextSecondary,
                                    unselectedTextColor = TextSecondary
                                )
                            )
                            NavigationBarItem(
                                selected = state.activeTab == RemoteTab.APPS,
                                onClick = {
                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    viewModel.selectTab(RemoteTab.APPS)
                                },
                                icon = {
                                    Icon(Icons.Rounded.Apps, contentDescription = "Apps")
                                },
                                label = { Text("Apps") },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = Color.White,
                                    selectedTextColor = TextPrimary,
                                    indicatorColor = RokuViolet,
                                    unselectedIconColor = TextSecondary,
                                    unselectedTextColor = TextSecondary
                                )
                            )
                        }
                    }
                ) { innerPadding ->
                    when (state.activeTab) {
                        RemoteTab.REMOTE -> RemoteScreen(
                            state = state,
                            modifier = Modifier.padding(innerPadding),
                            onKeyPress = viewModel::sendKey,
                            onKeyHoldStart = viewModel::startKeyHold,
                            onKeyHoldStop = viewModel::stopKeyHold,
                            onPowerToggle = viewModel::togglePower,
                            onToggleTouchpad = viewModel::toggleTouchpadMode,
                            onOpenKeyboard = { viewModel.setKeyboardDialogVisible(true) },
                            onOpenInputs = { viewModel.setInputSheetVisible(true) },
                            onRetry = viewModel::retryActiveConnection
                        )

                        RemoteTab.APPS -> AppsScreen(
                            state = state,
                            modifier = Modifier.padding(innerPadding),
                            onSearchChange = viewModel::updateAppSearchQuery,
                            onAppClick = viewModel::launchApp,
                            onRefresh = viewModel::loadApps,
                            onRetry = viewModel::retryActiveConnection
                        )
                    }
                }

                if (state.isDeviceSheetVisible) {
                    DeviceSwitcherSheet(
                        state = state,
                        onDismiss = { viewModel.setDeviceSheetVisible(false) },
                        onScan = viewModel::scanForDevices,
                        onSelectDevice = { viewModel.selectDevice(it) },
                        onSaveDevice = viewModel::saveDevice,
                        onRenameDevice = viewModel::renameDevice,
                        onSetDefaultDevice = viewModel::setDefaultDevice,
                        onRemoveSaved = viewModel::removeSavedDevice,
                        onToggleAutoReconnect = { enabled ->
                            viewModel.updatePreferences { it.copy(autoReconnect = enabled) }
                        },
                        onManualIpChange = viewModel::updateManualIpInput,
                        onConnectManualIp = viewModel::connectManualIp
                    )
                }

                if (state.isKeyboardDialogVisible) {
                    KeyboardInputDialog(
                        text = state.keyboardText,
                        onTextChange = viewModel::onKeyboardTextChanged,
                        onBackspace = viewModel::sendKeyboardBackspace,
                        onEnter = viewModel::sendKeyboardEnter,
                        onDismiss = { viewModel.setKeyboardDialogVisible(false) }
                    )
                }

                if (state.isInputSheetVisible) {
                    InputSwitcherSheet(
                        onSelectInput = viewModel::switchInput,
                        onDismiss = { viewModel.setInputSheetVisible(false) }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        runCatching { connectivityManager.unregisterNetworkCallback(networkCallback) }
        super.onDestroy()
    }

    private fun isCurrentlyOnWifi(): Boolean {
        val network = connectivityManager.activeNetwork ?: return false
        val capabilities = connectivityManager.getNetworkCapabilities(network) ?: return false
        return capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
    }
}
`,
  },
];

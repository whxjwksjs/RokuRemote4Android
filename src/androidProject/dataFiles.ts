import type { ProjectFile } from '../utils/rokuEcp';

export const DATA_AND_NETWORK_FILES: ProjectFile[] = [
  {
    path: 'app/src/main/java/com/rokucompose/remote/RokuRemoteApplication.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'Application container wiring DataStore, Ktor ECP client, and SSDP discovery.',
    content: `package com.rokucompose.remote

import android.app.Application
import com.rokucompose.remote.data.network.RokuEcpClient
import com.rokucompose.remote.data.network.SsdpDiscoveryService
import com.rokucompose.remote.data.storage.DevicePreferencesRepository

class RokuRemoteApplication : Application() {
    lateinit var ecpClient: RokuEcpClient
        private set

    lateinit var ssdpDiscoveryService: SsdpDiscoveryService
        private set

    lateinit var deviceRepository: DevicePreferencesRepository
        private set

    override fun onCreate() {
        super.onCreate()
        ecpClient = RokuEcpClient()
        ssdpDiscoveryService = SsdpDiscoveryService(
            context = applicationContext,
            ecpClient = ecpClient
        )
        deviceRepository = DevicePreferencesRepository(applicationContext)
    }

    override fun onTerminate() {
        ecpClient.close()
        super.onTerminate()
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/model/RokuModels.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'Serializable domain models, Roku TV input definitions, sealed errors, and UI state.',
    content: `package com.rokucompose.remote.data.model

import kotlinx.serialization.Serializable

@Serializable
data class RokuDevice(
    val id: String,
    val friendlyName: String,
    val modelName: String,
    val modelNumber: String,
    val serialNumber: String,
    val ip: String,
    val port: Int = 8060,
    val isTv: Boolean = false,
    val softwareVersion: String = "14.0",
    val powerMode: String = "PowerOn",
    val isManual: Boolean = false,
    val nickname: String? = null,
    val isDefault: Boolean = false,
    val lastConnectedAtMs: Long = 0L
) {
    val baseUrl: String get() = "http://\$ip:\$port"
    val isSleeping: Boolean get() = powerMode.equals("Standby", ignoreCase = true)
    val displayName: String get() = nickname?.trim()?.takeIf { it.isNotEmpty() } ?: friendlyName
}

@Serializable
data class RemotePreferences(
    val autoReconnect: Boolean = true,
    val autoScanOnLaunch: Boolean = true,
    val hapticsEnabled: Boolean = true,
    val keepScreenAwake: Boolean = false,
    val maxReconnectAttempts: Int = 4
)

@Serializable
data class RokuApp(
    val id: String,
    val name: String,
    val version: String = "1.0",
    val type: String = "appl"
) {
    fun iconUrl(baseUrl: String): String = "\$baseUrl/query/icon/\$id"
}

enum class RokuTvInput(
    val ecpKey: String,
    val label: String,
    val description: String
) {
    TUNER("InputTuner", "Live TV Tuner", "Antenna / Coaxial"),
    HDMI_1("InputHDMI1", "HDMI 1", "Primary HDMI Input"),
    HDMI_2("InputHDMI2", "HDMI 2 (eARC)", "Audio Return / Soundbar"),
    HDMI_3("InputHDMI3", "HDMI 3", "Auxiliary HDMI Input"),
    HDMI_4("InputHDMI4", "HDMI 4", "Auxiliary HDMI Input"),
    AV_1("InputAV1", "AV / Composite", "Analog RCA Input")
}

sealed class RokuError(val title: String, val message: String) {
    data object WifiDisconnected : RokuError(
        title = "Wi-Fi disconnected",
        message = "Connect this phone to the same Wi-Fi network as your Roku device."
    )

    data class DeviceSleeping(val deviceName: String) : RokuError(
        title = "\$deviceName is in standby",
        message = "Wake the Roku with the Power button or retry once it powers on."
    )

    data class UnreachableIp(val ip: String, val detail: String? = null) : RokuError(
        title = "Cannot reach \$ip:8060",
        message = detail ?: "Confirm the IP address and ensure Control by mobile apps is enabled in Roku Settings."
    )

    data class InvalidIp(val input: String) : RokuError(
        title = "Invalid local IP address",
        message = "Enter a private IPv4 address such as 192.168.1.42, 10.0.0.15, or 172.16.0.8."
    )

    data class NetworkFailure(val detail: String) : RokuError(
        title = "Command failed",
        message = detail
    )
}

sealed interface RemoteResult<out T> {
    data class Success<T>(val data: T) : RemoteResult<T>
    data class Failure(val error: RokuError) : RemoteResult<Nothing>
}

enum class RemoteTab {
    REMOTE,
    APPS
}

data class RokuRemoteUiState(
    val activeTab: RemoteTab = RemoteTab.REMOTE,
    val isWifiConnected: Boolean = true,
    val isScanning: Boolean = false,
    val isLoadingApps: Boolean = false,
    val isConnectingManualIp: Boolean = false,
    val isReconnecting: Boolean = false,
    val reconnectAttempt: Int = 0,
    val preferences: RemotePreferences = RemotePreferences(),
    val discoveredDevices: List<RokuDevice> = emptyList(),
    val savedDevices: List<RokuDevice> = emptyList(),
    val activeDevice: RokuDevice? = null,
    val apps: List<RokuApp> = emptyList(),
    val appSearchQuery: String = "",
    val touchpadMode: Boolean = false,
    val isDeviceSheetVisible: Boolean = false,
    val isKeyboardDialogVisible: Boolean = false,
    val isInputSheetVisible: Boolean = false,
    val manualIpInput: String = "",
    val manualIpError: String? = null,
    val keyboardText: String = "",
    val activeError: RokuError? = null,
    val lastCommandLabel: String? = null,
    val isPoweredOn: Boolean = true,
    val isMuted: Boolean = false
) {
    val filteredApps: List<RokuApp>
        get() = if (appSearchQuery.isBlank()) {
            apps
        } else {
            val q = appSearchQuery.trim().lowercase()
            apps.filter { it.name.lowercase().contains(q) }
        }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/network/SsdpDiscoveryService.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'UDP multicast SSDP scanner (239.255.255.250:1900, ST: roku:ecp) with MulticastLock & NsdManager fallback.',
    content: `package com.rokucompose.remote.data.network

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import com.rokucompose.remote.data.model.RemoteResult
import com.rokucompose.remote.data.model.RokuDevice
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.SocketTimeoutException
import java.net.URI
import java.util.concurrent.ConcurrentHashMap

class SsdpDiscoveryService(
    private val context: Context,
    private val ecpClient: RokuEcpClient
) {
    private val locationRegex = Regex("(?im)^LOCATION:\\\\s*(\\\\S+)")

    suspend fun discoverDevices(timeoutMs: Long = 3_200L): List<RokuDevice> =
        withContext(Dispatchers.IO) {
            val wifiManager = context.applicationContext
                .getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val multicastLock = wifiManager?.createMulticastLock("roku_ssdp_lock")?.apply {
                setReferenceCounted(false)
                acquire()
            }

            val discoveredIps = linkedSetOf<String>()

            try {
                val multicastAddress = InetAddress.getByName(SSDP_ADDRESS)
                val queryBytes = buildMSearchPacket().toByteArray(Charsets.UTF_8)

                DatagramSocket(null).use { socket ->
                    socket.reuseAddress = true
                    socket.soTimeout = 600
                    socket.bind(InetSocketAddress(0))

                    val searchPacket = DatagramPacket(
                        queryBytes,
                        queryBytes.size,
                        multicastAddress,
                        SSDP_PORT
                    )

                    // Send twice to survive occasional UDP packet loss on crowded Wi-Fi networks
                    socket.send(searchPacket)
                    socket.send(searchPacket)

                    val buffer = ByteArray(2048)
                    val deadline = System.currentTimeMillis() + timeoutMs

                    while (System.currentTimeMillis() < deadline) {
                        val responsePacket = DatagramPacket(buffer, buffer.size)
                        try {
                            socket.receive(responsePacket)
                            val payload = String(
                                responsePacket.data,
                                responsePacket.offset,
                                responsePacket.length,
                                Charsets.UTF_8
                            )
                            val ip = extractRokuIp(payload) ?: responsePacket.address.hostAddress
                            if (ip != null && RokuEcpClient.isPrivateLanIp(ip)) {
                                discoveredIps.add(ip)
                            }
                        } catch (_: SocketTimeoutException) {
                            // Continue until overall deadline expires
                        }
                    }
                }
            } catch (_: Exception) {
                // Fall back to NsdManager below if multicast socket is blocked by OEM/router
            } finally {
                try {
                    if (multicastLock?.isHeld == true) {
                        multicastLock.release()
                    }
                } catch (_: Exception) {
                    // Safe cleanup
                }
            }

            if (discoveredIps.isEmpty()) {
                discoveredIps.addAll(discoverViaNsdFallback())
            }

            coroutineScope {
                discoveredIps.map { ip ->
                    async {
                        when (val result = ecpClient.fetchDeviceInfo(ip)) {
                            is RemoteResult.Success -> result.data
                            is RemoteResult.Failure -> null
                        }
                    }
                }.awaitAll()
                    .filterNotNull()
                    .distinctBy { it.serialNumber }
                    .sortedBy { it.friendlyName.lowercase() }
            }
        }

    private fun buildMSearchPacket(): String = buildString {
        append("M-SEARCH * HTTP/1.1\\r\\n")
        append("HOST: \$SSDP_ADDRESS:\$SSDP_PORT\\r\\n")
        append("MAN: \\"ssdp:discover\\"\\r\\n")
        append("MX: 2\\r\\n")
        append("ST: roku:ecp\\r\\n")
        append("\\r\\n")
    }

    private fun extractRokuIp(ssdpPayload: String): String? {
        val location = locationRegex.find(ssdpPayload)?.groupValues?.getOrNull(1) ?: return null
        return runCatching {
            val uri = URI(location.trim())
            if (uri.port == 8060 || ssdpPayload.contains("roku:ecp", ignoreCase = true)) {
                uri.host
            } else {
                null
            }
        }.getOrNull()
    }

    /**
     * Secondary mDNS/NSD scan for routers that drop UDP multicast SSDP responses.
     */
    private suspend fun discoverViaNsdFallback(waitMs: Long = 1_500L): Set<String> =
        withContext(Dispatchers.IO) {
            val found = ConcurrentHashMap.newKeySet<String>()
            val nsdManager = context.getSystemService(Context.NSD_SERVICE) as? NsdManager
                ?: return@withContext emptySet()

            val discoveryListener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(regType: String) = Unit
                override fun onDiscoveryStopped(serviceType: String) = Unit
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
                override fun onServiceLost(serviceInfo: NsdServiceInfo) = Unit

                override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                    val name = serviceInfo.serviceName.lowercase()
                    if (!name.contains("roku")) return
                    @Suppress("DEPRECATION")
                    nsdManager.resolveService(
                        serviceInfo,
                        object : NsdManager.ResolveListener {
                            override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) = Unit
                            override fun onServiceResolved(info: NsdServiceInfo) {
                                @Suppress("DEPRECATION")
                                val host = info.host?.hostAddress ?: return
                                if (RokuEcpClient.isPrivateLanIp(host)) {
                                    found.add(host)
                                }
                            }
                        }
                    )
                }
            }

            try {
                nsdManager.discoverServices(
                    "_http._tcp.",
                    NsdManager.PROTOCOL_DNS_SD,
                    discoveryListener
                )
                Thread.sleep(waitMs)
            } catch (_: Exception) {
                // Ignore if NSD unavailable
            } finally {
                runCatching { nsdManager.stopServiceDiscovery(discoveryListener) }
            }
            found
        }

    companion object {
        const val SSDP_ADDRESS = "239.255.255.250"
        const val SSDP_PORT = 1900
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/network/RokuEcpClient.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'Ktor CIO ECP client with RFC1918 guard, XmlPullParser, keydown/keyup, Lit_ encoding, and app launch.',
    content: `package com.rokucompose.remote.data.network

import android.util.Xml
import com.rokucompose.remote.data.model.RemoteResult
import com.rokucompose.remote.data.model.RokuApp
import com.rokucompose.remote.data.model.RokuDevice
import com.rokucompose.remote.data.model.RokuError
import io.ktor.client.HttpClient
import io.ktor.client.engine.cio.CIO
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.get
import io.ktor.client.request.post
import io.ktor.client.statement.bodyAsText
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.xmlpull.v1.XmlPullParser
import java.io.StringReader
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.net.URLEncoder

class RokuEcpClient {
    private val httpClient = HttpClient(CIO) {
        install(HttpTimeout) {
            connectTimeoutMillis = 2_500L
            requestTimeoutMillis = 4_000L
            socketTimeoutMillis = 4_000L
        }
        expectSuccess = false
    }

    suspend fun fetchDeviceInfo(
        ip: String,
        isManual: Boolean = false
    ): RemoteResult<RokuDevice> = withContext(Dispatchers.IO) {
        val cleanIp = ip.trim()
        if (!isPrivateLanIp(cleanIp)) {
            return@withContext RemoteResult.Failure(RokuError.InvalidIp(cleanIp))
        }
        try {
            val response = httpClient.get("http://\$cleanIp:8060/query/device-info")
            if (!response.status.isSuccess()) {
                return@withContext RemoteResult.Failure(
                    RokuError.UnreachableIp(cleanIp, "HTTP \${response.status.value} from Roku ECP.")
                )
            }
            val parsed = parseDeviceInfoXml(response.bodyAsText(), cleanIp, isManual)
                ?: return@withContext RemoteResult.Failure(
                    RokuError.UnreachableIp(cleanIp, "Response was not valid Roku device-info XML.")
                )
            RemoteResult.Success(parsed)
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            RemoteResult.Failure(mapNetworkError(cleanIp, e))
        }
    }

    suspend fun fetchApps(device: RokuDevice): RemoteResult<List<RokuApp>> =
        withContext(Dispatchers.IO) {
            if (!isPrivateLanIp(device.ip)) {
                return@withContext RemoteResult.Failure(RokuError.InvalidIp(device.ip))
            }
            try {
                val response = httpClient.get("\${device.baseUrl}/query/apps")
                if (!response.status.isSuccess()) {
                    return@withContext RemoteResult.Failure(
                        RokuError.NetworkFailure("Could not load channels (HTTP \${response.status.value}).")
                    )
                }
                RemoteResult.Success(parseAppsXml(response.bodyAsText()))
            } catch (ce: CancellationException) {
                throw ce
            } catch (e: Exception) {
                RemoteResult.Failure(mapNetworkError(device.ip, e))
            }
        }

    suspend fun sendKeyPress(device: RokuDevice, key: String): RemoteResult<Unit> =
        postEmpty(device, "/keypress/\$key")

    suspend fun sendKeyDown(device: RokuDevice, key: String): RemoteResult<Unit> =
        postEmpty(device, "/keydown/\$key")

    suspend fun sendKeyUp(device: RokuDevice, key: String): RemoteResult<Unit> =
        postEmpty(device, "/keyup/\$key")

    suspend fun sendLiteralChar(device: RokuDevice, ch: Char): RemoteResult<Unit> {
        val encoded = encodeRokuLiteralChar(ch)
        return postEmpty(device, "/keypress/Lit_\$encoded")
    }

    suspend fun launchApp(device: RokuDevice, appId: String): RemoteResult<Unit> =
        postEmpty(device, "/launch/\$appId")

    private suspend fun postEmpty(device: RokuDevice, path: String): RemoteResult<Unit> =
        withContext(Dispatchers.IO) {
            if (!isPrivateLanIp(device.ip)) {
                return@withContext RemoteResult.Failure(RokuError.InvalidIp(device.ip))
            }
            try {
                val response = httpClient.post("\${device.baseUrl}\$path")
                if (response.status.isSuccess()) {
                    RemoteResult.Success(Unit)
                } else if (response.status.value == 403) {
                    RemoteResult.Failure(
                        RokuError.NetworkFailure(
                            "Roku rejected ECP command (403). Enable 'Control by mobile apps' in Settings."
                        )
                    )
                } else {
                    RemoteResult.Failure(
                        RokuError.NetworkFailure("Roku returned HTTP \${response.status.value}.")
                    )
                }
            } catch (ce: CancellationException) {
                throw ce
            } catch (e: Exception) {
                RemoteResult.Failure(mapNetworkError(device.ip, e))
            }
        }

    private fun parseDeviceInfoXml(
        xml: String,
        ip: String,
        isManual: Boolean
    ): RokuDevice? {
        val parser = Xml.newPullParser()
        parser.setInput(StringReader(xml))

        var currentTag = ""
        val values = mutableMapOf<String, String>()

        var eventType = parser.eventType
        while (eventType != XmlPullParser.END_DOCUMENT) {
            when (eventType) {
                XmlPullParser.START_TAG -> currentTag = parser.name ?: ""
                XmlPullParser.TEXT -> {
                    val text = parser.text?.trim().orEmpty()
                    if (currentTag.isNotEmpty() && text.isNotEmpty()) {
                        values[currentTag] = (values[currentTag] ?: "") + text
                    }
                }
                XmlPullParser.END_TAG -> currentTag = ""
            }
            eventType = parser.next()
        }

        val serial = values["serial-number"] ?: values["device-id"] ?: return null
        val modelName = values["model-name"] ?: "Roku Device"
        val friendlyName = values["user-device-name"]?.takeIf { it.isNotBlank() }
            ?: values["friendly-device-name"]?.takeIf { it.isNotBlank() }
            ?: modelName

        return RokuDevice(
            id = serial,
            friendlyName = friendlyName,
            modelName = modelName,
            modelNumber = values["model-number"].orEmpty(),
            serialNumber = serial,
            ip = ip,
            port = 8060,
            isTv = values["is-tv"].equals("true", ignoreCase = true),
            softwareVersion = values["software-version"] ?: "14.0",
            powerMode = values["power-mode"] ?: "PowerOn",
            isManual = isManual
        )
    }

    private fun parseAppsXml(xml: String): List<RokuApp> {
        val parser = Xml.newPullParser()
        parser.setInput(StringReader(xml))

        val apps = mutableListOf<RokuApp>()
        var currentId: String? = null
        var currentType = "appl"
        var currentVersion = "1.0"
        val nameBuilder = StringBuilder()

        var eventType = parser.eventType
        while (eventType != XmlPullParser.END_DOCUMENT) {
            when (eventType) {
                XmlPullParser.START_TAG -> {
                    if (parser.name == "app") {
                        currentId = parser.getAttributeValue(null, "id")
                        currentType = parser.getAttributeValue(null, "type") ?: "appl"
                        currentVersion = parser.getAttributeValue(null, "version") ?: "1.0"
                        nameBuilder.setLength(0)
                    }
                }
                XmlPullParser.TEXT -> {
                    if (currentId != null) {
                        nameBuilder.append(parser.text.orEmpty())
                    }
                }
                XmlPullParser.END_TAG -> {
                    if (parser.name == "app" && currentId != null) {
                        val name = nameBuilder.toString().trim()
                        if (name.isNotEmpty()) {
                            apps.add(
                                RokuApp(
                                    id = currentId!!,
                                    name = name,
                                    version = currentVersion,
                                    type = currentType
                                )
                            )
                        }
                        currentId = null
                    }
                }
            }
            eventType = parser.next()
        }
        return apps
    }

    private fun mapNetworkError(ip: String, error: Exception): RokuError = when (error) {
        is SocketTimeoutException,
        is ConnectException,
        is NoRouteToHostException -> RokuError.UnreachableIp(ip)
        else -> RokuError.NetworkFailure(error.localizedMessage ?: "Local network error.")
    }

    fun close() {
        httpClient.close()
    }

    companion object {
        private val IPV4_REGEX = Regex("^(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})$")

        fun isPrivateLanIp(raw: String): Boolean {
            val match = IPV4_REGEX.matchEntire(raw.trim()) ?: return false
            val octets = match.groupValues.drop(1).map { part ->
                if (part.length > 1 && part.startsWith("0")) return false
                val value = part.toIntOrNull() ?: return false
                if (value !in 0..255) return false
                value
            }
            val a = octets[0]
            val b = octets[1]
            return when {
                a == 10 -> true
                a == 172 && b in 16..31 -> true
                a == 192 && b == 168 -> true
                else -> false
            }
        }

        fun encodeRokuLiteralChar(ch: Char): String {
            return URLEncoder.encode(ch.toString(), Charsets.UTF_8.name())
                .replace("+", "%20")
                .replace("!", "%21")
                .replace("'", "%27")
                .replace("(", "%28")
                .replace(")", "%29")
                .replace("*", "%2A")
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/storage/DevicePreferencesRepository.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'DataStore Preferences repository persisting saved Roku devices, nicknames, default device, and QoL settings.',
    content: `package com.rokucompose.remote.data.storage

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.rokucompose.remote.data.model.RemotePreferences
import com.rokucompose.remote.data.model.RokuDevice
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.rokuDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "roku_remote_preferences"
)

class DevicePreferencesRepository(
    private val context: Context
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    val savedDevicesFlow: Flow<List<RokuDevice>> = context.rokuDataStore.data.map { prefs ->
        val raw = prefs[SAVED_DEVICES_KEY] ?: return@map emptyList()
        runCatching { json.decodeFromString<List<RokuDevice>>(raw) }
            .getOrDefault(emptyList())
    }

    val lastActiveDeviceIdFlow: Flow<String?> = context.rokuDataStore.data.map { prefs ->
        prefs[LAST_ACTIVE_ID_KEY]
    }

    val preferencesFlow: Flow<RemotePreferences> = context.rokuDataStore.data.map { prefs ->
        val raw = prefs[REMOTE_PREFS_KEY] ?: return@map RemotePreferences()
        runCatching { json.decodeFromString<RemotePreferences>(raw) }
            .getOrDefault(RemotePreferences())
    }

    suspend fun saveDevice(device: RokuDevice) {
        context.rokuDataStore.edit { prefs ->
            val current = readDevices(prefs)
            val existing = current.firstOrNull { it.id == device.id || it.ip == device.ip }
            val hasDefault = current.any { it.isDefault }
            val merged = device.copy(
                nickname = device.nickname ?: existing?.nickname,
                isDefault = if (existing != null) existing.isDefault else !hasDefault,
                lastConnectedAtMs = System.currentTimeMillis()
            )
            val updated = listOf(merged) + current.filterNot {
                it.id == device.id || it.ip == device.ip
            }
            prefs[SAVED_DEVICES_KEY] = json.encodeToString(updated)
            prefs[LAST_ACTIVE_ID_KEY] = merged.id
        }
    }

    suspend fun renameDevice(deviceId: String, nickname: String) {
        val clean = nickname.trim().take(40).ifEmpty { null }
        context.rokuDataStore.edit { prefs ->
            val updated = readDevices(prefs).map { device ->
                if (device.id == deviceId) device.copy(nickname = clean) else device
            }
            prefs[SAVED_DEVICES_KEY] = json.encodeToString(updated)
        }
    }

    suspend fun setDefaultDevice(deviceId: String) {
        context.rokuDataStore.edit { prefs ->
            val updated = readDevices(prefs).map { device ->
                device.copy(isDefault = device.id == deviceId)
            }
            prefs[SAVED_DEVICES_KEY] = json.encodeToString(updated)
            prefs[LAST_ACTIVE_ID_KEY] = deviceId
        }
    }

    suspend fun removeDevice(deviceId: String) {
        context.rokuDataStore.edit { prefs ->
            val current = readDevices(prefs)
            val removed = current.firstOrNull { it.id == deviceId }
            val remaining = current.filterNot { it.id == deviceId }
            val promoted = if (removed?.isDefault == true && remaining.isNotEmpty()) {
                remaining.mapIndexed { idx, device ->
                    if (idx == 0) device.copy(isDefault = true) else device
                }
            } else {
                remaining
            }
            prefs[SAVED_DEVICES_KEY] = json.encodeToString(promoted)
            if (prefs[LAST_ACTIVE_ID_KEY] == deviceId) {
                if (promoted.isNotEmpty()) {
                    prefs[LAST_ACTIVE_ID_KEY] = promoted.first().id
                } else {
                    prefs.remove(LAST_ACTIVE_ID_KEY)
                }
            }
        }
    }

    suspend fun updatePreferences(preferences: RemotePreferences) {
        context.rokuDataStore.edit { prefs ->
            prefs[REMOTE_PREFS_KEY] = json.encodeToString(preferences)
        }
    }

    suspend fun setActiveDeviceId(deviceId: String) {
        context.rokuDataStore.edit { prefs ->
            prefs[LAST_ACTIVE_ID_KEY] = deviceId
        }
    }

    private fun readDevices(prefs: Preferences): List<RokuDevice> =
        prefs[SAVED_DEVICES_KEY]
            ?.let { raw -> runCatching { json.decodeFromString<List<RokuDevice>>(raw) }.getOrNull() }
            ?: emptyList()

    companion object {
        private val SAVED_DEVICES_KEY = stringPreferencesKey("saved_devices_json")
        private val LAST_ACTIVE_ID_KEY = stringPreferencesKey("last_active_device_id")
        private val REMOTE_PREFS_KEY = stringPreferencesKey("remote_preferences_json")
    }
}
`,
  },
];

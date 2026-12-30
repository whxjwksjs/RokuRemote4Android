import type { ProjectFile } from '../utils/rokuEcp';

export const HYBRID_FILES: ProjectFile[] = [
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/network/HybridTvRouter.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description:
      'Optional hybrid routing for Roku streaming sticks/players paired with a Linked Roku TV over ECP.',
    content: `package com.rokucompose.remote.data.network

import com.rokucompose.remote.data.model.RokuDevice
import kotlinx.serialization.Serializable

@Serializable
data class LinkedTvConfig(
    val label: String,
    val ip: String,
    val port: Int = 8060,
    val deviceId: String? = null,
    val stickHdmiPort: Int = 1,
    val switchInputOnWake: Boolean = true
)

enum class CommandDomain {
    POWER,
    VOLUME,
    INPUT,
    PLAYBACK_NAV
}

data class ResolvedCommandTarget(
    val isLinkedTv: Boolean,
    val domain: CommandDomain,
    val label: String,
    val ip: String,
    val port: Int,
    val url: String,
    val unlinkedWarning: String? = null
)

object HybridTvRouter {

    fun classifyCommand(key: String): CommandDomain = when {
        key == "Power" || key == "PowerOff" || key == "PowerOn" -> CommandDomain.POWER
        key == "VolumeUp" || key == "VolumeDown" || key == "VolumeMute" -> CommandDomain.VOLUME
        key.startsWith("Input") -> CommandDomain.INPUT
        else -> CommandDomain.PLAYBACK_NAV
    }

    fun resolveTarget(
        primary: RokuDevice,
        linkedTv: LinkedTvConfig?,
        key: String,
        action: String = "keypress"
    ): ResolvedCommandTarget {
        val domain = classifyCommand(key)
        val shouldRouteToTv = !primary.isTv && linkedTv != null && domain != CommandDomain.PLAYBACK_NAV

        if (shouldRouteToTv && linkedTv != null) {
            return ResolvedCommandTarget(
                isLinkedTv = true,
                domain = domain,
                label = linkedTv.label,
                ip = linkedTv.ip,
                port = linkedTv.port,
                url = "http://\${linkedTv.ip}:\${linkedTv.port}/\$action/\$key"
            )
        }

        return ResolvedCommandTarget(
            isLinkedTv = false,
            domain = domain,
            label = primary.displayName,
            ip = primary.ip,
            port = primary.port,
            url = "http://\${primary.ip}:\${primary.port}/\$action/\$key",
            unlinkedWarning = if (!primary.isTv && linkedTv == null && domain != CommandDomain.PLAYBACK_NAV) {
                "\${primary.displayName} is a streaming player with no linked Roku TV. Link a Roku TV for Power, Volume & Inputs."
            } else {
                null
            }
        )
    }

    fun buildTargetDevice(linkedTv: LinkedTvConfig): RokuDevice = RokuDevice(
        id = linkedTv.deviceId ?: "linked-\${linkedTv.ip}",
        friendlyName = linkedTv.label,
        modelName = "Linked Roku TV",
        modelNumber = "",
        serialNumber = linkedTv.deviceId.orEmpty(),
        ip = linkedTv.ip,
        port = linkedTv.port,
        isTv = true,
        softwareVersion = "",
        powerMode = "PowerOn"
    )
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/LinkDisplayTvSheet.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description:
      'Material 3 bottom sheet to link a Roku TV (discovered or by IP) to a Roku streaming stick/player for Power, Volume & HDMI input control.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.rokucompose.remote.data.model.RokuDevice
import com.rokucompose.remote.data.network.LinkedTvConfig
import com.rokucompose.remote.data.network.RokuEcpClient

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LinkDisplayTvSheet(
    primaryDevice: RokuDevice,
    existingLink: LinkedTvConfig?,
    availableRokuTvs: List<RokuDevice>,
    onSaveLink: (LinkedTvConfig) -> Unit,
    onUnlink: () -> Unit,
    onDismiss: () -> Unit
) {
    var useManual by remember(existingLink, availableRokuTvs) {
        mutableStateOf(
            availableRokuTvs.isEmpty() ||
                (existingLink != null && availableRokuTvs.none { it.id == existingLink.deviceId })
        )
    }
    var selectedTvId by remember(existingLink, availableRokuTvs) {
        mutableStateOf(existingLink?.deviceId ?: availableRokuTvs.firstOrNull()?.id.orEmpty())
    }
    var manualLabel by remember(existingLink) {
        mutableStateOf(if (useManual) existingLink?.label.orEmpty() else "")
    }
    var manualIp by remember(existingLink) {
        mutableStateOf(if (useManual) existingLink?.ip.orEmpty() else "")
    }
    var hdmiPort by remember(existingLink) { mutableIntStateOf(existingLink?.stickHdmiPort ?: 1) }
    var switchOnWake by remember(existingLink) { mutableStateOf(existingLink?.switchInputOnWake ?: true) }
    var errorText by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xFF141720)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp)
        ) {
            Text(
                text = "Link Roku TV",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFFF1F3F7)
            )
            Text(
                text = "Route Power, Volume & Inputs for \${primaryDevice.displayName}",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF94A3B8)
            )
            Spacer(modifier = Modifier.height(12.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = !useManual,
                    onClick = { useManual = false; errorText = null },
                    label = { Text("Discovered TVs") }
                )
                FilterChip(
                    selected = useManual,
                    onClick = { useManual = true; errorText = null },
                    label = { Text("Enter TV IP") }
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            if (!useManual) {
                availableRokuTvs.forEach { tv ->
                    val selected = selectedTvId == tv.id
                    Surface(
                        onClick = { selectedTvId = tv.id; errorText = null },
                        shape = RoundedCornerShape(12.dp),
                        color = if (selected) Color(0xFF7C3AED).copy(alpha = 0.16f) else Color(0xFF0D1017),
                        border = BorderStroke(1.dp, if (selected) Color(0xFF7C3AED) else Color(0x14FFFFFF)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(tv.displayName, color = Color(0xFFF1F3F7), fontWeight = FontWeight.Medium)
                            Text("\${tv.ip}:8060", color = Color(0xFF94A3B8), style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            } else {
                OutlinedTextField(
                    value = manualLabel,
                    onValueChange = { manualLabel = it },
                    label = { Text("TV Label (optional, e.g. Living Room TCL)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = manualIp,
                    onValueChange = { manualIp = it; errorText = null },
                    label = { Text("Roku TV IP Address (e.g. 192.168.1.42)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = "HDMI Port for \${primaryDevice.displayName}",
                style = MaterialTheme.typography.labelLarge,
                color = Color(0xFFCBD5E1)
            )
            Spacer(modifier = Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..4).forEach { port ->
                    FilterChip(
                        selected = hdmiPort == port,
                        onClick = { hdmiPort = port },
                        label = { Text("HDMI \$port") }
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Auto-switch to HDMI \$hdmiPort on wake", color = Color(0xFFE2E8F0))
                Switch(checked = switchOnWake, onCheckedChange = { switchOnWake = it })
            }

            errorText?.let {
                Spacer(modifier = Modifier.height(6.dp))
                Text(it, color = Color(0xFFFCA5A5), style = MaterialTheme.typography.bodySmall)
            }

            Spacer(modifier = Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (existingLink != null) {
                    OutlinedButton(onClick = { onUnlink(); onDismiss() }) {
                        Text("Unlink", color = Color(0xFFFCA5A5))
                    }
                }
                Button(
                    onClick = {
                        if (!useManual) {
                            val tv = availableRokuTvs.firstOrNull { it.id == selectedTvId }
                            if (tv == null) {
                                errorText = "Select a Roku TV or enter its IP manually."
                                return@Button
                            }
                            onSaveLink(
                                LinkedTvConfig(
                                    label = tv.displayName,
                                    ip = tv.ip,
                                    port = tv.port,
                                    deviceId = tv.id,
                                    stickHdmiPort = hdmiPort,
                                    switchInputOnWake = switchOnWake
                                )
                            )
                            onDismiss()
                        } else {
                            val cleanIp = manualIp.trim()
                            if (!RokuEcpClient.isPrivateLanIp(cleanIp)) {
                                errorText = "Enter a private LAN IPv4 address."
                                return@Button
                            }
                            onSaveLink(
                                LinkedTvConfig(
                                    label = manualLabel.trim().ifEmpty { "Roku TV (\$cleanIp)" },
                                    ip = cleanIp,
                                    port = 8060,
                                    stickHdmiPort = hdmiPort,
                                    switchInputOnWake = switchOnWake
                                )
                            )
                            onDismiss()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7C3AED)),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (existingLink != null) "Update Link" else "Save Linked TV")
                }
            }
            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}
`,
  },
];

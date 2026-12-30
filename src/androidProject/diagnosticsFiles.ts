import type { ProjectFile } from '../utils/rokuEcp';

export const DIAGNOSTICS_FILES: ProjectFile[] = [
  {
    path: 'app/src/main/java/com/rokucompose/remote/data/logging/DiagnosticsLogger.kt',
    group: 'Data & Network',
    language: 'kotlin',
    description: 'Thread-safe ring buffer recording HTTP/SSDP/error diagnostics and exporting TXT or JSON reports.',
    content: `package com.rokucompose.remote.data.logging

import com.rokucompose.remote.data.model.RemotePreferences
import com.rokucompose.remote.data.model.RokuDevice
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

@Serializable
enum class DiagnosticLevel { INFO, WARN, ERROR }

@Serializable
data class DiagnosticLogEntry(
    val id: String = UUID.randomUUID().toString(),
    val timestamp: String,
    val level: DiagnosticLevel,
    val method: String,
    val target: String,
    val status: String,
    val latencyMs: Long = 0L,
    val summary: String,
    val detail: String? = null
)

class DiagnosticsLogger(
    private val maxEntries: Int = 250
) {
    private val lock = Any()
    private val buffer = ArrayDeque<DiagnosticLogEntry>(maxEntries)
    private val timeFormat = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    private val isoFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US)
    private val json = Json { prettyPrint = true }

    private val _entries = MutableStateFlow<List<DiagnosticLogEntry>>(emptyList())
    val entries: StateFlow<List<DiagnosticLogEntry>> = _entries.asStateFlow()

    fun logInfo(
        method: String,
        target: String,
        status: String,
        latencyMs: Long,
        summary: String
    ) = append(DiagnosticLevel.INFO, method, target, status, latencyMs, summary, null)

    fun logWarn(
        method: String,
        target: String,
        summary: String,
        detail: String? = null
    ) = append(DiagnosticLevel.WARN, method, target, "WARN", 0L, summary, detail)

    fun logError(
        method: String,
        target: String,
        summary: String,
        detail: String? = null,
        latencyMs: Long = 0L
    ) = append(DiagnosticLevel.ERROR, method, target, "ERR", latencyMs, summary, detail)

    fun clear() {
        synchronized(lock) {
            buffer.clear()
            _entries.value = emptyList()
        }
    }

    fun buildTextReport(
        activeDevice: RokuDevice?,
        savedCount: Int,
        preferences: RemotePreferences
    ): String {
        val snapshot = _entries.value
        val errors = snapshot.count { it.level == DiagnosticLevel.ERROR }
        val warnings = snapshot.count { it.level == DiagnosticLevel.WARN }

        return buildString {
            appendLine("RokuCompose Diagnostics Report")
            appendLine("Generated: \${isoFormat.format(Date())}")
            appendLine(
                "Active Device: " + (activeDevice?.let {
                    "\${it.displayName} (\${it.modelName}) @ \${it.ip}:\${it.port} [OS \${it.softwareVersion}, \${it.powerMode}]"
                } ?: "None")
            )
            appendLine("Saved Devices: \$savedCount")
            appendLine(
                "Preferences: autoReconnect=\${preferences.autoReconnect}, autoScanOnLaunch=\${preferences.autoScanOnLaunch}, hapticsEnabled=\${preferences.hapticsEnabled}"
            )
            appendLine("Log Summary: \${snapshot.size} total, \$errors errors, \$warnings warnings")
            appendLine()
            appendLine("--- Event Log (newest first) ---")
            if (snapshot.isEmpty()) {
                appendLine("(no log entries captured)")
            } else {
                snapshot.forEach { entry ->
                    appendLine(
                        "[\${entry.timestamp}] [\${entry.level}] \${entry.method} \${entry.target} -> \${entry.status} (\${entry.latencyMs}ms) | \${entry.summary}"
                    )
                    if (!entry.detail.isNullOrBlank()) {
                        appendLine("    detail: \${entry.detail}")
                    }
                }
            }
        }
    }

    fun buildJsonReport(): String = json.encodeToString(_entries.value)

    private fun append(
        level: DiagnosticLevel,
        method: String,
        target: String,
        status: String,
        latencyMs: Long,
        summary: String,
        detail: String?
    ) {
        synchronized(lock) {
            if (buffer.size >= maxEntries) {
                buffer.removeLast()
            }
            buffer.addFirst(
                DiagnosticLogEntry(
                    timestamp = timeFormat.format(Date()),
                    level = level,
                    method = method,
                    target = target,
                    status = status,
                    latencyMs = latencyMs,
                    summary = summary,
                    detail = detail
                )
            )
            _entries.value = buffer.toList()
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/DiagnosticsSheet.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Modal bottom sheet to filter error logs, copy to clipboard, share via Intent, or save to a TXT file with SAF.',
    content: `package com.rokucompose.remote.ui.components

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.SaveAlt
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rokucompose.remote.data.logging.DiagnosticLevel
import com.rokucompose.remote.data.logging.DiagnosticLogEntry
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.ObsidianCanvas
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.StatusAmber
import com.rokucompose.remote.ui.theme.StatusEmerald
import com.rokucompose.remote.ui.theme.StatusRose
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiagnosticsSheet(
    logs: List<DiagnosticLogEntry>,
    buildReport: () -> String,
    onClear: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var errorsOnly by remember { mutableStateOf(false) }
    var statusNotice by remember { mutableStateOf<String?>(null) }

    val saveFileLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/plain")
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { stream ->
                    stream.write(buildReport().toByteArray(Charsets.UTF_8))
                }
            }.onSuccess {
                statusNotice = "Saved diagnostics report"
            }.onFailure {
                statusNotice = "Could not save file: \${it.localizedMessage}"
            }
        }
    }

    val displayed = if (errorsOnly) {
        logs.filter { it.level != DiagnosticLevel.INFO }
    } else {
        logs
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = SlateSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Diagnostics & error logs", color = TextPrimary, fontSize = 16.sp)
                    Text(
                        "\${logs.size} events · \${logs.count { it.level == DiagnosticLevel.ERROR }} errors",
                        color = TextSecondary,
                        fontSize = 12.sp
                    )
                }
                IconButton(onClick = onClear) {
                    Icon(Icons.Rounded.DeleteOutline, contentDescription = "Clear logs", tint = TextSecondary)
                }
            }

            Spacer(Modifier.height(10.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = !errorsOnly,
                    onClick = { errorsOnly = false },
                    label = { Text("All") }
                )
                FilterChip(
                    selected = errorsOnly,
                    onClick = { errorsOnly = true },
                    label = { Text("Errors & Warnings") }
                )
            }

            Spacer(Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        clipboard.setText(AnnotatedString(buildReport()))
                        statusNotice = "Copied report to clipboard"
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null)
                    Text(" Copy")
                }
                Button(
                    onClick = {
                        saveFileLauncher.launch("rokucompose-diagnostics.txt")
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RokuViolet),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.SaveAlt, contentDescription = null)
                    Text(" Save", color = Color.White)
                }
                OutlinedButton(
                    onClick = {
                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_SUBJECT, "RokuCompose Diagnostics")
                            putExtra(Intent.EXTRA_TEXT, buildReport())
                        }
                        context.startActivity(Intent.createChooser(shareIntent, "Share diagnostics"))
                    }
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = "Share diagnostics")
                }
            }

            if (statusNotice != null) {
                Spacer(Modifier.height(6.dp))
                Text(statusNotice!!, color = StatusEmerald, fontSize = 12.sp)
            }

            Spacer(Modifier.height(12.dp))

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(280.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (displayed.isEmpty()) {
                    item {
                        Text(
                            text = if (errorsOnly) "No errors or warnings recorded." else "No log entries yet.",
                            color = TextSecondary,
                            modifier = Modifier.padding(vertical = 20.dp)
                        )
                    }
                } else {
                    items(displayed, key = { it.id }) { entry ->
                        val accent = when (entry.level) {
                            DiagnosticLevel.ERROR -> StatusRose
                            DiagnosticLevel.WARN -> StatusAmber
                            DiagnosticLevel.INFO -> StatusEmerald
                        }
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(ObsidianCanvas)
                                .border(1.dp, HairlineBorder, RoundedCornerShape(12.dp))
                                .padding(10.dp)
                        ) {
                            Text(
                                text = "\${entry.timestamp} · \${entry.level} · \${entry.method} \${entry.status}",
                                color = accent,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                text = entry.target,
                                color = TextPrimary,
                                fontSize = 12.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(entry.summary, color = TextSecondary, fontSize = 12.sp)
                            if (!entry.detail.isNullOrBlank()) {
                                Text(entry.detail, color = StatusRose, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}
`,
  },
];

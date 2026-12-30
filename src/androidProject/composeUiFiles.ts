import type { ProjectFile } from '../utils/rokuEcp';

export const COMPOSE_UI_FILES: ProjectFile[] = [
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/DpadControl.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Tactile circular D-Pad supporting press-and-hold keydown/repeat/keyup and haptic feedback.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.SlateSurfaceElevated
import com.rokucompose.remote.ui.theme.TextPrimary

@Composable
fun DpadControl(
    onKeyPress: (String) -> Unit,
    onKeyHoldStart: (String) -> Unit,
    onKeyHoldStop: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val haptics = LocalHapticFeedback.current
    var activeDirection by remember { mutableStateOf<String?>(null) }

    Box(
        modifier = modifier
            .size(236.dp)
            .clip(CircleShape)
            .background(SlateSurface)
            .border(1.dp, HairlineBorder, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        DpadDirectionButton(
            key = "Up",
            icon = Icons.Rounded.KeyboardArrowUp,
            contentDescription = "Up",
            isPressed = activeDirection == "Up",
            modifier = Modifier.align(Alignment.TopCenter),
            onPressStart = {
                activeDirection = "Up"
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onKeyHoldStart("Up")
            },
            onPressEnd = {
                activeDirection = null
                onKeyHoldStop("Up")
            }
        )

        DpadDirectionButton(
            key = "Down",
            icon = Icons.Rounded.KeyboardArrowDown,
            contentDescription = "Down",
            isPressed = activeDirection == "Down",
            modifier = Modifier.align(Alignment.BottomCenter),
            onPressStart = {
                activeDirection = "Down"
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onKeyHoldStart("Down")
            },
            onPressEnd = {
                activeDirection = null
                onKeyHoldStop("Down")
            }
        )

        DpadDirectionButton(
            key = "Left",
            icon = Icons.Rounded.KeyboardArrowLeft,
            contentDescription = "Left",
            isPressed = activeDirection == "Left",
            modifier = Modifier.align(Alignment.CenterStart),
            onPressStart = {
                activeDirection = "Left"
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onKeyHoldStart("Left")
            },
            onPressEnd = {
                activeDirection = null
                onKeyHoldStop("Left")
            }
        )

        DpadDirectionButton(
            key = "Right",
            icon = Icons.Rounded.KeyboardArrowRight,
            contentDescription = "Right",
            isPressed = activeDirection == "Right",
            modifier = Modifier.align(Alignment.CenterEnd),
            onPressStart = {
                activeDirection = "Right"
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onKeyHoldStart("Right")
            },
            onPressEnd = {
                activeDirection = null
                onKeyHoldStop("Right")
            }
        )

        Box(
            modifier = Modifier
                .size(84.dp)
                .clip(CircleShape)
                .background(if (activeDirection == "Select") RokuViolet else SlateSurfaceElevated)
                .border(1.dp, HairlineBorder, CircleShape)
                .pointerInput(Unit) {
                    detectTapGestures(
                        onPress = {
                            activeDirection = "Select"
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            tryAwaitRelease()
                            activeDirection = null
                        },
                        onTap = { onKeyPress("Select") }
                    )
                },
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "OK",
                color = if (activeDirection == "Select") Color.White else TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.8.sp
            )
        }
    }
}

@Composable
private fun DpadDirectionButton(
    key: String,
    icon: ImageVector,
    contentDescription: String,
    isPressed: Boolean,
    modifier: Modifier = Modifier,
    onPressStart: () -> Unit,
    onPressEnd: () -> Unit
) {
    Box(
        modifier = modifier
            .size(72.dp)
            .clip(CircleShape)
            .background(if (isPressed) RokuViolet.copy(alpha = 0.25f) else Color.Transparent)
            .pointerInput(key) {
                detectTapGestures(
                    onPress = {
                        onPressStart()
                        try {
                            awaitRelease()
                        } finally {
                            onPressEnd()
                        }
                    }
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = if (isPressed) Color.White else TextPrimary,
            modifier = Modifier.size(34.dp)
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/TouchpadControl.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Gesture touchpad converting directional swipes into Up/Down/Left/Right and taps into Select.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Swipe
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary
import kotlin.math.abs

@Composable
fun TouchpadControl(
    onDirectionKey: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val haptics = LocalHapticFeedback.current
    var dragX by remember { mutableFloatStateOf(0f) }
    var dragY by remember { mutableFloatStateOf(0f) }
    var lastGestureLabel by remember { mutableStateOf("Swipe to navigate · Tap for OK") }
    val swipeThresholdPx = 72f

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(236.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(SlateSurface)
            .border(1.dp, HairlineBorder, RoundedCornerShape(24.dp))
            .pointerInput(Unit) {
                detectTapGestures(
                    onTap = {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        lastGestureLabel = "Sent Select"
                        onDirectionKey("Select")
                    }
                )
            }
            .pointerInput(Unit) {
                detectDragGestures(
                    onDragStart = {
                        dragX = 0f
                        dragY = 0f
                    },
                    onDrag = { change, dragAmount ->
                        change.consume()
                        dragX += dragAmount.x
                        dragY += dragAmount.y

                        if (abs(dragX) >= swipeThresholdPx || abs(dragY) >= swipeThresholdPx) {
                            val key = if (abs(dragX) >= abs(dragY)) {
                                if (dragX > 0) "Right" else "Left"
                            } else {
                                if (dragY > 0) "Down" else "Up"
                            }
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            lastGestureLabel = "Sent \$key"
                            onDirectionKey(key)
                            dragX = 0f
                            dragY = 0f
                        }
                    }
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.Swipe,
                contentDescription = null,
                tint = RokuViolet,
                modifier = Modifier.size(34.dp)
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = "Touchpad Mode",
                color = TextPrimary,
                fontSize = 15.sp
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = lastGestureLabel,
                color = TextSecondary,
                fontSize = 12.sp
            )
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/KeyboardInputDialog.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Real-time keyboard modal streaming Lit_<encoded> characters, Backspace, and Enter to Roku.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.rounded.KeyboardReturn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@Composable
fun KeyboardInputDialog(
    text: String,
    onTextChange: (String) -> Unit,
    onBackspace: () -> Unit,
    onEnter: () -> Unit,
    onDismiss: () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val focusRequester = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = SlateSurface,
        title = { Text("Keyboard input", color = TextPrimary) },
        text = {
            Column {
                Text(
                    text = "Characters stream immediately to the active search field on your Roku.",
                    color = TextSecondary
                )
                Spacer(Modifier.height(14.dp))
                OutlinedTextField(
                    value = text,
                    onValueChange = onTextChange,
                    modifier = Modifier
                        .fillMaxWidth()
                        .focusRequester(focusRequester),
                    placeholder = { Text("Type movie, show, or channel...") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        onEnter()
                    })
                )
                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onBackspace()
                        },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.Backspace,
                            contentDescription = "Backspace"
                        )
                        Text("  Backspace")
                    }
                    Button(
                        onClick = {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            onEnter()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = RokuViolet),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.KeyboardReturn,
                            contentDescription = "Enter"
                        )
                        Text("  Enter")
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Done", color = TextPrimary)
            }
        }
    )
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/DeviceSwitcherSheet.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Modal bottom sheet managing saved devices (rename, star default, remove), SSDP discovery, manual IP fallback, and QoL switches.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.rokucompose.remote.data.model.RokuDevice
import com.rokucompose.remote.data.model.RokuRemoteUiState
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.StatusRose
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DeviceSwitcherSheet(
    state: RokuRemoteUiState,
    onDismiss: () -> Unit,
    onScan: () -> Unit,
    onSelectDevice: (RokuDevice) -> Unit,
    onSaveDevice: (RokuDevice) -> Unit,
    onRenameDevice: (String, String) -> Unit,
    onSetDefaultDevice: (String) -> Unit,
    onRemoveSaved: (String) -> Unit,
    onToggleAutoReconnect: (Boolean) -> Unit,
    onManualIpChange: (String) -> Unit,
    onConnectManualIp: () -> Unit
) {
    var editingDevice by remember { mutableStateOf<RokuDevice?>(null) }
    var renameDraft by remember { mutableStateOf("") }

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
                Text("Roku devices", color = TextPrimary)
                TextButton(onClick = onScan, enabled = !state.isScanning) {
                    if (state.isScanning) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = RokuViolet
                        )
                    } else {
                        Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                    }
                    Spacer(Modifier.width(6.dp))
                    Text(if (state.isScanning) "Scanning..." else "Scan Wi-Fi")
                }
            }

            Spacer(Modifier.height(6.dp))

            val unsavedDiscovered = state.discoveredDevices.filter { discovered ->
                state.savedDevices.none { it.id == discovered.id || it.ip == discovered.ip }
            }

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(250.dp)
            ) {
                if (state.savedDevices.isNotEmpty()) {
                    item {
                        Text("Saved TVs & players", color = TextSecondary, modifier = Modifier.padding(vertical = 4.dp))
                    }
                    items(state.savedDevices, key = { "saved_\${it.id}" }) { device ->
                        val isActive = device.id == state.activeDevice?.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onSelectDevice(device) }
                                .padding(vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Tv,
                                contentDescription = null,
                                tint = if (isActive) RokuViolet else TextSecondary
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(device.displayName, color = TextPrimary)
                                Text(
                                    text = "\${device.modelName} · \${device.ip}",
                                    color = TextSecondary
                                )
                            }
                            IconButton(onClick = { onSetDefaultDevice(device.id) }) {
                                Icon(
                                    imageVector = if (device.isDefault) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                    contentDescription = "Set default startup device",
                                    tint = if (device.isDefault) RokuViolet else TextSecondary
                                )
                            }
                            IconButton(onClick = {
                                editingDevice = device
                                renameDraft = device.displayName
                            }) {
                                Icon(
                                    imageVector = Icons.Rounded.Edit,
                                    contentDescription = "Rename device",
                                    tint = TextSecondary
                                )
                            }
                            if (isActive) {
                                Icon(Icons.Rounded.Check, contentDescription = "Active", tint = RokuViolet)
                            } else {
                                IconButton(onClick = { onRemoveSaved(device.id) }) {
                                    Icon(
                                        imageVector = Icons.Rounded.DeleteOutline,
                                        contentDescription = "Remove saved device",
                                        tint = TextSecondary
                                    )
                                }
                            }
                        }
                        HorizontalDivider(color = HairlineBorder)
                    }
                }

                if (unsavedDiscovered.isNotEmpty()) {
                    item {
                        Text(
                            "Discovered on Wi-Fi",
                            color = TextSecondary,
                            modifier = Modifier.padding(top = 12.dp, bottom = 4.dp)
                        )
                    }
                    items(unsavedDiscovered, key = { "disc_\${it.id}" }) { device ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onSelectDevice(device) }
                                .padding(vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Rounded.Tv, contentDescription = null, tint = TextSecondary)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(device.friendlyName, color = TextPrimary)
                                Text("\${device.modelName} · \${device.ip}", color = TextSecondary)
                            }
                            IconButton(onClick = { onSaveDevice(device) }) {
                                Icon(
                                    imageVector = Icons.Rounded.BookmarkAdd,
                                    contentDescription = "Save device",
                                    tint = RokuViolet
                                )
                            }
                        }
                        HorizontalDivider(color = HairlineBorder)
                    }
                }
            }

            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Auto-reconnect", color = TextPrimary)
                    Text("Retry automatically with backoff on drop", color = TextSecondary)
                }
                Switch(
                    checked = state.preferences.autoReconnect,
                    onCheckedChange = onToggleAutoReconnect
                )
            }

            Spacer(Modifier.height(12.dp))
            Text("Connect by IP address", color = TextPrimary)
            Spacer(Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = state.manualIpInput,
                    onValueChange = onManualIpChange,
                    placeholder = { Text("192.168.1.42") },
                    singleLine = true,
                    isError = state.manualIpError != null,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = onConnectManualIp,
                    enabled = !state.isConnectingManualIp,
                    colors = ButtonDefaults.buttonColors(containerColor = RokuViolet)
                ) {
                    Text(if (state.isConnectingManualIp) "..." else "Connect", color = Color.White)
                }
            }

            if (state.manualIpError != null) {
                Spacer(Modifier.height(6.dp))
                Text(state.manualIpError, color = StatusRose)
            }
        }
    }

    editingDevice?.let { target ->
        AlertDialog(
            onDismissRequest = { editingDevice = null },
            containerColor = SlateSurface,
            title = { Text("Rename device", color = TextPrimary) },
            text = {
                OutlinedTextField(
                    value = renameDraft,
                    onValueChange = { renameDraft = it },
                    singleLine = true,
                    label = { Text("Custom nickname") },
                    placeholder = { Text(target.friendlyName) }
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onRenameDevice(target.id, renameDraft)
                        editingDevice = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RokuViolet)
                ) {
                    Text("Save", color = Color.White)
                }
            },
            dismissButton = {
                TextButton(onClick = { editingDevice = null }) {
                    Text("Cancel", color = TextSecondary)
                }
            }
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/components/InputSwitcherSheet.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Bottom sheet for Roku TV Tuner, HDMI 1–4, and AV1 input switching.',
    content: `package com.rokucompose.remote.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Input
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import com.rokucompose.remote.data.model.RokuTvInput
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InputSwitcherSheet(
    onSelectInput: (RokuTvInput) -> Unit,
    onDismiss: () -> Unit
) {
    val haptics = LocalHapticFeedback.current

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
            Text("Switch TV input", color = TextPrimary)
            Spacer(Modifier.height(10.dp))

            RokuTvInput.entries.forEach { input ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            onSelectInput(input)
                        }
                        .padding(vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Input,
                        contentDescription = null,
                        tint = RokuViolet
                    )
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(input.label, color = TextPrimary)
                        Text(input.description, color = TextSecondary)
                    }
                }
                HorizontalDivider(color = HairlineBorder)
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/screens/RemoteScreen.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Primary remote control screen with power, navigation, D-Pad/touchpad toggle, playback, volume, inputs, and retry banner.',
    content: `package com.rokucompose.remote.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.VolumeDown
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.FastRewind
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Input
import androidx.compose.material.icons.rounded.Keyboard
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.StarOutline
import androidx.compose.material.icons.rounded.Swipe
import androidx.compose.material.icons.rounded.TouchApp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.rokucompose.remote.data.model.RokuError
import com.rokucompose.remote.data.model.RokuRemoteUiState
import com.rokucompose.remote.ui.components.DpadControl
import com.rokucompose.remote.ui.components.TouchpadControl
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.SlateSurfaceElevated
import com.rokucompose.remote.ui.theme.StatusAmber
import com.rokucompose.remote.ui.theme.StatusRose
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@Composable
fun RemoteScreen(
    state: RokuRemoteUiState,
    modifier: Modifier = Modifier,
    onKeyPress: (String) -> Unit,
    onKeyHoldStart: (String) -> Unit,
    onKeyHoldStop: (String) -> Unit,
    onPowerToggle: () -> Unit,
    onToggleTouchpad: () -> Unit,
    onOpenKeyboard: () -> Unit,
    onOpenInputs: () -> Unit,
    onRetry: () -> Unit
) {
    val haptics = LocalHapticFeedback.current

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (state.activeError != null) {
            ErrorRetryCard(
                error = state.activeError,
                onRetry = onRetry
            )
            Spacer(Modifier.height(16.dp))
        }

        // Top utility row: Input switcher (TVs) + Power
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            RemoteCircleButton(
                icon = Icons.Rounded.Input,
                contentDescription = "TV Inputs",
                enabled = true,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onOpenInputs()
                }
            )

            RemoteCircleButton(
                icon = Icons.Rounded.PowerSettingsNew,
                contentDescription = "Power",
                tint = if (state.isPoweredOn) StatusRose else TextSecondary,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    onPowerToggle()
                }
            )
        }

        Spacer(Modifier.height(20.dp))

        // Back / Home / Info row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            RemotePillAction(
                icon = Icons.AutoMirrored.Rounded.ArrowBack,
                label = "Back",
                modifier = Modifier.weight(1f),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("Back")
                }
            )
            RemotePillAction(
                icon = Icons.Rounded.Home,
                label = "Home",
                modifier = Modifier.weight(1f),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("Home")
                }
            )
        }

        Spacer(Modifier.height(24.dp))

        // D-Pad or Touchpad Gesture surface
        if (state.touchpadMode) {
            TouchpadControl(onDirectionKey = onKeyPress)
        } else {
            DpadControl(
                onKeyPress = onKeyPress,
                onKeyHoldStart = onKeyHoldStart,
                onKeyHoldStop = onKeyHoldStop
            )
        }

        Spacer(Modifier.height(24.dp))

        // Replay, Keyboard, Touchpad, Info (*)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            RemoteCircleButton(
                icon = Icons.Rounded.Replay,
                contentDescription = "Instant Replay",
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("InstantReplay")
                }
            )
            RemoteCircleButton(
                icon = Icons.Rounded.Keyboard,
                contentDescription = "Keyboard",
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onOpenKeyboard()
                }
            )
            RemoteCircleButton(
                icon = if (state.touchpadMode) Icons.Rounded.TouchApp else Icons.Rounded.Swipe,
                contentDescription = "Toggle touchpad mode",
                tint = if (state.touchpadMode) Color.White else TextPrimary,
                containerColor = if (state.touchpadMode) RokuViolet else SlateSurfaceElevated,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onToggleTouchpad()
                }
            )
            RemoteCircleButton(
                icon = Icons.Rounded.StarOutline,
                contentDescription = "Info options",
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("Info")
                }
            )
        }

        Spacer(Modifier.height(22.dp))

        // Playback controls: Rev, Play/Pause, Fwd
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .background(SlateSurface)
                .border(1.dp, HairlineBorder, RoundedCornerShape(18.dp))
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            RemoteCircleButton(
                icon = Icons.Rounded.FastRewind,
                contentDescription = "Rewind",
                containerColor = Color.Transparent,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("Rev")
                }
            )
            RemoteCircleButton(
                icon = Icons.Rounded.PlayArrow,
                contentDescription = "Play or Pause",
                containerColor = RokuViolet,
                tint = Color.White,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    onKeyPress("Play")
                }
            )
            RemoteCircleButton(
                icon = Icons.Rounded.FastForward,
                contentDescription = "Fast forward",
                containerColor = Color.Transparent,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("Fwd")
                }
            )
        }

        Spacer(Modifier.height(16.dp))

        // Volume row: Mute, Vol Down, Vol Up
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            RemotePillAction(
                icon = Icons.AutoMirrored.Rounded.VolumeOff,
                label = if (state.isMuted) "Muted" else "Mute",
                modifier = Modifier.weight(1f),
                active = state.isMuted,
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("VolumeMute")
                }
            )
            RemotePillAction(
                icon = Icons.AutoMirrored.Rounded.VolumeDown,
                label = "Vol −",
                modifier = Modifier.weight(1f),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("VolumeDown")
                }
            )
            RemotePillAction(
                icon = Icons.AutoMirrored.Rounded.VolumeUp,
                label = "Vol +",
                modifier = Modifier.weight(1f),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onKeyPress("VolumeUp")
                }
            )
        }
    }
}

@Composable
private fun RemoteCircleButton(
    icon: ImageVector,
    contentDescription: String,
    tint: Color = TextPrimary,
    containerColor: Color = SlateSurfaceElevated,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .size(54.dp)
            .clip(CircleShape)
            .clickable(enabled = enabled, onClick = onClick),
        shape = CircleShape,
        color = containerColor
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = tint,
            modifier = Modifier.padding(14.dp)
        )
    }
}

@Composable
private fun RemotePillAction(
    icon: ImageVector,
    label: String,
    modifier: Modifier = Modifier,
    active: Boolean = false,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier
            .height(50.dp)
            .clip(RoundedCornerShape(14.dp))
            .border(1.dp, HairlineBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        color = if (active) RokuViolet else SlateSurfaceElevated
    ) {
        Row(
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (active) Color.White else TextPrimary,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.size(6.dp))
            Text(
                text = label,
                color = if (active) Color.White else TextPrimary,
                fontSize = 13.sp
            )
        }
    }
}

@Composable
fun ErrorRetryCard(
    error: RokuError,
    onRetry: () -> Unit
) {
    val accent = when (error) {
        is RokuError.DeviceSleeping -> StatusAmber
        else -> StatusRose
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(SlateSurface)
            .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
            .padding(14.dp)
    ) {
        Text(error.title, color = accent, fontSize = 14.sp)
        Spacer(Modifier.height(4.dp))
        Text(error.message, color = TextSecondary, fontSize = 12.sp)
        Spacer(Modifier.height(10.dp))
        Button(
            onClick = onRetry,
            colors = ButtonDefaults.buttonColors(containerColor = RokuViolet),
            modifier = Modifier.height(38.dp)
        ) {
            Text("Retry connection", color = Color.White, fontSize = 13.sp)
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/rokucompose/remote/ui/screens/AppsScreen.kt',
    group: 'Compose UI',
    language: 'kotlin',
    description: 'Searchable Roku channel grid loading icons from /query/icon/<id> with Coil and launching via /launch/<id>.',
    content: `package com.rokucompose.remote.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.rokucompose.remote.data.model.RokuApp
import com.rokucompose.remote.data.model.RokuRemoteUiState
import com.rokucompose.remote.ui.theme.HairlineBorder
import com.rokucompose.remote.ui.theme.RokuViolet
import com.rokucompose.remote.ui.theme.SlateSurface
import com.rokucompose.remote.ui.theme.TextPrimary
import com.rokucompose.remote.ui.theme.TextSecondary

@Composable
fun AppsScreen(
    state: RokuRemoteUiState,
    modifier: Modifier = Modifier,
    onSearchChange: (String) -> Unit,
    onAppClick: (RokuApp) -> Unit,
    onRefresh: () -> Unit,
    onRetry: () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val baseUrl = state.activeDevice?.baseUrl.orEmpty()

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 8.dp)
    ) {
        if (state.activeError != null) {
            ErrorRetryCard(error = state.activeError, onRetry = onRetry)
            Spacer(Modifier.height(12.dp))
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = state.appSearchQuery,
                onValueChange = onSearchChange,
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                placeholder = { Text("Search installed channels") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            IconButton(onClick = onRefresh) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Refresh channels", tint = TextPrimary)
            }
        }

        Spacer(Modifier.height(14.dp))

        when {
            state.isLoadingApps -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = RokuViolet)
                }
            }

            state.filteredApps.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (state.apps.isEmpty()) {
                            "No channels loaded yet. Tap refresh to query /query/apps."
                        } else {
                            "No channels match \"\${state.appSearchQuery}\"."
                        },
                        color = TextSecondary
                    )
                }
            }

            else -> {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(3),
                    contentPadding = PaddingValues(bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(state.filteredApps, key = { it.id }) { app ->
                        Column(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(SlateSurface)
                                .border(1.dp, HairlineBorder, RoundedCornerShape(14.dp))
                                .clickable {
                                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                    onAppClick(app)
                                }
                                .padding(8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            AsyncImage(
                                model = app.iconUrl(baseUrl),
                                contentDescription = app.name,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(16f / 11f)
                                    .clip(RoundedCornerShape(10.dp))
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = app.name,
                                color = TextPrimary,
                                fontSize = 12.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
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

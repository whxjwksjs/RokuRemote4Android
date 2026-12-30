import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Link2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  WifiOff,
  Moon,
  AlertTriangle,
} from 'lucide-react';
import { ANDROID_PROJECT_FILES, PROJECT_ROOT_NAME } from './androidProject';
import { PhoneRemote } from './components/PhoneRemote';
import {
  DeviceSwitcherOverlay,
  InputSwitcherOverlay,
  KeyboardOverlay,
  LinkDisplayTvOverlay,
} from './components/RemoteSheets';
import { CodeExplorer } from './components/CodeExplorer';
import { EcpConsole } from './components/EcpConsole';
import {
  DEFAULT_REMOTE_PREFERENCES,
  INITIAL_DISCOVERED_DEVICES,
  SIMULATED_ROKU_APPS,
  formatEcpTimestamp,
  formatLastConnected,
  getDeviceDisplayName,
  getReconnectDelayMs,
  linkDisplayTv,
  pickInitialActiveDevice,
  removeSavedDevice,
  renameSavedDevice,
  resolveCommandTarget,
  setDefaultSavedDevice,
  unlinkDisplayTv,
  upsertSavedDevice,
  type EcpLogEntry,
  type LinkedTvConfig,
  type RemotePreferences,
  type RokuApp,
  type RokuDevice,
  type RokuErrorKind,
} from './utils/rokuEcp';
import { buildZipArchive, downloadZipBytes } from './utils/zipBuilder';

const STORAGE_KEY = 'rokucompose_saved_devices_v1';
const PREFS_STORAGE_KEY = 'rokucompose_preferences_v1';

type WorkspaceSection = 'remote' | 'code' | 'console';

function loadInitialDevices(): RokuDevice[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RokuDevice[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to initial seeded LAN devices
  }
  return INITIAL_DISCOVERED_DEVICES;
}

function loadInitialPreferences(): RemotePreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RemotePreferences>;
      return { ...DEFAULT_REMOTE_PREFERENCES, ...parsed };
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_REMOTE_PREFERENCES;
}

export default function App() {
  const [section, setSection] = useState<WorkspaceSection>('remote');
  const [devices, setDevices] = useState<RokuDevice[]>(loadInitialDevices);
  const [preferences, setPreferences] = useState<RemotePreferences>(loadInitialPreferences);
  const [activeDeviceId, setActiveDeviceId] = useState<string>(() => {
    const loaded = loadInitialDevices();
    return pickInitialActiveDevice(loaded)?.id ?? INITIAL_DISCOVERED_DEVICES[0].id;
  });
  const [phoneTab, setPhoneTab] = useState<'remote' | 'apps'>('remote');
  const [touchpadMode, setTouchpadMode] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [inputsOpen, setInputsOpen] = useState(false);
  const [linkTvOpen, setLinkTvOpen] = useState(false);
  const [linkTargetDeviceId, setLinkTargetDeviceId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isRefreshingApps, setIsRefreshingApps] = useState(false);
  const [errorKind, setErrorKind] = useState<RokuErrorKind | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [removedUndo, setRemovedUndo] = useState<{ device: RokuDevice; previousList: RokuDevice[] } | null>(null);
  const [lastLaunchedToast, setLastLaunchedToast] = useState<string | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState(
    'app/src/main/java/com/rokucompose/remote/data/network/RokuEcpClient.kt'
  );
  const [tvSearchBuffer, setTvSearchBuffer] = useState('');
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  const [logs, setLogs] = useState<EcpLogEntry[]>(() => [
    {
      id: 'boot-ssdp',
      timestamp: formatEcpTimestamp(new Date()),
      method: 'UDP',
      url: '239.255.255.250:1900 (ST: roku:ecp)',
      status: 'SENT',
      latencyMs: 14,
      summary: 'Multicast SSDP M-SEARCH discovered 3 Roku devices on subnet 192.168.1.0/24',
      responsePreview: 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: roku:ecp',
    },
    {
      id: 'boot-info',
      timestamp: formatEcpTimestamp(new Date()),
      method: 'GET',
      url: 'http://192.168.1.42:8060/query/device-info',
      status: 200,
      latencyMs: 28,
      summary: 'Loaded device-info XML for Living Room TCL 65"',
      responsePreview:
        '<device-info>\n  <user-device-name>Living Room TCL 65"</user-device-name>\n  <model-name>TCL 65Q750G Roku TV</model-name>\n  <is-tv>true</is-tv>\n  <power-mode>PowerOn</power-mode>\n</device-info>',
    },
  ]);

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const activeDevice = devices.find((d) => d.id === activeDeviceId) ?? pickInitialActiveDevice(devices);
  const savedDevices = devices.filter((d) => d.isSaved);
  const availableRokuTvs = devices.filter((d) => d.isTv);
  const linkTargetDevice =
    devices.find((d) => d.id === linkTargetDeviceId) ?? (activeDevice && !activeDevice.isTv ? activeDevice : null);
  const activeDisplayName = activeDevice ? getDeviceDisplayName(activeDevice) : 'No device selected';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
    } catch {
      // Ignore quota failures
    }
  }, [devices]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore quota failures
    }
  }, [preferences]);

  const appendLog = useCallback((entry: Omit<EcpLogEntry, 'id' | 'timestamp'>) => {
    const newEntry: EcpLogEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: formatEcpTimestamp(new Date()),
    };
    setLogs((prev) => [newEntry, ...prev].slice(0, 80));
  }, []);

  const showToast = useCallback((msg: string) => {
    setLastLaunchedToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLastLaunchedToast(null), 2200);
  }, []);

  const updateActiveDevice = useCallback(
    (updater: (d: RokuDevice) => RokuDevice) => {
      setDevices((prev) => prev.map((d) => (d.id === activeDeviceId ? updater(d) : d)));
    },
    [activeDeviceId]
  );

  const sendKey = useCallback(
    (key: string, action: 'keypress' | 'keydown' | 'keyup' = 'keypress') => {
      if (!activeDevice) return;
      const target = resolveCommandTarget(activeDevice, key, action);

      if (errorKind === 'wifi_disconnected' || errorKind === 'unreachable_ip') {
        appendLog({
          method: 'POST',
          url: target.url,
          status: 'ERR',
          level: 'ERROR',
          latencyMs: errorKind === 'wifi_disconnected' ? 1 : 2500,
          summary:
            errorKind === 'wifi_disconnected'
              ? 'Blocked — phone is disconnected from Wi-Fi'
              : `Connection timed out reaching ${target.ip}:${target.port}`,
          errorDetail:
            errorKind === 'wifi_disconnected'
              ? 'No active TRANSPORT_WIFI capability. Reconnect phone to the same subnet as Roku.'
              : 'SocketTimeoutException after 2500ms. Verify Roku Settings > System > Advanced > Control by mobile apps is Enabled.',
        });
        return;
      }

      if (target.unlinkedWarning && (action === 'keypress' || action === 'keydown')) {
        appendLog({
          method: 'POST',
          url: target.url,
          status: 'SENT',
          level: 'WARN',
          latencyMs: 14,
          summary: `Sent ${key} to unlinked player ${target.label}`,
          errorDetail: target.unlinkedWarning,
        });
        showToast('Link a Roku TV for Power, Volume & Inputs');
        return;
      }

      if (action === 'keypress' || action === 'keydown') {
        if (key === 'VolumeUp') {
          updateActiveDevice((d) => ({ ...d, volume: Math.min(100, (d.volume ?? 30) + 2), muted: false }));
        } else if (key === 'VolumeDown') {
          updateActiveDevice((d) => ({ ...d, volume: Math.max(0, (d.volume ?? 30) - 2) }));
        } else if (key === 'VolumeMute') {
          updateActiveDevice((d) => ({ ...d, muted: !d.muted }));
        } else if (key === 'Play') {
          updateActiveDevice((d) => ({ ...d, isPlaying: !d.isPlaying }));
        } else if (key === 'Home') {
          updateActiveDevice((d) => ({ ...d, activeAppId: null, activeInput: 'Home' }));
        } else if (key === 'Backspace') {
          setTvSearchBuffer((s) => s.slice(0, -1));
        } else if (key.startsWith('Lit_')) {
          const decoded = decodeURIComponent(key.slice(4));
          setTvSearchBuffer((s) => (s + decoded).slice(-40));
        } else if (key === 'Enter') {
          showToast(tvSearchBuffer ? `Searched "${tvSearchBuffer}"` : 'Sent Enter');
          setTvSearchBuffer('');
        }
      }

      const routeNote =
        target.role === 'linked_tv'
          ? `Routed ${key} → Linked Roku TV ${target.label}`
          : `Dispatched ${action} ${key} to ${target.label}`;

      appendLog({
        method: 'POST',
        url: target.url,
        status: 200,
        latencyMs: 12 + Math.floor(Math.random() * 18),
        summary: routeNote,
      });
    },
    [activeDevice, appendLog, errorKind, showToast, tvSearchBuffer, updateActiveDevice]
  );

  // Auto-reconnect loop with capped exponential backoff
  const cancelAutoReconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    setReconnectAttempt(0);
  }, []);

  useEffect(() => {
    const shouldReconnect =
      preferences.autoReconnect &&
      activeDevice !== null &&
      (errorKind === 'wifi_disconnected' || errorKind === 'unreachable_ip');

    if (!shouldReconnect) {
      cancelAutoReconnect();
      return;
    }

    if (reconnectAttempt >= preferences.maxReconnectAttempts) {
      return;
    }

    const nextAttempt = reconnectAttempt + 1;
    const delay = getReconnectDelayMs(nextAttempt);
    setReconnectAttempt(nextAttempt);

    reconnectTimerRef.current = window.setTimeout(() => {
      if (!activeDevice) return;
      appendLog({
        method: 'GET',
        url: `http://${activeDevice.ip}:8060/query/device-info`,
        status: nextAttempt >= 2 ? 200 : 'ERR',
        level: nextAttempt >= 2 ? 'INFO' : 'WARN',
        latencyMs: nextAttempt >= 2 ? 29 : delay,
        summary:
          nextAttempt >= 2
            ? `Auto-reconnected to ${getDeviceDisplayName(activeDevice)} on attempt ${nextAttempt}`
            : `Auto-reconnect attempt ${nextAttempt} failed — retrying in ${Math.round(getReconnectDelayMs(nextAttempt + 1) / 1000)}s`,
        errorDetail:
          nextAttempt >= 2
            ? undefined
            : `ConnectException reaching ${activeDevice.ip}:8060 during exponential backoff retry #${nextAttempt}.`,
      });
      if (nextAttempt >= 2) {
        setErrorKind(null);
        setReconnectAttempt(0);
        setDevices((prev) =>
          prev.map((d) =>
            d.id === activeDevice.id ? { ...d, powerMode: 'PowerOn', lastConnectedAt: Date.now() } : d
          )
        );
        showToast(`Reconnected to ${getDeviceDisplayName(activeDevice)}`);
      }
    }, delay);

    return () => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [activeDevice, appendLog, cancelAutoReconnect, errorKind, preferences.autoReconnect, preferences.maxReconnectAttempts, reconnectAttempt, showToast]);

  // Desktop keyboard shortcuts when not typing in an input or modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (section !== 'remote' || keyboardOpen || devicesOpen || inputsOpen || linkTvOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const keyMap: Record<string, string> = {
        ArrowUp: 'Up',
        ArrowDown: 'Down',
        ArrowLeft: 'Left',
        ArrowRight: 'Right',
        Enter: 'Select',
        Escape: 'Back',
        ' ': 'Play',
        m: 'VolumeMute',
        M: 'VolumeMute',
        h: 'Home',
        H: 'Home',
      };
      const ecpKey = keyMap[e.key];
      if (ecpKey) {
        e.preventDefault();
        sendKey(ecpKey, 'keypress');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [devicesOpen, inputsOpen, keyboardOpen, linkTvOpen, section, sendKey]);

  const handleKeyHoldStart = useCallback(
    (key: string) => {
      sendKey(key, 'keydown');
      if (holdTimeoutRef.current) window.clearTimeout(holdTimeoutRef.current);
      if (holdIntervalRef.current) window.clearInterval(holdIntervalRef.current);
      holdTimeoutRef.current = window.setTimeout(() => {
        holdIntervalRef.current = window.setInterval(() => {
          sendKey(key, 'keypress');
        }, 160);
      }, 360);
    },
    [sendKey]
  );

  const handleKeyHoldStop = useCallback(
    (key: string) => {
      if (holdTimeoutRef.current) {
        window.clearTimeout(holdTimeoutRef.current);
        holdTimeoutRef.current = null;
      }
      if (holdIntervalRef.current) {
        window.clearInterval(holdIntervalRef.current);
        holdIntervalRef.current = null;
      }
      sendKey(key, 'keyup');
    },
    [sendKey]
  );

  useEffect(() => {
    return () => {
      if (holdTimeoutRef.current) window.clearTimeout(holdTimeoutRef.current);
      if (holdIntervalRef.current) window.clearInterval(holdIntervalRef.current);
    };
  }, []);

  const handlePowerToggle = () => {
    if (!activeDevice) return;
    const currentlyOn = activeDevice.powerMode !== 'Standby';
    const nextPower = currentlyOn ? 'Standby' : 'PowerOn';
    const key = activeDevice.isTv || activeDevice.linkedTv ? (currentlyOn ? 'PowerOff' : 'PowerOn') : 'Power';
    const target = resolveCommandTarget(activeDevice, key, 'keypress');

    if (target.unlinkedWarning) {
      appendLog({
        method: 'POST',
        url: target.url,
        status: 'SENT',
        level: 'WARN',
        latencyMs: 16,
        summary: `Power pressed on unlinked player ${target.label}`,
        errorDetail: target.unlinkedWarning,
      });
      showToast('Link a Roku TV to power your screen on/off');
      setLinkTargetDeviceId(activeDevice.id);
      setLinkTvOpen(true);
      return;
    }

    updateActiveDevice((d) => ({ ...d, powerMode: nextPower }));
    setErrorKind(currentlyOn ? 'device_sleeping' : null);
    appendLog({
      method: 'POST',
      url: target.url,
      status: 200,
      latencyMs: 24,
      summary:
        target.role === 'linked_tv'
          ? `${currentlyOn ? 'Turned off' : 'Woke'} Linked Roku TV ${target.label} for ${getDeviceDisplayName(activeDevice)}`
          : currentlyOn
          ? `Put ${getDeviceDisplayName(activeDevice)} into standby`
          : `Woke ${getDeviceDisplayName(activeDevice)}`,
    });

    // If waking a player with a linked Roku TV & auto-switch enabled, switch TV to the Roku's HDMI port
    if (!currentlyOn && activeDevice.linkedTv?.switchInputOnWake && activeDevice.linkedTv.stickHdmiPort) {
      const hdmiKey = `InputHDMI${activeDevice.linkedTv.stickHdmiPort}`;
      const hdmiTarget = resolveCommandTarget(activeDevice, hdmiKey, 'keypress');
      appendLog({
        method: 'POST',
        url: hdmiTarget.url,
        status: 200,
        latencyMs: 31,
        summary: `Auto-switched ${activeDevice.linkedTv.label} to HDMI ${activeDevice.linkedTv.stickHdmiPort} for ${getDeviceDisplayName(activeDevice)}`,
      });
      showToast(`Woke ${activeDevice.linkedTv.label} → HDMI ${activeDevice.linkedTv.stickHdmiPort}`);
    }
  };

  const handleSaveLinkedTv = (primaryDeviceId: string, config: LinkedTvConfig) => {
    setDevices((prev) => linkDisplayTv(prev, primaryDeviceId, config));
    const stick = devices.find((d) => d.id === primaryDeviceId);
    const stickLabel = stick ? getDeviceDisplayName(stick) : 'Roku player';
    appendLog({
      method: 'SYS',
      url: `hybrid://link/${primaryDeviceId}`,
      status: 200,
      latencyMs: 0,
      summary: `Linked ${config.label} (${config.ip}) to ${stickLabel} for Power, Volume & HDMI ${config.stickHdmiPort ?? 1}`,
    });
    showToast(`Linked ${config.label}`);
  };

  const handleUnlinkDisplayTv = (primaryDeviceId: string) => {
    const stick = devices.find((d) => d.id === primaryDeviceId);
    setDevices((prev) => unlinkDisplayTv(prev, primaryDeviceId));
    appendLog({
      method: 'SYS',
      url: `hybrid://unlink/${primaryDeviceId}`,
      status: 200,
      latencyMs: 0,
      summary: `Unlinked display TV from ${stick ? getDeviceDisplayName(stick) : 'Roku player'}`,
    });
    showToast('Display TV unlinked');
  };

  const handleScanDevices = () => {
    setIsScanning(true);
    appendLog({
      method: 'UDP',
      url: '239.255.255.250:1900 (ST: roku:ecp)',
      status: 'SENT',
      latencyMs: 9,
      summary: 'Transmitted SSDP M-SEARCH multicast discovery packet',
      responsePreview: 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: roku:ecp',
    });
    window.setTimeout(() => {
      setIsScanning(false);
      appendLog({
        method: 'GET',
        url: 'http://192.168.1.42:8060/query/device-info',
        status: 200,
        latencyMs: 31,
        summary: `Verified ${devices.length} reachable Roku devices`,
      });
    }, 650);
  };

  const handleSelectDevice = (device: RokuDevice) => {
    cancelAutoReconnect();
    setActiveDeviceId(device.id);
    setDevices((prev) =>
      prev.map((d) => (d.id === device.id ? { ...d, lastConnectedAt: Date.now() } : d))
    );
    setDevicesOpen(false);
    setErrorKind(device.powerMode === 'Standby' ? 'device_sleeping' : null);
    const label = getDeviceDisplayName(device);
    appendLog({
      method: 'GET',
      url: `http://${device.ip}:8060/query/device-info`,
      status: 200,
      latencyMs: 22,
      summary: `Switched active device to ${label}`,
    });
    showToast(`Connected to ${label}`);
  };

  const handleSaveDevice = (device: RokuDevice) => {
    setDevices((prev) => upsertSavedDevice(prev, device));
    showToast(`Saved ${getDeviceDisplayName(device)}`);
  };

  const handleRenameDevice = (deviceId: string, nickname: string) => {
    setDevices((prev) => renameSavedDevice(prev, deviceId, nickname));
    const trimmed = nickname.trim();
    showToast(trimmed ? `Renamed to "${trimmed}"` : 'Reset to factory name');
  };

  const handleSetDefaultDevice = (deviceId: string) => {
    setDevices((prev) => setDefaultSavedDevice(prev, deviceId));
    const target = devices.find((d) => d.id === deviceId);
    if (target) {
      showToast(`${getDeviceDisplayName(target)} set as default`);
    }
  };

  const handleDeleteDevice = (deviceId: string) => {
    const target = devices.find((d) => d.id === deviceId);
    if (!target) return;
    const previousList = devices;
    const nextList = removeSavedDevice(devices, deviceId);
    setDevices(nextList);
    if (activeDeviceId === deviceId) {
      const nextActive = pickInitialActiveDevice(nextList);
      if (nextActive) setActiveDeviceId(nextActive.id);
    }
    setRemovedUndo({ device: target, previousList });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setRemovedUndo(null), 5000);
  };

  const handleUndoDelete = () => {
    if (!removedUndo) return;
    setDevices(removedUndo.previousList);
    setRemovedUndo(null);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    showToast(`Restored ${getDeviceDisplayName(removedUndo.device)}`);
  };

  const handleTogglePreference = (
    key: keyof Pick<RemotePreferences, 'autoReconnect' | 'autoScanOnLaunch' | 'hapticsEnabled' | 'keepScreenAwake'>
  ) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'autoReconnect' && !next.autoReconnect) {
        cancelAutoReconnect();
      }
      return next;
    });
  };

  const handleAddManualIp = (ip: string, nickname?: string) => {
    const existing = devices.find((d) => d.ip === ip);
    if (existing) {
      const updated = nickname
        ? renameSavedDevice(upsertSavedDevice(devices, existing), existing.id, nickname)
        : upsertSavedDevice(devices, existing);
      setDevices(updated);
      handleSelectDevice(updated.find((d) => d.id === existing.id) ?? existing);
      return;
    }
    const newDevice: RokuDevice = {
      id: `manual-${ip}`,
      friendlyName: `Roku (${ip})`,
      nickname,
      modelName: 'Roku Streaming Device',
      modelNumber: 'MANUAL',
      serialNumber: `MAN-${ip.replace(/\./g, '')}`,
      ip,
      port: 8060,
      isTv: false,
      softwareVersion: '14.1.0',
      powerMode: 'PowerOn',
      isSaved: true,
      isManual: true,
      lastConnectedAt: Date.now(),
      volume: 25,
      muted: false,
      isPlaying: false,
      activeAppId: null,
      activeInput: 'Home',
    };
    setDevices((prev) => upsertSavedDevice(prev, newDevice));
    setActiveDeviceId(newDevice.id);
    setDevicesOpen(false);
    setErrorKind(null);
    const label = getDeviceDisplayName(newDevice);
    appendLog({
      method: 'GET',
      url: `http://${ip}:8060/query/device-info`,
      status: 200,
      latencyMs: 39,
      summary: `Added manual LAN device ${label} (${ip}) and saved to DataStore`,
    });
    showToast(`Saved ${label}`);
  };

  const handleLaunchApp = (app: RokuApp) => {
    if (!activeDevice) return;
    if (errorKind === 'wifi_disconnected' || errorKind === 'unreachable_ip') {
      sendKey(`launch/${app.id}`);
      return;
    }
    updateActiveDevice((d) => ({
      ...d,
      activeAppId: app.id,
      activeInput: app.name,
      isPlaying: true,
      powerMode: 'PowerOn',
    }));
    setErrorKind(null);
    setPhoneTab('remote');
    showToast(`Launched ${app.name}`);
    appendLog({
      method: 'POST',
      url: `http://${activeDevice.ip}:8060/launch/${app.id}`,
      status: 200,
      latencyMs: 41,
      summary: `Launched channel "${app.name}" (v${app.version})`,
    });
  };

  const handleRefreshApps = () => {
    if (!activeDevice) return;
    setIsRefreshingApps(true);
    window.setTimeout(() => {
      setIsRefreshingApps(false);
      appendLog({
        method: 'GET',
        url: `http://${activeDevice.ip}:8060/query/apps`,
        status: 200,
        latencyMs: 48,
        summary: `Synced ${SIMULATED_ROKU_APPS.length} installed channels`,
        responsePreview: '<apps>\n  <app id="12" type="appl" version="5.3.1">Netflix</app>\n  <app id="837" type="appl" version="2.24.9">YouTube</app>\n  ...\n</apps>',
      });
    }, 400);
  };

  const handleSwitchInput = (key: string, label: string) => {
    setInputsOpen(false);
    updateActiveDevice((d) => ({ ...d, activeInput: label, activeAppId: null }));
    sendKey(key);
    showToast(`Input: ${label}`);
  };

  const handleRetryConnection = () => {
    setErrorKind(null);
    if (activeDevice) {
      updateActiveDevice((d) => ({ ...d, powerMode: 'PowerOn' }));
      appendLog({
        method: 'GET',
        url: `http://${activeDevice.ip}:8060/query/device-info`,
        status: 200,
        latencyMs: 26,
        summary: `Reconnected to ${activeDevice.friendlyName}`,
      });
      showToast(`Reconnected to ${activeDevice.friendlyName}`);
    }
  };

  const handleDownloadZip = () => {
    const zipBytes = buildZipArchive(
      ANDROID_PROJECT_FILES.map((file) => ({
        path: `${PROJECT_ROOT_NAME}/${file.path}`,
        content: file.content,
      }))
    );
    downloadZipBytes(zipBytes, `${PROJECT_ROOT_NAME}-Android.zip`);
    setDownloadFeedback(`Downloaded ${ANDROID_PROJECT_FILES.length} files`);
    window.setTimeout(() => setDownloadFeedback(null), 2600);
  };

  return (
    <div className="min-h-screen bg-[#0A0B0F] text-[#F1F3F7] flex flex-col">
      {/* Top Bar Contract: strictly 3 zones, single-line controls */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#0A0B0F]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 sm:gap-8 px-3 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setSection('remote');
            }}
            className="text-[16px] sm:text-[18px] font-bold tracking-tight text-[#F1F3F7] whitespace-nowrap shrink-0"
          >
            RokuCompose
          </a>

          <nav aria-label="Workspace sections" className="flex items-center gap-3.5 sm:gap-6 text-[13px] sm:text-[14px] font-medium min-w-0">
            {(
              [
                { id: 'remote', label: 'Remote', shortLabel: 'Remote' },
                { id: 'code', label: 'Source Code', shortLabel: 'Code' },
                { id: 'console', label: 'ECP Console', shortLabel: 'Log' },
              ] as const
            ).map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="sm:hidden">{item.shortLabel}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#7C3AED]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            aria-label="Download Android project ZIP"
            className="inline-flex h-9 sm:h-10 items-center gap-1.5 sm:gap-2 rounded-xl bg-[#7C3AED] px-3 sm:px-4 text-[12px] sm:text-[13px] font-semibold text-white hover:bg-[#6D28D9] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">Download Project</span>
            <span className="sm:hidden">ZIP</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        {downloadFeedback && (
          <div className="mb-5 flex items-center gap-2 rounded-xl bg-[#12151D] border border-[#22C55E]/35 px-4 py-2.5 text-[13px] text-[#E2E8F0]">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
            <span>{downloadFeedback} as <strong className="font-mono font-medium">RokuCompose-Android.zip</strong> — open directly in Android Studio.</span>
          </div>
        )}

        {removedUndo && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-[#12151D] border border-white/[0.1] px-4 py-2.5 text-[13px] text-[#E2E8F0]">
            <span>Removed <strong>{getDeviceDisplayName(removedUndo.device)}</strong> from saved devices.</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="rounded-lg bg-[#7C3AED] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0"
            >
              Undo
            </button>
          </div>
        )}

        {section === 'remote' && (
          <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-8 items-start">
            {/* Left focal anchor: Interactive Android Compose Remote */}
            <div className="flex flex-col items-center">
              <PhoneRemote
                activeDevice={activeDevice}
                apps={SIMULATED_ROKU_APPS}
                activeTab={phoneTab}
                onTabChange={setPhoneTab}
                touchpadMode={touchpadMode}
                onToggleTouchpad={() => setTouchpadMode((v) => !v)}
                hapticsEnabled={preferences.hapticsEnabled}
                errorKind={errorKind}
                reconnectAttempt={reconnectAttempt}
                maxReconnectAttempts={preferences.maxReconnectAttempts}
                onCancelReconnect={cancelAutoReconnect}
                onRetry={handleRetryConnection}
                onKeyPress={(key) => sendKey(key, 'keypress')}
                onKeyHoldStart={handleKeyHoldStart}
                onKeyHoldStop={handleKeyHoldStop}
                onPowerToggle={handlePowerToggle}
                onOpenDevices={() => setDevicesOpen(true)}
                onOpenKeyboard={() => setKeyboardOpen(true)}
                onOpenInputs={() => setInputsOpen(true)}
                onOpenLinkTv={() => {
                  if (activeDevice) {
                    setLinkTargetDeviceId(activeDevice.id);
                    setLinkTvOpen(true);
                  }
                }}
                onLaunchApp={handleLaunchApp}
                onRefreshApps={handleRefreshApps}
                isRefreshingApps={isRefreshingApps}
                lastLaunchedToast={lastLaunchedToast}
              >
                <DeviceSwitcherOverlay
                  open={devicesOpen}
                  devices={devices}
                  activeDeviceId={activeDevice?.id ?? null}
                  isScanning={isScanning}
                  preferences={preferences}
                  onScan={handleScanDevices}
                  onSelect={handleSelectDevice}
                  onSaveDevice={handleSaveDevice}
                  onRename={handleRenameDevice}
                  onSetDefault={handleSetDefaultDevice}
                  onDelete={handleDeleteDevice}
                  onTogglePreference={handleTogglePreference}
                  onAddManualIp={handleAddManualIp}
                  onOpenLinkTv={(device) => {
                    setDevicesOpen(false);
                    setLinkTargetDeviceId(device.id);
                    setLinkTvOpen(true);
                  }}
                  onClose={() => setDevicesOpen(false)}
                />
                <KeyboardOverlay
                  open={keyboardOpen}
                  onEmitEcpKey={(k) => sendKey(k, 'keypress')}
                  onClose={() => setKeyboardOpen(false)}
                />
                <InputSwitcherOverlay
                  open={inputsOpen}
                  activeInput={activeDevice?.activeInput ?? null}
                  onSelect={handleSwitchInput}
                  onClose={() => setInputsOpen(false)}
                />
                <LinkDisplayTvOverlay
                  open={linkTvOpen}
                  primaryDevice={linkTargetDevice}
                  availableRokuTvs={availableRokuTvs}
                  onSaveLink={handleSaveLinkedTv}
                  onUnlink={handleUnlinkDisplayTv}
                  onClose={() => setLinkTvOpen(false)}
                />
              </PhoneRemote>
            </div>

            {/* Right workbench column */}
            <div className="flex flex-col gap-6 min-w-0">
              <div>
                <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#F1F3F7] leading-tight text-balance">
                  Native Android Roku Wi-Fi Remote
                </h1>
                <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-[#94A3B8]">
                  Complete Kotlin &amp; Jetpack Compose project featuring SSDP discovery, Ktor ECP networking, DataStore persistence, hold-to-repeat D-Pad, touchpad gestures, and live keyboard input.
                </p>
                <p className="mt-2 text-[12px] text-[#64748B]">
                  Kotlin 2.0 · Jetpack Compose Material 3 · Ktor CIO · DataStore · {ANDROID_PROJECT_FILES.length} source files
                </p>
              </div>

              {/* Active Target Roku TV Preview */}
              <div className="rounded-2xl bg-[#12151D] border border-white/[0.08] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[12px] text-[#94A3B8]">
                      Simulated target device
                      {activeDevice?.lastConnectedAt ? ` · ${formatLastConnected(activeDevice.lastConnectedAt)}` : ''}
                      {activeDevice?.isDefault ? ' · Default' : ''}
                    </p>
                    <h2 className="mt-0.5 text-[18px] font-semibold text-[#F1F3F7]">
                      {activeDisplayName}
                    </h2>
                    <p className="mt-0.5 font-mono text-[12px] text-[#94A3B8] tabular-nums">
                      {activeDevice
                        ? `${activeDevice.modelName} · ${activeDevice.ip}:8060 · OS ${activeDevice.softwareVersion}`
                        : 'Select a Roku from the remote header'}
                    </p>
                  </div>
                  <div className="flex items-center gap-5 text-[13px] tabular-nums">
                    <div className="flex items-center gap-1.5 text-[#CBD5E1]">
                      {activeDevice?.muted ? (
                        <VolumeX className="w-4 h-4 text-[#FCA5A5]" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#A78BFA]" />
                      )}
                      <span>{activeDevice?.muted ? 'Muted' : `${activeDevice?.volume ?? 0}%`}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#CBD5E1]">
                      {activeDevice?.isPlaying ? (
                        <Play className="w-4 h-4 text-[#22C55E]" />
                      ) : (
                        <Pause className="w-4 h-4 text-[#94A3B8]" />
                      )}
                      <span>{activeDevice?.isPlaying ? 'Playing' : 'Paused'}</span>
                    </div>
                  </div>
                </div>

                {/* Quick-switch saved devices strip */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {savedDevices.map((d) => {
                    const active = d.id === activeDevice?.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleSelectDevice(d)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#7C3AED] border-[#8B5CF6] text-white'
                            : 'bg-[#1D212C] border-white/[0.06] text-[#CBD5E1] hover:bg-[#252A38]'
                        }`}
                      >
                        <span>{getDeviceDisplayName(d)}</span>
                        {d.isDefault && !active && (
                          <span className="text-[10px] text-[#F59E0B]">★</span>
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setDevicesOpen(true)}
                    className="inline-flex h-8 items-center rounded-lg border border-dashed border-white/[0.18] px-2.5 text-[12px] font-medium text-[#A78BFA] hover:border-[#7C3AED] hover:text-white transition-colors whitespace-nowrap"
                  >
                    + Manage / Rename
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0D1017] border border-white/[0.06] px-4 py-3">
                  <div>
                    <p className="text-[11px] text-[#64748B]">Active input / channel</p>
                    <p className="text-[15px] font-semibold text-white">
                      {activeDevice?.powerMode === 'Standby'
                        ? 'Standby (Screen Off)'
                        : activeDevice?.activeInput ?? 'Home'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-[#64748B]">Search text buffer</p>
                    <p className="font-mono text-[13px] text-[#A78BFA] min-h-[20px]">
                      {tvSearchBuffer || '—'}
                    </p>
                  </div>
                </div>

                {/* Hybrid Linked TV strip for Roku streaming sticks / players */}
                {activeDevice && !activeDevice.isTv && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0D1017] border border-white/[0.06] px-4 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Link2 className={`w-4 h-4 shrink-0 ${activeDevice.linkedTv ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`} />
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-[#E2E8F0] truncate">
                          {activeDevice.linkedTv
                            ? `Linked Roku TV: ${activeDevice.linkedTv.label}`
                            : 'No Roku TV linked (Stick-only mode)'}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {activeDevice.linkedTv
                            ? `Nav/Apps → ${activeDisplayName} · Power/Vol/Inputs → ${activeDevice.linkedTv.label}${activeDevice.linkedTv.stickHdmiPort ? ` (HDMI ${activeDevice.linkedTv.stickHdmiPort})` : ''}`
                            : 'Link a Roku TV so Power, Volume & Input buttons work together.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkTargetDeviceId(activeDevice.id);
                        setLinkTvOpen(true);
                      }}
                      className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#1D212C] border border-white/[0.1] px-3 text-[12px] font-medium text-[#E2E8F0] hover:border-[#7C3AED] hover:text-white transition-colors whitespace-nowrap"
                    >
                      {activeDevice.linkedTv ? 'Edit Linked TV' : 'Link Roku TV'}
                    </button>
                  </div>
                )}

                {/* Error state simulator for QA */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] text-[#94A3B8] mr-1">Test error state:</span>
                    {(
                      [
                        { id: null, label: 'Connected', icon: null },
                        { id: 'wifi_disconnected', label: 'Wi-Fi Lost', icon: <WifiOff className="w-3.5 h-3.5" /> },
                        { id: 'device_sleeping', label: 'Standby', icon: <Moon className="w-3.5 h-3.5" /> },
                        { id: 'unreachable_ip', label: 'Unreachable', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
                      ] as const
                    ).map((item) => {
                      const active = errorKind === item.id;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setErrorKind(item.id);
                            if (item.id === 'wifi_disconnected') {
                              appendLog({
                                method: 'SYS',
                                url: 'wifi://network-callback/onLost',
                                status: 'ERR',
                                level: 'ERROR',
                                latencyMs: 0,
                                summary: 'Wi-Fi connection lost on local interface',
                                errorDetail: 'ConnectivityManager reported no active TRANSPORT_WIFI network.',
                              });
                            } else if (item.id === 'device_sleeping') {
                              appendLog({
                                method: 'SYS',
                                url: `http://${activeDevice?.ip ?? '0.0.0.0'}:8060/query/device-info`,
                                status: 'SENT',
                                level: 'WARN',
                                latencyMs: 18,
                                summary: `${activeDisplayName} reported power-mode=Standby`,
                                errorDetail: 'Wake device via POST /keypress/PowerOn or physical remote.',
                              });
                            } else if (item.id === 'unreachable_ip') {
                              appendLog({
                                method: 'GET',
                                url: `http://${activeDevice?.ip ?? '0.0.0.0'}:8060/query/device-info`,
                                status: 'ERR',
                                level: 'ERROR',
                                latencyMs: 2500,
                                summary: `Host ${activeDevice?.ip ?? '0.0.0.0'}:8060 unreachable`,
                                errorDetail: 'NoRouteToHostException — confirm phone and Roku are on the same LAN subnet and port 8060 is open.',
                              });
                            }
                          }}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#7C3AED] border-[#8B5CF6] text-white'
                              : 'bg-[#1D212C] border-white/[0.06] text-[#CBD5E1] hover:bg-[#252A38]'
                          }`}
                        >
                          {item.icon}
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Keys: Arrows · Enter · Space · M · H
                  </p>
                </div>
              </div>

              {/* Compact live ECP wire log */}
              <EcpConsole
                logs={logs}
                onClear={() => setLogs([])}
                diagnosticsContext={{
                  activeDevice,
                  savedCount: savedDevices.length,
                  totalDiscoveredCount: devices.length,
                  preferences,
                  activeErrorKind: errorKind,
                }}
                compact
              />

              {/* Quick jump to key Kotlin files */}
              <div className="rounded-2xl bg-[#12151D] border border-white/[0.08] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-[14px] font-semibold text-[#F1F3F7]">
                    Inspect Android source modules
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('code')}
                    className="text-[12px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap"
                  >
                    Browse all {ANDROID_PROJECT_FILES.length} files
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      label: 'SsdpDiscoveryService.kt',
                      desc: 'UDP 239.255.255.250:1900 + NsdManager',
                      path: 'app/src/main/java/com/rokucompose/remote/data/network/SsdpDiscoveryService.kt',
                    },
                    {
                      label: 'RokuEcpClient.kt',
                      desc: 'Ktor CIO + RFC1918 guard + XML parser',
                      path: 'app/src/main/java/com/rokucompose/remote/data/network/RokuEcpClient.kt',
                    },
                    {
                      label: 'RokuRemoteViewModel.kt',
                      desc: 'StateFlow + press-and-hold repeats',
                      path: 'app/src/main/java/com/rokucompose/remote/ui/viewmodel/RokuRemoteViewModel.kt',
                    },
                    {
                      label: 'AndroidManifest.xml',
                      desc: 'Multicast, vibrate & network config',
                      path: 'app/src/main/AndroidManifest.xml',
                    },
                  ].map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => {
                        setSelectedFilePath(item.path);
                        setSection('code');
                      }}
                      className="flex items-start gap-2.5 rounded-xl bg-[#0D1017] border border-white/[0.06] p-3 text-left hover:border-[#7C3AED]/50 transition-colors"
                    >
                      <FileCode2 className="w-4 h-4 mt-0.5 shrink-0 text-[#A78BFA]" />
                      <div className="min-w-0">
                        <p className="font-mono text-[12px] font-medium text-[#F1F3F7] truncate">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#94A3B8] truncate">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'code' && (
          <CodeExplorer
            files={ANDROID_PROJECT_FILES}
            selectedPath={selectedFilePath}
            onSelectPath={setSelectedFilePath}
            onDownloadZip={handleDownloadZip}
          />
        )}

        {section === 'console' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-[24px] font-bold tracking-tight text-[#F1F3F7]">
                Diagnostics &amp; ECP Protocol Console
              </h1>
              <p className="mt-1 text-[14px] text-[#94A3B8]">
                Filter HTTP, SSDP, and error diagnostics, then copy or export the full report as TXT or JSON.
              </p>
            </div>
            <EcpConsole
              logs={logs}
              onClear={() => setLogs([])}
              diagnosticsContext={{
                activeDevice,
                savedCount: savedDevices.length,
                totalDiscoveredCount: devices.length,
                preferences,
                activeErrorKind: errorKind,
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}

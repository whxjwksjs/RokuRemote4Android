export type RokuPowerMode = 'PowerOn' | 'Ready' | 'Standby';

export type RokuErrorKind =
  | 'wifi_disconnected'
  | 'device_sleeping'
  | 'unreachable_ip'
  | 'invalid_ip';

export type RokuDirectionKey = 'Up' | 'Down' | 'Left' | 'Right' | 'Select';

export interface LinkedTvConfig {
  label: string;
  ip: string;
  port: number;
  deviceId?: string;
  stickHdmiPort?: number;
  switchInputOnWake?: boolean;
}

export interface RokuDevice {
  id: string;
  friendlyName: string;
  modelName: string;
  modelNumber: string;
  serialNumber: string;
  ip: string;
  port: number;
  isTv: boolean;
  softwareVersion: string;
  powerMode: RokuPowerMode;
  isSaved?: boolean;
  isManual?: boolean;
  isDefault?: boolean;
  nickname?: string;
  lastConnectedAt?: number;
  activeAppId?: string | null;
  activeInput?: string | null;
  volume?: number;
  muted?: boolean;
  isPlaying?: boolean;
  linkedTv?: LinkedTvConfig | null;
}

export interface RemotePreferences {
  autoReconnect: boolean;
  autoScanOnLaunch: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  maxReconnectAttempts: number;
}

export const DEFAULT_REMOTE_PREFERENCES: RemotePreferences = {
  autoReconnect: true,
  autoScanOnLaunch: true,
  hapticsEnabled: true,
  keepScreenAwake: false,
  maxReconnectAttempts: 4,
};

export interface RokuApp {
  id: string;
  name: string;
  version: string;
  type: 'appl' | 'tvin';
  accent: string;
  category: string;
  initials: string;
}

export type DiagnosticLevel = 'INFO' | 'WARN' | 'ERROR';

export type LogFilterKind = 'ALL' | 'ERRORS' | 'HTTP' | 'UDP';

export interface EcpLogEntry {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST' | 'UDP' | 'SYS';
  url: string;
  status: number | 'SENT' | 'ERR';
  latencyMs: number;
  summary: string;
  level?: DiagnosticLevel;
  errorDetail?: string;
  responsePreview?: string;
}

export interface ProjectFile {
  path: string;
  group: 'Gradle & Root' | 'Manifest & Resources' | 'Data & Network' | 'ViewModel & Theme' | 'Compose UI';
  language: 'kotlin' | 'xml' | 'gradle' | 'toml' | 'markdown' | 'proguard' | 'yaml';
  description: string;
  content: string;
}

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function validateIpv4(raw: string): boolean {
  const trimmed = raw.trim();
  const match = IPV4_REGEX.exec(trimmed);
  if (!match) return false;
  for (let i = 1; i <= 4; i++) {
    const part = match[i];
    if (part.length > 1 && part.startsWith('0')) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

export function isPrivateLanIp(raw: string): boolean {
  const trimmed = raw.trim();
  if (!validateIpv4(trimmed)) return false;
  const [a, b] = trimmed.split('.').map(Number);
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/**
 * Encodes a single character for Roku ECP literal text input:
 * POST http://<roku-ip>:8060/keypress/Lit_<url-encoded-char>
 */
export function encodeRokuLiteralChar(char: string): string {
  if (!char) return '';
  const codePoint = char.codePointAt(0);
  if (codePoint === undefined) return '';
  const single = String.fromCodePoint(codePoint);
  // encodeURIComponent leaves ! ' ( ) * unencoded; Roku ECP expects strict percent encoding for symbols
  return encodeURIComponent(single).replace(/[!'()*]/g, (c) =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

export function buildKeyEndpoint(
  action: 'keypress' | 'keydown' | 'keyup',
  key: string
): string {
  return `/${action}/${key}`;
}

export function buildLiteralKeyEndpoint(char: string): string {
  return `/keypress/Lit_${encodeRokuLiteralChar(char)}`;
}

export function detectSwipeDirection(
  dx: number,
  dy: number,
  threshold = 36
): RokuDirectionKey {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < threshold && absY < threshold) {
    return 'Select';
  }
  if (absX >= absY) {
    return dx > 0 ? 'Right' : 'Left';
  }
  return dy > 0 ? 'Down' : 'Up';
}

function extractXmlTag(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = regex.exec(xml);
  return match ? decodeXmlEntities(match[1].trim()) : '';
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function parseDeviceInfoXml(xml: string, ip: string): RokuDevice | null {
  const serial = extractXmlTag(xml, 'serial-number') || extractXmlTag(xml, 'device-id');
  const modelName = extractXmlTag(xml, 'model-name');
  if (!serial && !modelName) return null;

  const friendlyName =
    extractXmlTag(xml, 'user-device-name') ||
    extractXmlTag(xml, 'friendly-device-name') ||
    modelName ||
    `Roku (${ip})`;
  const isTvRaw = extractXmlTag(xml, 'is-tv').toLowerCase();
  const powerRaw = extractXmlTag(xml, 'power-mode');
  const powerMode: RokuPowerMode =
    powerRaw === 'Standby' || powerRaw === 'Ready' ? powerRaw : 'PowerOn';

  return {
    id: serial || `roku-${ip}`,
    friendlyName,
    modelName: modelName || 'Roku Streaming Player',
    modelNumber: extractXmlTag(xml, 'model-number') || 'Unknown',
    serialNumber: serial || 'UNKNOWN',
    ip,
    port: 8060,
    isTv: isTvRaw === 'true',
    softwareVersion: extractXmlTag(xml, 'software-version') || '14.0',
    powerMode,
    volume: 32,
    muted: false,
    isPlaying: false,
    activeAppId: null,
    activeInput: isTvRaw === 'true' ? 'Home' : null,
  };
}

export function parseAppsXml(xml: string): RokuApp[] {
  const apps: RokuApp[] = [];
  const regex = /<app\s+([^>]*)>([\s\S]*?)<\/app>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const attrs = match[1];
    const name = decodeXmlEntities(match[2].trim());
    const idMatch = /id="([^"]+)"/i.exec(attrs);
    const typeMatch = /type="([^"]+)"/i.exec(attrs);
    const versionMatch = /version="([^"]+)"/i.exec(attrs);
    if (!idMatch) continue;
    const type = typeMatch?.[1] === 'tvin' ? 'tvin' : 'appl';
    apps.push({
      id: idMatch[1],
      name: name || `Channel ${idMatch[1]}`,
      version: versionMatch?.[1] || '1.0',
      type,
      accent: '#7C3AED',
      category: type === 'tvin' ? 'TV Input' : 'Streaming',
      initials: name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'CH',
    });
  }
  return apps;
}

export function formatEcpTimestamp(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function computeTextDiffToEcpKeys(previous: string, next: string): string[] {
  if (next === previous) return [];
  if (next.length < previous.length && previous.startsWith(next)) {
    const count = previous.length - next.length;
    return Array.from({ length: count }, () => 'Backspace');
  }
  if (next.length > previous.length && next.startsWith(previous)) {
    const added = next.slice(previous.length);
    return Array.from(added).map((ch) => `Lit_${encodeRokuLiteralChar(ch)}`);
  }
  // General replacement: find longest common prefix
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) {
    prefix++;
  }
  const deletes = Array.from({ length: previous.length - prefix }, () => 'Backspace');
  const inserts = Array.from(next.slice(prefix)).map((ch) => `Lit_${encodeRokuLiteralChar(ch)}`);
  return [...deletes, ...inserts];
}

export function triggerHapticFeedback(ms = 12, enabled = true): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore if blocked by browser autoplay/gesture policies
    }
  }
}

export function getDeviceDisplayName(device: Pick<RokuDevice, 'friendlyName' | 'nickname'>): string {
  const nick = device.nickname?.trim();
  return nick && nick.length > 0 ? nick : device.friendlyName;
}

export function upsertSavedDevice(devices: RokuDevice[], target: RokuDevice): RokuDevice[] {
  const exists = devices.some((d) => d.id === target.id || d.ip === target.ip);
  const normalized: RokuDevice = {
    ...target,
    isSaved: true,
    lastConnectedAt: target.lastConnectedAt ?? Date.now(),
  };
  if (exists) {
    return devices.map((d) =>
      d.id === target.id || d.ip === target.ip
        ? {
            ...d,
            ...normalized,
            nickname: target.nickname ?? d.nickname,
            isDefault: target.isDefault ?? d.isDefault,
            linkedTv: target.linkedTv !== undefined ? target.linkedTv : d.linkedTv,
            isSaved: true,
          }
        : d
    );
  }
  const hasDefault = devices.some((d) => d.isDefault);
  return [{ ...normalized, isDefault: normalized.isDefault ?? !hasDefault }, ...devices];
}

export function renameSavedDevice(
  devices: RokuDevice[],
  deviceId: string,
  nickname: string
): RokuDevice[] {
  const trimmed = nickname.trim().slice(0, 40);
  return devices.map((d) =>
    d.id === deviceId
      ? {
          ...d,
          nickname: trimmed.length > 0 ? trimmed : undefined,
        }
      : d
  );
}

export function removeSavedDevice(devices: RokuDevice[], deviceId: string): RokuDevice[] {
  const target = devices.find((d) => d.id === deviceId);
  if (!target) return devices;
  const remaining = devices.filter((d) => d.id !== deviceId);
  if (target.isDefault && remaining.length > 0) {
    const firstSavedIdx = remaining.findIndex((d) => d.isSaved);
    const nextDefaultIdx = firstSavedIdx >= 0 ? firstSavedIdx : 0;
    return remaining.map((d, idx) => (idx === nextDefaultIdx ? { ...d, isDefault: true } : d));
  }
  return remaining;
}

export function setDefaultSavedDevice(devices: RokuDevice[], deviceId: string): RokuDevice[] {
  return devices.map((d) => ({
    ...d,
    isDefault: d.id === deviceId,
    isSaved: d.id === deviceId ? true : d.isSaved,
  }));
}

export function formatLastConnected(timestamp: number | undefined, now = Date.now()): string {
  if (!timestamp) return 'Never connected';
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays}d ago`;
}

export function getReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(1, attempt);
  // Exponential backoff: 1.5s, 3s, 6s, 10s (capped)
  return Math.min(10_000, Math.round(1_500 * Math.pow(2, safeAttempt - 1)));
}

export function pickInitialActiveDevice(devices: RokuDevice[]): RokuDevice | null {
  return (
    devices.find((d) => d.isDefault) ??
    devices.find((d) => d.isSaved) ??
    devices[0] ??
    null
  );
}

export type CommandDomain = 'power' | 'volume' | 'input' | 'playback_nav';

export function classifyRokuCommand(key: string): CommandDomain {
  if (key === 'Power' || key === 'PowerOff' || key === 'PowerOn') return 'power';
  if (key === 'VolumeUp' || key === 'VolumeDown' || key === 'VolumeMute') return 'volume';
  if (key.startsWith('Input')) return 'input';
  return 'playback_nav';
}

export function isTvHardwareKey(key: string): boolean {
  return classifyRokuCommand(key) !== 'playback_nav';
}

export interface ResolvedCommandTarget {
  role: 'roku_primary' | 'linked_tv';
  domain: CommandDomain;
  label: string;
  ip: string;
  port: number;
  url: string;
  unlinkedWarning?: string;
}

export function resolveCommandTarget(
  primary: RokuDevice,
  key: string,
  action: 'keypress' | 'keydown' | 'keyup' = 'keypress'
): ResolvedCommandTarget {
  const domain = classifyRokuCommand(key);
  const linked = primary.linkedTv;
  const shouldRouteToLinkedTv = !primary.isTv && Boolean(linked) && domain !== 'playback_nav';

  if (shouldRouteToLinkedTv && linked) {
    const tvPort = linked.port || 8060;
    return {
      role: 'linked_tv',
      domain,
      label: linked.label,
      ip: linked.ip,
      port: tvPort,
      url: `http://${linked.ip}:${tvPort}/${action}/${key}`,
    };
  }

  return {
    role: 'roku_primary',
    domain,
    label: getDeviceDisplayName(primary),
    ip: primary.ip,
    port: primary.port,
    url: `http://${primary.ip}:${primary.port}/${action}/${key}`,
    unlinkedWarning:
      !primary.isTv && !linked && domain !== 'playback_nav'
        ? `${getDeviceDisplayName(primary)} is a streaming player with no linked Roku TV. Link a Roku TV to control Power, Volume, and Inputs.`
        : undefined,
  };
}

export function linkDisplayTv(
  devices: RokuDevice[],
  primaryDeviceId: string,
  linkedTv: LinkedTvConfig
): RokuDevice[] {
  return devices.map((d) =>
    d.id === primaryDeviceId
      ? {
          ...d,
          linkedTv,
        }
      : d
  );
}

export function unlinkDisplayTv(devices: RokuDevice[], primaryDeviceId: string): RokuDevice[] {
  return devices.map((d) =>
    d.id === primaryDeviceId
      ? {
          ...d,
          linkedTv: null,
        }
      : d
  );
}

export function getLogLevel(entry: EcpLogEntry): DiagnosticLevel {
  if (entry.level) return entry.level;
  if (entry.status === 'ERR') return 'ERROR';
  return 'INFO';
}

export function filterLogs(
  logs: EcpLogEntry[],
  filter: LogFilterKind,
  query = ''
): EcpLogEntry[] {
  const q = query.trim().toLowerCase();
  return logs.filter((entry) => {
    const level = getLogLevel(entry);
    if (filter === 'ERRORS' && level === 'INFO') return false;
    if (filter === 'HTTP' && entry.method !== 'GET' && entry.method !== 'POST') return false;
    if (filter === 'UDP' && entry.method !== 'UDP') return false;
    if (!q) return true;
    return (
      entry.url.toLowerCase().includes(q) ||
      entry.summary.toLowerCase().includes(q) ||
      (entry.errorDetail?.toLowerCase().includes(q) ?? false) ||
      entry.method.toLowerCase().includes(q)
    );
  });
}

export interface DiagnosticsContext {
  generatedAt?: string;
  activeDevice: RokuDevice | null;
  savedCount: number;
  totalDiscoveredCount: number;
  preferences: RemotePreferences;
  activeErrorKind: RokuErrorKind | null;
  logs: EcpLogEntry[];
}

export function formatDiagnosticsReport(ctx: DiagnosticsContext): string {
  const generatedAt = ctx.generatedAt ?? new Date().toISOString();
  const errorCount = ctx.logs.filter((l) => getLogLevel(l) === 'ERROR').length;
  const warnCount = ctx.logs.filter((l) => getLogLevel(l) === 'WARN').length;
  const deviceLabel = ctx.activeDevice
    ? `${getDeviceDisplayName(ctx.activeDevice)} (${ctx.activeDevice.modelName}) @ ${ctx.activeDevice.ip}:${ctx.activeDevice.port} [OS ${ctx.activeDevice.softwareVersion}, ${ctx.activeDevice.powerMode}]`
    : 'None';

  const lines: string[] = [
    'RokuCompose Diagnostics Report',
    `Generated: ${generatedAt}`,
    `Active Device: ${deviceLabel}`,
    `Saved Devices: ${ctx.savedCount} (${ctx.totalDiscoveredCount} total known)`,
    `Active Fault State: ${ctx.activeErrorKind ?? 'none'}`,
    `Preferences: autoReconnect=${ctx.preferences.autoReconnect}, autoScanOnLaunch=${ctx.preferences.autoScanOnLaunch}, hapticsEnabled=${ctx.preferences.hapticsEnabled}`,
    `Log Summary: ${ctx.logs.length} total, ${errorCount} errors, ${warnCount} warnings`,
    '',
    '--- Event Log (newest first) ---',
  ];

  if (ctx.logs.length === 0) {
    lines.push('(no log entries captured)');
  } else {
    for (const entry of ctx.logs) {
      const level = getLogLevel(entry);
      const statusText = entry.status === 200 ? '200 OK' : String(entry.status);
      lines.push(
        `[${entry.timestamp}] [${level}] ${entry.method} ${entry.url} -> ${statusText} (${entry.latencyMs}ms) | ${entry.summary}`
      );
      if (entry.errorDetail) {
        lines.push(`    detail: ${entry.errorDetail}`);
      }
    }
  }
  return lines.join('\n');
}

export function formatDiagnosticsJson(ctx: DiagnosticsContext): string {
  const generatedAt = ctx.generatedAt ?? new Date().toISOString();
  return JSON.stringify(
    {
      app: 'RokuCompose',
      generatedAt,
      activeErrorKind: ctx.activeErrorKind,
      activeDevice: ctx.activeDevice
        ? {
            id: ctx.activeDevice.id,
            displayName: getDeviceDisplayName(ctx.activeDevice),
            modelName: ctx.activeDevice.modelName,
            ip: ctx.activeDevice.ip,
            port: ctx.activeDevice.port,
            softwareVersion: ctx.activeDevice.softwareVersion,
            powerMode: ctx.activeDevice.powerMode,
          }
        : null,
      savedCount: ctx.savedCount,
      totalDiscoveredCount: ctx.totalDiscoveredCount,
      preferences: ctx.preferences,
      logs: ctx.logs.map((l) => ({
        ...l,
        level: getLogLevel(l),
      })),
    },
    null,
    2
  );
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ROKU_TV_INPUTS = [
  { key: 'InputTuner', label: 'Live TV Tuner', subtitle: 'Coaxial / Antenna' },
  { key: 'InputHDMI1', label: 'HDMI 1', subtitle: 'Game Console · 4K 120Hz' },
  { key: 'InputHDMI2', label: 'HDMI 2 (eARC)', subtitle: 'Soundbar / AV Receiver' },
  { key: 'InputHDMI3', label: 'HDMI 3', subtitle: 'Blu-ray Player' },
  { key: 'InputHDMI4', label: 'HDMI 4', subtitle: 'Desktop PC' },
  { key: 'InputAV1', label: 'AV / Composite', subtitle: 'Legacy Video Input' },
] as const;

export const INITIAL_DISCOVERED_DEVICES: RokuDevice[] = [
  {
    id: 'YH004A882193',
    friendlyName: 'Living Room TCL 65"',
    nickname: 'Living Room TV',
    modelName: 'TCL 65Q750G Roku TV',
    modelNumber: 'G216X',
    serialNumber: 'YH004A882193',
    ip: '192.168.1.42',
    port: 8060,
    isTv: true,
    softwareVersion: '14.1.4',
    powerMode: 'PowerOn',
    isSaved: true,
    isDefault: true,
    lastConnectedAt: Date.now() - 2 * 60 * 1000,
    volume: 34,
    muted: false,
    isPlaying: true,
    activeAppId: '12',
    activeInput: 'Netflix',
  },
  {
    id: 'X01200K7914B',
    friendlyName: 'Bedroom Roku Ultra',
    modelName: 'Roku Ultra 4K',
    modelNumber: '4802RW',
    serialNumber: 'X01200K7914B',
    ip: '192.168.1.87',
    port: 8060,
    isTv: false,
    softwareVersion: '14.0.9',
    powerMode: 'PowerOn',
    isSaved: true,
    isDefault: false,
    lastConnectedAt: Date.now() - 4 * 60 * 60 * 1000,
    volume: 22,
    muted: false,
    isPlaying: false,
    activeAppId: '837',
    activeInput: 'YouTube',
  },
  {
    id: 'S08Y3910421C',
    friendlyName: 'Office Roku Stick 4K',
    modelName: 'Streaming Stick 4K',
    modelNumber: '3820RW',
    serialNumber: 'S08Y3910421C',
    ip: '192.168.1.114',
    port: 8060,
    isTv: false,
    softwareVersion: '13.1.4',
    powerMode: 'PowerOn',
    isSaved: true,
    isDefault: false,
    lastConnectedAt: Date.now() - 18 * 60 * 1000,
    volume: 18,
    muted: false,
    isPlaying: true,
    activeAppId: '13',
    activeInput: 'Prime Video',
    linkedTv: null,
  },
];

export const SIMULATED_ROKU_APPS: RokuApp[] = [
  { id: '12', name: 'Netflix', version: '5.3.1', type: 'appl', accent: '#E50914', category: 'Streaming', initials: 'NF' },
  { id: '837', name: 'YouTube', version: '2.24.9', type: 'appl', accent: '#FF0033', category: 'Video', initials: 'YT' },
  { id: '13', name: 'Prime Video', version: '15.2.0', type: 'appl', accent: '#00A8E1', category: 'Streaming', initials: 'PV' },
  { id: '291097', name: 'Disney+', version: '1.52.4', type: 'appl', accent: '#113CCF', category: 'Streaming', initials: 'D+' },
  { id: '61322', name: 'Max', version: '57.1.0', type: 'appl', accent: '#2E5CFF', category: 'Streaming', initials: 'MX' },
  { id: '2285', name: 'Hulu', version: '6.94.2', type: 'appl', accent: '#1CE783', category: 'Streaming', initials: 'HU' },
  { id: '551012', name: 'Apple TV', version: '15.0.0', type: 'appl', accent: '#6B7280', category: 'Streaming', initials: 'AT' },
  { id: '22297', name: 'Spotify', version: '2.19.0', type: 'appl', accent: '#1DB954', category: 'Music', initials: 'SP' },
  { id: '13535', name: 'Plex', version: '7.31.1', type: 'appl', accent: '#E5A00D', category: 'Media Server', initials: 'PX' },
  { id: '593099', name: 'Peacock TV', version: '5.4.8', type: 'appl', accent: '#7C3AED', category: 'Streaming', initials: 'PC' },
  { id: '151908', name: 'The Roku Channel', version: '9.2.3', type: 'appl', accent: '#6C3C97', category: 'Live & Free', initials: 'RC' },
  { id: '41468', name: 'Tubi TV', version: '4.1.0', type: 'appl', accent: '#FA382F', category: 'Live & Free', initials: 'TB' },
];

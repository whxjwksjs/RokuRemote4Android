export type RokuPowerMode = 'PowerOn' | 'Ready' | 'Standby';

export type RokuErrorKind =
  | 'wifi_disconnected'
  | 'device_sleeping'
  | 'unreachable_ip'
  | 'invalid_ip';

export type RokuDirectionKey = 'Up' | 'Down' | 'Left' | 'Right' | 'Select';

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
  activeAppId?: string | null;
  activeInput?: string | null;
  volume?: number;
  muted?: boolean;
  isPlaying?: boolean;
}

export interface RokuApp {
  id: string;
  name: string;
  version: string;
  type: 'appl' | 'tvin';
  accent: string;
  category: string;
  initials: string;
}

export interface EcpLogEntry {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST' | 'UDP';
  url: string;
  status: number | 'SENT' | 'ERR';
  latencyMs: number;
  summary: string;
  responsePreview?: string;
}

export interface ProjectFile {
  path: string;
  group: 'Gradle & Root' | 'Manifest & Resources' | 'Data & Network' | 'ViewModel & Theme' | 'Compose UI';
  language: 'kotlin' | 'xml' | 'gradle' | 'toml' | 'markdown' | 'proguard';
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

export function triggerHapticFeedback(ms = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore if blocked by browser autoplay/gesture policies
    }
  }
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
    modelName: 'TCL 65Q750G Roku TV',
    modelNumber: 'G216X',
    serialNumber: 'YH004A882193',
    ip: '192.168.1.42',
    port: 8060,
    isTv: true,
    softwareVersion: '14.1.4',
    powerMode: 'PowerOn',
    isSaved: true,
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
    powerMode: 'Standby',
    isSaved: false,
    volume: 18,
    muted: true,
    isPlaying: false,
    activeAppId: null,
    activeInput: 'Home',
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

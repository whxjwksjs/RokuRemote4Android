import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateIpv4,
  isPrivateLanIp,
  encodeRokuLiteralChar,
  parseDeviceInfoXml,
  parseAppsXml,
  detectSwipeDirection,
  computeTextDiffToEcpKeys,
  getDeviceDisplayName,
  upsertSavedDevice,
  renameSavedDevice,
  removeSavedDevice,
  setDefaultSavedDevice,
  formatLastConnected,
  getReconnectDelayMs,
  pickInitialActiveDevice,
  filterLogs,
  formatDiagnosticsReport,
  formatDiagnosticsJson,
  classifyRokuCommand,
  resolveCommandTarget,
  linkDisplayTv,
  unlinkDisplayTv,
  DEFAULT_REMOTE_PREFERENCES,
  type EcpLogEntry,
  type LinkedTvConfig,
  type RokuDevice,
} from './rokuEcp';

const sampleDevice = (overrides: Partial<RokuDevice> = {}): RokuDevice => ({
  id: 'DEV-1',
  friendlyName: 'TCL 65" TV',
  modelName: 'TCL 65Q750G',
  modelNumber: 'G216X',
  serialNumber: 'DEV-1',
  ip: '192.168.1.42',
  port: 8060,
  isTv: true,
  softwareVersion: '14.1',
  powerMode: 'PowerOn',
  isSaved: true,
  ...overrides,
});

test('validateIpv4 validates standard IPv4 addresses and rejects malformed inputs', () => {
  assert.equal(validateIpv4('192.168.1.42'), true);
  assert.equal(validateIpv4('10.0.0.5'), true);
  assert.equal(validateIpv4('172.16.0.1'), true);
  assert.equal(validateIpv4('192.168.1.256'), false);
  assert.equal(validateIpv4('192.168.01.4'), false);
  assert.equal(validateIpv4('roku.local'), false);
  assert.equal(validateIpv4(''), false);
});

test('isPrivateLanIp accepts RFC1918 LAN ranges only', () => {
  assert.equal(isPrivateLanIp('192.168.1.42'), true);
  assert.equal(isPrivateLanIp('10.42.0.12'), true);
  assert.equal(isPrivateLanIp('172.16.5.9'), true);
  assert.equal(isPrivateLanIp('172.31.255.254'), true);
  assert.equal(isPrivateLanIp('172.32.0.1'), false);
  assert.equal(isPrivateLanIp('8.8.8.8'), false);
  assert.equal(isPrivateLanIp('127.0.0.1'), false);
});

test('encodeRokuLiteralChar encodes spaces, punctuation, and unicode safely', () => {
  assert.equal(encodeRokuLiteralChar('a'), 'a');
  assert.equal(encodeRokuLiteralChar(' '), '%20');
  assert.equal(encodeRokuLiteralChar('!'), '%21');
  assert.equal(encodeRokuLiteralChar('/'), '%2F');
  assert.equal(encodeRokuLiteralChar('*'), '%2A');
  assert.equal(encodeRokuLiteralChar('é'), '%C3%A9');
});

test('parseDeviceInfoXml parses Roku ECP device-info payload accurately', () => {
  const xml = `
    <device-info>
      <serial-number>YH004A882193</serial-number>
      <user-device-name>Living Room TCL 65&quot;</user-device-name>
      <model-name>TCL 65Q750G</model-name>
      <model-number>G216X</model-number>
      <software-version>14.1.4</software-version>
      <is-tv>true</is-tv>
      <power-mode>PowerOn</power-mode>
    </device-info>
  `;
  const parsed = parseDeviceInfoXml(xml, '192.168.1.42');
  assert.ok(parsed);
  assert.equal(parsed.friendlyName, 'Living Room TCL 65"');
  assert.equal(parsed.isTv, true);
  assert.equal(parsed.modelNumber, 'G216X');
  assert.equal(parsed.powerMode, 'PowerOn');
  assert.equal(parsed.ip, '192.168.1.42');
});

test('parseAppsXml extracts channel ids, names, versions, and types', () => {
  const xml = `
    <apps>
      <app id="12" type="appl" version="5.3.1">Netflix</app>
      <app id="tvinput.hdmi1" type="tvin" version="1.0.0">HDMI 1 &amp; Game</app>
    </apps>
  `;
  const apps = parseAppsXml(xml);
  assert.equal(apps.length, 2);
  assert.equal(apps[0].id, '12');
  assert.equal(apps[0].name, 'Netflix');
  assert.equal(apps[1].type, 'tvin');
  assert.equal(apps[1].name, 'HDMI 1 & Game');
});

test('detectSwipeDirection classifies tap vs cardinal swipes', () => {
  assert.equal(detectSwipeDirection(5, 10, 36), 'Select');
  assert.equal(detectSwipeDirection(60, 12, 36), 'Right');
  assert.equal(detectSwipeDirection(-55, -8, 36), 'Left');
  assert.equal(detectSwipeDirection(10, -70, 36), 'Up');
  assert.equal(detectSwipeDirection(4, 52, 36), 'Down');
});

test('computeTextDiffToEcpKeys emits Lit_ and Backspace commands', () => {
  assert.deepEqual(computeTextDiffToEcpKeys('go', 'go '), ['Lit_%20']);
  assert.deepEqual(computeTextDiffToEcpKeys('abc', 'a'), ['Backspace', 'Backspace']);
  assert.deepEqual(computeTextDiffToEcpKeys('cat', 'car'), ['Backspace', 'Lit_r']);
});

test('getDeviceDisplayName prefers custom nickname over factory friendly name', () => {
  assert.equal(getDeviceDisplayName(sampleDevice()), 'TCL 65" TV');
  assert.equal(getDeviceDisplayName(sampleDevice({ nickname: '  Main Room  ' })), 'Main Room');
  assert.equal(getDeviceDisplayName(sampleDevice({ nickname: '   ' })), 'TCL 65" TV');
});

test('upsertSavedDevice, renameSavedDevice, setDefaultSavedDevice, and removeSavedDevice manage saved lists cleanly', () => {
  const first = sampleDevice({ id: 'A', ip: '192.168.1.10', isDefault: true });
  const second = sampleDevice({ id: 'B', ip: '192.168.1.20', isSaved: false, isDefault: false });
  let list = upsertSavedDevice([first], second);
  assert.equal(list.length, 2);
  assert.equal(list.find((d) => d.id === 'B')?.isSaved, true);

  list = renameSavedDevice(list, 'B', 'Bedroom TV');
  assert.equal(list.find((d) => d.id === 'B')?.nickname, 'Bedroom TV');

  // Re-upserting with fresh discovery preserves custom nickname
  list = upsertSavedDevice(list, { ...second, friendlyName: 'Updated Roku Name', nickname: undefined });
  assert.equal(list.find((d) => d.id === 'B')?.nickname, 'Bedroom TV');

  // Default switching keeps only one default
  list = setDefaultSavedDevice(list, 'B');
  assert.equal(list.find((d) => d.id === 'B')?.isDefault, true);
  assert.equal(list.find((d) => d.id === 'A')?.isDefault, false);
  assert.equal(pickInitialActiveDevice(list)?.id, 'B');

  // Removing the default device promotes the remaining saved device
  list = removeSavedDevice(list, 'B');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'A');
  assert.equal(list[0].isDefault, true);
});

test('formatLastConnected produces readable relative timestamps', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatLastConnected(undefined, now), 'Never connected');
  assert.equal(formatLastConnected(now - 10_000, now), 'Just now');
  assert.equal(formatLastConnected(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatLastConnected(now - 3 * 3600_000, now), '3h ago');
  assert.equal(formatLastConnected(now - 26 * 3600_000, now), 'Yesterday');
  assert.equal(formatLastConnected(now - 4 * 86400_000, now), '4d ago');
});

test('getReconnectDelayMs applies capped exponential backoff', () => {
  assert.equal(getReconnectDelayMs(1), 1500);
  assert.equal(getReconnectDelayMs(2), 3000);
  assert.equal(getReconnectDelayMs(3), 6000);
  assert.equal(getReconnectDelayMs(4), 10000);
  assert.equal(getReconnectDelayMs(9), 10000);
});

test('filterLogs filters by level, protocol method, and search text', () => {
  const entries: EcpLogEntry[] = [
    { id: '1', timestamp: '12:00:00.000', method: 'UDP', url: '239.255.255.250:1900', status: 'SENT', latencyMs: 8, summary: 'SSDP scan' },
    { id: '2', timestamp: '12:00:01.000', method: 'POST', url: 'http://192.168.1.42:8060/keypress/Home', status: 200, latencyMs: 14, summary: 'Pressed Home' },
    { id: '3', timestamp: '12:00:02.000', method: 'POST', url: 'http://192.168.1.42:8060/keypress/Play', status: 'ERR', latencyMs: 2500, summary: 'Timeout', level: 'ERROR', errorDetail: 'SocketTimeoutException' },
  ];
  assert.equal(filterLogs(entries, 'ALL').length, 3);
  assert.equal(filterLogs(entries, 'ERRORS').length, 1);
  assert.equal(filterLogs(entries, 'ERRORS')[0].id, '3');
  assert.equal(filterLogs(entries, 'HTTP').length, 2);
  assert.equal(filterLogs(entries, 'UDP').length, 1);
  assert.equal(filterLogs(entries, 'ALL', 'sockettimeout').length, 1);
});

test('formatDiagnosticsReport and formatDiagnosticsJson emit complete diagnostics metadata', () => {
  const logs: EcpLogEntry[] = [
    {
      id: 'err-1',
      timestamp: '12:01:02.345',
      method: 'POST',
      url: 'http://192.168.1.42:8060/keypress/Play',
      status: 'ERR',
      latencyMs: 2500,
      summary: 'Connection timed out',
      level: 'ERROR',
      errorDetail: 'Verify Control by mobile apps is enabled',
    },
  ];
  const ctx = {
    generatedAt: '2026-12-29T20:10:00.000Z',
    activeDevice: sampleDevice({ nickname: 'Den TV' }),
    savedCount: 2,
    totalDiscoveredCount: 3,
    preferences: DEFAULT_REMOTE_PREFERENCES,
    activeErrorKind: 'unreachable_ip' as const,
    logs,
  };
  const txt = formatDiagnosticsReport(ctx);
  assert.match(txt, /RokuCompose Diagnostics Report/);
  assert.match(txt, /Den TV/);
  assert.match(txt, /1 errors, 0 warnings/);
  assert.match(txt, /detail: Verify Control by mobile apps is enabled/);

  const parsed = JSON.parse(formatDiagnosticsJson(ctx));
  assert.equal(parsed.app, 'RokuCompose');
  assert.equal(parsed.activeDevice.displayName, 'Den TV');
  assert.equal(parsed.logs[0].level, 'ERROR');
});

test('classifyRokuCommand separates streaming controls from TV hardware keys', () => {
  assert.equal(classifyRokuCommand('Power'), 'power');
  assert.equal(classifyRokuCommand('PowerOff'), 'power');
  assert.equal(classifyRokuCommand('VolumeUp'), 'volume');
  assert.equal(classifyRokuCommand('VolumeMute'), 'volume');
  assert.equal(classifyRokuCommand('InputHDMI2'), 'input');
  assert.equal(classifyRokuCommand('Up'), 'playback_nav');
  assert.equal(classifyRokuCommand('Home'), 'playback_nav');
  assert.equal(classifyRokuCommand('Play'), 'playback_nav');
});

test('resolveCommandTarget routes Power/Volume/Input to linked Roku TV while keeping D-Pad on stick', () => {
  const stick = sampleDevice({
    id: 'STICK-1',
    friendlyName: 'Office Roku Stick 4K',
    ip: '192.168.1.114',
    isTv: false,
    linkedTv: null,
  });

  // Unlinked stick warns on TV hardware commands
  const unlinkedPower = resolveCommandTarget(stick, 'Power');
  assert.equal(unlinkedPower.role, 'roku_primary');
  assert.ok(unlinkedPower.unlinkedWarning);

  // Link to a Roku TV
  const rokuTvLink: LinkedTvConfig = {
    label: 'Living Room TV',
    ip: '192.168.1.42',
    port: 8060,
    deviceId: 'TV-1',
    stickHdmiPort: 1,
    switchInputOnWake: true,
  };
  const linkedList = linkDisplayTv([stick], 'STICK-1', rokuTvLink);
  const linkedStick = linkedList[0];

  const navTarget = resolveCommandTarget(linkedStick, 'Right');
  assert.equal(navTarget.role, 'roku_primary');
  assert.equal(navTarget.url, 'http://192.168.1.114:8060/keypress/Right');

  const tvPowerTarget = resolveCommandTarget(linkedStick, 'PowerOff');
  assert.equal(tvPowerTarget.role, 'linked_tv');
  assert.equal(tvPowerTarget.url, 'http://192.168.1.42:8060/keypress/PowerOff');
  assert.equal(tvPowerTarget.unlinkedWarning, undefined);

  const tvInputTarget = resolveCommandTarget(linkedStick, 'InputHDMI2');
  assert.equal(tvInputTarget.role, 'linked_tv');
  assert.equal(tvInputTarget.url, 'http://192.168.1.42:8060/keypress/InputHDMI2');

  // Unlinking restores stick-only routing
  const unlinkedAgain = unlinkDisplayTv(linkedList, 'STICK-1')[0];
  assert.equal(unlinkedAgain.linkedTv, null);
  assert.ok(resolveCommandTarget(unlinkedAgain, 'InputHDMI1').unlinkedWarning);
});


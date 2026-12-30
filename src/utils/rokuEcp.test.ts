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
} from './rokuEcp';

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

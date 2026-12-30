import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CornerDownLeft,
  Delete,
  Link2,
  Pencil,
  RefreshCw,
  Star,
  Trash2,
  Tv,
  Unlink,
  X,
} from 'lucide-react';
import {
  ROKU_TV_INPUTS,
  computeTextDiffToEcpKeys,
  formatLastConnected,
  getDeviceDisplayName,
  isPrivateLanIp,
  validateIpv4,
  type LinkedTvConfig,
  type RemotePreferences,
  type RokuDevice,
} from '../utils/rokuEcp';

interface DeviceSwitcherOverlayProps {
  open: boolean;
  devices: RokuDevice[];
  activeDeviceId: string | null;
  isScanning: boolean;
  preferences: RemotePreferences;
  onScan: () => void;
  onSelect: (device: RokuDevice) => void;
  onSaveDevice: (device: RokuDevice) => void;
  onRename: (deviceId: string, nickname: string) => void;
  onSetDefault: (deviceId: string) => void;
  onDelete: (deviceId: string) => void;
  onTogglePreference: (key: keyof Pick<RemotePreferences, 'autoReconnect' | 'autoScanOnLaunch' | 'hapticsEnabled' | 'keepScreenAwake'>) => void;
  onAddManualIp: (ip: string, nickname?: string) => void;
  onOpenLinkTv: (device: RokuDevice) => void;
  onClose: () => void;
}

export function DeviceSwitcherOverlay({
  open,
  devices,
  activeDeviceId,
  isScanning,
  preferences,
  onScan,
  onSelect,
  onSaveDevice,
  onRename,
  onSetDefault,
  onDelete,
  onTogglePreference,
  onAddManualIp,
  onOpenLinkTv,
  onClose,
}: DeviceSwitcherOverlayProps) {
  const [manualIp, setManualIp] = useState('');
  const [manualName, setManualName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (!open) return null;

  const savedDevices = devices.filter((d) => d.isSaved);
  const discoveredOnly = devices.filter((d) => !d.isSaved);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualIp.trim();
    if (!validateIpv4(trimmed) || !isPrivateLanIp(trimmed)) {
      setError('Enter a private LAN IPv4 (192.168.x.x, 10.x.x.x, or 172.16–31.x.x).');
      return;
    }
    setError(null);
    onAddManualIp(trimmed, manualName.trim() || undefined);
    setManualIp('');
    setManualName('');
  };

  const commitRename = (deviceId: string) => {
    onRename(deviceId, draftName);
    setEditingId(null);
    setDraftName('');
  };

  const startRename = (device: RokuDevice) => {
    setEditingId(device.id);
    setDraftName(getDeviceDisplayName(device));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Roku device switcher"
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/70 backdrop-blur-[2px]"
    >
      <div className="max-h-[90%] overflow-y-auto rounded-t-[24px] bg-[#141720] border-t border-white/10 p-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[#F1F3F7]">Roku devices</h3>
            <p className="text-[11px] text-[#94A3B8]">
              {savedDevices.length} saved · {discoveredOnly.length} nearby
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onScan}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D212C] px-2.5 py-1.5 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#252A38] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning' : 'Scan Wi-Fi'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close device switcher"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Saved Devices */}
        {savedDevices.length > 0 && (
          <div className="mb-3">
            <p className="text-[11px] font-medium text-[#94A3B8] mb-1">Saved TVs &amp; players</p>
            <ul className="divide-y divide-white/[0.06]">
              {savedDevices.map((device) => {
                const isActive = device.id === activeDeviceId;
                const displayName = getDeviceDisplayName(device);
                const isEditing = editingId === device.id;

                return (
                  <li key={device.id} className="py-2">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(device.id);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setEditingId(null);
                              setDraftName('');
                            }
                          }}
                          placeholder={device.friendlyName}
                          aria-label={`Rename ${displayName}`}
                          autoFocus
                          className="h-9 flex-1 min-w-0 rounded-lg bg-[#0A0B0F] border border-[#7C3AED] px-2.5 text-[12.5px] text-[#F1F3F7]"
                        />
                        <button
                          type="submit"
                          aria-label="Save device name"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-white hover:bg-[#6D28D9]"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D212C] text-[#94A3B8] hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelect(device)}
                          className="flex flex-1 min-w-0 items-center gap-2.5 text-left rounded-lg py-0.5 pr-1 hover:opacity-90"
                        >
                          <Tv className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#A78BFA]' : 'text-[#64748B]'}`} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-[#F1F3F7]">
                              {displayName}
                              {isActive && <span className="ml-1.5 text-[10px] font-normal text-[#A78BFA]">Active</span>}
                            </p>
                            <p className="truncate text-[10.5px] text-[#94A3B8] font-mono tabular-nums">
                              {device.ip} · {formatLastConnected(device.lastConnectedAt)}
                            </p>
                          </div>
                        </button>
                        {!device.isTv && (
                          <button
                            type="button"
                            onClick={() => onOpenLinkTv(device)}
                            aria-label={device.linkedTv ? `Manage linked TV for ${displayName}` : `Link display TV to ${displayName}`}
                            title={device.linkedTv ? `Linked TV: ${device.linkedTv.label}` : 'Link Display TV (Power, Vol, Input)'}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/[0.06] ${
                              device.linkedTv ? 'text-[#22C55E]' : 'text-[#64748B] hover:text-[#A78BFA]'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSetDefault(device.id)}
                          aria-label={device.isDefault ? `${displayName} is default startup device` : `Set ${displayName} as default`}
                          aria-pressed={Boolean(device.isDefault)}
                          title={device.isDefault ? 'Default on launch' : 'Set as default on launch'}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/[0.06] ${
                            device.isDefault ? 'text-[#F59E0B]' : 'text-[#64748B] hover:text-[#F59E0B]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" fill={device.isDefault ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(device)}
                          aria-label={`Rename ${displayName}`}
                          title="Rename"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-white/[0.06] hover:text-white"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(device.id)}
                          aria-label={`Remove ${displayName}`}
                          title="Remove from saved list"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-white/[0.06] hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Discovered (Unsaved) Devices */}
        {discoveredOnly.length > 0 && (
          <div className="mb-3 border-t border-white/[0.06] pt-2.5">
            <p className="text-[11px] font-medium text-[#94A3B8] mb-1">Discovered on Wi-Fi</p>
            <ul className="divide-y divide-white/[0.06]">
              {discoveredOnly.map((device) => (
                <li key={device.id} className="flex items-center gap-2 py-2">
                  <button
                    type="button"
                    onClick={() => onSelect(device)}
                    className="flex flex-1 min-w-0 items-center gap-2.5 text-left rounded-lg py-0.5 hover:opacity-90"
                  >
                    <Tv className="w-4 h-4 shrink-0 text-[#64748B]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#F1F3F7]">
                        {device.friendlyName}
                      </p>
                      <p className="truncate text-[10.5px] text-[#94A3B8] font-mono tabular-nums">
                        {device.modelName} · {device.ip}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveDevice(device)}
                    aria-label={`Save ${device.friendlyName}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[11px] font-medium text-[#E2E8F0] hover:border-[#7C3AED]/60 shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    Save
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Manual IP + Optional Nickname */}
        <form onSubmit={handleManualSubmit} className="space-y-2 border-t border-white/[0.08] pt-3">
          <label htmlFor="manual-ip-field" className="block text-[12px] font-medium text-[#CBD5E1]">
            Add device by IP
          </label>
          <input
            type="text"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            placeholder="Custom name (optional, e.g. Patio TV)"
            aria-label="Custom name for manual Roku device"
            className="h-9 w-full rounded-xl bg-[#0A0B0F] border border-white/[0.08] px-3 text-[12.5px] text-[#F1F3F7] placeholder:text-[#64748B]"
          />
          <div className="flex gap-2">
            <input
              id="manual-ip-field"
              type="text"
              value={manualIp}
              onChange={(e) => {
                setManualIp(e.target.value);
                if (error) setError(null);
              }}
              placeholder="192.168.1.55"
              className="h-9 flex-1 min-w-0 rounded-xl bg-[#0A0B0F] border border-white/[0.1] px-3 font-mono text-[12.5px] text-[#F1F3F7] placeholder:text-[#64748B]"
            />
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#7C3AED] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0"
            >
              Add
            </button>
          </div>
          {error && <p className="text-[11px] text-[#FCA5A5]">{error}</p>}
        </form>

        {/* Quality of Life Preferences */}
        <div className="mt-3 border-t border-white/[0.08] pt-3 space-y-2">
          <p className="text-[12px] font-medium text-[#CBD5E1]">Connection preferences</p>
          {(
            [
              { key: 'autoReconnect', label: 'Auto-reconnect on drop', desc: 'Retry with exponential backoff' },
              { key: 'autoScanOnLaunch', label: 'Auto-scan Wi-Fi on launch', desc: 'Find new Rokus automatically' },
              { key: 'hapticsEnabled', label: 'Haptic button feedback', desc: 'Vibrate on keypress' },
            ] as const
          ).map((item) => {
            const enabled = preferences[item.key];
            return (
              <div key={item.key} className="flex items-center justify-between gap-3 py-1">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-[#E2E8F0]">{item.label}</p>
                  <p className="text-[10.5px] text-[#64748B]">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={() => onTogglePreference(item.key)}
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                    enabled ? 'bg-[#7C3AED]' : 'bg-[#252A38]'
                  }`}
                >
                  <span
                    className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface KeyboardOverlayProps {
  open: boolean;
  onEmitEcpKey: (key: string) => void;
  onClose: () => void;
}

export function KeyboardOverlay({ open, onEmitEcpKey, onClose }: KeyboardOverlayProps) {
  const [text, setText] = useState('');
  const prevRef = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setText('');
      prevRef.current = '';
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    const keys = computeTextDiffToEcpKeys(prevRef.current, next);
    prevRef.current = next;
    setText(next);
    for (const k of keys) {
      onEmitEcpKey(k);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Real-time keyboard text input"
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full rounded-2xl bg-[#141720] border border-white/10 p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-[15px] font-semibold text-[#F1F3F7]">Keyboard input</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard input"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[12px] text-[#94A3B8] mb-3">
          Streams characters in real time as <span className="font-mono text-[#CBD5E1]">POST /keypress/Lit_...</span>
        </p>

        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onEmitEcpKey('Enter');
              onClose();
            }
          }}
          placeholder="Type movie, show, or search term..."
          aria-label="Text to send to Roku"
          className="h-11 w-full rounded-xl bg-[#0A0B0F] border border-white/[0.12] px-3 text-[14px] text-[#F1F3F7] placeholder:text-[#64748B]"
        />

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              const next = text.slice(0, -1);
              prevRef.current = next;
              setText(next);
              onEmitEcpKey('Backspace');
            }}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1D212C] border border-white/[0.08] text-[13px] font-medium text-[#E2E8F0] hover:bg-[#252A38]"
          >
            <Delete className="w-4 h-4" />
            Backspace
          </button>
          <button
            type="button"
            onClick={() => {
              onEmitEcpKey('Enter');
              onClose();
            }}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] text-[13px] font-medium text-white hover:bg-[#6D28D9]"
          >
            <CornerDownLeft className="w-4 h-4" />
            Enter
          </button>
        </div>
      </div>
    </div>
  );
}

interface InputSwitcherOverlayProps {
  open: boolean;
  activeInput: string | null;
  onSelect: (key: string, label: string) => void;
  onClose: () => void;
}

export function InputSwitcherOverlay({
  open,
  activeInput,
  onSelect,
  onClose,
}: InputSwitcherOverlayProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Switch Roku TV input"
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/70 backdrop-blur-[2px]"
    >
      <div className="rounded-t-[24px] bg-[#141720] border-t border-white/10 p-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-[15px] font-semibold text-[#F1F3F7]">Switch TV input</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close input switcher"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="divide-y divide-white/[0.06]">
          {ROKU_TV_INPUTS.map((input) => {
            const selected = activeInput === input.label;
            return (
              <li key={input.key}>
                <button
                  type="button"
                  onClick={() => onSelect(input.key, input.label)}
                  className="flex w-full items-center justify-between py-3 text-left hover:bg-white/[0.03] rounded-lg px-1"
                >
                  <div>
                    <p className="text-[13px] font-medium text-[#F1F3F7]">{input.label}</p>
                    <p className="text-[11px] text-[#94A3B8]">{input.subtitle}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[#A78BFA]">
                    {selected ? 'Active' : input.key}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

interface LinkDisplayTvOverlayProps {
  open: boolean;
  primaryDevice: RokuDevice | null;
  availableRokuTvs: RokuDevice[];
  onSaveLink: (primaryDeviceId: string, config: LinkedTvConfig) => void;
  onUnlink: (primaryDeviceId: string) => void;
  onClose: () => void;
}

export function LinkDisplayTvOverlay({
  open,
  primaryDevice,
  availableRokuTvs,
  onSaveLink,
  onUnlink,
  onClose,
}: LinkDisplayTvOverlayProps) {
  const existing = primaryDevice?.linkedTv ?? null;
  const [selectedRokuTvId, setSelectedRokuTvId] = useState<string>(
    existing?.deviceId ?? availableRokuTvs[0]?.id ?? ''
  );
  const [manualLabel, setManualLabel] = useState('');
  const [manualIp, setManualIp] = useState('');
  const [useManual, setUseManual] = useState(false);
  const [hdmiPort, setHdmiPort] = useState<number>(existing?.stickHdmiPort ?? 1);
  const [switchOnWake, setSwitchOnWake] = useState<boolean>(existing?.switchInputOnWake ?? true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const current = primaryDevice?.linkedTv ?? null;
    const matchesDiscovered = current?.deviceId
      ? availableRokuTvs.some((t) => t.id === current.deviceId)
      : false;
    setSelectedRokuTvId(current?.deviceId ?? availableRokuTvs[0]?.id ?? '');
    setUseManual(Boolean(current && !matchesDiscovered) || availableRokuTvs.length === 0);
    setManualLabel(current && !matchesDiscovered ? current.label : '');
    setManualIp(current && !matchesDiscovered ? current.ip : '');
    setHdmiPort(current?.stickHdmiPort ?? 1);
    setSwitchOnWake(current?.switchInputOnWake ?? true);
    setFormError(null);
  }, [open, primaryDevice, availableRokuTvs]);

  if (!open || !primaryDevice) return null;

  const stickName = getDeviceDisplayName(primaryDevice);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!useManual) {
      const target = availableRokuTvs.find((t) => t.id === selectedRokuTvId);
      if (!target) {
        setFormError('Select a Roku TV from your Wi-Fi list, or enter its IP manually.');
        return;
      }
      onSaveLink(primaryDevice.id, {
        label: getDeviceDisplayName(target),
        ip: target.ip,
        port: target.port || 8060,
        deviceId: target.id,
        stickHdmiPort: hdmiPort,
        switchInputOnWake: switchOnWake,
      });
      onClose();
      return;
    }

    const cleanIp = manualIp.trim();
    if (!validateIpv4(cleanIp) || !isPrivateLanIp(cleanIp)) {
      setFormError('Enter a private LAN IPv4 (192.168.x.x, 10.x.x.x, or 172.16–31.x.x).');
      return;
    }
    onSaveLink(primaryDevice.id, {
      label: manualLabel.trim().slice(0, 36) || `Roku TV (${cleanIp})`,
      ip: cleanIp,
      port: 8060,
      stickHdmiPort: hdmiPort,
      switchInputOnWake: switchOnWake,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Link Roku TV for hybrid remote control"
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/75 backdrop-blur-[2px]"
    >
      <div className="max-h-[92%] overflow-y-auto rounded-t-[24px] bg-[#141720] border-t border-white/10 p-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />
        <div className="flex items-center justify-between mb-1">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-[#F1F3F7]">Link Roku TV</h3>
            <p className="text-[11px] text-[#94A3B8] truncate">
              Route Power, Volume &amp; Inputs for {stickName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close link Roku TV"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mb-3 text-[11.5px] leading-relaxed text-[#94A3B8]">
          D-Pad, playback, keyboard &amp; apps stay on your Roku stick. Hardware keys route to this Roku TV via ECP.
        </p>

        {/* Source selector: discovered Roku TVs vs manual IP */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0D1017] p-1 border border-white/[0.06] mb-3">
          <button
            type="button"
            onClick={() => {
              setUseManual(false);
              setFormError(null);
            }}
            className={`h-8 rounded-lg text-[12px] font-medium transition-colors ${
              !useManual ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Discovered TVs
          </button>
          <button
            type="button"
            onClick={() => {
              setUseManual(true);
              setFormError(null);
            }}
            className={`h-8 rounded-lg text-[12px] font-medium transition-colors ${
              useManual ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Enter TV IP
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          {!useManual ? (
            <div className="space-y-1.5">
              <p className="text-[11.5px] font-medium text-[#CBD5E1]">Choose a Roku TV on your Wi-Fi</p>
              {availableRokuTvs.length === 0 ? (
                <p className="rounded-xl bg-[#0D1017] border border-white/[0.06] p-3 text-[11.5px] text-[#94A3B8]">
                  No Roku TVs discovered yet. Scan Wi-Fi or switch to Enter TV IP.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {availableRokuTvs.map((tv) => {
                    const selected = selectedRokuTvId === tv.id;
                    return (
                      <button
                        key={tv.id}
                        type="button"
                        onClick={() => {
                          setSelectedRokuTvId(tv.id);
                          setFormError(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'bg-[#7C3AED]/15 border-[#7C3AED] text-white'
                            : 'bg-[#0D1017] border-white/[0.06] text-[#CBD5E1] hover:border-white/[0.15]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium">{getDeviceDisplayName(tv)}</p>
                          <p className="font-mono text-[10.5px] text-[#94A3B8] tabular-nums">{tv.ip}:8060</p>
                        </div>
                        {selected && <Check className="w-4 h-4 shrink-0 text-[#A78BFA]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={manualLabel}
                onChange={(e) => setManualLabel(e.target.value)}
                placeholder="TV label (optional, e.g. Living Room TCL)"
                aria-label="Linked Roku TV label"
                className="h-9 w-full rounded-xl bg-[#0A0B0F] border border-white/[0.1] px-3 text-[12.5px] text-[#F1F3F7] placeholder:text-[#64748B]"
              />
              <input
                type="text"
                value={manualIp}
                onChange={(e) => {
                  setManualIp(e.target.value);
                  setFormError(null);
                }}
                placeholder="Roku TV IP (e.g. 192.168.1.42)"
                aria-label="Linked Roku TV IP address"
                className="h-9 w-full rounded-xl bg-[#0A0B0F] border border-white/[0.1] px-3 font-mono text-[12.5px] text-[#F1F3F7] placeholder:text-[#64748B]"
              />
            </div>
          )}

          {/* HDMI Port where stick is plugged in */}
          <div>
            <p className="text-[11.5px] font-medium text-[#CBD5E1] mb-1.5">
              HDMI port for {stickName}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((port) => (
                <button
                  key={port}
                  type="button"
                  onClick={() => setHdmiPort(port)}
                  className={`h-8 rounded-lg border text-[12px] font-medium transition-colors ${
                    hdmiPort === port
                      ? 'bg-[#7C3AED] border-[#8B5CF6] text-white'
                      : 'bg-[#0D1017] border-white/[0.08] text-[#CBD5E1] hover:bg-[#1D212C]'
                  }`}
                >
                  HDMI {port}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-0.5">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[#E2E8F0]">Auto-switch to HDMI {hdmiPort} on wake</p>
              <p className="text-[10.5px] text-[#64748B]">Jump straight to your Roku stick input</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={switchOnWake}
              aria-label="Auto-switch to Roku HDMI port on wake"
              onClick={() => setSwitchOnWake((v) => !v)}
              className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                switchOnWake ? 'bg-[#7C3AED]' : 'bg-[#252A38]'
              }`}
            >
              <span
                className={`block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  switchOnWake ? 'translate-x-[18px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>

          {formError && <p className="text-[11px] text-[#FCA5A5]">{formError}</p>}

          <div className="flex items-center gap-2 pt-1">
            {existing && (
              <button
                type="button"
                onClick={() => {
                  onUnlink(primaryDevice.id);
                  onClose();
                }}
                aria-label="Unlink Roku TV"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1D212C] border border-white/[0.08] px-3 text-[12px] font-medium text-[#FCA5A5] hover:bg-[#252A38] whitespace-nowrap"
              >
                <Unlink className="w-3.5 h-3.5" />
                Unlink
              </button>
            )}
            <button
              type="submit"
              className="h-10 flex-1 rounded-xl bg-[#7C3AED] px-4 text-[13px] font-semibold text-white hover:bg-[#6D28D9]"
            >
              {existing ? 'Update link' : 'Save linked TV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

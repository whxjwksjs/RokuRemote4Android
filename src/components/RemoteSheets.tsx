import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CornerDownLeft,
  Delete,
  RefreshCw,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  ROKU_TV_INPUTS,
  computeTextDiffToEcpKeys,
  isPrivateLanIp,
  validateIpv4,
  type RokuDevice,
} from '../utils/rokuEcp';

interface DeviceSwitcherOverlayProps {
  open: boolean;
  devices: RokuDevice[];
  activeDeviceId: string | null;
  isScanning: boolean;
  onScan: () => void;
  onSelect: (device: RokuDevice) => void;
  onDelete: (deviceId: string) => void;
  onAddManualIp: (ip: string) => void;
  onClose: () => void;
}

export function DeviceSwitcherOverlay({
  open,
  devices,
  activeDeviceId,
  isScanning,
  onScan,
  onSelect,
  onDelete,
  onAddManualIp,
  onClose,
}: DeviceSwitcherOverlayProps) {
  const [manualIp, setManualIp] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualIp.trim();
    if (!validateIpv4(trimmed) || !isPrivateLanIp(trimmed)) {
      setError('Enter a private LAN IPv4 (192.168.x.x, 10.x.x.x, or 172.16–31.x.x).');
      return;
    }
    setError(null);
    onAddManualIp(trimmed);
    setManualIp('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Roku device switcher"
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/70 backdrop-blur-[2px]"
    >
      <div className="max-h-[85%] overflow-y-auto rounded-t-[24px] bg-[#141720] border-t border-white/10 p-4">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[15px] font-semibold text-[#F1F3F7]">Roku devices</h3>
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

        <ul className="divide-y divide-white/[0.06] mb-4">
          {devices.map((device) => {
            const isActive = device.id === activeDeviceId;
            return (
              <li key={device.id} className="flex items-center gap-2 py-2.5">
                <button
                  type="button"
                  onClick={() => onSelect(device)}
                  className="flex flex-1 min-w-0 items-center gap-3 text-left rounded-lg py-0.5 hover:opacity-90"
                >
                  <Tv className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#A78BFA]' : 'text-[#64748B]'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[#F1F3F7]">
                      {device.friendlyName}
                    </p>
                    <p className="truncate text-[11px] text-[#94A3B8] font-mono tabular-nums">
                      {device.modelName} · {device.ip}
                    </p>
                  </div>
                </button>
                {isActive ? (
                  <Check className="w-4 h-4 shrink-0 text-[#A78BFA]" aria-label="Active device" />
                ) : (
                  <button
                    type="button"
                    onClick={() => onDelete(device.id)}
                    aria-label={`Forget ${device.friendlyName}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-white/[0.06] hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleManualSubmit} className="space-y-2 border-t border-white/[0.08] pt-3">
          <label htmlFor="manual-ip-field" className="block text-[12px] font-medium text-[#CBD5E1]">
            Connect by manual IP
          </label>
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
              className="h-10 flex-1 min-w-0 rounded-xl bg-[#0A0B0F] border border-white/[0.1] px-3 font-mono text-[13px] text-[#F1F3F7] placeholder:text-[#64748B]"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#7C3AED] px-4 text-[13px] font-medium text-white hover:bg-[#6D28D9] whitespace-nowrap shrink-0"
            >
              Connect
            </button>
          </div>
          {error && <p className="text-[11px] text-[#FCA5A5]">{error}</p>}
        </form>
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

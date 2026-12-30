import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Rewind,
  Home,
  Keyboard,
  Link2,
  Move,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Star,
  Tv,
  Volume2,
  Volume1,
  VolumeX,
  WifiOff,
  Moon,
} from 'lucide-react';
import {
  detectSwipeDirection,
  getDeviceDisplayName,
  triggerHapticFeedback,
  type RokuApp,
  type RokuDevice,
  type RokuErrorKind,
} from '../utils/rokuEcp';

interface PhoneRemoteProps {
  activeDevice: RokuDevice | null;
  apps: RokuApp[];
  activeTab: 'remote' | 'apps';
  onTabChange: (tab: 'remote' | 'apps') => void;
  touchpadMode: boolean;
  onToggleTouchpad: () => void;
  hapticsEnabled: boolean;
  errorKind: RokuErrorKind | null;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
  onCancelReconnect: () => void;
  onRetry: () => void;
  onKeyPress: (key: string) => void;
  onKeyHoldStart: (key: string) => void;
  onKeyHoldStop: (key: string) => void;
  onPowerToggle: () => void;
  onOpenDevices: () => void;
  onOpenKeyboard: () => void;
  onOpenInputs: () => void;
  onOpenLinkTv: () => void;
  onLaunchApp: (app: RokuApp) => void;
  onRefreshApps: () => void;
  isRefreshingApps: boolean;
  lastLaunchedToast: string | null;
  children?: React.ReactNode;
}

export function PhoneRemote({
  activeDevice,
  apps,
  activeTab,
  onTabChange,
  touchpadMode,
  onToggleTouchpad,
  hapticsEnabled,
  errorKind,
  reconnectAttempt,
  maxReconnectAttempts,
  onCancelReconnect,
  onRetry,
  onKeyPress,
  onKeyHoldStart,
  onKeyHoldStop,
  onPowerToggle,
  onOpenDevices,
  onOpenKeyboard,
  onOpenInputs,
  onOpenLinkTv,
  onLaunchApp,
  onRefreshApps,
  isRefreshingApps,
  lastLaunchedToast,
  children,
}: PhoneRemoteProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [lastSwipeLabel, setLastSwipeLabel] = useState('Swipe to navigate · Tap for OK');
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const swipeFiredRef = useRef(false);

  const filteredApps = searchQuery.trim()
    ? apps.filter((a) =>
        a.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        a.category.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : apps;

  const isPoweredOn = activeDevice?.powerMode !== 'Standby';
  const isMuted = Boolean(activeDevice?.muted);
  const isPlaying = Boolean(activeDevice?.isPlaying);

  const handleHoldStart = (key: string) => {
    setPressedKey(key);
    triggerHapticFeedback(10, hapticsEnabled);
    onKeyHoldStart(key);
  };

  const handleHoldEnd = (key: string) => {
    if (pressedKey === key) setPressedKey(null);
    onKeyHoldStop(key);
  };

  const handleQuickPress = (key: string, ms = 12) => {
    triggerHapticFeedback(ms, hapticsEnabled);
    onKeyPress(key);
  };

  const onTouchpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    swipeOriginRef.current = { x: e.clientX, y: e.clientY };
    swipeFiredRef.current = false;
  };

  const onTouchpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeOriginRef.current || swipeFiredRef.current) return;
    const dx = e.clientX - swipeOriginRef.current.x;
    const dy = e.clientY - swipeOriginRef.current.y;
    if (Math.abs(dx) >= 34 || Math.abs(dy) >= 34) {
      const dir = detectSwipeDirection(dx, dy, 34);
      swipeFiredRef.current = true;
      setLastSwipeLabel(`Sent ${dir}`);
      handleQuickPress(dir, 10);
    }
  };

  const onTouchpadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeOriginRef.current) return;
    const dx = e.clientX - swipeOriginRef.current.x;
    const dy = e.clientY - swipeOriginRef.current.y;
    if (!swipeFiredRef.current && Math.abs(dx) < 34 && Math.abs(dy) < 34) {
      setLastSwipeLabel('Sent Select');
      handleQuickPress('Select', 16);
    }
    swipeOriginRef.current = null;
    swipeFiredRef.current = false;
  };

  const displayName = activeDevice ? getDeviceDisplayName(activeDevice) : 'Select Roku';

  const errorBanner = errorKind
    ? (() => {
        if (errorKind === 'wifi_disconnected') {
          return {
            icon: <WifiOff className="w-4 h-4 shrink-0 text-[#EF4444]" />,
            title: 'Wi-Fi disconnected',
            body:
              reconnectAttempt > 0
                ? `Auto-reconnecting (attempt ${reconnectAttempt} of ${maxReconnectAttempts})...`
                : 'Reconnect this device to the same local network as your Roku.',
            tone: 'border-[#EF4444]/40',
            titleColor: 'text-[#FCA5A5]',
          };
        }
        if (errorKind === 'device_sleeping') {
          return {
            icon: <Moon className="w-4 h-4 shrink-0 text-[#F59E0B]" />,
            title: `${displayName} is in standby`,
            body: 'Press Power to wake or retry once the TV turns on.',
            tone: 'border-[#F59E0B]/40',
            titleColor: 'text-[#FCD34D]',
          };
        }
        return {
          icon: <AlertTriangle className="w-4 h-4 shrink-0 text-[#EF4444]" />,
          title: `Cannot reach ${activeDevice?.ip ?? 'host'}:8060`,
          body:
            reconnectAttempt > 0
              ? `Auto-reconnecting (attempt ${reconnectAttempt} of ${maxReconnectAttempts})...`
              : 'Verify IP and confirm Control by mobile apps is enabled in Roku Settings.',
          tone: 'border-[#EF4444]/40',
          titleColor: 'text-[#FCA5A5]',
        };
      })()
    : null;

  return (
    <div className="relative mx-auto w-full max-w-[368px] rounded-[36px] bg-[#111319] p-[10px] border border-white/10 shadow-[0_32px_80px_rgba(0,0,0,0.6)]">
      {/* Inner Android screen */}
      <div className="relative flex flex-col h-[700px] overflow-hidden rounded-[26px] bg-[#0A0B0F] border border-white/[0.06]">
        {/* Subtle Android status bar */}
        <div className="flex items-center justify-between px-5 pt-2.5 pb-1 text-[11px] font-medium text-[#94A3B8] tabular-nums select-none">
          <span>6:37</span>
          <div className="h-3.5 w-16 rounded-full bg-[#161922]" aria-hidden="true" />
          <span>Wi-Fi</span>
        </div>

        {/* Compose TopAppBar with active device dropdown */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(8);
              onOpenDevices();
            }}
            aria-label="Switch active Roku device"
            className="flex items-center gap-2.5 min-w-0 text-left rounded-xl px-2 py-1.5 -ml-2 hover:bg-white/[0.05] transition-colors"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/15 text-[#A78BFA]">
              <Tv className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="truncate text-[14px] font-semibold text-[#F1F3F7] leading-tight">
                  {displayName}
                </span>
                <ChevronDown className="w-4 h-4 shrink-0 text-[#94A3B8]" />
              </div>
              <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums truncate">
                {activeDevice
                  ? activeDevice.linkedTv && !activeDevice.isTv
                    ? `TV: ${activeDevice.linkedTv.label}`
                    : `${activeDevice.ip}:8060`
                  : 'Tap to discover'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(18);
              onPowerToggle();
            }}
            aria-label={
              activeDevice?.linkedTv && !activeDevice.isTv
                ? `Turn ${activeDevice.linkedTv.label} ${isPoweredOn ? 'off' : 'on'}`
                : isPoweredOn
                ? 'Turn Roku off'
                : 'Turn Roku on'
            }
            title={
              activeDevice?.linkedTv && !activeDevice.isTv
                ? `Power via linked TV: ${activeDevice.linkedTv.label}`
                : undefined
            }
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
              isPoweredOn
                ? 'bg-[#1D212C] border-white/[0.08] text-[#EF4444] hover:bg-[#EF4444]/15'
                : 'bg-[#161922] border-white/[0.06] text-[#94A3B8] hover:text-white'
            }`}
          >
            <Power className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Scrollable screen body */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {errorBanner && (
            <div className={`mb-3 rounded-2xl bg-[#141720] border ${errorBanner.tone} p-3`}>
              <div className="flex items-start gap-2.5">
                {errorBanner.icon}
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] font-semibold ${errorBanner.titleColor}`}>
                    {errorBanner.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
                    {errorBanner.body}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onRetry}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#6D28D9] transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${reconnectAttempt > 0 ? 'animate-spin' : ''}`} />
                      {reconnectAttempt > 0 ? 'Retry now' : 'Retry connection'}
                    </button>
                    {reconnectAttempt > 0 && (
                      <button
                        type="button"
                        onClick={onCancelReconnect}
                        className="rounded-lg bg-[#1D212C] px-2.5 py-1.5 text-[12px] font-medium text-[#CBD5E1] hover:text-white whitespace-nowrap"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Toast rendered as absolute overlay near bottom nav so buttons never jump */}

          {activeTab === 'remote' ? (
            <div className={`flex flex-col items-center ${activeDevice && !activeDevice.isTv ? 'gap-3' : 'gap-4'}`}>
              {/* Top Nav Pair: Back & Home */}
              <div className="grid w-full grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleQuickPress('Back')}
                  aria-label="Back"
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1D212C] border border-white/[0.06] text-[13px] font-medium text-[#F1F3F7] hover:bg-[#252A38] active:scale-[0.98] transition-all"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('Home')}
                  aria-label="Home"
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1D212C] border border-white/[0.06] text-[13px] font-medium text-[#F1F3F7] hover:bg-[#252A38] active:scale-[0.98] transition-all"
                >
                  <Home className="w-4 h-4" />
                  Home
                </button>
              </div>

              {/* D-Pad OR Touchpad Mode */}
              {touchpadMode ? (
                <div
                  data-testid="touchpad-surface"
                  role="region"
                  aria-label="Swipe touchpad navigation"
                  onPointerDown={onTouchpadPointerDown}
                  onPointerMove={onTouchpadPointerMove}
                  onPointerUp={onTouchpadPointerUp}
                  onPointerCancel={onTouchpadPointerUp}
                  className="flex h-[222px] w-full flex-col items-center justify-center rounded-3xl bg-[#141720] border border-white/[0.08] select-none touch-none cursor-grab active:cursor-grabbing transition-colors hover:border-[#7C3AED]/40"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7C3AED]/15 text-[#A78BFA] mb-3">
                    <Move className="w-6 h-6" />
                  </div>
                  <p className="text-[14px] font-semibold text-[#F1F3F7]">Touchpad Mode</p>
                  <p className="mt-1 text-[12px] text-[#94A3B8]">{lastSwipeLabel}</p>
                  <div className="mt-4 flex items-center gap-3">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerUp={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickPress('Up');
                      }}
                      aria-label="Swipe Up"
                      className="rounded-lg bg-[#1D212C] px-2.5 py-1.5 text-[11px] text-[#CBD5E1] hover:bg-[#252A38]"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerUp={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickPress('Down');
                      }}
                      aria-label="Swipe Down"
                      className="rounded-lg bg-[#1D212C] px-2.5 py-1.5 text-[11px] text-[#CBD5E1] hover:bg-[#252A38]"
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onPointerUp={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickPress('Select', 16);
                      }}
                      aria-label="Tap Select"
                      className="rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#6D28D9]"
                    >
                      Tap OK
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="relative flex h-[212px] w-[212px] items-center justify-center rounded-full bg-[#141720] border border-white/[0.08]"
                  aria-label="Directional pad"
                >
                  {/* Up */}
                  <button
                    type="button"
                    aria-label="D-Pad Up"
                    onPointerDown={() => handleHoldStart('Up')}
                    onPointerUp={() => handleHoldEnd('Up')}
                    onPointerLeave={() => { if (pressedKey === 'Up') handleHoldEnd('Up'); }}
                    onPointerCancel={() => handleHoldEnd('Up')}
                    className={`absolute top-2 flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                      pressedKey === 'Up'
                        ? 'bg-[#7C3AED]/30 text-white'
                        : 'text-[#E2E8F0] hover:bg-white/[0.06]'
                    }`}
                  >
                    <ChevronUp className="w-7 h-7" />
                  </button>
                  {/* Down */}
                  <button
                    type="button"
                    aria-label="D-Pad Down"
                    onPointerDown={() => handleHoldStart('Down')}
                    onPointerUp={() => handleHoldEnd('Down')}
                    onPointerLeave={() => { if (pressedKey === 'Down') handleHoldEnd('Down'); }}
                    onPointerCancel={() => handleHoldEnd('Down')}
                    className={`absolute bottom-2 flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                      pressedKey === 'Down'
                        ? 'bg-[#7C3AED]/30 text-white'
                        : 'text-[#E2E8F0] hover:bg-white/[0.06]'
                    }`}
                  >
                    <ChevronDown className="w-7 h-7" />
                  </button>
                  {/* Left */}
                  <button
                    type="button"
                    aria-label="D-Pad Left"
                    onPointerDown={() => handleHoldStart('Left')}
                    onPointerUp={() => handleHoldEnd('Left')}
                    onPointerLeave={() => { if (pressedKey === 'Left') handleHoldEnd('Left'); }}
                    onPointerCancel={() => handleHoldEnd('Left')}
                    className={`absolute left-2 flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                      pressedKey === 'Left'
                        ? 'bg-[#7C3AED]/30 text-white'
                        : 'text-[#E2E8F0] hover:bg-white/[0.06]'
                    }`}
                  >
                    <ChevronLeft className="w-7 h-7" />
                  </button>
                  {/* Right */}
                  <button
                    type="button"
                    aria-label="D-Pad Right"
                    onPointerDown={() => handleHoldStart('Right')}
                    onPointerUp={() => handleHoldEnd('Right')}
                    onPointerLeave={() => { if (pressedKey === 'Right') handleHoldEnd('Right'); }}
                    onPointerCancel={() => handleHoldEnd('Right')}
                    className={`absolute right-2 flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                      pressedKey === 'Right'
                        ? 'bg-[#7C3AED]/30 text-white'
                        : 'text-[#E2E8F0] hover:bg-white/[0.06]'
                    }`}
                  >
                    <ChevronRight className="w-7 h-7" />
                  </button>
                  {/* Center OK */}
                  <button
                    type="button"
                    aria-label="D-Pad OK Select"
                    onClick={() => handleQuickPress('Select', 16)}
                    className="flex h-[78px] w-[78px] items-center justify-center rounded-full bg-[#1D212C] border border-white/[0.1] text-[14px] font-semibold tracking-wider text-white hover:bg-[#7C3AED] active:scale-95 transition-all"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* Utility Row: Replay, Keyboard, Touchpad, Info (*) */}
              <div className="grid w-full grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickPress('InstantReplay')}
                  aria-label="Instant Replay"
                  title="Instant Replay"
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#1D212C] border border-white/[0.06] text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <RotateCcw className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(10);
                    onOpenKeyboard();
                  }}
                  aria-label="Open keyboard text input"
                  title="Keyboard Input"
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#1D212C] border border-white/[0.06] text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <Keyboard className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(10);
                    onToggleTouchpad();
                  }}
                  aria-label={touchpadMode ? 'Switch to D-Pad' : 'Switch to Touchpad'}
                  aria-pressed={touchpadMode}
                  title="Touchpad Mode"
                  className={`flex h-12 items-center justify-center rounded-2xl border active:scale-95 transition-all ${
                    touchpadMode
                      ? 'bg-[#7C3AED] border-[#8B5CF6] text-white'
                      : 'bg-[#1D212C] border-white/[0.06] text-[#E2E8F0] hover:bg-[#252A38]'
                  }`}
                >
                  <Move className="w-[18px] h-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('Info')}
                  aria-label="Info options star"
                  title="Info (*)"
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#1D212C] border border-white/[0.06] text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <Star className="w-[18px] h-[18px]" />
                </button>
              </div>

              {/* Media Playback Cluster */}
              <div className="grid w-full grid-cols-3 items-center rounded-2xl bg-[#141720] border border-white/[0.06] p-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickPress('Rev')}
                  aria-label="Rewind"
                  className="flex h-12 items-center justify-center rounded-xl text-[#E2E8F0] hover:bg-white/[0.06] active:scale-95 transition-all"
                >
                  <Rewind className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('Play', 16)}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="mx-auto flex h-12 w-20 items-center justify-center rounded-xl bg-[#7C3AED] text-white hover:bg-[#6D28D9] active:scale-95 transition-all"
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('Fwd')}
                  aria-label="Fast forward"
                  className="flex h-12 items-center justify-center rounded-xl text-[#E2E8F0] hover:bg-white/[0.06] active:scale-95 transition-all"
                >
                  <FastForward className="w-5 h-5" />
                </button>
              </div>

              {/* Hybrid routing indicator for streaming sticks / players */}
              {activeDevice && !activeDevice.isTv && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(8, hapticsEnabled);
                    onOpenLinkTv();
                  }}
                  aria-label="Configure linked display TV"
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#12151D] border border-white/[0.06] px-3 py-1.5 text-[11px] hover:border-[#7C3AED]/50 transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                    <Link2 className={`w-3.5 h-3.5 shrink-0 ${activeDevice.linkedTv ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`} />
                    <span className="truncate text-[#CBD5E1]">
                      {activeDevice.linkedTv
                        ? `TV keys → ${activeDevice.linkedTv.label}${activeDevice.linkedTv.stickHdmiPort ? ` (HDMI ${activeDevice.linkedTv.stickHdmiPort})` : ''}`
                        : 'Power & Inputs need a linked TV'}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-[#A78BFA]">
                    {activeDevice.linkedTv ? 'Edit' : 'Link'}
                  </span>
                </button>
              )}

              {/* Volume + TV Input Row */}
              <div className="grid w-full grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickPress('VolumeMute')}
                  aria-label={isMuted ? 'Unmute volume' : 'Mute volume'}
                  aria-pressed={isMuted}
                  className={`flex h-12 flex-col items-center justify-center rounded-xl border text-[11px] font-medium transition-all ${
                    isMuted
                      ? 'bg-[#7C3AED] border-[#8B5CF6] text-white'
                      : 'bg-[#1D212C] border-white/[0.06] text-[#E2E8F0] hover:bg-[#252A38]'
                  }`}
                >
                  <VolumeX className="w-4 h-4" />
                  <span className="mt-0.5 leading-none">{isMuted ? 'Muted' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('VolumeDown')}
                  aria-label="Volume down"
                  className="flex h-12 flex-col items-center justify-center rounded-xl bg-[#1D212C] border border-white/[0.06] text-[11px] font-medium text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <Volume1 className="w-4 h-4" />
                  <span className="mt-0.5 leading-none">Vol −</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPress('VolumeUp')}
                  aria-label="Volume up"
                  className="flex h-12 flex-col items-center justify-center rounded-xl bg-[#1D212C] border border-white/[0.06] text-[11px] font-medium text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <Volume2 className="w-4 h-4" />
                  <span className="mt-0.5 leading-none">Vol +</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(10);
                    onOpenInputs();
                  }}
                  aria-label="Switch TV input"
                  className="flex h-12 flex-col items-center justify-center rounded-xl bg-[#1D212C] border border-white/[0.06] text-[11px] font-medium text-[#E2E8F0] hover:bg-[#252A38] active:scale-95 transition-all"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="mt-0.5 leading-none">Inputs</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <label className="relative flex-1">
                  <span className="sr-only">Search installed channels</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search channels..."
                    className="h-10 w-full rounded-xl bg-[#141720] border border-white/[0.08] pl-9 pr-3 text-[13px] text-[#F1F3F7] placeholder:text-[#64748B]"
                  />
                </label>
                <button
                  type="button"
                  onClick={onRefreshApps}
                  disabled={isRefreshingApps}
                  aria-label="Refresh installed channels"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D212C] border border-white/[0.08] text-[#E2E8F0] hover:bg-[#252A38] disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshingApps ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {filteredApps.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <p className="text-[13px] text-[#94A3B8]">
                    No channels match &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-3 text-[12px] font-medium text-[#A78BFA] hover:text-white"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {filteredApps.map((app) => {
                    const isCurrent = activeDevice?.activeAppId === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          triggerHapticFeedback(14);
                          onLaunchApp(app);
                        }}
                        aria-label={`Launch ${app.name}`}
                        className={`group flex flex-col items-center rounded-2xl bg-[#141720] border p-2 transition-all hover:border-[#7C3AED]/60 active:scale-95 ${
                          isCurrent ? 'border-[#7C3AED]' : 'border-white/[0.06]'
                        }`}
                      >
                        <div
                          className="flex aspect-[16/11] w-full items-center justify-center rounded-xl text-[15px] font-bold tracking-tight text-white"
                          style={{ backgroundColor: app.accent }}
                        >
                          {app.initials}
                        </div>
                        <span className="mt-1.5 w-full truncate text-center text-[11px] font-medium text-[#E2E8F0]">
                          {app.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {lastLaunchedToast && (
          <div className="pointer-events-none absolute left-4 right-4 bottom-[74px] z-20 flex justify-center">
            <div className="max-w-full rounded-xl bg-[#161922]/95 border border-[#7C3AED]/45 px-3.5 py-2 text-[12px] font-medium text-[#F1F3F7] shadow-lg backdrop-blur-md truncate">
              {lastLaunchedToast}
            </div>
          </div>
        )}

        {/* Bottom NavigationBar matching Compose MainActivity */}
        <nav
          aria-label="Phone remote tabs"
          className="grid grid-cols-2 items-center border-t border-white/[0.06] bg-[#141720] px-4 py-2"
        >
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(8);
              onTabChange('remote');
            }}
            aria-current={activeTab === 'remote' ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === 'remote' ? 'text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                activeTab === 'remote' ? 'bg-[#7C3AED]' : 'bg-transparent'
              }`}
            >
              <Smartphone className="w-4 h-4" />
            </span>
            <span>Remote</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHapticFeedback(8);
              onTabChange('apps');
            }}
            aria-current={activeTab === 'apps' ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === 'apps' ? 'text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                activeTab === 'apps' ? 'bg-[#7C3AED]' : 'bg-transparent'
              }`}
            >
              <AppWindow className="w-4 h-4" />
            </span>
            <span>Apps</span>
          </button>
        </nav>

        {/* Sheet / Modal Overlays inside Phone Viewport */}
        {children}
      </div>
    </div>
  );
}

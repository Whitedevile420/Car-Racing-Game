import { useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import { ACCENT_THEMES, BRAND_NAME, createDefaultSettings } from '../game/catalog';
import { t } from '../game/i18n';
import type {
  AccentThemeId,
  CameraMode,
  GameSettings,
  GraphicsQuality,
  LanguageId,
  SpeedUnit,
  TouchControlMode,
} from '../game/types';

interface SettingsPanelProps {
  settings: GameSettings;
  driverName: string;
  serverConnected?: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUpdateDriverName: (name: string) => void;
  onReconnectServer?: (url: string) => void;
  onClose: () => void;
}

type SettingsTab = 'controls' | 'theme' | 'race';

const AI_PRESETS = [
  { label: 'Rookie', value: 0.72 },
  { label: 'Pro', value: 0.86 },
  { label: 'Expert', value: 0.95 },
  { label: 'Legend', value: 1.04 },
];

export function SettingsPanel({
  settings,
  driverName,
  serverConnected = false,
  onUpdateSettings,
  onUpdateDriverName,
  onReconnectServer,
  onClose,
}: SettingsPanelProps) {
  const [tab, setTab] = useState<SettingsTab>('controls');
  const [serverDraft, setServerDraft] = useState(settings.serverUrl || '');
  const accent = ACCENT_THEMES[settings.accentTheme] || ACCENT_THEMES.amber;
  const lang = settings.language;

  const handleToggleTilt = async () => {
    const next = !settings.tiltSteering;
    if (next && typeof DeviceOrientationEvent !== 'undefined') {
      const maybeReq = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
        .requestPermission;
      if (typeof maybeReq === 'function') {
        try {
          const perm = await maybeReq();
          if (perm !== 'granted') return;
        } catch {
          return;
        }
      }
    }
    onUpdateSettings({ tiltSteering: next });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center safe-pad-screen bg-[#06070a]/82">
      <div className="w-full max-w-[820px] max-h-[92dvh] bg-[#0b0e15] border border-white/14 rounded-sm flex flex-col animate-slide-up">
        {/* Top Branding Bar */}
        <div
          className="px-6 py-2 text-[11px] font-bold tracking-[0.26em] uppercase flex items-center justify-between border-b border-white/10"
          style={{ backgroundColor: '#07090e', color: accent.primary }}
        >
          <span>{BRAND_NAME}</span>
          <span className="text-slate-400 tracking-[0.18em]">PLAYER CUSTOMIZATION</span>
        </div>

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Sliders className="w-5 h-5" style={{ color: accent.primary }} />
            <div>
              <h2 className="font-display font-bold text-2xl text-white tracking-wide">Customize Game</h2>
              <p className="text-xs text-slate-400">Personalize controls, visuals, theme, audio, and race rules for any device</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Customize Game"
            className="p-2 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 bg-white/5 p-1 rounded-sm">
            {([
              { id: 'controls', label: 'Controls & HUD' },
              { id: 'theme', label: 'Theme & Graphics' },
              { id: 'race', label: 'Audio & Race Rules' },
            ] as Array<{ id: SettingsTab; label: string }>).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-sm cursor-pointer transition-colors whitespace-nowrap"
                style={
                  tab === item.id
                    ? { backgroundColor: accent.primary, color: '#090b10' }
                    : { color: '#cbd5e1' }
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdateSettings(createDefaultSettings())}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white border border-white/12 rounded-sm cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto racing-scroll space-y-5">
          {tab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Driver Name */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2">
                <label htmlFor="custom-driver-name" className="block text-xs font-semibold text-slate-200">
                  Driver Display Name
                </label>
                <input
                  id="custom-driver-name"
                  type="text"
                  maxLength={20}
                  value={driverName}
                  onChange={(e) => onUpdateDriverName(e.target.value)}
                  className="w-full bg-black/45 border border-white/15 px-3 py-2 text-sm text-white rounded-sm outline-none"
                />
                <p className="text-[11px] text-slate-400">Shown on leaderboards, rooms, and top driver bar.</p>
              </div>

              {/* Speed Unit */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Speed Unit</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['KM/H', 'MPH'] as SpeedUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdateSettings({ speedUnit: u })}
                      className="py-2 text-xs font-bold rounded-sm border cursor-pointer transition-colors"
                      style={
                        settings.speedUnit === u
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              {/* Steering Sensitivity */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Steering Sensitivity</span>
                  <span className="font-mono-num font-bold" style={{ color: accent.primary }}>
                    {settings.steeringSensitivity.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Steering Sensitivity"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={settings.steeringSensitivity}
                  onChange={(e) => onUpdateSettings({ steeringSensitivity: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                  style={{ accentColor: accent.primary }}
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>0.6× Smooth</span>
                  <span>1.0× Balanced</span>
                  <span>1.5× Sharp</span>
                </div>
              </div>

              {/* Touch Controls */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Touch Controls (Mobile / Tablet)</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'auto', label: 'Auto' },
                    { id: 'on', label: 'Always On' },
                    { id: 'off', label: 'Off' },
                  ] as Array<{ id: TouchControlMode; label: string }>).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ touchControls: opt.id })}
                      className="py-2 text-xs font-semibold rounded-sm border cursor-pointer"
                      style={
                        settings.touchControls === opt.id
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Default Camera */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Default Camera View</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['chase', 'far', 'hood', 'orbit'] as CameraMode[]).map((cam) => (
                    <button
                      key={cam}
                      type="button"
                      onClick={() => onUpdateSettings({ defaultCamera: cam })}
                      className="py-2 text-xs font-semibold rounded-sm border capitalize cursor-pointer"
                      style={
                        settings.defaultCamera === cam
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {cam}
                    </button>
                  ))}
                </div>
              </div>

              {/* Minimap Toggle */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Track Minimap</div>
                  <div className="text-[11px] text-slate-400">Show live rival dots in top-right HUD</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ showMinimap: !settings.showMinimap })}
                  className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer"
                  style={
                    settings.showMinimap
                      ? { backgroundColor: accent.primary, color: '#090b10' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' }
                  }
                >
                  {settings.showMinimap ? 'Shown' : 'Hidden'}
                </button>
              </div>

              {/* Auto-Accelerate for smooth Android driving */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Auto-Accelerate (Easy Mobile Mode)</div>
                  <div className="text-[11px] text-slate-400">Car accelerates automatically — steer, brake & nitro</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ autoAccelerate: !settings.autoAccelerate })}
                  className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer shrink-0"
                  style={
                    settings.autoAccelerate
                      ? { backgroundColor: accent.primary, color: '#090b10' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' }
                  }
                >
                  {settings.autoAccelerate ? 'On' : 'Off'}
                </button>
              </div>

              {/* Tilt / Gyro Steering for Android phones */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-200">{t(lang, 'tilt_steering')}</div>
                  <div className="text-[11px] text-slate-400">{t(lang, 'tilt_hint')}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleTilt()}
                  className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer shrink-0"
                  style={
                    settings.tiltSteering
                      ? { backgroundColor: accent.primary, color: '#090b10' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' }
                  }
                >
                  {settings.tiltSteering ? 'On' : 'Off'}
                </button>
              </div>

              {/* Touch Drag Drive (Speed + Left/Right alongside buttons) */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4 md:col-span-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200">{t(lang, 'touch_drag_drive')}</div>
                  <div className="text-[11px] text-slate-400">{t(lang, 'touch_drag_hint')}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ touchDragDrive: !settings.touchDragDrive })}
                  className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer shrink-0"
                  style={
                    settings.touchDragDrive
                      ? { backgroundColor: accent.primary, color: '#090b10' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' }
                  }
                >
                  {settings.touchDragDrive ? 'On' : 'Off'}
                </button>
              </div>

              {/* Language Toggle: English / Hinglish */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4 md:col-span-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200">{t(lang, 'language')}</div>
                  <div className="text-[11px] text-slate-400">Switch menus between English &amp; Hindi / Hinglish</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  {([
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'Hinglish' },
                  ] as Array<{ id: LanguageId; label: string }>).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ language: opt.id })}
                      className="px-4 py-1.5 text-xs font-bold rounded-sm border cursor-pointer"
                      style={
                        settings.language === opt.id
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'theme' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* UI Accent Theme */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-3 md:col-span-2">
                <div className="text-xs font-semibold text-slate-200">UI Accent Theme</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(Object.keys(ACCENT_THEMES) as AccentThemeId[]).map((id) => {
                    const th = ACCENT_THEMES[id];
                    const active = settings.accentTheme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateSettings({ accentTheme: id })}
                        className="p-3 rounded-sm border flex items-center gap-3 cursor-pointer text-left transition-colors"
                        style={
                          active
                            ? { borderColor: th.primary, backgroundColor: th.softBg }
                            : { borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.02)' }
                        }
                      >
                        <span
                          className="w-5 h-5 rounded-sm shrink-0 border border-white/25"
                          style={{ backgroundColor: th.primary }}
                        />
                        <span className="text-xs font-semibold text-white">{th.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Graphics Quality */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Graphics Quality</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'performance', label: 'Perf' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'cinematic', label: 'Cinematic' },
                  ] as Array<{ id: GraphicsQuality; label: string }>).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsQuality: q.id })}
                      className="py-2 text-xs font-semibold rounded-sm border cursor-pointer"
                      style={
                        settings.graphicsQuality === q.id
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">Adjusts render resolution, shadow crispness, and exposure tone.</p>
              </div>

              {/* Weather Particles */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Weather Particle Effects</div>
                  <div className="text-[11px] text-slate-400">Rain streaks, drifting snow, and dust atmosphere</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ weatherEffects: !settings.weatherEffects })}
                  className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer shrink-0"
                  style={
                    settings.weatherEffects
                      ? { backgroundColor: accent.primary, color: '#090b10' }
                      : { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' }
                  }
                >
                  {settings.weatherEffects ? 'On' : 'Off'}
                </button>
              </div>

              {/* Custom Plate Text */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2 md:col-span-2">
                <label htmlFor="custom-plate-tag" className="block text-xs font-semibold text-slate-200">
                  Car Number Plate Name (Shown live on 3D car front &amp; rear)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="custom-plate-tag"
                    type="text"
                    maxLength={10}
                    value={settings.plateText}
                    onChange={(e) => onUpdateSettings({ plateText: e.target.value.toUpperCase() })}
                    placeholder="YOUR NAME"
                    className="w-48 bg-black/45 border border-white/15 px-3 py-2 text-sm font-mono-num font-bold tracking-widest text-white rounded-sm outline-none uppercase"
                  />
                  <span
                    className="px-3 py-1.5 text-xs font-mono-num font-extrabold tracking-widest rounded-sm border"
                    style={{ borderColor: accent.primary, color: accent.primary, backgroundColor: '#07090e' }}
                  >
                    DK · {settings.plateText || 'DK-01'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'race' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Master, Music & Engine/SFX Audio Mixer */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-3 md:col-span-2">
                <div className="text-xs font-bold tracking-wider uppercase text-slate-300">
                  {t(lang, 'audio_mixer')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{t(lang, 'master_vol')}</span>
                      <span className="font-mono-num font-bold" style={{ color: accent.primary }}>
                        {Math.round(settings.masterVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Master Audio Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.masterVolume}
                      onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: accent.primary }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{t(lang, 'music_vol')}</span>
                      <span className="font-mono-num font-bold" style={{ color: accent.primary }}>
                        {Math.round(settings.musicVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Music Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.musicVolume}
                      onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: accent.primary }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{t(lang, 'sfx_vol')}</span>
                      <span className="font-mono-num font-bold" style={{ color: accent.primary }}>
                        {Math.round(settings.sfxVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Engine and SFX Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={settings.sfxVolume}
                      onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                      className="w-full cursor-pointer"
                      style={{ accentColor: accent.primary }}
                    />
                  </div>
                </div>
              </div>

              {/* Live Server URL for Android APK Online Multiplayer & Cloud Save */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2 md:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="live-server-url" className="text-xs font-semibold text-slate-200">
                    {t(lang, 'server_url')}
                  </label>
                  <span className={`text-[11px] font-bold ${serverConnected ? 'text-emerald-400' : 'text-slate-400'}`}>
                    {serverConnected ? `● ${t(lang, 'connected')}` : `○ ${t(lang, 'offline_mode')}`}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    id="live-server-url"
                    type="url"
                    value={serverDraft}
                    onChange={(e) => setServerDraft(e.target.value)}
                    placeholder="https://your-game-server.com"
                    className="flex-1 bg-black/45 border border-white/15 px-3 py-1.5 text-xs text-white rounded-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ serverUrl: serverDraft.trim() });
                      onReconnectServer?.(serverDraft.trim());
                    }}
                    className="px-4 py-1.5 text-xs font-bold rounded-sm cursor-pointer shrink-0"
                    style={{ backgroundColor: accent.primary, color: '#090b10' }}
                  >
                    {t(lang, 'save_connect')}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">{t(lang, 'server_url_hint')}</p>
              </div>

              {/* Race Laps */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Default Quick Race Laps</div>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 5].map((laps) => (
                    <button
                      key={laps}
                      type="button"
                      onClick={() => onUpdateSettings({ raceLaps: laps })}
                      className="py-2 text-xs font-bold font-mono-num rounded-sm border cursor-pointer"
                      style={
                        settings.raceLaps === laps
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {laps} {laps === 1 ? 'Lap' : 'Laps'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opponents */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">AI Opponents (0 = Time Trial)</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => onUpdateSettings({ raceOpponents: count })}
                      className="py-2 text-xs font-bold font-mono-num rounded-sm border cursor-pointer"
                      style={
                        settings.raceOpponents === count
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              {/* AI Difficulty */}
              <div className="p-4 border border-white/10 bg-white/[0.02] rounded-sm space-y-2.5 md:col-span-2">
                <div className="text-xs font-semibold text-slate-200">AI Difficulty</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {AI_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onUpdateSettings({ raceAiSkill: preset.value })}
                      className="py-2 text-xs font-semibold rounded-sm border cursor-pointer"
                      style={
                        Math.abs(settings.raceAiSkill - preset.value) < 0.02
                          ? { borderColor: accent.primary, backgroundColor: accent.softBg, color: '#f8fafc' }
                          : { borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }
                      }
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-400">
            All settings auto-save to this device and sync with Cloud Save.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 text-xs font-bold rounded-sm cursor-pointer transition-colors"
            style={{ backgroundColor: accent.primary, color: '#090b10' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

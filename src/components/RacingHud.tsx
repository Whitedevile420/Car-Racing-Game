import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Camera, Crosshair, Flame, Pause, RotateCcw, Shield, Skull, Volume2, VolumeX, Zap } from 'lucide-react';
import type { CarInput } from '../game/physics';
import { computeTouchDragInput } from '../game/touchDrive';
import { t } from '../game/i18n';
import type { HudSnapshot, LanguageId, SpeedUnit } from '../game/types';
import { formatLapTime } from '../game/api';

interface TouchDragState {
  startX: number;
  startY: number;
  knobX: number;
  knobY: number;
  steer: number;
  throttle: number;
  brake: number;
}

const TOUCH_DRAG_MAX_RADIUS = 56;
const TOUCH_DRAG_DEADZONE = 8;

interface RacingHudProps {
  hud: HudSnapshot;
  outlinePoints: Array<{ x: number; z: number }>;
  muted: boolean;
  isTouchDevice: boolean;
  touchDragEnabled: boolean;
  language: LanguageId;
  brandName: string;
  speedUnit: SpeedUnit;
  showMinimap: boolean;
  accentHex: string;
  plateText: string;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTouchInput: (patch: Partial<CarInput>) => void;
  onTouchDragInput: (patch: Partial<CarInput> | null) => void;
  onTouchCombat: (patch: Partial<{ fire: boolean; rocket: boolean; ram: boolean }>) => void;
}

export function RacingHud({
  hud,
  outlinePoints,
  muted,
  isTouchDevice,
  touchDragEnabled,
  language,
  brandName,
  speedUnit,
  showMinimap,
  accentHex,
  plateText,
  onToggleMute,
  onCycleCamera,
  onPause,
  onRestart,
  onTouchInput,
  onTouchDragInput,
  onTouchCombat,
}: RacingHudProps) {
  const dragPointerIdRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<TouchDragState | null>(null);

  useEffect(() => {
    if (!isTouchDevice || !touchDragEnabled) {
      dragPointerIdRef.current = null;
      dragOriginRef.current = null;
      setDragState(null);
      onTouchDragInput(null);
    }
    return () => {
      onTouchDragInput(null);
    };
  }, [isTouchDevice, touchDragEnabled, onTouchDragInput]);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isTouchDevice || !touchDragEnabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (dragPointerIdRef.current !== null) return;
    e.preventDefault();
    dragPointerIdRef.current = e.pointerId;
    dragOriginRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    setDragState({
      startX: e.clientX,
      startY: e.clientY,
      knobX: 0,
      knobY: 0,
      steer: 0,
      throttle: 0,
      brake: 0,
    });
    onTouchDragInput({ steer: 0, throttle: 0, brake: 0 });
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId || !dragOriginRef.current) return;
    e.preventDefault();
    const res = computeTouchDragInput(
      dragOriginRef.current.x,
      dragOriginRef.current.y,
      e.clientX,
      e.clientY,
      { deadzonePx: TOUCH_DRAG_DEADZONE, maxRadiusPx: TOUCH_DRAG_MAX_RADIUS }
    );
    setDragState({
      startX: dragOriginRef.current.x,
      startY: dragOriginRef.current.y,
      knobX: res.knobX,
      knobY: res.knobY,
      steer: res.steer,
      throttle: res.throttle,
      brake: res.brake,
    });
    onTouchDragInput({
      steer: res.steer,
      throttle: res.throttle,
      brake: res.brake,
    });
  };

  const handleDragEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    dragOriginRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setDragState(null);
    onTouchDragInput(null);
  };
  const mapTransform = useMemo(() => {
    if (outlinePoints.length === 0) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of outlinePoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const pad = 14;
    const size = 128;
    const scale = (size - pad * 2) / Math.max(spanX, spanZ);
    const offsetX = (size - spanX * scale) * 0.5 - minX * scale;
    const offsetZ = (size - spanZ * scale) * 0.5 - minZ * scale;
    const pathD = outlinePoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${(p.x * scale + offsetX).toFixed(1)} ${(p.z * scale + offsetZ).toFixed(1)}`)
      .join(' ') + ' Z';
    return { pathD, scale, offsetX, offsetZ, size };
  }, [outlinePoints]);

  // Tachometer arc calculation (sweep 220 deg)
  const rpmClamped = Math.max(0, Math.min(1, hud.rpmRatio));
  const arcLen = 220;
  const dashOffset = arcLen * (1 - rpmClamped);
  const rpmColor = rpmClamped > 0.86 ? '#ef4444' : rpmClamped > 0.68 ? accentHex : '#f8fafc';
  const displaySpeed = speedUnit === 'MPH' ? Math.round(hud.speedKmh * 0.621371) : hud.speedKmh;

  const dragLabel = (() => {
    if (!dragState) return '';
    const parts: string[] = [];
    if (dragState.throttle > 0.08) parts.push(`GAS ${Math.round(dragState.throttle * 100)}%`);
    else if (dragState.brake > 0.08) parts.push(`BRK ${Math.round(dragState.brake * 100)}%`);
    if (dragState.steer > 0.08) parts.push(`L ${Math.round(dragState.steer * 100)}%`);
    else if (dragState.steer < -0.08) parts.push(`R ${Math.round(-dragState.steer * 100)}%`);
    return parts.length > 0 ? parts.join(' · ') : 'DRAG ↑↓←→';
  })();

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between safe-pad-hud overflow-hidden">
      {/* Hybrid Touch-Drag Driving Surface (sits BEHIND all HUD buttons so buttons & screen touch work together!) */}
      {isTouchDevice && touchDragEnabled && (
        <div
          data-testid="touch-drag-surface"
          aria-label="Touch drag to steer and control speed"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onLostPointerCapture={handleDragEnd}
          className="fixed inset-0 z-0 pointer-events-auto touch-none select-none"
        />
      )}

      {/* Floating Virtual Thumbstick Visual (only shown while dragging) */}
      {isTouchDevice && touchDragEnabled && dragState && (
        <div
          data-testid="touch-drag-joystick"
          className="fixed z-10 pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{ left: dragState.startX, top: dragState.startY }}
        >
          <div
            className="absolute left-1/2 -translate-x-1/2 -top-7 px-2 py-0.5 rounded-sm bg-[#090b10]/85 border border-white/15 text-[10px] font-mono-num font-bold whitespace-nowrap tracking-wider"
            style={{ color: dragState.brake > 0.08 ? '#f87171' : accentHex }}
          >
            {dragLabel}
          </div>
          <div
            className="relative w-32 h-32 rounded-full bg-[#090b10]/38 border-2 flex items-center justify-center"
            style={{ borderColor: `${accentHex}aa` }}
          >
            <span className="absolute top-1.5 text-[9px] font-bold" style={{ color: dragState.throttle > 0.08 ? accentHex : 'rgba(248,250,252,0.45)' }}>▲</span>
            <span className="absolute bottom-1.5 text-[9px] font-bold" style={{ color: dragState.brake > 0.08 ? '#f87171' : 'rgba(248,250,252,0.45)' }}>▼</span>
            <span className="absolute left-2 text-xs font-bold" style={{ color: dragState.steer > 0.08 ? accentHex : 'rgba(248,250,252,0.45)' }}>‹</span>
            <span className="absolute right-2 text-xs font-bold" style={{ color: dragState.steer < -0.08 ? accentHex : 'rgba(248,250,252,0.45)' }}>›</span>
            <div
              className="w-12 h-12 rounded-full border-2 shadow-lg"
              style={{
                transform: `translate3d(${dragState.knobX}px, ${dragState.knobY}px, 0)`,
                backgroundColor: `${accentHex}66`,
                borderColor: accentHex,
              }}
            />
          </div>
        </div>
      )}

      {/* Damage red edge flash in Battle mode */}
      {hud.isBattle && hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 z-10 pointer-events-none border-[8px] sm:border-[10px] border-red-600/80"
          style={{ opacity: Math.min(1, hud.damageFlash) }}
        />
      )}
      {/* Top Perimeter Row */}
      <div className="relative z-20 flex items-start justify-between gap-2 sm:gap-4 min-w-0">
        {/* Top-Left: Position, Lap, Timer, Grip */}
        <div className="flex flex-col gap-1 bg-[#090b10]/84 border border-white/10 px-2.5 sm:px-4 py-1.5 sm:py-3 rounded-sm shrink-0">
          <div className="flex items-baseline gap-2.5 sm:gap-4">
            <div>
              <div className="text-[8px] sm:text-[10px] font-medium tracking-[0.16em] text-slate-400">POS</div>
              <div
                className="font-display font-bold text-xl sm:text-3xl leading-none font-mono-num hud-text-shadow"
                style={{ color: accentHex }}
              >
                {hud.position}
                <span className="text-xs sm:text-base text-slate-400 font-semibold">/{hud.totalRacers}</span>
              </div>
            </div>
            <div className="w-px h-6 sm:h-8 bg-white/15" />
            <div>
              <div className="text-[8px] sm:text-[10px] font-medium tracking-[0.16em] text-slate-400">LAP</div>
              <div className="font-display font-bold text-xl sm:text-3xl leading-none text-white font-mono-num hud-text-shadow">
                {hud.lap}
                <span className="text-xs sm:text-base text-slate-400 font-semibold">/{hud.totalLaps}</span>
              </div>
            </div>
            <div className="w-px h-8 bg-white/15 hidden sm:block" />
            <div className="hidden sm:block">
              <div className="text-[10px] font-medium tracking-[0.2em] text-slate-400">TIME</div>
              <div className="font-mono-num font-semibold text-lg leading-tight text-slate-100">
                {hud.raceTimeMs > 0 ? formatLapTime(hud.raceTimeMs) : '00:00.000'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 text-[9px] sm:text-[11px] text-slate-300 font-medium whitespace-nowrap">
            <span className="hidden sm:inline">{hud.weatherName}</span>
            <span aria-hidden="true" className="text-slate-500 hidden sm:inline">·</span>
            <span className="font-mono-num">Grip {hud.gripPct}%</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-amber-300 font-mono-num">{hud.gapLabel}</span>
          </div>
          {hud.driftScore > 0 && (
            <div className="text-[10px] sm:text-[11px] font-mono-num" style={{ color: accentHex }}>
              Drift {hud.driftScore.toLocaleString()} {hud.driftCombo > 1 ? `×${hud.driftCombo}` : ''}
            </div>
          )}
        </div>

        {/* Top-Center: Persistent Brand Strip + Battle Scoreboard */}
        <div className="flex flex-col items-center gap-1 min-w-0 shrink-0">
          <div
            className="hidden sm:flex items-center gap-2.5 px-3 py-1 bg-[#090b10]/86 border rounded-sm whitespace-nowrap shrink-0"
            style={{ borderColor: `${accentHex}66` }}
          >
            <span
              className="font-display font-extrabold text-[10px] lg:text-xs tracking-[0.16em] lg:tracking-[0.2em] whitespace-nowrap"
              style={{ color: accentHex }}
            >
              {brandName}
            </span>
            {plateText && (
              <>
                <span aria-hidden="true" className="text-white/25 hidden lg:inline shrink-0">|</span>
                <span className="hidden lg:inline font-mono-num text-[11px] font-bold tracking-widest text-slate-200 whitespace-nowrap shrink-0">
                  {plateText}
                </span>
              </>
            )}
          </div>
          {hud.isBattle && (
            <div className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3.5 py-0.5 sm:py-1 bg-[#090b10]/88 border border-white/15 rounded-sm font-mono-num text-[10px] sm:text-xs font-bold whitespace-nowrap">
              {hud.playerTeam !== 'ffa' ? (
                <>
                  <span className="text-red-400">R {hud.redScore}</span>
                  <span className="text-slate-500">:</span>
                  <span className="text-sky-400">B {hud.blueScore}</span>
                </>
              ) : (
                <span className="text-amber-300 flex items-center gap-1">
                  <Skull className="w-3 h-3" /> {hud.kills}/10
                </span>
              )}
              <span className="text-slate-600">|</span>
              <span className="text-emerald-400">HP {hud.hp}</span>
              <span className="text-sky-300 hidden xs:inline sm:inline">SH {hud.shield}</span>
            </div>
          )}
        </div>

        {/* Top-Right: Utility Controls + Minimap */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2.5 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Switch Camera"
              onClick={(e) => { e.currentTarget.blur(); onCycleCamera(); }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 flex items-center gap-1.5 bg-[#090b10]/82 hover:bg-[#171c26] border border-white/15 text-slate-200 text-xs font-medium rounded-sm transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden md:inline capitalize">{hud.cameraMode}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
              className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center bg-[#090b10]/82 hover:bg-[#171c26] border border-white/15 text-slate-200 rounded-sm transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Race"
              onClick={(e) => { e.currentTarget.blur(); onRestart(); }}
              className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center bg-[#090b10]/82 hover:bg-[#171c26] border border-white/15 text-slate-200 rounded-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Race"
              onClick={(e) => { e.currentTarget.blur(); onPause(); }}
              className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center bg-[#090b10]/82 hover:bg-[#171c26] border border-white/15 text-slate-200 rounded-sm transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {/* Mobile compact brand credit + compact portrait speedometer badge */}
          <div
            className="sm:hidden px-2 py-0.5 bg-[#090b10]/84 border rounded-sm font-display font-extrabold text-[8px] tracking-[0.14em]"
            style={{ borderColor: `${accentHex}55`, color: accentHex }}
          >
            {brandName}
          </div>

          {/* Portrait phone compact speed badge so bottom stays 100% free for steering & pedals */}
          {isTouchDevice && (
            <div className="sm:hidden flex items-baseline gap-1.5 bg-[#090b10]/84 border border-white/12 px-2.5 py-1 rounded-sm">
              <span className="font-display font-extrabold text-2xl leading-none text-white font-mono-num">
                {displaySpeed}
              </span>
              <span className="text-[9px] text-slate-400 font-semibold">{speedUnit}</span>
              <span className="text-xs font-bold font-mono-num" style={{ color: accentHex }}>
                G{hud.gear === -1 ? 'R' : hud.gear}
              </span>
              {hud.turboPsi > 1 && (
                <span className="text-[9px] font-bold font-mono-num text-cyan-300">
                  {Math.round(hud.turboPsi)}PSI
                </span>
              )}
            </div>
          )}

          {showMinimap && mapTransform && (
            <div className="hidden md:block landscape-compact-minimap bg-[#090b10]/78 border border-white/10 p-1.5 rounded-sm">
              <svg width={mapTransform.size} height={mapTransform.size} viewBox={`0 0 ${mapTransform.size} ${mapTransform.size}`}>
                <path
                  d={mapTransform.pathD}
                  fill="none"
                  stroke="rgba(148,163,184,0.45)"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
                <path
                  d={mapTransform.pathD}
                  fill="none"
                  stroke="rgba(248,250,252,0.72)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                {hud.carProgress.map((car) => (
                  <circle
                    key={car.id}
                    cx={car.x * mapTransform.scale + mapTransform.offsetX}
                    cy={car.z * mapTransform.scale + mapTransform.offsetZ}
                    r={car.isPlayer ? 4.8 : 3.2}
                    fill={car.color}
                    stroke="#090b10"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Transient Center Countdown / Respawn / Wrong Way (absolute so it NEVER shifts top/bottom HUD on short screens!) */}
      <div className="fixed inset-0 pointer-events-none flex flex-col items-center justify-center gap-2 z-10">
        {hud.countdown > 0 && (
          <div
            className="font-display font-extrabold text-6xl sm:text-7xl md:text-8xl tracking-wider hud-text-shadow"
            style={{ color: accentHex }}
          >
            {Math.ceil(hud.countdown)}
          </div>
        )}
        {hud.isBattle && hud.respawnTimer > 0 && (
          <div className="bg-red-700/92 border border-red-400/60 text-white font-display font-extrabold text-2xl tracking-[0.16em] px-6 py-2.5 rounded-sm">
            WRECKED · RESPAWN {hud.respawnTimer.toFixed(1)}s
          </div>
        )}
        {hud.countdown <= 0 && hud.wrongWay && hud.respawnTimer <= 0 && (
          <div className="bg-red-600/90 text-white font-display font-bold text-2xl tracking-[0.2em] px-6 py-2 rounded-sm">
            WRONG WAY
          </div>
        )}
        {hud.countdown <= 0 && hud.offTrack && !hud.wrongWay && hud.respawnTimer <= 0 && (
          <div className="text-amber-300 text-xs font-semibold tracking-[0.22em] hud-text-shadow">
            OFF TRACK
          </div>
        )}
        {hud.isBattle && hud.killFeed.length > 0 && (
          <div className="hidden sm:flex flex-col items-center gap-1 mt-1">
            {hud.killFeed.slice(0, 3).map((entry) => (
              <div
                key={entry.id}
                className="px-3 py-0.5 bg-[#090b10]/82 border border-white/10 rounded-sm text-[11px] font-semibold flex items-center gap-1.5"
              >
                <span className={entry.attackerTeam === 'blue' ? 'text-sky-400' : 'text-red-400'}>
                  {entry.attacker}
                </span>
                <span className="text-amber-400 uppercase text-[10px]">[{entry.weapon}]</span>
                <span className="text-slate-200">{entry.victim}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quiet hint for touch-drag driving on Android/tablets */}
      {isTouchDevice && touchDragEnabled && !dragState && hud.countdown <= 0 && (
        <div className="relative z-10 flex justify-center pointer-events-none mb-0.5">
          <span className="text-[9px] sm:text-[10px] font-medium tracking-[0.12em] text-slate-200/75 hud-text-shadow">
            {t(language, 'touch_drag_hud_hint')}
          </span>
        </div>
      )}

      {/* Bottom Perimeter Row */}
      <div className="relative z-20 flex items-end justify-between gap-2 sm:gap-4 min-w-0">
        {/* Bottom-Left: Mobile / Touch Controls OR quiet key hint + Battle Weapon Dock */}
        <div className="flex flex-col gap-1.5 sm:gap-2 shrink-0">
          {hud.isBattle && (
            <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto touch-none select-none">
              <button
                type="button"
                aria-label="Fire Gun"
                onPointerDown={(e) => { e.preventDefault(); onTouchCombat({ fire: true }); }}
                onPointerUp={() => onTouchCombat({ fire: false })}
                onPointerCancel={() => onTouchCombat({ fire: false })}
                onPointerLeave={() => onTouchCombat({ fire: false })}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-sm border text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer touch-none ${
                  hud.gunCooldownRatio > 0
                    ? 'bg-[#090b10]/70 border-white/10 text-slate-400'
                    : 'bg-amber-500/90 border-amber-300 text-black'
                }`}
              >
                <Crosshair className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>FIRE<span className="hidden sm:inline"> (F)</span></span>
              </button>
              <button
                type="button"
                aria-label="Launch Rocket"
                onPointerDown={(e) => { e.preventDefault(); onTouchCombat({ rocket: true }); }}
                onPointerUp={() => onTouchCombat({ rocket: false })}
                onPointerCancel={() => onTouchCombat({ rocket: false })}
                onPointerLeave={() => onTouchCombat({ rocket: false })}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-sm border text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer touch-none ${
                  hud.rocketCooldownRatio > 0 || hud.rockets <= 0
                    ? 'bg-[#090b10]/70 border-white/10 text-slate-400'
                    : 'bg-red-600/92 border-red-300 text-white'
                }`}
              >
                <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>RKT {hud.rockets}<span className="hidden sm:inline"> (Q)</span></span>
              </button>
              <button
                type="button"
                aria-label="Ram Takedown"
                onPointerDown={(e) => { e.preventDefault(); onTouchCombat({ ram: true }); }}
                onPointerUp={() => onTouchCombat({ ram: false })}
                onPointerCancel={() => onTouchCombat({ ram: false })}
                onPointerLeave={() => onTouchCombat({ ram: false })}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-sm border text-[10px] sm:text-[11px] font-bold flex items-center gap-1 cursor-pointer touch-none ${
                  hud.ramCooldownRatio > 0
                    ? 'bg-[#090b10]/70 border-white/10 text-slate-400'
                    : 'bg-sky-500/90 border-sky-200 text-black'
                }`}
              >
                <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>RAM<span className="hidden sm:inline"> (E)</span></span>
              </button>
            </div>
          )}

          {isTouchDevice ? (
            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto touch-none select-none">
              <button
                type="button"
                aria-label="Steer Left"
                onPointerDown={(e) => { e.preventDefault(); onTouchInput({ steer: 1 }); }}
                onPointerUp={() => onTouchInput({ steer: 0 })}
                onPointerCancel={() => onTouchInput({ steer: 0 })}
                onPointerLeave={() => onTouchInput({ steer: 0 })}
                className="w-13 h-13 sm:w-16 sm:h-16 bg-[#090b10]/85 border border-white/25 text-white text-2xl font-bold rounded-sm active:bg-amber-500 active:text-black touch-none"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Steer Right"
                onPointerDown={(e) => { e.preventDefault(); onTouchInput({ steer: -1 }); }}
                onPointerUp={() => onTouchInput({ steer: 0 })}
                onPointerCancel={() => onTouchInput({ steer: 0 })}
                onPointerLeave={() => onTouchInput({ steer: 0 })}
                className="w-13 h-13 sm:w-16 sm:h-16 bg-[#090b10]/85 border border-white/25 text-white text-2xl font-bold rounded-sm active:bg-amber-500 active:text-black touch-none"
              >
                ›
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-300/90 hud-text-shadow">
              <span>{hud.isBattle ? 'WASD Drive · F Fire · Q Rocket · E Ram · Shift Nitro' : 'WASD / Arrows Drive · Shift Nitro · Space Drift · C Camera'}</span>
            </div>
          )}
        </div>

        {/* Bottom-Right: Tachometer + Speedometer + Nitro + Touch Gas/Brake/Drift */}
        <div className="flex items-end gap-2 sm:gap-3 shrink-0">
          {isTouchDevice && (
            <div className="flex items-end gap-1.5 sm:gap-2 pointer-events-auto touch-none select-none">
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-label="Drift"
                  onPointerDown={(e) => { e.preventDefault(); onTouchInput({ handbrake: true }); }}
                  onPointerUp={() => onTouchInput({ handbrake: false })}
                  onPointerCancel={() => onTouchInput({ handbrake: false })}
                  onPointerLeave={() => onTouchInput({ handbrake: false })}
                  className="w-11 sm:w-14 h-7 sm:h-9 bg-[#111827]/90 border border-white/25 text-slate-100 text-[9px] sm:text-[10px] font-bold rounded-sm touch-none"
                >
                  DRIFT
                </button>
                <button
                  type="button"
                  aria-label="Brake"
                  onPointerDown={(e) => { e.preventDefault(); onTouchInput({ brake: 1 }); }}
                  onPointerUp={() => onTouchInput({ brake: 0 })}
                  onPointerCancel={() => onTouchInput({ brake: 0 })}
                  onPointerLeave={() => onTouchInput({ brake: 0 })}
                  className="w-11 h-11 sm:w-14 sm:h-14 bg-red-600/88 border border-red-400/60 text-white text-[10px] sm:text-xs font-bold rounded-sm touch-none"
                >
                  BRK
                </button>
              </div>
              <button
                type="button"
                aria-label="Nitro"
                onPointerDown={(e) => { e.preventDefault(); onTouchInput({ nitro: true }); }}
                onPointerUp={() => onTouchInput({ nitro: false })}
                onPointerCancel={() => onTouchInput({ nitro: false })}
                onPointerLeave={() => onTouchInput({ nitro: false })}
                className="w-11 h-11 sm:w-14 sm:h-14 bg-sky-500/88 border border-sky-300/60 text-black text-xs font-bold rounded-sm flex items-center justify-center touch-none"
              >
                <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                aria-label="Accelerate"
                onPointerDown={(e) => { e.preventDefault(); onTouchInput({ throttle: 1 }); }}
                onPointerUp={() => onTouchInput({ throttle: 0 })}
                onPointerCancel={() => onTouchInput({ throttle: 0 })}
                onPointerLeave={() => onTouchInput({ throttle: 0 })}
                className="w-13 h-16 sm:w-16 sm:h-20 border text-black text-[11px] sm:text-xs font-extrabold rounded-sm touch-none"
                style={{ backgroundColor: accentHex, borderColor: '#ffffff88' }}
              >
                GAS
              </button>
            </div>
          )}

          {/* Full Tachometer Card (hidden on narrow portrait touch phones where compact top badge is shown) */}
          <div className={`${isTouchDevice ? 'hidden sm:block' : 'block'} landscape-compact-tacho-card relative bg-[#090b10]/88 border border-white/12 px-3 sm:px-4 pt-2 sm:pt-3 pb-2 sm:pb-3 rounded-sm min-w-[140px] sm:min-w-[184px]`}>
            <svg viewBox="0 0 180 68" className="landscape-compact-tacho-arc w-[128px] sm:w-[168px] h-[44px] sm:h-[56px] block mx-auto mb-1">
              <path
                d="M 18 62 A 72 72 0 0 1 162 62"
                fill="none"
                stroke="rgba(148,163,184,0.22)"
                strokeWidth="7"
                strokeLinecap="butt"
              />
              <path
                d="M 18 62 A 72 72 0 0 1 162 62"
                fill="none"
                stroke={rpmColor}
                strokeWidth="7"
                strokeDasharray={arcLen}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 70ms linear' }}
              />
              <text
                x="90"
                y="54"
                textAnchor="middle"
                fill="#94a3b8"
                fontFamily="JetBrains Mono, monospace"
                fontSize="11"
                fontWeight="600"
              >
                {Math.round(hud.rpmRatio * 8500)} RPM
              </text>
            </svg>
            <div className="flex items-end justify-between gap-3 relative z-10">
              <div className="flex items-baseline gap-1.5">
                <span className="landscape-compact-speed font-display font-extrabold text-4xl sm:text-5xl leading-none text-white font-mono-num hud-text-shadow">
                  {displaySpeed}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 tracking-wider">{speedUnit}</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[9px] text-slate-400 tracking-[0.18em]">GEAR</span>
                <span
                  className="font-display font-bold text-2xl leading-none font-mono-num"
                  style={{ color: accentHex }}
                >
                  {hud.gear === -1 ? 'R' : hud.gear}
                </span>
              </div>
            </div>
            {/* Battle HP & Shield Bars */}
            {hud.isBattle && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-semibold tracking-[0.18em] text-emerald-400 w-7">HP</span>
                  <div className="flex-1 h-2 bg-white/10 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-75"
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%`,
                        backgroundColor: hud.hp > 40 ? '#10b981' : '#ef4444',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
            {/* Turbo Boost Bar (live PSI) */}
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[9px] font-semibold tracking-[0.14em] text-amber-300 w-7">TRB</span>
              <div className="flex-1 h-2 bg-white/10 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.turboPsi / Math.max(1, hud.turboPsiMax)) * 100))}%`,
                    backgroundColor:
                      hud.turboPsi >= hud.turboPsiMax * 0.85
                        ? '#f97316'
                        : hud.nitroActive
                        ? '#22d3ee'
                        : accentHex,
                  }}
                />
              </div>
              <span className="text-[9px] font-mono-num text-slate-300 w-10 text-right">
                {Math.round(hud.turboPsi)}PSI
              </span>
            </div>
            {/* Nitro Bar */}
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[9px] font-semibold tracking-[0.18em] text-sky-300 w-7">N2O</span>
              <div className="flex-1 h-2 bg-white/10 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{ width: `${hud.nitro}%`, backgroundColor: hud.nitroActive ? accentHex : '#38bdf8' }}
                />
              </div>
              <span className="text-[9px] font-mono-num text-slate-400 w-10 text-right">
                {hud.nitro}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { ArrowLeft, Check, Lock } from 'lucide-react';
import {
  BRAND_NAME,
  CALIPER_SWATCHES,
  CARS,
  FINISH_OPTIONS,
  LIVERY_OPTIONS,
  MAX_UPGRADE_LEVEL,
  PAINT_SWATCHES,
  PLATE_STYLE_OPTIONS,
  RIDE_HEIGHT_OPTIONS,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  TRACKS,
  UNDERGLOW_OPTIONS,
  UPGRADE_COSTS,
  WEATHERS,
  getEffectiveCarStats,
} from '../game/catalog';
import { getCombatUpgradesEffect } from '../game/combat';
import { t } from '../game/i18n';
import type { CarCustomization, CarId, PlayerProfile, TrackId, UpgradeLevels, WeatherId } from '../game/types';

interface GaragePanelProps {
  profile: PlayerProfile;
  previewTrack: TrackId;
  previewWeather: WeatherId;
  accentHex?: string;
  onSelectCar: (carId: CarId) => void;
  onBuyCar: (carId: CarId) => void;
  onUpdateCustom: (carId: CarId, patch: Partial<CarCustomization>) => void;
  onUpdatePlateText: (text: string) => void;
  onUpgrade: (carId: CarId, part: keyof UpgradeLevels) => void;
  onPreviewChange: (trackId: TrackId, weatherId: WeatherId) => void;
  onOpenSettings?: () => void;
  onRaceNow: () => void;
  onBack: () => void;
}

export function GaragePanel({
  profile,
  previewTrack,
  previewWeather,
  accentHex = '#f59e0b',
  onSelectCar,
  onBuyCar,
  onUpdateCustom,
  onUpdatePlateText,
  onUpgrade,
  onPreviewChange,
  onOpenSettings,
  onRaceNow,
  onBack,
}: GaragePanelProps) {
  const [tab, setTab] = useState<'cars' | 'style' | 'tune'>('cars');
  const car = CARS.find((c) => c.id === profile.selectedCar) || CARS[0];
  const isOwned = profile.ownedCars.includes(car.id);
  const custom = profile.customizations[car.id];
  const upgrades = profile.upgrades[car.id];
  const lang = profile.settings.language;
  const combatFx = getCombatUpgradesEffect(upgrades);
  const effectiveStats = getEffectiveCarStats(car.id, upgrades);
  const peakBoostSpeed = Math.round(effectiveStats.topSpeed * effectiveStats.nitroTopSpeedMult);

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between safe-pad-screen overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 bg-[#0a0c12]/90 hover:bg-[#151a24] border border-white/15 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-100 rounded-sm cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {t(lang, 'back')}
          </button>
          <div
            className="hidden sm:flex items-center px-3.5 py-2 bg-[#0a0c12]/90 border rounded-sm font-display font-extrabold text-xs tracking-[0.22em]"
            style={{ borderColor: `${accentHex}66`, color: accentHex }}
          >
            {BRAND_NAME}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-[#0a0c12]/90 border border-white/12 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-sm">
          <div className="text-[11px] sm:text-xs text-slate-400">
            CR <span className="ml-1 font-mono-num font-bold text-xs sm:text-sm" style={{ color: accentHex }}>{profile.credits.toLocaleString()}</span>
          </div>
          <span aria-hidden="true" className="text-slate-600">|</span>
          <select
            aria-label="Preview Track"
            value={previewTrack}
            onChange={(e) => onPreviewChange(e.target.value as TrackId, previewWeather)}
            className="bg-transparent text-xs text-slate-200 font-medium outline-none cursor-pointer"
          >
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id} className="bg-[#0a0c12]">{t.name}</option>
            ))}
          </select>
          <select
            aria-label="Preview Weather"
            value={previewWeather}
            onChange={(e) => onPreviewChange(previewTrack, e.target.value as WeatherId)}
            className="bg-transparent text-xs text-slate-200 font-medium outline-none cursor-pointer"
          >
            {WEATHERS.map((w) => (
              <option key={w.id} value={w.id} className="bg-[#0a0c12]">{w.name}</option>
            ))}
          </select>
          {onOpenSettings && (
            <>
              <span aria-hidden="true" className="text-slate-600 hidden md:inline">|</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="hidden md:inline text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                Settings
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bottom Compact Horizontal Dock — leaves central 3D car 100% visible */}
      <div className="pointer-events-auto self-center w-full max-w-[960px] max-h-[54dvh] overflow-y-auto racing-scroll bg-[#0a0c12]/92 border border-white/12 rounded-sm p-3 sm:p-4 animate-slide-up">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <h2 className="font-display font-bold text-xl text-white tracking-wide">{car.name}</h2>
            <span className="text-xs text-slate-400">{car.classLabel}</span>
            {car.isNew && <span className="text-xs text-amber-400 font-medium">· Season 4 Drop</span>}
          </div>

          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-sm">
            {(['cars', 'style', 'tune'] as const).map((tKey) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setTab(tKey)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer capitalize whitespace-nowrap ${
                  tab === tKey ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                }`}
              >
                {tKey === 'cars' ? t(lang, 'showroom') : tKey === 'style' ? t(lang, 'paint_aero') : t(lang, 'performance')}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!isOwned}
            onClick={onRaceNow}
            className={`px-5 py-2 text-xs font-bold tracking-wider rounded-sm transition-colors whitespace-nowrap ${
              isOwned
                ? 'bg-amber-500 hover:bg-amber-400 text-black cursor-pointer'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            Race This Car
          </button>
        </div>

        {tab === 'cars' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {CARS.map((item) => {
              const owned = profile.ownedCars.includes(item.id);
              const selected = profile.selectedCar === item.id;
              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-sm border transition-colors ${
                    selected ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-sm text-white">{item.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {item.classLabel} · {item.stats.topSpeed} km/h
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-slate-400">
                    <div>Speed <span className="float-right text-slate-200 font-mono-num">{item.displayRatings.speed}</span></div>
                    <div>Accel <span className="float-right text-slate-200 font-mono-num">{item.displayRatings.accel}</span></div>
                    <div>Grip <span className="float-right text-slate-200 font-mono-num">{item.displayRatings.grip}</span></div>
                    <div>Nitro <span className="float-right text-slate-200 font-mono-num">{item.displayRatings.nitro}</span></div>
                  </div>

                  <div className="mt-3">
                    {owned ? (
                      <button
                        type="button"
                        onClick={() => onSelectCar(item.id)}
                        className={`w-full py-1.5 text-xs font-semibold rounded-sm cursor-pointer transition-colors ${
                          selected ? 'bg-white/15 text-white' : 'bg-white/10 hover:bg-white/20 text-slate-100'
                        }`}
                      >
                        {selected ? 'Equipped' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={profile.credits < item.price}
                        onClick={() => onBuyCar(item.id)}
                        className={`w-full py-1.5 text-xs font-semibold rounded-sm flex items-center justify-center gap-1.5 transition-colors ${
                          profile.credits >= item.price
                            ? 'bg-amber-500 hover:bg-amber-400 text-black cursor-pointer'
                            : 'bg-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Lock className="w-3 h-3" />
                        Buy {item.price.toLocaleString()}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'style' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs max-h-[220px] overflow-y-auto racing-scroll pr-1">
            <div className="space-y-3">
              <div>
                <div className="text-slate-400 mb-1.5">Number Plate Name (Live on 3D Car)</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={10}
                    aria-label="Car Number Plate Name"
                    value={profile.settings.plateText}
                    onChange={(e) => onUpdatePlateText(e.target.value.toUpperCase())}
                    placeholder="YOUR NAME"
                    className="flex-1 bg-black/50 border border-white/20 px-2.5 py-1.5 text-xs font-mono-num font-bold tracking-widest text-white rounded-sm outline-none uppercase"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 mt-2">
                  {PLATE_STYLE_OPTIONS.map((ps) => (
                    <button
                      key={ps.id}
                      type="button"
                      onClick={() => onUpdateCustom(car.id, { plateStyle: ps.id })}
                      className={`py-1 rounded-sm border text-[10px] font-semibold cursor-pointer ${
                        custom.plateStyle === ps.id ? 'border-amber-400 text-white' : 'border-white/12 text-slate-300'
                      }`}
                      style={custom.plateStyle === ps.id ? { backgroundColor: `${ps.border}33` } : undefined}
                    >
                      {ps.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-slate-400 mb-1.5">Body Paint</div>
                <div className="flex flex-wrap gap-1.5">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={sw.name}
                      onClick={() => onUpdateCustom(car.id, { color: sw.hex, accentColor: sw.accent })}
                      className={`w-6 h-6 rounded-sm border-2 cursor-pointer transition-transform ${
                        custom.color === sw.hex ? 'border-white scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-slate-400 mb-1.5">Paint Finish</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {FINISH_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onUpdateCustom(car.id, { finish: f.id })}
                      className={`py-1.5 rounded-sm border text-[11px] font-medium cursor-pointer ${
                        custom.finish === f.id ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">Livery</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LIVERY_OPTIONS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onUpdateCustom(car.id, { livery: l.id })}
                      className={`py-1.5 rounded-sm border text-[11px] font-medium cursor-pointer ${
                        custom.livery === l.id ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-slate-400 mb-1.5">Underglow Neon</div>
                <div className="grid grid-cols-6 gap-1">
                  {UNDERGLOW_OPTIONS.map((ug) => (
                    <button
                      key={ug.id}
                      type="button"
                      aria-label={`Underglow ${ug.label}`}
                      onClick={() => onUpdateCustom(car.id, { underglow: ug.id })}
                      className={`h-6 rounded-sm border-2 cursor-pointer text-[9px] font-bold ${
                        custom.underglow === ug.id ? 'border-white scale-105' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: ug.hex, color: ug.id === 'off' ? '#94a3b8' : '#090b10' }}
                    >
                      {ug.id === 'off' ? 'OFF' : ''}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-slate-400 mb-1.5">Rear Spoiler</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {SPOILER_OPTIONS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onUpdateCustom(car.id, { spoiler: sp.id })}
                      className={`py-1.5 rounded-sm border text-[11px] font-medium cursor-pointer ${
                        custom.spoiler === sp.id ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-white/10 text-slate-300'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-slate-400 mb-1.5">Wheel Rims</div>
                  <div className="grid grid-cols-3 gap-1">
                    {RIM_OPTIONS.map((rm) => (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => onUpdateCustom(car.id, { rims: rm.id })}
                        className={`py-1 rounded-sm border text-[10px] font-medium cursor-pointer ${
                          custom.rims === rm.id ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-white/10 text-slate-300'
                        }`}
                      >
                        {rm.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1.5">Ride Height</div>
                  <div className="grid grid-cols-3 gap-1">
                    {RIDE_HEIGHT_OPTIONS.map((rh) => (
                      <button
                        key={rh.id}
                        type="button"
                        onClick={() => onUpdateCustom(car.id, { rideHeight: rh.id })}
                        className={`py-1 rounded-sm border text-[10px] font-medium cursor-pointer ${
                          custom.rideHeight === rh.id ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-white/10 text-slate-300'
                        }`}
                      >
                        {rh.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="text-slate-400 mb-1 flex justify-between">
                    <span>Tint</span>
                    <span className="font-mono-num text-slate-200">{Math.round(custom.tint * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Window Tint"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={custom.tint}
                    onChange={(e) => onUpdateCustom(car.id, { tint: Number(e.target.value) })}
                    className="w-full cursor-pointer"
                    style={{ accentColor: accentHex }}
                  />
                </div>
                <div>
                  <div className="text-slate-400 mb-1">Calipers</div>
                  <div className="flex gap-1">
                    {CALIPER_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Caliper ${hex}`}
                        onClick={() => onUpdateCustom(car.id, { caliperColor: hex })}
                        className={`w-5 h-5 rounded-sm border-2 cursor-pointer ${
                          custom.caliperColor === hex ? 'border-white' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'tune' && (
          <div className="space-y-3 max-h-[340px] overflow-y-auto racing-scroll pr-1">
            {/* Turbo Engine & Advanced Tuning (Lv 0..5 Pro/Hyper) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold tracking-[0.18em] uppercase text-amber-400">
                  {t(lang, 'engine_upgrades')}
                </span>
                <span className="text-[11px] font-mono-num text-cyan-300 font-semibold">
                  {effectiveStats.topSpeed} KM/H · BOOST {peakBoostSpeed} · {Math.round(effectiveStats.turboPsiMax)} PSI · ACCEL {effectiveStats.accel.toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                {([
                  { key: 'engine', label: 'Engine Block', effect: '+14 km/h · +1.8 accel' },
                  { key: 'turbo', label: 'Twin Turbo', effect: '+12 km/h · +4 PSI · +2.6 acc' },
                  { key: 'ecu', label: t(lang, 'ecu_tune'), effect: '+9 km/h · +4% turn & grip' },
                  { key: 'nitroCore', label: t(lang, 'nitro_core'), effect: '+16% regen · +4.5% boost' },
                  { key: 'tires', label: 'Compound Tires', effect: '+7% lateral grip' },
                  { key: 'brakes', label: 'Carbon Brakes', effect: '+10% stop force' },
                ] as const).map((part) => {
                  const lvl = upgrades[part.key] ?? 0;
                  const isMax = lvl >= MAX_UPGRADE_LEVEL;
                  const cost = isMax ? 0 : UPGRADE_COSTS[lvl + 1];
                  const canAfford = profile.credits >= cost;
                  const isProStage = lvl >= 3 && !isMax;
                  return (
                    <div
                      key={part.key}
                      className={`p-2 rounded-sm border ${
                        lvl >= 4
                          ? 'bg-cyan-500/[0.08] border-cyan-400/45'
                          : 'bg-white/[0.03] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="text-[11px] font-semibold text-white truncate">{part.label}</div>
                        <span className={`text-[10px] font-mono-num shrink-0 ${lvl >= 4 ? 'text-cyan-300 font-bold' : 'text-amber-300'}`}>
                          Lv {lvl}/{MAX_UPGRADE_LEVEL}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-slate-400 mt-0.5 leading-snug">{part.effect}</div>
                      <div className="flex gap-0.5 my-2">
                        {[1, 2, 3, 4, 5].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 flex-1 ${
                              step <= lvl
                                ? step >= 4
                                  ? 'bg-cyan-400'
                                  : 'bg-amber-400'
                                : 'bg-white/12'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isMax || !canAfford || !isOwned}
                        onClick={() => onUpgrade(car.id, part.key)}
                        className={`w-full py-1 text-[10.5px] font-bold rounded-sm transition-colors ${
                          isMax
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : !isOwned || !canAfford
                            ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                            : isProStage
                            ? 'bg-cyan-400 hover:bg-cyan-300 text-black cursor-pointer'
                            : 'bg-amber-500 hover:bg-amber-400 text-black cursor-pointer'
                        }`}
                      >
                        {isMax ? t(lang, 'maxed') : `${isProStage ? 'PRO ' : ''}${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Combat & Armor upgrades (Lv 0..5) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold tracking-[0.18em] uppercase text-red-400">
                  {t(lang, 'combat_upgrades')}
                </span>
                <span className="text-[11px] font-mono-num text-slate-300">
                  HP {combatFx.maxHp} · SHD {combatFx.maxShield} · GUN {combatFx.gunDamage} · RKT {combatFx.rocketDamage} ({combatFx.maxRockets})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  { key: 'armor', label: t(lang, 'armor_plating'), effect: '+25 HP · +15 Shield · +18% Ram' },
                  { key: 'weapons', label: t(lang, 'weapon_core'), effect: '+22% Gun DMG · Faster fire' },
                  { key: 'rockets', label: t(lang, 'rocket_rack'), effect: '+2 Rockets · +16% Blast DMG' },
                ] as const).map((part) => {
                  const lvl = upgrades[part.key] ?? 0;
                  const isMax = lvl >= MAX_UPGRADE_LEVEL;
                  const cost = isMax ? 0 : UPGRADE_COSTS[lvl + 1];
                  const canAfford = profile.credits >= cost;
                  return (
                    <div key={part.key} className="p-2 bg-red-500/[0.06] border border-red-500/30 rounded-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-white">{part.label}</div>
                        <span className="text-[10px] font-mono-num text-red-300">Lv {lvl}/{MAX_UPGRADE_LEVEL}</span>
                      </div>
                      <div className="text-[10px] text-slate-300 mt-0.5">{part.effect}</div>
                      <div className="flex gap-0.5 my-2">
                        {[1, 2, 3, 4, 5].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 flex-1 ${
                              step <= lvl
                                ? step >= 4
                                  ? 'bg-amber-400'
                                  : 'bg-red-400'
                                : 'bg-white/12'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={isMax || !canAfford || !isOwned}
                        onClick={() => onUpgrade(car.id, part.key)}
                        className={`w-full py-1 text-[10.5px] font-bold rounded-sm transition-colors ${
                          isMax
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : !isOwned || !canAfford
                            ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                            : 'bg-red-600 hover:bg-red-500 text-white cursor-pointer'
                        }`}
                      >
                        {isMax ? t(lang, 'maxed') : `${t(lang, 'upgrade_btn')} ${cost.toLocaleString()}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

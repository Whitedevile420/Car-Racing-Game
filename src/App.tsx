import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud, Crosshair, Flag, Globe, Sliders, SlidersHorizontal, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { ApexEngine } from './game/engine';
import { MultiplayerClient } from './game/multiplayer';
import {
  ACCENT_THEMES,
  BRAND_NAME,
  CAR_BY_ID,
  CONTENT_UPDATES,
  MAX_UPGRADE_LEVEL,
  TRACKS,
  UPGRADE_COSTS,
  WEATHERS,
  createDefaultProfile,
  normalizeProfile,
} from './game/catalog';
import {
  detectPlatform,
  loadLocalProfile,
  pullCloudProfile,
  pushCloudProfile,
  saveLocalProfile,
  setServerBaseUrl,
  submitLeaderboardEntry,
} from './game/api';
import { t } from './game/i18n';
import type { CarInput } from './game/physics';
import type {
  CarCustomization,
  CarId,
  CareerEvent,
  GameScreen,
  GameSettings,
  HudSnapshot,
  MpRoomState,
  MpRoomSummary,
  PlayerProfile,
  RaceConfig,
  RaceResult,
  TournamentSpec,
  TrackId,
  UpgradeLevels,
  WeatherId,
} from './game/types';
import { TitleEmblem } from './components/TitleEmblem';
import { RacingHud } from './components/RacingHud';
import { GaragePanel } from './components/GaragePanel';
import { SettingsPanel } from './components/SettingsPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  CareerPanel,
  MultiplayerPanel,
  PauseModal,
  ProfilePanel,
  RankingsPanel,
  ResultsModal,
} from './components/Overlays';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0.14,
  gear: 1,
  nitro: 100,
  nitroActive: false,
  turboPsi: 0,
  turboPsiMax: 12,
  position: 1,
  totalRacers: 6,
  lap: 1,
  totalLaps: 3,
  raceTimeMs: 0,
  currentLapMs: 0,
  bestLapMs: null,
  driftScore: 0,
  driftCombo: 1,
  wrongWay: false,
  countdown: 0,
  weatherName: 'Golden Dusk',
  gripPct: 96,
  slipAngleDeg: 0,
  offTrack: false,
  cameraMode: 'chase',
  muted: false,
  gapLabel: 'LEADER',
  carProgress: [],
  isBattle: false,
  hp: 100,
  maxHp: 100,
  shield: 20,
  rockets: 4,
  maxRockets: 6,
  kills: 0,
  deaths: 0,
  respawnTimer: 0,
  gunCooldownRatio: 0,
  rocketCooldownRatio: 0,
  ramCooldownRatio: 0,
  redScore: 0,
  blueScore: 0,
  playerTeam: 'ffa',
  killFeed: [],
  damageFlash: 0,
};

function mapScreenToBodyState(screen: GameScreen): string {
  if (screen === 'playing') return 'playing';
  if (screen === 'paused') return 'paused';
  if (screen === 'gameover') return 'gameover';
  return 'title';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const plat = detectPlatform();
    const saved = loadLocalProfile();
    if (saved) return normalizeProfile(saved, plat);
    const fresh = createDefaultProfile(plat);
    saveLocalProfile(fresh);
    return fresh;
  });
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const [screen, setScreen] = useState<GameScreen>('title');
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const [settingsReturn, setSettingsReturn] = useState<'title' | 'paused' | 'garage'>('title');

  const [quickTrack, setQuickTrack] = useState<TrackId>('solaris');
  const [quickWeather, setQuickWeather] = useState<WeatherId>('dusk');
  const [lastConfig, setLastConfig] = useState<RaceConfig>({
    mode: 'quick',
    trackId: 'solaris',
    weatherId: 'dusk',
    laps: 3,
    opponents: 5,
    aiSkill: 0.86,
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [outlinePoints, setOutlinePoints] = useState<Array<{ x: number; z: number }>>([]);
  const [lastResult, setLastResult] = useState<RaceResult | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Multiplayer state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpOnlineCount, setMpOnlineCount] = useState(1);
  const [mpSelfId, setMpSelfId] = useState('');
  const [mpRooms, setMpRooms] = useState<MpRoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<MpRoomState | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [inviteRoomCode, setInviteRoomCode] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('room')?.toUpperCase() || '';
    } catch {
      return '';
    }
  });

  const updateProfileState = useCallback((updater: (prev: PlayerProfile) => PlayerProfile) => {
    setProfile((prev) => {
      const next = { ...updater(prev), updatedAt: Date.now() };
      saveLocalProfile(next);
      return next;
    });
  }, []);

  const startRaceWithConfig = useCallback((config: RaceConfig) => {
    const engine = engineRef.current;
    if (!engine) return;
    const p = profileRef.current;
    (document.activeElement as HTMLElement | null)?.blur?.();
    setLastConfig(config);
    setLastResult(null);
    document.body.dataset.state = 'playing';
    setScreen('playing');
    engine.startRace(config, p.selectedCar, p.customizations[p.selectedCar], p.upgrades[p.selectedCar]);
    setOutlinePoints(engine.getTrackOutlinePoints());
  }, []);

  const handleRaceFinish = useCallback(
    (result: RaceResult) => {
      const p = profileRef.current;
      const isNewBest =
        !p.bestLapByTrack[result.trackId] || result.bestLapMs < p.bestLapByTrack[result.trackId]!;
      const enriched: RaceResult = { ...result, isNewBestLap: isNewBest };
      setLastResult(enriched);
      document.body.dataset.state = 'gameover';
      setScreen('gameover');

      updateProfileState((prev) => {
        const nextXp = prev.xp + result.xpEarned;
        const nextLevel = Math.max(prev.level, 1 + Math.floor(nextXp / 1000));
        const careerCompleted = [...prev.careerCompleted];
        const careerBestPos = { ...prev.careerBestPos };
        if (result.careerEventId) {
          const prevBest = careerBestPos[result.careerEventId];
          if (!prevBest || result.position < prevBest) careerBestPos[result.careerEventId] = result.position;
          if (result.position <= 3 && !careerCompleted.includes(result.careerEventId)) {
            careerCompleted.push(result.careerEventId);
          }
        }
        return {
          ...prev,
          credits: prev.credits + result.creditsEarned,
          xp: nextXp,
          level: nextLevel,
          totalRaces: prev.totalRaces + 1,
          totalWins: prev.totalWins + (result.position === 1 ? 1 : 0),
          highestSpeedKmh: Math.max(prev.highestSpeedKmh, result.topSpeedKmh),
          bestLapByTrack: isNewBest
            ? { ...prev.bestLapByTrack, [result.trackId]: result.bestLapMs }
            : prev.bestLapByTrack,
          careerCompleted,
          careerBestPos,
        };
      });

      void submitLeaderboardEntry({
        driverName: p.driverName,
        carId: p.selectedCar,
        trackId: result.trackId,
        weatherId: result.weatherId,
        bestLapMs: result.bestLapMs,
        totalTimeMs: result.totalTimeMs,
        platform: p.platform,
        tournamentId: result.tournamentId,
      });

      // Quietly push cloud save after finish
      const updated = {
        ...p,
        credits: p.credits + result.creditsEarned,
        totalRaces: p.totalRaces + 1,
      };
      void pushCloudProfile(updated);
    },
    [updateProfileState]
  );

  // Mount isolated 3D engine & WebSocket client ONCE
  useEffect(() => {
    const updateTouchDetect = () => {
      setIsTouchDevice(
        typeof window !== 'undefined' &&
          (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900)
      );
    };
    updateTouchDetect();
    window.addEventListener('resize', updateTouchDetect);
    window.addEventListener('orientationchange', updateTouchDetect);

    const mount = mountRef.current;
    if (!mount) return;

    const engine = new ApexEngine(mount, {
      onHudUpdate: (snap) => setHud(snap),
      onRaceFinish: handleRaceFinish,
      onSendMultiplayerState: (st) => mpRef.current?.sendCarState(st),
      onSendCombatFire: (pkt) => mpRef.current?.sendCombatFire(pkt),
      onSendCombatHit: (targetId, weapon) => mpRef.current?.sendCombatHit(targetId, weapon),
      onContextLost: () => setContextLost(true),
    });
    engineRef.current = engine;
    engine.audio.setMuted(profileRef.current.muted);
    engine.setPlayerName(profileRef.current.driverName);
    engine.applySettings(profileRef.current.settings);
    engine.updatePlayerCustomization(
      profileRef.current.selectedCar,
      profileRef.current.customizations[profileRef.current.selectedCar],
      profileRef.current.upgrades[profileRef.current.selectedCar]
    );
    setOutlinePoints(engine.getTrackOutlinePoints());

    const mp = new MultiplayerClient({
      onStatusChange: (connected, count, selfId) => {
        setMpConnected(connected);
        setMpOnlineCount(count);
        if (selfId) setMpSelfId(selfId);
      },
      onLobbyUpdate: (rooms, count) => {
        setMpRooms(rooms);
        setMpOnlineCount(count);
      },
      onRoomJoined: (room, selfId) => {
        setMpSelfId(selfId);
        setActiveRoom(room);
        setMpError(null);
      },
      onRoomState: (room) => setActiveRoom(room),
      onRaceStart: (room) => {
        setActiveRoom(room);
        engine.clearRemoteCars();
        const selfPl = room.players.find((pl) => pl.id === mpRef.current?.selfId);
        startRaceWithConfig({
          mode: room.mode === 'race' ? 'multiplayer' : room.mode,
          trackId: room.trackId,
          weatherId: room.weatherId,
          laps: room.laps,
          opponents: Math.max(0, 6 - room.players.length),
          aiSkill: 0.88,
          roomId: room.id,
          roomMode: room.mode,
          team: selfPl?.team || 'ffa',
        });
      },
      onRemoteCarState: (st) => engine.setRemoteCarState(st),
      onCombatFire: (pkt) => engine.handleRemoteCombatFire(pkt),
      onCombatHit: (res) => {
        if (res.targetId === mpRef.current?.selfId) {
          engine.handleLocalDamagedFromRemote(res.targetHp, res.ko, res.attackerName, res.weapon, res.attackerTeam);
        }
        engine.handleRemoteCombatHit(res);
      },
      onCombatRespawn: (playerId) => {
        engine.handleRemoteRespawn(playerId, playerId === mpRef.current?.selfId);
      },
      onPlayerLeft: (id) => engine.removeRemoteCar(id),
      onError: (msg) => setMpError(msg),
    });
    mpRef.current = mp;

    // Support ?autostart=1 and ?room=CODE invite links
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startRaceWithConfig({
        mode: 'quick',
        trackId: 'solaris',
        weatherId: 'dusk',
        laps: 3,
        opponents: 5,
        aiSkill: 0.85,
      });
    } else if (params.get('room')) {
      setInviteRoomCode(params.get('room')!.toUpperCase());
      setScreen('multiplayer');
    } else {
      document.body.dataset.state = 'title';
    }

    // Global Android WebView / mobile Safari audio unlock on any first user gesture or app resume
    const unlockAudio = () => {
      engineRef.current?.audio.unlock();
    };
    const onVisibilityResume = () => {
      if (document.visibilityState === 'visible') {
        engineRef.current?.audio.unlock();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('pageshow', unlockAudio, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityResume);

    return () => {
      window.removeEventListener('resize', updateTouchDetect);
      window.removeEventListener('orientationchange', updateTouchDetect);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('pageshow', unlockAudio);
      document.removeEventListener('visibilitychange', onVisibilityResume);
      mp.dispose();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleRaceFinish, startRaceWithConfig]);

  // Keep body data-state and engine screen mode synced
  useEffect(() => {
    document.body.dataset.state = mapScreenToBodyState(screen);
    engineRef.current?.setScreenMode(screen);
  }, [screen]);

  // Keep engine synced with player customization settings
  useEffect(() => {
    engineRef.current?.applySettings(profile.settings);
  }, [profile.settings]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const cur = screenRef.current;
      if (cur === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        const s = profileRef.current.settings;
        startRaceWithConfig({
          mode: 'quick',
          trackId: quickTrack,
          weatherId: quickWeather,
          laps: s.raceLaps,
          opponents: s.raceOpponents,
          aiSkill: s.raceAiSkill,
        });
      } else if (cur === 'playing' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        setScreen('paused');
      } else if (cur === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        setScreen('playing');
      } else if (cur === 'playing' && e.code === 'KeyC') {
        engineRef.current?.cycleCamera();
      } else if (cur === 'playing' && e.code === 'KeyR') {
        startRaceWithConfig(lastConfig);
      } else if (e.code === 'KeyM') {
        updateProfileState((prev) => {
          const nextMuted = !prev.muted;
          engineRef.current?.audio.setMuted(nextMuted);
          return { ...prev, muted: nextMuted };
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lastConfig, quickTrack, quickWeather, startRaceWithConfig, updateProfileState]);

  const handleToggleMute = () => {
    engineRef.current?.audio.unlock();
    updateProfileState((prev) => {
      const nextMuted = !prev.muted;
      engineRef.current?.audio.setMuted(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    engineRef.current?.audio.playUiTick();
    if (patch.serverUrl !== undefined) {
      setServerBaseUrl(patch.serverUrl);
    }
    updateProfileState((prev) => {
      const nextSettings = { ...prev.settings, ...patch };
      engineRef.current?.applySettings(nextSettings);
      return { ...prev, settings: nextSettings };
    });
  };

  const handleReconnectServer = (url: string) => {
    const normalized = setServerBaseUrl(url);
    updateProfileState((prev) => ({
      ...prev,
      settings: { ...prev.settings, serverUrl: normalized },
    }));
    mpRef.current?.reconnectWithUrl(normalized);
  };

  const openSettingsFrom = (origin: 'title' | 'paused' | 'garage') => {
    engineRef.current?.audio.playUiTick();
    setSettingsReturn(origin);
    setScreen('settings');
  };

  const handlePreviewChange = (trackId: TrackId, weatherId: WeatherId) => {
    setQuickTrack(trackId);
    setQuickWeather(weatherId);
    engineRef.current?.setPreviewEnvironment(trackId, weatherId);
  };

  const handleSelectCar = (carId: CarId) => {
    engineRef.current?.audio.playUiTick();
    updateProfileState((prev) => {
      const next = { ...prev, selectedCar: carId };
      engineRef.current?.updatePlayerCustomization(carId, next.customizations[carId], next.upgrades[carId]);
      return next;
    });
  };

  const handleBuyCar = (carId: CarId) => {
    const spec = CAR_BY_ID[carId];
    if (profile.credits < spec.price || profile.ownedCars.includes(carId)) return;
    engineRef.current?.audio.playUiTick();
    updateProfileState((prev) => {
      const next = {
        ...prev,
        credits: prev.credits - spec.price,
        ownedCars: [...prev.ownedCars, carId],
        selectedCar: carId,
      };
      engineRef.current?.updatePlayerCustomization(carId, next.customizations[carId], next.upgrades[carId]);
      return next;
    });
  };

  const handleUpdateCustom = (carId: CarId, patch: Partial<CarCustomization>) => {
    engineRef.current?.audio.playUiTick();
    updateProfileState((prev) => {
      const updatedCustom = { ...prev.customizations[carId], ...patch };
      const next = {
        ...prev,
        customizations: { ...prev.customizations, [carId]: updatedCustom },
      };
      engineRef.current?.updatePlayerCustomization(carId, updatedCustom, next.upgrades[carId]);
      return next;
    });
  };

  const handleUpgrade = (carId: CarId, part: keyof UpgradeLevels) => {
    const currentLvl = profile.upgrades[carId][part] ?? 0;
    if (currentLvl >= MAX_UPGRADE_LEVEL) return;
    const cost = UPGRADE_COSTS[currentLvl + 1];
    if (profile.credits < cost) return;
    engineRef.current?.audio.playUiTick();
    updateProfileState((prev) => {
      const updatedUpgrades = { ...prev.upgrades[carId], [part]: currentLvl + 1 };
      const next = {
        ...prev,
        credits: prev.credits - cost,
        upgrades: { ...prev.upgrades, [carId]: updatedUpgrades },
      };
      engineRef.current?.updatePlayerCustomization(carId, next.customizations[carId], updatedUpgrades);
      return next;
    });
  };

  const handleStartCareerEvent = (ev: CareerEvent) => {
    startRaceWithConfig({
      mode: 'career',
      trackId: ev.trackId,
      weatherId: ev.weatherId,
      laps: ev.laps,
      opponents: ev.opponents,
      aiSkill: ev.aiSkill,
      careerEventId: ev.id,
    });
  };

  const handleEnterTournament = (tour: TournamentSpec) => {
    startRaceWithConfig({
      mode: 'tournament',
      trackId: tour.trackId,
      weatherId: tour.weatherId,
      laps: tour.laps,
      opponents: 5,
      aiSkill: 0.94,
      tournamentId: tour.id,
    });
  };

  const handlePushCloud = async () => {
    setSyncStatus('Saving to cloud...');
    const res = await pushCloudProfile(profileRef.current);
    setSyncStatus(res.ok ? 'Saved to cloud. Use your code on any device.' : res.error || 'Sync failed.');
  };

  const handlePullCloud = async (code: string) => {
    if (!code.trim()) {
      setSyncStatus('Enter a save code like APX-ABCD-1234.');
      return;
    }
    setSyncStatus('Restoring cloud save...');
    const res = await pullCloudProfile(code);
    if (res.profile) {
      const normalized = normalizeProfile(res.profile, detectPlatform());
      saveLocalProfile(normalized);
      setProfile(normalized);
      engineRef.current?.applySettings(normalized.settings);
      engineRef.current?.updatePlayerCustomization(
        normalized.selectedCar,
        normalized.customizations[normalized.selectedCar],
        normalized.upgrades[normalized.selectedCar]
      );
      setSyncStatus(`Loaded ${normalized.driverName} (Lv ${normalized.level}).`);
    } else {
      setSyncStatus(res.error || 'Save code not found.');
    }
  };

  const handleTouchDragInput = useCallback((patch: Partial<CarInput> | null) => {
    engineRef.current?.setTouchDragInput(patch);
  }, []);

  const activeCarColor = profile.customizations[profile.selectedCar].color;
  const accent = ACCENT_THEMES[profile.settings.accentTheme] || ACCENT_THEMES.amber;
  const lang = profile.settings.language;
  const showTouchControls =
    profile.settings.touchControls === 'on'
      ? true
      : profile.settings.touchControls === 'off'
      ? false
      : isTouchDevice;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#08090c]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        data-testid="race-canvas-container"
        className="fixed inset-0 z-0"
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08090c] text-slate-200 p-6 text-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-amber-400">Graphics Context Lost</h2>
            <p className="text-sm text-slate-400 mt-2">Reload the page to restore the 3D racing viewport.</p>
          </div>
        </div>
      )}

      {/* Subtle directional scrim strictly over left/bottom edges on Title so hero car glows right-center */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-10 pointer-events-none bg-gradient-to-r from-[#06080d]/82 via-[#06080d]/32 to-transparent" />
      )}

      {/* ───────────────────── TITLE SCREEN ───────────────────── */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto overflow-x-hidden">
          <div className="flex-1 flex flex-col justify-between safe-pad-title pb-2 min-h-0">
          {/* Top Branding & Utility Bar */}
          <div className="flex items-center justify-between gap-2 min-w-0 shrink-0">
            <div
              className="flex items-center gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#090b10]/86 border rounded-sm min-w-0 max-w-[66vw] sm:max-w-none"
              style={{ borderColor: `${accent.primary}70` }}
            >
              <span
                className="font-display font-extrabold text-[10px] sm:text-sm tracking-[0.16em] sm:tracking-[0.24em] truncate"
                style={{ color: accent.primary }}
              >
                {BRAND_NAME}
              </span>
              {profile.settings.plateText && (
                <>
                  <span aria-hidden="true" className="text-white/25 hidden sm:inline">|</span>
                  <span className="hidden sm:inline font-mono-num text-[11px] font-bold tracking-widest text-slate-200">
                    {profile.settings.plateText}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-200 px-3 py-2 bg-[#090b10]/82 border border-white/12 rounded-sm">
                <span className="font-medium">{profile.driverName}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono-num font-semibold" style={{ color: accent.primary }}>
                  {profile.credits.toLocaleString()} CR
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-slate-300">Lv {profile.level}</span>
              </div>
              <PWAInstallButton accentHex={accent.primary} compact />
              <button
                type="button"
                aria-label="Customize Game"
                onClick={() => openSettingsFrom('title')}
                className="h-8 sm:h-9 px-2 sm:px-3 flex items-center gap-1.5 bg-[#090b10]/82 hover:bg-[#161b26] border border-white/15 text-slate-200 text-xs font-semibold rounded-sm cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" style={{ color: accent.primary }} />
                <span className="hidden sm:inline">Customize</span>
              </button>
              <button
                type="button"
                aria-label={profile.muted ? 'Unmute' : 'Mute'}
                onClick={handleToggleMute}
                className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center bg-[#090b10]/80 hover:bg-[#161b26] border border-white/15 text-slate-200 rounded-sm cursor-pointer"
              >
                {profile.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Responsive title lockup + primary action */}
          <div className="my-auto py-2 sm:py-4 w-full max-w-[540px] space-y-3 sm:space-y-5 animate-slide-up landscape-compact-title">
            <TitleEmblem accentHex={accent.primary} />

            {/* Mobile compact credit strip */}
            <div className="flex md:hidden items-center gap-2 text-[11px] text-slate-200 font-medium hud-text-shadow">
              <span>{profile.driverName}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono-num font-bold" style={{ color: accent.primary }}>
                {profile.credits.toLocaleString()} CR
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300">Lv {profile.level}</span>
            </div>

            {/* Compact Track & Weather Selector */}
            <div className="space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {TRACKS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handlePreviewChange(t.id, quickWeather)}
                    className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                      quickTrack === t.id
                        ? 'bg-white/18 border-amber-400 text-white'
                        : 'bg-[#090b10]/76 border-white/14 text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {WEATHERS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handlePreviewChange(quickTrack, w.id)}
                    className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                      quickWeather === w.id
                        ? 'bg-amber-500/24 border-amber-400 text-amber-200'
                        : 'bg-[#090b10]/76 border-white/14 text-slate-300 hover:text-white'
                    }`}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-0.5">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  engineRef.current?.audio.unlock();
                  startRaceWithConfig({
                    mode: 'quick',
                    trackId: quickTrack,
                    weatherId: quickWeather,
                    laps: profile.settings.raceLaps,
                    opponents: profile.settings.raceOpponents,
                    aiSkill: profile.settings.raceAiSkill,
                  });
                }}
                style={{ backgroundColor: accent.primary }}
                className="px-4 sm:px-7 py-2.5 sm:py-3.5 landscape-compact-btn hover:brightness-110 active:scale-[0.98] text-black font-display font-extrabold text-sm sm:text-lg tracking-wider sm:tracking-widest rounded-sm transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2"
              >
                <Flag className="w-4 h-4 sm:w-5 sm:h-5" />
                {t(lang, 'race_now')}
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.audio.unlock();
                  startRaceWithConfig({
                    mode: 'team_battle',
                    trackId: 'arena',
                    weatherId: quickWeather,
                    laps: profile.settings.raceLaps,
                    opponents: Math.max(3, profile.settings.raceOpponents),
                    aiSkill: profile.settings.raceAiSkill,
                    team: 'red',
                    isOfflineBattle: true,
                  });
                }}
                className="px-3.5 sm:px-5 py-2.5 sm:py-3.5 landscape-compact-btn bg-red-600 hover:bg-red-500 active:scale-[0.98] border border-red-400/50 text-white font-display font-extrabold text-xs sm:text-base tracking-wider rounded-sm transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2"
              >
                <Crosshair className="w-4 h-4" />
                {t(lang, 'battle_arena')}
              </button>

              <button
                type="button"
                onClick={() => setScreen('garage')}
                className="px-3.5 sm:px-5 py-2.5 sm:py-3.5 landscape-compact-btn bg-[#0b0e15]/85 hover:bg-[#171c28] border border-white/18 text-white text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 sm:gap-2"
              >
                <SlidersHorizontal className="w-4 h-4" style={{ color: accent.primary }} />
                {t(lang, 'garage')}
              </button>
            </div>

            {/* Secondary mode links */}
            <nav className="flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-1.5 pt-0.5 text-xs sm:text-sm font-medium text-slate-200 whitespace-nowrap">
              <button
                type="button"
                onClick={() => setScreen('career')}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer hud-text-shadow"
              >
                <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Career
              </button>
              <button
                type="button"
                onClick={() => {
                  mpRef.current?.requestRooms();
                  setScreen('multiplayer');
                }}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer hud-text-shadow"
              >
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Multiplayer
              </button>
              <button
                type="button"
                onClick={() => setScreen('rankings')}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer hud-text-shadow"
              >
                <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Rankings
              </button>
              <button
                type="button"
                onClick={() => {
                  setSyncStatus(null);
                  setScreen('profile');
                }}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer hud-text-shadow"
              >
                <Cloud className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Cloud Save
              </button>
              <button
                type="button"
                onClick={() => openSettingsFrom('title')}
                className="hidden sm:flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer hud-text-shadow"
              >
                <Sliders className="w-4 h-4" /> Customize
              </button>
            </nav>
          </div>
          </div>

          {/* Flat control hint + smooth scrolling community marquee (edge-to-edge on all phones) */}
          <div className="w-full shrink-0">
            <div className="px-4 sm:px-10 py-1 bg-[#080a0f]/74 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-xs text-slate-200 landscape-compact-hide">
              <span className="hidden md:inline">WASD / Arrows Drive · Shift Nitro · Space Drift · C Camera · Esc Pause · Enter Start</span>
              <span className="md:hidden">Tap screen for Music & Sound · Portrait & Landscape Auto-Fit</span>
              <span className="font-semibold text-amber-400">Developed by DK Enterprisess · Coder DK</span>
            </div>
            <div className="w-full overflow-hidden bg-[#080a0f]/92 border-t border-white/10 py-1.5 sm:py-2 safe-bottom-bar">
              <div className="animate-marquee flex items-center gap-8 sm:gap-10 text-[11px] sm:text-xs text-slate-300 whitespace-nowrap">
                {[...CONTENT_UPDATES, ...CONTENT_UPDATES].map((item, idx) => (
                  <span key={`${item.id}-${idx}`} className="flex items-center gap-2">
                    <span className="text-amber-400 font-semibold">{item.tag}</span>
                    <span className="text-white font-medium">{item.title}</span>
                    <span className="text-slate-400 hidden sm:inline">{item.summary}</span>
                    <span aria-hidden="true" className="text-slate-600 pl-4">·</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────── PLAYING HUD ───────────────────── */}
      {screen === 'playing' && (
        <RacingHud
          hud={hud}
          outlinePoints={outlinePoints}
          muted={profile.muted}
          isTouchDevice={showTouchControls}
          touchDragEnabled={profile.settings.touchDragDrive ?? true}
          language={lang}
          brandName={BRAND_NAME}
          speedUnit={profile.settings.speedUnit}
          showMinimap={profile.settings.showMinimap}
          accentHex={accent.primary}
          plateText={profile.settings.plateText}
          onToggleMute={handleToggleMute}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onPause={() => setScreen('paused')}
          onRestart={() => startRaceWithConfig(lastConfig)}
          onTouchInput={(patch) => engineRef.current?.setTouchInput(patch)}
          onTouchDragInput={handleTouchDragInput}
          onTouchCombat={(patch) => engineRef.current?.setTouchCombatInput(patch)}
        />
      )}

      {/* ───────────────────── GARAGE PANEL ───────────────────── */}
      {screen === 'garage' && (
        <GaragePanel
          profile={profile}
          previewTrack={quickTrack}
          previewWeather={quickWeather}
          accentHex={accent.primary}
          onSelectCar={handleSelectCar}
          onBuyCar={handleBuyCar}
          onUpdateCustom={handleUpdateCustom}
          onUpdatePlateText={(text) => handleUpdateSettings({ plateText: text })}
          onUpgrade={handleUpgrade}
          onPreviewChange={handlePreviewChange}
          onOpenSettings={() => openSettingsFrom('garage')}
          onRaceNow={() =>
            startRaceWithConfig({
              mode: 'quick',
              trackId: quickTrack,
              weatherId: quickWeather,
              laps: profile.settings.raceLaps,
              opponents: profile.settings.raceOpponents,
              aiSkill: profile.settings.raceAiSkill,
            })
          }
          onBack={() => setScreen('title')}
        />
      )}

      {/* ───────────────────── CAREER ───────────────────── */}
      {screen === 'career' && (
        <CareerPanel
          profile={profile}
          onStartEvent={handleStartCareerEvent}
          onClose={() => setScreen('title')}
        />
      )}

      {/* ───────────────────── MULTIPLAYER ───────────────────── */}
      {screen === 'multiplayer' && (
        <MultiplayerPanel
          profile={profile}
          connected={mpConnected}
          onlineCount={mpOnlineCount}
          rooms={mpRooms}
          activeRoom={activeRoom}
          selfId={mpSelfId}
          mpError={mpError}
          initialInviteCode={inviteRoomCode}
          onQuickMatch={(trackId, weatherId, laps, mode) =>
            mpRef.current?.quickMatch({
              name: profile.driverName,
              carId: profile.selectedCar,
              color: activeCarColor,
              platform: profile.platform,
              trackId,
              weatherId,
              laps,
              mode,
            })
          }
          onCreateRoom={(roomName, trackId, weatherId, laps, mode) =>
            mpRef.current?.createRoom({
              roomName,
              name: profile.driverName,
              carId: profile.selectedCar,
              color: activeCarColor,
              platform: profile.platform,
              trackId,
              weatherId,
              laps,
              mode,
            })
          }
          onJoinRoom={(roomId) =>
            mpRef.current?.joinRoom({
              roomId,
              name: profile.driverName,
              carId: profile.selectedCar,
              color: activeCarColor,
              platform: profile.platform,
            })
          }
          onLeaveRoom={() => {
            mpRef.current?.leaveRoom();
            setActiveRoom(null);
          }}
          onToggleReady={(ready) => mpRef.current?.setReady(ready)}
          onSwitchTeam={(team) => mpRef.current?.setTeam(team)}
          onStartRace={() => mpRef.current?.startRace()}
          onStartOfflineBattle={(trackId, weatherId, mode) =>
            startRaceWithConfig({
              mode,
              trackId,
              weatherId,
              laps: profile.settings.raceLaps,
              opponents: 5,
              aiSkill: profile.settings.raceAiSkill,
              team: mode === 'team_battle' ? 'red' : 'ffa',
              isOfflineBattle: true,
            })
          }
          onReconnectServer={handleReconnectServer}
          onClose={() => setScreen('title')}
        />
      )}

      {/* ───────────────────── RANKINGS & TOURNAMENTS ───────────────────── */}
      {screen === 'rankings' && (
        <RankingsPanel
          onEnterTournament={handleEnterTournament}
          onClose={() => setScreen('title')}
        />
      )}

      {/* ───────────────────── CLOUD PROFILE & UPDATES ───────────────────── */}
      {screen === 'profile' && (
        <ProfilePanel
          profile={profile}
          syncStatus={syncStatus}
          onUpdateProfile={(patch) => updateProfileState((prev) => ({ ...prev, ...patch }))}
          onPushCloud={handlePushCloud}
          onPullCloud={handlePullCloud}
          onClose={() => setScreen('title')}
        />
      )}

      {/* ───────────────────── PAUSE ───────────────────── */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onRestart={() => startRaceWithConfig(lastConfig)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onOpenSettings={() => openSettingsFrom('paused')}
          onTitle={() => {
            engineRef.current?.clearRemoteCars();
            setScreen('title');
          }}
        />
      )}

      {/* ───────────────────── CUSTOMIZE GAME / SETTINGS ───────────────────── */}
      {screen === 'settings' && (
        <SettingsPanel
          settings={profile.settings}
          driverName={profile.driverName}
          serverConnected={mpConnected}
          onUpdateSettings={handleUpdateSettings}
          onUpdateDriverName={(name) => {
            engineRef.current?.setPlayerName(name);
            updateProfileState((prev) => ({ ...prev, driverName: name }));
          }}
          onReconnectServer={handleReconnectServer}
          onClose={() => setScreen(settingsReturn)}
        />
      )}

      {/* ───────────────────── RESULTS ───────────────────── */}
      {screen === 'gameover' && lastResult && (
        <ResultsModal
          result={lastResult}
          onRaceAgain={() => startRaceWithConfig(lastConfig)}
          onGarage={() => setScreen('garage')}
          onTitle={() => {
            engineRef.current?.clearRemoteCars();
            setScreen('title');
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

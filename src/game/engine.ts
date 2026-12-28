import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraMode,
  CarCustomization,
  CarId,
  CarStats,
  GameScreen,
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  MpCombatFirePacket,
  MpCombatHitResult,
  MpRemoteCarState,
  RaceConfig,
  RaceResult,
  TeamId,
  TrackId,
  UpgradeLevels,
  WeaponKind,
  WeatherId,
} from './types';
import {
  AI_DRIVERS,
  CAR_BY_ID,
  TRACK_BY_ID,
  WEATHER_BY_ID,
  createDefaultCustomization,
  createDefaultSettings,
  getEffectiveCarStats,
} from './catalog';
import {
  ARENA_HALF_SIZE,
  ARENA_SPAWNS,
  type CarInput,
  type CarPhysicsState,
  type SampledTrack,
  buildSampledTrack,
  computeAiInput,
  createGridCarState,
  normalizeAngle,
  resolveArenaObstacles,
  resolveCarCollision,
  sampleArenaHeight,
  stepCarPhysics,
} from './physics';
import { type CarRig, applyCarCustomization, buildCarRig, updateCarPlate } from './carBuilder';
import { type BuiltTrack, buildTrackWorld } from './trackBuilder';
import { createSkyGradientTexture } from './textures';
import { WeatherVfxSystem } from './weatherVfx';
import { RacingAudioEngine } from './audio';
import {
  BATTLE_MAX_HP,
  BATTLE_RESPAWN_SEC,
  BATTLE_TARGET_KILLS,
  type CombatStats,
  type ProjectileData,
  WEAPON_SPECS,
  applyCombatDamage,
  canDamageTarget,
  createInitialCombatStats,
  createProjectileSpawn,
  getCombatUpgradesEffect,
  isProjectileHit,
} from './combat';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRaceFinish: (result: RaceResult) => void;
  onSendMultiplayerState: (state: {
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
    steer: number;
    braking: boolean;
    nitro: boolean;
    lap: number;
    progress: number;
    finished: boolean;
    finishTimeMs: number;
  }) => void;
  onSendCombatFire?: (packet: {
    weapon: WeaponKind;
    x: number;
    y: number;
    z: number;
    heading: number;
    vx: number;
    vz: number;
  }) => void;
  onSendCombatHit?: (targetId: string, weapon: WeaponKind) => void;
  onContextLost: () => void;
}

interface OverheadBar {
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
}

interface AiRacer {
  id: string;
  name: string;
  carId: CarId;
  color: string;
  laneOffset: number;
  skillOffset: number;
  state: CarPhysicsState;
  rig: CarRig;
  combat: CombatStats;
  bar?: OverheadBar;
}

interface RemoteRacer {
  id: string;
  name: string;
  carId: CarId;
  color: string;
  rig: CarRig;
  target: MpRemoteCarState;
  x: number;
  y: number;
  z: number;
  heading: number;
  wheelAngle: number;
  team: TeamId;
  hp: number;
  kills: number;
  bar?: OverheadBar;
}

interface ActiveProjectile extends ProjectileData {
  mesh: THREE.Mesh;
}

interface TrackPickup {
  id: string;
  kind: 'repair' | 'ammo';
  x: number;
  y: number;
  z: number;
  cooldown: number;
  mesh: THREE.Mesh;
}

export class ApexEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh;
  private skyTex: THREE.CanvasTexture | null = null;
  private vfx: WeatherVfxSystem;
  public readonly audio = new RacingAudioEngine();

  private currentTrackId: TrackId = 'solaris';
  private currentWeatherId: WeatherId = 'dusk';
  private currentCarId: CarId = 'valkyrie';
  private currentCustom: CarCustomization = createDefaultCustomization();
  private currentUpgrades: UpgradeLevels = {
    engine: 0,
    turbo: 0,
    tires: 0,
    brakes: 0,
    armor: 0,
    weapons: 0,
    rockets: 0,
  };
  private settings: GameSettings = createDefaultSettings();
  private tiltSteer = 0;
  private playerAirY = 0;
  private playerAirVy = 0;
  private aiAir = new Map<string, { y: number; vy: number }>();

  private sampledTrack: SampledTrack;
  private builtTrack: BuiltTrack | null = null;
  private playerRig: CarRig | null = null;
  private playerState: CarPhysicsState;
  private aiRacers: AiRacer[] = [];
  private remoteRacers = new Map<string, RemoteRacer>();

  private screenMode: GameScreen = 'title';
  private raceConfig: RaceConfig = {
    mode: 'quick',
    trackId: 'solaris',
    weatherId: 'dusk',
    laps: 3,
    opponents: 5,
    aiSkill: 0.86,
  };
  private cameraMode: CameraMode = 'chase';
  private countdownTimer = 0; // seconds
  private lastCountdownInt = 4;
  private raceTimeMs = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private wheelSpinPlayer = 0;
  private titleAngle = 0;
  private garageOrbitAngle = 0.72;
  private garageDragging = false;
  private garageLastX = 0;

  private keysHeld = new Set<string>();
  private touchInput: Partial<CarInput> = {};
  private touchDragInput: Partial<CarInput> = {};
  private touchCombat = { fire: false, rocket: false, ram: false };

  // Battle / GTA-style combat state
  private playerCombat: CombatStats = createInitialCombatStats('ffa');
  private redScore = 0;
  private blueScore = 0;
  private rocketRegenAccum = 0;
  private damageFlash = 0;
  private killFeed: KillFeedEntry[] = [];
  private projectiles: ActiveProjectile[] = [];
  private pickups: TrackPickup[] = [];
  private combatGroup = new THREE.Group();
  private sharedGunGeo = new THREE.BoxGeometry(0.18, 0.14, 1.35);
  private sharedGunMatRed = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private sharedGunMatBlue = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private sharedRocketGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.45, 8);
  private sharedRocketMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  private sharedPickupGeo = new THREE.OctahedronGeometry(0.72, 0);
  private sharedRepairMat = new THREE.MeshBasicMaterial({ color: 0x10b981, wireframe: false });
  private sharedAmmoMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: false });
  private sharedBarBgGeo = new THREE.PlaneGeometry(2.1, 0.26);
  private sharedBarBgMat = new THREE.MeshBasicMaterial({ color: 0x090b10, side: THREE.DoubleSide });
  private sharedBarFillGeo = new THREE.PlaneGeometry(1.96, 0.16);
  private playerName = 'YOU';
  private battleEnded = false;

  private frameId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private mpSendAccum = 0;
  private disposed = false;

  // Reusable scratch vectors (zero GC in loop)
  private readonly _camTarget = new THREE.Vector3();
  private readonly _camLook = new THREE.Vector3();
  private readonly _currLook = new THREE.Vector3();

  private resizeObserver: ResizeObserver;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onWindowResizeBound: () => void;
  private onDeviceOrientationBound: (e: DeviceOrientationEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xc4835b, 0.0019);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 1600);

    // Zero-dependency studio PBR environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-point warm/cool lighting rig (exact same intensities on GPU & software WebGL)
    this.hemiLight = new THREE.HemisphereLight(0x8c92bd, 0x4a362c, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffae66, 2.6);
    this.sunLight.position.set(120, 140, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.7);
    this.rimLight.position.set(-100, 60, -120);
    this.scene.add(this.rimLight);

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(950, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    this.vfx = new WeatherVfxSystem();
    this.scene.add(this.vfx.group);
    this.sharedRocketGeo.rotateX(Math.PI * 0.5);
    this.scene.add(this.combatGroup);

    // Initial track & player car
    const trackSpec = TRACK_BY_ID[this.currentTrackId];
    this.sampledTrack = buildSampledTrack(trackSpec.controlPoints, trackSpec.roadWidth, 360);
    this.playerState = createGridCarState(this.sampledTrack, 0);

    this.rebuildWorld(this.currentTrackId, this.currentWeatherId);
    this.rebuildPlayerCar(this.currentCarId, this.currentCustom);
    this.spawnGridOpponents(3, 0.85);
    this.snapCameraForMode();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.onKeyDownBound = (e) => {
      this.audio.unlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.screenMode === 'playing') e.preventDefault();
      }
      this.keysHeld.add(e.code);
    };
    this.onKeyUpBound = (e) => {
      this.keysHeld.delete(e.code);
    };
    this.onBlurBound = () => {
      this.keysHeld.clear();
      this.touchInput = {};
      this.touchDragInput = {};
    };
    this.onPointerDownBound = (e) => {
      this.audio.unlock();
      if (this.screenMode === 'garage') {
        this.garageDragging = true;
        this.garageLastX = e.clientX;
      }
    };
    this.onPointerMoveBound = (e) => {
      if (this.screenMode === 'garage' && this.garageDragging) {
        const dx = e.clientX - this.garageLastX;
        this.garageLastX = e.clientX;
        this.garageOrbitAngle -= dx * 0.0085;
      }
    };
    this.onPointerUpBound = () => {
      this.garageDragging = false;
    };
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };

    this.onWindowResizeBound = () => this.handleResize();
    this.onDeviceOrientationBound = (e) => {
      if (!this.settings.tiltSteering) {
        this.tiltSteer = 0;
        return;
      }
      const angle =
        (window.screen?.orientation?.angle ??
          (window as unknown as { orientation?: number }).orientation ??
          0) as number;
      let rawDeg = 0;
      if (Math.abs(angle) === 90) {
        // Landscape: phone tilt left/right maps to beta
        const sign = angle === 90 ? -1 : 1;
        rawDeg = (e.beta ?? 0) * sign;
      } else {
        // Portrait: tilt left/right maps to gamma
        rawDeg = -(e.gamma ?? 0);
      }
      const deadzone = 4;
      if (Math.abs(rawDeg) < deadzone) {
        this.tiltSteer = 0;
        return;
      }
      const effective = rawDeg > 0 ? rawDeg - deadzone : rawDeg + deadzone;
      this.tiltSteer = Math.max(-1, Math.min(1, effective / 24));
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onWindowResizeBound);
    window.addEventListener('orientationchange', this.onWindowResizeBound);
    window.visualViewport?.addEventListener('resize', this.onWindowResizeBound);
    window.addEventListener('deviceorientation', this.onDeviceOrientationBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleResize() {
    if (this.disposed) return;
    const vv = window.visualViewport;
    const w = Math.max(280, Math.round(vv?.width || this.container.clientWidth || window.innerWidth));
    const h = Math.max(240, Math.round(vv?.height || this.container.clientHeight || window.innerHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private getPortraitFovBoost(): number {
    const aspect = this.camera.aspect || 1;
    if (aspect >= 1.15) return 0;
    return Math.min(24, (1.15 - aspect) * 34);
  }

  private applyWeatherAtmosphere(weatherId: WeatherId) {
    const weather = WEATHER_BY_ID[weatherId];
    this.currentWeatherId = weatherId;
    this.sunLight.color.set(weather.sunColor);
    this.sunLight.intensity = weather.sunIntensity;
    this.hemiLight.color.set(weather.hemiSky);
    this.hemiLight.groundColor.set(weather.hemiGround);
    this.hemiLight.intensity = weather.hemiIntensity;
    this.scene.fog = new THREE.FogExp2(weather.fogColor, weather.fogDensity);
    this.scene.background = new THREE.Color(weather.fogColor);

    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyGradientTexture(weather);
    const mat = this.skyMesh.material as THREE.MeshBasicMaterial;
    mat.map = this.skyTex;
    mat.needsUpdate = true;

    this.vfx.setWeather(
      this.settings.weatherEffects ? weather : { ...weather, particles: 'none' }
    );
    if (this.playerRig) {
      this.playerRig.headlightBeamGroup.visible = weather.headlights;
    }
    for (const ai of this.aiRacers) {
      ai.rig.headlightBeamGroup.visible = weather.headlights;
    }
  }

  public applySettings(next: GameSettings) {
    const prevWeatherFx = this.settings.weatherEffects;
    const prevQuality = this.settings.graphicsQuality;
    const prevPlate = this.settings.plateText;
    this.settings = { ...next };

    this.audio.setMasterVolume(next.masterVolume);
    this.audio.setMusicVolume(next.musicVolume);
    this.audio.setSfxVolume(next.sfxVolume);
    if (!next.tiltSteering) {
      this.tiltSteer = 0;
    }

    if (prevPlate !== next.plateText && this.playerRig) {
      updateCarPlate(this.playerRig, next.plateText, this.currentCustom.plateStyle);
    }

    if (prevWeatherFx !== next.weatherEffects) {
      const weather = WEATHER_BY_ID[this.currentWeatherId];
      this.vfx.setWeather(next.weatherEffects ? weather : { ...weather, particles: 'none' });
    }

    if (prevQuality !== next.graphicsQuality) {
      this.vfx.setQuality(next.graphicsQuality);
      if (!this.isSoftwareGl) {
        const dpr = window.devicePixelRatio || 1;
        this.renderer.setPixelRatio(
          next.graphicsQuality === 'performance'
            ? 1
            : next.graphicsQuality === 'balanced'
            ? Math.min(dpr, 1.4)
            : Math.min(dpr, 2)
        );
        this.renderer.shadowMap.enabled = next.graphicsQuality !== 'performance';
      }
      this.renderer.toneMappingExposure =
        next.graphicsQuality === 'cinematic'
          ? 1.18
          : next.graphicsQuality === 'balanced'
          ? 1.12
          : 1.05;
    }
  }

  public rebuildWorld(trackId: TrackId, weatherId: WeatherId) {
    this.currentTrackId = trackId;
    this.currentWeatherId = weatherId;
    const spec = TRACK_BY_ID[trackId];
    const weather = WEATHER_BY_ID[weatherId];
    this.sampledTrack = buildSampledTrack(spec.controlPoints, spec.roadWidth, 360);

    if (this.builtTrack) {
      this.scene.remove(this.builtTrack.group);
      this.builtTrack.dispose();
      this.builtTrack = null;
    }
    this.builtTrack = buildTrackWorld(spec, this.sampledTrack, weather, this.maxAnisotropy);
    this.scene.add(this.builtTrack.group);
    this.applyWeatherAtmosphere(weatherId);

    this.playerState = this.createSpawnState(0);
    this.playerAirY = 0;
    this.playerAirVy = 0;
    this.aiAir.clear();
    this.syncCarRigTransform(this.playerRig, this.playerState, 0);
  }

  private isArenaTrack(): boolean {
    return Boolean(TRACK_BY_ID[this.currentTrackId]?.isArena);
  }

  private createSpawnState(slot: number): CarPhysicsState {
    const st = createGridCarState(this.sampledTrack, slot);
    if (this.isArenaTrack()) {
      const sp = ARENA_SPAWNS[slot % ARENA_SPAWNS.length];
      st.x = sp.x;
      st.y = 0;
      st.z = sp.z;
      st.heading = sp.heading;
      st.vx = 0;
      st.vz = 0;
      st.offTrack = false;
    }
    return st;
  }

  public rebuildPlayerCar(carId: CarId, custom: CarCustomization) {
    this.currentCarId = carId;
    this.currentCustom = { ...custom };
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = buildCarRig(carId, custom, this.settings.plateText);
    this.playerRig.headlightBeamGroup.visible = WEATHER_BY_ID[this.currentWeatherId].headlights;
    this.scene.add(this.playerRig.root);
    this.syncCarRigTransform(this.playerRig, this.playerState, 0);
  }

  public updatePlayerCustomization(carId: CarId, custom: CarCustomization, upgrades: UpgradeLevels, plateText?: string) {
    this.currentUpgrades = { ...upgrades };
    if (carId !== this.currentCarId) {
      this.rebuildPlayerCar(carId, custom);
      return;
    }
    this.currentCustom = { ...custom };
    if (this.playerRig) {
      applyCarCustomization(this.playerRig, custom, plateText ?? this.settings.plateText);
    }
  }

  private clearAiRacers() {
    for (const ai of this.aiRacers) {
      this.scene.remove(ai.rig.root);
    }
    this.aiRacers = [];
  }

  private spawnGridOpponents(count: number, aiSkill: number) {
    this.clearAiRacers();
    for (let i = 0; i < count; i++) {
      const driver = AI_DRIVERS[i % AI_DRIVERS.length];
      const state = this.createSpawnState(i + 1);
      const team: TeamId =
        this.raceConfig.mode === 'team_battle'
          ? i % 2 === 0
            ? 'blue'
            : 'red'
          : 'ffa';
      const custom = createDefaultCustomization(
        team === 'red' ? '#dc2626' : team === 'blue' ? '#2563eb' : driver.color,
        '#f8fafc'
      );
      custom.livery = i % 2 === 0 ? 'center' : 'apex';
      custom.spoiler = i % 2 === 0 ? 'gt' : 'swan';
      custom.plateStyle = i % 2 === 0 ? 'white' : 'dark';
      const rivalPlate = driver.name.split(' ')[1]?.slice(0, 6).toUpperCase() || `AI-0${i + 1}`;
      const rig = buildCarRig(driver.carId, custom, rivalPlate);
      rig.headlightBeamGroup.visible = WEATHER_BY_ID[this.currentWeatherId].headlights;
      this.scene.add(rig.root);
      this.syncCarRigTransform(rig, state, 0);
      const bar = this.createOverheadBar(team === 'red' ? 0xef4444 : team === 'blue' ? 0x38bdf8 : 0xf59e0b);
      bar.group.position.set(0, 2.35, 0);
      bar.group.visible = this.isBattleMode();
      rig.root.add(bar.group);
      this.aiRacers.push({
        id: `ai-${i}`,
        name: driver.name,
        carId: driver.carId,
        color: driver.color,
        laneOffset: (i % 2 === 0 ? -1 : 1) * (1.8 + (i % 3) * 1.1),
        skillOffset: (i - 2) * 0.032 + (aiSkill - 0.85) * 0.15,
        state,
        rig,
        combat: createInitialCombatStats(team),
        bar,
      });
      rig.root.visible = this.screenMode !== 'garage';
    }
  }

  private isBattleMode(): boolean {
    return this.raceConfig.mode === 'battle' || this.raceConfig.mode === 'team_battle';
  }

  private createOverheadBar(hex: number): OverheadBar {
    const group = new THREE.Group();
    const bg = new THREE.Mesh(this.sharedBarBgGeo, this.sharedBarBgMat);
    const fillMat = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide });
    const fillMesh = new THREE.Mesh(this.sharedBarFillGeo, fillMat);
    fillMesh.position.z = 0.02;
    group.add(bg, fillMesh);
    return { group, fillMesh, fillMat };
  }

  private updateOverheadBar(bar: OverheadBar | undefined, hp: number, visible: boolean) {
    if (!bar) return;
    bar.group.visible = visible;
    if (!visible) return;
    bar.group.quaternion.copy(this.camera.quaternion);
    const ratio = Math.max(0.01, Math.min(1, hp / BATTLE_MAX_HP));
    bar.fillMesh.scale.x = ratio;
    bar.fillMesh.position.x = -(1 - ratio) * 0.98;
  }

  private clearCombatObjects() {
    for (const p of this.projectiles) {
      this.combatGroup.remove(p.mesh);
    }
    this.projectiles = [];
    for (const pk of this.pickups) {
      this.combatGroup.remove(pk.mesh);
    }
    this.pickups = [];
  }

  private spawnTrackPickups() {
    this.clearCombatObjects();
    if (!this.isBattleMode()) return;
    if (this.isArenaTrack()) {
      const coords: Array<[number, number, 'repair' | 'ammo']> = [
        [0, 0, 'repair'],
        [-38, -38, 'ammo'],
        [38, -38, 'repair'],
        [-38, 38, 'repair'],
        [38, 38, 'ammo'],
        [0, -56, 'ammo'],
        [0, 56, 'ammo'],
        [-56, 0, 'repair'],
        [56, 0, 'repair'],
      ];
      coords.forEach(([px, pz, kind], i) => {
        const mesh = new THREE.Mesh(
          this.sharedPickupGeo,
          kind === 'repair' ? this.sharedRepairMat : this.sharedAmmoMat
        );
        const py = 1.15;
        mesh.position.set(px, py, pz);
        this.combatGroup.add(mesh);
        this.pickups.push({ id: `pk-${i}`, kind, x: px, y: py, z: pz, cooldown: 0, mesh });
      });
      return;
    }
    const samples = this.sampledTrack.samples;
    const count = 8;
    const step = Math.max(10, Math.floor(samples.length / count));
    for (let i = 0; i < count; i++) {
      const idx = (i * step + Math.floor(step * 0.5)) % samples.length;
      const s = samples[idx];
      const kind: 'repair' | 'ammo' = i % 2 === 0 ? 'repair' : 'ammo';
      const offset = (i % 3 - 1) * 3.2;
      const rx = -s.tz;
      const rz = s.tx;
      const mesh = new THREE.Mesh(
        this.sharedPickupGeo,
        kind === 'repair' ? this.sharedRepairMat : this.sharedAmmoMat
      );
      const px = s.x + rx * offset;
      const py = s.y + 1.05;
      const pz = s.z + rz * offset;
      mesh.position.set(px, py, pz);
      this.combatGroup.add(mesh);
      this.pickups.push({ id: `pk-${i}`, kind, x: px, y: py, z: pz, cooldown: 0, mesh });
    }
  }

  private pushKillFeed(attacker: string, victim: string, weapon: WeaponKind, attackerTeam: TeamId) {
    this.killFeed.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      attacker,
      victim,
      weapon,
      attackerTeam,
      ts: Date.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  public setTouchCombatInput(patch: Partial<{ fire: boolean; rocket: boolean; ram: boolean }>) {
    this.touchCombat = { ...this.touchCombat, ...patch };
  }

  public setPlayerName(name: string) {
    this.playerName = (name || 'YOU').trim().slice(0, 16) || 'YOU';
  }

  public handleRemoteCombatFire(packet: MpCombatFirePacket) {
    if (!this.isBattleMode() || packet.weapon === 'ram') return;
    const mat =
      packet.weapon === 'rocket'
        ? this.sharedRocketMat
        : packet.team === 'blue'
        ? this.sharedGunMatBlue
        : this.sharedGunMatRed;
    const mesh = new THREE.Mesh(
      packet.weapon === 'rocket' ? this.sharedRocketGeo : this.sharedGunGeo,
      mat
    );
    mesh.position.set(packet.x, packet.y, packet.z);
    mesh.rotation.y = packet.heading;
    this.combatGroup.add(mesh);
    this.projectiles.push({
      id: `rem-${Date.now()}-${Math.random()}`,
      ownerId: packet.senderId,
      ownerName: packet.senderName,
      team: packet.team,
      weapon: packet.weapon,
      x: packet.x,
      y: packet.y,
      z: packet.z,
      vx: packet.vx,
      vz: packet.vz,
      life: WEAPON_SPECS[packet.weapon].lifeSec,
      isRemote: true,
      mesh,
    });
  }

  public handleRemoteCombatHit(result: MpCombatHitResult) {
    this.redScore = result.redScore;
    this.blueScore = result.blueScore;
    if (result.targetId && this.remoteRacers.has(result.targetId)) {
      const rem = this.remoteRacers.get(result.targetId)!;
      rem.hp = result.targetHp;
    }
    if (result.ko) {
      this.pushKillFeed(result.attackerName, result.targetName, result.weapon, result.attackerTeam);
    }
  }

  public handleLocalDamagedFromRemote(targetHp: number, ko: boolean, attackerName: string, weapon: WeaponKind, attackerTeam: TeamId) {
    this.playerCombat.hp = targetHp;
    this.damageFlash = 0.85;
    this.trauma = Math.min(1, this.trauma + (ko ? 0.95 : 0.45));
    if (ko) {
      this.playerCombat.deaths += 1;
      this.playerCombat.respawnTimer = BATTLE_RESPAWN_SEC;
      this.audio.playExplosion();
      this.vfx.emitBurst(this.playerState.x, this.playerState.y + 0.9, this.playerState.z, 26, 0xf97316, 15);
      this.pushKillFeed(attackerName, this.playerName, weapon, attackerTeam);
    } else {
      this.audio.playCollision(0.55);
    }
  }

  public handleRemoteRespawn(playerId: string, isSelf: boolean) {
    if (isSelf) {
      const fx = getCombatUpgradesEffect(this.currentUpgrades);
      this.playerCombat.hp = fx.maxHp;
      this.playerCombat.shield = fx.startShield;
      this.playerCombat.respawnTimer = 0;
    } else {
      const rem = this.remoteRacers.get(playerId);
      if (rem) rem.hp = BATTLE_MAX_HP;
    }
  }

  public setScreenMode(mode: GameScreen) {
    const prev = this.screenMode;
    this.screenMode = mode;
    const showAi = mode !== 'garage';
    for (const ai of this.aiRacers) {
      ai.rig.root.visible = showAi;
    }
    if (mode === 'title') {
      this.keysHeld.clear();
      this.touchInput = {};
      this.touchDragInput = {};
      this.touchCombat = { fire: false, rocket: false, ram: false };
      this.clearCombatObjects();
      this.playerState = this.createSpawnState(0);
      this.syncCarRigTransform(this.playerRig, this.playerState, 0);
      this.audio.setMusicMode('menu');
      this.audio.updateTelemetry({ active: false, rpmRatio: 0, speedKmh: 0, gear: 1, throttle: false, slipAngleDeg: 0, wetness: 0, nitroActive: false, isRain: this.currentWeatherId === 'rain' });
    } else if (mode === 'garage') {
      this.clearCombatObjects();
      this.garageOrbitAngle = 0.72;
      this.audio.setMusicMode('menu');
      this.audio.updateTelemetry({ active: false, rpmRatio: 0, speedKmh: 0, gear: 1, throttle: false, slipAngleDeg: 0, wetness: 0, nitroActive: false, isRain: false });
    } else if (mode === 'paused' && prev === 'playing') {
      this.keysHeld.clear();
      this.touchInput = {};
      this.touchDragInput = {};
      this.audio.setMusicMode('menu');
      this.audio.updateTelemetry({ active: false, rpmRatio: 0, speedKmh: 0, gear: 1, throttle: false, slipAngleDeg: 0, wetness: 0, nitroActive: false, isRain: false });
    } else if (mode === 'gameover') {
      this.audio.setMusicMode('menu');
    }
  }

  public setPreviewEnvironment(trackId: TrackId, weatherId: WeatherId) {
    if (trackId !== this.currentTrackId || weatherId !== this.currentWeatherId) {
      this.rebuildWorld(trackId, weatherId);
      this.spawnGridOpponents(3, 0.85);
    }
  }

  public startRace(config: RaceConfig, carId: CarId, custom: CarCustomization, upgrades: UpgradeLevels) {
    this.raceConfig = { ...config };
    this.currentUpgrades = { ...upgrades };
    this.keysHeld.clear();
    this.touchInput = {};
    this.touchDragInput = {};
    this.touchCombat = { fire: false, rocket: false, ram: false };

    // Reset combat stats (scaled by Garage combat upgrades)
    const pTeam: TeamId = config.team || (config.mode === 'team_battle' ? 'red' : 'ffa');
    this.playerCombat = createInitialCombatStats(pTeam, this.currentUpgrades);
    this.redScore = 0;
    this.blueScore = 0;
    this.rocketRegenAccum = 0;
    this.damageFlash = 0;
    this.killFeed = [];
    this.battleEnded = false;
    this.playerAirY = 0;
    this.playerAirVy = 0;
    this.aiAir.clear();

    if (config.trackId !== this.currentTrackId || config.weatherId !== this.currentWeatherId) {
      this.rebuildWorld(config.trackId, config.weatherId);
    }
    this.rebuildPlayerCar(carId, custom);
    this.playerState = this.createSpawnState(0);
    this.syncCarRigTransform(this.playerRig, this.playerState, 0);
    this.spawnGridOpponents(config.opponents, config.aiSkill);
    this.spawnTrackPickups();

    this.countdownTimer = 2.6;
    this.lastCountdownInt = 4;
    this.raceTimeMs = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.cameraMode = this.settings.defaultCamera;
    this.audio.unlock();
    this.audio.setMusicMode(this.isBattleMode() ? 'battle' : 'race');
    this.screenMode = 'playing';
    this.snapCameraForMode();
    this.pushHudSnapshot();
  }

  public cycleCamera() {
    const order: CameraMode[] = ['chase', 'far', 'hood', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.audio.playUiTick();
  }

  public setTouchInput(patch: Partial<CarInput>) {
    this.audio.unlock();
    this.touchInput = { ...this.touchInput, ...patch };
  }

  public setTouchDragInput(patch: Partial<CarInput> | null) {
    this.audio.unlock();
    if (!patch) {
      this.touchDragInput = {};
      return;
    }
    this.touchDragInput = { ...this.touchDragInput, ...patch };
  }

  public setRemoteCarState(remote: MpRemoteCarState) {
    let entry = this.remoteRacers.get(remote.id);
    if (!entry) {
      const custom = createDefaultCustomization(remote.color, '#f8fafc');
      const rig = buildCarRig(remote.carId, custom, remote.name.slice(0, 8));
      rig.headlightBeamGroup.visible = WEATHER_BY_ID[this.currentWeatherId].headlights;
      this.scene.add(rig.root);
      const bar = this.createOverheadBar(remote.team === 'red' ? 0xef4444 : remote.team === 'blue' ? 0x38bdf8 : 0xf59e0b);
      bar.group.position.set(0, 2.35, 0);
      bar.group.visible = this.isBattleMode();
      rig.root.add(bar.group);
      entry = {
        id: remote.id,
        name: remote.name,
        carId: remote.carId,
        color: remote.color,
        rig,
        target: remote,
        x: remote.x,
        y: remote.y,
        z: remote.z,
        heading: remote.heading,
        wheelAngle: 0,
        team: remote.team || 'ffa',
        hp: remote.hp ?? BATTLE_MAX_HP,
        kills: remote.kills ?? 0,
        bar,
      };
      this.remoteRacers.set(remote.id, entry);
    } else {
      entry.target = remote;
      if (remote.team) entry.team = remote.team;
      if (typeof remote.hp === 'number') entry.hp = remote.hp;
      if (typeof remote.kills === 'number') entry.kills = remote.kills;
    }
  }

  public removeRemoteCar(id: string) {
    const entry = this.remoteRacers.get(id);
    if (!entry) return;
    this.scene.remove(entry.rig.root);
    this.remoteRacers.delete(id);
  }

  public clearRemoteCars() {
    for (const entry of this.remoteRacers.values()) {
      this.scene.remove(entry.rig.root);
    }
    this.remoteRacers.clear();
  }

  private readPlayerInput(): CarInput {
    const throttleKey =
      this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
    const brakeKey =
      this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0;
    const leftKey =
      this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0;
    const rightKey =
      this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0;
    const nitroKey =
      this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') || this.keysHeld.has('KeyN');
    const handbrakeKey = this.keysHeld.has('Space');

    const keySteer = leftKey - rightKey;
    const btnSteer = this.touchInput.steer || 0;
    const dragSteer = this.touchDragInput.steer || 0;
    const rawSteer =
      Math.abs(btnSteer) > 0.05
        ? btnSteer
        : Math.abs(dragSteer) > 0.05
        ? dragSteer
        : Math.abs(keySteer) > 0.05
        ? keySteer
        : this.settings.tiltSteering
        ? this.tiltSteer
        : 0;
    const steer = Math.max(-1, Math.min(1, rawSteer * this.settings.steeringSensitivity));

    const brake = Math.max(brakeKey, this.touchInput.brake || 0, this.touchDragInput.brake || 0);
    const autoThrottle = this.settings.autoAccelerate && brake < 0.1 ? 1 : 0;

    return {
      throttle: Math.max(
        throttleKey,
        this.touchInput.throttle || 0,
        this.touchDragInput.throttle || 0,
        autoThrottle
      ),
      brake,
      steer,
      handbrake: Boolean(handbrakeKey || this.touchInput.handbrake),
      nitro: Boolean(nitroKey || this.touchInput.nitro),
    };
  }

  private syncCarRigTransform(rig: CarRig | null, st: CarPhysicsState, wheelSpin: number) {
    if (!rig) return;
    rig.root.position.set(st.x, st.y, st.z);
    rig.root.rotation.y = st.heading;

    // Subtle body roll & pitch for weight transfer feel
    rig.bodyGroup.rotation.z = -st.steerVisual * Math.min(1, st.speedKmh / 140) * 0.038;
    rig.bodyGroup.rotation.x = st.braking ? 0.025 : st.nitroActive ? -0.02 : 0;

    // Wheel spin & steering angle
    for (const w of rig.wheels) {
      w.rotation.x = -wheelSpin;
    }
    for (const fp of rig.frontPivots) {
      fp.rotation.y = st.steerVisual * 0.34;
    }

    // Brake lights
    rig.brakeLightMat.emissiveIntensity = st.braking ? 4.2 : 1.05;

    // Nitro exhaust flames
    const flicker = 0.8 + Math.random() * 0.45;
    for (const flame of rig.nitroFlames) {
      flame.visible = st.nitroActive;
      if (st.nitroActive) {
        flame.scale.set(1, flicker, 1);
      }
    }
  }

  private snapCameraForMode() {
    const p = this.playerState;
    const fx = -Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    this.camera.position.set(p.x - fx * 8.4, p.y + 3.4, p.z - fz * 8.4);
    this._currLook.set(p.x + fx * 6, p.y + 1.1, p.z + fz * 6);
    this.camera.lookAt(this._currLook);
  }

  private updateCamera(dt: number) {
    const p = this.playerState;
    if (this.screenMode === 'title') {
      // Dramatic low front-three-quarter hero shot framing player's supercar responsively across portrait & landscape
      this.titleAngle += dt * 0.14;
      const aspect = this.camera.aspect || 1.77;
      const isPortrait = aspect < 1.0;
      const sway = Math.sin(this.titleAngle) * (isPortrait ? 0.6 : 1.1);
      const distScale = isPortrait ? 1.18 : 1.0;
      const cx = p.x + (isPortrait ? 4.4 : 5.6) * distScale + sway;
      const cz = p.z - (isPortrait ? 6.2 : 5.9) * distScale + Math.cos(this.titleAngle * 0.8) * 0.6;
      this.camera.position.set(cx, p.y + (isPortrait ? 2.15 : 1.95), cz);
      this.camera.lookAt(p.x + (isPortrait ? 0 : -1.35), p.y + (isPortrait ? 0.5 : 0.82), p.z + 0.4);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48 + this.getPortraitFovBoost(), 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.screenMode === 'garage') {
      if (!this.garageDragging) {
        this.garageOrbitAngle += dt * 0.28;
      }
      const isPortrait = (this.camera.aspect || 1.77) < 1.0;
      const dist = isPortrait ? 8.6 : 7.4;
      this._camTarget.set(
        p.x + Math.sin(this.garageOrbitAngle) * dist,
        p.y + (isPortrait ? 2.45 : 2.25),
        p.z + Math.cos(this.garageOrbitAngle) * dist
      );
      this.camera.position.lerp(this._camTarget, 1 - Math.exp(-8 * dt));
      this._currLook.set(p.x, p.y + (isPortrait ? 0.35 : 0.9), p.z);
      this.camera.lookAt(this._currLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46 + this.getPortraitFovBoost(), 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Gameplay chase / far / hood / orbit camera
    const fx = -Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);

    if (this.cameraMode === 'hood') {
      this._camTarget.set(p.x + fx * 0.65, p.y + 1.48, p.z + fz * 0.65);
      this._camLook.set(p.x + fx * 22, p.y + 1.1, p.z + fz * 22);
      this.camera.position.copy(this._camTarget);
    } else if (this.cameraMode === 'orbit') {
      const ang = performance.now() * 0.0005;
      this._camTarget.set(p.x + Math.sin(ang) * 10.5, p.y + 4.4, p.z + Math.cos(ang) * 10.5);
      this._camLook.set(p.x, p.y + 1.0, p.z);
      this.camera.position.lerp(this._camTarget, 1 - Math.exp(-7 * dt));
    } else {
      const isPortrait = (this.camera.aspect || 1.77) < 1.0;
      const dist = (this.cameraMode === 'far' ? 11.4 : 8.1) + (isPortrait ? 2.0 : 0);
      const height = (this.cameraMode === 'far' ? 4.35 : 3.05) + (isPortrait ? 0.75 : 0);
      const driftSwing = p.steerVisual * 0.85;
      this._camTarget.set(
        p.x - fx * dist + rx * driftSwing,
        p.y + height,
        p.z - fz * dist + rz * driftSwing
      );
      this._camLook.set(p.x + fx * 8.5, p.y + 1.15, p.z + fz * 8.5);
      const damp = 1 - Math.exp(-9.5 * dt);
      this.camera.position.lerp(this._camTarget, damp);
    }

    this._currLook.lerp(this._camLook, 1 - Math.exp(-14 * dt));

    // Decaying trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const shake = this.trauma * this.trauma;
    const sx = shake * (Math.random() - 0.5) * 0.7;
    const sy = shake * (Math.random() - 0.5) * 0.45;
    this.camera.lookAt(this._currLook.x + sx, this._currLook.y + sy, this._currLook.z);

    // Subtle speed + nitro FOV punch + portrait aspect auto-fit
    const targetFov =
      (this.cameraMode === 'hood'
        ? 72
        : 60 + Math.min(18, p.speedKmh * 0.052) + (p.nitroActive ? 8 : 0)) +
      this.getPortraitFovBoost() * 0.72;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    // Keep shadow frustum locked onto player for razor-sharp shadows
    this.sunLight.position.set(p.x + 85, p.y + 110, p.z + 65);
    this.sunLight.target.position.set(p.x, p.y, p.z);
    this.skyMesh.position.set(p.x, 0, p.z);
  }

  private updateGantryLights() {
    if (!this.builtTrack) return;
    const lights = this.builtTrack.gantryLights;
    if (this.countdownTimer <= 0) {
      lights[0].emissiveIntensity = 0.05;
      lights[1].emissiveIntensity = 0.05;
      lights[2].emissiveIntensity = 0.05;
      lights[3].emissiveIntensity = 4.2;
      return;
    }
    lights[0].emissiveIntensity = this.countdownTimer < 2.6 ? 4.0 : 0.1;
    lights[1].emissiveIntensity = this.countdownTimer < 1.7 ? 4.0 : 0.1;
    lights[2].emissiveIntensity = this.countdownTimer < 0.85 ? 4.0 : 0.1;
    lights[3].emissiveIntensity = 0.05;
  }

  private stepSimulation(dt: number) {
    // Update remote multiplayer cars smoothly
    for (const remote of this.remoteRacers.values()) {
      const k = 1 - Math.exp(-12 * dt);
      remote.x += (remote.target.x - remote.x) * k;
      remote.y += (remote.target.y - remote.y) * k;
      remote.z += (remote.target.z - remote.z) * k;
      const dAng = Math.atan2(
        Math.sin(remote.target.heading - remote.heading),
        Math.cos(remote.target.heading - remote.heading)
      );
      remote.heading += dAng * k;
      remote.wheelAngle += remote.target.speed * dt * 2.8;
      remote.rig.root.position.set(remote.x, remote.y, remote.z);
      remote.rig.root.rotation.y = remote.heading;
      remote.rig.brakeLightMat.emissiveIntensity = remote.target.braking ? 4.2 : 1.0;
      for (const fl of remote.rig.nitroFlames) fl.visible = remote.target.nitro;
      for (const w of remote.rig.wheels) w.rotation.x = -remote.wheelAngle;
    }

    if (this.screenMode !== 'playing') {
      this.vfx.update(dt, this.playerState.x, this.playerState.y, this.playerState.z);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const weather = WEATHER_BY_ID[this.currentWeatherId];
    this.updateGantryLights();

    // Countdown handling
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      const countInt = Math.ceil(this.countdownTimer);
      if (countInt !== this.lastCountdownInt && countInt >= 1) {
        this.lastCountdownInt = countInt;
        this.audio.playCountdownBeep(false);
      } else if (this.countdownTimer === 0 && this.lastCountdownInt !== 0) {
        this.lastCountdownInt = 0;
        this.audio.playCountdownBeep(true);
      }
      this.vfx.update(dt, this.playerState.x, this.playerState.y, this.playerState.z);
      return;
    }

    this.raceTimeMs += dt * 1000;
    const playerInput = this.readPlayerInput();
    const playerStats = getEffectiveCarStats(this.currentCarId, this.currentUpgrades);
    if (this.isArenaTrack()) {
      this.stepOpenArenaCar(this.playerState, playerInput, playerStats, weather, dt, true);
    } else {
      stepCarPhysics(
        this.playerState,
        playerInput,
        playerStats,
        weather,
        this.sampledTrack,
        dt,
        this.raceTimeMs,
        this.raceConfig.laps
      );
    }
    this.wheelSpinPlayer += this.playerState.speed * dt * 2.85;
    this.syncCarRigTransform(this.playerRig, this.playerState, this.wheelSpinPlayer);

    if (this.playerState.hitWallIntensity > 0.12) {
      this.trauma = Math.min(1, this.trauma + this.playerState.hitWallIntensity * 0.65);
      this.audio.playCollision(this.playerState.hitWallIntensity);
      this.vfx.emitBurst(this.playerState.x, this.playerState.y + 0.4, this.playerState.z, 14, 0xf59e0b, 9);
      if (this.playerState.hitWallIntensity > 0.55) {
        this.hitstopTimer = 0.036;
      }
    }

    // Tire smoke / rain spray / snow plumes
    if (this.playerState.speedKmh > 40 && (this.playerState.drifting || weather.wetness > 0.45 || this.playerState.offTrack)) {
      const fx = -Math.sin(this.playerState.heading);
      const fz = -Math.cos(this.playerState.heading);
      const rx = Math.cos(this.playerState.heading);
      const rz = -Math.sin(this.playerState.heading);
      const isRain = weather.particles === 'rain';
      const isSnow = weather.particles === 'snow';
      const col = this.playerState.offTrack
        ? [0.62, 0.52, 0.36]
        : isRain
        ? [0.76, 0.84, 0.92]
        : isSnow
        ? [0.95, 0.97, 1.0]
        : [0.85, 0.86, 0.88];
      for (const side of [-0.82, 0.82]) {
        if (Math.random() < (this.playerState.drifting ? 0.9 : 0.42)) {
          this.vfx.emit(
            this.playerState.x - fx * 1.6 + rx * side,
            this.playerState.y + 0.25,
            this.playerState.z - fz * 1.6 + rz * side,
            -fx * 2.5 + (Math.random() - 0.5) * 1.8,
            1.1 + Math.random() * 1.6,
            -fz * 2.5 + (Math.random() - 0.5) * 1.8,
            this.playerState.drifting ? 0.72 : 0.45,
            0.35 + Math.random() * 0.25,
            col[0],
            col[1],
            col[2]
          );
        }
      }
    }

    // Step AI racers
    for (const ai of this.aiRacers) {
      if (this.isBattleMode() && ai.combat.respawnTimer > 0) {
        ai.combat.respawnTimer = Math.max(0, ai.combat.respawnTimer - dt);
        ai.rig.root.visible = false;
        if (ai.combat.respawnTimer === 0) {
          ai.combat.hp = BATTLE_MAX_HP;
          ai.combat.shield = 20;
          ai.rig.root.visible = true;
        }
        continue;
      }
      if (this.isArenaTrack()) {
        const aiInput = this.computeArenaAiInput(ai);
        this.stepOpenArenaCar(ai.state, aiInput, CAR_BY_ID[ai.carId].stats, weather, dt, false, ai.id);
      } else {
        const aiInput = computeAiInput(
          ai.state,
          this.sampledTrack,
          Math.max(0.68, Math.min(1.08, this.raceConfig.aiSkill + ai.skillOffset)),
          ai.laneOffset
        );
        stepCarPhysics(
          ai.state,
          aiInput,
          CAR_BY_ID[ai.carId].stats,
          weather,
          this.sampledTrack,
          dt,
          this.raceTimeMs,
          this.raceConfig.laps
        );
      }
      this.syncCarRigTransform(ai.rig, ai.state, this.raceTimeMs * 0.015);
      this.updateOverheadBar(ai.bar, ai.combat.hp, this.isBattleMode());
      const impact = resolveCarCollision(this.playerState, ai.state, 2.75);
      if (impact > 0.1) {
        this.trauma = Math.min(1, this.trauma + impact * 0.55);
        this.audio.playCollision(impact);
        this.vfx.emitBurst(
          (this.playerState.x + ai.state.x) * 0.5,
          this.playerState.y + 0.5,
          (this.playerState.z + ai.state.z) * 0.5,
          12,
          0xfef08a,
          8
        );
      }

      // Smart AI combat firing in offline/solo Battle modes
      if (this.isBattleMode() && ai.combat.hp > 0 && this.playerCombat.respawnTimer <= 0) {
        ai.combat.gunCooldown = Math.max(0, ai.combat.gunCooldown - dt);
        if (
          ai.combat.gunCooldown <= 0 &&
          canDamageTarget(ai.id, 'player', ai.combat.team, this.playerCombat.team, this.raceConfig.mode === 'team_battle')
        ) {
          const dx = this.playerState.x - ai.state.x;
          const dz = this.playerState.z - ai.state.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 58 * 58 && distSq > 6 * 6) {
            const fx = -Math.sin(ai.state.heading);
            const fz = -Math.cos(ai.state.heading);
            const dot = (dx * fx + dz * fz) / Math.sqrt(distSq);
            if (dot > 0.88) {
              ai.combat.gunCooldown = 0.85 + Math.random() * 0.55;
              this.spawnProjectile(ai.id, ai.name, ai.combat.team, 'gun', ai.state.x, ai.state.y, ai.state.z, ai.state.heading, ai.state.speed, false);
            }
          }
        }
      }
    }

    // Update remote overhead HP bars
    for (const rem of this.remoteRacers.values()) {
      this.updateOverheadBar(rem.bar, rem.hp, this.isBattleMode() && rem.hp > 0);
      rem.rig.root.visible = !this.isBattleMode() || rem.hp > 0;
    }

    // Step GTA-style combat weapons, projectiles, pickups, and respawn
    if (this.isBattleMode()) {
      this.stepCombatSimulation(dt);
    }

    // Update audio engine
    this.audio.updateTelemetry({
      active: !this.playerState.finished && !this.battleEnded,
      rpmRatio: this.playerState.rpmRatio,
      speedKmh: this.playerState.speedKmh,
      gear: this.playerState.gear,
      throttle: playerInput.throttle > 0.1,
      slipAngleDeg: this.playerState.slipAngleDeg,
      wetness: weather.wetness,
      nitroActive: this.playerState.nitroActive,
      isRain: weather.particles === 'rain',
    });

    this.vfx.update(dt, this.playerState.x, this.playerState.y, this.playerState.z);

    // Send live telemetry to multiplayer room (~15Hz)
    if (this.raceConfig.mode === 'multiplayer' || Boolean(this.raceConfig.roomId)) {
      this.mpSendAccum += dt;
      if (this.mpSendAccum >= 0.065) {
        this.mpSendAccum = 0;
        this.callbacks.onSendMultiplayerState({
          x: this.playerState.x,
          y: this.playerState.y,
          z: this.playerState.z,
          heading: this.playerState.heading,
          speed: this.playerState.speed,
          steer: this.playerState.steerVisual,
          braking: this.playerState.braking,
          nitro: this.playerState.nitroActive,
          lap: this.playerState.lap,
          progress: this.playerState.totalProgress,
          finished: this.playerState.finished,
          finishTimeMs: this.playerState.finishTimeMs,
        });
      }
    }

    // Check race/battle finish
    const hitScoreCap =
      this.isBattleMode() &&
      (this.playerCombat.kills >= BATTLE_TARGET_KILLS ||
        this.redScore >= BATTLE_TARGET_KILLS ||
        this.blueScore >= BATTLE_TARGET_KILLS);
    if (this.playerState.finished || hitScoreCap) {
      this.battleEnded = true;
      this.audio.playFinishFanfare();
      this.audio.updateTelemetry({
        active: false,
        rpmRatio: 0,
        speedKmh: 0,
        gear: 1,
        throttle: false,
        slipAngleDeg: 0,
        wetness: weather.wetness,
        nitroActive: false,
        isRain: weather.particles === 'rain',
      });
      this.screenMode = 'gameover';
      this.callbacks.onRaceFinish(this.buildRaceResult());
    }
  }

  private stepOpenArenaCar(
    st: CarPhysicsState,
    input: CarInput,
    stats: CarStats,
    weather: (typeof WEATHER_BY_ID)[WeatherId],
    dtRaw: number,
    isPlayer: boolean,
    aiId?: string
  ) {
    const dt = Math.min(Math.max(dtRaw, 0.0001), 0.05);
    st.hitWallIntensity = 0;
    st.offTrack = false;
    st.wrongWay = false;

    const fwdX = -Math.sin(st.heading);
    const fwdZ = -Math.cos(st.heading);
    const rightX = Math.cos(st.heading);
    const rightZ = -Math.sin(st.heading);

    let vFwd = st.vx * fwdX + st.vz * fwdZ;
    let vLat = st.vx * rightX + st.vz * rightZ;

    const turboMax = stats.turboPsiMax ?? 12;
    const nitroPower = stats.nitroPower ?? 16.5;
    const nitroDrainMult = stats.nitroDrainMult ?? 1.0;
    const nitroRegenMult = stats.nitroRegenMult ?? 1.0;
    const nitroTopMult = stats.nitroTopSpeedMult ?? 1.2;

    const canNitro = input.nitro && st.nitro > 2 && input.throttle > 0.1 && vFwd > 5;
    st.nitroActive = canNitro;
    st.nitro = canNitro
      ? Math.max(0, st.nitro - 26 * nitroDrainMult * dt)
      : Math.min(100, st.nitro + (st.drifting ? 18 : 7.5) * nitroRegenMult * dt);

    const targetPsi =
      input.throttle > 0.12 && vFwd > 3
        ? turboMax * Math.min(1, 0.25 + st.rpmRatio * 0.72 + (canNitro ? 0.35 : 0))
        : 0;
    const curPsi = st.turboPsi ?? 0;
    const spoolRate = targetPsi > curPsi ? 5.0 : 7.5;
    st.turboPsi = curPsi + (targetPsi - curPsi) * (1 - Math.exp(-spoolRate * dt));
    const turboRatio = turboMax > 0 ? Math.min(1, st.turboPsi / turboMax) : 0;
    const turboSurge = turboRatio * (turboMax * 0.18);

    const maxSpeedMs = (stats.topSpeed / 3.6) * (canNitro ? nitroTopMult : 1.04 + turboRatio * 0.04);
    const engineAccel =
      stats.accel * (1 - Math.max(0, vFwd) / (maxSpeedMs * 1.2)) + turboSurge + (canNitro ? nitroPower : 0);
    if (input.throttle > 0.01) {
      vFwd += input.throttle * engineAccel * Math.max(0.8, weather.gripMultiplier) * dt;
    }

    st.braking = input.brake > 0.1 && vFwd > 1.5;
    if (input.brake > 0.01) {
      if (vFwd > 1.2) vFwd = Math.max(0, vFwd - input.brake * 34 * stats.braking * dt);
      else vFwd = Math.max(-18, vFwd - input.brake * 13 * dt);
    }

    if (input.handbrake && Math.abs(vFwd) > 2) {
      vFwd *= Math.exp(-1.9 * dt);
    }

    vFwd -= vFwd * Math.abs(vFwd) * 0.009 * weather.dragMultiplier * dt;
    vFwd *= Math.exp(-0.22 * dt);

    const steerTarget = Math.max(-1, Math.min(1, input.steer));
    st.steerVisual += (steerTarget - st.steerVisual) * (1 - Math.exp(-13 * dt));

    const absSpeed = Math.abs(vFwd);
    const speedSteerScale = Math.min(1, absSpeed / 6.0) * (1 - Math.min(0.42, absSpeed / 110));
    const directionSign = vFwd >= -0.4 ? 1 : -1;
    const turnRate =
      st.steerVisual * 2.55 * stats.handling * speedSteerScale * (input.handbrake ? 1.55 : 1.0);
    st.heading = normalizeAngle(st.heading + turnRate * directionSign * dt);

    const nfx = -Math.sin(st.heading);
    const nfz = -Math.cos(st.heading);
    const nrx = Math.cos(st.heading);
    const nrz = -Math.sin(st.heading);

    const gripPower = input.handbrake
      ? 1.5 * stats.driftFactor
      : 6.2 * stats.grip * weather.gripMultiplier;
    vLat *= Math.exp(-gripPower * dt);

    st.vx = nfx * vFwd + nrx * vLat;
    st.vz = nfz * vFwd + nrz * vLat;
    const totalSpeed = Math.hypot(st.vx, st.vz);
    if (totalSpeed > maxSpeedMs) {
      st.vx = (st.vx / totalSpeed) * maxSpeedMs;
      st.vz = (st.vz / totalSpeed) * maxSpeedMs;
    }

    st.x += st.vx * dt;
    st.z += st.vz * dt;
    resolveArenaObstacles(st, 1.7, ARENA_HALF_SIZE - 2.0);

    // Ramp jump & gravity physics
    const ground = sampleArenaHeight(st.x, st.z);
    if (isPlayer) {
      if (ground.onRamp && this.playerAirY <= ground.height + 0.35) {
        this.playerAirY = ground.height;
        this.playerAirVy = Math.max(this.playerAirVy, Math.hypot(st.vx, st.vz) * ground.slopeVyBoost * 1.15);
      } else {
        this.playerAirVy -= 26 * dt;
        this.playerAirY += this.playerAirVy * dt;
        if (this.playerAirY <= ground.height) {
          if (this.playerAirVy < -8) {
            this.trauma = Math.min(1, this.trauma + 0.25);
          }
          this.playerAirY = ground.height;
          this.playerAirVy = 0;
        }
      }
      st.y = this.playerAirY;
    } else if (aiId) {
      const air = this.aiAir.get(aiId) || { y: 0, vy: 0 };
      if (ground.onRamp && air.y <= ground.height + 0.35) {
        air.y = ground.height;
        air.vy = Math.max(air.vy, Math.hypot(st.vx, st.vz) * ground.slopeVyBoost * 1.05);
      } else {
        air.vy -= 26 * dt;
        air.y += air.vy * dt;
        if (air.y <= ground.height) {
          air.y = ground.height;
          air.vy = 0;
        }
      }
      this.aiAir.set(aiId, air);
      st.y = air.y;
    }

    const signedFwd = st.vx * nfx + st.vz * nfz;
    const latAfter = st.vx * nrx + st.vz * nrz;
    st.speed = signedFwd;
    st.speedKmh = Math.abs(signedFwd) * 3.6;
    if (st.speedKmh > st.topSpeedKmh) st.topSpeedKmh = st.speedKmh;
    st.gear = signedFwd < -1.5 ? -1 : Math.max(1, Math.min(7, Math.ceil((st.speedKmh / Math.max(120, stats.topSpeed)) * 7)));
    st.rpmRatio = Math.max(0.14, Math.min(0.98, 0.2 + (st.speedKmh / Math.max(120, stats.topSpeed)) * 0.78));
    st.slipAngleDeg = (Math.atan2(Math.abs(latAfter), Math.max(1.0, Math.abs(signedFwd))) * 180) / Math.PI;
    st.drifting = st.speedKmh > 38 && st.slipAngleDeg > 11;
    st.totalProgress = 0;
  }

  private computeArenaAiInput(ai: AiRacer): CarInput {
    // Target player if hostile, else patrol near arena center ring
    let tx = Math.sin(this.raceTimeMs * 0.0007 + ai.laneOffset) * 36;
    let tz = Math.cos(this.raceTimeMs * 0.0006 + ai.laneOffset) * 36;
    const isTeam = this.raceConfig.mode === 'team_battle';
    if (
      this.playerCombat.respawnTimer <= 0 &&
      canDamageTarget(ai.id, 'player', ai.combat.team, this.playerCombat.team, isTeam)
    ) {
      const dx = this.playerState.x - ai.state.x;
      const dz = this.playerState.z - ai.state.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 14 && dist < 110) {
        tx = this.playerState.x;
        tz = this.playerState.z;
      }
    }
    const desired = Math.atan2(-(tx - ai.state.x), -(tz - ai.state.z));
    const diff = normalizeAngle(desired - ai.state.heading);
    const steer = Math.max(-1, Math.min(1, diff * 2.2));
    const sharp = Math.abs(diff) > 0.7;
    return {
      throttle: sharp ? 0.45 : 0.9,
      brake: sharp && ai.state.speedKmh > 90 ? 0.45 : 0,
      steer,
      handbrake: sharp && ai.state.speedKmh > 70,
      nitro: !sharp && Math.abs(diff) < 0.2 && ai.state.nitro > 45,
    };
  }

  private spawnProjectile(
    ownerId: string,
    ownerName: string,
    team: TeamId,
    weapon: 'gun' | 'rocket',
    x: number,
    y: number,
    z: number,
    heading: number,
    carrierSpeed: number,
    broadcast: boolean,
    damageOverride?: number
  ) {
    const data = createProjectileSpawn({
      id: `p-${Date.now()}-${Math.random()}`,
      ownerId,
      ownerName,
      team,
      weapon,
      x,
      y,
      z,
      heading,
      carrierSpeed,
    });
    const mat =
      weapon === 'rocket'
        ? this.sharedRocketMat
        : team === 'blue'
        ? this.sharedGunMatBlue
        : this.sharedGunMatRed;
    const mesh = new THREE.Mesh(weapon === 'rocket' ? this.sharedRocketGeo : this.sharedGunGeo, mat);
    mesh.position.set(data.x, data.y, data.z);
    mesh.rotation.y = heading;
    this.combatGroup.add(mesh);
    this.projectiles.push({ ...data, damage: damageOverride, mesh });

    if (broadcast && this.raceConfig.roomId) {
      this.callbacks.onSendCombatFire?.({
        weapon,
        x: data.x,
        y: data.y,
        z: data.z,
        heading,
        vx: data.vx,
        vz: data.vz,
      });
    }
  }

  private triggerRamAttack() {
    this.playerCombat.ramCooldown = WEAPON_SPECS.ram.cooldownSec;
    const fx = -Math.sin(this.playerState.heading);
    const fz = -Math.cos(this.playerState.heading);
    this.playerState.vx += fx * 18;
    this.playerState.vz += fz * 18;
    this.trauma = Math.min(1, this.trauma + 0.42);
    this.audio.playRamSlam();
    this.vfx.emitBurst(this.playerState.x, this.playerState.y + 0.7, this.playerState.z, 20, 0x38bdf8, 13);

    const combatFx = getCombatUpgradesEffect(this.currentUpgrades);
    const isTeam = this.raceConfig.mode === 'team_battle';
    // Check AI hits
    for (const ai of this.aiRacers) {
      if (ai.combat.respawnTimer > 0) continue;
      if (!canDamageTarget('player', ai.id, this.playerCombat.team, ai.combat.team, isTeam)) continue;
      if (isProjectileHit(this.playerState.x, this.playerState.z, ai.state.x, ai.state.z, WEAPON_SPECS.ram.hitRadius)) {
        this.applyAiDamage(ai, combatFx.ramDamage, 'ram', 'player', this.playerName, this.playerCombat.team);
        const dx = ai.state.x - this.playerState.x;
        const dz = ai.state.z - this.playerState.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        ai.state.vx += (dx / len) * 24;
        ai.state.vz += (dz / len) * 24;
      }
    }
    // Check Remote hits
    for (const rem of this.remoteRacers.values()) {
      if (rem.hp <= 0) continue;
      if (!canDamageTarget('player', rem.id, this.playerCombat.team, rem.team, isTeam)) continue;
      if (isProjectileHit(this.playerState.x, this.playerState.z, rem.x, rem.z, WEAPON_SPECS.ram.hitRadius)) {
        this.callbacks.onSendCombatHit?.(rem.id, 'ram');
        this.vfx.emitBurst(rem.x, rem.y + 0.9, rem.z, 16, 0xf59e0b, 12);
      }
    }
  }

  private applyAiDamage(
    ai: AiRacer,
    damage: number,
    weapon: WeaponKind,
    attackerId: string,
    attackerName: string,
    attackerTeam: TeamId
  ) {
    const res = applyCombatDamage(ai.combat, damage);
    ai.combat.hp = res.hp;
    ai.combat.shield = res.shield;
    if (res.dealt > 0) {
      this.vfx.emitBurst(ai.state.x, ai.state.y + 0.9, ai.state.z, res.ko ? 28 : 10, res.ko ? 0xf97316 : 0xfef08a, res.ko ? 16 : 9);
    }
    if (res.ko) {
      ai.combat.deaths += 1;
      ai.combat.respawnTimer = BATTLE_RESPAWN_SEC;
      ai.rig.root.visible = false;
      this.pushKillFeed(attackerName, ai.name, weapon, attackerTeam);
      if (attackerId === 'player') {
        this.playerCombat.kills += 1;
        this.playerState.nitro = Math.min(100, this.playerState.nitro + 35);
        this.audio.playKoSting();
        this.hitstopTimer = 0.045;
        this.trauma = Math.min(1, this.trauma + 0.65);
      } else {
        const attackerAi = this.aiRacers.find((a) => a.id === attackerId);
        if (attackerAi) attackerAi.combat.kills += 1;
      }
      if (attackerTeam === 'red') this.redScore += 1;
      else if (attackerTeam === 'blue') this.blueScore += 1;
    }
  }

  private stepCombatSimulation(dt: number) {
    const combatFx = getCombatUpgradesEffect(this.currentUpgrades);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.playerCombat.gunCooldown = Math.max(0, this.playerCombat.gunCooldown - dt);
    this.playerCombat.rocketCooldown = Math.max(0, this.playerCombat.rocketCooldown - dt);
    this.playerCombat.ramCooldown = Math.max(0, this.playerCombat.ramCooldown - dt);

    // Passive rocket ammo regen
    if (this.playerCombat.rockets < combatFx.maxRockets) {
      this.rocketRegenAccum += dt;
      if (this.rocketRegenAccum >= 8.5) {
        this.rocketRegenAccum = 0;
        this.playerCombat.rockets += 1;
      }
    }

    // Player respawn
    if (this.playerCombat.respawnTimer > 0) {
      this.playerCombat.respawnTimer = Math.max(0, this.playerCombat.respawnTimer - dt);
      if (this.playerRig) this.playerRig.root.visible = false;
      if (this.playerCombat.respawnTimer === 0) {
        this.playerCombat.hp = combatFx.maxHp;
        this.playerCombat.shield = combatFx.startShield;
        if (this.playerRig) this.playerRig.root.visible = true;
      }
    } else {
      if (this.playerRig) this.playerRig.root.visible = true;
      const fireHeld = this.keysHeld.has('KeyF') || this.touchCombat.fire;
      const rocketHeld = this.keysHeld.has('KeyQ') || this.touchCombat.rocket;
      const ramHeld = this.keysHeld.has('KeyE') || this.touchCombat.ram;

      if (fireHeld && this.playerCombat.gunCooldown <= 0) {
        this.playerCombat.gunCooldown = combatFx.gunCooldownSec;
        this.spawnProjectile(
          'player',
          this.playerName,
          this.playerCombat.team,
          'gun',
          this.playerState.x,
          this.playerState.y,
          this.playerState.z,
          this.playerState.heading,
          this.playerState.speed,
          true,
          combatFx.gunDamage
        );
        this.audio.playGunShot();
        this.trauma = Math.min(1, this.trauma + 0.06);
      }

      if (rocketHeld && this.playerCombat.rocketCooldown <= 0 && this.playerCombat.rockets > 0) {
        this.playerCombat.rocketCooldown = WEAPON_SPECS.rocket.cooldownSec;
        this.playerCombat.rockets -= 1;
        this.spawnProjectile(
          'player',
          this.playerName,
          this.playerCombat.team,
          'rocket',
          this.playerState.x,
          this.playerState.y,
          this.playerState.z,
          this.playerState.heading,
          this.playerState.speed,
          true,
          combatFx.rocketDamage
        );
        this.audio.playRocketLaunch();
        this.trauma = Math.min(1, this.trauma + 0.22);
      }

      if (ramHeld && this.playerCombat.ramCooldown <= 0) {
        this.triggerRamAttack();
      }
    }

    // Track pickups (Repair/Shield & Rockets/Nitro)
    const spinTime = performance.now() * 0.0022;
    for (const pk of this.pickups) {
      if (pk.cooldown > 0) {
        pk.cooldown = Math.max(0, pk.cooldown - dt);
        pk.mesh.visible = pk.cooldown === 0;
        continue;
      }
      pk.mesh.rotation.y = spinTime;
      pk.mesh.position.y = pk.y + Math.sin(spinTime * 2) * 0.16;
      if (this.playerCombat.respawnTimer <= 0 && isProjectileHit(this.playerState.x, this.playerState.z, pk.x, pk.z, 3.2)) {
        pk.cooldown = 12;
        pk.mesh.visible = false;
        this.audio.playPickup();
        if (pk.kind === 'repair') {
          this.playerCombat.hp = Math.min(combatFx.maxHp, this.playerCombat.hp + 40);
          this.playerCombat.shield = Math.min(combatFx.maxShield, this.playerCombat.shield + 25);
          this.vfx.emitBurst(pk.x, pk.y, pk.z, 12, 0x10b981, 8);
        } else {
          this.playerCombat.rockets = Math.min(combatFx.maxRockets, this.playerCombat.rockets + 2);
          this.playerState.nitro = Math.min(100, this.playerState.nitro + 35);
          this.vfx.emitBurst(pk.x, pk.y, pk.z, 12, 0xf59e0b, 8);
        }
      }
    }

    // Step active projectiles
    const isTeam = this.raceConfig.mode === 'team_battle';
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      if (p.weapon === 'rocket' && Math.random() < 0.7) {
        this.vfx.emit(p.x, p.y, p.z, 0, 0.8, 0, 0.35, 0.32, 0.96, 0.62, 0.25);
      }

      let hit = false;
      const spec = WEAPON_SPECS[p.weapon];

      // Check AI targets
      for (const ai of this.aiRacers) {
        if (ai.combat.respawnTimer > 0) continue;
        if (!canDamageTarget(p.ownerId, ai.id, p.team, ai.combat.team, isTeam)) continue;
        if (isProjectileHit(p.x, p.z, ai.state.x, ai.state.z, spec.hitRadius)) {
          hit = true;
          const dealtDmg = p.damage ?? spec.damage;
          this.applyAiDamage(ai, dealtDmg, p.weapon, p.ownerId, p.ownerName, p.team);
          if (p.weapon === 'rocket') {
            this.audio.playExplosion();
            this.vfx.emitBurst(p.x, p.y, p.z, 26, 0xf97316, 15);
            // Splash damage
            for (const other of this.aiRacers) {
              if (other.id === ai.id || other.combat.respawnTimer > 0) continue;
              if (!canDamageTarget(p.ownerId, other.id, p.team, other.combat.team, isTeam)) continue;
              if (isProjectileHit(p.x, p.z, other.state.x, other.state.z, spec.blastRadius)) {
                this.applyAiDamage(other, Math.round(dealtDmg * 0.55), 'rocket', p.ownerId, p.ownerName, p.team);
              }
            }
          }
          break;
        }
      }

      // Check Remote Player targets (only for locally fired projectiles)
      if (!hit && !p.isRemote && p.ownerId === 'player') {
        for (const rem of this.remoteRacers.values()) {
          if (rem.hp <= 0) continue;
          if (!canDamageTarget('player', rem.id, this.playerCombat.team, rem.team, isTeam)) continue;
          if (isProjectileHit(p.x, p.z, rem.x, rem.z, spec.hitRadius)) {
            hit = true;
            this.callbacks.onSendCombatHit?.(rem.id, p.weapon);
            this.vfx.emitBurst(p.x, p.y, p.z, p.weapon === 'rocket' ? 24 : 10, p.weapon === 'rocket' ? 0xf97316 : 0xfef08a, 13);
            if (p.weapon === 'rocket') this.audio.playExplosion();
            break;
          }
        }
      }

      // Check Player hit (by AI projectiles in offline battle)
      if (!hit && !p.isRemote && p.ownerId !== 'player' && this.playerCombat.respawnTimer <= 0) {
        if (canDamageTarget(p.ownerId, 'player', p.team, this.playerCombat.team, isTeam)) {
          if (isProjectileHit(p.x, p.z, this.playerState.x, this.playerState.z, spec.hitRadius)) {
            hit = true;
            const res = applyCombatDamage(this.playerCombat, spec.damage);
            this.playerCombat.hp = res.hp;
            this.playerCombat.shield = res.shield;
            this.damageFlash = 0.78;
            this.trauma = Math.min(1, this.trauma + (res.ko ? 0.95 : 0.35));
            this.vfx.emitBurst(this.playerState.x, this.playerState.y + 0.9, this.playerState.z, res.ko ? 26 : 10, 0xf97316, 14);
            if (res.ko) {
              this.playerCombat.deaths += 1;
              this.playerCombat.respawnTimer = BATTLE_RESPAWN_SEC;
              this.audio.playExplosion();
              this.pushKillFeed(p.ownerName, this.playerName, p.weapon, p.team);
              if (p.team === 'red') this.redScore += 1;
              else if (p.team === 'blue') this.blueScore += 1;
            } else {
              this.audio.playCollision(0.42);
            }
          }
        }
      }

      if (hit || p.life <= 0) {
        this.combatGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private buildStandings() {
    const list: Array<{
      id: string;
      name: string;
      carId: CarId;
      isPlayer: boolean;
      isRemote?: boolean;
      progress: number;
      finished: boolean;
      finishTimeMs: number;
    }> = [
      {
        id: 'player',
        name: 'You',
        carId: this.currentCarId,
        isPlayer: true,
        progress: this.playerState.totalProgress,
        finished: this.playerState.finished,
        finishTimeMs: this.playerState.finishTimeMs,
      },
      ...this.aiRacers.map((ai) => ({
        id: ai.id,
        name: ai.name,
        carId: ai.carId,
        isPlayer: false,
        progress: ai.state.totalProgress,
        finished: ai.state.finished,
        finishTimeMs: ai.state.finishTimeMs,
      })),
      ...Array.from(this.remoteRacers.values()).map((r) => ({
        id: r.id,
        name: r.name,
        carId: r.carId,
        isPlayer: false,
        isRemote: true,
        progress: r.target.progress,
        finished: r.target.finished,
        finishTimeMs: r.target.finishTimeMs,
      })),
    ];

    list.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return list;
  }

  private buildRaceResult(): RaceResult {
    const standings = this.buildStandings();
    const playerIdx = standings.findIndex((s) => s.isPlayer);
    const position = playerIdx >= 0 ? playerIdx + 1 : standings.length;
    const totalTimeMs = Math.round(this.playerState.finishTimeMs || this.raceTimeMs);
    const bestLapMs = Math.round(this.playerState.bestLapMs || totalTimeMs / this.raceConfig.laps);
    const posBonus = Math.max(1000, (standings.length - position + 1) * 1450);
    const driftBonus = Math.min(2400, Math.round(this.playerState.driftScore * 0.25));
    const koBonus = this.playerCombat.kills * 600;
    const creditsEarned = posBonus + driftBonus + koBonus + (this.raceConfig.mode === 'tournament' ? 3200 : 0);
    const xpEarned = 220 + (standings.length - position + 1) * 110 + this.playerCombat.kills * 80;

    return {
      position,
      totalRacers: standings.length,
      totalTimeMs,
      bestLapMs,
      topSpeedKmh: Math.round(this.playerState.topSpeedKmh),
      driftScore: Math.round(this.playerState.driftScore),
      creditsEarned,
      xpEarned,
      isNewBestLap: false,
      mode: this.raceConfig.mode,
      trackId: this.raceConfig.trackId,
      weatherId: this.raceConfig.weatherId,
      careerEventId: this.raceConfig.careerEventId,
      tournamentId: this.raceConfig.tournamentId,
      kills: this.isBattleMode() ? this.playerCombat.kills : undefined,
      deaths: this.isBattleMode() ? this.playerCombat.deaths : undefined,
      redScore: this.raceConfig.mode === 'team_battle' ? this.redScore : undefined,
      blueScore: this.raceConfig.mode === 'team_battle' ? this.blueScore : undefined,
      playerTeam: this.isBattleMode() ? this.playerCombat.team : undefined,
      battleWinner:
        this.raceConfig.mode === 'team_battle'
          ? this.redScore >= this.blueScore
            ? 'RED TEAM WINS'
            : 'BLUE TEAM WINS'
          : undefined,
      standings: standings.map((s, idx) => {
        const estTime = s.finished
          ? s.finishTimeMs
          : Math.round(totalTimeMs + Math.max(0, (this.playerState.totalProgress - s.progress) * 34000) + idx * 140);
        const aiRef = this.aiRacers.find((a) => a.id === s.id);
        const remRef = this.remoteRacers.get(s.id);
        return {
          id: s.id,
          name: s.name,
          carId: s.carId,
          isPlayer: s.isPlayer,
          isRemote: s.isRemote,
          team: s.isPlayer ? this.playerCombat.team : aiRef?.combat.team || remRef?.team,
          kills: s.isPlayer ? this.playerCombat.kills : aiRef?.combat.kills || remRef?.kills,
          deaths: s.isPlayer ? this.playerCombat.deaths : aiRef?.combat.deaths,
          finishTimeMs: estTime,
          gapMs: Math.max(0, estTime - (standings[0].finished ? standings[0].finishTimeMs : totalTimeMs)),
        };
      }),
    };
  }

  private pushHudSnapshot() {
    const standings = this.buildStandings();
    const pos = standings.findIndex((s) => s.isPlayer) + 1;
    const leader = standings[0];
    const gapSec = leader && !leader.isPlayer ? Math.max(0.1, (leader.progress - this.playerState.totalProgress) * 34) : 0;
    const weather = WEATHER_BY_ID[this.currentWeatherId];

    const playerStats = getEffectiveCarStats(this.currentCarId, this.currentUpgrades);
    this.callbacks.onHudUpdate({
      speedKmh: Math.round(this.playerState.speedKmh),
      rpmRatio: this.playerState.rpmRatio,
      gear: this.playerState.gear,
      nitro: Math.round(this.playerState.nitro),
      nitroActive: this.playerState.nitroActive,
      turboPsi: Number((this.playerState.turboPsi ?? 0).toFixed(1)),
      turboPsiMax: Math.round(playerStats.turboPsiMax),
      position: pos || 1,
      totalRacers: standings.length,
      lap: Math.min(this.raceConfig.laps, this.playerState.lap),
      totalLaps: this.raceConfig.laps,
      raceTimeMs: this.raceTimeMs,
      currentLapMs: Math.max(0, this.raceTimeMs - this.playerState.currentLapStartMs),
      bestLapMs: this.playerState.bestLapMs,
      driftScore: Math.round(this.playerState.driftScore + this.playerState.driftActivePoints),
      driftCombo: this.playerState.driftCombo,
      wrongWay: this.playerState.wrongWay,
      countdown: this.countdownTimer,
      weatherName: weather.name,
      gripPct: Math.round(weather.gripMultiplier * (this.playerState.offTrack ? 0.68 : 1) * 100),
      slipAngleDeg: Math.round(this.playerState.slipAngleDeg),
      offTrack: this.playerState.offTrack,
      cameraMode: this.cameraMode,
      muted: false,
      gapLabel: pos === 1 ? 'LEADER' : `+${gapSec.toFixed(1)}s`,
      carProgress: [
        {
          id: 'player',
          x: this.playerState.x,
          z: this.playerState.z,
          heading: this.playerState.heading,
          isPlayer: true,
          team: this.playerCombat.team,
          color: this.playerCombat.team === 'red' ? '#ef4444' : this.playerCombat.team === 'blue' ? '#38bdf8' : '#f59e0b',
        },
        ...this.aiRacers.map((ai) => ({
          id: ai.id,
          x: ai.state.x,
          z: ai.state.z,
          heading: ai.state.heading,
          isPlayer: false,
          team: ai.combat.team,
          color: ai.combat.team === 'red' ? '#ef4444' : ai.combat.team === 'blue' ? '#38bdf8' : '#e2e8f0',
        })),
        ...Array.from(this.remoteRacers.values()).map((r) => ({
          id: r.id,
          x: r.x,
          z: r.z,
          heading: r.heading,
          isPlayer: false,
          isRemote: true,
          team: r.team,
          color: r.team === 'red' ? '#ef4444' : '#38bdf8',
        })),
      ],
      isBattle: this.isBattleMode(),
      hp: this.playerCombat.hp,
      maxHp: getCombatUpgradesEffect(this.currentUpgrades).maxHp,
      shield: this.playerCombat.shield,
      rockets: this.playerCombat.rockets,
      maxRockets: getCombatUpgradesEffect(this.currentUpgrades).maxRockets,
      kills: this.playerCombat.kills,
      deaths: this.playerCombat.deaths,
      respawnTimer: this.playerCombat.respawnTimer,
      gunCooldownRatio: Math.min(1, this.playerCombat.gunCooldown / getCombatUpgradesEffect(this.currentUpgrades).gunCooldownSec),
      rocketCooldownRatio: Math.min(1, this.playerCombat.rocketCooldown / WEAPON_SPECS.rocket.cooldownSec),
      ramCooldownRatio: Math.min(1, this.playerCombat.ramCooldown / WEAPON_SPECS.ram.cooldownSec),
      redScore: this.redScore,
      blueScore: this.blueScore,
      playerTeam: this.playerCombat.team,
      killFeed: [...this.killFeed],
      damageFlash: this.damageFlash,
    });
  }

  public getTrackOutlinePoints(): Array<{ x: number; z: number }> {
    const out: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < this.sampledTrack.samples.length; i += 4) {
      const s = this.sampledTrack.samples[i];
      out.push({ x: s.x, z: s.z });
    }
    return out;
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => this.tick(), 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(() => this.tick(), 80);
      }
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.screenMode === 'playing') {
      this.hudAccum += dt;
      if (this.hudAccum >= 0.085) {
        this.hudAccum = 0;
        this.pushHudSnapshot();
      }
    }

    this.scheduleNextFrame();
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onWindowResizeBound);
    window.removeEventListener('orientationchange', this.onWindowResizeBound);
    window.visualViewport?.removeEventListener('resize', this.onWindowResizeBound);
    window.removeEventListener('deviceorientation', this.onDeviceOrientationBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.vfx.dispose();
    this.builtTrack?.dispose();
    this.skyTex?.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

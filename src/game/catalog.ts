import type {
  AccentThemeId,
  CarCustomization,
  CarId,
  CarSpec,
  CareerEvent,
  ContentUpdateItem,
  GameSettings,
  LiveryStyle,
  PaintFinish,
  PlateStyle,
  PlayerProfile,
  RideHeight,
  RimStyle,
  SpoilerStyle,
  TournamentSpec,
  TrackId,
  TrackSpec,
  UnderglowColor,
  UpgradeLevels,
  WeatherId,
  WeatherSpec,
} from './types';

export const BRAND_NAME = 'DK ENTERPRISESS · CODER DK';

export const ACCENT_THEMES: Record<AccentThemeId, { id: AccentThemeId; label: string; primary: string; hover: string; softBg: string }> = {
  amber: { id: 'amber', label: 'Amber Gold', primary: '#f59e0b', hover: '#fbbf24', softBg: 'rgba(245,158,11,0.16)' },
  red: { id: 'red', label: 'Apex Red', primary: '#ef4444', hover: '#f87171', softBg: 'rgba(239,68,68,0.16)' },
  cyan: { id: 'cyan', label: 'Electric Cyan', primary: '#06b6d4', hover: '#22d3ee', softBg: 'rgba(6,182,212,0.16)' },
  emerald: { id: 'emerald', label: 'Track Emerald', primary: '#10b981', hover: '#34d399', softBg: 'rgba(16,185,129,0.16)' },
};

export function createDefaultSettings(): GameSettings {
  return {
    accentTheme: 'amber',
    speedUnit: 'KM/H',
    steeringSensitivity: 1.0,
    touchControls: 'auto',
    showMinimap: true,
    graphicsQuality: 'balanced',
    weatherEffects: true,
    masterVolume: 0.72,
    musicVolume: 0.72,
    sfxVolume: 0.88,
    defaultCamera: 'chase',
    raceLaps: 3,
    raceOpponents: 5,
    raceAiSkill: 0.86,
    plateText: 'DK-01',
    autoAccelerate: false,
    touchDragDrive: true,
    tiltSteering: false,
    serverUrl: '',
    language: 'en',
  };
}

export const CARS: CarSpec[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie GT-R',
    classLabel: 'GT1',
    price: 0,
    description: 'Balanced mid-engine grand tourer with crisp turn-in and strong top-end pull.',
    bodyStyle: 'gt',
    dimensions: { length: 4.55, width: 2.02, height: 1.18, wheelbase: 2.7 },
    stats: {
      topSpeed: 312,
      accel: 25.5,
      handling: 1.0,
      braking: 1.0,
      grip: 1.02,
      driftFactor: 0.92,
    },
    displayRatings: { speed: 84, accel: 82, grip: 84, nitro: 80 },
  },
  {
    id: 'monza',
    name: 'Monza RS-9',
    classLabel: 'Track',
    price: 18000,
    description: 'High-downforce circuit specialist built for wet hairpins and late braking.',
    bodyStyle: 'track',
    dimensions: { length: 4.62, width: 2.08, height: 1.14, wheelbase: 2.74 },
    stats: {
      topSpeed: 324,
      accel: 27.2,
      handling: 1.14,
      braking: 1.16,
      grip: 1.14,
      driftFactor: 0.96,
    },
    displayRatings: { speed: 88, accel: 87, grip: 95, nitro: 84 },
  },
  {
    id: 'kuroha',
    name: 'Kuroha S1',
    classLabel: 'Drift',
    price: 26000,
    description: 'Twin-turbo expressway coupe tuned for explosive acceleration and deep slides.',
    bodyStyle: 'coupe',
    dimensions: { length: 4.44, width: 1.98, height: 1.22, wheelbase: 2.62 },
    stats: {
      topSpeed: 318,
      accel: 28.8,
      handling: 1.08,
      braking: 1.06,
      grip: 0.96,
      driftFactor: 0.84,
    },
    displayRatings: { speed: 86, accel: 93, grip: 79, nitro: 95 },
  },
  {
    id: 'apexx',
    name: 'Apex-X Proto',
    classLabel: 'Hyper',
    price: 45000,
    isNew: true,
    description: 'Season 4 endurance prototype combining active aero with brutal straight-line velocity.',
    bodyStyle: 'proto',
    dimensions: { length: 4.78, width: 2.1, height: 1.09, wheelbase: 2.86 },
    stats: {
      topSpeed: 348,
      accel: 31.0,
      handling: 1.18,
      braking: 1.22,
      grip: 1.2,
      driftFactor: 0.94,
    },
    displayRatings: { speed: 98, accel: 97, grip: 96, nitro: 92 },
  },
];

export const CAR_BY_ID: Record<CarId, CarSpec> = {
  valkyrie: CARS[0],
  monza: CARS[1],
  kuroha: CARS[2],
  apexx: CARS[3],
};

export const PAINT_SWATCHES: Array<{ name: string; hex: string; accent: string }> = [
  { name: 'Amber Gold', hex: '#d97706', accent: '#fef3c7' },
  { name: 'Apex Red', hex: '#dc2626', accent: '#f8fafc' },
  { name: 'Obsidian', hex: '#14171f', accent: '#f59e0b' },
  { name: 'Arctic Pearl', hex: '#e5e7eb', accent: '#111827' },
  { name: 'Cobalt Blue', hex: '#1d4ed8', accent: '#e2e8f0' },
  { name: 'British Green', hex: '#065f46', accent: '#fde68a' },
  { name: 'Titanium', hex: '#64748b', accent: '#f97316' },
  { name: 'Copper Ember', hex: '#b45309', accent: '#0f172a' },
];

export const CALIPER_SWATCHES: string[] = ['#ef4444', '#f59e0b', '#e2e8f0', '#38bdf8', '#10b981'];

export const FINISH_OPTIONS: Array<{ id: PaintFinish; label: string }> = [
  { id: 'metallic', label: 'Metallic' },
  { id: 'pearl', label: 'Pearl' },
  { id: 'matte', label: 'Matte' },
  { id: 'chrome', label: 'Chrome' },
];

export const SPOILER_OPTIONS: Array<{ id: SpoilerStyle; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'lip', label: 'Lip' },
  { id: 'gt', label: 'GT Wing' },
  { id: 'swan', label: 'Swan Neck' },
];

export const RIM_OPTIONS: Array<{ id: RimStyle; label: string }> = [
  { id: 'split', label: 'Split 5' },
  { id: 'mesh', label: 'Mesh' },
  { id: 'turbo', label: 'Aero Disc' },
];

export const LIVERY_OPTIONS: Array<{ id: LiveryStyle; label: string }> = [
  { id: 'clean', label: 'Factory' },
  { id: 'center', label: 'Twin Stripe' },
  { id: 'apex', label: 'Apex Wedge' },
];

export const PLATE_STYLE_OPTIONS: Array<{ id: PlateStyle; label: string; bg: string; fg: string; border: string }> = [
  { id: 'dark', label: 'Stealth', bg: '#0c1018', fg: '#f8fafc', border: '#f59e0b' },
  { id: 'white', label: 'Pro White', bg: '#f1f5f9', fg: '#0f172a', border: '#1d4ed8' },
  { id: 'gold', label: 'VIP Gold', bg: '#f59e0b', fg: '#0b0e15', border: '#111827' },
  { id: 'electric', label: 'Neon', bg: '#06202b', fg: '#22d3ee', border: '#06b6d4' },
];

export const UNDERGLOW_OPTIONS: Array<{ id: UnderglowColor; label: string; hex: string }> = [
  { id: 'off', label: 'Off', hex: '#1e293b' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'red', label: 'Red', hex: '#ef4444' },
  { id: 'cyan', label: 'Cyan', hex: '#06b6d4' },
  { id: 'emerald', label: 'Green', hex: '#10b981' },
  { id: 'purple', label: 'Violet', hex: '#a855f7' },
];

export const RIDE_HEIGHT_OPTIONS: Array<{ id: RideHeight; label: string; dropY: number }> = [
  { id: 'standard', label: 'Stock', dropY: 0 },
  { id: 'lowered', label: 'Sport', dropY: -0.055 },
  { id: 'slammed', label: 'Slammed', dropY: -0.095 },
];

export const MAX_UPGRADE_LEVEL = 5;
export const UPGRADE_COSTS = [0, 2800, 6200, 11500, 19000, 29000];

export const WEATHERS: WeatherSpec[] = [
  {
    id: 'clear',
    name: 'Clear',
    gripMultiplier: 1.0,
    brakingMultiplier: 1.0,
    dragMultiplier: 1.0,
    wetness: 0.08,
    fogDensity: 0.00145,
    skyTop: '#244f82',
    skyBottom: '#c9dff2',
    fogColor: '#bfd4e8',
    sunColor: '#fff2d6',
    sunIntensity: 2.9,
    hemiSky: '#a8cbf0',
    hemiGround: '#595045',
    hemiIntensity: 1.15,
    particles: 'dust',
    headlights: false,
  },
  {
    id: 'dusk',
    name: 'Golden Dusk',
    gripMultiplier: 0.96,
    brakingMultiplier: 0.97,
    dragMultiplier: 1.0,
    wetness: 0.16,
    fogDensity: 0.0019,
    skyTop: '#262b4d',
    skyBottom: '#d98a52',
    fogColor: '#c4835b',
    sunColor: '#ffae66',
    sunIntensity: 2.6,
    hemiSky: '#8c92bd',
    hemiGround: '#4a362c',
    hemiIntensity: 0.95,
    particles: 'dust',
    headlights: true,
  },
  {
    id: 'rain',
    name: 'Storm Rain',
    gripMultiplier: 0.72,
    brakingMultiplier: 0.76,
    dragMultiplier: 1.04,
    wetness: 0.92,
    fogDensity: 0.0034,
    skyTop: '#111827',
    skyBottom: '#334155',
    fogColor: '#2c384a',
    sunColor: '#9fb4cc',
    sunIntensity: 1.45,
    hemiSky: '#6b7e96',
    hemiGround: '#1e2530',
    hemiIntensity: 0.85,
    particles: 'rain',
    headlights: true,
  },
  {
    id: 'snow',
    name: 'Snowstorm',
    gripMultiplier: 0.58,
    brakingMultiplier: 0.65,
    dragMultiplier: 1.05,
    wetness: 0.5,
    fogDensity: 0.0044,
    skyTop: '#334155',
    skyBottom: '#cbd5e1',
    fogColor: '#b8c6d6',
    sunColor: '#e2ecfa',
    sunIntensity: 1.7,
    hemiSky: '#cbd8e8',
    hemiGround: '#475569',
    hemiIntensity: 1.15,
    particles: 'snow',
    headlights: true,
  },
];

export const WEATHER_BY_ID: Record<WeatherId, WeatherSpec> = {
  clear: WEATHERS[0],
  dusk: WEATHERS[1],
  rain: WEATHERS[2],
  snow: WEATHERS[3],
};

export const TRACKS: TrackSpec[] = [
  {
    id: 'solaris',
    name: 'Solaris Coast',
    region: 'Mediterranean',
    lengthLabel: '2.1 km',
    defaultWeather: 'dusk',
    defaultLaps: 3,
    roadWidth: 16,
    theme: 'coast',
    description: 'Sweeping sunlit cliffs, fast coastal straights, and a technical harbor chicane.',
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0.2, z: -105 },
      { x: 22, y: 1.8, z: -185 },
      { x: 96, y: 4.0, z: -225 },
      { x: 182, y: 3.2, z: -195 },
      { x: 215, y: 1.5, z: -115 },
      { x: 170, y: 0.5, z: -48 },
      { x: 196, y: 0.8, z: 24 },
      { x: 174, y: 2.0, z: 108 },
      { x: 98, y: 1.8, z: 146 },
      { x: 22, y: 0.4, z: 120 },
      { x: -4, y: 0, z: 62 },
    ],
  },
  {
    id: 'shinjuku',
    name: 'Shinjuku Apex',
    region: 'Tokyo Bay',
    lengthLabel: '2.4 km',
    defaultWeather: 'rain',
    defaultLaps: 3,
    roadWidth: 15.5,
    theme: 'city',
    description: 'Elevated midnight expressway with rain-slick asphalt and rapid S-bends.',
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0.5, z: -120 },
      { x: -34, y: 2.2, z: -205 },
      { x: -126, y: 3.6, z: -228 },
      { x: -208, y: 2.5, z: -176 },
      { x: -195, y: 1.0, z: -85 },
      { x: -130, y: 0.4, z: -45 },
      { x: -158, y: 1.2, z: 32 },
      { x: -140, y: 2.0, z: 118 },
      { x: -64, y: 1.4, z: 150 },
      { x: -8, y: 0.3, z: 108 },
      { x: 0, y: 0, z: 54 },
    ],
  },
  {
    id: 'nordic',
    name: 'Nordic Pass',
    region: 'Norwegian Alps',
    lengthLabel: '2.3 km',
    defaultWeather: 'snow',
    defaultLaps: 3,
    roadWidth: 16,
    theme: 'alpine',
    isNew: true,
    description: 'High-altitude glacial hairpins surrounded by pine ridges and shifting grip.',
    controlPoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0.8, z: -98 },
      { x: 42, y: 4.5, z: -178 },
      { x: 128, y: 8.2, z: -210 },
      { x: 205, y: 6.5, z: -152 },
      { x: 190, y: 3.5, z: -68 },
      { x: 118, y: 2.2, z: -12 },
      { x: 148, y: 4.8, z: 68 },
      { x: 108, y: 4.2, z: 140 },
      { x: 28, y: 1.8, z: 144 },
      { x: -16, y: 0.5, z: 86 },
      { x: -6, y: 0, z: 42 },
    ],
  },
  {
    id: 'arena',
    name: 'Vortex Yard',
    region: 'Combat Arena',
    lengthLabel: 'Open Yard',
    defaultWeather: 'dusk',
    defaultLaps: 3,
    roadWidth: 16,
    theme: 'arena',
    isArena: true,
    isNew: true,
    description: 'Open GTA-style combat yard with stunt ramps, cargo cover, and 360-degree battle lanes.',
    controlPoints: [
      { x: 0, y: 0, z: 54 },
      { x: -54, y: 0, z: 54 },
      { x: -54, y: 0, z: -54 },
      { x: 0, y: 0, z: -54 },
      { x: 54, y: 0, z: -54 },
      { x: 54, y: 0, z: 54 },
    ],
  },
];

export const TRACK_BY_ID: Record<TrackId, TrackSpec> = {
  solaris: TRACKS[0],
  shinjuku: TRACKS[1],
  nordic: TRACKS[2],
  arena: TRACKS[3],
};

export const CAREER_EVENTS: CareerEvent[] = [
  {
    id: 'c1',
    stage: 1,
    title: 'Coastal Dawn',
    series: 'Rookie Series',
    trackId: 'solaris',
    weatherId: 'clear',
    laps: 2,
    opponents: 5,
    aiSkill: 0.72,
    rewardCredits: 4500,
    rewardXp: 350,
    targetPosition: 3,
  },
  {
    id: 'c2',
    stage: 2,
    title: 'Sunset Harbor',
    series: 'Rookie Series',
    trackId: 'solaris',
    weatherId: 'dusk',
    laps: 3,
    opponents: 5,
    aiSkill: 0.8,
    rewardCredits: 6500,
    rewardXp: 480,
    targetPosition: 2,
  },
  {
    id: 'c3',
    stage: 3,
    title: 'Midnight Downpour',
    series: 'GT Challenge',
    trackId: 'shinjuku',
    weatherId: 'rain',
    laps: 2,
    opponents: 5,
    aiSkill: 0.87,
    rewardCredits: 9500,
    rewardXp: 650,
    targetPosition: 2,
  },
  {
    id: 'c4',
    stage: 4,
    title: 'Glacier Switchbacks',
    series: 'Alpine Cup',
    trackId: 'nordic',
    weatherId: 'snow',
    laps: 2,
    opponents: 5,
    aiSkill: 0.92,
    rewardCredits: 13000,
    rewardXp: 850,
    targetPosition: 2,
  },
  {
    id: 'c5',
    stage: 5,
    title: 'Typhoon Expressway',
    series: 'Pro Masters',
    trackId: 'shinjuku',
    weatherId: 'rain',
    laps: 3,
    opponents: 5,
    aiSkill: 0.98,
    rewardCredits: 18000,
    rewardXp: 1100,
    targetPosition: 1,
  },
  {
    id: 'c6',
    stage: 6,
    title: 'Vortex Grand Final',
    series: 'World Championship',
    trackId: 'nordic',
    weatherId: 'dusk',
    laps: 3,
    opponents: 5,
    aiSkill: 1.04,
    rewardCredits: 28000,
    rewardXp: 1800,
    targetPosition: 1,
  },
];

export const TOURNAMENTS: TournamentSpec[] = [
  {
    id: 't-solaris-open',
    title: 'Solaris Twilight Open',
    trackId: 'solaris',
    weatherId: 'dusk',
    laps: 3,
    prizePool: 50000,
    endsInLabel: '2d 14h left',
    participants: 1428,
    entryRequirement: 'Open Class',
  },
  {
    id: 't-shinjuku-wet',
    title: 'Shinjuku Wet Masters',
    trackId: 'shinjuku',
    weatherId: 'rain',
    laps: 3,
    prizePool: 85000,
    endsInLabel: '4d 06h left',
    participants: 912,
    entryRequirement: 'Rain Grip Spec',
  },
  {
    id: 't-nordic-pro',
    title: 'Nordic Ice Championship',
    trackId: 'nordic',
    weatherId: 'snow',
    laps: 3,
    prizePool: 120000,
    endsInLabel: '6d 21h left',
    participants: 645,
    entryRequirement: 'Level 2+',
  },
];

export const CONTENT_UPDATES: ContentUpdateItem[] = [
  {
    id: 'u1',
    tag: 'New Car',
    title: 'Apex-X Proto Hypercar',
    summary: 'Le Mans endurance aero package now available in the Garage.',
    dateLabel: 'Season 4',
  },
  {
    id: 'u2',
    tag: 'New Track',
    title: 'Nordic Pass Circuit',
    summary: 'High-altitude glacial switchbacks with dynamic snow grip.',
    dateLabel: 'Season 4',
  },
  {
    id: 'u3',
    tag: 'Multiplayer',
    title: 'Cross-Play Live Rooms',
    summary: 'Real-time WebSocket matchmaking between PC and mobile drivers.',
    dateLabel: 'Live',
  },
  {
    id: 'u4',
    tag: 'Weather',
    title: 'Wet Asphalt Physics',
    summary: 'Rain spray particles, headlight beams, and dynamic braking grip.',
    dateLabel: 'Patch 4.2',
  },
  {
    id: 'u5',
    tag: 'Arena',
    title: 'Vortex Yard Combat Arena',
    summary: 'Open yard with stunt ramps, cover blocks, Armored Plating & Rocket Rack upgrades.',
    dateLabel: 'New',
  },
];

export const AI_DRIVERS: Array<{ name: string; carId: CarId; color: string }> = [
  { name: 'K. Takahashi', carId: 'kuroha', color: '#e5e7eb' },
  { name: 'M. Bellini', carId: 'monza', color: '#dc2626' },
  { name: 'S. Lindqvist', carId: 'valkyrie', color: '#1d4ed8' },
  { name: 'R. Alvarez', carId: 'monza', color: '#065f46' },
  { name: 'A. Mercer', carId: 'apexx', color: '#1f2937' },
];

export function createDefaultCustomization(color = '#d97706', accentColor = '#fef3c7'): CarCustomization {
  return {
    color,
    accentColor,
    caliperColor: '#ef4444',
    finish: 'metallic',
    spoiler: 'gt',
    rims: 'split',
    livery: 'center',
    tint: 0.72,
    plateStyle: 'dark',
    underglow: 'off',
    rideHeight: 'standard',
  };
}

export function createDefaultUpgrades(): UpgradeLevels {
  return { engine: 0, turbo: 0, tires: 0, brakes: 0, ecu: 0, nitroCore: 0, armor: 0, weapons: 0, rockets: 0 };
}

export function generateSaveCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let partA = '';
  let partB = '';
  for (let i = 0; i < 4; i++) {
    partA += chars[Math.floor(Math.random() * chars.length)];
    partB += chars[Math.floor(Math.random() * chars.length)];
  }
  return `APX-${partA}-${partB}`;
}

export function createDefaultProfile(platform: 'PC' | 'Mobile' = 'PC'): PlayerProfile {
  return {
    saveCode: generateSaveCode(),
    driverName: 'Vortex Driver',
    platform,
    credits: 12500,
    xp: 0,
    level: 1,
    selectedCar: 'valkyrie',
    ownedCars: ['valkyrie'],
    customizations: {
      valkyrie: createDefaultCustomization('#d97706', '#f8fafc'),
      monza: createDefaultCustomization('#dc2626', '#f8fafc'),
      kuroha: createDefaultCustomization('#e5e7eb', '#111827'),
      apexx: createDefaultCustomization('#14171f', '#f59e0b'),
    },
    upgrades: {
      valkyrie: createDefaultUpgrades(),
      monza: createDefaultUpgrades(),
      kuroha: createDefaultUpgrades(),
      apexx: createDefaultUpgrades(),
    },
    careerCompleted: [],
    careerBestPos: {},
    bestLapByTrack: {},
    totalRaces: 0,
    totalWins: 0,
    totalDistanceKm: 0,
    highestSpeedKmh: 0,
    muted: false,
    settings: createDefaultSettings(),
    updatedAt: Date.now(),
  };
}

export function normalizeProfile(raw: Partial<PlayerProfile> | null | undefined, platform: 'PC' | 'Mobile' = 'PC'): PlayerProfile {
  const base = createDefaultProfile(platform);
  if (!raw) return base;
  const mergedCustom = { ...base.customizations };
  if (raw.customizations) {
    (Object.keys(base.customizations) as CarId[]).forEach((carId) => {
      mergedCustom[carId] = {
        ...base.customizations[carId],
        ...(raw.customizations?.[carId] || {}),
      };
    });
  }
  const mergedUpgrades = { ...base.upgrades };
  if (raw.upgrades) {
    (Object.keys(base.upgrades) as CarId[]).forEach((carId) => {
      mergedUpgrades[carId] = {
        ...base.upgrades[carId],
        ...(raw.upgrades?.[carId] || {}),
      };
    });
  }
  return {
    ...base,
    ...raw,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
    },
    customizations: mergedCustom,
    upgrades: mergedUpgrades,
  };
}

export function getEffectiveCarStats(carId: CarId, upgrades: UpgradeLevels) {
  const base = CAR_BY_ID[carId].stats;
  const engine = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.engine ?? 0));
  const turbo = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.turbo ?? 0));
  const tires = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.tires ?? 0));
  const brakes = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.brakes ?? 0));
  const ecu = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.ecu ?? 0));
  const nitroCore = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, upgrades.nitroCore ?? 0));
  return {
    topSpeed: base.topSpeed + engine * 14 + turbo * 12 + ecu * 9,
    accel: base.accel + engine * 1.8 + turbo * 2.6 + ecu * 1.2,
    handling: base.handling + tires * 0.055 + ecu * 0.04,
    braking: base.braking + brakes * 0.1 + ecu * 0.04,
    grip: base.grip + tires * 0.07 + ecu * 0.03,
    driftFactor: base.driftFactor,
    turboPsiMax: 12 + turbo * 4 + engine * 1.2,
    nitroPower: 16.5 + nitroCore * 3.4 + turbo * 1.5,
    nitroDrainMult: Math.max(0.55, 1 - nitroCore * 0.08),
    nitroRegenMult: 1 + nitroCore * 0.16,
    nitroTopSpeedMult: 1.2 + nitroCore * 0.045 + turbo * 0.025,
  };
}

export type TrackId = 'solaris' | 'shinjuku' | 'nordic' | 'arena';
export type WeatherId = 'clear' | 'dusk' | 'rain' | 'snow';
export type CarId = 'valkyrie' | 'monza' | 'kuroha' | 'apexx';
export type SpoilerStyle = 'none' | 'lip' | 'gt' | 'swan';
export type PaintFinish = 'metallic' | 'matte' | 'chrome' | 'pearl';
export type RimStyle = 'split' | 'mesh' | 'turbo';
export type LiveryStyle = 'clean' | 'center' | 'apex';
export type CameraMode = 'chase' | 'far' | 'hood' | 'orbit';
export type GameMode = 'quick' | 'career' | 'tournament' | 'multiplayer' | 'battle' | 'team_battle';
export type RoomMode = 'race' | 'battle' | 'team_battle';
export type TeamId = 'red' | 'blue' | 'ffa';
export type WeaponKind = 'gun' | 'rocket' | 'ram';
export type GameScreen =
  | 'title'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'garage'
  | 'career'
  | 'multiplayer'
  | 'rankings'
  | 'profile'
  | 'settings';

export type AccentThemeId = 'amber' | 'red' | 'cyan' | 'emerald';
export type SpeedUnit = 'KM/H' | 'MPH';
export type TouchControlMode = 'auto' | 'on' | 'off';
export type GraphicsQuality = 'performance' | 'balanced' | 'cinematic';
export type PlateStyle = 'dark' | 'white' | 'gold' | 'electric';
export type UnderglowColor = 'off' | 'amber' | 'red' | 'cyan' | 'emerald' | 'purple';
export type RideHeight = 'standard' | 'lowered' | 'slammed';

export type LanguageId = 'en' | 'hi';

export interface GameSettings {
  accentTheme: AccentThemeId;
  speedUnit: SpeedUnit;
  steeringSensitivity: number; // 0.6..1.5
  touchControls: TouchControlMode;
  showMinimap: boolean;
  graphicsQuality: GraphicsQuality;
  weatherEffects: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  defaultCamera: CameraMode;
  raceLaps: number; // 1..5
  raceOpponents: number; // 0..5
  raceAiSkill: number; // 0.72..1.04
  plateText: string;
  autoAccelerate: boolean;
  touchDragDrive: boolean;
  tiltSteering: boolean;
  serverUrl: string;
  language: LanguageId;
}

export type PlatformKind = 'PC' | 'Mobile';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CarStats {
  topSpeed: number; // km/h
  accel: number; // m/s^2 base
  handling: number; // steering responsiveness 0.7..1.25
  braking: number; // deceleration multiplier
  grip: number; // base lateral grip 0.8..1.25
  driftFactor: number; // slip retention
  turboPsiMax?: number; // peak boost pressure (PSI)
  nitroPower?: number; // extra nitro accel (m/s^2)
  nitroDrainMult?: number; // drain multiplier (lower lasts longer)
  nitroRegenMult?: number; // recharge multiplier
  nitroTopSpeedMult?: number; // peak speed multiplier while boosting
}

export interface CarSpec {
  id: CarId;
  name: string;
  classLabel: string;
  price: number;
  isNew?: boolean;
  description: string;
  bodyStyle: 'gt' | 'track' | 'coupe' | 'proto';
  dimensions: { length: number; width: number; height: number; wheelbase: number };
  stats: CarStats;
  displayRatings: { speed: number; accel: number; grip: number; nitro: number };
}

export interface CarCustomization {
  color: string;
  accentColor: string;
  caliperColor: string;
  finish: PaintFinish;
  spoiler: SpoilerStyle;
  rims: RimStyle;
  livery: LiveryStyle;
  tint: number; // 0..1
  plateStyle: PlateStyle;
  underglow: UnderglowColor;
  rideHeight: RideHeight;
}

export interface UpgradeLevels {
  engine: number; // 0..5
  turbo: number; // 0..5
  tires: number; // 0..5
  brakes: number; // 0..5
  ecu?: number; // 0..5 (advanced aero/ECU tune)
  nitroCore?: number; // 0..5 (advanced nitro & turbo boost core)
  armor: number; // 0..5
  weapons: number; // 0..5
  rockets: number; // 0..5
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  region: string;
  lengthLabel: string;
  defaultWeather: WeatherId;
  defaultLaps: number;
  roadWidth: number;
  theme: 'coast' | 'city' | 'alpine' | 'arena';
  isArena?: boolean;
  isNew?: boolean;
  description: string;
  controlPoints: Vec3[];
}

export interface WeatherSpec {
  id: WeatherId;
  name: string;
  gripMultiplier: number;
  brakingMultiplier: number;
  dragMultiplier: number;
  wetness: number; // 0..1 road sheen
  fogDensity: number;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  particles: 'none' | 'dust' | 'rain' | 'snow';
  headlights: boolean;
}

export interface CareerEvent {
  id: string;
  stage: number;
  title: string;
  series: string;
  trackId: TrackId;
  weatherId: WeatherId;
  laps: number;
  opponents: number;
  aiSkill: number; // 0.72..1.05
  rewardCredits: number;
  rewardXp: number;
  targetPosition: number; // 1, 2, or 3
}

export interface TournamentSpec {
  id: string;
  title: string;
  trackId: TrackId;
  weatherId: WeatherId;
  laps: number;
  prizePool: number;
  endsInLabel: string;
  participants: number;
  entryRequirement: string;
}

export interface ContentUpdateItem {
  id: string;
  tag: string;
  title: string;
  summary: string;
  dateLabel: string;
}

export interface PlayerProfile {
  saveCode: string;
  driverName: string;
  platform: PlatformKind;
  credits: number;
  xp: number;
  level: number;
  selectedCar: CarId;
  ownedCars: CarId[];
  customizations: Record<CarId, CarCustomization>;
  upgrades: Record<CarId, UpgradeLevels>;
  careerCompleted: string[]; // event IDs
  careerBestPos: Record<string, number>;
  bestLapByTrack: Partial<Record<TrackId, number>>;
  totalRaces: number;
  totalWins: number;
  totalDistanceKm: number;
  highestSpeedKmh: number;
  muted: boolean;
  settings: GameSettings;
  updatedAt: number;
}

export interface LeaderboardEntry {
  id: string;
  driverName: string;
  carId: CarId;
  trackId: TrackId;
  weatherId: WeatherId;
  bestLapMs: number;
  totalTimeMs: number;
  platform: PlatformKind;
  tournamentId?: string;
  recordedAt: number;
}

export interface KillFeedEntry {
  id: string;
  attacker: string;
  victim: string;
  weapon: WeaponKind;
  attackerTeam: TeamId;
  ts: number;
}

export interface RaceConfig {
  mode: GameMode;
  trackId: TrackId;
  weatherId: WeatherId;
  laps: number;
  opponents: number;
  aiSkill: number;
  careerEventId?: string;
  tournamentId?: string;
  roomId?: string;
  roomMode?: RoomMode;
  team?: TeamId;
  isOfflineBattle?: boolean;
}

export interface RaceResult {
  position: number;
  totalRacers: number;
  totalTimeMs: number;
  bestLapMs: number;
  topSpeedKmh: number;
  driftScore: number;
  creditsEarned: number;
  xpEarned: number;
  isNewBestLap: boolean;
  careerTargetMet?: boolean;
  mode: GameMode;
  trackId: TrackId;
  weatherId: WeatherId;
  careerEventId?: string;
  tournamentId?: string;
  kills?: number;
  deaths?: number;
  redScore?: number;
  blueScore?: number;
  playerTeam?: TeamId;
  battleWinner?: string;
  standings: Array<{
    id: string;
    name: string;
    carId: CarId;
    isPlayer: boolean;
    isRemote?: boolean;
    team?: TeamId;
    kills?: number;
    deaths?: number;
    finishTimeMs: number;
    gapMs: number;
  }>;
}

export interface HudSnapshot {
  speedKmh: number;
  rpmRatio: number; // 0..1
  gear: number; // -1 R, 0 N, 1..7
  nitro: number; // 0..100
  nitroActive: boolean;
  turboPsi: number; // current turbo boost pressure (PSI)
  turboPsiMax: number; // max turbo boost pressure (PSI)
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  driftScore: number;
  driftCombo: number;
  wrongWay: boolean;
  countdown: number; // >0 counting down, 0 racing
  weatherName: string;
  gripPct: number;
  slipAngleDeg: number;
  offTrack: boolean;
  cameraMode: CameraMode;
  muted: boolean;
  gapLabel: string;
  carProgress: Array<{
    id: string;
    x: number;
    z: number;
    heading: number;
    isPlayer: boolean;
    isRemote?: boolean;
    team?: TeamId;
    color: string;
  }>;
  isBattle: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  rockets: number;
  maxRockets: number;
  kills: number;
  deaths: number;
  respawnTimer: number;
  gunCooldownRatio: number;
  rocketCooldownRatio: number;
  ramCooldownRatio: number;
  redScore: number;
  blueScore: number;
  playerTeam: TeamId;
  killFeed: KillFeedEntry[];
  damageFlash: number;
}

export interface MpPlayerInfo {
  id: string;
  name: string;
  carId: CarId;
  color: string;
  platform: PlatformKind;
  ready: boolean;
  pingMs: number;
  isHost: boolean;
  team: TeamId;
  hp: number;
  kills: number;
  deaths: number;
}

export interface MpRoomSummary {
  id: string;
  teamCode: string;
  name: string;
  trackId: TrackId;
  weatherId: WeatherId;
  laps: number;
  mode: RoomMode;
  status: 'waiting' | 'racing';
  playerCount: number;
  maxPlayers: number;
  redScore: number;
  blueScore: number;
}

export interface MpRoomState extends MpRoomSummary {
  hostId: string;
  players: MpPlayerInfo[];
}

export interface MpRemoteCarState {
  id: string;
  name: string;
  carId: CarId;
  color: string;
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
  ts: number;
  team?: TeamId;
  hp?: number;
  kills?: number;
}

export interface MpCombatFirePacket {
  senderId: string;
  senderName: string;
  weapon: WeaponKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  team: TeamId;
}

export interface MpCombatHitResult {
  attackerId: string;
  attackerName: string;
  targetId: string;
  targetName: string;
  weapon: WeaponKind;
  damage: number;
  targetHp: number;
  ko: boolean;
  redScore: number;
  blueScore: number;
  attackerTeam: TeamId;
}

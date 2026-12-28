import type { LanguageId } from './types';

export type I18nKey =
  | 'race_now'
  | 'battle_arena'
  | 'garage'
  | 'career'
  | 'multiplayer'
  | 'rankings'
  | 'settings'
  | 'profile'
  | 'back'
  | 'showroom'
  | 'paint_aero'
  | 'performance'
  | 'engine_upgrades'
  | 'combat_upgrades'
  | 'armor_plating'
  | 'weapon_core'
  | 'rocket_rack'
  | 'ecu_tune'
  | 'nitro_core'
  | 'upgrade_btn'
  | 'maxed'
  | 'buy_car'
  | 'select_car'
  | 'equipped'
  | 'audio_mixer'
  | 'master_vol'
  | 'music_vol'
  | 'sfx_vol'
  | 'tilt_steering'
  | 'tilt_hint'
  | 'touch_drag_drive'
  | 'touch_drag_hint'
  | 'touch_drag_hud_hint'
  | 'language'
  | 'server_url'
  | 'server_url_hint'
  | 'save_connect'
  | 'connected'
  | 'offline_mode'
  | 'team_code'
  | 'join_team'
  | 'create_room'
  | 'team_battle'
  | 'ffa_battle'
  | 'start_arena_battle'
  | 'weather'
  | 'circuit'
  | 'controls'
  | 'open_yard_badge'
  | 'pause'
  | 'resume'
  | 'restart'
  | 'quit_menu';

const EN: Record<I18nKey, string> = {
  race_now: 'RACE NOW',
  battle_arena: 'BATTLE',
  garage: 'Garage',
  career: 'Career',
  multiplayer: 'Multiplayer',
  rankings: 'Rankings',
  settings: 'Settings',
  profile: 'Profile',
  back: 'Back',
  showroom: 'Showroom',
  paint_aero: 'Paint & Aero',
  performance: 'Performance',
  engine_upgrades: 'Turbo Engine & Advanced Tuning',
  combat_upgrades: 'Combat & Armor',
  armor_plating: 'Armored Plating',
  weapon_core: 'Weapon Core',
  rocket_rack: 'Rocket Rack',
  ecu_tune: 'ECU Tune',
  nitro_core: 'Nitro Core',
  upgrade_btn: 'Upgrade',
  maxed: 'MAX',
  buy_car: 'Buy',
  select_car: 'Select',
  equipped: 'Equipped',
  audio_mixer: 'Audio Mixer',
  master_vol: 'Master Volume',
  music_vol: 'Music Volume',
  sfx_vol: 'Engine & SFX',
  tilt_steering: 'Tilt / Gyro Steering',
  tilt_hint: 'Steer by tilting your phone left or right',
  touch_drag_drive: 'Touch Drag Drive (Buttons + Touch)',
  touch_drag_hint: 'Drag anywhere on screen to control speed, left & right alongside buttons',
  touch_drag_hud_hint: 'Drag screen: Speed · Left · Right',
  language: 'Language',
  server_url: 'Live Server URL (APK)',
  server_url_hint: 'Set hosted server URL for online multiplayer & cloud save in APK',
  save_connect: 'Connect',
  connected: 'Online',
  offline_mode: 'Offline / Local',
  team_code: 'Team Code',
  join_team: 'Join Team',
  create_room: 'Create Room',
  team_battle: 'Team Battle',
  ffa_battle: 'Free-For-All',
  start_arena_battle: 'Vortex Yard Battle',
  weather: 'Weather',
  circuit: 'Track',
  controls: 'Controls',
  open_yard_badge: 'OPEN ARENA',
  pause: 'Paused',
  resume: 'Resume',
  restart: 'Restart',
  quit_menu: 'Main Menu',
};

const HI: Record<I18nKey, string> = {
  race_now: 'ABHI RACE',
  battle_arena: 'LADAI MODE',
  garage: 'Garage',
  career: 'Career',
  multiplayer: 'Multiplayer',
  rankings: 'Rankings',
  settings: 'Settings',
  profile: 'Profile',
  back: 'Wapas',
  showroom: 'Gaadiyan',
  paint_aero: 'Look & Mods',
  performance: 'Upgrades',
  engine_upgrades: 'Turbo Engine & Advance Upgrades',
  combat_upgrades: 'Hathiyar & Armor',
  armor_plating: 'Armor Plating',
  weapon_core: 'Gun Power',
  rocket_rack: 'Rocket Rack',
  ecu_tune: 'ECU Tune',
  nitro_core: 'Nitro Core',
  upgrade_btn: 'Lagao',
  maxed: 'FULL',
  buy_car: 'Khareedo',
  select_car: 'Chuno',
  equipped: 'Selected',
  audio_mixer: 'Sound Mixer',
  master_vol: 'Total Awaaz',
  music_vol: 'Music Awaaz',
  sfx_vol: 'Engine & SFX',
  tilt_steering: 'Tilt / Gyro Steering',
  tilt_hint: 'Phone ko mod kar gaadi chalao',
  touch_drag_drive: 'Touch Drag Control (Button + Touch)',
  touch_drag_hint: 'Screen par finger drag karke speed, left aur right control karo (buttons bhi chalenge)',
  touch_drag_hud_hint: 'Screen drag: Speed · Left · Right',
  language: 'Bhasha',
  server_url: 'Live Server URL (APK)',
  server_url_hint: 'APK me online khelne ke liye hosted server link daalo',
  save_connect: 'Jodo',
  connected: 'Online',
  offline_mode: 'Offline',
  team_code: 'Team Code',
  join_team: 'Team Se Judo',
  create_room: 'Naya Room',
  team_battle: 'Team Ladai',
  ffa_battle: 'Sabse Ladai',
  start_arena_battle: 'Vortex Yard Arena',
  weather: 'Mausam',
  circuit: 'Track',
  controls: 'Controls',
  open_yard_badge: 'OPEN ARENA',
  pause: 'Ruka Hai',
  resume: 'Chalu Karo',
  restart: 'Phir Se',
  quit_menu: 'Home Menu',
};

export function t(lang: LanguageId | undefined, key: I18nKey): string {
  return lang === 'hi' ? HI[key] : EN[key];
}

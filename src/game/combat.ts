import type { TeamId, UpgradeLevels, WeaponKind } from './types';

export interface CombatInput {
  fire: boolean;
  rocket: boolean;
  ram: boolean;
}

export interface WeaponSpec {
  id: WeaponKind;
  damage: number;
  cooldownSec: number;
  speed: number;
  lifeSec: number;
  hitRadius: number;
  blastRadius: number;
}

export const WEAPON_SPECS: Record<WeaponKind, WeaponSpec> = {
  gun: {
    id: 'gun',
    damage: 14,
    cooldownSec: 0.16,
    speed: 148,
    lifeSec: 1.4,
    hitRadius: 2.9,
    blastRadius: 0,
  },
  rocket: {
    id: 'rocket',
    damage: 46,
    cooldownSec: 1.35,
    speed: 98,
    lifeSec: 2.5,
    hitRadius: 3.4,
    blastRadius: 8.5,
  },
  ram: {
    id: 'ram',
    damage: 34,
    cooldownSec: 2.8,
    speed: 0,
    lifeSec: 0.28,
    hitRadius: 6.2,
    blastRadius: 6.2,
  },
};

export const BATTLE_MAX_HP = 100;
export const BATTLE_MAX_SHIELD = 50;
export const BATTLE_MAX_ROCKETS = 6;
export const BATTLE_RESPAWN_SEC = 2.6;
export const BATTLE_TARGET_KILLS = 10;

export interface CombatUpgradeEffects {
  maxHp: number;
  maxShield: number;
  startShield: number;
  maxRockets: number;
  startRockets: number;
  gunDamage: number;
  rocketDamage: number;
  ramDamage: number;
  gunCooldownSec: number;
}

export function getCombatUpgradesEffect(upgrades?: Partial<UpgradeLevels>): CombatUpgradeEffects {
  const armor = Math.max(0, Math.min(5, Math.floor(upgrades?.armor ?? 0)));
  const weapons = Math.max(0, Math.min(5, Math.floor(upgrades?.weapons ?? 0)));
  const rockets = Math.max(0, Math.min(5, Math.floor(upgrades?.rockets ?? 0)));
  return {
    maxHp: BATTLE_MAX_HP + armor * 25,
    maxShield: BATTLE_MAX_SHIELD + armor * 15,
    startShield: 20 + armor * 15,
    maxRockets: BATTLE_MAX_ROCKETS + rockets * 2,
    startRockets: 4 + rockets * 2,
    gunDamage: Math.round(WEAPON_SPECS.gun.damage * (1 + weapons * 0.22)),
    rocketDamage: Math.round(WEAPON_SPECS.rocket.damage * (1 + rockets * 0.16 + weapons * 0.1)),
    ramDamage: Math.round(WEAPON_SPECS.ram.damage * (1 + armor * 0.18)),
    gunCooldownSec: Math.max(0.11, WEAPON_SPECS.gun.cooldownSec - weapons * 0.015),
  };
}

export interface ProjectileData {
  id: string;
  ownerId: string;
  ownerName: string;
  team: TeamId;
  weapon: 'gun' | 'rocket';
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  damage?: number;
  isRemote?: boolean;
}

export interface CombatStats {
  hp: number;
  shield: number;
  rockets: number;
  kills: number;
  deaths: number;
  respawnTimer: number;
  gunCooldown: number;
  rocketCooldown: number;
  ramCooldown: number;
  team: TeamId;
}

export function createInitialCombatStats(team: TeamId = 'ffa', upgrades?: Partial<UpgradeLevels>): CombatStats {
  const fx = getCombatUpgradesEffect(upgrades);
  return {
    hp: fx.maxHp,
    shield: fx.startShield,
    rockets: fx.startRockets,
    kills: 0,
    deaths: 0,
    respawnTimer: 0,
    gunCooldown: 0,
    rocketCooldown: 0,
    ramCooldown: 0,
    team,
  };
}

/**
 * Normalizes a user-typed team code (strips spaces/dashes, uppercase).
 */
export function normalizeTeamCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/**
 * Determines whether attacker can hurt target under current mode & team rules.
 */
export function canDamageTarget(
  attackerId: string,
  targetId: string,
  attackerTeam: TeamId,
  targetTeam: TeamId,
  isTeamBattle: boolean
): boolean {
  if (attackerId === targetId) return false;
  if (isTeamBattle && attackerTeam !== 'ffa' && attackerTeam === targetTeam) {
    return false;
  }
  return true;
}

/**
 * Applies damage to shield first, then HP. Returns updated hp/shield and whether a KO occurred.
 */
export function applyCombatDamage(
  stats: { hp: number; shield: number },
  rawDamage: number
): { hp: number; shield: number; dealt: number; ko: boolean } {
  const dmg = Math.max(0, Math.round(rawDamage));
  if (stats.hp <= 0 || dmg === 0) {
    return { hp: stats.hp, shield: stats.shield, dealt: 0, ko: false };
  }
  const absorbed = Math.min(stats.shield, dmg);
  const nextShield = stats.shield - absorbed;
  const remaining = dmg - absorbed;
  const nextHp = Math.max(0, stats.hp - remaining);
  return {
    hp: nextHp,
    shield: nextShield,
    dealt: dmg,
    ko: nextHp === 0,
  };
}

/**
 * Computes projectile spawn position & velocity ahead of a vehicle facing `heading`.
 * Matches `physics.ts` forward vector `fx = -sin(heading), fz = -cos(heading)`.
 */
export function createProjectileSpawn(params: {
  id: string;
  ownerId: string;
  ownerName: string;
  team: TeamId;
  weapon: 'gun' | 'rocket';
  x: number;
  y: number;
  z: number;
  heading: number;
  carrierSpeed: number;
}): ProjectileData {
  const spec = WEAPON_SPECS[params.weapon];
  const fx = -Math.sin(params.heading);
  const fz = -Math.cos(params.heading);
  const totalSpeed = spec.speed + Math.max(0, params.carrierSpeed);
  return {
    id: params.id,
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    team: params.team,
    weapon: params.weapon,
    x: params.x + fx * 3.1,
    y: params.y + 0.92,
    z: params.z + fz * 3.1,
    vx: fx * totalSpeed,
    vz: fz * totalSpeed,
    life: spec.lifeSec,
  };
}

/**
 * Checks 2D horizontal hit distance against target car center.
 */
export function isProjectileHit(
  px: number,
  pz: number,
  tx: number,
  tz: number,
  hitRadius: number
): boolean {
  const dx = px - tx;
  const dz = pz - tz;
  return dx * dx + dz * dz <= hitRadius * hitRadius;
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BATTLE_MAX_HP,
  applyCombatDamage,
  canDamageTarget,
  createInitialCombatStats,
  createProjectileSpawn,
  getCombatUpgradesEffect,
  isProjectileHit,
  normalizeTeamCode,
} from './combat.ts';

describe('combat logic', () => {
  it('normalizes team codes with dashes and lowercase', () => {
    assert.equal(normalizeTeamCode(' dk-48a2 '), 'DK48A2');
    assert.equal(normalizeTeamCode('rm-ff01'), 'RMFF01');
  });

  it('prevents friendly fire in team battle and self-damage always', () => {
    assert.equal(canDamageTarget('p1', 'p1', 'red', 'red', false), false);
    assert.equal(canDamageTarget('p1', 'p2', 'red', 'red', true), false);
    assert.equal(canDamageTarget('p1', 'p2', 'red', 'blue', true), true);
    assert.equal(canDamageTarget('p1', 'p2', 'red', 'red', false), true);
    assert.equal(canDamageTarget('p1', 'p2', 'ffa', 'ffa', true), true);
  });

  it('absorbs damage with shield before HP and flags KO at 0 HP', () => {
    const start = createInitialCombatStats('red');
    assert.equal(start.hp, BATTLE_MAX_HP);
    assert.equal(start.shield, 20);

    const hit1 = applyCombatDamage(start, 35);
    assert.equal(hit1.shield, 0);
    assert.equal(hit1.hp, 85);
    assert.equal(hit1.ko, false);

    const hit2 = applyCombatDamage(hit1, 90);
    assert.equal(hit2.hp, 0);
    assert.equal(hit2.ko, true);

    const hit3 = applyCombatDamage(hit2, 20);
    assert.equal(hit3.dealt, 0);
    assert.equal(hit3.ko, false);
  });

  it('spawns projectiles along car heading vector and detects hit radius', () => {
    const p = createProjectileSpawn({
      id: 'proj-1',
      ownerId: 'p1',
      ownerName: 'DK',
      team: 'red',
      weapon: 'rocket',
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      carrierSpeed: 20,
    });
    assert.ok(p.z < -2.5, 'heading 0 moves along -Z');
    assert.ok(p.vz < -100, 'rocket carries carrier speed forward');
    assert.equal(isProjectileHit(0, -10, 1.5, -10.5, 3.0), true);
    assert.equal(isProjectileHit(0, -10, 6.0, -10.0, 3.0), false);
  });

  it('scales HP, shield, rocket cap, and weapon damage with combat upgrades', () => {
    const base = getCombatUpgradesEffect({ armor: 0, weapons: 0, rockets: 0 });
    const maxed = getCombatUpgradesEffect({ armor: 3, weapons: 3, rockets: 3 });
    assert.equal(base.maxHp, 100);
    assert.equal(maxed.maxHp, 175);
    assert.equal(maxed.maxShield, 95);
    assert.equal(maxed.maxRockets, 12);
    assert.ok(maxed.gunDamage > base.gunDamage);
    assert.ok(maxed.rocketDamage > base.rocketDamage);
    assert.ok(maxed.ramDamage > base.ramDamage);
    assert.ok(maxed.gunCooldownSec < base.gunCooldownSec);
  });
});

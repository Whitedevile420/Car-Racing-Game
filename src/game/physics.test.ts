import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACK_BY_ID,
  WEATHER_BY_ID,
  CAR_BY_ID,
  createDefaultUpgrades,
  getEffectiveCarStats,
} from './catalog';
import {
  ARENA_HALF_SIZE,
  buildSampledTrack,
  createGridCarState,
  stepCarPhysics,
  resolveArenaObstacles,
  resolveCarCollision,
  sampleArenaHeight,
  computeGearAndRpm,
} from './physics';

test('track spline forms a continuous closed loop', () => {
  const spec = TRACK_BY_ID.solaris;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  assert.ok(track.totalLength > 500, 'track should have substantial length');
  const first = track.samples[0];
  const last = track.samples[track.samples.length - 1];
  const gap = Math.hypot(first.x - last.x, first.z - last.z);
  assert.ok(gap < 15, `closing gap too large: ${gap}`);
});

test('acceleration and nitro increase forward velocity', () => {
  const spec = TRACK_BY_ID.solaris;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  const car = createGridCarState(track, 0);
  const stats = CAR_BY_ID.valkyrie.stats;
  const weather = WEATHER_BY_ID.clear;

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, stats, weather, track, 0.016, i * 16, 3);
  }
  const normalSpeed = car.speedKmh;
  assert.ok(normalSpeed > 60, `expected car to accelerate past 60 km/h, got ${normalSpeed}`);

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, stats, weather, track, 0.016, 960 + i * 16, 3);
  }
  assert.ok(car.speedKmh > normalSpeed + 20, 'nitro should significantly boost speed');
  assert.ok(car.nitro < 100, 'nitro should deplete while active');
});

test('rain and snow reduce grip and slow braking compared to clear weather', () => {
  const spec = TRACK_BY_ID.nordic;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  const stats = CAR_BY_ID.monza.stats;

  const dryCar = createGridCarState(track, 0);
  const wetCar = createGridCarState(track, 0);
  dryCar.vx = 0;
  dryCar.vz = -40; // ~144 km/h
  wetCar.vx = 0;
  wetCar.vz = -40;

  for (let i = 0; i < 30; i++) {
    stepCarPhysics(dryCar, { throttle: 0, brake: 1, steer: 0, handbrake: false, nitro: false }, stats, WEATHER_BY_ID.clear, track, 0.016, i * 16, 3);
    stepCarPhysics(wetCar, { throttle: 0, brake: 1, steer: 0, handbrake: false, nitro: false }, stats, WEATHER_BY_ID.snow, track, 0.016, i * 16, 3);
  }
  assert.ok(wetCar.speedKmh > dryCar.speedKmh, 'snow should increase braking distance compared to clear asphalt');
});

test('steering left increases heading counter-clockwise', () => {
  const spec = TRACK_BY_ID.solaris;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  const car = createGridCarState(track, 0);
  const initialHeading = car.heading;
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(car, { throttle: 1, brake: 0, steer: 1, handbrake: false, nitro: false }, CAR_BY_ID.valkyrie.stats, WEATHER_BY_ID.clear, track, 0.016, i * 16, 3);
  }
  assert.ok(car.heading > initialHeading + 0.05, 'steering left (+1) should increase yaw heading');
});

test('barrier keeps car within road corridor bounds', () => {
  const spec = TRACK_BY_ID.solaris;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  const car = createGridCarState(track, 0);
  car.x += 50; // force far off right side
  car.vx = 25;
  stepCarPhysics(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false, nitro: false }, CAR_BY_ID.valkyrie.stats, WEATHER_BY_ID.clear, track, 0.016, 16, 3);
  assert.ok(Math.abs(car.lateralOffset) <= track.roadWidth * 0.5 + 3.25, 'car should be clamped to barrier limit');
});

test('car-to-car collision separates overlapping racers', () => {
  const spec = TRACK_BY_ID.solaris;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 240);
  const a = createGridCarState(track, 0);
  const b = createGridCarState(track, 0);
  b.x = a.x + 1.0;
  b.vx = -8;
  a.vx = 8;
  const impact = resolveCarCollision(a, b, 2.6);
  assert.ok(impact > 0, 'collision should report impact intensity');
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 2.55, 'cars should separate cleanly');
});

test('gear computation climbs across speed band', () => {
  assert.equal(computeGearAndRpm(0, 320).gear, 1);
  assert.ok(computeGearAndRpm(140, 320).gear >= 3);
  assert.equal(computeGearAndRpm(330, 320).gear, 7);
});

test('arena ramp sampling elevates smoothly toward launch lip', () => {
  const flat = sampleArenaHeight(0, 0);
  assert.equal(flat.onRamp, false);
  assert.equal(flat.height, 0);

  // North ramp sits at cx=0, cz=-32, length=16 facing inward toward center (z from -40 low to -24 high)
  const mid = sampleArenaHeight(0, -32);
  const lip = sampleArenaHeight(0, -24.5);
  assert.equal(mid.onRamp, true);
  assert.ok(lip.height > mid.height && mid.height > 1.0, 'height should climb toward launch lip');
});

test('arena obstacles clamp perimeter bounds and push cars out of cover pillars', () => {
  const spec = TRACK_BY_ID.arena;
  const track = buildSampledTrack(spec.controlPoints, spec.roadWidth, 120);
  const car = createGridCarState(track, 0);

  // Test perimeter wall clamp
  car.x = ARENA_HALF_SIZE + 12;
  car.vx = 20;
  resolveArenaObstacles(car, 1.7, ARENA_HALF_SIZE - 2.0);
  assert.ok(car.x <= ARENA_HALF_SIZE - 2.0, 'car should stay inside arena perimeter');
  assert.ok(car.vx < 0, 'wall should bounce outward velocity back inward');

  // Test cover pillar push-out (pillar at -26, -26 with hx=4.5, hz=4.5)
  car.x = -26;
  car.z = -24.5;
  car.vz = -15;
  const impact = resolveArenaObstacles(car, 1.7, ARENA_HALF_SIZE - 2.0);
  assert.ok(impact > 0, 'pillar collision should report impact intensity');
  assert.ok(Math.abs(car.z - -26) >= 4.5 + 1.69, 'car should be pushed clear of pillar');
});

test('Stage 5 turbo engine, ECU, and nitro core upgrades spool PSI and boost speed', () => {
  const track = buildSampledTrack(TRACK_BY_ID.solaris.controlPoints, TRACK_BY_ID.solaris.roadWidth, 120);
  const stockStats = getEffectiveCarStats('valkyrie', createDefaultUpgrades());
  const hyperStats = getEffectiveCarStats('valkyrie', {
    ...createDefaultUpgrades(),
    engine: 5,
    turbo: 5,
    ecu: 5,
    nitroCore: 5,
  });

  assert.ok(hyperStats.topSpeed > stockStats.topSpeed + 120, 'Stage 5 should add huge top speed');
  assert.ok(hyperStats.turboPsiMax > stockStats.turboPsiMax + 20, 'Stage 5 turbo should raise max PSI');
  assert.ok(hyperStats.nitroTopSpeedMult > stockStats.nitroTopSpeedMult + 0.25, 'Nitro core should raise boost speed cap');

  const stockCar = createGridCarState(track, 0);
  const hyperCar = createGridCarState(track, 0);
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(stockCar, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, stockStats, WEATHER_BY_ID.clear, track, 0.016, i * 16, 3);
    stepCarPhysics(hyperCar, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true }, hyperStats, WEATHER_BY_ID.clear, track, 0.016, i * 16, 3);
  }
  assert.ok((hyperCar.turboPsi ?? 0) > (stockCar.turboPsi ?? 0) + 10, 'upgraded car should build much higher live turbo PSI');
  assert.ok(hyperCar.speedKmh > stockCar.speedKmh + 50, 'upgraded turbo car should accelerate noticeably faster');
});

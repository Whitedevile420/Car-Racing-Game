import type { CarStats, Vec3, WeatherSpec } from './types';

export interface TrackSample {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent X
  ty: number;
  tz: number; // unit tangent Z
  rx: number; // unit right X (horizontal)
  rz: number; // unit right Z
  dist: number; // cumulative arc distance from start
}

export interface SampledTrack {
  samples: TrackSample[];
  totalLength: number;
  roadWidth: number;
}

export interface CarPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number; // radians; 0 faces -Z; +left, -right
  steerVisual: number; // -1..1
  speed: number; // signed forward speed (m/s)
  speedKmh: number;
  rpmRatio: number; // 0..1
  gear: number; // -1, 1..7
  nitro: number; // 0..100
  nitroActive: boolean;
  turboPsi?: number; // live turbo boost pressure (PSI)
  braking: boolean;
  drifting: boolean;
  slipAngleDeg: number;
  offTrack: boolean;
  hitWallIntensity: number; // 0..1 edge event
  lap: number;
  checkpointIndex: number;
  trackIndex: number;
  totalProgress: number; // lap + fractional track progress
  trackT: number; // 0..1 along loop
  lateralOffset: number; // signed distance from center (+right, -left)
  wrongWay: boolean;
  driftScore: number;
  driftCombo: number;
  driftActivePoints: number;
  currentLapStartMs: number;
  bestLapMs: number | null;
  topSpeedKmh: number;
  finished: boolean;
  finishTimeMs: number;
}

export interface CarInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
  nitro: boolean;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildSampledTrack(controlPoints: Vec3[], roadWidth: number, totalSamples = 360): SampledTrack {
  const n = controlPoints.length;
  const rawPts: Vec3[] = [];
  for (let i = 0; i < totalSamples; i++) {
    const u = (i / totalSamples) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = controlPoints[(seg - 1 + n) % n];
    const p1 = controlPoints[seg];
    const p2 = controlPoints[(seg + 1) % n];
    const p3 = controlPoints[(seg + 2) % n];
    rawPts.push({
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
      y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
      z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
    });
  }

  const samples: TrackSample[] = [];
  let accum = 0;
  for (let i = 0; i < totalSamples; i++) {
    const curr = rawPts[i];
    const prev = rawPts[(i - 1 + totalSamples) % totalSamples];
    const next = rawPts[(i + 1) % totalSamples];
    if (i > 0) {
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dz = curr.z - prev.z;
      accum += Math.hypot(dx, dy, dz);
    }
    const txRaw = next.x - prev.x;
    const tyRaw = next.y - prev.y;
    const tzRaw = next.z - prev.z;
    const tLen = Math.hypot(txRaw, tyRaw, tzRaw) || 1;
    const tx = txRaw / tLen;
    const ty = tyRaw / tLen;
    const tz = tzRaw / tLen;
    const hLen = Math.hypot(tx, tz) || 1;
    // Right vector = forward x up(0,1,0) = (-tz, 0, tx)
    const rx = -tz / hLen;
    const rz = tx / hLen;
    samples.push({ x: curr.x, y: curr.y, z: curr.z, tx, ty, tz, rx, rz, dist: accum });
  }
  const last = rawPts[totalSamples - 1];
  const first = rawPts[0];
  const closingDist = Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
  return {
    samples,
    totalLength: accum + closingDist,
    roadWidth,
  };
}

export function headingFromTangent(tx: number, tz: number): number {
  // forward = (-sin(h), -cos(h)) => h = atan2(-tx, -tz)
  return Math.atan2(-tx, -tz);
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function findNearestTrackPoint(
  track: SampledTrack,
  x: number,
  z: number,
  hintIndex?: number
): { index: number; distSq: number; lateral: number; sample: TrackSample } {
  const n = track.samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < n) {
    const window = 26;
    for (let d = -window; d <= window; d++) {
      const idx = (hintIndex + d + n) % n;
      const s = track.samples[idx];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq > 900) {
      for (let i = 0; i < n; i++) {
        const s = track.samples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
  }

  const sample = track.samples[bestIdx];
  const lateral = (x - sample.x) * sample.rx + (z - sample.z) * sample.rz;
  return { index: bestIdx, distSq: bestDistSq, lateral, sample };
}

export function createGridCarState(
  track: SampledTrack,
  gridSlot: number,
  lateralSpacing = 3.6,
  rowSpacing = 7.2
): CarPhysicsState {
  const n = track.samples.length;
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const backMeters = 6 + row * rowSpacing;
  const metersPerSample = track.totalLength / n;
  const sampleOffset = Math.round(backMeters / metersPerSample);
  const idx = (n - sampleOffset) % n;
  const s = track.samples[idx];
  const lat = side * lateralSpacing * 0.52;
  const x = s.x + s.rx * lat;
  const z = s.z + s.rz * lat;
  const heading = headingFromTangent(s.tx, s.tz);
  return {
    x,
    y: s.y,
    z,
    vx: 0,
    vz: 0,
    heading,
    steerVisual: 0,
    speed: 0,
    speedKmh: 0,
    rpmRatio: 0.14,
    gear: 1,
    nitro: 100,
    nitroActive: false,
    turboPsi: 0,
    braking: false,
    drifting: false,
    slipAngleDeg: 0,
    offTrack: false,
    hitWallIntensity: 0,
    lap: 1,
    checkpointIndex: 0,
    trackIndex: idx,
    totalProgress: idx > n * 0.5 ? idx / n - 1 : idx / n,
    trackT: idx / n,
    lateralOffset: lat,
    wrongWay: false,
    driftScore: 0,
    driftCombo: 1,
    driftActivePoints: 0,
    currentLapStartMs: 0,
    bestLapMs: null,
    topSpeedKmh: 0,
    finished: false,
    finishTimeMs: 0,
  };
}

export function computeGearAndRpm(speedKmhAbs: number, topSpeedKmh: number): { gear: number; rpmRatio: number } {
  const ratios = [0, 0.2, 0.34, 0.49, 0.64, 0.78, 0.91, 1.08];
  const norm = Math.max(0, speedKmhAbs / Math.max(120, topSpeedKmh));
  if (speedKmhAbs < 3) return { gear: 1, rpmRatio: 0.14 };
  let gear = 1;
  for (let g = 1; g <= 7; g++) {
    if (norm <= ratios[g]) {
      gear = g;
      break;
    }
    gear = 7;
  }
  const low = ratios[gear - 1];
  const high = ratios[gear];
  const span = Math.max(0.08, high - low);
  const rpm = 0.28 + ((norm - low) / span) * 0.69;
  return { gear, rpmRatio: Math.max(0.14, Math.min(0.99, rpm)) };
}

export function stepCarPhysics(
  state: CarPhysicsState,
  input: CarInput,
  stats: CarStats,
  weather: WeatherSpec,
  track: SampledTrack,
  dtRaw: number,
  raceTimeMs: number,
  totalLaps: number
): CarPhysicsState {
  const dt = Math.min(Math.max(dtRaw, 0.0001), 0.05);
  state.hitWallIntensity = 0;

  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  // Decompose velocity into car local forward and lateral components
  let vFwd = state.vx * fwdX + state.vz * fwdZ;
  let vLat = state.vx * rightX + state.vz * rightZ;

  // Turbo boost spool & Nitro core multipliers
  const turboMax = stats.turboPsiMax ?? 12;
  const nitroPower = stats.nitroPower ?? 16.5;
  const nitroDrainMult = stats.nitroDrainMult ?? 1.0;
  const nitroRegenMult = stats.nitroRegenMult ?? 1.0;
  const nitroTopMult = stats.nitroTopSpeedMult ?? 1.2;

  const canNitro = input.nitro && state.nitro > 2 && input.throttle > 0.1 && vFwd > 6;
  state.nitroActive = canNitro;
  if (canNitro) {
    state.nitro = Math.max(0, state.nitro - 28 * nitroDrainMult * dt);
  } else {
    state.nitro = Math.min(100, state.nitro + (state.drifting ? 16 : 6.5) * nitroRegenMult * dt);
  }

  const targetPsi =
    input.throttle > 0.12 && vFwd > 3
      ? turboMax * Math.min(1, 0.25 + state.rpmRatio * 0.72 + (canNitro ? 0.35 : 0))
      : 0;
  const curPsi = state.turboPsi ?? 0;
  const spoolRate = targetPsi > curPsi ? 4.8 : 7.5;
  state.turboPsi = curPsi + (targetPsi - curPsi) * (1 - Math.exp(-spoolRate * dt));
  const turboRatio = turboMax > 0 ? Math.min(1, state.turboPsi / turboMax) : 0;
  const turboSurge = turboRatio * (turboMax * 0.18);

  const maxSpeedMs = (stats.topSpeed / 3.6) * (canNitro ? nitroTopMult : 1.0 + turboRatio * 0.04);
  const halfRoad = track.roadWidth * 0.5;
  const offTrack = Math.abs(state.lateralOffset) > halfRoad + 0.6;
  state.offTrack = offTrack;
  const surfaceGrip = offTrack ? 0.68 : 1.0;
  const surfaceDrag = offTrack ? 2.4 : 1.0;

  // Longitudinal forces (base engine + turbo spool surge + nitro boost)
  const nitroBoost = canNitro ? nitroPower : 0;
  const engineAccel = stats.accel * (1 - Math.max(0, vFwd) / (maxSpeedMs * 1.18)) + turboSurge + nitroBoost;
  if (input.throttle > 0.01) {
    vFwd += input.throttle * engineAccel * Math.max(0.76, weather.gripMultiplier * 0.95) * dt;
  }

  state.braking = input.brake > 0.1 && vFwd > 1.5;
  if (input.brake > 0.01) {
    if (vFwd > 1.2) {
      const decel = 36 * stats.braking * weather.brakingMultiplier * surfaceGrip;
      vFwd = Math.max(0, vFwd - input.brake * decel * dt);
    } else {
      vFwd = Math.max(-18, vFwd - input.brake * 12 * dt);
    }
  }

  if (input.handbrake && Math.abs(vFwd) > 2) {
    vFwd *= Math.exp(-2.1 * dt);
  }

  // Rolling & aero drag
  const drag = 0.0085 * weather.dragMultiplier * surfaceDrag;
  vFwd -= vFwd * Math.abs(vFwd) * drag * dt;
  vFwd *= Math.exp(-(offTrack ? 0.72 : 0.18) * dt);

  // Smooth steering
  const steerTarget = Math.max(-1, Math.min(1, input.steer));
  state.steerVisual += (steerTarget - state.steerVisual) * (1 - Math.exp(-12 * dt));

  const absSpeed = Math.abs(vFwd);
  const speedSteerScale = Math.min(1, absSpeed / 7.5) * (1 - Math.min(0.45, absSpeed / 115));
  const directionSign = vFwd >= -0.4 ? 1 : -1;
  const handbrakeTurnBoost = input.handbrake ? 1.48 : 1.0;
  const turnRate =
    state.steerVisual *
    2.25 *
    stats.handling *
    speedSteerScale *
    handbrakeTurnBoost *
    (0.76 + 0.24 * weather.gripMultiplier);
  state.heading = normalizeAngle(state.heading + turnRate * directionSign * dt);

  // Recompute basis after yaw
  const newFwdX = -Math.sin(state.heading);
  const newFwdZ = -Math.cos(state.heading);
  const newRightX = Math.cos(state.heading);
  const newRightZ = -Math.sin(state.heading);

  // Lateral grip damping (affected by weather, tires, and handbrake)
  const gripPower = input.handbrake
    ? 1.55 * stats.driftFactor
    : 6.4 * stats.grip * weather.gripMultiplier * surfaceGrip;
  vLat *= Math.exp(-gripPower * dt);

  // Reconstruct world velocity
  state.vx = newFwdX * vFwd + newRightX * vLat;
  state.vz = newFwdZ * vFwd + newRightZ * vLat;

  // Clamp absolute speed
  const totalSpeed = Math.hypot(state.vx, state.vz);
  if (totalSpeed > maxSpeedMs) {
    const scale = maxSpeedMs / totalSpeed;
    state.vx *= scale;
    state.vz *= scale;
  }

  // Integrate position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Track projection & barrier collision
  const nearest = findNearestTrackPoint(track, state.x, state.z, state.trackIndex);
  const prevIdx = state.trackIndex;
  const n = track.samples.length;
  state.trackIndex = nearest.index;
  state.y = nearest.sample.y;
  state.lateralOffset = nearest.lateral;
  state.trackT = nearest.index / n;

  const barrierLimit = halfRoad + 3.2;
  if (Math.abs(nearest.lateral) > barrierLimit) {
    const side = Math.sign(nearest.lateral);
    const excess = Math.abs(nearest.lateral) - barrierLimit;
    state.x -= nearest.sample.rx * side * excess;
    state.z -= nearest.sample.rz * side * excess;
    state.lateralOffset = side * barrierLimit;

    // Reflect outward velocity component gently and shed speed
    const vOut = state.vx * nearest.sample.rx * side + state.vz * nearest.sample.rz * side;
    if (vOut > 0) {
      state.vx -= nearest.sample.rx * side * vOut * 1.28;
      state.vz -= nearest.sample.rz * side * vOut * 1.28;
      state.vx *= 0.84;
      state.vz *= 0.84;
      state.hitWallIntensity = Math.min(1, vOut / 18);
    }
  }

  // Speed, RPM, gear, drift slip angle
  const signedFwd = state.vx * newFwdX + state.vz * newFwdZ;
  const latAfter = state.vx * newRightX + state.vz * newRightZ;
  state.speed = signedFwd;
  state.speedKmh = Math.abs(signedFwd) * 3.6;
  if (state.speedKmh > state.topSpeedKmh) {
    state.topSpeedKmh = state.speedKmh;
  }

  const gearData = computeGearAndRpm(state.speedKmh, stats.topSpeed);
  state.gear = signedFwd < -1.5 ? -1 : gearData.gear;
  state.rpmRatio = gearData.rpmRatio;

  const slipRad = Math.atan2(Math.abs(latAfter), Math.max(1.0, Math.abs(signedFwd)));
  state.slipAngleDeg = (slipRad * 180) / Math.PI;
  state.drifting = state.speedKmh > 42 && state.slipAngleDeg > 11 && !offTrack;
  if (state.drifting) {
    const pts = (state.slipAngleDeg * state.speedKmh * dt) * 0.22;
    state.driftActivePoints += pts;
    state.driftCombo = Math.min(5, 1 + Math.floor(state.driftActivePoints / 220));
  } else if (state.driftActivePoints > 0) {
    state.driftScore += Math.round(state.driftActivePoints * state.driftCombo);
    state.driftActivePoints = 0;
    state.driftCombo = 1;
  }

  // Wrong way detection
  const alignDot = newFwdX * nearest.sample.tx + newFwdZ * nearest.sample.tz;
  state.wrongWay = state.speedKmh > 12 && alignDot < -0.25;

  // Checkpoint & lap progression (4 checkpoints around loop)
  const quarter = Math.floor(state.trackT * 4);
  if (quarter === state.checkpointIndex + 1) {
    state.checkpointIndex = quarter;
  }
  const crossedStart = prevIdx > n * 0.8 && nearest.index < n * 0.2;
  if (crossedStart && state.checkpointIndex >= 3 && !state.finished) {
    const lapTimeMs = Math.max(0, raceTimeMs - state.currentLapStartMs);
    if (lapTimeMs > 5000 && (state.bestLapMs === null || lapTimeMs < state.bestLapMs)) {
      state.bestLapMs = lapTimeMs;
    }
    state.currentLapStartMs = raceTimeMs;
    state.checkpointIndex = 0;
    if (state.lap >= totalLaps) {
      state.finished = true;
      state.finishTimeMs = raceTimeMs;
      if (state.driftActivePoints > 0) {
        state.driftScore += Math.round(state.driftActivePoints * state.driftCombo);
        state.driftActivePoints = 0;
      }
    } else {
      state.lap += 1;
    }
  }

  const effectiveT = state.lap === 1 && state.checkpointIndex === 0 && state.trackT > 0.7 ? state.trackT - 1 : state.trackT;
  state.totalProgress = state.finished ? totalLaps + 1 : (state.lap - 1) + effectiveT;

  return state;
}

export function resolveCarCollision(a: CarPhysicsState, b: CarPhysicsState, minDist = 2.6): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= minDist || dist < 0.001) return 0;

  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = (minDist - dist) * 0.5;
  a.x -= nx * overlap;
  a.z -= nz * overlap;
  b.x += nx * overlap;
  b.z += nz * overlap;

  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const relNorm = rvx * nx + rvz * nz;
  if (relNorm < 0) {
    const impulse = -relNorm * 0.62;
    a.vx -= nx * impulse;
    a.vz -= nz * impulse;
    b.vx += nx * impulse;
    b.vz += nz * impulse;
    return Math.min(1, Math.abs(relNorm) / 16);
  }
  return 0;
}

export function computeAiInput(
  ai: CarPhysicsState,
  track: SampledTrack,
  skill: number,
  laneOffset: number
): CarInput {
  const n = track.samples.length;
  const lookAheadSamples = Math.max(8, Math.min(22, Math.round(7 + ai.speed * 0.24)));
  const targetIdx = (ai.trackIndex + lookAheadSamples) % n;
  const farIdx = (ai.trackIndex + lookAheadSamples + 10) % n;
  const tSample = track.samples[targetIdx];
  const fSample = track.samples[farIdx];

  const tx = tSample.x + tSample.rx * laneOffset;
  const tz = tSample.z + tSample.rz * laneOffset;
  const desiredHeading = Math.atan2(-(tx - ai.x), -(tz - ai.z));
  const diff = normalizeAngle(desiredHeading - ai.heading);

  const curveDot = tSample.tx * fSample.tx + tSample.tz * fSample.tz;
  const sharpTurn = curveDot < 0.94;
  const targetSpeedKmh = (sharpTurn ? 155 : 285) * skill;

  let throttle = ai.speedKmh < targetSpeedKmh ? Math.min(1, 0.72 + skill * 0.28) : 0.2;
  let brake = ai.speedKmh > targetSpeedKmh + 22 ? 0.65 : 0;
  if (Math.abs(diff) > 0.55) {
    throttle *= 0.45;
    brake = 0.5;
  }

  return {
    throttle,
    brake,
    steer: Math.max(-1, Math.min(1, diff * 2.1)),
    handbrake: false,
    nitro: !sharpTurn && Math.abs(diff) < 0.14 && ai.nitro > 45 && skill > 0.85,
  };
}

// --- Open GTA-style Combat Arena (Vortex Yard) ---
export const ARENA_HALF_SIZE = 76;

export interface ArenaRamp {
  cx: number;
  cz: number;
  width: number;
  length: number;
  height: number;
  /** Direction ramp climbs toward: 'north' (-Z), 'south' (+Z), 'east' (+X), 'west' (-X) */
  dir: 'north' | 'south' | 'east' | 'west';
}

export interface ArenaPillar {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  height: number;
  kind: 'pillar' | 'container';
  color: string;
}

export const ARENA_RAMPS: ArenaRamp[] = [
  { cx: 0, cz: -32, width: 12, length: 16, height: 3.1, dir: 'south' },
  { cx: 0, cz: 32, width: 12, length: 16, height: 3.1, dir: 'north' },
  { cx: -32, cz: 0, width: 12, length: 16, height: 2.9, dir: 'east' },
  { cx: 32, cz: 0, width: 12, length: 16, height: 2.9, dir: 'west' },
];

export const ARENA_PILLARS: ArenaPillar[] = [
  // 4 reinforced tactical cover blocks
  { cx: -26, cz: -26, hx: 4.5, hz: 4.5, height: 5.2, kind: 'pillar', color: '#334155' },
  { cx: 26, cz: -26, hx: 4.5, hz: 4.5, height: 5.2, kind: 'pillar', color: '#334155' },
  { cx: -26, cz: 26, hx: 4.5, hz: 4.5, height: 5.2, kind: 'pillar', color: '#334155' },
  { cx: 26, cz: 26, hx: 4.5, hz: 4.5, height: 5.2, kind: 'pillar', color: '#334155' },
  // 4 cargo shipping containers around the outer ring
  { cx: -52, cz: -20, hx: 3.4, hz: 8.2, height: 3.6, kind: 'container', color: '#b45309' },
  { cx: 52, cz: 20, hx: 3.4, hz: 8.2, height: 3.6, kind: 'container', color: '#1d4ed8' },
  { cx: 20, cz: -54, hx: 8.2, hz: 3.4, height: 3.6, kind: 'container', color: '#dc2626' },
  { cx: -20, cz: 54, hx: 8.2, hz: 3.4, height: 3.6, kind: 'container', color: '#065f46' },
];

export const ARENA_SPAWNS: Array<{ x: number; z: number; heading: number }> = [
  { x: 0, z: 58, heading: 0 },
  { x: 0, z: -58, heading: Math.PI },
  { x: -58, z: 0, heading: -Math.PI * 0.5 },
  { x: 58, z: 0, heading: Math.PI * 0.5 },
  { x: -46, z: 46, heading: -Math.PI * 0.25 },
  { x: 46, z: -46, heading: Math.PI * 0.75 },
];

/**
 * Returns deck height (Y) at world (x, z) inside Vortex Yard, including stunt ramps.
 */
export function sampleArenaHeight(x: number, z: number): { height: number; onRamp: boolean; slopeVyBoost: number } {
  let maxY = 0;
  let onRamp = false;
  let slopeVyBoost = 0;
  for (const r of ARENA_RAMPS) {
    if (r.dir === 'north' || r.dir === 'south') {
      const halfW = r.width * 0.5;
      const halfL = r.length * 0.5;
      if (Math.abs(x - r.cx) <= halfW && Math.abs(z - r.cz) <= halfL) {
        const t = r.dir === 'north'
          ? (r.cz + halfL - z) / r.length
          : (z - (r.cz - halfL)) / r.length;
        const clamped = Math.max(0, Math.min(1, t));
        const y = clamped * r.height;
        if (y > maxY) {
          maxY = y;
          onRamp = true;
          slopeVyBoost = r.height / r.length;
        }
      }
    } else {
      const halfW = r.width * 0.5;
      const halfL = r.length * 0.5;
      if (Math.abs(z - r.cz) <= halfW && Math.abs(x - r.cx) <= halfL) {
        const t = r.dir === 'west'
          ? (r.cx + halfL - x) / r.length
          : (x - (r.cx - halfL)) / r.length;
        const clamped = Math.max(0, Math.min(1, t));
        const y = clamped * r.height;
        if (y > maxY) {
          maxY = y;
          onRamp = true;
          slopeVyBoost = r.height / r.length;
        }
      }
    }
  }
  return { height: maxY, onRamp, slopeVyBoost };
}

/**
 * Resolves perimeter wall and cover pillar/container collisions inside the open arena.
 * Returns normalized impact intensity (0..1).
 */
export function resolveArenaObstacles(
  state: CarPhysicsState,
  carRadius = 1.65,
  halfBound = ARENA_HALF_SIZE - 1.8
): number {
  let maxImpact = 0;

  // Perimeter jersey walls
  if (state.x > halfBound) {
    state.x = halfBound;
    if (state.vx > 0) {
      maxImpact = Math.max(maxImpact, Math.min(1, state.vx / 22));
      state.vx = -state.vx * 0.35;
      state.vz *= 0.88;
    }
  } else if (state.x < -halfBound) {
    state.x = -halfBound;
    if (state.vx < 0) {
      maxImpact = Math.max(maxImpact, Math.min(1, -state.vx / 22));
      state.vx = -state.vx * 0.35;
      state.vz *= 0.88;
    }
  }

  if (state.z > halfBound) {
    state.z = halfBound;
    if (state.vz > 0) {
      maxImpact = Math.max(maxImpact, Math.min(1, state.vz / 22));
      state.vz = -state.vz * 0.35;
      state.vx *= 0.88;
    }
  } else if (state.z < -halfBound) {
    state.z = -halfBound;
    if (state.vz < 0) {
      maxImpact = Math.max(maxImpact, Math.min(1, -state.vz / 22));
      state.vz = -state.vz * 0.35;
      state.vx *= 0.88;
    }
  }

  // Reinforced cover pillars & shipping containers (AABB push-out)
  for (const p of ARENA_PILLARS) {
    const ex = p.hx + carRadius;
    const ez = p.hz + carRadius;
    const dx = state.x - p.cx;
    const dz = state.z - p.cz;
    if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
      const penX = ex - Math.abs(dx);
      const penZ = ez - Math.abs(dz);
      if (penX < penZ) {
        const sign = dx >= 0 ? 1 : -1;
        state.x = p.cx + sign * ex;
        const vn = state.vx * sign;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, Math.min(1, -vn / 18));
          state.vx -= sign * vn * 1.35;
          state.vz *= 0.86;
        }
      } else {
        const sign = dz >= 0 ? 1 : -1;
        state.z = p.cz + sign * ez;
        const vn = state.vz * sign;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, Math.min(1, -vn / 18));
          state.vz -= sign * vn * 1.35;
          state.vx *= 0.86;
        }
      }
    }
  }

  state.hitWallIntensity = Math.max(state.hitWallIntensity, maxImpact);
  return maxImpact;
}


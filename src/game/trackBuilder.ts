import * as THREE from 'three';
import { ARENA_HALF_SIZE, ARENA_PILLARS, ARENA_RAMPS, type SampledTrack } from './physics';
import type { TrackSpec, WeatherSpec } from './types';
import {
  createAsphaltTextures,
  createBannerTexture,
  createCityFacadeTexture,
  createKerbTexture,
  createStartLineTexture,
  createTerrainTexture,
} from './textures';
import { BRAND_NAME } from './catalog';

export interface BuiltTrack {
  group: THREE.Group;
  asphaltMat: THREE.MeshStandardMaterial;
  gantryLights: THREE.MeshStandardMaterial[]; // 4 countdown lights (3 red + green)
  dispose: () => void;
}

function buildRibbonGeometry(
  track: SampledTrack,
  offsetLeft: number,
  offsetRight: number,
  yOffset: number,
  vScale: number
): THREE.BufferGeometry {
  const n = track.samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n];
    const dist = i === n ? track.totalLength : s.dist;
    const lx = s.x + s.rx * offsetLeft;
    const lz = s.z + s.rz * offsetLeft;
    const rx = s.x + s.rx * offsetRight;
    const rz = s.z + s.rz * offsetRight;
    const y = s.y + yOffset;
    positions.push(lx, y, lz, rx, y, rz);
    const v = dist / vScale;
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Counter-clockwise facing UP (+Y)
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBarrierWall(
  track: SampledTrack,
  lateral: number,
  height: number,
  thickness: number
): THREE.BufferGeometry {
  const n = track.samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sign = lateral >= 0 ? 1 : -1;
  const inner = lateral - sign * (thickness * 0.5);
  const outer = lateral + sign * (thickness * 0.5);

  let baseIdx = 0;
  for (let i = 0; i < n; i++) {
    const s0 = track.samples[i];
    const s1 = track.samples[(i + 1) % n];
    const i0x = s0.x + s0.rx * inner;
    const i0z = s0.z + s0.rz * inner;
    const i1x = s1.x + s1.rx * inner;
    const i1z = s1.z + s1.rz * inner;
    const o0x = s0.x + s0.rx * outer;
    const o0z = s0.z + s0.rz * outer;
    const o1x = s1.x + s1.rx * outer;
    const o1z = s1.z + s1.rz * outer;

    const y0 = s0.y;
    const y1 = s1.y;

    // Inner face
    positions.push(
      i0x, y0, i0z,
      i1x, y1, i1z,
      i0x, y0 + height, i0z,
      i1x, y1 + height, i1z
    );
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    if (sign > 0) {
      indices.push(baseIdx, baseIdx + 2, baseIdx + 1, baseIdx + 1, baseIdx + 2, baseIdx + 3);
    } else {
      indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx + 1, baseIdx + 3, baseIdx + 2);
    }
    baseIdx += 4;

    // Top cap
    positions.push(
      i0x, y0 + height, i0z,
      o0x, y0 + height, o0z,
      i1x, y1 + height, i1z,
      o1x, y1 + height, o1z
    );
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    if (sign > 0) {
      indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx + 1, baseIdx + 3, baseIdx + 2);
    } else {
      indices.push(baseIdx, baseIdx + 2, baseIdx + 1, baseIdx + 1, baseIdx + 2, baseIdx + 3);
    }
    baseIdx += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildArenaWorld(
  spec: TrackSpec,
  weather: WeatherSpec,
  maxAnisotropy: number
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const size = ARENA_HALF_SIZE * 2;

  // 1. Main reinforced asphalt/concrete combat deck
  const asphaltTex = createAsphaltTextures(maxAnisotropy, weather.wetness);
  asphaltTex.map.repeat.set(12, 12);
  asphaltTex.roughnessMap.repeat.set(12, 12);
  asphaltTex.bumpMap.repeat.set(12, 12);
  disposables.push(asphaltTex.map, asphaltTex.roughnessMap, asphaltTex.bumpMap);

  const deckGeo = new THREE.PlaneGeometry(size + 8, size + 8);
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltTex.map,
    roughnessMap: asphaltTex.roughnessMap,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.08,
    roughness: Math.max(0.28, 0.9 - weather.wetness * 0.55),
    metalness: 0.08 + weather.wetness * 0.25,
  });
  const deck = new THREE.Mesh(deckGeo, asphaltMat);
  deck.rotation.x = -Math.PI * 0.5;
  deck.receiveShadow = true;
  group.add(deck);
  disposables.push(deckGeo, asphaltMat);

  // Outer industrial apron ground
  const apronGeo = new THREE.PlaneGeometry(900, 900);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.95, metalness: 0.05 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.y = -0.35;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // Center tactical octagon ring + crosshair lane stripes
  const ringGeo = new THREE.RingGeometry(10.5, 12.2, 8);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });
  const centerRing = new THREE.Mesh(ringGeo, ringMat);
  centerRing.rotation.x = -Math.PI * 0.5;
  centerRing.position.y = 0.04;
  group.add(centerRing);

  const laneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  const laneGeoX = new THREE.PlaneGeometry(size - 24, 2.2);
  const laneGeoZ = new THREE.PlaneGeometry(2.2, size - 24);
  const laneX = new THREE.Mesh(laneGeoX, laneMat);
  laneX.rotation.x = -Math.PI * 0.5;
  laneX.position.y = 0.03;
  const laneZ = new THREE.Mesh(laneGeoZ, laneMat);
  laneZ.rotation.x = -Math.PI * 0.5;
  laneZ.position.y = 0.03;
  group.add(laneX, laneZ);
  disposables.push(ringGeo, ringMat, laneMat, laneGeoX, laneGeoZ);

  // 2. Perimeter jersey walls with amber hazard rail
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.25 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const wallLen = size + 2.4;
  const wallGeoNS = new THREE.BoxGeometry(wallLen, 3.2, 1.8);
  const wallGeoEW = new THREE.BoxGeometry(1.8, 3.2, wallLen);
  const stripeGeoNS = new THREE.BoxGeometry(wallLen - 1, 0.38, 0.16);
  const stripeGeoEW = new THREE.BoxGeometry(0.16, 0.38, wallLen - 1);

  for (const s of [-1, 1]) {
    const wNS = new THREE.Mesh(wallGeoNS, wallMat);
    wNS.position.set(0, 1.6, s * (ARENA_HALF_SIZE + 0.9));
    group.add(wNS);
    const stNS = new THREE.Mesh(stripeGeoNS, stripeMat);
    stNS.position.set(0, 2.55, s * (ARENA_HALF_SIZE - 0.02));
    group.add(stNS);

    const wEW = new THREE.Mesh(wallGeoEW, wallMat);
    wEW.position.set(s * (ARENA_HALF_SIZE + 0.9), 1.6, 0);
    group.add(wEW);
    const stEW = new THREE.Mesh(stripeGeoEW, stripeMat);
    stEW.position.set(s * (ARENA_HALF_SIZE - 0.02), 2.55, 0);
    group.add(stEW);
  }
  disposables.push(wallMat, stripeMat, wallGeoNS, wallGeoEW, stripeGeoNS, stripeGeoEW);

  // 3. 4 Stunt Ramps matching ARENA_RAMPS exactly
  const rampBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58, metalness: 0.32 });
  const rampLipMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });

  for (const r of ARENA_RAMPS) {
    // Build triangular wedge climbing along local -Z from z = +length/2 (y=0) to z = -length/2 (y=height)
    const shape = new THREE.Shape();
    shape.moveTo(-r.length * 0.5, 0);
    shape.lineTo(r.length * 0.5, 0);
    shape.lineTo(r.length * 0.5, r.height);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
    extrudeGeo.translate(0, 0, -r.width * 0.5);
    const rampMesh = new THREE.Mesh(extrudeGeo, rampBodyMat);
    rampMesh.position.set(r.cx, 0, r.cz);
    // Align local +X (high end) with ramp.dir
    if (r.dir === 'east') rampMesh.rotation.y = 0;
    else if (r.dir === 'west') rampMesh.rotation.y = Math.PI;
    else if (r.dir === 'north') rampMesh.rotation.y = Math.PI * 0.5;
    else if (r.dir === 'south') rampMesh.rotation.y = -Math.PI * 0.5;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);

    // Glowing yellow launch chevron strip at lip
    const lipGeo = new THREE.BoxGeometry(0.45, 0.24, r.width - 0.6);
    const lip = new THREE.Mesh(lipGeo, rampLipMat);
    lip.position.set(r.length * 0.5 - 0.25, r.height - 0.04, 0);
    rampMesh.add(lip);
    disposables.push(extrudeGeo, lipGeo);
  }
  disposables.push(rampBodyMat, rampLipMat);

  // 4. Reinforced Cover Pillars & Shipping Containers matching ARENA_PILLARS
  const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.4 });
  for (const p of ARENA_PILLARS) {
    const mat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: p.kind === 'container' ? 0.5 : 0.72,
      metalness: p.kind === 'container' ? 0.45 : 0.18,
    });
    const boxGeo = new THREE.BoxGeometry(p.hx * 2, p.height, p.hz * 2);
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.position.set(p.cx, p.height * 0.5, p.cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const trimGeo = new THREE.BoxGeometry(p.hx * 2 + 0.14, 0.34, p.hz * 2 + 0.14);
    const trim = new THREE.Mesh(trimGeo, p.kind === 'pillar' ? stripeMat : capMat);
    trim.position.set(p.cx, p.kind === 'pillar' ? 1.25 : p.height - 0.17, p.cz);
    group.add(trim);
    disposables.push(mat, boxGeo, trimGeo);
  }
  disposables.push(capMat);

  // 5. Overhead stadium gantry with DK ENTERPRISESS · CODER DK banner & countdown lights
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(0, 0, -ARENA_HALF_SIZE + 2.5);
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.72, roughness: 0.34 });
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(42, 3.2, 1.8), trussMat);
  crossbar.position.set(0, 12.2, 0);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.5, 1.4), trussMat);
  postL.position.set(-20.2, 6.75, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13.5, 1.4), trussMat);
  postR.position.set(20.2, 6.75, 0);
  gantryGroup.add(crossbar, postL, postR);

  const bannerTex = createBannerTexture(
    BRAND_NAME,
    `${spec.name.toUpperCase()}  ·  COMBAT ARENA`,
    '#0b0f17',
    '#f59e0b'
  );
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.35,
    emissive: 0x1f2430,
    emissiveIntensity: 0.45,
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(38, 3.0), bannerMat);
  banner.position.set(0, 12.2, 0.95);
  gantryGroup.add(banner);
  disposables.push(trussMat, bannerTex, bannerMat);

  const gantryLights: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      emissive: i === 3 ? 0x22c55e : 0xef4444,
      emissiveIntensity: 0.05,
      roughness: 0.2,
    });
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), lMat);
    pod.position.set(-3 + i * 2, 9.6, 1.0);
    gantryGroup.add(pod);
    gantryLights.push(lMat);
    disposables.push(lMat);
  }
  group.add(gantryGroup);

  // 6. Four bright corner stadium floodlight towers (super cheap draw calls)
  const towerGeo = new THREE.BoxGeometry(1.2, 22, 1.2);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const lampHeadGeo = new THREE.BoxGeometry(5.5, 1.8, 0.8);
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef3c7,
    emissiveIntensity: weather.headlights ? 2.2 : 1.1,
  });
  const corners = [
    [-ARENA_HALF_SIZE - 4, -ARENA_HALF_SIZE - 4],
    [ARENA_HALF_SIZE + 4, -ARENA_HALF_SIZE - 4],
    [-ARENA_HALF_SIZE - 4, ARENA_HALF_SIZE + 4],
    [ARENA_HALF_SIZE + 4, ARENA_HALF_SIZE + 4],
  ];
  for (const [cx, cz] of corners) {
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.set(cx, 11, cz);
    const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
    head.position.set(0, 10.6, 0);
    head.lookAt(0, 0, 0);
    tower.add(head);
    group.add(tower);
  }
  disposables.push(towerGeo, towerMat, lampHeadGeo, lampHeadMat);

  // 7. Distant industrial silhouette skyline ring (1 InstancedMesh = 1 draw call!)
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.35 });
  const bCount = 24;
  const skyline = new THREE.InstancedMesh(bGeo, bMat, bCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bCount; i++) {
    const a = (i / bCount) * Math.PI * 2;
    const rad = 145 + (i % 3) * 28;
    const h = 18 + (i % 5) * 11;
    dummy.position.set(Math.cos(a) * rad, h * 0.5 - 0.5, Math.sin(a) * rad);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(16 + (i % 4) * 6, h, 14 + (i % 3) * 6);
    dummy.updateMatrix();
    skyline.setMatrixAt(i, dummy.matrix);
  }
  skyline.instanceMatrix.needsUpdate = true;
  skyline.computeBoundingSphere();
  group.add(skyline);
  disposables.push(bGeo, bMat);

  return {
    group,
    asphaltMat,
    gantryLights,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildTrackWorld(
  spec: TrackSpec,
  sampled: SampledTrack,
  weather: WeatherSpec,
  maxAnisotropy: number
): BuiltTrack {
  if (spec.theme === 'arena' || spec.isArena) {
    return buildArenaWorld(spec, weather, maxAnisotropy);
  }
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const halfW = spec.roadWidth * 0.5;

  // 1. Road asphalt ribbon
  const asphaltTex = createAsphaltTextures(maxAnisotropy, weather.wetness);
  disposables.push(asphaltTex.map, asphaltTex.roughnessMap, asphaltTex.bumpMap);
  const asphaltGeo = buildRibbonGeometry(sampled, -halfW, halfW, 0.08, 16);
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltTex.map,
    roughnessMap: asphaltTex.roughnessMap,
    bumpMap: asphaltTex.bumpMap,
    bumpScale: 0.08,
    roughness: Math.max(0.22, 0.92 - weather.wetness * 0.65),
    metalness: 0.08 + weather.wetness * 0.35,
  });
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.receiveShadow = true;
  group.add(asphaltMesh);
  disposables.push(asphaltGeo, asphaltMat);

  // 2. Shoulder runoff verges
  const vergeGeoL = buildRibbonGeometry(sampled, -halfW - 4.4, -halfW, 0.03, 18);
  const vergeGeoR = buildRibbonGeometry(sampled, halfW, halfW + 4.4, 0.03, 18);
  const vergeMat = new THREE.MeshStandardMaterial({
    color: spec.theme === 'alpine' ? 0xcfd9e5 : spec.theme === 'city' ? 0x334155 : 0x7c725e,
    roughness: 0.94,
    metalness: 0.02,
  });
  const vergeL = new THREE.Mesh(vergeGeoL, vergeMat);
  const vergeR = new THREE.Mesh(vergeGeoR, vergeMat);
  vergeL.receiveShadow = true;
  vergeR.receiveShadow = true;
  group.add(vergeL, vergeR);
  disposables.push(vergeGeoL, vergeGeoR, vergeMat);

  // 3. Apex kerbs
  const kerbTex = createKerbTexture(spec.theme, maxAnisotropy);
  const kerbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: kerbTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const kerbGeoL = buildRibbonGeometry(sampled, -halfW - 0.95, -halfW + 0.05, 0.12, 8);
  const kerbGeoR = buildRibbonGeometry(sampled, halfW - 0.05, halfW + 0.95, 0.12, 8);
  const kerbL = new THREE.Mesh(kerbGeoL, kerbMat);
  const kerbR = new THREE.Mesh(kerbGeoR, kerbMat);
  group.add(kerbL, kerbR);
  disposables.push(kerbTex, kerbMat, kerbGeoL, kerbGeoR);

  // 4. Steel/concrete barriers
  const barrierMat = new THREE.MeshStandardMaterial({
    color: spec.theme === 'city' ? 0x475569 : 0xcbd5e1,
    roughness: 0.52,
    metalness: 0.42,
  });
  const barrierGeoL = buildBarrierWall(sampled, -halfW - 3.6, 1.05, 0.55);
  const barrierGeoR = buildBarrierWall(sampled, halfW + 3.6, 1.05, 0.55);
  const barrierL = new THREE.Mesh(barrierGeoL, barrierMat);
  const barrierR = new THREE.Mesh(barrierGeoR, barrierMat);
  barrierL.castShadow = true;
  barrierR.castShadow = true;
  barrierL.receiveShadow = true;
  barrierR.receiveShadow = true;
  group.add(barrierL, barrierR);
  disposables.push(barrierMat, barrierGeoL, barrierGeoR);

  // 5. Base ground terrain plane + theme water/horizon plane
  const terrainTex = createTerrainTexture(spec.theme, maxAnisotropy);
  const terrainGeo = new THREE.PlaneGeometry(1800, 1800);
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terrainTex,
    roughness: spec.theme === 'city' ? 0.58 : 0.92,
    metalness: spec.theme === 'city' ? 0.25 : 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.rotation.x = -Math.PI * 0.5;
  terrain.position.y = -0.35;
  terrain.receiveShadow = true;
  group.add(terrain);
  disposables.push(terrainTex, terrainGeo, terrainMat);

  if (spec.theme === 'coast') {
    const seaGeo = new THREE.PlaneGeometry(2400, 2400);
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.14,
      metalness: 0.65,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI * 0.5;
    sea.position.set(-480, -0.22, -40);
    group.add(sea);
    disposables.push(seaGeo, seaMat);
  }

  // 6. Start/Finish checkered line & starting gantry arch with countdown lights
  const s0 = sampled.samples[0];
  const startHeading = Math.atan2(-s0.tx, -s0.tz);
  const startTex = createStartLineTexture();
  const startMat = new THREE.MeshStandardMaterial({
    map: startTex,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(spec.roadWidth - 0.6, 3.8), startMat);
  startLine.rotation.x = -Math.PI * 0.5;
  startLine.rotation.z = startHeading;
  startLine.position.set(s0.x, s0.y + 0.11, s0.z);
  group.add(startLine);
  disposables.push(startTex, startMat);

  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(s0.x, s0.y, s0.z);
  gantryGroup.rotation.y = startHeading;

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.72, roughness: 0.34 });
  const pillarGeo = new THREE.BoxGeometry(0.95, 9.2, 1.3);
  const pL = new THREE.Mesh(pillarGeo, trussMat);
  pL.position.set(-halfW - 2.6, 4.6, 0);
  const pR = new THREE.Mesh(pillarGeo, trussMat);
  pR.position.set(halfW + 2.6, 4.6, 0);
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(spec.roadWidth + 6.8, 2.2, 1.4), trussMat);
  crossbar.position.set(0, 8.8, 0);
  gantryGroup.add(pL, pR, crossbar);

  const bannerTex = createBannerTexture(
    BRAND_NAME,
    `${spec.name.toUpperCase()}  ·  APEX VORTEX`,
    '#0b0f17',
    '#f59e0b'
  );
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35, emissive: 0x1f2430, emissiveIntensity: 0.4 });
  const bannerF = new THREE.Mesh(new THREE.PlaneGeometry(spec.roadWidth + 2.4, 2.0), bannerMat);
  bannerF.position.set(0, 8.8, 0.74);
  const bannerB = new THREE.Mesh(new THREE.PlaneGeometry(spec.roadWidth + 2.4, 2.0), bannerMat);
  bannerB.position.set(0, 8.8, -0.74);
  bannerB.rotation.y = Math.PI;
  gantryGroup.add(bannerF, bannerB);
  disposables.push(trussMat, pillarGeo, bannerTex, bannerMat);

  // Starting light pods facing drivers (looking back toward +Z)
  const gantryLights: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      emissive: i === 3 ? 0x22c55e : 0xef4444,
      emissiveIntensity: 0.05,
      roughness: 0.2,
    });
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), lMat);
    pod.position.set(-2.1 + i * 1.4, 7.1, 0.85);
    gantryGroup.add(pod);
    gantryLights.push(lMat);
    disposables.push(lMat);
  }
  group.add(gantryGroup);

  // 7. Grandstands flanking start straight
  const standMat = new THREE.MeshStandardMaterial({ color: 0x272e3a, roughness: 0.62, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.35 });
  for (const side of [-1, 1]) {
    const stand = new THREE.Group();
    const sPos = sampled.samples[(sampled.samples.length - 12) % sampled.samples.length];
    stand.position.set(sPos.x + sPos.rx * side * (halfW + 13.5), sPos.y, sPos.z + sPos.rz * side * (halfW + 13.5));
    stand.rotation.y = Math.atan2(-sPos.tx, -sPos.tz);
    const tier = new THREE.Mesh(new THREE.BoxGeometry(9.5, 6.2, 42), standMat);
    tier.position.set(0, 3.1, 0);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.6, 44), roofMat);
    awning.position.set(side * -1.1, 8.2, 0);
    awning.rotation.z = side * 0.14;
    stand.add(tier, awning);
    group.add(stand);
  }
  disposables.push(standMat, roofMat);

  // 8. Secondary overhead sponsor arches around the loop
  const archIndices = [Math.floor(sampled.samples.length * 0.33), Math.floor(sampled.samples.length * 0.67)];
  const archBanner = createBannerTexture(BRAND_NAME, 'APEX VORTEX CHAMPIONSHIP', '#111827', '#f59e0b');
  const archMat = new THREE.MeshStandardMaterial({ map: archBanner, roughness: 0.4 });
  for (const idx of archIndices) {
    const sa = sampled.samples[idx];
    const ag = new THREE.Group();
    ag.position.set(sa.x, sa.y, sa.z);
    ag.rotation.y = Math.atan2(-sa.tx, -sa.tz);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 7.6, 0.9), trussMat);
    p1.position.set(-halfW - 2.4, 3.8, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 7.6, 0.9), trussMat);
    p2.position.set(halfW + 2.4, 3.8, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(spec.roadWidth + 5.6, 1.4, 0.9), archMat);
    beam.position.set(0, 7.4, 0);
    ag.add(p1, p2, beam);
    group.add(ag);
  }
  disposables.push(archBanner, archMat);

  // 9. Streetlamps along the circuit (InstancedMesh)
  const lampCount = Math.floor(sampled.samples.length / 10);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.8, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.38 });
  const bulbGeo = new THREE.BoxGeometry(1.1, 0.18, 0.45);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: weather.headlights ? 0xfef3c7 : 0xcbd5e1,
    emissive: weather.headlights ? 0xf59e0b : 0x334155,
    emissiveIntensity: weather.headlights ? 2.4 : 0.1,
  });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount * 2);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount * 2);
  const dummy = new THREE.Object3D();
  let lIdx = 0;
  for (let i = 0; i < lampCount; i++) {
    const s = sampled.samples[i * 10];
    const hAngle = Math.atan2(-s.tx, -s.tz);
    for (const side of [-1, 1]) {
      const lx = s.x + s.rx * side * (halfW + 5.2);
      const lz = s.z + s.rz * side * (halfW + 5.2);
      dummy.position.set(lx, s.y + 3.4, lz);
      dummy.rotation.set(0, hAngle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(lx - s.rx * side * 0.75, s.y + 6.75, lz - s.rz * side * 0.75);
      dummy.updateMatrix();
      bulbs.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  poles.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  group.add(poles, bulbs);
  disposables.push(poleGeo, poleMat, bulbGeo, bulbMat);

  // 10. Theme-specific surrounding landmarks (InstancedMesh for crisp 60fps!)
  let seed = spec.id === 'solaris' ? 101 : spec.id === 'shinjuku' ? 202 : 303;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (spec.theme === 'city') {
    const cityTex = createCityFacadeTexture();
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cityTex,
      emissive: 0x38bdf8,
      emissiveMap: cityTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.45,
    });
    const bCount = 110;
    const buildings = new THREE.InstancedMesh(bGeo, bMat, bCount);
    const color = new THREE.Color();
    for (let i = 0; i < bCount; i++) {
      const s = sampled.samples[Math.floor(rand() * sampled.samples.length)];
      const side = rand() > 0.5 ? 1 : -1;
      const dist = halfW + 26 + rand() * 95;
      const bx = s.x + s.rx * side * dist;
      const bz = s.z + s.rz * side * dist;
      const w = 14 + rand() * 24;
      const d = 14 + rand() * 24;
      const h = 28 + rand() * 88;
      dummy.position.set(bx, h * 0.5 - 0.5, bz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.58 + rand() * 0.08, 0.14, 0.45 + rand() * 0.3);
      buildings.setColorAt(i, color);
    }
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    buildings.computeBoundingSphere();
    group.add(buildings);
    disposables.push(cityTex, bGeo, bMat);
  } else {
    // Multi-tiered Trees / Pines (trunk + 2 layered foliage tiers for richer silhouettes)
    const treeCount = 170;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
    const leafGeoA = new THREE.ConeGeometry(spec.theme === 'alpine' ? 2.8 : 2.35, spec.theme === 'alpine' ? 5.6 : 4.6, 8);
    const leafGeoB = new THREE.ConeGeometry(spec.theme === 'alpine' ? 2.0 : 1.75, spec.theme === 'alpine' ? 5.0 : 4.2, 8);
    const leafMat = new THREE.MeshStandardMaterial({
      color: spec.theme === 'alpine' ? 0x2c4e44 : 0x355c32,
      roughness: 0.88,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leavesA = new THREE.InstancedMesh(leafGeoA, leafMat, treeCount);
    const leavesB = new THREE.InstancedMesh(leafGeoB, leafMat, treeCount);
    const c = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < treeCount * 2 && placed < treeCount; i++) {
      const s = sampled.samples[Math.floor(rand() * sampled.samples.length)];
      const side = rand() > 0.5 ? 1 : -1;
      const dist = halfW + 15 + rand() * 88;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;
      // Skip placing in ocean side on Solaris Coast
      if (spec.theme === 'coast' && tx < -18) continue;
      // Avoid clipping back into another part of the track
      let clear = true;
      for (let k = 0; k < sampled.samples.length; k += 6) {
        const sk = sampled.samples[k];
        if ((tx - sk.x) ** 2 + (tz - sk.z) ** 2 < (halfW + 10) ** 2) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;

      const sc = 0.85 + rand() * 0.6;
      const rot = rand() * Math.PI * 2;
      dummy.position.set(tx, 1.4 * sc, tz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, 4.2 * sc, tz);
      dummy.scale.set(sc, sc * (0.9 + rand() * 0.2), sc);
      dummy.updateMatrix();
      leavesA.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, 6.8 * sc, tz);
      dummy.rotation.set(0, rot + 0.5, 0);
      dummy.scale.set(sc * 0.92, sc * 0.92, sc * 0.92);
      dummy.updateMatrix();
      leavesB.setMatrixAt(placed, dummy.matrix);

      if (spec.theme === 'alpine') {
        c.setHSL(0.45, 0.22, 0.28 + rand() * 0.14);
      } else {
        c.setHSL(0.28 + rand() * 0.05, 0.34, 0.28 + rand() * 0.12);
      }
      leavesA.setColorAt(placed, c);
      leavesB.setColorAt(placed, c.clone().offsetHSL(0, 0, 0.05));
      placed++;
    }
    trunks.count = placed;
    leavesA.count = placed;
    leavesB.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    leavesA.instanceMatrix.needsUpdate = true;
    leavesB.instanceMatrix.needsUpdate = true;
    if (leavesA.instanceColor) leavesA.instanceColor.needsUpdate = true;
    if (leavesB.instanceColor) leavesB.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    leavesA.computeBoundingSphere();
    leavesB.computeBoundingSphere();
    group.add(trunks, leavesA, leavesB);
    disposables.push(trunkGeo, trunkMat, leafGeoA, leafGeoB, leafMat);

    // Distant softly rounded sculpted ridge ring framing the vista
    const mGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const mMat = new THREE.MeshStandardMaterial({
      color: spec.theme === 'alpine' ? 0xdbe6f2 : 0x7c746a,
      roughness: 0.96,
      metalness: 0.02,
    });
    const mCount = 24;
    const mountains = new THREE.InstancedMesh(mGeo, mMat, mCount);
    const mc = new THREE.Color();
    for (let i = 0; i < mCount; i++) {
      const a = (i / mCount) * Math.PI * 2;
      const rad = 380 + rand() * 140;
      const mx = 75 + Math.cos(a) * rad;
      const mz = -40 + Math.sin(a) * rad;
      const mh = 42 + rand() * 64;
      const mr = 105 + rand() * 85;
      dummy.position.set(mx, -2, mz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(mr, mh, mr * 0.78);
      dummy.updateMatrix();
      mountains.setMatrixAt(i, dummy.matrix);
      mc.setHSL(spec.theme === 'alpine' ? 0.58 : 0.08, spec.theme === 'alpine' ? 0.14 : 0.12, 0.44 + rand() * 0.16);
      mountains.setColorAt(i, mc);
    }
    mountains.instanceMatrix.needsUpdate = true;
    if (mountains.instanceColor) mountains.instanceColor.needsUpdate = true;
    mountains.computeBoundingSphere();
    group.add(mountains);
    disposables.push(mGeo, mMat);
  }

  return {
    group,
    asphaltMat,
    gantryLights,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

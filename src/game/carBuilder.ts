import * as THREE from 'three';
import type { CarCustomization, CarId, CarSpec, PaintFinish, PlateStyle, RimStyle, SpoilerStyle } from './types';
import { CAR_BY_ID, PLATE_STYLE_OPTIONS, RIDE_HEIGHT_OPTIONS, UNDERGLOW_OPTIONS } from './catalog';
import { createContactShadowTexture } from './textures';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  frontPivots: THREE.Group[]; // [FL, FR]
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightBeamGroup: THREE.Group;
  underglowMesh: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
  nitroFlames: THREE.Mesh[];
  paintMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshStandardMaterial;
  carbonMat: THREE.MeshStandardMaterial;
  metalRimMat: THREE.MeshStandardMaterial;
  caliperMats: THREE.MeshStandardMaterial[];
  spoilerGroup: THREE.Group;
  rimGroups: THREE.Group[];
  glassMat: THREE.MeshPhysicalMaterial;
  liveryGroup: THREE.Group;
  plateCanvas: HTMLCanvasElement;
  plateTex: THREE.CanvasTexture;
  plateText: string;
  plateStyle: PlateStyle;
  baseBodyY: number;
  carId: CarId;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  return sharedShadowTex;
}

let sharedHeadlightPoolTex: THREE.CanvasTexture | null = null;
function getHeadlightPoolTexture(): THREE.CanvasTexture {
  if (!sharedHeadlightPoolTex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 225, 8, 128, 130, 120);
    g.addColorStop(0, 'rgba(255, 245, 210, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 232, 175, 0.3)');
    g.addColorStop(1, 'rgba(255, 232, 175, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    sharedHeadlightPoolTex = new THREE.CanvasTexture(c);
    sharedHeadlightPoolTex.colorSpace = THREE.SRGBColorSpace;
  }
  return sharedHeadlightPoolTex;
}

let sharedUnderglowTex: THREE.CanvasTexture | null = null;
function getUnderglowTexture(): THREE.CanvasTexture {
  if (!sharedUnderglowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 128, 18, 64, 128, 122);
    g.addColorStop(0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.38)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    sharedUnderglowTex = new THREE.CanvasTexture(c);
    sharedUnderglowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return sharedUnderglowTex;
}

let sharedTireGeo: THREE.CylinderGeometry | null = null;
let sharedRotorGeo: THREE.CylinderGeometry | null = null;
let sharedTireMat: THREE.MeshStandardMaterial | null = null;
let sharedRotorMat: THREE.MeshStandardMaterial | null = null;
let sharedExhaustMat: THREE.MeshStandardMaterial | null = null;

function getSharedWheelAssets() {
  if (!sharedTireGeo) {
    sharedTireGeo = new THREE.CylinderGeometry(0.355, 0.355, 0.3, 18);
    sharedTireGeo.rotateZ(Math.PI * 0.5);
  }
  if (!sharedRotorGeo) {
    sharedRotorGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.04, 12);
    sharedRotorGeo.rotateZ(Math.PI * 0.5);
  }
  if (!sharedTireMat) {
    sharedTireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, metalness: 0.04, roughness: 0.88 });
  }
  if (!sharedRotorMat) {
    sharedRotorMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.38 });
  }
  if (!sharedExhaustMat) {
    sharedExhaustMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.18 });
  }
  return {
    tireGeo: sharedTireGeo,
    rotorGeo: sharedRotorGeo,
    tireMat: sharedTireMat,
    rotorMat: sharedRotorMat,
    exhaustMat: sharedExhaustMat,
  };
}

function drawPlateCanvas(canvas: HTMLCanvasElement, rawText: string, style: PlateStyle) {
  const ctx = canvas.getContext('2d')!;
  const preset = PLATE_STYLE_OPTIONS.find((p) => p.id === style) || PLATE_STYLE_OPTIONS[0];
  const text = (rawText || 'DK-01').trim().toUpperCase().slice(0, 10) || 'DK-01';
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = preset.bg;
  ctx.fillRect(0, 0, w, h);

  // Outer trim border
  ctx.strokeStyle = preset.border;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Left DK badge stripe
  ctx.fillStyle = preset.border;
  ctx.fillRect(8, 8, 44, h - 16);
  ctx.fillStyle = style === 'gold' || style === 'white' ? '#f8fafc' : '#090b10';
  ctx.font = '800 22px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DK', 30, h * 0.52);

  // Custom player name/number plate text
  ctx.fillStyle = preset.fg;
  const fontSize = text.length > 8 ? 38 : text.length > 6 ? 44 : 52;
  ctx.font = `800 ${fontSize}px "Oxanium", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 52 + (w - 60) * 0.5, h * 0.53, w - 72);
}

export function updateCarPlate(rig: CarRig, text: string, style?: PlateStyle) {
  const nextStyle = style || rig.plateStyle;
  const nextText = (text || 'DK-01').trim().toUpperCase().slice(0, 10) || 'DK-01';
  if (rig.plateText === nextText && rig.plateStyle === nextStyle) return;
  rig.plateText = nextText;
  rig.plateStyle = nextStyle;
  drawPlateCanvas(rig.plateCanvas, nextText, nextStyle);
  rig.plateTex.needsUpdate = true;
}

function getFinishProps(finish: PaintFinish) {
  switch (finish) {
    case 'matte':
      return { metalness: 0.16, roughness: 0.72, clearcoat: 0.08, clearcoatRoughness: 0.65 };
    case 'chrome':
      return { metalness: 0.96, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04 };
    case 'pearl':
      return { metalness: 0.62, roughness: 0.19, clearcoat: 1.0, clearcoatRoughness: 0.06 };
    case 'metallic':
    default:
      return { metalness: 0.82, roughness: 0.2, clearcoat: 1.0, clearcoatRoughness: 0.06 };
  }
}

function buildSculptedLowerHull(spec: CarSpec): THREE.ExtrudeGeometry {
  const halfL = spec.dimensions.length * 0.5;
  const s = new THREE.Shape();
  // Low, aggressive wedge profile facing -X (rotated later to -Z)
  s.moveTo(-halfL, 0.2);
  s.lineTo(-halfL + 0.08, 0.42);
  s.quadraticCurveTo(-halfL + 0.5, 0.64, -halfL + 1.25, 0.7);
  s.lineTo(halfL - 0.95, 0.78);
  s.quadraticCurveTo(halfL - 0.35, 0.84, halfL - 0.05, 0.74);
  s.lineTo(halfL, 0.58);
  s.lineTo(halfL - 0.08, 0.22);
  s.lineTo(-halfL + 0.05, 0.2);

  const width = spec.dimensions.width * 0.82;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.07,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildCanopyGeometry(spec: CarSpec): THREE.ExtrudeGeometry {
  const halfL = spec.dimensions.length * 0.5;
  const h = spec.dimensions.height;
  const s = new THREE.Shape();
  s.moveTo(-halfL + 1.05, 0.68);
  if (spec.bodyStyle === 'proto') {
    s.quadraticCurveTo(-0.55, h + 0.05, 0.25, h + 0.02);
    s.quadraticCurveTo(1.25, h - 0.14, halfL - 0.35, 0.78);
  } else {
    s.quadraticCurveTo(-0.55, h + 0.02, 0.15, h + 0.01);
    s.lineTo(0.85, h - 0.04);
    s.quadraticCurveTo(1.45, 0.88, halfL - 0.45, 0.76);
  }
  s.lineTo(-halfL + 1.05, 0.68);

  const width = spec.dimensions.width * 0.64;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function populateRim(group: THREE.Group, style: RimStyle, metalMat: THREE.MeshStandardMaterial, darkMat: THREE.MeshStandardMaterial) {
  while (group.children.length > 0) {
    const child = group.children.pop()!;
    if (child instanceof THREE.Mesh) child.geometry.dispose();
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 14), metalMat);
  hub.rotation.z = Math.PI * 0.5;
  group.add(hub);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.2, 20, 1, true), darkMat);
  barrel.rotation.z = Math.PI * 0.5;
  group.add(barrel);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.022, 8, 22), metalMat);
  lip.rotation.y = Math.PI * 0.5;
  lip.position.x = 0.125;
  group.add(lip);

  if (style === 'turbo') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 20), metalMat);
    disc.rotation.z = Math.PI * 0.5;
    disc.position.x = 0.09;
    group.add(disc);
  } else {
    const spokeCount = style === 'mesh' ? 10 : 5;
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.23, style === 'mesh' ? 0.026 : 0.046),
        metalMat
      );
      spoke.position.set(0.105, Math.cos(a) * 0.12, Math.sin(a) * 0.12);
      spoke.rotation.x = -a;
      group.add(spoke);
    }
  }
}

function populateSpoiler(group: THREE.Group, style: SpoilerStyle, spec: CarSpec, accentMat: THREE.MeshStandardMaterial, carbonMat: THREE.MeshStandardMaterial) {
  while (group.children.length > 0) {
    const child = group.children.pop()!;
    if (child instanceof THREE.Mesh) child.geometry.dispose();
  }
  const halfL = spec.dimensions.length * 0.5;
  const w = spec.dimensions.width;
  if (style === 'none') return;

  if (style === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.075, 0.2), accentMat);
    lip.position.set(0, 0.86, halfL - 0.14);
    lip.rotation.x = 0.28;
    group.add(lip);
    return;
  }

  const wingY = style === 'swan' ? 1.18 : 1.07;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(w * 0.99, 0.055, 0.34), carbonMat);
  blade.position.set(0, wingY, halfL - 0.12);
  blade.rotation.x = 0.1;
  group.add(blade);

  const endPlateGeo = new THREE.BoxGeometry(0.045, 0.28, 0.44);
  const leftEnd = new THREE.Mesh(endPlateGeo, accentMat);
  leftEnd.position.set(-w * 0.495, wingY - 0.03, halfL - 0.1);
  const rightEnd = new THREE.Mesh(endPlateGeo, accentMat);
  rightEnd.position.set(w * 0.495, wingY - 0.03, halfL - 0.1);
  group.add(leftEnd, rightEnd);

  const strutX = style === 'swan' ? 0.32 : 0.46;
  const strutGeo = new THREE.BoxGeometry(0.055, wingY - 0.72, 0.16);
  const leftStrut = new THREE.Mesh(strutGeo, carbonMat);
  leftStrut.position.set(-strutX, (wingY + 0.72) * 0.5, halfL - 0.18);
  const rightStrut = new THREE.Mesh(strutGeo, carbonMat);
  rightStrut.position.set(strutX, (wingY + 0.72) * 0.5, halfL - 0.18);
  group.add(leftStrut, rightStrut);
}

export function buildCarRig(carId: CarId, customization: CarCustomization, plateText = 'DK-01'): CarRig {
  const spec = CAR_BY_ID[carId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const finish = getFinishProps(customization.finish);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: customization.color,
    metalness: finish.metalness,
    roughness: finish.roughness,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: finish.clearcoatRoughness,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: customization.accentColor,
    metalness: 0.45,
    roughness: 0.28,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    metalness: 0.3,
    roughness: 0.44,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09101c,
    metalness: 0.35,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.7 + customization.tint * 0.26,
  });

  const metalRimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    metalness: 0.94,
    roughness: 0.16,
  });

  const { tireGeo, rotorGeo, tireMat, rotorMat, exhaustMat } = getSharedWheelAssets();

  const halfL = spec.dimensions.length * 0.5;
  const halfW = spec.dimensions.width * 0.5;
  const h = spec.dimensions.height;

  // 1. Sculpted beveled lower body shell
  const bodyMesh = new THREE.Mesh(buildSculptedLowerHull(spec), paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // 2. Sculpted flared fender haunches over each wheel for aggressive supercar stance
  const haunchGeo = new THREE.BoxGeometry(0.28, 0.32, 1.16);
  for (const fx of [-halfW + 0.15, halfW - 0.15]) {
    const fFront = new THREE.Mesh(haunchGeo, paintMat);
    fFront.position.set(fx, 0.52, -spec.dimensions.wheelbase * 0.5);
    const fRear = new THREE.Mesh(haunchGeo, paintMat);
    fRear.position.set(fx, 0.58, spec.dimensions.wheelbase * 0.5);
    fRear.scale.set(1.12, 1.15, 1.12);
    bodyGroup.add(fFront, fRear);
  }

  // 3. Curved aerodynamic glass cockpit canopy + painted roof spine
  const canopyMesh = new THREE.Mesh(buildCanopyGeometry(spec), glassMat);
  bodyGroup.add(canopyMesh);

  const roofSpine = new THREE.Mesh(
    new THREE.BoxGeometry(spec.dimensions.width * 0.56, 0.045, spec.dimensions.length * 0.25),
    carbonMat
  );
  roofSpine.position.set(0, h + 0.035, 0.14);
  bodyGroup.add(roofSpine);

  // 4. Livery stripes group (strictly flush with car body!)
  const liveryGroup = new THREE.Group();
  const stripeMat = accentMat.clone();
  stripeMat.polygonOffset = true;
  stripeMat.polygonOffsetFactor = -3;
  stripeMat.polygonOffsetUnits = -3;
  liveryGroup.userData.mat = stripeMat;
  bodyGroup.add(liveryGroup);

  // 5. Front carbon aero splitter + intake grille recess
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.dimensions.width * 1.02, 0.06, 0.48), carbonMat);
  splitter.position.set(0, 0.17, -halfL + 0.12);
  bodyGroup.add(splitter);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(spec.dimensions.width * 0.62, 0.19, 0.09), carbonMat);
  frontGrille.position.set(0, 0.34, -halfL - 0.06);
  bodyGroup.add(frontGrille);

  const skirtGeo = new THREE.BoxGeometry(0.16, 0.11, spec.dimensions.wheelbase - 0.45);
  const skirtL = new THREE.Mesh(skirtGeo, carbonMat);
  skirtL.position.set(-halfW + 0.06, 0.19, 0);
  const skirtR = new THREE.Mesh(skirtGeo, carbonMat);
  skirtR.position.set(halfW - 0.06, 0.19, 0);
  bodyGroup.add(skirtL, skirtR);

  // 6. Recessed rear carbon fascia + diffuser vertical fins + quad titanium exhausts
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(spec.dimensions.width * 0.9, 0.36, 0.12), carbonMat);
  rearFascia.position.set(0, 0.48, halfL + 0.045);
  bodyGroup.add(rearFascia);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.dimensions.width * 0.92, 0.2, 0.22), carbonMat);
  diffuser.position.set(0, 0.25, halfL + 0.04);
  bodyGroup.add(diffuser);

  for (const fx of [-0.55, -0.18, 0.18, 0.55]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.2), carbonMat);
    fin.position.set(fx, 0.24, halfL + 0.12);
    bodyGroup.add(fin);
  }

  const nitroFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const ex of [-0.36, -0.22, 0.22, 0.36]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.2, 12), exhaustMat);
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(ex, 0.32, halfL + 0.11);
    bodyGroup.add(pipe);
  }
  for (const ex of [-0.29, 0.29]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.4, 10), flameMat);
    flame.rotation.x = Math.PI * 0.5;
    flame.position.set(ex, 0.32, halfL + 0.85);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 7. Side aero mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.075, 0.13);
  const mirL = new THREE.Mesh(mirrorGeo, carbonMat);
  mirL.position.set(-halfW * 0.84, 0.78, -0.58);
  const mirR = new THREE.Mesh(mirrorGeo, carbonMat);
  mirR.position.set(halfW * 0.84, 0.78, -0.58);
  bodyGroup.add(mirL, mirR);

  // 8. Sharp LED Headlights + soft GROUND-PROJECTED light pool (no blinding white cones!)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8e7,
    emissiveIntensity: 3.0,
    roughness: 0.12,
  });
  const hlGeo = new THREE.BoxGeometry(0.42, 0.07, 0.1);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-halfW * 0.65, 0.52, -halfL - 0.05);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(halfW * 0.65, 0.52, -halfL - 0.05);
  bodyGroup.add(hlL, hlR);

  const headlightBeamGroup = new THREE.Group();
  const poolMat = new THREE.MeshBasicMaterial({
    map: getHeadlightPoolTexture(),
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 12), poolMat);
  poolMesh.rotation.x = -Math.PI * 0.5;
  poolMesh.position.set(0, 0.12, -halfL - 5.2);
  headlightBeamGroup.add(poolMesh);
  headlightBeamGroup.visible = false;
  bodyGroup.add(headlightBeamGroup);

  // 9. Signature glowing Rear LED Taillight Bar + corner blade accents
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(spec.dimensions.width * 0.86, 0.065, 0.06), brakeLightMat);
  tailBar.position.set(0, 0.64, halfL + 0.1);
  bodyGroup.add(tailBar);

  for (const sx of [-halfW * 0.72, halfW * 0.72]) {
    const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.065), brakeLightMat);
    tailBlade.position.set(sx, 0.58, halfL + 0.105);
    bodyGroup.add(tailBlade);
  }

  // 9b. Custom 3D Name Number Plates (Front + Rear)
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 384;
  plateCanvas.height = 96;
  drawPlateCanvas(plateCanvas, plateText, customization.plateStyle || 'dark');
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.anisotropy = 4;
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.32,
    metalness: 0.18,
    emissive: 0x111827,
    emissiveMap: plateTex,
    emissiveIntensity: 0.35,
  });
  const plateGeo = new THREE.PlaneGeometry(0.66, 0.165);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, 0.455, halfL + 0.115);
  bodyGroup.add(rearPlate);

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.31, -halfL - 0.112);
  frontPlate.rotation.y = Math.PI;
  bodyGroup.add(frontPlate);

  // 10. Spoiler group
  const spoilerGroup = new THREE.Group();
  bodyGroup.add(spoilerGroup);

  // 11. Wheels (Front steering pivots + rolling wheels + brake calipers)
  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];
  const rimGroups: THREE.Group[] = [];
  const caliperMats: THREE.MeshStandardMaterial[] = [];

  const wheelPositions = [
    { x: -halfW + 0.08, z: -spec.dimensions.wheelbase * 0.5, isFront: true, left: true },
    { x: halfW - 0.08, z: -spec.dimensions.wheelbase * 0.5, isFront: true, left: false },
    { x: -halfW + 0.08, z: spec.dimensions.wheelbase * 0.5, isFront: false, left: true },
    { x: halfW - 0.08, z: spec.dimensions.wheelbase * 0.5, isFront: false, left: false },
  ];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, 0.355, wp.z);

    const calMat = new THREE.MeshStandardMaterial({
      color: customization.caliperColor,
      metalness: 0.45,
      roughness: 0.3,
    });
    caliperMats.push(calMat);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.1), calMat);
    caliper.position.set(wp.left ? -0.05 : 0.05, 0.05, 0.15);
    pivot.add(caliper);

    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    wheelSpin.add(tire);

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    wheelSpin.add(rotor);

    const rimGroup = new THREE.Group();
    if (wp.left) rimGroup.rotation.y = Math.PI;
    wheelSpin.add(rimGroup);
    rimGroups.push(rimGroup);

    pivot.add(wheelSpin);
    root.add(pivot);
    wheels.push(wheelSpin);
    if (wp.isFront) frontPivots.push(pivot);
  }

  // 12. Soft radial contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.dimensions.width * 1.44, spec.dimensions.length * 1.28),
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = 0.095;
  shadowPlane.renderOrder = 1;
  root.add(shadowPlane);

  // 12b. Lag-free ground-projected neon underglow strip (placed above 0.08 asphalt ribbon)
  const underglowMat = new THREE.MeshBasicMaterial({
    map: getUnderglowTexture(),
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.dimensions.width * 1.66, spec.dimensions.length * 1.32),
    underglowMat
  );
  underglowMesh.rotation.x = -Math.PI * 0.5;
  underglowMesh.position.y = 0.115;
  underglowMesh.renderOrder = 2;
  underglowMesh.visible = false;
  root.add(underglowMesh);

  const rig: CarRig = {
    root,
    bodyGroup,
    wheels,
    frontPivots,
    brakeLightMat,
    headlightBeamGroup,
    underglowMesh,
    underglowMat,
    nitroFlames,
    paintMat,
    accentMat,
    carbonMat,
    metalRimMat,
    caliperMats,
    spoilerGroup,
    rimGroups,
    glassMat,
    liveryGroup,
    plateCanvas,
    plateTex,
    plateText: (plateText || 'DK-01').trim().toUpperCase().slice(0, 10) || 'DK-01',
    plateStyle: customization.plateStyle || 'dark',
    baseBodyY: 0,
    carId,
  };

  applyCarCustomization(rig, customization, plateText);
  return rig;
}

export function applyCarCustomization(rig: CarRig, custom: CarCustomization, plateText?: string) {
  const spec = CAR_BY_ID[rig.carId];
  const finish = getFinishProps(custom.finish);
  rig.paintMat.color.set(custom.color);
  rig.paintMat.metalness = finish.metalness;
  rig.paintMat.roughness = finish.roughness;
  rig.paintMat.clearcoat = finish.clearcoat;
  rig.paintMat.clearcoatRoughness = finish.clearcoatRoughness;

  rig.accentMat.color.set(custom.accentColor);
  rig.glassMat.opacity = 0.65 + custom.tint * 0.3;
  for (const cm of rig.caliperMats) {
    cm.color.set(custom.caliperColor);
  }

  // Ride height / stance adjustment
  const rh = RIDE_HEIGHT_OPTIONS.find((r) => r.id === custom.rideHeight) || RIDE_HEIGHT_OPTIONS[0];
  rig.baseBodyY = rh.dropY;
  rig.bodyGroup.position.y = rh.dropY;

  // Underglow neon strip
  if (custom.underglow && custom.underglow !== 'off') {
    const ug = UNDERGLOW_OPTIONS.find((u) => u.id === custom.underglow);
    rig.underglowMesh.visible = true;
    if (ug) rig.underglowMat.color.set(ug.hex);
  } else {
    rig.underglowMesh.visible = false;
  }

  // Number plate live update
  updateCarPlate(rig, plateText ?? rig.plateText, custom.plateStyle || 'dark');

  populateSpoiler(rig.spoilerGroup, custom.spoiler, spec, rig.accentMat, rig.carbonMat);

  for (const rg of rig.rimGroups) {
    populateRim(rg, custom.rims, rig.metalRimMat, rig.carbonMat);
  }

  while (rig.liveryGroup.children.length > 0) {
    const child = rig.liveryGroup.children.pop()!;
    if (child instanceof THREE.Mesh) child.geometry.dispose();
  }
  const stripeMat = rig.liveryGroup.userData.mat as THREE.MeshStandardMaterial;
  stripeMat.color.set(custom.accentColor);
  const halfL = spec.dimensions.length * 0.5;
  if (custom.livery === 'center') {
    for (const sx of [-0.15, 0.15]) {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 1.05), stripeMat);
      hood.position.set(sx, 0.615, -halfL + 0.85);
      hood.rotation.x = 0.24;
      rig.liveryGroup.add(hood);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.92), stripeMat);
      deck.position.set(sx, 0.855, halfL - 0.62);
      deck.rotation.x = 0.04;
      rig.liveryGroup.add(deck);
    }
  } else if (custom.livery === 'apex') {
    for (const side of [-1, 1]) {
      const flank = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 2.0), stripeMat);
      flank.position.set(side * (spec.dimensions.width * 0.48), 0.42, 0.1);
      rig.liveryGroup.add(flank);
    }
  }
}

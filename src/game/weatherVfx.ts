import * as THREE from 'three';
import type { WeatherSpec } from './types';

interface ParticleItem {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

const MAX_BURST_PARTICLES = 180;
const WEATHER_COUNT = 900;

export class WeatherVfxSystem {
  public readonly group = new THREE.Group();
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherMode: WeatherSpec['particles'] = 'none';
  private activeWeatherCount = WEATHER_COUNT;

  private burstMesh: THREE.InstancedMesh;
  private pool: ParticleItem[] = [];
  private cursor = 0;
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  constructor() {
    // Weather precipitation particles
    const wGeo = new THREE.BufferGeometry();
    this.weatherPositions = new Float32Array(WEATHER_COUNT * 3);
    for (let i = 0; i < WEATHER_COUNT; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.weatherPositions[i * 3 + 1] = Math.random() * 34;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.25,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.frustumCulled = false;
    this.group.add(this.weatherPoints);

    // Pooled instanced burst particles (tire smoke, rain spray, snow plume, collision sparks)
    const bGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const bMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.burstMesh = new THREE.InstancedMesh(bGeo, bMat, MAX_BURST_PARTICLES);
    this.burstMesh.frustumCulled = false;
    this.group.add(this.burstMesh);

    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.pool.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this._dummy.matrix);
      this.burstMesh.setColorAt(i, this._color.setRGB(1, 1, 1));
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
  }

  public setQuality(quality: 'performance' | 'balanced' | 'cinematic') {
    this.activeWeatherCount = quality === 'performance' ? 280 : quality === 'balanced' ? 560 : WEATHER_COUNT;
    this.weatherPoints.geometry.setDrawRange(0, this.activeWeatherCount);
  }

  public setWeather(weather: WeatherSpec) {
    this.weatherMode = weather.particles;
    const mat = this.weatherPoints.material as THREE.PointsMaterial;
    if (weather.particles === 'rain') {
      mat.color.set(0xcbd5e1);
      mat.size = 0.28;
      mat.opacity = 0.72;
      this.weatherPoints.visible = true;
    } else if (weather.particles === 'snow') {
      mat.color.set(0xf8fafc);
      mat.size = 0.42;
      mat.opacity = 0.85;
      this.weatherPoints.visible = true;
    } else if (weather.particles === 'dust') {
      mat.color.set(0xfde68a);
      mat.size = 0.2;
      mat.opacity = 0.3;
      this.weatherPoints.visible = true;
    } else {
      this.weatherPoints.visible = false;
    }
  }

  public emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    life: number,
    r: number,
    g: number,
    b: number
  ) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_BURST_PARTICLES;
    p.active = true;
    p.life = 0;
    p.maxLife = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.scale = scale;
    p.r = r;
    p.g = g;
    p.b = b;
  }

  public emitBurst(x: number, y: number, z: number, count: number, colorHex: number, speed = 7) {
    const c = this._color.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      this.emit(
        x + (Math.random() - 0.5) * 0.5,
        y + 0.3,
        z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * spd,
        2.0 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.5 + Math.random() * 0.65,
        0.28 + Math.random() * 0.25,
        c.r,
        c.g,
        c.b
      );
    }
  }

  public update(dt: number, anchorX: number, anchorY: number, anchorZ: number) {
    // Update weather volume around camera/player
    if (this.weatherPoints.visible) {
      const arr = this.weatherPositions;
      const fallSpeed = this.weatherMode === 'rain' ? 38 : this.weatherMode === 'snow' ? 6.5 : 0.7;
      const windX = this.weatherMode === 'rain' ? -4 : this.weatherMode === 'snow' ? 2.4 : 1.1;
      for (let i = 0; i < this.activeWeatherCount; i++) {
        const idx = i * 3;
        arr[idx] += windX * dt;
        arr[idx + 1] -= fallSpeed * dt;
        if (arr[idx + 1] < anchorY - 2) {
          arr[idx] = anchorX + (Math.random() - 0.5) * 85;
          arr[idx + 1] = anchorY + 22 + Math.random() * 14;
          arr[idx + 2] = anchorZ + (Math.random() - 0.5) * 85;
        }
        // Keep wrapped around moving player
        if (arr[idx] - anchorX > 45) arr[idx] -= 90;
        if (arr[idx] - anchorX < -45) arr[idx] += 90;
        if (arr[idx + 2] - anchorZ > 45) arr[idx + 2] -= 90;
        if (arr[idx + 2] - anchorZ < -45) arr[idx + 2] += 90;
      }
      this.weatherPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Update burst ring buffer
    let dirty = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 4.5 * dt;
      const t = p.life / p.maxLife;
      const s = p.scale * (1 - t * 0.72);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(t * 2.5, t * 3.1, 0);
      this._dummy.scale.setScalar(Math.max(0.01, s));
      this._dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this._dummy.matrix);
      this.burstMesh.setColorAt(i, this._color.setRGB(p.r, p.g, p.b));
    }
    if (dirty) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    this.weatherPoints.geometry.dispose();
    (this.weatherPoints.material as THREE.Material).dispose();
    this.burstMesh.geometry.dispose();
    (this.burstMesh.material as THREE.Material).dispose();
  }
}

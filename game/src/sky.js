// sky.js — gradient dome, sun disc, fog and drifting clouds, one style per
// weather: clear noon, low sun dusk, and the storm of the rescue run.

import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, WORLD } from './config.js';
import { mulberry32 } from './rng.js';

export const WEATHERS = {
  noon: {
    top: PALETTE.skyNoon[0], horizon: PALETTE.skyNoon[1],
    sun: PALETTE.sunNoon, sunPos: [0.45, 0.75, -0.5], sunIntensity: 2.6,
    ambient: 0.62, fogFar: 5200, fogColor: PALETTE.skyNoon[1], rain: false,
  },
  dusk: {
    top: 0x33548c, horizon: PALETTE.skyDusk[1],
    sun: 0xffd7ae, sunPos: [-0.9, 0.22, -0.35], sunIntensity: 2.0,
    ambient: 1.05, fogFar: 5200, fogColor: 0x6a7186, rain: false,
  },
  storm: {
    top: PALETTE.skyStorm[0], horizon: PALETTE.skyStorm[1],
    sun: PALETTE.stormSun, sunPos: [0.2, 0.5, -0.7], sunIntensity: 0.8,
    ambient: 0.75, fogFar: 1500, fogColor: 0x394048, rain: true,
  },
};

// a large inverted sphere shaded top-to-horizon in the fragment shader.
// NB: a custom ShaderMaterial's gl_FragColor bypasses three's output
// colour-space conversion, so the uniform colours are passed as sRGB hex
// straight through — converting them to linear here would render the sky
// as a dark maroon murk instead of dusk blue over orange.
function skyDome(top, horizon) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(top) },
      uHor: { value: new THREE.Color(horizon) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHor;
      varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 1.6 + 0.12, 0.0, 1.0);
        gl_FragColor = vec4(mix(uHor, uTop, pow(h, 0.75)), 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(9000, 24, 16), mat);
}

function cloudPuffTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,252,246,0.95)');
  g.addColorStop(0.55, 'rgba(255,250,242,0.55)');
  g.addColorStop(1, 'rgba(255,250,242,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  return tex;
}

export function buildSky(scene, weatherKey) {
  const w = WEATHERS[weatherKey] || WEATHERS.noon;
  scene.fog = new THREE.Fog(w.fogColor, 250, w.fogFar);

  const dome = skyDome(w.top, w.horizon);
  dome.name = 'skydome';
  scene.add(dome);

  const sunDir = new THREE.Vector3(...w.sunPos).normalize();
  const sun = new THREE.DirectionalLight(w.sun, w.sunIntensity);
  sun.position.copy(sunDir.clone().multiplyScalar(2500));
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(w.top, 0x3a4a3a, w.ambient);
  scene.add(hemi);

  // sun disc glow, drawn just inside the dome
  const glowCv = document.createElement('canvas');
  glowCv.width = glowCv.height = 128;
  const gctx = glowCv.getContext('2d');
  const gg = gctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  gg.addColorStop(0, 'rgba(255,255,255,1)');
  gg.addColorStop(0.25, 'rgba(255,235,200,0.85)');
  gg.addColorStop(1, 'rgba(255,220,180,0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 128, 128);
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCv), transparent: true, depthWrite: false, fog: false,
  }));
  disc.position.copy(sunDir.clone().multiplyScalar(8200));
  disc.scale.setScalar(1500);
  scene.add(disc);

  // drifting puffs at a fixed altitude band
  const rand = mulberry32(WORLD.seed + 999);
  const puffTex = cloudPuffTexture();
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  const n = weatherKey === 'storm' ? WORLD.cloudCount * 2 : WORLD.cloudCount;
  for (let i = 0; i < n; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex, transparent: true, depthWrite: false,
      opacity: weatherKey === 'storm' ? 0.85 : 0.8,
      color: weatherKey === 'storm' ? 0x8a929c : PALETTE.cloud,
    }));
    const a = rand() * Math.PI * 2, r = 350 + rand() * WORLD.extent * 1.15;
    spr.position.set(Math.cos(a) * r, 320 + rand() * 420, Math.sin(a) * r);
    spr.scale.set(220 + rand() * 380, 90 + rand() * 120, 1);
    clouds.add(spr);
  }
  scene.add(clouds);

  // rain: a box of falling streak sprites locked to the aircraft
  let rain = null;
  if (w.rain) {
    rain = new THREE.Points();
    const count = 900;
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (rand() * 2 - 1) * 60;
      p[i * 3 + 1] = rand() * 60;
      p[i * 3 + 2] = (rand() * 2 - 1) * 60;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    rain.material = new THREE.PointsMaterial({ color: 0xaebac4, size: 0.35, transparent: true, opacity: 0.6 });
    rain.name = 'rain';
    scene.add(rain);
  }

  return { sun, hemi, clouds, rain, weather: w };
}

export function animateSky(sky, dt, aircraftPos) {
  sky.clouds.rotation.y += dt * 0.004;
  if (sky.rain && aircraftPos) {
    sky.rain.position.set(aircraftPos.x, aircraftPos.y - 30, aircraftPos.z);
    const pos = sky.rain.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 55;
      if (y < 0) y += 60;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
}

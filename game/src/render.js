// render.js — the renderer, the scene assembly and the resize dance between
// the WebGL canvas and the 2D HUD canvas laid over it.

import * as THREE from '../vendor/three.module.min.js';
import { buildTerrain, buildWater, buildStrips, buildScatter, animateWater } from './world.js';
import { buildSky, animateSky } from './sky.js';
import { buildAircraft, animateProp } from './aircraft.js';
import { createCameras, updateCameras } from './camera.js';
import { createHud, resizeHud, drawHud } from './hud.js';
import { createPanel, drawPanel, buildCockpit } from './instruments.js';

export function createGame(canvasEl) {
  // preserveDrawingBuffer only in ?shot= mode so a headless screenshot (which
  // reads pixels at an arbitrary moment) sees the last painted frame, while
  // normal play never pays for it
  const shotMode = /[?&]shot=/.test(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, preserveDrawingBuffer: shotMode });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const world = new THREE.Scene();
  buildTerrain(world);
  const water = buildWater(world);
  buildStrips(world);
  buildScatter(world);

  const ac = buildAircraft(world);
  const cams = createCameras(renderer);
  const hud = createHud(1280, 720);
  const panel = createPanel();
  buildCockpit(ac.group, panel); // gauges ride with the airframe
  // the HUD floats over the WebGL canvas, appended once
  hud.cv.style.position = 'absolute';
  hud.cv.style.left = '0';
  hud.cv.style.top = '0';
  hud.cv.style.pointerEvents = 'none';
  canvasEl.parentNode.appendChild(hud.cv);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    cams.chase.aspect = w / h; cams.chase.updateProjectionMatrix();
    cams.cockpit.aspect = w / h; cams.cockpit.updateProjectionMatrix();
    cams.external.aspect = w / h; cams.external.updateProjectionMatrix();
    resizeHud(hud, w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  return { renderer, world, water, ac, cams, hud, panel, resize };
}

// swap the sky/weather without rebuilding the ground
export function setWeather(game, world, key) {
  for (const child of [...world.children]) {
    if (['skydome', 'clouds', 'rain'].includes(child.name) || child.isLight) world.remove(child);
  }
  return buildSky(world, key);
}

export function renderFrame(game, sky, s, dt, mission, msg, t) {
  const { renderer, world, ac, cams, hud, panel, water } = game;
  animateSky(sky, dt, new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z));
  // water chop on a quantised clock so renders are reproducible
  const wt = Math.floor(t * 60) / 60;
  animateWater(water, wt);

  ac.group.position.set(s.pos.x, s.pos.y, s.pos.z);
  ac.group.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ');
  ac.gear.visible = !s.gearBroken;
  animateProp(ac, dt, s.rpm, s.v);
  drawPanel(panel, s);
  drawHud(hud, s, mission, msg, t);

  renderer.render(world, cams[cams.mode]);
}

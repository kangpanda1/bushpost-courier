// main.js — the game loop: fixed 1/60 step, a title screen that picks the
// sortie, and the shot-mode hook (?shot=<name>) that poses a scene with the
// game's own autopilot so screenshots are honest renders.

import * as THREE from '../vendor/three.module.min.js';
import { STRIPS } from './config.js';
import { createGame, setWeather } from './render.js';
import { updateCameras } from './camera.js';
import { animateProp } from './aircraft.js';
import { animateWater } from './world.js';
import { drawPanel } from './instruments.js';
import { drawHud, drawResult } from './hud.js';
import { createControls } from './controls.js';
import { createFlightState, stepFlight } from './flight-model.js';
import { createMission, buildGuideBeam, aimGuideBeam, updateMission } from './missions.js';
import { initAudio, updateAudio, chime, thud } from './audio.js';
import { SCENES, runSceneStep, autopilot } from './shots.js';
import { cycleMode } from './camera.js';

const canvas = document.getElementById('gl');
const game = createGame(canvas);
game.controls = createControls(canvas);
game.audio = null;
game.msg = { text: '', until: 0 };
game.t = 0;
game.state = 'title';
game.missionKind = 'courier';
game.sceneState = null;
game.shotName = null;

function hudMsg(text, dur = 2.5, color) {
  game.msg = { text, until: game.t + dur, color };
}

function stripStart(which) {
  const st = STRIPS[which ?? 0];
  const s = createFlightState(st.x + 30, st.alt + 0.6, st.z, st.heading);
  s.v = 0;
  return s;
}

function startMission(kind, weatherKey, shotName) {
  game.missionKind = kind;
  if (game.sky) setWeatherCleanup(game);
  game.sky = setWeather(game, game.world, weatherKey);
  game.mission = createMission(kind, game.world, STRIPS.length + kind.length);
  game.guide = game.guide || buildGuideBeam(game.world);
  game.s = stripStart(0);
  game.state = 'fly';
  game.frozen = false;
  game.shotName = shotName ?? null;
  if (shotName) {
    const sc = SCENES[shotName];
    const g = sc.init(game.mission);
    game.s = g.s;
    game.sceneState = { ...g, t: 0, frozen: false, mission: game.mission, ringAhead: game.mission.rings.find((r) => !r.done) ?? null };
    game.cams.mode = sc.camera;
    game.dt = 1 / 60;
  } else {
    game.cams.mode = 'chase';
    game.sceneState = null;
    hudMsg(`${game.mission.headline}: ${game.mission.sub}`, 6);
  }
}

function setWeatherCleanup(g) {
  for (const child of [...g.world.children]) {
    if (['skydome', 'clouds', 'rain'].includes(child.name) || child.isLight || child.name === 'mission') {
      g.world.remove(child);
    }
  }
  // mission markers hang in a group tagged 'mission' via ring/flare names: prune them too
  for (const child of [...g.world.children]) {
    if (child.name === 'ring' || child.name === 'flare' || child.name === 'crate') g.world.remove(child);
  }
}

function resetTitle() {
  setWeatherCleanup(game);
  game.sky = setWeather(game, game.world, 'dusk');
  game.mission = createMission('rings', game.world, 4);
  game.s = createFlightState(-100, 260, 400, 2.6);
  game.s.v = 40;
  game.cams.mode = 'chase';
  game.shotName = null;
  game.sceneState = null;
}

// title autopilot: a slow scenic orbit over the fjord
const titleWant = { heading: 2.6, alt: 260, speed: 40 };

function step(dt) {
  // a frozen shot stops the world clock too: water chop, panel repaint and
  // HUD blink all hold exactly on the posed frame
  if (!(game.shotName && game.sceneState?.frozen)) game.t += dt;
  const inp = game.controls.sample(dt);
  if (game.state === 'title') {
    stepFlight(game.s, dt, autopilot(game.s, titleWant));
    if (game.controls.press('Digit1')) { initAudioOnce(); startMission('courier', 'noon'); }
    else if (game.controls.press('Digit2')) { initAudioOnce(); startMission('rings', 'noon'); }
    else if (game.controls.press('Digit3')) { initAudioOnce(); startMission('sar', 'storm'); }
  } else if (game.state === 'fly') {
    if (game.shotName && game.sceneState && !game.sceneState.frozen) {
      game.dt = dt;
      runSceneStep(game, game.shotName);
    } else if (game.shotName) {
      // frozen shot: the world clock stops here; later ticks only repaint
      // the same frame so the headless screenshot can never race ahead of
      // the pose
    } else if (!game.frozen) {
      const prevVs = game.s.vs, wasAir = !game.s.onGround;
      stepFlight(game.s, dt, inp);
      if (wasAir && game.s.onGround && prevVs < -2) thud(game.audio, Math.min(1, -prevVs / 5));
      updateMission(game.mission, game.s, dt, (txt, dur) => hudMsg(txt, dur, '#4fd6a0'));
      if (!game.shotName) {
        if (game.mission.finished && game.s.onGround && game.s.v < 4) game.state = 'result';
        if (game.s.crashed) {
          game.mission.resultLines = ['Airframe lost', `Time ${game.mission.elapsed.toFixed(1)} s`];
          game.state = 'result';
        }
      }
    }
    if (game.controls.press('KeyC')) { cycleMode(game.cams); game.controls.held.delete('KeyC'); }
    if (game.controls.press('Escape')) { game.state = 'title'; resetTitle(); }
  } else if (game.state === 'result') {
    if (game.controls.press('KeyR')) startMission(game.missionKind, game.missionKind === 'sar' ? 'storm' : 'noon');
    if (game.controls.press('Escape')) { game.state = 'title'; resetTitle(); }
  }
  updateAudio(game.audio, game.s);
}

function initAudioOnce() {
  if (!game.audio) game.audio = initAudio();
  game.audio?.ctx?.resume?.();
}

function render() {
  const { cams, s, ac, hud } = game;
  updateCameras(cams, s, ac, 1 / 60);
  // a scene with a custom pose drives the external camera from frame one,
  // so no intermediate render ever catches it parked at the origin
  if (game.shotName && game.sceneState && SCENES[game.shotName].pose) {
    SCENES[game.shotName].pose(game.sceneState, cams, s);
  }
  animateSkyTick(game);
  aimGuideBeam(game.guide, game.mission, s);
  // water chop on a quantised clock so renders are reproducible
  animateWater(game.water, Math.floor(game.t * 60) / 60);
  ac.group.position.set(s.pos.x, s.pos.y, s.pos.z);
  ac.group.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ');
  ac.gear.visible = !s.gearBroken;
  animateProp(ac, 1 / 60, s.rpm, s.v);
  // the steam gauges ride a live canvas texture: repaint every third frame
  // (a quantised clock, so renders stay reproducible) and always on the
  // frozen final frame of a shot
  const fno = Math.floor(game.t * 60);
  if (fno % 3 === 0 || (game.sceneState && game.sceneState.frozen)) drawPanel(game.panel, s);
  game.renderer.render(game.world, cams[cams.mode]);
  // HUD paints last, over the WebGL frame
  if (game.state === 'title') {
    drawHud(hud, s, null, game.msg, game.t);
    drawTitleOverlay(hud);
  } else if (game.state === 'result') {
    drawHud(hud, s, game.mission, game.msg, game.t);
    drawResultOverlay(hud);
  } else {
    drawHud(hud, s, game.mission, game.msg, game.t);
  }
}

function animateSkyTick(g) {
  g.sky.clouds.rotation.y += 0.00007;
}

function drawTitleOverlay(hud) {
  const { ctx, w, h } = hud;
  ctx.fillStyle = 'rgba(6,10,9,0.66)';
  ctx.fillRect(w / 2 - 310, h / 2 - 175, 620, 350);
  ctx.strokeStyle = '#37d6c4';
  ctx.strokeRect(w / 2 - 310, h / 2 - 175, 620, 350);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4efe4';
  ctx.font = "bold 40px 'DejaVu Sans Mono', monospace";
  ctx.fillText('BUSHPOST COURIER', w / 2, h / 2 - 118);
  ctx.font = "16px 'DejaVu Sans Mono', monospace";
  ctx.fillStyle = 'rgba(214,224,220,0.8)';
  ctx.fillText('a fjord bush-plane flight game', w / 2, h / 2 - 90);
  const opts = [
    ['1', 'COURIER HAUL', 'crate from Kaigan to Morrow before the tank quits'],
    ['2', 'RING RUN', 'eight lit rings over the fjord, threaded in order'],
    ['3', 'STORM RESCUE', 'find the flare in the squall, land on Sable Flats'],
  ];
  let y = h / 2 - 40;
  for (const [k, name, blurb] of opts) {
    ctx.fillStyle = '#37d6c4';
    ctx.font = "bold 22px 'DejaVu Sans Mono', monospace";
    ctx.fillText(`[${k}] ${name}`, w / 2, y);
    ctx.fillStyle = 'rgba(214,224,220,0.65)';
    ctx.font = "14px 'DejaVu Sans Mono', monospace";
    ctx.fillText(blurb, w / 2, y + 22);
    y += 56;
  }
  ctx.fillStyle = 'rgba(214,224,220,0.85)';
  ctx.font = "13px 'DejaVu Sans Mono', monospace";
  ctx.fillText('arrows stick · Q/E rudder · T/G throttle · F/V flaps · C camera · click for mouse stick', w / 2, h / 2 + 148);
}

function drawResultOverlay(hud) {
  const m = game.mission;
  drawResult(hud, m.finished ? 'SORTIE COMPLETE' : 'AIRFRAME LOST',
    m.resultLines.length ? m.resultLines : ['No score recorded'],
    Math.max(0, Math.round(m.score)));
  const { ctx, w, h } = hud;
  ctx.fillStyle = 'rgba(214,224,220,0.8)';
  ctx.font = "14px 'DejaVu Sans Mono', monospace";
  ctx.textAlign = 'center';
  ctx.fillText('press R for another sortie, ESC for the title', w / 2, h / 2 + 150);
}

// ---- fixed-step loop -------------------------------------------------------
const DT = 1 / 60;
let acc = 0, last = performance.now();

function tick(now) {
  try {
    const frameDt = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += frameDt;
    let guard = 0;
    while (acc >= DT && guard++ < 8) {
      step(DT);
      acc -= DT;
    }
    const done = game.shotName && game.sceneState?.frozen;
    if (game.shotName && !done) {
      // Software GL renders at a few frames a second, but posed scenes are only
      // a handful of seconds of sim: run 10 sim steps per rAF tick so a 6 s
      // scene costs ~36 renders instead of 360. The sim is a fixed-step
      // integrator, so the frozen frame is identical either way. NB: every tick
      // MUST paint — an unpainted tick starves the compositor and rAF stops.
      for (let i = 0; i < 9 && !(game.shotName && game.sceneState?.frozen); i++) step(DT);
    }
    render();
    if (game.shotName) {
      // in shot mode the loop MUST keep painting until chromium's virtual
      // time budget expires: a stopped rAF lets the headless screenshot race
      // the GPU flush and grab a cleared back buffer (flat black frame)
      if (done) {
        game.doneTicks = (game.doneTicks || 0) + 1;
        if (game.doneTicks === 30) {
          const s2 = game.s;
          document.title = `shot-ready|y=${s2.pos.y.toFixed(0)}|vx=${s2.v.toFixed(0)}|cr=${s2.crashed ? 1 : 0}|cam=${game.cams[game.cams.mode].position.y.toFixed(0)}`;
        }
      }
      requestAnimationFrame(tick);
    } else {
      requestAnimationFrame(tick);
    }
  } catch (e) {
    document.title = 'tick-error: ' + (e && e.message);
  }
}

// ---- boot -------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot && SCENES[shot]) {
  const sc = SCENES[shot];
  startMission(sc.mission, sc.weather, shot);
} else {
  resetTitle();
}
requestAnimationFrame(tick);

// debug handle so play-tests can script scenarios and pump frames headfully
window.bushpost = {
  game, startMission, stepFlight, SCENES, stripStart,
  frame(n = 1) { for (let i = 0; i < n; i++) { step(DT); render(); } return game.t; },
};

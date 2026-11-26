// shots.js — named scenes posed by the game's own code, for honest
// screenshots: each scene sets weather, a mission, and an initial state, then
// flies a short autopilot stint so the HUD, gauges and airframe are all live.
// Select with ?shot=<name>; the loop freezes on the final frame.
//
// Scene inits receive the live mission so they can pose relative to the real
// ring/course/flare geometry rather than remembered coordinates.

import * as THREE from '../vendor/three.module.min.js';
import { STRIPS, PLANE } from './config.js';
import { terrainHeight } from './world.js';
import { createFlightState, stepFlight } from './flight-model.js';
import { poseExternal, bodyQuaternion } from './camera.js';

// a gentle autopilot: bank to a bearing (optionally holding a wanted bank),
// keep a target altitude, trim speed
export function autopilot(s, want) {
  const inp = { elevator: 0, aileron: 0, rudder: 0, throttle: 0.7, flaps: 0 };
  const bearingErr = Math.atan2(Math.sin(want.heading - s.yaw), Math.cos(want.heading - s.yaw));
  const wantRoll = want.roll ?? 0;
  inp.aileron = Math.max(-1, Math.min(1, bearingErr * 1.8 - (s.roll - wantRoll) * 1.2));
  const altErr = want.alt - s.pos.y;
  const gammaWant = Math.max(-0.2, Math.min(0.2, altErr * 0.004));
  inp.elevator = Math.max(-1, Math.min(1, (gammaWant - Math.atan2(s.vs, Math.max(6, s.v))) * 2.4));
  const spdErr = want.speed - s.v;
  inp.throttle = Math.max(0.2, Math.min(1, 0.62 + spdErr * 0.03));
  return inp;
}

// yaw that flies from (x,z) toward (tx,tz) under our integrator conventions
function yawToward(tx, tz, x, z) {
  return Math.atan2(-(tx - x), -(tz - z));
}

export const SCENES = {
  cover: {
    weather: 'dusk',
    mission: 'rings',
    camera: 'external',
    seconds: 4.2,
    init(mission) {
      const r0 = mission.rings[0].pos;
      // approach from the south over open water; the freeze leaves the plane
      // a few dozen metres short of the ring
      const sx = r0.x - 30, sz = r0.z + 300;
      const s = createFlightState(sx, r0.y + 2, sz, yawToward(r0.x, r0.z, sx, sz));
      s.v = 46; s.pitch = 0.04; s.roll = 0.25; s.rpm = 0.7; s.throttle = 0.7;
      return { s, want: { heading: s.yaw, alt: r0.y, speed: 46, roll: 0.28 } };
    },
    aim(g) {
      const r = g.ringAhead.pos;
      g.want.heading = yawToward(r.x, r.z, g.s.pos.x, g.s.pos.z);
      g.want.alt = r.y;
      g.want.speed = 46;
      g.want.roll = 0.28;
    },
    pose(g, cams, s) {
      // right-rear three-quarter hero view: the plane sits low-left in the
      // foreground banking away from the lens, the lit ring recedes out
      // ahead of its nose with real depth between the two
      const r = g.ringAhead.pos;
      poseExternal(cams, s, null, new THREE.Vector3(4, 3.5, 15),
        new THREE.Vector3(r.x - 5, r.y - 8, r.z - 160));
      cams.external.fov = 60;
      cams.external.updateProjectionMatrix();
    },
  },
  cockpit: {
    weather: 'noon',
    mission: 'courier',
    camera: 'cockpit',
    seconds: 6.0,
    init(mission) {
      const to = STRIPS[2];
      // Sable Flats final approach: 450 m out over the open sea side, where
      // the corridor climbs from water to the strip plateau with real room
      const sx = to.x + Math.cos(to.heading) * 450, sz = to.z + Math.sin(to.heading) * 450;
      const s = createFlightState(sx, to.alt + 62, sz, yawToward(to.x, to.z, sx, sz));
      s.v = 38; s.pitch = 0.07; s.throttle = 0.55; s.rpm = 0.55;
      return { s, want: { heading: s.yaw, alt: to.alt + 60, speed: 36 } };
    },
    aim(g) {
      const to = STRIPS[2];
      g.want.heading = yawToward(to.x, to.z, g.s.pos.x, g.s.pos.z);
      g.want.alt = to.alt + 58 - Math.min(50, g.t * 9);
      g.want.speed = 34;
    },
    flaps: 0.5,
  },
  storm: {
    weather: 'storm',
    mission: 'sar',
    camera: 'chase',
    seconds: 6.0,
    init(mission) {
      const b = mission.boat;
      // 340 m out over the dark water, the flare already in view
      const sx = b.x + 260, sz = b.z - 230;
      const s = createFlightState(sx, 145, sz, yawToward(b.x, b.z, sx, sz));
      s.v = 42; s.pitch = 0.02; s.rpm = 0.66; s.throttle = 0.66;
      return { s, want: { heading: s.yaw, alt: 138, speed: 42 } };
    },
    aim(g) {
      const b = g.mission.boat;
      g.want.heading = yawToward(b.x, b.z, g.s.pos.x, g.s.pos.z);
      g.want.alt = 132;
      g.want.speed = 42;
    },
  },
  delivery: {
    weather: 'noon',
    mission: 'courier',
    camera: 'external',
    seconds: 4.2,
    init(mission) {
      const to = STRIPS[1];
      // short final, flaps full, about to settle onto the gravel
      const sx = to.x - Math.cos(to.heading) * 200, sz = to.z - Math.sin(to.heading) * 200;
      const s = createFlightState(sx, to.alt + 16, sz, yawToward(to.x, to.z, sx, sz));
      s.v = 33; s.pitch = 0.06; s.rpm = 0.5; s.throttle = 0.5;
      mission.cargoTaken = true; // the crate is aboard for this scene
      return { s, want: { heading: s.yaw, alt: to.alt + 8, speed: 31 } };
    },
    aim(g) {
      const to = STRIPS[1];
      g.want.heading = yawToward(to.x, to.z, g.s.pos.x, g.s.pos.z);
      g.want.speed = 30;
      g.want.alt = to.alt + (g.t < 2.4 ? 7 : 1.4); // hold the barrier, then settle
    },
    flaps: 1,
    pose(g, cams, s) {
      // three-point view of the touch-down from the strip's downhill side:
      // perpendicular (+x is uphill here), so the camera clears the slope
      const to = STRIPS[1];
      const nx = -Math.sin(to.heading), nz = Math.cos(to.heading);
      const off = new THREE.Vector3(nx * 42, 11, nz * 42);
      poseExternal(cams, s, null, off, new THREE.Vector3(to.x, to.alt + 2, to.z));
    },
  },
};

export function runSceneStep(game, name) {
  const sc = SCENES[name];
  const g = game.sceneState;
  g.t += game.dt;
  if (sc.aim) sc.aim(g);
  const inp = autopilot(g.s, g.want);
  if (sc.flaps !== undefined) inp.flaps = g.t > 0.5 ? sc.flaps : 0;
  stepFlight(g.s, game.dt, inp);
  game.mission.elapsed += game.dt;
  // freeze the world clock at the end so the render is stable
  if (g.t >= sc.seconds) g.frozen = true;
  return inp;
}

// camera.js — three views that never fight the pilot: a spring-arm chase cam,
// a cockpit view strapped to the airframe, and a fixed external for replays
// of the moment of touchdown.

import * as THREE from '../vendor/three.module.min.js';
import { CAMERA } from './config.js';
import { terrainHeight } from './world.js';

export function createCameras(renderer) {
  const chase = new THREE.PerspectiveCamera(CAMERA.fovChase, 16 / 9, 0.3, 12000);
  const cockpit = new THREE.PerspectiveCamera(CAMERA.fovCockpit, 16 / 9, 0.3, 12000);
  const external = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 12000);
  return { chase, cockpit, external, mode: 'chase' };
}

// q from the flight state's euler angles (yaw outer, pitch, roll inner)
export function bodyQuaternion(q, s) {
  q.setFromEuler(new THREE.Euler(s.pitch, s.yaw, s.roll, 'YXZ'));
  return q;
}

const _off = new THREE.Vector3();
const _want = new THREE.Vector3();
const _look = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

export function updateCameras(cams, s, ac, dt) {
  bodyQuaternion(_q, s);
  const p = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z);

  // chase: behind and above, sprung so it never snaps
  _off.set(0, CAMERA.chaseUp, CAMERA.chaseBack).applyQuaternion(_q);
  _want.copy(p).add(_off);
  // never let the chase camera bury itself in a hillside
  const g = terrainHeight(_want.x, _want.z) + 2.2;
  if (_want.y < g) _want.y = g;
  const k = 1 - Math.exp(-CAMERA.chaseLag * dt);
  cams.chase.position.lerp(_want, k);
  _look.copy(p).add(new THREE.Vector3(0, 1.4, 0));
  cams.chase.lookAt(_look);
  cams.chase.fov = CAMERA.fovChase + Math.min(10, s.v * 0.12);
  cams.chase.updateProjectionMatrix();

  // cockpit: eye at the stick, looking over the nose and a touch down, so a
  // short final shows the strip itself and not a wall of sky
  const [cx, cy, cz] = CAMERA.cockpitEye;
  cams.cockpit.position.set(cx, cy, cz).applyQuaternion(_q).add(p);
  _off.set(0, -0.4, -10).applyQuaternion(_q);
  cams.cockpit.up.copy(_up.applyQuaternion(_q));
  cams.cockpit.lookAt(cams.cockpit.position.clone().add(_off));
}

export function activeCamera(cams) {
  return cams[cams.mode] || cams.chase;
}

export function cycleMode(cams) {
  const order = ['chase', 'cockpit', 'external'];
  cams.mode = order[(order.indexOf(cams.mode) + 1) % order.length];
  return cams.mode;
}

// pose the external camera for a screenshot scene: three-point framing
export function poseExternal(cams, s, ac, offset, lookAt) {
  const p = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z);
  cams.external.position.copy(p).add(offset);
  cams.external.up.set(0, 1, 0);
  cams.external.lookAt(lookAt ?? p.clone().add(new THREE.Vector3(0, 0.8, 0)));
}

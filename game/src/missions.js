// missions.js — the three sorties and their scoring: a courier haul with a
// crate and a time par, a ring course threaded in order, and a storm
// search-and-rescue flown on sole reference. Goals, rings, cargo, grade.

import * as THREE from '../vendor/three.module.min.js';
import { MISSIONS, STRIPS, PALETTE } from './config.js';
import { mulberry32, clamp } from './rng.js';
import { terrainHeight } from './world.js';
import { buildCrate } from './world.js';

const _v = new THREE.Vector3();

export function ringMarker(scene, pos, radius = 14, hot = false) {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.7, 8, 40),
    new THREE.MeshBasicMaterial({ color: hot ? PALETTE.ringHot : PALETTE.ring }),
  );
  g.add(torus);
  g.position.copy(pos);
  g.name = 'ring';
  scene.add(g);
  return { group: g, torus, pos: pos.clone(), done: false };
}

// stand every ring square to the course: its plane perpendicular to the
// approach line, so a pilot (or a chase camera) sees the full lit circle
function orientRings(rings) {
  for (let i = 0; i < rings.length; i++) {
    const from = i === 0 ? rings[i].pos.clone().add(new THREE.Vector3(0, 0, -1)) : rings[i - 1].pos;
    const toward = i + 1 < rings.length ? rings[i + 1].pos : rings[i].pos.clone().add(
      rings[i].pos.clone().sub(from),
    );
    rings[i].group.lookAt(toward);
  }
}

export function createMission(kind, scene, rand0) {
  const def = MISSIONS[kind];
  const rand = mulberry32((rand0 || 1) * 7919 + kind.length);
  const m = {
    kind, def,
    headline: def.label,
    sub: '',
    score: 0,
    scoreText: '',
    rings: [],
    cargo: null,
    flare: null,
    phase: 0,
    elapsed: 0,
    finished: false,
    resultLines: [],
  };

  if (kind === 'courier') {
    const from = STRIPS[0], to = STRIPS[1];
    m.from = from; m.to = to;
    m.phase = 0; // 0 fetch crate, 1 deliver
    m.cargo = buildCrate(scene, from);
    // four checkpoint rings along the great circle between the strips
    for (let i = 1; i <= def.rings; i++) {
      const t = i / (def.rings + 1);
      const x = from.x + (to.x - from.x) * t + Math.sin(t * 6.1) * 160;
      const z = from.z + (to.z - from.z) * t + Math.cos(t * 5.2) * 140;
      const y = clamp(terrainHeight(x, z) + 90 + rand() * 60, 120, 420);
      m.rings.push(ringMarker(scene, new THREE.Vector3(x, y, z), 15));
    }
    orientRings(m.rings);
    m.sub = `Fetch the crate at ${from.name}, deliver ${to.name}`;
  } else if (kind === 'rings') {
    // a figure-eight course over the open south sea, first leg heading
    // north so the mainland skyline sits behind the rings; every ring is
    // at least 70 m over whatever ground it hangs above
    const cx = -1100, cz = 1150;
    for (let i = 0; i < def.rings; i++) {
      const a = Math.PI + (i / def.rings) * Math.PI * 2;
      const r = 460 + Math.sin(a * 2) * 160;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a * 2) * r * 0.6;
      const y = Math.max(115 + (i % 2 === 0 ? 0 : 60) + rand() * 25, terrainHeight(x, z) + 70);
      m.rings.push(ringMarker(scene, new THREE.Vector3(x, y, z), 13));
    }
    orientRings(m.rings);
    m.sub = 'Thread all eight rings, in order';
  } else if (kind === 'sar') {
    // the missing boat and its flare out on open water south-west of the islet
    const boat = new THREE.Vector3(-1450 + rand() * 80, 0.5, 1350 + rand() * 80);
    m.boat = boat;
    const flareGroup = new THREE.Group();
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.2, 2.4, 6),
      new THREE.MeshBasicMaterial({ color: 0x333333 }),
    );
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: PALETTE.flare }),
    );
    glow.position.y = 3.4;
    const light = new THREE.PointLight(PALETTE.flare, 40, 260, 1.6);
    light.position.y = 3.6;
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(6, 1.4, 2.4),
      new THREE.MeshLambertMaterial({ color: 0x36414d }),
    );
    hull.position.y = 0.7;
    flareGroup.add(stalk, glow, light, hull);
    flareGroup.position.copy(boat);
    flareGroup.name = 'flare';
    scene.add(flareGroup);
    m.flare = flareGroup;
    m.sub = 'Find the flare, then land SABLE FLATS';
    const sable = STRIPS[2];
    m.to = sable;
  }
  return m;
}

// proximity to the next live ring, measured through its plane loosely:
// within radius of the centre and between 25 m before and 25 m after
export function updateMission(m, s, dt, hudMsg) {
  m.elapsed += dt;
  const p = _v.set(s.pos.x, s.pos.y, s.pos.z);

  if (m.kind === 'courier') {
    // pick up the crate by flying low over it, deliver by landing on the strip
    if (m.phase === 0) {
      const c = m.cargo.position;
      if (!m.cargoTaken && p.distanceTo(c) < 18 && s.v > 12) {
        m.cargoTaken = true;
        m.cargo.visible = false;
        m.score += 150;
        hudMsg('CRATE SECURED ABOARD', 3);
        m.rings[0]?.torus.material.color.setHex(PALETTE.ringHot);
      }
      m.sub = m.cargoTaken
        ? `Deliver to ${m.to.name} — rings en route count too`
        : `Fetch the crate at ${m.from.name}`;
    }
    // rings light up in order as they are threaded
    advanceRings(m, p, hudMsg, 16);
    // delivery: on the ground, stopped, on the destination strip
    if (m.cargoTaken && s.onGround && s.v < 6 && !m.finished) {
      const d = Math.hypot(s.pos.x - m.to.x, s.pos.z - m.to.z);
      if (d < m.to.len * 0.55) finishCourier(m, s, hudMsg);
    }
  } else if (m.kind === 'rings') {
    advanceRings(m, p, hudMsg, 15);
    if (m.rings.every((r) => r.done) && !m.finished) {
      m.finished = true;
      m.resultLines = ['All eight rings threaded', `Time ${m.elapsed.toFixed(1)} s`];
      hudMsg('COURSE COMPLETE', 4);
    }
  } else if (m.kind === 'sar') {
    if (m.phase === 0) {
      const d = p.distanceTo(_v.set(m.boat.x, 4, m.boat.z));
      if (d < m.def.radius && !m.finished) {
        m.phase = 1;
        m.score += 300;
        hudMsg('SIGNAL FOUND — BOAT SIGHTED', 3.5);
        m.sub = `Report found. Set down on ${m.to.name}`;
      } else {
        m.sub = `Squall visibility. Search the west water for the flare`;
      }
    }
    if (m.phase === 1 && s.onGround && s.v < 6 && !m.finished) {
      const d = Math.hypot(s.pos.x - m.to.x, s.pos.z - m.to.z);
      if (d < m.to.len * 0.55) {
        m.finished = true;
        const timeBonus = Math.round(clamp((360 - m.elapsed) * 4, 0, 900));
        m.score += 400 + timeBonus;
        m.resultLines = [
          'Boat located on sole reference',
          `Set down at ${m.to.name}`,
          `Time ${m.elapsed.toFixed(1)} s`,
        ];
        hudMsg('RESCUE COMPLETE', 4);
      }
    }
  }

  m.scoreText = `SCORE ${m.score} · ${m.elapsed.toFixed(0)}s`;
  return m;
}

function advanceRings(m, p, hudMsg, radius) {
  const next = m.rings.find((r) => !r.done);
  if (!next) return;
  next.torus.material.color.setHex(PALETTE.ringHot);
  if (p.distanceTo(next.pos) < radius + 6) {
    next.done = true;
    next.torus.material.color.setHex(0x4fd6a0);
    m.score += m.kind === 'rings' ? m.def.perRing : 60;
    hudMsg(`RING ${m.rings.filter((r) => r.done).length}/${m.rings.length}`, 1.6);
  }
}

function finishCourier(m, s, hudMsg) {
  m.finished = true;
  const timeScore = Math.round(clamp((m.def.par - m.elapsed) * m.def.scorePerSec, 0, 900));
  const vsPenalty = s.damage * 3;
  const landing = s.damage < 6 ? 'SMOOTH SET-DOWN' : s.damage < 20 ? 'FIRM BUT SAFE' : 'ROUGH — GEAR BENT';
  m.score += 500 + timeScore - vsPenalty;
  m.resultLines = [
    `Crate delivered to ${m.to.name}`,
    `Time ${m.elapsed.toFixed(1)} s (+${timeScore})`,
    `Landing: ${landing}`,
  ];
  hudMsg('PARCEL DELIVERED', 4);
}

// the guide beam: a faint vertical at the next objective so the screenshots
// always have something ahead of the aircraft
export function buildGuideBeam(scene) {
  const mat = new THREE.MeshBasicMaterial({
    color: PALETTE.ring, transparent: true, opacity: 0.14, depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 160, 8, 1, true), mat);
  beam.name = 'guidebeam';
  beam.visible = false;
  scene.add(beam);
  return beam;
}

export function aimGuideBeam(beam, m, s) {
  let target = null;
  if (m.kind === 'courier' && !m.cargoTaken) target = m.cargo.position;
  else if (m.kind === 'sar' && m.phase === 0) target = m.boat;
  else {
    const ring = m.rings.find((r) => !r.done);
    if (ring) target = ring.pos;
    else if (m.to) target = new THREE.Vector3(m.to.x, m.to.alt + 8, m.to.z);
  }
  if (!target) { beam.visible = false; return null; }
  beam.visible = true;
  beam.position.set(target.x, target.y + 80, target.z);
  const dist = Math.hypot(s.pos.x - target.x, s.pos.z - target.z);
  return { target, dist };
}

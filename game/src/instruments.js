// instruments.js — steam gauges painted onto a canvas that is also the
// cockpit panel's texture: attitude indicator, altimeter, airspeed, turn
// coordinator, fuel and RPM. They are drawn *flown*: needles chase the state,
// the horizon card rolls with the plane.

import * as THREE from '../vendor/three.module.min.js';
import { PLANE } from './config.js';
import { clamp } from './rng.js';

const INK = '#e8efe9';
const DIM = 'rgba(210,222,216,0.5)';
const ACCENT = '#37d6c4';
const WARN = '#ffb03a';
const DANGER = '#ff5340';
const FACE = '#10151a';

export function createPanel(w = 512, h = 256) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { cv, ctx, tex, w, h };
}

function dial(ctx, cx, cy, r, label) {
  ctx.fillStyle = FACE;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#39414a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = DIM;
  ctx.font = `10px 'DejaVu Sans Mono', monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r - 6);
}

function tick(ctx, cx, cy, r0, r1, ang) {
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
  ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
  ctx.stroke();
}

function needle(ctx, cx, cy, ang, len, col = '#fff') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-len * 0.18, 0); ctx.lineTo(len, 0); ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.lineWidth = 1;
}

function attitude(ctx, cx, cy, r, s) {
  dial(ctx, cx, cy, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll);
  const ppd = r / 60; // pixels per degree of pitch
  const shift = s.pitch * 57.3 * ppd;
  ctx.fillStyle = '#3f6f9f';
  ctx.fillRect(-r, -r + shift - 0, r * 2, r); // sky
  ctx.fillStyle = '#6b4d2e';
  ctx.fillRect(-r, shift, r * 2, r);          // ground
  ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(-r, shift); ctx.lineTo(r, shift); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '9px monospace';
  ctx.textAlign = 'center';
  for (const deg of [-20, -10, 10, 20]) {
    const y = shift - deg * ppd;
    ctx.fillRect(-14, y - 0.5, 28, 1);
    ctx.fillText(String(Math.abs(deg)), 22, y + 3);
  }
  ctx.restore();
  // fixed wings and top pointer
  ctx.strokeStyle = WARN;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.12);
  ctx.moveTo(cx + r * 0.55, cy); ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.12);
  ctx.stroke();
  ctx.lineWidth = 1;
  if (s.stalled) {
    ctx.fillStyle = DANGER;
    ctx.font = 'bold 11px monospace';
    ctx.fillText('STALL', cx, cy - r + 16);
  }
}

function airspeed(ctx, cx, cy, r, s) {
  dial(ctx, cx, cy, r, 'km/h');
  const kph = s.v * 3.6;
  const maxDeg = 320;
  const ang = (-210 + (clamp(kph, 0, maxDeg) / maxDeg) * 240) * Math.PI / 180;
  for (let v = 0; v <= 300; v += 20) {
    const a = (-210 + (v / maxDeg) * 240) * Math.PI / 180;
    tick(ctx, cx, cy, r * 0.72, r * 0.86, a);
  }
  // green arc: best rate-of-climb band
  ctx.strokeStyle = 'rgba(79,214,160,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, (-210 + (110 / maxDeg) * 240) * Math.PI / 180, (-210 + (170 / maxDeg) * 240) * Math.PI / 180);
  ctx.stroke();
  ctx.lineWidth = 1;
  needle(ctx, cx, cy, ang, r * 0.78, INK);
}

function altimeter(ctx, cx, cy, r, s) {
  dial(ctx, cx, cy, r, 'ALT 100ft');
  const ft = s.pos.y * 3.2808;
  // long hand: 100 ft per revolution; short hand: 1000 ft
  const aLong = ((ft % 1000) / 1000) * Math.PI * 2 - Math.PI / 2;
  const aShort = ((ft % 10000) / 10000) * Math.PI * 2 - Math.PI / 2;
  for (let i = 0; i < 10; i++) tick(ctx, cx, cy, r * 0.75, r * 0.88, (i / 10) * Math.PI * 2 - Math.PI / 2);
  needle(ctx, cx, cy, aShort, r * 0.5, INK);
  needle(ctx, cx, cy, aLong, r * 0.8, WARN);
  ctx.fillStyle = INK;
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(ft)} ft`, cx, cy + r - 16);
}

function turnCoordinator(ctx, cx, cy, r, s) {
  dial(ctx, cx, cy, r, 'TURN');
  // standard rate: 3 deg/s; the ball shows coordination
  const rate = 9.81 * Math.tan(s.roll) / Math.max(8, s.v) * 57.3; // deg/s
  const ang = clamp(rate / 3, -1.6, 1.6) * Math.PI / 4;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-ang);
  ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(r * 0.6, 0); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(-r * 0.62, -3, 5, 6);
  ctx.fillRect(r * 0.62 - 5, -3, 5, 6);
  ctx.restore();
  // slip ball
  const ball = clamp((s.alpha * 0.6 + Math.sin(s.roll) * 0.2) * -1, -1, 1);
  ctx.fillStyle = '#222';
  ctx.fillRect(cx - r * 0.5, cy + r * 0.5, r, 10);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx + ball * r * 0.4, cy + r * 0.5 + 5, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = DIM;
  ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.5); ctx.lineTo(cx, cy + r * 0.5 + 10); ctx.stroke();
}

function fuelRpm(ctx, cx, cy, r, s) {
  dial(ctx, cx, cy, r, 'FUEL / RPM');
  const frac = s.fuel / PLANE.fuelCapacity;
  const col = frac < 0.12 ? DANGER : frac < 0.25 ? WARN : INK;
  needle(ctx, cx, cy, (-200 + frac * 130) * Math.PI / 180, r * 0.7, col);
  needle(ctx, cx, cy, (-20 + s.rpm * 130) * Math.PI / 180, r * 0.6, ACCENT);
  ctx.fillStyle = DIM;
  ctx.font = '9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('L', cx - r * 0.7, cy + 4);
  ctx.fillText('RPM', cx + r * 0.62, cy + 4);
}

export function drawPanel(p, s) {
  const { ctx, w, h } = p;
  ctx.fillStyle = '#181c20';
  ctx.fillRect(0, 0, w, h);
  // rivet line and glare so the panel reads as a physical thing
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(w, 6); ctx.stroke();
  const r = Math.min(w / 6.4, h / 3.1);
  attitude(ctx, r + 14, h / 2, r, s);
  airspeed(ctx, r * 3 + 20, h * 0.3, r * 0.92, s);
  altimeter(ctx, r * 3 + 20, h * 0.72, r * 0.92, s);
  turnCoordinator(ctx, r * 5 + 26, h * 0.3, r * 0.86, s);
  fuelRpm(ctx, r * 5 + 26, h * 0.72, r * 0.86, s);
  p.tex.needsUpdate = true;
}

// the cockpit interior: a panel holding the live gauge texture, yoke, glareshield
export function buildCockpit(scene, panel) {
  const group = new THREE.Group();
  group.name = 'cockpit';
  const mat = new THREE.MeshLambertMaterial({ color: 0x24282c });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.06), mat);
  dash.position.set(0, 1.0, -1.62);
  dash.rotation.x = -0.18;
  group.add(dash);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.38),
    new THREE.MeshBasicMaterial({ map: panel.tex }),
  );
  // NB: the dash box's front skin stands at z=-1.65; the live gauge face has
  // to clear it or it z-fights and reads as a blank black slab
  face.position.set(0, 1.015, -1.66);
  face.rotation.x = -0.18;
  group.add(face);
  const glare = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.22), mat);
  glare.position.set(0, 1.34, -1.6);
  group.add(glare);
  // yoke on a column
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 8), mat);
  col.position.set(0, 0.85, -1.35);
  col.rotation.x = 0.9;
  group.add(col);
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 14, Math.PI), mat);
  yoke.position.set(0, 0.95, -1.42);
  yoke.rotation.x = Math.PI;
  group.add(yoke);
  // side consoles and windscreen posts
  for (const side of [-1, 1]) {
    const console_ = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.9), mat);
    console_.position.set(side * 0.52, 0.72, -1.1);
    group.add(console_);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), mat);
    post.position.set(side * 0.55, 1.5, -1.5);
    post.rotation.z = side * 0.12;
    group.add(post);
  }
  scene.add(group);
  return group;
}

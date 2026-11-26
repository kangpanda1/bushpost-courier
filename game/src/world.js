// world.js — deterministic terrain, water, strips, trees and rocks for the
// fjord archipelago. Everything hangs off terrainHeight(x, z), which flattens
// itself around each landing strip so a runway always sits on level ground.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, STRIPS, PALETTE } from './config.js';
import { fbm, mulberry32, clamp, smoothstep, lerp } from './rng.js';

const S = WORLD.seed;

// island mask: a few lobes of land, open water north and south of them
function landMask(x, z) {
  const lobes = [
    { x: -1400, z: -900, r: 1750, h: 1.0 },   // west mainland
    { x: 700, z: 900, r: 1500, h: 0.92 },     // east mainland
    { x: 1500, z: -1300, r: 1050, h: 0.85 },  // sable island
    { x: -300, z: 250, r: 750, h: 0.6 },      // mid islet
  ];
  let m = 0;
  for (const l of lobes) {
    const dx = (x - l.x) / l.r, dz = (z - l.z) / l.r;
    const d = Math.sqrt(dx * dx + dz * dz);
    m = Math.max(m, l.h * (1 - smoothstep(0.55, 1.05, d)));
  }
  return m;
}

// raw terrain height before strip flattening, metres above sea level
function rawHeight(x, z) {
  const m = landMask(x, z);
  if (m <= 0.001) return -6 - 14 * (0.5 - 0.5 * fbm(x / 1900, z / 1900, S + 77, 3));
  const base = fbm(x / 900, z / 900, S, 4) * 0.5 + 0.5;            // 0..1 rolling
  const ridge = 1 - Math.abs(fbm(x / 480, z / 480, S + 31, 3));     // 0..1 ridges
  const detail = fbm(x / 130, z / 130, S + 91, 4) * 0.5 + 0.5;
  let h = m * (120 * base * base + 260 * ridge * m + 18 * detail);
  // beaches: squeeze the 0..8 m band wider
  if (h < 10) h *= smoothstep(-2, 6, h) * 0.85 + 0.15;
  return h * m;
}

// strip influence: blend the height toward the strip's own plateau altitude
function stripFlatten(x, z, h) {
  for (const st of STRIPS) {
    const dx = x - st.x, dz = z - st.z;
    const c = Math.cos(-st.heading), s = Math.sin(-st.heading);
    const lx = dx * c - dz * s, lz = dx * s + dz * c; // local runway frame
    const along = Math.abs(lx) / (st.len * 0.75), across = Math.abs(lz) / (st.wid * 4);
    const d = Math.max(along, across);
    const infl = 1 - smoothstep(0.6, 1.6, d);
    if (infl > 0) h = lerp(h, st.alt, infl);
  }
  return h;
}

// give every strip a plateau altitude sampled once from the raw terrain
for (const st of STRIPS) st.alt = Math.max(14, rawHeight(st.x, st.z));

export function terrainHeight(x, z) {
  return stripFlatten(x, z, rawHeight(x, z));
}

export function terrainNormalY(x, z) {
  const e = 2.5;
  const hL = terrainHeight(x - e, z), hR = terrainHeight(x + e, z);
  const hD = terrainHeight(x, z - e), hU = terrainHeight(x, z + e);
  const nx = hL - hR, nz = hD - hU, ny = 2 * e;
  const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
  return ny * inv; // cosine of slope from vertical
}

function colorForHeight(h, slope, out) {
  let c;
  if (h < 0.6) c = PALETTE.sand;
  else if (slope < 0.72) c = h < 60 ? PALETTE.grassLow : h < 130 ? PALETTE.grassHigh : PALETTE.tundra;
  else if (slope < 0.5) c = PALETTE.rock;
  else c = PALETTE.tundra;
  if (h > 260) c = PALETTE.snow;
  out.setHex(c, THREE.SRGBColorSpace);
  // cheap slope shading so cliffs read even in flat light
  const shade = 0.82 + 0.18 * slope;
  out.multiplyScalar(shade);
}

export function buildTerrain(scene) {
  const { extent, grid } = WORLD;
  const geo = new THREE.PlaneGeometry(extent * 2, extent * 2, grid, grid);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const norms = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    colorForHeight(pos.getY(i), norms.getY(i), c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  scene.add(mesh);
  return mesh;
}

export function buildWater(scene) {
  const geo = new THREE.PlaneGeometry(WORLD.extent * 2.6, WORLD.extent * 2.6, 28, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhongMaterial({
    color: PALETTE.water, specular: 0x89c4dd, shininess: 60,
    transparent: true, opacity: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;
  mesh.name = 'water';
  scene.add(mesh);
  return mesh;
}

// gentle chop: displace the water vertices on a fixed clock the loop supplies
export function animateWater(mesh, t) {
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, 0.35 * Math.sin(x * 0.02 + t * 1.1) + 0.3 * Math.sin(z * 0.017 - t * 0.9 + x * 0.004));
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// one strip as a local-frame group: runway along local +X, width along local Z
function buildStripGroup(st) {
  const g = new THREE.Group();
  g.position.set(st.x, st.alt, st.z);
  g.rotation.y = -st.heading;
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(st.len, st.wid),
    new THREE.MeshLambertMaterial({ color: PALETTE.strip }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0.12;
  g.add(bed);
  const paintMat = new THREE.MeshBasicMaterial({ color: PALETTE.stripStripe });
  for (let d = -st.len / 2 + 24; d <= st.len / 2 - 24; d += 26) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.7), paintMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(d, 0.16, 0);
    g.add(dash);
  }
  for (const end of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.9), paintMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(end * (st.len / 2 - 8), 0.16, k * (st.wid / 5.5));
      g.add(bar);
    }
  }
  // edge lights: small warm bulbs down both sides
  const lampMat = new THREE.MeshBasicMaterial({ color: PALETTE.runwayLight });
  const lampGeo = new THREE.SphereGeometry(0.42, 6, 5);
  for (let i = 0; i <= 7; i++) {
    const d = -st.len / 2 + (i / 7) * st.len;
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(d, 0.5, side * (st.wid / 2 + 1.4));
      g.add(lamp);
    }
  }
  // hangar and windsock so the strip reads as an operating airfield
  const hangar = new THREE.Mesh(
    new THREE.CylinderGeometry(6, 6, 9, 10, 1, false, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: PALETTE.hangar }),
  );
  hangar.rotation.z = Math.PI / 2;
  hangar.position.set(-st.len * 0.42, 5.9, -20);
  g.add(hangar);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 6),
    new THREE.MeshLambertMaterial({ color: 0x999999 }),
  );
  pole.position.set(st.len * 0.3, 3, st.wid / 2 + 4);
  g.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(0.7, 2.6, 7),
    new THREE.MeshBasicMaterial({ color: 0xff7f27 }),
  );
  sock.rotation.z = Math.PI / 2 + 0.35;
  sock.position.set(st.len * 0.3 + 1.2, 5.6, st.wid / 2 + 4);
  g.add(sock);
  return g;
}

export function buildStrips(scene) {
  const group = new THREE.Group();
  group.name = 'strips';
  for (const st of STRIPS) group.add(buildStripGroup(st));
  scene.add(group);
  return group;
}

export function buildScatter(scene) {
  const rand = mulberry32(S + 555);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.2, 5);
  const pineGeo = new THREE.ConeGeometry(2.6, 9.5, 7);
  const trunkMat = new THREE.MeshLambertMaterial({ color: PALETTE.trunk });
  const pineMat = new THREE.MeshLambertMaterial({ color: PALETTE.pine });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, WORLD.treeCount);
  const canopies = new THREE.InstancedMesh(pineGeo, pineMat, WORLD.treeCount);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: PALETTE.rock });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, WORLD.rockCount);
  const m = new THREE.Matrix4();
  const sv = new THREE.Vector3();
  let ti = 0, ri = 0;
  for (let tries = 0; tries < WORLD.treeCount * 12 && ti < WORLD.treeCount; tries++) {
    const x = (rand() * 2 - 1) * WORLD.extent * 0.96;
    const z = (rand() * 2 - 1) * WORLD.extent * 0.96;
    const h = terrainHeight(x, z);
    if (h < 4 || h > 190) continue;
    if (terrainNormalY(x, z) < 0.82) continue; // only gentle slopes
    let nearStrip = false;
    for (const st of STRIPS) {
      if ((x - st.x) ** 2 + (z - st.z) ** 2 < (st.len * 0.8) ** 2) { nearStrip = true; break; }
    }
    if (nearStrip) continue;
    const sc = 0.7 + rand() * 0.9;
    m.makeScale(sc, sc, sc);
    m.setPosition(x, h + 1.6 * sc, z);
    trunks.setMatrixAt(ti, m);
    m.setPosition(x, h + (3.2 + 4.75) * sc, z);
    canopies.setMatrixAt(ti, m);
    ti++;
  }
  for (let tries = 0; tries < WORLD.rockCount * 14 && ri < WORLD.rockCount; tries++) {
    const x = (rand() * 2 - 1) * WORLD.extent * 0.96;
    const z = (rand() * 2 - 1) * WORLD.extent * 0.96;
    const h = terrainHeight(x, z);
    if (h < 1) continue;
    const sc = 0.8 + rand() * 3.4;
    m.makeRotationY(rand() * Math.PI * 2);
    m.scale(sv.set(sc, sc * (0.6 + rand() * 0.6), sc));
    m.setPosition(x, h + sc * 0.25, z);
    rocks.setMatrixAt(ri, m);
    ri++;
  }
  trunks.count = ti; canopies.count = ti; rocks.count = ri;
  const group = new THREE.Group();
  group.name = 'scatter';
  group.add(trunks, canopies, rocks);
  scene.add(group);
  return group;
}

// the cargo crate a courier run carries, parked beside the pickup strip,
// placed in world coordinates so mission maths can use .position directly
export function buildCrate(scene, strip) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.2, 2.2),
    new THREE.MeshLambertMaterial({ color: PALETTE.crate }),
  );
  const bandMat = new THREE.MeshBasicMaterial({ color: PALETTE.crateBand });
  const bandX = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.3, 0.35), bandMat);
  const bandZ = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.3, 2.3), bandMat);
  g.add(box, bandX, bandZ);
  // local offset in the strip frame, rotated into world
  const lx = strip.len * 0.3, lz = -14;
  const c = Math.cos(-strip.heading), s = Math.sin(-strip.heading);
  g.position.set(strip.x + lx * c - lz * s, strip.alt + 1.15, strip.z + lx * s + lz * c);
  g.rotation.y = -strip.heading;
  g.name = 'crate';
  scene.add(g);
  return g;
}

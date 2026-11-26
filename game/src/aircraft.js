// aircraft.js — the bush plane's mesh: fuselage, wings, struts, tailwheel
// gear and a spinning prop, all built from primitives so it reads as built.

import * as THREE from '../vendor/three.module.min.js';
import { PALETTE } from './config.js';

function lam(color, opts = {}) { return new THREE.MeshLambertMaterial({ color, ...opts }); }

export function buildAircraft(scene) {
  const g = new THREE.Group();
  g.name = 'aircraft';

  const fuseMat = lam(PALETTE.fuselage);
  const darkMat = lam(PALETTE.fuselageDark);
  const wingMat = lam(PALETTE.wing);
  const tipMat = lam(PALETTE.wingTip);
  const strutMat = lam(PALETTE.strut);
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x9fc6d8, specular: 0xffffff, shininess: 90,
    transparent: true, opacity: 0.55,
  });

  // fuselage: a stretched, tapered pod
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 3.4, 6, 12), fuseMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.9, 0.2);
  g.add(body);
  // cowl: a squat cone-nosed cylinder up front, kept LOW so the cockpit eye
  // at 1.5 looks over it — a tall cowl blocks the whole sightline to final
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.46, 1.15, 12), darkMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.set(0, 0.72, -2.6);
  g.add(cowl);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 10), tipMat);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0.72, -3.35);
  g.add(spinner);

  // cabin glasshouse
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.78, 1.5), glassMat);
  canopy.position.set(0, 1.52, -0.9);
  g.add(canopy);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.55), darkMat);
  frame.position.set(0, 1.92, -0.9);
  g.add(frame);

  // high wing with a touch of dihedral, tipped in red
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 1.7), wingMat);
  wing.position.set(0, 1.72, -0.5);
  wing.rotation.z = 0.035;
  g.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.5), tipMat);
    tip.position.set(side * 4.75, 1.72 + side * 0.17, -0.5);
    tip.rotation.z = 0.035;
    g.add(tip);
    // wing strut down to the fuselage
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 6), strutMat);
    strut.position.set(side * 2.3, 0.85, -0.35);
    strut.rotation.z = side * 0.52;
    g.add(strut);
  }

  // tail: fin, rudder, stabiliser, elevator
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 1.05), fuseMat);
  fin.position.set(0, 1.55, 2.35);
  fin.rotation.x = -0.22;
  g.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.11, 0.85), wingMat);
  stab.position.set(0, 1.12, 2.45);
  g.add(stab);
  for (const side of [-1, 1]) {
    const elevTip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.8), tipMat);
    elevTip.position.set(side * 1.75, 1.12, 2.45);
    g.add(elevTip);
  }
  // tailskid
  const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.8, 6), strutMat);
  skid.position.set(0, 0.55, 2.75);
  skid.rotation.x = 0.5;
  g.add(skid);

  // taildragger gear: two fat tundra tyres forward, small wheel aft
  const tireMat = lam(PALETTE.tire);
  const hubMat = lam(PALETTE.hub);
  const gear = new THREE.Group();
  gear.name = 'gear';
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), strutMat);
    leg.position.set(side * 0.75, 0.28, -1.7);
    leg.rotation.z = side * 0.42;
    gear.add(leg);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.19, 8, 14), tireMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(side * 1.08, -0.28, -1.7);
    gear.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 8), hubMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(side * 1.08, -0.28, -1.7);
    gear.add(hub);
  }
  const tailWheel = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), tireMat);
  tailWheel.position.set(0, 0.12, 2.55);
  gear.add(tailWheel);
  g.add(gear);

  // prop: two blades that spin; at speed they fade to a blur disc
  const prop = new THREE.Group();
  prop.name = 'prop';
  prop.position.set(0, 0.72, -3.25);
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.5, 0.05);
  const bladeMat = lam(0x2c2c2c);
  const b1 = new THREE.Mesh(bladeGeo, bladeMat);
  const b2 = new THREE.Mesh(bladeGeo, bladeMat);
  b2.rotation.z = Math.PI;
  prop.add(b1, b2);
  const blur = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 24),
    new THREE.MeshBasicMaterial({ color: 0x555a5e, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  blur.name = 'propblur';
  prop.add(blur);
  g.add(prop);

  // belly cargo strap so the courier role reads on the airframe
  const strap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 2.1), lam(0x8a5a2b));
  strap.position.set(0, 0.24, 0.4);
  g.add(strap);

  scene.add(g);
  return { group: g, prop, blur, gear, canopy };
}

// spin the prop by throttle, blurring it past cruising rpm
export function animateProp(ac, dt, throttle, airspeed) {
  const rpmish = 8 + throttle * 34 + Math.min(airspeed, 80) * 0.12;
  ac.prop.rotation.z += dt * rpmish;
  const blurOn = Math.min(1, Math.max(0, (rpmish - 16) / 14));
  ac.blur.material.opacity = blurOn * 0.4;
}

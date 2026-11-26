// flight-model.js — the point-mass aerodynamics of the bush plane: lift ~ v²,
// a stall that breaks at alphaStall, drag with an induced term, prop torque,
// P-factor yaw, adverse yaw, ground effect, fuel burn and damage bookkeeping.
// Pure maths; the caller owns the THREE objects.

import { PLANE, WORLD } from './config.js';
import { clamp, lerp, smoothstep } from './rng.js';
import { terrainHeight } from './world.js';

const G = 9.81;

export function createFlightState(x, y, z, heading) {
  return {
    pos: { x, y, z },
    // body angles
    pitch: 0.06, roll: 0, yaw: heading,
    // body rates from control inputs
    v: 24, // airspeed m/s
    vs: 0, // vertical speed m/s
    vx: 0, vz: 0, // horizontal ground-track velocity
    rpm: 0.35,     // normalised 0..1 engine
    throttle: 0.55,
    fuel: PLANE.fuelCapacity,
    damage: 0,     // 0..100, airframe
    gearBroken: false,
    flaps: 0,      // 0..1
    onGround: false,
    crashed: false,
    stalled: false,
    groundEffect: 0,
    alpha: 0,
    overload: 1,
    time: 0,
  };
}

function airDensity(y) {
  return PLANE.rho0 * Math.exp(-Math.max(0, y) / PLANE.rhoScale);
}

// control inputs: elevator -1..1, aileron -1..1, rudder -1..1, throttle 0..1
export function stepFlight(s, dt, inp) {
  if (s.crashed) {
    s.time += dt;
    return s;
  }
  s.time += dt;

  // --- engine and fuel -----------------------------------------------------
  const wet = s.fuel <= 0;
  const target = wet ? 0 : inp.throttle;
  s.rpm = lerp(s.rpm, target, clamp(dt * 2.2, 0, 1));
  s.throttle = s.rpm;
  if (!wet) {
    const burn = lerp(PLANE.burnIdle, PLANE.burnMax, s.rpm);
    s.fuel = Math.max(0, s.fuel - burn * dt);
  }

  // --- control authority scales with airspeed ------------------------------
  const q = 0.5 * airDensity(s.pos.y) * s.v * s.v / (PLANE.rho0 * 24 * 24); // ~1 at cruise
  const authority = clamp(q, 0.25, 1.6);

  if (!s.onGround) {
    s.roll += inp.aileron * PLANE.rollRate * authority * dt;
    s.pitch += inp.elevator * PLANE.pitchRate * authority * dt;
    s.yaw += inp.rudder * PLANE.yawRate * authority * dt;
    // prop torque rolls the nose-left plane; P-factor yaws left at high AoA
    s.roll -= PLANE.propTorque * s.rpm * clamp(s.v / 45, 0.2, 1) * dt;
    s.yaw += PLANE.pFactorYaw * s.rpm * clamp(s.pitch, 0, 0.5) * dt;
    // adverse yaw: aileron drag pulls the nose the wrong way
    s.yaw -= inp.aileron * PLANE.adverseYaw * authority * dt;
    // weathervane: rudder trims the sideslip, yaw damper keeps it honest
    const sideslip = Math.atan2(s.vx * Math.cos(s.yaw) - s.vz * Math.sin(s.yaw), Math.max(4, s.v));
    s.yaw -= sideslip * 0.9 * dt;
    // static pitch stability: nose seeks the flight path with a trim offset
    const gamma = Math.atan2(s.vs, Math.max(4, Math.hypot(s.vx, s.vz)));
    s.alpha = s.pitch - gamma;
    s.pitch = lerp(s.pitch, gamma + clamp(s.alpha, -0.2, PLANE.alphaMax), clamp(dt * 1.1, 0, 1));
    // roll drifts back toward level without input (dihedral effect)
    s.roll = lerp(s.roll, 0, clamp(dt * 0.12 * (1 - Math.abs(inp.aileron)), 0, 1));
  } else {
    // ground steering: rudder and nosewheel, pitch held by the elevator
    s.yaw += inp.rudder * 1.1 * clamp(s.v / 12, 0, 1) * dt;
    s.pitch = lerp(s.pitch, 0.09, clamp(dt * 4, 0, 1));
    s.roll = lerp(s.roll, 0, clamp(dt * 6, 0, 1));
    s.alpha = s.pitch;
  }
  // wrap angles
  s.roll = Math.atan2(Math.sin(s.roll), Math.cos(s.roll));
  s.yaw = Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw));
  s.pitch = clamp(s.pitch, -0.9, 1.1);

  // --- lift, drag, stall ----------------------------------------------------
  const rho = airDensity(s.pos.y);
  const clStall = PLANE.clMax * (1 + PLANE.flapLift * s.flaps);
  let cl;
  if (Math.abs(s.alpha) < PLANE.alphaStall) {
    cl = clStall * Math.sin(Math.abs(s.alpha)) * Math.sign(s.alpha) / Math.sin(PLANE.alphaStall) * 0.82;
    s.stalled = false;
  } else {
    const past = clamp((Math.abs(s.alpha) - PLANE.alphaStall) / (PLANE.alphaMax - PLANE.alphaStall), 0, 1);
    cl = Math.sign(s.alpha) * clStall * 0.82 * (1 - 0.55 * past);
    s.stalled = past > 0.35;
  }
  const wingLoad = PLANE.mass * G / PLANE.wingArea;
  const clNeed = clamp(wingLoad / (0.5 * rho * Math.max(1, s.v * s.v)) , 0, clStall * 1.05);
  // in coordinated flight lift mostly fights gravity; blend commanded vs needed
  const clEff = lerp(cl, clNeed * Math.cos(s.roll), 0.75);
  s.overload = clEff * 0.5 * rho * s.v * s.v * PLANE.wingArea / (PLANE.mass * G);

  const cd = PLANE.cd0 + PLANE.inducedK * clEff * clEff + PLANE.flapDownDrag * s.flaps
    + (s.stalled ? 0.06 : 0) + (s.gearBroken ? 0.02 : 0);
  const dynPress = 0.5 * rho * s.v * s.v;
  const drag = dynPress * cd * PLANE.wingArea;
  const thrust = PLANE.maxThrust * s.rpm * clamp(1 - s.v / (PLANE.vNE * 1.35), 0.15, 1);

  // along-path equation
  const gammaF = Math.atan2(s.vs, Math.max(0.5, Math.hypot(s.vx, s.vz)));
  const dV = (thrust - drag) / PLANE.mass - G * Math.sin(gammaF);
  s.v = Math.max(0, s.v + dV * dt);

  // turn rate from bank, at speed; a stall starves the turn
  const coordinated = s.stalled ? 0.35 : 1;
  const turnRate = G * Math.tan(s.roll) / Math.max(8, s.v) * coordinated;
  s.yaw += turnRate * dt;

  // vertical: lift cos bank minus weight, ground effect boots it low
  const agl = s.pos.y - terrainHeight(s.pos.x, s.pos.z);
  s.groundEffect = agl < PLANE.groundEffectBand && !s.onGround
    ? PLANE.groundEffectGain * (1 - agl / PLANE.groundEffectBand) : 0;
  const liftAcc = 0.5 * rho * s.v * s.v * PLANE.wingArea * clEff * (1 + s.groundEffect) / PLANE.mass;
  const dVs = liftAcc * Math.cos(s.roll) - G + thrust * Math.sin(s.pitch) * 0.08;
  s.vs += dVs * dt;
  // we sink with the stall, cushioned by ground effect
  if (s.stalled && agl > 1.5) s.vs = Math.min(s.vs, -3.4);

  // --- integrate position ----------------------------------------------------
  const hs = Math.hypot(s.vx, s.vz) || s.v;
  const track = Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw)); // yaw 0 = north = -z
  const gs = lerp(hs, s.v * Math.cos(gammaF), clamp(dt * 3, 0, 1));
  s.vx = -Math.sin(s.yaw) * gs;
  s.vz = -Math.cos(s.yaw) * gs;
  s.pos.x += s.vx * dt;
  s.pos.z += s.vz * dt;
  s.pos.y += s.vs * dt;

  // --- ground contact --------------------------------------------------------
  const ground = terrainHeight(s.pos.x, s.pos.z);
  const gearH = s.gearBroken ? 0.1 : 0.55;
  if (s.pos.y <= ground + gearH) {
    if (!s.onGround && s.vs < -1 && !s.gearBroken) {
      // touchdown — graded elsewhere, damage booked here
      if (s.vs < PLANE.gearCollapseVs) { s.gearBroken = true; s.damage = Math.min(100, s.damage + 45); }
      else if (s.vs < PLANE.hardVs) s.damage = Math.min(100, s.damage + 12);
      if (s.pitch > PLANE.tailStrikePitch) s.damage = Math.min(100, s.damage + 15);
      if (Math.abs(s.roll) > 0.35) s.damage = Math.min(100, s.damage + 20);
    }
    s.onGround = true;
    s.pos.y = Math.max(s.pos.y, ground + gearH);
    s.vs = Math.max(s.vs, 0);
    // rolling friction and parasite brake
    const fric = (s.gearBroken ? 3.5 : 0.6) + s.v * 0.02;
    s.v = Math.max(0, s.v - fric * dt);
  } else {
    s.onGround = false;
  }

  // terrain collision at speed is a crash
  if (s.pos.y < ground + 0.4 && Math.hypot(s.vx, s.vz) > 22) {
    s.crashed = true;
    s.damage = 100;
    s.pos.y = ground + 0.4;
    s.vs = 0;
  }
  if (s.damage >= 100 && !s.crashed) { s.crashed = true; s.vs = Math.min(s.vs, -2); }

  // keep the world bounded
  const E = WORLD.extent;
  s.pos.x = clamp(s.pos.x, -E, E);
  s.pos.z = clamp(s.pos.z, -E, E);
  s.pos.y = clamp(s.pos.y, -4, 1400);

  return s;
}

// stall margin readout for the HUD warning logic
export function stallMargin(s) {
  return PLANE.alphaStall - Math.abs(s.alpha);
}

// a heading in radians to a compass bearing in degrees, 0..360 clockwise from north.
// yaw 0 points at -z (north); positive yaw turns west in our flight integrator.
export function headingDeg(yaw) {
  const deg = -yaw * 180 / Math.PI;
  return ((deg % 360) + 360) % 360;
}

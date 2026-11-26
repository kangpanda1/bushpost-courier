// config.js — every tunable number and colour of Bushpost Courier in one place.
// Units: metres, seconds, kilograms, newtons. The world is a fjord archipelago;
// the plane is a taildragger bush plane built for short gravel strips.

export const PALETTE = {
  seaDeep: 0x0e2a3f,
  water: 0x2b6d8c,
  waterDeep: 0x16455c,
  sand: 0xc9b78a,
  grassLow: 0x4e7d46,
  grassHigh: 0x6f9455,
  tundra: 0x8a8f7a,
  rock: 0x6b6b6f,
  snow: 0xe8edf2,
  trunk: 0x4a3628,
  pine: 0x2f5233,
  pineDark: 0x24402a,
  strip: 0x55584f,
  stripStripe: 0xf2f2ee,
  runwayLight: 0xffd27a,
  hangar: 0x7a3b2e,
  hangarRoof: 0x99a1a8,
  crate: 0xb07b3e,
  crateBand: 0x6d4a22,
  fuselage: 0xe8a33d,
  fuselageDark: 0xc77f1e,
  wing: 0xf4f1e8,
  wingTip: 0xd94f30,
  strut: 0x2b2b2e,
  tire: 0x242424,
  hub: 0xb8b8bc,
  spinner: 0xd94f30,
  ring: 0x37d6c4,
  ringHot: 0xffe066,
  flare: 0xff5340,
  cloud: 0xfdf6ec,
  skyNoon: [0x7fb2d9, 0x3f6f9f],
  skyDusk: [0x274067, 0xf2b26e],
  skyStorm: [0x5a6168, 0x2a2f36],
  sunDusk: 0xffb066,
  sunNoon: 0xfff3dc,
  stormSun: 0x9aa3ab,
};

export const WORLD = {
  extent: 3400,        // half-size of the terrain grid, metres
  grid: 140,           // terrain segments per side
  seed: 20261126,
  treeCount: 2600,
  cloudCount: 40,
  rockCount: 320,
};

// Named landing strips: centre, heading (rad, runway direction), length, width.
export const STRIPS = [
  { id: 'kaigan', name: 'KAIGAN STRIP', x: -1150, z: -820, heading: 0.62, len: 430, wid: 14 },
  { id: 'morrow', name: 'MORROW POINTE', x: 980, z: 1240, heading: 2.35, len: 380, wid: 13 },
  { id: 'sable', name: 'SABLE FLATS', x: 1420, z: -1350, heading: 4.9, len: 520, wid: 16 },
];

export const PLANE = {
  mass: 780,             // kg all-up with full fuel
  wingArea: 16.2,        // m^2
  clMax: 1.62,           // clean max lift coefficient
  alphaStall: 0.24,      // rad, ~14 deg: lift begins to break
  alphaMax: 0.35,        // rad, ~20 deg: fully stalled beyond
  cd0: 0.032,            // parasite drag
  inducedK: 0.055,       // induced drag factor
  maxThrust: 2650,       // N static
  vNE: 92,               // m/s never-exceed
  rho0: 1.225,           // air density at sea level
  rhoScale: 950,         // density fall-off scale, metres
  rollRate: 2.7,         // rad/s full authority
  pitchRate: 0.9,        // rad/s
  yawRate: 0.6,          // rad/s
  propTorque: 0.55,      // rad/s^2 roll per unit throttle
  pFactorYaw: 0.32,      // rad/s^2 yaw per unit throttle at climb
  adverseYaw: 0.24,      // yaw against roll input
  groundEffectBand: 4.5, // metres AGL where lift boots
  groundEffectGain: 0.42,
  fuelCapacity: 118,     // litres
  burnIdle: 0.0022,      // L/s at idle
  burnMax: 0.095,        // L/s at full throttle
  gearCollapseVs: -5.2,  // m/s vertical speed that breaks the gear
  hardVs: -2.1,          // m/s reads as a hard landing, bends airframe
  tailStrikePitch: 0.30, // rad nose-up beyond this on touchdown scrapes tail
  flapDownDrag: 0.018,   // extra drag with flaps
  flapLift: 0.22,        // extra cl with flaps
};

export const CAMERA = {
  chaseBack: 10.5,
  chaseUp: 3.0,
  chaseLag: 7.5,   // spring rate, 1/s
  cockpitEye: [0, 1.5, -0.55],
  fovChase: 60,
  fovCockpit: 76,
};

export const MISSIONS = {
  courier: {
    label: 'COURIER HAUL',
    blurb: 'Pick the crate at Kaigan Strip, set it on Morrow Pointe before the tank quits.',
    rings: 4,
    par: 250,        // seconds for full time score
    scorePerSec: 6,
  },
  rings: {
    label: 'RING RUN',
    blurb: 'Eight lit rings over the fjord, in order. Thread them; no cutting.',
    rings: 8,
    perRing: 120,
  },
  sar: {
    label: 'STORM RESCUE',
    blurb: 'A fishing boat went dark in the squall. Find its flare on sole reference, then set down on Sable Flats.',
    rings: 2,
    radius: 45,
  },
};

export const HUD = {
  font: "'DejaVu Sans Mono','Liberation Mono',monospace",
  ink: 'rgba(238,244,240,0.95)',
  inkDim: 'rgba(214,224,220,0.55)',
  panel: 'rgba(10,16,14,0.60)',
  warn: '#ffb03a',
  danger: '#ff5340',
  good: '#4fd6a0',
  accent: '#37d6c4',
};

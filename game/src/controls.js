// controls.js — keyboard and mouse trim into one clean input vector:
// elevator/aileron/rudder -1..1, throttle 0..1, flaps 0..1. Axes answer the
// same at any speed; the flight model scales authority, not the input.

import { clamp } from './rng.js';

const KEY = (c) => c; // we key on event.code throughout

export function createControls(canvas) {
  const held = new Set();
  const inp = { elevator: 0, aileron: 0, rudder: 0, throttle: 0.55, flaps: 0 };
  let mousePitch = 0, mouseRoll = 0;
  let mouseActive = false;

  window.addEventListener('keydown', (e) => {
    held.add(KEY(e.code));
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    // discrete levers
    if (e.code === 'KeyT') inp.throttle = clamp(inp.throttle + 0.1, 0, 1);
    if (e.code === 'KeyG') inp.throttle = clamp(inp.throttle - 0.1, 0, 1);
    if (e.code === 'KeyF') inp.flaps = clamp(inp.flaps + 0.5, 0, 1);
    if (e.code === 'KeyV') inp.flaps = clamp(inp.flaps - 0.5, 0, 1);
  });
  window.addEventListener('keyup', (e) => held.delete(KEY(e.code)));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousedown', () => {
    if (!mouseActive && document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
    }
  });
  document.addEventListener('pointerlockchange', () => {
    mouseActive = document.pointerLockElement === canvas;
    if (!mouseActive) { mousePitch = 0; mouseRoll = 0; }
  });
  document.addEventListener('mousemove', (e) => {
    if (!mouseActive) return;
    mousePitch = clamp(mousePitch + e.movementY * -0.0016, -1, 1);
    mouseRoll = clamp(mouseRoll + e.movementX * -0.0016, -1, 1);
  });

  function axis(negCodes, posCodes, scale = 1) {
    let v = 0;
    for (const c of negCodes) if (held.has(c)) v -= scale;
    for (const c of posCodes) if (held.has(c)) v += scale;
    return clamp(v, -1, 1);
  }

  return {
    inp,
    held,
    sample(dt) {
      // keyboard sticks with fine ramp, mouse overrides when locked
      const kbElev = axis(['ArrowUp', 'KeyI'], ['ArrowDown', 'KeyK']);
      const kbRoll = axis(['ArrowLeft', 'KeyJ'], ['ArrowRight', 'KeyL']);
      const kbRudd = axis(['KeyQ'], ['KeyE']);
      const ramp = clamp(dt * 6.5, 0, 1);
      inp.elevator = lerpTo(inp.elevator, mouseActive ? mousePitch : kbElev, ramp);
      inp.aileron = lerpTo(inp.aileron, mouseActive ? mouseRoll : kbRoll, ramp);
      inp.rudder = lerpTo(inp.rudder, kbRudd, ramp);
      // trim release: no input bleeds back to neutral
      if (!mouseActive && kbElev === 0) mousePitch *= 0.9;
      if (!mouseActive && kbRoll === 0) mouseRoll *= 0.9;
      return inp;
    },
    press(c) { return held.has(c); },
  };
}

function lerpTo(cur, target, t) { return cur + (target - cur) * t; }

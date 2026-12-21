// Keyboard and mouse input: mouse position steers like a yoke,
// arrow keys override, W/S work the throttle.
import { clamp } from './flight.js';

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, seenAt: -1e9 };
  const state = { pitch: 0, roll: 0, throttle: 0 };

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    hooks.onKey(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.active = true;
    mouse.seenAt = performance.now();
  });
  canvas.addEventListener('pointerdown', () => hooks.onPointer());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    hooks.onWheel(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });

  function sample(now) {
    let roll = 0, pitch = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (roll === 0 && pitch === 0 && mouse.active && now - mouse.seenAt < 6000) {
      roll = clamp(mouse.x * 1.5, -1, 1);
      pitch = clamp(-mouse.y * 1.35, -1, 1);
      if (Math.abs(roll) < 0.06) roll = 0;
      if (Math.abs(pitch) < 0.06) pitch = 0;
    }
    let throttle = 0;
    if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttle += 1;
    if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) throttle -= 1;
    state.pitch = pitch;
    state.roll = roll;
    state.throttle = throttle;
    return state;
  }

  return { sample, keys };
}

// Dawn Patrol: Archipelago Rings — entry point, game loop,
// screen flow and deterministic screenshot poses (?shot=cover|play|cockpit|end).
import { createFlight, resetFlight, stepFlight } from './flight.js';
import { drawScene } from './render.js';
import { drawEndCard, drawHud, drawPause, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const flight = createFlight();
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

function resize() {
  canvas.width = Math.min(innerWidth, 1920);
  canvas.height = Math.min(innerHeight, 1200);
}
addEventListener('resize', resize);
resize();

function startFlying() {
  if (flight.mode === 'title' || flight.mode === 'landed' || flight.mode === 'crashed') {
    resetFlight(flight);
    audio.start();
    status.textContent = 'Flying. Steer with mouse or arrow keys. Fly through the golden ring.';
  }
}

const input = createInput(canvas, {
  onKey(code) {
    if (code === 'Enter' || code === 'Space') startFlying();
    else if (code === 'KeyR') { resetFlight(flight); audio.start(); }
    else if (code === 'KeyC') flight.camera = flight.camera === 'chase' ? 'cockpit' : 'chase';
    else if (code === 'KeyP' || code === 'Escape') {
      if (flight.mode === 'flying') flight.mode = 'paused';
      else if (flight.mode === 'paused') flight.mode = 'flying';
    } else if (code === 'KeyM') {
      status.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
    }
  },
  onPointer() { startFlying(); },
  onWheel(dir) { flight.throttle = Math.min(1, Math.max(0, flight.throttle + dir * 0.08)); },
});

// Screenshot poses: real game states, frozen mid-flight so the
// maker can capture representative frames of the actual renderer.
function poseForShot(name) {
  Object.assign(flight, createFlight());
  flight.mode = 'flying';
  if (name === 'cover') {
    Object.assign(flight, {
      x: -210, y: 242, z: -190, heading: 0.72, pitch: -0.03, roll: -0.2,
      speed: 74, throttle: 0.72, ringIndex: 0, score: 0, combo: 0, time: 9,
    });
  } else if (name === 'play') {
    Object.assign(flight, {
      x: 880, y: 315, z: 1010, heading: 1.72, pitch: 0.05, roll: 0.58,
      speed: 86, throttle: 0.8, ringIndex: 2, score: 3850, combo: 2, bestCombo: 2, time: 47,
      message: 'Lighthouse Turn  +1450', messageAt: 46.2,
    });
  } else if (name === 'cockpit') {
    Object.assign(flight, {
      camera: 'cockpit',
      x: 6, y: 198, z: -150, heading: 0.01, pitch: -0.02, roll: 0.07,
      speed: 71, throttle: 0.68, ringIndex: 0, score: 0, time: 12,
    });
  } else if (name === 'end') {
    Object.assign(flight, {
      mode: 'landed', grade: 'A — Harbour Hero',
      x: -260, y: 250, z: -520, heading: 0.42, pitch: 0.01, roll: -0.1,
      speed: 66, throttle: 0.55, ringIndex: 12, score: 17450, combo: 12, bestCombo: 9, time: 138,
    });
  }
  return 14.6; // fixed scene clock for repeatable frames
}

let last = performance.now();
let clock = 0;
if (shot) clock = poseForShot(shot);

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    clock += dt;
    if (flight.mode === 'title') {
      // Slow scenic orbit behind the title card.
      flight.heading += dt * 0.07;
      flight.x = Math.sin(clock * 0.07) * 620;
      flight.z = -420 + Math.cos(clock * 0.07) * 380;
      flight.y = 255 + Math.sin(clock * 0.3) * 22;
      flight.roll = -0.28;
      flight.pitch = 0.01;
    } else if (flight.mode === 'flying') {
      const events = [];
      stepFlight(flight, input.sample(now), dt, events);
      for (const e of events) {
        if (e === 'ring') { audio.ring(flight.combo); status.textContent = flight.message; }
        if (e === 'landed') { audio.landed(); status.textContent = `Landed. Score ${flight.score}.`; }
        if (e === 'crashed') { audio.crashed(); status.textContent = 'Crashed. Press R to fly again.'; }
      }
    }
    audio.update(flight.throttle, flight.mode === 'flying');
  }

  const cam = drawScene(ctx, flight, clock);
  if (flight.mode === 'title') drawTitle(ctx, flight, clock);
  else {
    drawHud(ctx, flight, cam, clock);
    if (flight.mode === 'paused') drawPause(ctx);
    if (flight.mode === 'landed' || flight.mode === 'crashed') drawEndCard(ctx, flight);
  }
}
requestAnimationFrame(frame);

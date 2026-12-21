// Flight model and mission state: arcade aerodynamics with lift,
// stall, banking turns, ring scoring and a graded runway landing.
import { RINGS, SCORE, START, WORLD } from './config.js';
import { terrainHeight } from './world.js';

export function createFlight() {
  return {
    mode: 'title',           // title | flying | paused | landed | crashed
    camera: 'chase',         // chase | cockpit
    x: START.x, y: START.y, z: START.z,
    heading: START.heading,  // radians, 0 = north (+z), clockwise
    pitch: 0, roll: 0,
    speed: START.speed,      // metres per second
    throttle: 0.62,
    vy: 0,
    ringIndex: 0,
    score: 0, combo: 0, bestCombo: 0,
    time: 0, message: '', messageAt: -9, lastGain: 0,
    grade: '', stall: false,
  };
}

export function resetFlight(f) {
  Object.assign(f, createFlight(), { mode: 'flying', camera: f.camera });
}

export function forwardVector(f) {
  const cp = Math.cos(f.pitch);
  return { x: Math.sin(f.heading) * cp, y: Math.sin(f.pitch), z: Math.cos(f.heading) * cp };
}

export function stepFlight(f, input, dt, events) {
  if (f.mode !== 'flying') return;
  f.time += dt;

  // Controls: mouse position or keys command pitch and bank.
  const pitchCmd = clamp(input.pitch, -1, 1);
  const rollCmd = clamp(input.roll, -1, 1);
  f.pitch += (pitchCmd * 0.52 - f.pitch) * Math.min(1, dt * 2.6);
  f.roll += (rollCmd * 1.05 - f.roll) * Math.min(1, dt * 3.2);
  f.heading += Math.sin(f.roll) * dt * (0.55 + 26 / Math.max(30, f.speed));
  f.throttle = clamp(f.throttle + input.throttle * dt * 0.55, 0, 1);

  // Energy: thrust, drag, gravity along the flight path.
  const thrust = f.throttle * 46;
  const drag = 0.0038 * f.speed * f.speed + Math.abs(f.roll) * 4;
  f.speed += (thrust - drag - Math.sin(f.pitch) * 30) * dt;
  f.speed = clamp(f.speed, 12, 138);
  f.stall = f.speed < 34;
  const sink = f.stall ? (34 - f.speed) * 0.55 : 0;

  const fwd = forwardVector(f);
  f.x += fwd.x * f.speed * dt;
  f.z += fwd.z * f.speed * dt;
  f.vy = fwd.y * f.speed - sink;
  f.y += f.vy * dt;
  if (f.y > WORLD.ceiling) { f.y = WORLD.ceiling; f.pitch = Math.min(f.pitch, 0); }

  checkRing(f, events);
  checkGround(f, events);
}

function checkRing(f, events) {
  const ring = RINGS[f.ringIndex];
  if (!ring) return;
  const dx = f.x - ring.x, dy = f.y - ring.y, dz = f.z - ring.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < WORLD.ringRadius) {
    const centre = 1 - dist / WORLD.ringRadius;
    f.combo += 1;
    f.bestCombo = Math.max(f.bestCombo, f.combo);
    const gain = SCORE.ringBase + Math.round(SCORE.centreBonus * centre)
      + (f.combo - 1) * SCORE.comboStep;
    f.score += gain;
    f.lastGain = gain;
    f.ringIndex += 1;
    f.message = f.ringIndex >= RINGS.length
      ? 'All rings clear — land at Port Saffron!'
      : `${ring.name}  +${gain}`;
    f.messageAt = f.time;
    events.push('ring');
  }
}

function checkGround(f, events) {
  const ground = Math.max(terrainHeight(f.x, f.z), 0);
  if (f.y > ground + 3) return;
  const rw = WORLD.runway;
  const onRunway = Math.abs(f.x - rw.x) < rw.width / 2 + 6
    && Math.abs(f.z - rw.z) < rw.length / 2;
  const headingErr = Math.abs(angleWrap(f.heading - rw.heading));
  if (f.ringIndex >= RINGS.length && onRunway && headingErr < 0.35
      && Math.abs(f.vy) < 9 && Math.abs(f.roll) < 0.4) {
    const smooth = Math.abs(f.vy) < 4;
    f.score += SCORE.landingBonus + (smooth ? SCORE.smoothLandingBonus : 0);
    f.grade = gradeFor(f);
    f.mode = 'landed';
    events.push('landed');
  } else if (onRunway && Math.abs(f.vy) < 7 && Math.abs(f.roll) < 0.35 && headingErr < 0.4) {
    // A touch-and-go on the strip: roll along it and lift off again.
    f.y = ground + 3.2;
    f.pitch = Math.max(f.pitch, 0.02);
    if (f.messageAt < f.time - 4) {
      f.message = f.ringIndex >= RINGS.length ? 'Touchdown! Roll out…' : 'Touch-and-go! Rings still waiting.';
      f.messageAt = f.time;
    }
  } else {
    f.mode = 'crashed';
    f.grade = 'Down in the drink';
    events.push('crashed');
  }
}

function gradeFor(f) {
  const par = 150;
  if (f.score >= 19000 && f.time < par) return 'S — Dawn Ace';
  if (f.score >= 16000) return 'A — Harbour Hero';
  if (f.score >= 13000) return 'B — Steady Wing';
  return 'C — Home Safe';
}

export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

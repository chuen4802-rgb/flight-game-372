// Procedural archipelago: analytic terrain height, deterministic
// scatter of trees, houses, turbines, boats and clouds.
import { WORLD } from './config.js';

const ISLANDS = [
  { x: 0, z: 350, r: 980, h: 120 },      // home island with the airfield
  { x: 1350, z: 350, r: 850, h: 330 },   // east pine island
  { x: 850, z: -1050, r: 780, h: 300 },  // volcano island
  { x: -650, z: -1250, r: 720, h: 150 }, // south shoals
  { x: -1450, z: -100, r: 880, h: 380 }, // west peak
  { x: -900, z: 1150, r: 760, h: 190 },  // old town island
  { x: 450, z: 1650, r: 700, h: 170 },
  { x: -2100, z: 900, r: 650, h: 240 },
  { x: 2150, z: -650, r: 700, h: 260 },
  { x: 200, z: -2150, r: 800, h: 200 },
];

export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) h += isl.h * Math.exp(-d2 * 1.55);
  }
  // Rolling detail, stronger on high ground so coasts stay smooth.
  const detail = Math.sin(x * 0.0042 + z * 0.0021) * 22
    + Math.sin(x * 0.011 - z * 0.007) * 11
    + Math.cos(z * 0.013 + x * 0.003) * 8;
  h += detail * Math.min(1, Math.max(0, h / 140));
  // Flatten the airfield plateau around the runway.
  const rw = WORLD.runway;
  const dx = Math.abs(x - rw.x), dz = Math.abs(z - rw.z);
  const flat = smoothstep(340, 150, Math.max(dx * 1.5, dz));
  h = h * (1 - flat) + 26 * flat;
  return h;
}

function smoothstep(edge0, edge1, v) {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Small deterministic hash so scatter is stable between frames.
export function hash2(a, b) {
  let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function scatterObjects(cx, cz, radius) {
  const out = [];
  const cell = 95;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const r = hash2(ix, iz);
      const x = ix * cell + hash2(iz, ix + 40) * cell;
      const z = iz * cell + hash2(ix + 80, iz) * cell;
      const h = terrainHeight(x, z);
      const nearRunway = Math.abs(x) < 190 && Math.abs(z) < 480;
      if (h > 14 && h < 240 && !nearRunway && r < 0.62) {
        out.push({ kind: 'tree', x, z, y: h, s: 0.8 + hash2(ix + 7, iz) * 0.9, v: hash2(ix, iz + 9) });
      } else if (h > 24 && h < 120 && !nearRunway && r > 0.93) {
        out.push({ kind: 'house', x, z, y: h, s: 0.9 + hash2(ix + 3, iz) * 0.8, v: hash2(ix + 5, iz + 2) });
      }
    }
  }
  // Port Saffron town: a tidy grid of houses east of the runway.
  for (let i = 0; i < 42; i++) {
    const gx = 300 + (i % 7) * 92 + hash2(i, 31) * 26;
    const gz = -330 + Math.floor(i / 7) * 108 + hash2(17, i) * 30;
    out.push({ kind: 'house', x: gx, z: gz, y: terrainHeight(gx, gz), s: 1.05 + hash2(i, 7) * 0.75, v: hash2(i, 13), town: true });
  }
  // Wind turbines on the south-east hill, lighthouse on the point.
  for (let i = 0; i < 5; i++) {
    const x = 560 + i * 170, z = -980 - (i % 2) * 150;
    out.push({ kind: 'turbine', x, z, y: terrainHeight(x, z), s: 1, v: i * 0.37 });
  }
  out.push({ kind: 'lighthouse', x: 760, z: 1180, y: Math.max(6, terrainHeight(760, 1180)), s: 1, v: 0 });
  out.push({ kind: 'tower', x: 150, z: -190, y: terrainHeight(150, -190), s: 1, v: 0 });
  for (let i = 0; i < 4; i++) {
    const x = -170 + (i % 2) * 340, z = -420 + Math.floor(i / 2) * 190;
    out.push({ kind: 'hangar', x: x > 0 ? x + 60 : x, z, y: terrainHeight(x, z), s: 1, v: i * 0.21 });
  }
  // Sailboats drifting on the channels.
  for (let i = 0; i < 14; i++) {
    const x = -1900 + hash2(i, 51) * 3800;
    const z = -1900 + hash2(61, i) * 3800;
    if (terrainHeight(x, z) < -6) out.push({ kind: 'boat', x, z, y: 0, s: 0.9 + hash2(i, 3) * 0.7, v: hash2(i, 8) });
  }
  return out;
}

export function cloudField(cx, cz, t) {
  const out = [];
  for (let i = 0; i < 46; i++) {
    const span = 5200;
    let x = -span / 2 + hash2(i, 101) * span + t * 6;
    let z = -span / 2 + hash2(202, i) * span;
    x = cx + wrap(x - cx, span);
    z = cz + wrap(z - cz, span);
    out.push({ x, z, y: 520 + hash2(i, 303) * 330, s: 130 + hash2(i, 404) * 230, v: hash2(i, 505) });
  }
  return out;
}

function wrap(v, span) {
  return ((v + span / 2) % span + span) % span - span / 2;
}

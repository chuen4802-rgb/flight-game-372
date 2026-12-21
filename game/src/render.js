// Software 3D renderer on a 2D canvas: painter-sorted terrain mesh,
// sea, scatter objects, rings, runway and the aircraft itself.
import { RINGS, WORLD } from './config.js';
import { cloudField, hash2, scatterObjects, terrainHeight } from './world.js';
import { angleWrap, clamp, forwardVector } from './flight.js';

const SUN = { x: -0.55, y: 0.42, z: 0.72 };

export function makeCamera(f, w, h) {
  const fwd = forwardVector(f);
  let pos;
  if (f.camera === 'cockpit') {
    pos = { x: f.x + fwd.x * 2, y: f.y + 2.2, z: f.z + fwd.z * 2 };
  } else {
    pos = {
      x: f.x - fwd.x * 42,
      y: f.y - fwd.y * 42 + 13,
      z: f.z - fwd.z * 42,
    };
  }
  // Camera basis from heading/pitch, banked by a share of the roll.
  const bank = f.roll * (f.camera === 'cockpit' ? 0.92 : 0.55);
  const ch = Math.cos(f.heading), sh = Math.sin(f.heading);
  const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
  let right = { x: ch, y: 0, z: -sh };
  let up = { x: -sh * sp, y: cp, z: -ch * sp };
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const r2 = { x: right.x * cb + up.x * sb, y: right.y * cb + up.y * sb, z: right.z * cb + up.z * sb };
  const u2 = { x: up.x * cb - right.x * sb, y: up.y * cb - right.y * sb, z: up.z * cb - right.z * sb };
  return {
    pos, right: r2, up: u2, fwd,
    focal: h * 1.05, w, h, cx: w / 2, cy: h * 0.52,
  };
}

export function project(cam, x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 2) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: cam.cx + (cx / cz) * cam.focal,
    y: cam.cy - (cy / cz) * cam.focal,
    z: cz,
    s: cam.focal / cz,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function rgb(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }

const HAZE = [196, 222, 238];
function fogged(color, depth) {
  const t = clamp((depth - 700) / 2600, 0, 0.82);
  return rgb(mix(color, HAZE, t));
}

function terrainColor(h, slope, checker) {
  let c;
  if (h < 2) c = [34, 138, 166];
  else if (h < 9) c = [232, 205, 150];
  else if (h < 55) c = checker ? [104, 172, 88] : [114, 180, 92];
  else if (h < 130) c = checker ? [82, 154, 82] : [92, 162, 86];
  else if (h < 230) c = [92, 138, 88];
  else if (h < 320) c = [128, 124, 112];
  else c = [238, 242, 246];
  const shade = h < 2 ? 1 : clamp(1 - slope * 0.9, 0.58, 1.1);
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

export function drawScene(ctx, f, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const cam = makeCamera(f, w, h);
  drawSky(ctx, cam, f, t);
  drawTerrain(ctx, cam, f, t);
  drawRunway(ctx, cam, t);
  drawObjects(ctx, cam, f, t);
  drawRings(ctx, cam, f, t);
  drawClouds(ctx, cam, f, t);
  drawBirds(ctx, cam, f, t);
  if (f.camera === 'chase') drawAircraft(ctx, f, t, w, h);
  else drawCockpitNose(ctx, f, t, w, h);
  return cam;
}

function drawSky(ctx, cam, f, t) {
  const { w, h } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2a6db4');
  grad.addColorStop(0.42, '#7db8dd');
  grad.addColorStop(0.62, '#cfe8f2');
  grad.addColorStop(0.72, '#ffe3b3');
  grad.addColorStop(1, '#f7c98b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun disc with halo, placed by projecting a far point along SUN.
  const sp = project(cam,
    cam.pos.x + SUN.x * 6000, cam.pos.y + SUN.y * 6000, cam.pos.z + SUN.z * 6000);
  if (sp) {
    const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, h * 0.42);
    halo.addColorStop(0, 'rgba(255,244,200,0.95)');
    halo.addColorStop(0.18, 'rgba(255,214,140,0.55)');
    halo.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, h * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6d8';
    ctx.fill();
  }
  // Distant island silhouettes on the horizon.
  ctx.fillStyle = 'rgba(96,138,172,0.34)';
  for (let i = 0; i < 9; i++) {
    const ang = i * 0.72 + 0.4;
    const p = project(cam, cam.pos.x + Math.sin(ang) * 5200, 60 + hash2(i, 3) * 260, cam.pos.z + Math.cos(ang) * 5200);
    if (!p) continue;
    const bw = h * (0.5 + hash2(i, 8) * 0.7);
    ctx.beginPath();
    ctx.moveTo(p.x - bw / 2, p.y + h * 0.06);
    ctx.quadraticCurveTo(p.x, p.y - h * (0.05 + hash2(i, 5) * 0.09), p.x + bw / 2, p.y + h * 0.06);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTerrain(ctx, cam, f, t) {
  const step = 48, extent = 2350;
  const gx = Math.round(f.x / step) * step;
  const gz = Math.round(f.z / step) * step;
  const n = Math.floor(extent / step);
  const quads = [];
  for (let ix = -n; ix < n; ix++) {
    for (let iz = -n; iz < n; iz++) {
      const x = gx + ix * step, z = gz + iz * step;
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h01 = terrainHeight(x, z + step), h11 = terrainHeight(x + step, z + step);
      const avg = (h00 + h10 + h01 + h11) / 4;
      const pts = [
        project(cam, x, Math.max(h00, -2), z),
        project(cam, x + step, Math.max(h10, -2), z),
        project(cam, x + step, Math.max(h11, -2), z + step),
        project(cam, x, Math.max(h01, -2), z + step),
      ];
      if (pts.some((p) => !p)) continue;
      const depth = (pts[0].z + pts[2].z) / 2;
      const slope = Math.abs(h10 - h00) / step + Math.abs(h01 - h00) / step;
      quads.push({ pts, depth, avg, slope, checker: (ix + iz) % 2 === 0 });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    let c = terrainColor(q.avg, q.slope, q.checker);
    // Sun glitter path on the sea.
    if (q.avg < 2 && hash2(Math.round(q.pts[0].x / 7), Math.round(q.pts[0].y / 7)) > 0.93) {
      c = mix(c, [255, 230, 170], 0.35);
    }
    poly(ctx, q.pts, fogged(c, q.depth));
  }
}

function drawRunway(ctx, cam, t) {
  const rw = WORLD.runway;
  const y = 27;
  const hw = rw.width / 2, hl = rw.length / 2;
  const corners = [
    project(cam, rw.x - hw - 26, y - 0.4, rw.z - hl - 30),
    project(cam, rw.x + hw + 26, y - 0.4, rw.z - hl - 30),
    project(cam, rw.x + hw + 26, y - 0.4, rw.z + hl + 30),
    project(cam, rw.x - hw - 26, y - 0.4, rw.z + hl + 30),
  ];
  if (corners.every(Boolean)) poly(ctx, corners, fogged([120, 170, 96], corners[0].z));
  const strip = [
    project(cam, rw.x - hw, y, rw.z - hl),
    project(cam, rw.x + hw, y, rw.z - hl),
    project(cam, rw.x + hw, y, rw.z + hl),
    project(cam, rw.x - hw, y, rw.z + hl),
  ];
  if (!strip.every(Boolean)) return;
  poly(ctx, strip, fogged([52, 56, 64], strip[0].z));
  // Threshold piano keys, centreline dashes and edge lights.
  const quad = (x0, z0, x1, z1, color) => {
    const pts = [
      project(cam, x0, y + 0.15, z0), project(cam, x1, y + 0.15, z0),
      project(cam, x1, y + 0.15, z1), project(cam, x0, y + 0.15, z1),
    ];
    if (pts.every(Boolean)) poly(ctx, pts, color);
  };
  for (let i = 0; i < 6; i++) {
    const x = rw.x - hw + 6 + i * ((rw.width - 12) / 6);
    quad(x, rw.z - hl + 8, x + 6, rw.z - hl + 52, 'rgba(245,248,250,0.95)');
    quad(x, rw.z + hl - 52, x + 6, rw.z + hl - 8, 'rgba(245,248,250,0.95)');
  }
  for (let z = -hl + 80; z < hl - 70; z += 62) {
    quad(rw.x - 2.2, rw.z + z, rw.x + 2.2, rw.z + z + 34, 'rgba(250,250,240,0.92)');
  }
  for (let z = -hl; z <= hl; z += 64) {
    for (const sx of [-hw - 5, hw + 5]) {
      const p = project(cam, rw.x + sx, y + 1.5, rw.z + z);
      if (!p) continue;
      const r = clamp(p.s * 1.6, 1.2, 6);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a8'; ctx.fill();
    }
  }
  // PAPI lights beside the near threshold.
  for (let i = 0; i < 4; i++) {
    const p = project(cam, rw.x - hw - 16 - i * 7, y + 2, rw.z - hl + 120);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.2, 1.6, 8), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ff5545' : '#ffffff'; ctx.fill();
  }
}

function drawObjects(ctx, cam, f, t) {
  const objs = scatterObjects(f.x, f.z, 1750)
    .map((o) => ({ o, p: project(cam, o.x, o.y, o.z) }))
    .filter((e) => e.p && e.p.z < 2400 && e.p.x > -160 && e.p.x < cam.w + 160 && e.p.y > -160 && e.p.y < cam.h + 160)
    .sort((a, b) => b.p.z - a.p.z);
  for (const { o, p } of objs) {
    const s = p.s;
    if (o.kind === 'tree') drawTree(ctx, p, s, o);
    else if (o.kind === 'house') drawHouse(ctx, p, s, o);
    else if (o.kind === 'hangar') drawHangar(ctx, p, s, o);
    else if (o.kind === 'tower') drawTower(ctx, p, s);
    else if (o.kind === 'lighthouse') drawLighthouse(ctx, p, s, t);
    else if (o.kind === 'turbine') drawTurbine(ctx, p, s, o, t);
    else if (o.kind === 'boat') drawBoat(ctx, p, s, o, t);
  }
}

function shadow(ctx, p, wdt) {
  ctx.beginPath();
  ctx.ellipse(p.x + wdt * 0.35, p.y, wdt, wdt * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,50,40,0.22)';
  ctx.fill();
}

function drawTree(ctx, p, s, o) {
  const hgt = 17 * o.s * s;
  if (hgt < 2.5) return;
  shadow(ctx, p, hgt * 0.42);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(p.x - hgt * 0.045, p.y - hgt * 0.32, hgt * 0.09, hgt * 0.32);
  const greens = ['#2e7d46', '#3c9455', '#57a75a', '#2a6e52'];
  ctx.fillStyle = greens[Math.floor(o.v * 4) % 4];
  for (let i = 0; i < 3; i++) {
    const wdt = hgt * (0.62 - i * 0.15);
    const base = p.y - hgt * (0.22 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(p.x - wdt / 2, base);
    ctx.lineTo(p.x, base - hgt * 0.42);
    ctx.lineTo(p.x + wdt / 2, base);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, p, s, o) {
  const wdt = 26 * o.s * s, hgt = 15 * o.s * s;
  if (wdt < 3) return;
  shadow(ctx, p, wdt * 0.62);
  const walls = ['#f3e2c2', '#f7f0e2', '#eec9a8', '#dfe9ee', '#f2d7d7'];
  const roofs = ['#b5502f', '#8f4a34', '#5d7d8c', '#a83e32', '#74584a'];
  ctx.fillStyle = walls[Math.floor(o.v * 5) % 5];
  ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(p.x + wdt * 0.18, p.y - hgt, wdt * 0.32, hgt);
  ctx.fillStyle = roofs[Math.floor(o.v * 7) % 5];
  ctx.beginPath();
  ctx.moveTo(p.x - wdt * 0.62, p.y - hgt);
  ctx.lineTo(p.x, p.y - hgt - wdt * 0.38);
  ctx.lineTo(p.x + wdt * 0.62, p.y - hgt);
  ctx.closePath(); ctx.fill();
  if (wdt > 14) {
    ctx.fillStyle = '#ffe9a0';
    ctx.fillRect(p.x - wdt * 0.3, p.y - hgt * 0.68, wdt * 0.17, hgt * 0.3);
    ctx.fillRect(p.x + wdt * 0.13, p.y - hgt * 0.68, wdt * 0.17, hgt * 0.3);
  }
}

function drawHangar(ctx, p, s, o) {
  const wdt = 74 * s, hgt = 30 * s;
  if (wdt < 4) return;
  shadow(ctx, p, wdt * 0.6);
  ctx.fillStyle = '#9db4bd';
  ctx.beginPath();
  ctx.moveTo(p.x - wdt / 2, p.y);
  ctx.quadraticCurveTo(p.x, p.y - hgt * 1.7, p.x + wdt / 2, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6d8894';
  ctx.fillRect(p.x - wdt * 0.3, p.y - hgt * 0.82, wdt * 0.6, hgt * 0.82);
}

function drawTower(ctx, p, s) {
  const wdt = 20 * s, hgt = 58 * s;
  if (wdt < 3) return;
  shadow(ctx, p, wdt * 0.8);
  ctx.fillStyle = '#e8e2d4';
  ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
  ctx.fillStyle = '#274b5e';
  ctx.fillRect(p.x - wdt * 0.78, p.y - hgt - wdt * 0.72, wdt * 1.56, wdt * 0.78);
  ctx.fillStyle = '#9fd8e8';
  ctx.fillRect(p.x - wdt * 0.68, p.y - hgt - wdt * 0.6, wdt * 1.36, wdt * 0.42);
  ctx.fillStyle = '#c33';
  ctx.fillRect(p.x - wdt / 2, p.y - hgt * 0.55, wdt, hgt * 0.09);
}

function drawLighthouse(ctx, p, s, t) {
  const wdt = 17 * s, hgt = 74 * s;
  if (wdt < 3) return;
  shadow(ctx, p, wdt);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1e8' : '#d8402e';
    const y0 = p.y - (hgt / 5) * (i + 1);
    const ww = wdt * (1 - i * 0.09);
    ctx.fillRect(p.x - ww / 2, y0, ww, hgt / 5 + 1);
  }
  ctx.fillStyle = '#22303a';
  ctx.fillRect(p.x - wdt * 0.42, p.y - hgt - wdt * 0.66, wdt * 0.84, wdt * 0.66);
  const glow = 0.55 + 0.45 * Math.sin(t * 2.2);
  ctx.beginPath();
  ctx.arc(p.x, p.y - hgt - wdt * 0.33, wdt * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,240,170,${glow})`;
  ctx.fill();
}

function drawTurbine(ctx, p, s, o, t) {
  const hgt = 92 * s;
  if (hgt < 5) return;
  ctx.strokeStyle = 'rgba(240,246,248,0.95)';
  ctx.lineWidth = Math.max(1, 3.4 * s);
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt); ctx.stroke();
  const hubY = p.y - hgt;
  ctx.lineWidth = Math.max(1, 2.6 * s);
  for (let i = 0; i < 3; i++) {
    const a = t * 1.7 + o.v * 6 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x, hubY);
    ctx.lineTo(p.x + Math.cos(a) * hgt * 0.42, hubY + Math.sin(a) * hgt * 0.42);
    ctx.stroke();
  }
}

function drawBoat(ctx, p, s, o, t) {
  const wdt = 30 * o.s * s;
  if (wdt < 3) return;
  const bob = Math.sin(t * 1.3 + o.v * 9) * wdt * 0.03;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(p.x - wdt * 0.7, p.y + wdt * 0.06, wdt * 0.75, wdt * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a3b2a';
  ctx.beginPath();
  ctx.moveTo(p.x - wdt / 2, p.y + bob);
  ctx.lineTo(p.x + wdt / 2, p.y + bob);
  ctx.lineTo(p.x + wdt * 0.32, p.y + wdt * 0.2 + bob);
  ctx.lineTo(p.x - wdt * 0.32, p.y + wdt * 0.2 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - wdt * 0.95 + bob);
  ctx.lineTo(p.x, p.y + bob);
  ctx.lineTo(p.x + wdt * 0.46, p.y + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.moveTo(p.x - wdt * 0.04, p.y - wdt * 0.8 + bob);
  ctx.lineTo(p.x - wdt * 0.04, p.y + bob);
  ctx.lineTo(p.x - wdt * 0.4, p.y + bob);
  ctx.closePath(); ctx.fill();
}

function drawRings(ctx, cam, f, t) {
  const items = RINGS.map((ring, i) => ({ ring, i, p: project(cam, ring.x, ring.y, ring.z) }))
    .filter((e) => e.p)
    .sort((a, b) => b.p.z - a.p.z);
  for (const { ring, i, p } of items) {
    const done = i < f.ringIndex;
    const active = i === f.ringIndex;
    if (done && p.z > 900) continue;
    // Ring plane faces the course direction: use the segment to next ring.
    const next = RINGS[i + 1] || { x: WORLD.runway.x, z: WORLD.runway.z };
    const prev = RINGS[i - 1] || { x: 0, z: -300 };
    let ax = next.x - prev.x, az = next.z - prev.z;
    const len = Math.hypot(ax, az) || 1;
    ax /= len; az /= len;
    const rx = az, rz = -ax; // ring's horizontal radius direction
    const R = WORLD.ringRadius;
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const px = ring.x + rx * Math.cos(a) * R;
      const pz = ring.z + rz * Math.cos(a) * R;
      const py = ring.y + Math.sin(a) * R;
      pts.push(project(cam, px, py, pz));
    }
    if (pts.some((q) => !q)) continue;
    const pulse = active ? 1 + Math.sin(t * 4) * 0.14 : 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.closePath();
    if (active) {
      ctx.strokeStyle = 'rgba(255,170,30,0.35)';
      ctx.lineWidth = clamp(p.s * 13 * pulse, 3, 34);
      ctx.stroke();
      ctx.strokeStyle = '#ffb52e';
      ctx.lineWidth = clamp(p.s * 6.5 * pulse, 2, 18);
      ctx.stroke();
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = clamp(p.s * 2.4, 1, 7);
      ctx.stroke();
      // Corner beacons on the active ring.
      for (let k = 0; k < 4; k++) {
        const q = pts[k * 10];
        ctx.beginPath();
        ctx.arc(q.x, q.y, clamp(p.s * 4.4, 2, 11), 0, Math.PI * 2);
        ctx.fillStyle = '#fff7dd'; ctx.fill();
        ctx.strokeStyle = '#e07b12'; ctx.lineWidth = 2; ctx.stroke();
      }
    } else {
      ctx.strokeStyle = done ? 'rgba(90,220,150,0.55)' : 'rgba(90,200,235,0.75)';
      ctx.lineWidth = clamp(p.s * 4.5, 1.4, 12);
      ctx.stroke();
    }
  }
}

function drawClouds(ctx, cam, f, t) {
  const clouds = cloudField(f.x, f.z, t)
    .map((c) => ({ c, p: project(cam, c.x, c.y, c.z) }))
    .filter((e) => e.p && e.p.z > 260)
    .sort((a, b) => b.p.z - a.p.z);
  for (const { c, p } of clouds) {
    const wdt = c.s * p.s * 0.82;
    if (wdt < 12 || p.x < -wdt || p.x > cam.w + wdt) continue;
    const alpha = clamp(1.25 - p.z / 3200, 0.18, 0.78);
    for (let i = 0; i < 6; i++) {
      const ox = (hash2(i, c.v * 97) - 0.5) * wdt * 1.15;
      const oy = (hash2(c.v * 57, i) - 0.5) * wdt * 0.2;
      const r = wdt * (0.2 + hash2(i + 3, c.v * 31) * 0.17);
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.35, r * 0.1, p.x + ox, p.y + oy, r);
      g.addColorStop(0, `rgba(255,255,255,${alpha})`);
      g.addColorStop(0.75, `rgba(248,242,238,${alpha * 0.75})`);
      g.addColorStop(1, 'rgba(240,235,235,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x + ox, p.y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBirds(ctx, cam, f, t) {
  ctx.strokeStyle = 'rgba(30,45,60,0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const bx = f.x + Math.sin(t * 0.11 + i * 1.7) * 420;
    const bz = f.z + Math.cos(t * 0.09 + i * 2.3) * 420;
    const by = f.y + 55 + Math.sin(t + i) * 14;
    const p = project(cam, bx, by, bz);
    if (!p || p.z > 900) continue;
    const s = clamp(p.s * 3.4, 2, 12);
    const flap = Math.sin(t * 7 + i * 1.9) * s * 0.55;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.25, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.25, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

// The hero aircraft, drawn from the chase camera: a cream-and-crimson
// high-wing tourer with spinning prop, glass canopy and nav lights.
export function drawAircraft(ctx, f, t, w, h) {
  const cx = w / 2, cy = h * 0.585;
  const u = h / 720;               // design unit at 720p
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.roll * 0.45);
  const bob = Math.sin(t * 2.1) * 2.2 * u;
  ctx.translate(0, bob);

  // Wing with crimson tips and aileron lines.
  const wing = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 26 * u, -16 * u);
    ctx.lineTo(dir * 252 * u, -34 * u);
    ctx.lineTo(dir * 262 * u, -16 * u);
    ctx.lineTo(dir * 250 * u, 2 * u);
    ctx.lineTo(dir * 30 * u, 12 * u);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -36 * u, 0, 14 * u);
    g.addColorStop(0, '#fdf6e3');
    g.addColorStop(1, '#e8d9b8');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,0.45)';
    ctx.lineWidth = 1.6 * u;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 196 * u, -30 * u);
    ctx.lineTo(dir * 252 * u, -34 * u);
    ctx.lineTo(dir * 262 * u, -16 * u);
    ctx.lineTo(dir * 250 * u, 2 * u);
    ctx.lineTo(dir * 200 * u, -2 * u);
    ctx.closePath();
    ctx.fillStyle = '#c62f3b';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(dir * 120 * u, -24 * u);
    ctx.lineTo(dir * 124 * u, 6 * u);
    ctx.stroke();
  };
  wing(-1); wing(1);

  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-88 * u, 66 * u); ctx.lineTo(88 * u, 66 * u);
  ctx.lineTo(76 * u, 84 * u); ctx.lineTo(-76 * u, 84 * u);
  ctx.closePath();
  ctx.fillStyle = '#f3e7c8'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.4)'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7 * u, 86 * u); ctx.lineTo(0, 6 * u); ctx.lineTo(9 * u, 86 * u);
  ctx.closePath();
  ctx.fillStyle = '#c62f3b'; ctx.fill();

  // Fuselage: tapered body seen from behind-above.
  const body = ctx.createLinearGradient(-34 * u, 0, 34 * u, 0);
  body.addColorStop(0, '#d9c9a3');
  body.addColorStop(0.32, '#fff8e6');
  body.addColorStop(0.62, '#f7ecd2');
  body.addColorStop(1, '#cbb98f');
  ctx.beginPath();
  ctx.moveTo(0, -72 * u);
  ctx.bezierCurveTo(30 * u, -66 * u, 36 * u, -26 * u, 30 * u, 18 * u);
  ctx.bezierCurveTo(24 * u, 58 * u, 12 * u, 84 * u, 0, 88 * u);
  ctx.bezierCurveTo(-12 * u, 84 * u, -24 * u, 58 * u, -30 * u, 18 * u);
  ctx.bezierCurveTo(-36 * u, -26 * u, -30 * u, -66 * u, 0, -72 * u);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(110,82,44,0.5)'; ctx.lineWidth = 1.8 * u; ctx.stroke();

  // Crimson cheatline.
  ctx.beginPath();
  ctx.moveTo(-31 * u, 8 * u);
  ctx.quadraticCurveTo(0, 20 * u, 31 * u, 8 * u);
  ctx.lineTo(29 * u, 22 * u);
  ctx.quadraticCurveTo(0, 34 * u, -29 * u, 22 * u);
  ctx.closePath();
  ctx.fillStyle = '#c62f3b'; ctx.fill();

  // Glass canopy with sky reflection and pilot silhouette.
  const glass = ctx.createLinearGradient(0, -64 * u, 0, -6 * u);
  glass.addColorStop(0, '#bfe6f5');
  glass.addColorStop(0.5, '#4d84a8');
  glass.addColorStop(1, '#274b63');
  ctx.beginPath();
  ctx.moveTo(0, -64 * u);
  ctx.bezierCurveTo(21 * u, -60 * u, 25 * u, -34 * u, 21 * u, -10 * u);
  ctx.quadraticCurveTo(0, -2 * u, -21 * u, -10 * u);
  ctx.bezierCurveTo(-25 * u, -34 * u, -21 * u, -60 * u, 0, -64 * u);
  ctx.closePath();
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,55,0.65)'; ctx.lineWidth = 2 * u; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-8 * u, -42 * u, 6 * u, 13 * u, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -26 * u, 7.5 * u, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24,32,42,0.8)'; ctx.fill();

  // Wheel spats and struts.
  for (const dir of [-1, 1]) {
    ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 4 * u;
    ctx.beginPath();
    ctx.moveTo(dir * 18 * u, 26 * u); ctx.lineTo(dir * 44 * u, 58 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(dir * 46 * u, 62 * u, 9 * u, 15 * u, dir * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#c62f3b'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,20,28,0.6)'; ctx.lineWidth = 1.4 * u; ctx.stroke();
  }

  // Propeller blur disc ahead of the nose.
  ctx.beginPath();
  ctx.ellipse(0, -78 * u, 58 * u, 13 * u, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,52,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,52,0.35)'; ctx.lineWidth = 2 * u; ctx.stroke();
  const pa = t * 42;
  ctx.strokeStyle = 'rgba(35,38,46,0.75)'; ctx.lineWidth = 5 * u;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -54 * u, -78 * u + Math.sin(pa) * -11 * u);
  ctx.lineTo(Math.cos(pa) * 54 * u, -78 * u + Math.sin(pa) * 11 * u);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -78 * u, 7 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#8c1f2a'; ctx.fill();

  // Navigation lights: red left, green right, strobing white tail.
  const strobe = (t % 1.1) < 0.09;
  const light = (x, y, color, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  };
  light(-258 * u, -18 * u, 'rgba(255,60,60,0.95)', 5 * u);
  light(258 * u, -18 * u, 'rgba(60,255,140,0.95)', 5 * u);
  if (strobe) light(0, 86 * u, 'rgba(255,255,255,0.98)', 6 * u);
  ctx.restore();
}

export function drawCockpitNose(ctx, f, t, w, h) {
  const u = h / 720;
  // Engine cowling and prop arc over the panel.
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h * 0.86);
  ctx.quadraticCurveTo(w / 2, h * 0.66, w * 0.64, h * 0.86);
  ctx.lineTo(w * 0.64, h);
  ctx.lineTo(w * 0.36, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(w * 0.36, 0, w * 0.64, 0);
  g.addColorStop(0, '#a82330');
  g.addColorStop(0.5, '#d8404c');
  g.addColorStop(1, '#8c1f2a');
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.72, 118 * u, 118 * u, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(40,44,52,0.16)';
  ctx.lineWidth = 7 * u; ctx.stroke();
  const pa = t * 42;
  ctx.strokeStyle = 'rgba(35,38,46,0.4)';
  ctx.lineWidth = 7 * u;
  ctx.beginPath();
  ctx.moveTo(w / 2 - Math.cos(pa) * 114 * u, h * 0.72 - Math.sin(pa) * 114 * u);
  ctx.lineTo(w / 2 + Math.cos(pa) * 114 * u, h * 0.72 + Math.sin(pa) * 114 * u);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.72, 11 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#5c1420'; ctx.fill();
  // Window pillars (drawn before the HUD so instruments stay readable).
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + dir * w * 0.5, 0);
    ctx.lineTo(w / 2 + dir * w * 0.44, 0);
    ctx.lineTo(w / 2 + dir * w * 0.365, h * 0.82);
    ctx.lineTo(w / 2 + dir * w * 0.5, h * 0.86);
    ctx.closePath();
    ctx.fillStyle = '#1d2733'; ctx.fill();
  }
}

export { angleWrap };

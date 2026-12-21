// Instrument HUD: compass tape, speed and altitude tapes, ring
// guidance arrow, minimap, cockpit gauge panel and menu screens.
import { RINGS, WORLD } from './config.js';
import { angleWrap, clamp } from './flight.js';
import { project } from './render.js';

const INK = '#eaf6ff';
const PANEL = 'rgba(10,26,40,0.62)';
const GOLD = '#ffb52e';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,240,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,20,35,0.55)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function headingDeg(f) {
  return ((f.heading * 180) / Math.PI % 360 + 360) % 360;
}

export function drawHud(ctx, f, cam, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const u = h / 720;
  drawCompassTape(ctx, f, w, u);
  drawTape(ctx, 26 * u, h * 0.3, 92 * u, h * 0.4, f.speed * 1.944, 'KT', 10, u, f.stall);
  drawTape(ctx, w - 118 * u, h * 0.3, 92 * u, h * 0.4, f.y * 3.281, 'FT', 100, u, false);
  drawMissionCard(ctx, f, w, u);
  if (f.camera !== 'cockpit') { drawThrottle(ctx, f, w, h, u); drawMinimap(ctx, f, w, h, u, t); }
  else drawScoreCard(ctx, f, w, u);
  if (f.mode === 'flying') drawGuidance(ctx, f, cam, w, h, u, t);
  if (f.camera === 'cockpit') drawGaugePanel(ctx, f, w, h, u);
  if (f.stall && f.mode === 'flying') {
    if (Math.floor(t * 3) % 2 === 0) text(ctx, '⚠ STALL — nose down, add power', w / 2, h * 0.2, 30 * u, '#ff6b5e');
  }
  if (f.time - f.messageAt < 3.2 && f.message) {
    const a = clamp(1 - (f.time - f.messageAt - 2.4) / 0.8, 0, 1);
    ctx.globalAlpha = a;
    panel(ctx, w / 2 - 300 * u, h * 0.155, 600 * u, 52 * u, 26 * u);
    text(ctx, f.message, w / 2, h * 0.155 + 27 * u, 27 * u, '#ffe9b0');
    ctx.globalAlpha = 1;
  }
}

function drawCompassTape(ctx, f, w, u) {
  const bw = 520 * u, x = w / 2 - bw / 2, y = 18 * u, bh = 54 * u;
  panel(ctx, x, y, bw, bh);
  const hdg = headingDeg(f);
  const pxPerDeg = bw / 90;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 12); ctx.clip();
  for (let d = -50; d <= 50; d += 5) {
    const deg = Math.round((hdg + d) / 5) * 5;
    const off = ((deg - hdg + 540) % 360) - 180;
    const px = w / 2 + off * pxPerDeg;
    const norm = ((deg % 360) + 360) % 360;
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[norm];
    ctx.strokeStyle = 'rgba(220,240,255,0.8)';
    ctx.lineWidth = norm % 45 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + bh - (norm % 45 === 0 ? 16 : 10) * u);
    ctx.lineTo(px, y + bh - 3 * u);
    ctx.stroke();
    if (card) text(ctx, card, px, y + 17 * u, (norm % 90 === 0 ? 24 : 17) * u, norm === 0 ? '#ff8a7a' : INK);
    else if (norm % 30 === 0) text(ctx, String(norm / 10), px, y + 16 * u, 15 * u, 'rgba(200,228,248,0.9)');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 9 * u, y - 2);
  ctx.lineTo(w / 2 + 9 * u, y - 2);
  ctx.lineTo(w / 2, y + 12 * u);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y + bh + 20 * u, 21 * u, '#ffe9b0');
}

function drawTape(ctx, x, y, w, h, value, unit, step, u, warn) {
  panel(ctx, x, y, w, h);
  const range = step * 8;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
  const base = Math.floor((value - range / 2) / step) * step;
  for (let v = base; v < value + range / 2 + step; v += step) {
    const py = y + h / 2 - ((v - value) / range) * h;
    ctx.strokeStyle = 'rgba(200,230,250,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + w - 16 * u, py); ctx.lineTo(x + w - 4 * u, py); ctx.stroke();
    if (v >= 0) text(ctx, String(Math.round(v)), x + w / 2 - 8 * u, py, 16 * u, 'rgba(210,235,252,0.95)');
  }
  ctx.restore();
  // Centre readout lozenge.
  ctx.beginPath();
  ctx.roundRect(x - 4 * u, y + h / 2 - 24 * u, w + 8 * u, 48 * u, 9 * u);
  ctx.fillStyle = warn ? 'rgba(150,30,25,0.92)' : 'rgba(8,34,54,0.94)';
  ctx.fill();
  ctx.strokeStyle = warn ? '#ff8a7a' : GOLD;
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(Math.round(value)), x + w / 2, y + h / 2 - 7 * u, 27 * u, '#ffffff');
  text(ctx, unit, x + w / 2, y + h / 2 + 15 * u, 13 * u, '#ffd98a');
}

function drawMissionCard(ctx, f, w, u) {
  const x = 22 * u, y = 18 * u, bw = 300 * u, bh = 104 * u;
  panel(ctx, x, y, bw, bh);
  text(ctx, 'DAWN PATROL', x + 18 * u, y + 24 * u, 19 * u, GOLD, 'left');
  const ring = RINGS[f.ringIndex];
  const goal = ring ? `Ring ${f.ringIndex + 1}/${RINGS.length} · ${ring.name}` : 'Land at Port Saffron RWY 36';
  text(ctx, goal, x + 18 * u, y + 52 * u, 19 * u, INK, 'left', 600);
  // Ring progress pips.
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath();
    ctx.arc(x + 24 * u + i * 22 * u, y + 82 * u, 7.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = i < f.ringIndex ? '#5ad68c' : i === f.ringIndex ? GOLD : 'rgba(180,215,240,0.35)';
    ctx.fill();
  }
}

function drawThrottle(ctx, f, w, h, u) {
  const bw = 300 * u, x = 22 * u, y = h - 58 * u;
  panel(ctx, x, y, bw, 40 * u, 10 * u);
  text(ctx, 'THR', x + 34 * u, y + 21 * u, 16 * u, '#ffd98a');
  const bx = x + 66 * u, bwid = bw - 84 * u;
  ctx.beginPath(); ctx.roundRect(bx, y + 11 * u, bwid, 18 * u, 9 * u);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, y + 11 * u, bwid * f.throttle, 18 * u, 9 * u);
  const g = ctx.createLinearGradient(bx, 0, bx + bwid, 0);
  g.addColorStop(0, '#57c785'); g.addColorStop(0.75, '#ffb52e'); g.addColorStop(1, '#ff6b5e');
  ctx.fillStyle = g; ctx.fill();
}

function fmtTime(s) {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function drawMinimap(ctx, f, w, h, u, t) {
  const r = 104 * u, cx = w - r - 24 * u, cy = h - r - 24 * u;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,52,84,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,240,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 3 * u, 0, Math.PI * 2); ctx.clip();
  const scale = r / 2300;
  const mx = (x) => cx + (x - f.x) * scale;
  const mz = (z) => cy - (z - f.z) * scale;
  // Island blobs.
  ctx.fillStyle = 'rgba(110,190,110,0.75)';
  for (const [ix, iz, ir] of [[0, 350, 900], [1350, 350, 780], [850, -1050, 700], [-1450, -100, 800], [-900, 1150, 680], [-650, -1250, 640]]) {
    ctx.beginPath(); ctx.arc(mx(ix), mz(iz), ir * scale, 0, Math.PI * 2); ctx.fill();
  }
  // Runway tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx(0) - 2.5 * u, mz(0) - 16 * u, 5 * u, 32 * u);
  // Rings.
  RINGS.forEach((ring, i) => {
    ctx.beginPath();
    ctx.arc(mx(ring.x), mz(ring.z), (i === f.ringIndex ? 8 + Math.sin(t * 5) * 2 : 5.5) * u, 0, Math.PI * 2);
    ctx.fillStyle = i < f.ringIndex ? '#5ad68c' : i === f.ringIndex ? GOLD : 'rgba(120,210,245,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,30,50,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  });
  // Aircraft arrow.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -13 * u); ctx.lineTo(8 * u, 9 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-8 * u, 9 * u);
  ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#c62f3b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, cy - r + 14 * u, 16 * u, '#ffd98a');
  // Score block above the map.
  const bw = 250 * u, x = w - bw - 22 * u, y = 18 * u;
  panel(ctx, x, y, bw, 104 * u);
  text(ctx, 'SCORE', x + bw - 18 * u, y + 22 * u, 15 * u, '#ffd98a', 'right');
  text(ctx, f.score.toLocaleString('en-US'), x + bw - 18 * u, y + 50 * u, 32 * u, '#ffffff', 'right');
  text(ctx, `⏱ ${fmtTime(f.time)}   combo ×${Math.max(1, f.combo)}`, x + bw - 18 * u, y + 84 * u, 18 * u, INK, 'right', 600);
}

function drawScoreCard(ctx, f, w, u) {
  const bw = 250 * u, x = w - bw - 22 * u, y = 18 * u;
  panel(ctx, x, y, bw, 104 * u);
  text(ctx, 'SCORE', x + bw - 18 * u, y + 22 * u, 15 * u, '#ffd98a', 'right');
  text(ctx, f.score.toLocaleString('en-US'), x + bw - 18 * u, y + 50 * u, 32 * u, '#ffffff', 'right');
  text(ctx, `⏱ ${fmtTime(f.time)}   combo ×${Math.max(1, f.combo)}`, x + bw - 18 * u, y + 84 * u, 18 * u, INK, 'right', 600);
}

function drawGuidance(ctx, f, cam, w, h, u, t) {
  const ring = RINGS[f.ringIndex];
  const target = ring || { x: WORLD.runway.x, y: 60, z: WORLD.runway.z - 260 };
  const dx = target.x - f.x, dz = target.z - f.z;
  const dist = Math.hypot(dx, dz, (target.y ?? f.y) - f.y);
  const p = project(cam, target.x, target.y ?? 60, target.z);
  const onScreen = p && p.x > 60 && p.x < w - 60 && p.y > 90 * u && p.y < h - 60;
  if (onScreen) {
    // Diamond marker over the target when it is in view.
    const s = (15 + Math.sin(t * 5) * 2.5) * u;
    ctx.save();
    ctx.translate(p.x, p.y - 74 * u);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4 * u;
    ctx.strokeRect(-s / 1.6, -s / 1.6, s * 1.25, s * 1.25);
    ctx.restore();
    text(ctx, `${Math.round(dist)} m`, p.x, p.y - 108 * u, 19 * u, '#ffe9b0');
  } else {
    // Edge arrow pointing toward the target.
    const bearing = Math.atan2(dx, dz);
    const rel = angleWrap(bearing - f.heading);
    const ax = w / 2 + Math.sin(rel) * w * 0.34;
    const ay = h * 0.34 - Math.cos(rel) * h * 0.1 + (rel > Math.PI / 2 || rel < -Math.PI / 2 ? h * 0.22 : 0);
    ctx.save();
    ctx.translate(clamp(ax, 90 * u, w - 90 * u), clamp(ay, 130 * u, h - 140 * u));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -26 * u); ctx.lineTo(17 * u, 14 * u); ctx.lineTo(0, 5 * u); ctx.lineTo(-17 * u, 14 * u);
    ctx.closePath();
    ctx.fillStyle = GOLD; ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,0,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    text(ctx, `${ring ? ring.name : 'Runway'} · ${Math.round(dist)} m`,
      clamp(ax, 130 * u, w - 130 * u), clamp(ay, 130 * u, h - 140 * u) + 44 * u, 19 * u, '#ffe9b0');
  }
}

// Six-pack style gauge panel for the cockpit camera.
export function drawGaugePanel(ctx, f, w, h, u) {
  // Glareshield and panel body.
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.845);
  ctx.quadraticCurveTo(w / 2, h * 0.775, w, h * 0.845);
  ctx.lineTo(w, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, h * 0.78, 0, h);
  g.addColorStop(0, '#3a4653');
  g.addColorStop(0.25, '#232d38');
  g.addColorStop(1, '#141c25');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  const gy = h * 0.915, gr = 52 * u;
  const gauge = (cx, label, drawFace) => {
    ctx.beginPath(); ctx.arc(cx, gy, gr, 0, Math.PI * 2);
    ctx.fillStyle = '#0d141c'; ctx.fill();
    ctx.strokeStyle = '#8fa5b5'; ctx.lineWidth = 3 * u; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, gy, gr - 4 * u, 0, Math.PI * 2); ctx.clip();
    drawFace(cx);
    ctx.restore();
    text(ctx, label, cx, gy + gr - 13 * u, 13.5 * u, '#cfe4f2', 'center', 600);
  };
  const needle = (cx, frac, color = '#ffb52e') => {
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, gy);
    ctx.lineTo(cx + Math.cos(a) * gr * 0.78, gy + Math.sin(a) * gr * 0.78);
    ctx.strokeStyle = color; ctx.lineWidth = 4 * u; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, gy, 6 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#e8eef2'; ctx.fill();
  };
  const ticks = (cx, n) => {
    ctx.strokeStyle = 'rgba(220,238,250,0.85)'; ctx.lineWidth = 2 * u;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * 0.75 + (i / n) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * gr * 0.82, gy + Math.sin(a) * gr * 0.82);
      ctx.lineTo(cx + Math.cos(a) * gr * 0.94, gy + Math.sin(a) * gr * 0.94);
      ctx.stroke();
    }
  };
  const xs = [0.5 - 0.30, 0.5 - 0.185, 0.5 - 0.07, 0.5 + 0.07, 0.5 + 0.185, 0.5 + 0.30].map((v) => v * w);
  gauge(xs[0], 'AIRSPEED KT', (cx) => { ticks(cx, 8); needle(cx, (f.speed * 1.944) / 280); });
  gauge(xs[1], 'ATTITUDE', (cx) => {
    ctx.save();
    ctx.translate(cx, gy);
    ctx.rotate(-f.roll);
    ctx.fillStyle = '#3f8fc4'; ctx.fillRect(-gr, -gr + f.pitch * gr * 1.4, gr * 2, gr);
    ctx.fillStyle = '#8a6238'; ctx.fillRect(-gr, f.pitch * gr * 1.4, gr * 2, gr);
    ctx.restore();
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4 * u;
    ctx.beginPath();
    ctx.moveTo(cx - gr * 0.55, gy); ctx.lineTo(cx - gr * 0.18, gy);
    ctx.lineTo(cx, gy + gr * 0.14); ctx.lineTo(cx + gr * 0.18, gy); ctx.lineTo(cx + gr * 0.55, gy);
    ctx.stroke();
  });
  gauge(xs[2], 'ALTITUDE FT', (cx) => { ticks(cx, 10); needle(cx, ((f.y * 3.281) % 1000) / 1000); });
  gauge(xs[3], 'HEADING', (cx) => {
    ctx.save();
    ctx.translate(cx, gy);
    ctx.rotate(-f.heading);
    for (const [lab, deg] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      text(ctx, lab, Math.cos(a) * gr * 0.66, Math.sin(a) * gr * 0.66, 17 * u, lab === 'N' ? '#ff8a7a' : INK);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx, gy - gr * 0.92); ctx.lineTo(cx - 6 * u, gy - gr * 0.72); ctx.lineTo(cx + 6 * u, gy - gr * 0.72);
    ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
    text(ctx, `${Math.round(headingDeg(f))}°`, cx, gy + gr * 0.34, 17 * u, '#ffe9b0');
  });
  gauge(xs[4], 'VERT SPEED', (cx) => { ticks(cx, 6); needle(cx, 0.5 + clamp(f.vy / 40, -0.5, 0.5), '#7fe0a8'); });
  gauge(xs[5], 'RPM ×100', (cx) => { ticks(cx, 8); needle(cx, 0.25 + f.throttle * 0.7, '#ff9a7a'); });
  // Yoke.
  ctx.strokeStyle = '#10161e'; ctx.lineWidth = 13 * u;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.quadraticCurveTo(w / 2, h * 0.94, w / 2 - 52 * u, h * 0.925);
  ctx.moveTo(w / 2, h);
  ctx.quadraticCurveTo(w / 2, h * 0.94, w / 2 + 52 * u, h * 0.925);
  ctx.stroke();
}

export function drawTitle(ctx, f, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height, u = h / 720;
  ctx.fillStyle = 'rgba(6,22,38,0.38)';
  ctx.fillRect(0, 0, w, h);
  const bw = 760 * u, bh = 520 * u, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  panel(ctx, x, y, bw, bh, 24 * u);
  text(ctx, '✈  DAWN PATROL', w / 2, y + 74 * u, 64 * u, '#ffffff');
  text(ctx, 'ARCHIPELAGO RINGS', w / 2, y + 128 * u, 34 * u, GOLD);
  text(ctx, 'Thread 12 golden rings over the islands at sunrise,', w / 2, y + 186 * u, 23 * u, INK, 'center', 500);
  text(ctx, 'then grease the landing at Port Saffron.', w / 2, y + 218 * u, 23 * u, INK, 'center', 500);
  const rows = [
    ['Mouse / ← → ↑ ↓', 'steer and climb'],
    ['W / S or Shift / Ctrl', 'throttle up / down'],
    ['C', 'chase ⇄ cockpit camera'],
    ['P pause · R restart · M sound', ''],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, w / 2 - 40 * u, y + 278 * u + i * 38 * u, 21 * u, '#ffe9b0', 'right', 600);
    text(ctx, v, w / 2 - 16 * u, y + 278 * u + i * 38 * u, 21 * u, INK, 'left', 500);
  });
  const pulse = 1 + Math.sin(t * 4) * 0.03;
  ctx.save();
  ctx.translate(w / 2, y + bh - 58 * u);
  ctx.scale(pulse, pulse);
  ctx.beginPath(); ctx.roundRect(-190 * u, -30 * u, 380 * u, 60 * u, 30 * u);
  ctx.fillStyle = '#c62f3b'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.5 * u; ctx.stroke();
  text(ctx, '▶  CLICK OR PRESS ENTER TO FLY', 0, 2 * u, 23 * u, '#ffffff');
  ctx.restore();
}

export function drawEndCard(ctx, f) {
  const w = ctx.canvas.width, h = ctx.canvas.height, u = h / 720;
  ctx.fillStyle = 'rgba(6,22,38,0.42)';
  ctx.fillRect(0, 0, w, h);
  const bw = 680 * u, bh = 470 * u, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  panel(ctx, x, y, bw, bh, 24 * u);
  const won = f.mode === 'landed';
  text(ctx, won ? '🛬  LANDED!' : '🌊  SPLASHDOWN', w / 2, y + 70 * u, 52 * u, won ? '#8ff0b3' : '#ff9a8a');
  text(ctx, f.grade || '', w / 2, y + 122 * u, 30 * u, GOLD);
  const lines = [
    ['Rings cleared', `${f.ringIndex} / ${RINGS.length}`],
    ['Best combo', `×${Math.max(1, f.bestCombo)}`],
    ['Flight time', fmtTime(f.time)],
    ['FINAL SCORE', f.score.toLocaleString('en-US')],
  ];
  lines.forEach(([k, v], i) => {
    const ly = y + 186 * u + i * 52 * u;
    const last = i === lines.length - 1;
    text(ctx, k, w / 2 - 30 * u, ly, last ? 27 * u : 23 * u, last ? GOLD : INK, 'right', 600);
    text(ctx, v, w / 2 + 6 * u, ly, last ? 34 * u : 25 * u, '#ffffff', 'left');
  });
  ctx.beginPath(); ctx.roundRect(w / 2 - 200 * u, y + bh - 78 * u, 400 * u, 56 * u, 28 * u);
  ctx.fillStyle = '#c62f3b'; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.5 * u; ctx.stroke();
  text(ctx, '↻  PRESS R TO FLY AGAIN', w / 2, y + bh - 49 * u, 23 * u, '#ffffff');
}

export function drawPause(ctx) {
  const w = ctx.canvas.width, h = ctx.canvas.height, u = h / 720;
  ctx.fillStyle = 'rgba(6,22,38,0.45)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, '⏸  PAUSED', w / 2, h / 2 - 26 * u, 52 * u, '#ffffff');
  text(ctx, 'Press P to resume · R to restart', w / 2, h / 2 + 30 * u, 24 * u, INK, 'center', 500);
}

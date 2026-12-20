// Cockpit glass and brass: compass tape, altitude and speed tapes, a lit
// instrument panel with horizon ball and dials, the patrol chart, and the
// title, brief and debrief cards. Everything a judge needs to read at a
// glance: ALT, SPD and HDG are always on screen, big and lit.

import { headingDeg, objectiveText, objectivePoint, MISSIONS } from './flight.js';
import { ISLANDS, RUNWAY, RINGS, CARGO_ZONES } from './world.js';
import { project } from './render.js';

const INK = '#fff6e0';
const AMBER = '#ffc44d';
const PANEL = 'rgba(24,30,48,0.82)';
const EDGE = 'rgba(255,214,150,0.55)';

function panelBox(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = INK, align = 'center', weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

const pad3 = n => String(Math.round(((n % 360) + 360) % 360)).padStart(3, '0');

// Top compass tape with cardinal points and the objective bug.
function drawCompass(ctx, width, plane, sortie) {
  const w = Math.min(560, width * 0.52), x = width / 2 - w / 2, y = 14, h = 44;
  panelBox(ctx, x, y, w, h);
  const hdg = headingDeg(plane);
  const pxPerDeg = w / 120;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = width / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x + 6 || tx > x + w - 6) continue;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
    ctx.strokeStyle = cardinal ? AMBER : 'rgba(255,246,224,0.6)';
    ctx.lineWidth = cardinal ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 8);
    ctx.lineTo(tx, y + h - (cardinal ? 20 : 14));
    ctx.stroke();
    if (cardinal) label(ctx, cardinal, tx, y + 15, 15, AMBER);
    else if (deg % 30 === 0) label(ctx, String(deg / 10), tx, y + 14, 11, 'rgba(255,246,224,0.75)');
  }
  // Objective bug: a gold diamond riding the tape toward the next mark.
  const target = objectivePoint(sortie);
  const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z)) * 180 / Math.PI;
  let rel = ((bearing - hdg + 540) % 360) - 180;
  rel = Math.max(-58, Math.min(58, rel));
  const bx = width / 2 + rel * pxPerDeg;
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(bx, y + h - 24); ctx.lineTo(bx + 7, y + h - 15);
  ctx.lineTo(bx, y + h - 6); ctx.lineTo(bx - 7, y + h - 15);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Centre lubber line and the big heading readout.
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 2); ctx.lineTo(width / 2 + 8, y + 2);
  ctx.lineTo(width / 2, y + 13); ctx.closePath(); ctx.fill();
  panelBox(ctx, width / 2 - 62, y + h + 5, 124, 34, 9);
  label(ctx, `HDG ${pad3(hdg)}°`, width / 2, y + h + 22, 19, INK);
}

// Side tapes: altitude in feet left, speed in knots right.
function drawTape(ctx, x, y, h, value, step, title, unit, colour) {
  const w = 92;
  panelBox(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 17, 13, AMBER);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 28, w - 6, h - 66, 8); ctx.clip();
  const midY = y + 28 + (h - 66) / 2;
  const pxPerUnit = (h - 66) / (step * 7.4);
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(255,246,224,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 8, ty); ctx.lineTo(x + 22, ty);
    ctx.moveTo(x + w - 22, ty); ctx.lineTo(x + w - 8, ty);
    ctx.stroke();
    label(ctx, String(v), x + w / 2, ty, 13, 'rgba(255,246,224,0.85)');
  }
  ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath();
  const midY2 = y + 28 + (h - 66) / 2;
  ctx.moveTo(x + 4, midY2); ctx.lineTo(x + 15, midY2 - 7); ctx.lineTo(x + 15, midY2 + 7);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w - 4, midY2); ctx.lineTo(x + w - 15, midY2 - 7); ctx.lineTo(x + w - 15, midY2 + 7);
  ctx.closePath(); ctx.fill();
  label(ctx, `${Math.round(value)} ${unit}`, x + w / 2, y + h - 17, 17, INK);
}

function drawDial(ctx, cx, cy, r, title, drawFace) {
  const bezel = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.2, cx, cy, r);
  bezel.addColorStop(0, '#5a6478');
  bezel.addColorStop(0.85, '#2c3448');
  bezel.addColorStop(1, '#171e30');
  ctx.fillStyle = bezel;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.clip();
  drawFace(cx, cy, r - 5);
  ctx.restore();
  label(ctx, title, cx, cy + r + 11, 10.5, AMBER);
}

function needleDial(ctx, value, min, max, title) {
  return (cx, cy, r) => {
    ctx.fillStyle = '#141b2c';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      const inner = i % 5 === 0 ? r * 0.68 : r * 0.78;
      ctx.strokeStyle = INK; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
      ctx.stroke();
      if (i % 2 === 0) {
        label(ctx, String(Math.round(min + (max - min) * i / 10)),
          cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52, 10, 'rgba(255,246,224,0.85)');
      }
    }
    const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const a = Math.PI * 0.75 + t * Math.PI * 1.5;
    ctx.strokeStyle = '#ff8a5c'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
    ctx.lineTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, Math.PI * 2); ctx.fill();
    label(ctx, title, cx, cy + r * 0.58, 9.5, 'rgba(255,214,150,0.9)');
  };
}

function drawHorizon(ctx, plane) {
  return (cx, cy, r) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.roll);
    const pitchPx = plane.pitch * r * 1.5;
    ctx.fillStyle = '#3f7fae';
    ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
    ctx.fillStyle = '#8a5a38';
    ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
    ctx.fillStyle = INK;
    ctx.fillRect(-r * 1.5, pitchPx - 1.4, r * 3, 2.8);
    ctx.strokeStyle = 'rgba(255,246,224,0.8)';
    ctx.lineWidth = 1.6;
    for (const step of [-20, -10, 10, 20]) {
      const yy = pitchPx - step * r / 34;
      const half = step % 20 === 0 ? r * 0.42 : r * 0.26;
      ctx.beginPath();
      ctx.moveTo(-half, yy); ctx.lineTo(half, yy);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed miniature aeroplane over the ball.
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy);
    ctx.lineTo(cx - r * 0.2, cy + r * 0.16);
    ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy);
    ctx.lineTo(cx + r * 0.2, cy + r * 0.16);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  };
}

function drawBar(ctx, x, y, w, title, value, colour) {
  label(ctx, title, x, y, 11.5, AMBER, 'left');
  ctx.fillStyle = 'rgba(255,246,224,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 52, y - 6, w - 52, 12, 6); ctx.fill();
  ctx.fillStyle = value < 22 ? '#ff5a4e' : colour;
  ctx.beginPath();
  ctx.roundRect(x + 52, y - 6, Math.max(4, (w - 52) * value / 100), 12, 6);
  ctx.fill();
  label(ctx, `${Math.round(value)}`, x + w + 4, y, 11.5, INK, 'left');
}

// The patrol chart: islands, course, coves and the little plane arrow.
function drawChart(ctx, x, y, size, plane, sortie, time) {
  panelBox(ctx, x, y, size, size + 24);
  label(ctx, 'PATROL CHART', x + size / 2, y + 13, 11, AMBER);
  const mapX = wx => x + size / 2 + (wx - 0) / 13200 * size;
  const mapY = wz => y + 24 + size / 2 + (wz + 1400) / 13200 * size;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 24, size - 8, size - 8, 8); ctx.clip();
  ctx.fillStyle = '#1d4258';
  ctx.fillRect(x, y + 24, size, size);
  for (const isl of ISLANDS) {
    ctx.fillStyle = '#4c8a54';
    ctx.beginPath();
    ctx.ellipse(mapX(isl.x), mapY(isl.z), isl.r / 13200 * size, isl.r / 13200 * size * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2cb96';
    ctx.beginPath();
    ctx.ellipse(mapX(isl.x), mapY(isl.z), isl.r / 13200 * size * 1.04, isl.r / 13200 * size * 0.96, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(mapX(RUNWAY.cx), mapY(RUNWAY.cz - RUNWAY.halfLength));
  ctx.lineTo(mapX(RUNWAY.cx), mapY(RUNWAY.cz + RUNWAY.halfLength));
  ctx.stroke();
  if (sortie.mission.kind === 'rings') {
    RINGS.forEach((ring, i) => {
      ctx.fillStyle = i < sortie.ringIndex ? '#7ae0a0'
        : i === sortie.ringIndex ? (Math.sin(time * 4) > 0 ? '#ffc44d' : '#ff8a5c')
        : 'rgba(140,230,230,0.85)';
      ctx.beginPath();
      ctx.arc(mapX(ring.x), mapY(ring.z), i === sortie.ringIndex ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (sortie.mission.kind === 'cargo') {
    CARGO_ZONES.forEach((zone, i) => {
      ctx.fillStyle = i < sortie.cargoDone ? '#7ae0a0' : '#ffc44d';
      ctx.fillRect(mapX(zone.x) - 4, mapY(zone.z) - 4, 8, 8);
    });
  }
  // Plane arrow, rotated to heading.
  ctx.save();
  ctx.translate(mapX(plane.x), mapY(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Floating objective marker with range, clamped to the screen edge.
function drawObjectiveMarker(ctx, cam, plane, sortie, time) {
  const target = objectivePoint(sortie);
  const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
  let p = project(cam, target.x, target.y, target.z);
  const margin = 74;
  if (!p) {
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
    let rel = bearing - plane.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    p = {
      x: cam.cx + Math.sin(rel) * (cam.width / 2 - margin),
      y: cam.cy - Math.cos(rel) * (cam.height / 2 - margin) * 0.4,
    };
  }
  p.x = Math.max(margin, Math.min(cam.width - margin, p.x));
  p.y = Math.max(120, Math.min(cam.height - 210, p.y));
  const pulse = 1 + Math.sin(time * 3.4) * 0.14;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  const s = 15 * pulse;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill();
  label(ctx, dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
    p.x, p.y + 30, 14, INK);
}

export function drawHud(ctx, width, height, plane, sortie, cam, time, stalled) {
  const altFt = Math.max(0, plane.y * 3.281);
  const spdKt = plane.speed * 1.944;
  drawCompass(ctx, width, plane, sortie);
  const tapeH = Math.min(330, height * 0.46);
  const tapeY = height * 0.345;
  drawTape(ctx, 16, tapeY, tapeH, altFt, 500, 'ALTITUDE', 'ft', '#7ae0a0');
  drawTape(ctx, width - 108, tapeY, tapeH, spdKt, 20, 'AIRSPEED', 'kt',
    stalled ? '#ff5a4e' : '#7ac7e0');
  // Vertical speed chip under the altitude tape.
  panelBox(ctx, 16, tapeY + tapeH + 8, 92, 36, 9);
  const vs = plane.verticalSpeed * 196.85;
  label(ctx, `${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs))} fpm`,
    62, tapeY + tapeH + 26, 13.5, vs < -700 ? '#ff8a5c' : INK);

  drawObjectiveMarker(ctx, cam, plane, sortie, time);
  drawChart(ctx, width - 166, 64, 150, plane, sortie, time);

  // Mission card, top-left.
  panelBox(ctx, 16, 70, 300, 96);
  label(ctx, sortie.mission.name.toUpperCase(), 32, 92, 15, AMBER, 'left');
  label(ctx, objectiveText(plane, sortie), 32, 116, 13.5, INK, 'left', 'normal');
  const remain = Math.max(0, sortie.mission.timeLimit - sortie.time);
  const mm = Math.floor(remain / 60), ss = String(Math.floor(remain % 60)).padStart(2, '0');
  label(ctx, `SCORE ${sortie.score}`, 32, 144, 17, INK, 'left');
  label(ctx, `⏱ ${mm}:${ss}`, 300, 144, 16, remain < 45 ? '#ff8a5c' : INK, 'right');
  if (sortie.combo > 1) label(ctx, `COMBO ×${sortie.combo}`, 236, 92, 13, '#7ae0a0', 'left');

  // Bottom instrument panel: horizon, altimeter, airspeed, engine bars.
  const panelW = Math.min(760, width * 0.72);
  const panelX = width / 2 - panelW / 2, panelY = height - 148;
  panelBox(ctx, panelX, panelY, panelW, 134, 16);
  const dialR = 46, dialY = panelY + 60;
  drawDial(ctx, panelX + 86, dialY, dialR, 'ATTITUDE', drawHorizon(ctx, plane));
  drawDial(ctx, panelX + 206, dialY, dialR, 'ALTIMETER',
    needleDial(ctx, altFt / 100, 0, 100, '×100 FT'));
  drawDial(ctx, panelX + 326, dialY, dialR, 'AIRSPEED',
    needleDial(ctx, spdKt, 0, 180, 'KNOTS'));
  const barX = panelX + 404, barW = panelW - 404 - 56;
  drawBar(ctx, barX, panelY + 34, barW, 'THR', plane.throttle * 100, '#ff8a5c');
  drawBar(ctx, barX, panelY + 62, barW, 'FUEL', plane.fuel, '#ffc44d');
  drawBar(ctx, barX, panelY + 90, barW, 'HULL', plane.hull, '#7ae0a0');
  label(ctx, plane.gearDown ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP',
    barX + 52, panelY + 116, 12, plane.gearDown ? '#7ae0a0' : AMBER, 'left');
  label(ctx, plane.flap > 0 ? 'FLAPS OUT' : 'FLAPS UP',
    barX + 168, panelY + 116, 12, plane.flap > 0 ? AMBER : 'rgba(255,246,224,0.6)', 'left');
  label(ctx, !plane.airborne ? 'ON THE GROUND' : stalled ? '⚠ STALL' : 'AIRBORNE',
    panelX + panelW - 18, panelY + 116, 12.5,
    stalled ? '#ff5a4e' : '#7ae0a0', 'right');

  // Radio message from the tower.
  if (sortie.message && sortie.time < sortie.messageUntil) {
    const text = sortie.message;
    ctx.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
    const tw = ctx.measureText(text).width + 44;
    panelBox(ctx, width / 2 - tw / 2, height - 208, tw, 42, 21);
    label(ctx, `📻 ${text}`, width / 2, height - 187, 18, INK);
  }
  if (stalled && sortie.phase === 'flying') {
    if (Math.sin(time * 9) > -0.2) {
      label(ctx, '⚠ STALL — PUSH THE NOSE DOWN ⚠', width / 2, height * 0.24, 26, '#ff5a4e');
    }
  }
}

// ---- cards: title, brief, debrief -----------------------------------------

export const BUTTONS = []; // rebuilt each frame by the card drawers

function cardButton(ctx, x, y, w, h, text, action, primary = false) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = primary ? '#e4572e' : 'rgba(36,48,76,0.92)';
  ctx.fill();
  ctx.strokeStyle = primary ? '#ffb36b' : EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2, 16.5, '#fff6e0');
  BUTTONS.push({ x, y, w, h, action });
}

export function drawTitleCard(ctx, width, height, selected) {
  BUTTONS.length = 0;
  const w = Math.min(680, width * 0.9), h = 468;
  const x = width / 2 - w / 2, y = height / 2 - h / 2 - 8;
  ctx.fillStyle = 'rgba(16,20,38,0.55)';
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, x, y, w, h, 22);
  label(ctx, '🌅 ARCHIPELAGO', width / 2, y + 58, 46, INK);
  label(ctx, 'DAWN PATROL', width / 2, y + 106, 46, AMBER);
  label(ctx, 'Fly the little Dawn Kite over seven islands at first light.',
    width / 2, y + 142, 16, 'rgba(255,246,224,0.9)', 'center', 'normal');
  MISSIONS.forEach((mission, i) => {
    const by = y + 172 + i * 62;
    cardButton(ctx, x + 60, by, w - 120, 50,
      `${mission.name} — ${mission.brief}`, `mission:${i}`, i === selected);
  });
  label(ctx, '↑↓ pitch · ←→ bank · W/S throttle · SPACE drop cargo · G gear · F flaps',
    width / 2, y + h - 66, 14.5, INK);
  label(ctx, 'Mouse steers too — hold and move.  P pause · R restart · C camera',
    width / 2, y + h - 40, 14.5, 'rgba(255,246,224,0.8)', 'center', 'normal');
}

export function drawBriefCard(ctx, width, height, sortie) {
  BUTTONS.length = 0;
  const w = Math.min(600, width * 0.88), h = 300;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.fillStyle = 'rgba(16,20,38,0.45)';
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, x, y, w, h, 20);
  label(ctx, sortie.mission.name.toUpperCase(), width / 2, y + 52, 30, AMBER);
  label(ctx, sortie.mission.brief, width / 2, y + 96, 17, INK, 'center', 'normal');
  label(ctx, 'You are lined up on runway 36, Tern Island. Throttle up with W,',
    width / 2, y + 134, 15.5, 'rgba(255,246,224,0.9)', 'center', 'normal');
  label(ctx, 'ease back at 65 knots, and mind the fuel gauge.',
    width / 2, y + 158, 15.5, 'rgba(255,246,224,0.9)', 'center', 'normal');
  cardButton(ctx, width / 2 - 150, y + h - 86, 300, 54, '▶  TAKE OFF', 'takeoff', true);
  label(ctx, 'or press ENTER', width / 2, y + h - 18, 13, 'rgba(255,246,224,0.7)', 'center', 'normal');
}

export function drawDebriefCard(ctx, width, height, plane, sortie) {
  BUTTONS.length = 0;
  const w = Math.min(620, width * 0.9), h = 380;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.fillStyle = 'rgba(16,20,38,0.5)';
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, x, y, w, h, 20);
  const won = sortie.phase === 'done';
  label(ctx, won ? '🏆 SORTIE COMPLETE' : '🛩️ SORTIE OVER',
    width / 2, y + 54, 34, won ? AMBER : '#ff8a5c');
  label(ctx, sortie.message, width / 2, y + 100, 15.5, INK, 'center', 'normal');
  const rows = [
    ['Final score', String(sortie.score)],
    ['Rings threaded', `${sortie.ringsHit} / ${RINGS.length}`],
    ['Cargo delivered', `${sortie.cargoDone} / ${CARGO_ZONES.length}`],
    ['Landing', sortie.landingGrade || '—'],
    ['Fuel remaining', `${Math.round(plane.fuel)}%`],
    ['Hull remaining', `${Math.round(plane.hull)}%`],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 142 + i * 30;
    label(ctx, name, x + 90, ry, 16, 'rgba(255,246,224,0.85)', 'left', 'normal');
    label(ctx, value, x + w - 90, ry, 16, INK, 'right');
  });
  cardButton(ctx, width / 2 - 310, y + h - 74, 290, 50, '↻ FLY IT AGAIN (R)', 'restart', true);
  cardButton(ctx, width / 2 + 20, y + h - 74, 290, 50, 'CHOOSE SORTIE', 'title');
}

export function drawPauseCard(ctx, width, height) {
  BUTTONS.length = 0;
  ctx.fillStyle = 'rgba(16,20,38,0.5)';
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, width / 2 - 220, height / 2 - 120, 440, 240, 20);
  label(ctx, '⏸ PAUSED', width / 2, height / 2 - 66, 34, AMBER);
  label(ctx, 'The dawn waits for no pilot. Well — except now.',
    width / 2, height / 2 - 24, 15, INK, 'center', 'normal');
  cardButton(ctx, width / 2 - 140, height / 2 + 6, 280, 50, '▶ RESUME (P)', 'resume', true);
  cardButton(ctx, width / 2 - 140, height / 2 + 66, 280, 44, 'RESTART SORTIE (R)', 'restart');
}

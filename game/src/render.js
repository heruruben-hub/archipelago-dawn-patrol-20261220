// Dawn renderer: a hand-rolled perspective painter for the island chain.
// Sky, glittering sea, faceted islands, the coral runway, gold rings,
// palms, huts, boats and clouds — all projected from the chase camera.

import { ISLANDS, RUNWAY, RINGS, CARGO_ZONES, terrainHeight, onRunway } from './world.js';

const SUN_AZIMUTH = 1.15; // radians of heading: east-north-east, just risen

export function makeCamera(plane, width, height) {
  const back = plane.airborne ? 46 : 52;
  const camPitch = plane.pitch * 0.55 - 0.055;
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  const cam = {
    x: plane.x - fx * back * Math.cos(plane.pitch),
    y: plane.y + 13 - Math.sin(plane.pitch) * back * 0.55,
    z: plane.z - fz * back * Math.cos(plane.pitch),
    heading: plane.heading, pitch: camPitch, roll: plane.roll * 0.72,
    f: height * 1.05, cx: width / 2, cy: height * 0.46, width, height,
  };
  cam.right = { x: Math.cos(cam.heading), z: Math.sin(cam.heading) };
  cam.fwd = {
    x: Math.sin(cam.heading) * Math.cos(cam.pitch),
    y: Math.sin(cam.pitch),
    z: -Math.cos(cam.heading) * Math.cos(cam.pitch),
  };
  cam.up = {
    x: -Math.sin(cam.heading) * Math.sin(cam.pitch),
    y: Math.cos(cam.pitch),
    z: Math.cos(cam.heading) * Math.sin(cam.pitch),
  };
  return cam;
}

// Project a world point; returns null behind the camera. Roll is applied
// as a screen-space rotation so the horizon banks against the wings.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 4) return null;
  const cxv = dx * cam.right.x + dz * cam.right.z;
  const cyv = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  let sx = cam.f * cxv / cz, sy = -cam.f * cyv / cz;
  const cosR = Math.cos(-cam.roll), sinR = Math.sin(-cam.roll);
  const rx = sx * cosR - sy * sinR, ry = sx * sinR + sy * cosR;
  return { x: cam.cx + rx, y: cam.cy + ry, depth: cz, scale: cam.f / cz };
}

function poly(ctx, points, fill) {
  if (points.some(p => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---- terrain mesh, built once -------------------------------------------

function terrainColour(h, slope, jitter, peak) {
  if (h < 1.5) return jitter > 0.5 ? '#d9c08d' : '#e6cd9c';        // wet sand
  if (h < 7) return jitter > 0.5 ? '#ecd9a8' : '#e2cb96';          // dry beach
  if (h > peak * 0.82) return jitter > 0.5 ? '#8d7d8c' : '#7c6c7e'; // ash crown
  if (slope > 1.2) return jitter > 0.5 ? '#77655f' : '#685650';     // cliff rock
  if (h > peak * 0.55) return jitter > 0.5 ? '#386e46' : '#2f613c'; // high jungle
  if (jitter < 0.33) return '#357a42';                              // low jungle,
  return jitter < 0.66 ? '#3f8a4c' : '#4c9a52';                     // three greens
}

export function buildTerrainMesh() {
  const triangles = [];
  for (const isl of ISLANDS) {
    const sectors = 44, rings = 11;
    const verts = [];
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const a = s / sectors * Math.PI * 2;
        const d = Math.pow(r / rings, 1.25) * isl.r * 1.12;
        const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
        verts.push({ x, z, y: Math.max(terrainHeight(x, z), -4) });
      }
    }
    const at = (r, s) => verts[r * sectors + ((s % sectors) + sectors) % sectors];
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const quad = [at(r, s), at(r, s + 1), at(r + 1, s + 1), at(r + 1, s)];
        for (const tri of [[0, 1, 2], [0, 2, 3]]) {
          const pts = tri.map(i => quad[i]);
          const h = (pts[0].y + pts[1].y + pts[2].y) / 3;
          if (h < -2.5) continue; // under the sea
          const slope = Math.max(...pts.map(p => p.y)) - Math.min(...pts.map(p => p.y));
          const jitter = Math.abs(Math.sin(pts[0].x * 0.37 + pts[0].z * 0.91));
          // Dawn light rakes in from the east: east faces glow, west faces cool.
          const eastness = (pts[1].y - pts[0].y) * 0.004;
          triangles.push({
            pts, depth: 0, island: isl,
            colour: terrainColour(h, slope / 26, jitter, isl.peak),
            light: Math.max(-0.22, Math.min(0.3, eastness + (h / isl.peak) * 0.16)),
          });
        }
      }
    }
  }
  return triangles;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v * (1 + amount))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function drawTerrain(ctx, cam, mesh) {
  const visible = [];
  for (const tri of mesh) {
    const dx = tri.pts[0].x - cam.x, dz = tri.pts[0].z - cam.z;
    if (dx * dx + dz * dz > 15000 * 15000) continue;
    const p0 = project(cam, tri.pts[0].x, tri.pts[0].y, tri.pts[0].z);
    const p1 = project(cam, tri.pts[1].x, tri.pts[1].y, tri.pts[1].z);
    const p2 = project(cam, tri.pts[2].x, tri.pts[2].y, tri.pts[2].z);
    if (!p0 || !p1 || !p2) continue;
    if (Math.max(p0.x, p1.x, p2.x) < -80 || Math.min(p0.x, p1.x, p2.x) > cam.width + 80) continue;
    if (Math.max(p0.y, p1.y, p2.y) < -80 || Math.min(p0.y, p1.y, p2.y) > cam.height + 80) continue;
    visible.push({ p: [p0, p1, p2], depth: (p0.depth + p1.depth + p2.depth) / 3, tri });
  }
  visible.sort((a, b) => b.depth - a.depth);
  for (const v of visible) {
    // Aerial perspective: far islands melt into the dawn haze.
    const haze = Math.min(0.36, v.depth / 24000);
    poly(ctx, v.p, shade(v.tri.colour, v.tri.light));
    if (haze > 0.04) {
      ctx.globalAlpha = haze;
      poly(ctx, v.p, '#d99a92');
      ctx.globalAlpha = 1;
    }
  }
}

// ---- sky and sea ---------------------------------------------------------

function drawSky(ctx, cam, time) {
  const horizonY = cam.cy + cam.f * Math.tan(cam.pitch);
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, '#232f5e');
  sky.addColorStop(0.42, '#5d4a86');
  sky.addColorStop(0.72, '#c96f8e');
  sky.addColorStop(0.92, '#f59a6d');
  sky.addColorStop(1, '#ffc37a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cam.width, cam.height);

  // Last stars overhead, fading as the sun climbs.
  ctx.fillStyle = 'rgba(255,244,220,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 137.5) % cam.width + cam.width) % cam.width;
    const sy = ((i * 89.3) % (cam.height * 0.34));
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * Math.max(0, 1 - sy / (cam.height * 0.34)) * 0.8;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // The sun itself, low in the east-north-east, with a wide warm halo.
  const sunDir = {
    x: cam.x + Math.sin(SUN_AZIMUTH) * 9000,
    y: 620, z: cam.z - Math.cos(SUN_AZIMUTH) * 9000,
  };
  const sun = project(cam, sunDir.x, sunDir.y, sunDir.z);
  if (sun && sun.x > -300 && sun.x < cam.width + 300) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, cam.height * 0.4);
    halo.addColorStop(0, 'rgba(255,214,140,0.8)');
    halo.addColorStop(0.14, 'rgba(255,170,100,0.34)');
    halo.addColorStop(0.5, 'rgba(244,130,110,0.10)');
    halo.addColorStop(1, 'rgba(244,130,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, cam.width, cam.height);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, cam.height * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();
  }
  return { horizonY, sun };
}

function drawSea(ctx, cam, horizonY, sun, time) {
  ctx.save();
  ctx.translate(cam.cx, horizonY);
  ctx.rotate(-cam.roll);
  const w = cam.width * 1.6, h = cam.height * 1.4;
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#7d6a8e');
  sea.addColorStop(0.08, '#4a6a8c');
  sea.addColorStop(0.3, '#2c6478');
  sea.addColorStop(1, '#17475c');
  ctx.fillStyle = sea;
  ctx.fillRect(-w / 2, 0, w, h);

  // Sun glitter path: broken golden dashes under the sun's azimuth.
  if (sun) {
    const gx = sun.x - cam.cx;
    for (let i = 0; i < 90; i++) {
      const t = i / 90;
      const gy = 6 + t * t * h * 0.72;
      const spread = 14 + t * cam.width * 0.16;
      const off = Math.sin(i * 39.7 + time * 1.4) * spread;
      const len = 8 + t * 90 * (0.4 + Math.abs(Math.sin(i * 12.3)));
      ctx.globalAlpha = 0.5 * (1 - t * 0.7);
      ctx.fillStyle = i % 3 ? '#ffb36b' : '#ffe0a3';
      ctx.fillRect(gx + off - len / 2, gy, len, 1.6 + t * 2.6);
    }
    ctx.globalAlpha = 1;
  }
  // Slow swell lines rolling toward the shore.
  ctx.strokeStyle = 'rgba(190,230,235,0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    const t = ((i / 14) + (time * 0.008)) % 1;
    const gy = 10 + t * t * h * 0.8;
    ctx.beginPath();
    for (let x = -w / 2; x <= w / 2; x += 46) {
      const yy = gy + Math.sin(x * 0.012 + i * 2.1 + time * 0.5) * 3;
      if (x === -w / 2) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.globalAlpha = 0.25 + t * 0.55;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawClouds(ctx, cam, clouds, time) {
  const sorted = clouds
    .map(c => ({ c, p: project(cam, c.x + Math.sin(time * 0.01 + c.w) * 60, c.y, c.z) }))
    .filter(o => o.p && o.p.depth > 1100 && o.p.depth < 16000)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of sorted) {
    const w = Math.min(c.w * p.scale, cam.width * 0.3), h = w * 0.16;
    if (w < 8) continue;
    for (let puff = 0; puff < 5; puff++) {
      const px = p.x + (puff - 2) * w * 0.17;
      const py = p.y + Math.sin(puff * 2.3 + c.warm * 9) * h * 0.32;
      const pr = w * (0.16 + 0.05 * Math.sin(puff * 1.9 + c.warm * 5));
      const grad = ctx.createRadialGradient(px, py - pr * 0.35, 2, px, py, pr);
      grad.addColorStop(0, c.warm > 0.5 ? 'rgba(255,205,170,0.88)' : 'rgba(240,200,215,0.85)');
      grad.addColorStop(0.7, 'rgba(190,140,175,0.45)');
      grad.addColorStop(1, 'rgba(160,120,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- airfield, buildings, palms, boats -----------------------------------

function groundQuad(ctx, cam, corners, fill) {
  poly(ctx, corners.map(([x, z]) =>
    project(cam, x, Math.max(terrainHeight(x, z), RUNWAY.elevation - 1.5), z)), fill);
}

function drawRunway(ctx, cam, time) {
  const { cx, cz, halfWidth, halfLength } = RUNWAY;
  // Apron and strip.
  groundQuad(ctx, cam, [[cx - halfWidth - 46, cz - halfLength - 30],
    [cx + halfWidth + 46, cz - halfLength - 30],
    [cx + halfWidth + 46, cz + halfLength + 30],
    [cx - halfWidth - 46, cz + halfLength + 30]], '#8a7f63');
  const y = RUNWAY.elevation + 0.15;
  const strip = [[cx - halfWidth, cz - halfLength], [cx + halfWidth, cz - halfLength],
                 [cx + halfWidth, cz + halfLength], [cx - halfWidth, cz + halfLength]]
    .map(([x, z]) => project(cam, x, y, z));
  poly(ctx, strip, '#4c4a52');
  // Centreline dashes and threshold piano keys.
  for (let z = cz - halfLength + 70; z < cz + halfLength - 60; z += 72) {
    poly(ctx, [[cx - 1.6, z], [cx + 1.6, z], [cx + 1.6, z + 36], [cx - 1.6, z + 36]]
      .map(([x, zz]) => project(cam, x, y + 0.05, zz)), '#f4ead2');
  }
  for (const endZ of [cz - halfLength + 14, cz + halfLength - 44]) {
    for (let i = -2; i <= 2; i++) {
      poly(ctx, [[cx + i * 9 - 2.6, endZ], [cx + i * 9 + 2.6, endZ],
                 [cx + i * 9 + 2.6, endZ + 30], [cx + i * 9 - 2.6, endZ + 30]]
        .map(([x, zz]) => project(cam, x, y + 0.05, zz)), '#f4ead2');
    }
  }
  // Edge lights, still burning in the dawn, and PAPI boxes by the threshold.
  for (let z = cz - halfLength; z <= cz + halfLength; z += 86) {
    for (const side of [-1, 1]) {
      const p = project(cam, cx + side * (halfWidth + 3), y + 1.2, z);
      if (!p) continue;
      const r = Math.max(1.3, 1.15 * p.scale);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
      glow.addColorStop(0, 'rgba(255,220,150,0.95)');
      glow.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = project(cam, cx - halfWidth - 14 - i * 7, y + 1.6, cz + halfLength - 150);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#fff6e0';
    const s = Math.max(2, 2.1 * p.scale);
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.7);
  }
  // Windsock, limp in the morning calm.
  const poleBase = project(cam, cx + halfWidth + 34, y, cz + 190);
  const poleTop = project(cam, cx + halfWidth + 34, y + 13, cz + 190);
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1, 0.45 * poleTop.scale);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sway = Math.sin(time * 1.3) * 2.2;
    const sockEnd = project(cam, cx + halfWidth + 34 + 9, y + 11.4 + sway * 0.2, cz + 190 + sway);
    if (sockEnd) {
      ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = Math.max(2, 1.3 * poleTop.scale);
      ctx.beginPath(); ctx.moveTo(poleTop.x, poleTop.y); ctx.lineTo(sockEnd.x, sockEnd.y); ctx.stroke();
    }
  }
}

function drawBox(ctx, cam, x, z, w, d, h, rot, wall, roof) {
  const baseY = terrainHeight(x, z);
  const cosR = Math.cos(rot), sinR = Math.sin(rot);
  const corner = (lx, lz, ly) => project(cam,
    x + lx * cosR - lz * sinR, baseY + ly, z + lx * sinR + lz * cosR);
  const faces = [
    { pts: [corner(-w, d, 0), corner(w, d, 0), corner(w, d, h), corner(-w, d, h)], fill: shade(wall, -0.08) },
    { pts: [corner(w, -d, 0), corner(w, d, 0), corner(w, d, h), corner(w, -d, h)], fill: shade(wall, 0.1) },
    { pts: [corner(-w, -d, h), corner(w, -d, h), corner(w, d, h), corner(-w, d, h)], fill: roof },
  ];
  for (const face of faces) poly(ctx, face.pts, face.fill);
  // Lit windows: someone is awake before dawn.
  const win = corner(w * 0.4, d + 0.1, h * 0.55);
  if (win && win.depth < 2600) {
    ctx.fillStyle = '#ffd98a';
    const s = Math.max(1.6, 1.5 * win.scale);
    ctx.fillRect(win.x - s / 2, win.y - s / 2, s, s);
  }
}

function drawBuildings(ctx, cam, huts) {
  // Control tower and hangars beside the Tern Island strip.
  drawBox(ctx, cam, RUNWAY.cx - 120, RUNWAY.cz + 60, 13, 13, 34, 0.2, '#e9dfc9', '#8c4a3f');
  drawBox(ctx, cam, RUNWAY.cx - 120, RUNWAY.cz + 60, 16, 16, 40, 0.2, '#37505e', '#2c414d');
  drawBox(ctx, cam, RUNWAY.cx - 150, RUNWAY.cz - 190, 46, 30, 17, 0.05, '#c8b490', '#7a4a3a');
  drawBox(ctx, cam, RUNWAY.cx + 140, RUNWAY.cz - 260, 38, 26, 14, -0.08, '#b9c4b2', '#6b4636');
  for (const hut of huts) {
    drawBox(ctx, cam, hut.x, hut.z, 15, 11, 8, hut.rot, hut.wall, '#9a5a3c');
  }
}

function drawPalms(ctx, cam, palms, time) {
  for (const palm of palms) {
    const dx = palm.x - cam.x, dz = palm.z - cam.z;
    if (dx * dx + dz * dz > 3400 * 3400) continue;
    const base = project(cam, palm.x, palm.y, palm.z);
    const topX = palm.x + palm.lean * palm.size, topY = palm.y + palm.size;
    const top = project(cam, topX, topY, palm.z);
    if (!base || !top) continue;
    ctx.strokeStyle = '#6b4a33';
    ctx.lineWidth = Math.max(1, 0.55 * top.scale);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + (top.x - base.x) * 0.3, (base.y + top.y) / 2, top.x, top.y);
    ctx.stroke();
    const frond = palm.size * top.scale * 1.15;
    if (frond < 2.5) continue;
    ctx.strokeStyle = '#2e6b3e';
    ctx.lineWidth = Math.max(1, 0.4 * top.scale);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + palm.lean * 4 + Math.sin(time * 0.9 + palm.x) * 0.03;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(
        top.x + Math.cos(a) * frond * 0.7, top.y - Math.abs(Math.sin(a)) * frond * 0.34 - frond * 0.12,
        top.x + Math.cos(a) * frond, top.y + frond * 0.34);
      ctx.stroke();
    }
  }
}

function drawBoats(ctx, cam, boats, time) {
  for (const boat of boats) {
    const bob = Math.sin(time * 0.8 + boat.x * 0.01) * 0.7;
    const hull = project(cam, boat.x, 1 + bob, boat.z);
    if (!hull || hull.depth > 9000) continue;
    const s = 11 * hull.scale;
    if (s < 1.5) continue;
    ctx.fillStyle = '#5a3d2e';
    ctx.beginPath();
    ctx.moveTo(hull.x - s, hull.y);
    ctx.lineTo(hull.x + s, hull.y);
    ctx.lineTo(hull.x + s * 0.62, hull.y + s * 0.34);
    ctx.lineTo(hull.x - s * 0.62, hull.y + s * 0.34);
    ctx.closePath(); ctx.fill();
    if (boat.sail) {
      ctx.fillStyle = 'rgba(255,240,218,0.94)';
      ctx.beginPath();
      ctx.moveTo(hull.x, hull.y - s * 2.5);
      ctx.lineTo(hull.x, hull.y - s * 0.1);
      ctx.lineTo(hull.x + s * 0.95, hull.y - s * 0.15);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(244,160,120,0.9)';
      ctx.beginPath();
      ctx.moveTo(hull.x, hull.y - s * 2.5);
      ctx.lineTo(hull.x, hull.y - s * 0.1);
      ctx.lineTo(hull.x - s * 0.7, hull.y - s * 0.15);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(220,240,240,0.35)';
    ctx.lineWidth = Math.max(1, s * 0.1);
    ctx.beginPath();
    ctx.moveTo(hull.x - s * 1.5, hull.y + s * 0.42);
    ctx.lineTo(hull.x + s * 1.5, hull.y + s * 0.42);
    ctx.stroke();
  }
}

// ---- rings, cargo coves, crates ------------------------------------------

function drawRings(ctx, cam, sortie, time) {
  RINGS.forEach((ring, index) => {
    const h = ring.headingDeg * Math.PI / 180;
    const rx = Math.cos(h), rz = Math.sin(h);
    const done = sortie.mission.kind === 'rings' && index < sortie.ringIndex;
    const active = sortie.mission.kind === 'rings' && index === sortie.ringIndex;
    const pulse = active ? 1 + Math.sin(time * 3.2) * 0.035 : 1;
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const px = ring.x + rx * Math.cos(a) * ring.r * pulse;
      const pz = ring.z + rz * Math.cos(a) * ring.r * pulse;
      const py = ring.y + Math.sin(a) * ring.r * pulse;
      points.push(project(cam, px, py, pz));
    }
    if (points.some(p => !p)) return;
    const centre = project(cam, ring.x, ring.y, ring.z);
    const width = Math.min(24, Math.max(1.8, 4.6 * (centre ? centre.scale : 0.01)));
    ctx.lineJoin = 'round';
    if (active) {
      ctx.strokeStyle = 'rgba(255,180,80,0.35)';
      ctx.lineWidth = width * 3.1;
      ctx.beginPath();
      points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.stroke();
      // Beacon of light so the next hoop reads across the whole chain.
      const foot = project(cam, ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
      const crown = project(cam, ring.x, ring.y + 330, ring.z);
      if (foot && crown) {
        const beam = ctx.createLinearGradient(foot.x, foot.y, crown.x, crown.y);
        beam.addColorStop(0, 'rgba(255,196,96,0)');
        beam.addColorStop(0.5, 'rgba(255,196,96,0.17)');
        beam.addColorStop(1, 'rgba(255,196,96,0)');
        ctx.strokeStyle = beam;
        ctx.lineWidth = Math.min(34, Math.max(3, 11 * centre.scale));
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(crown.x, crown.y); ctx.stroke();
      }
    }
    ctx.strokeStyle = done ? 'rgba(120,230,170,0.55)'
      : active ? '#ffc44d' : 'rgba(110,220,220,0.75)';
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,235,0.85)';
    ctx.lineWidth = Math.max(1, width * 0.34);
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
    // Chevron studs around the rim, lit like carnival bulbs.
    for (let i = 0; i < 12; i++) {
      const p = points[Math.floor(i / 12 * 40)];
      ctx.fillStyle = (Math.floor(time * 2.4) + i) % 2 ? '#fff2cf' : '#ff9a4d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.3, width * 0.62), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawCargoZones(ctx, cam, sortie, time) {
  CARGO_ZONES.forEach((zone, index) => {
    const active = sortie.mission.kind === 'cargo' && index === sortie.cargoDone;
    const done = sortie.mission.kind === 'cargo' && index < sortie.cargoDone;
    const y = Math.max(terrainHeight(zone.x, zone.z), 0) + 1.2;
    const points = [];
    for (let i = 0; i <= 36; i++) {
      const a = i / 36 * Math.PI * 2;
      points.push(project(cam, zone.x + Math.cos(a) * zone.r, y, zone.z + Math.sin(a) * zone.r));
    }
    if (points.some(p => !p)) return;
    ctx.strokeStyle = done ? 'rgba(120,230,170,0.8)' : active ? '#ffc44d' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = active ? 4 : 2.4;
    ctx.setLineDash(active ? [12, 8] : []);
    ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
    ctx.setLineDash([]);
    if (active) {
      const foot = project(cam, zone.x, y, zone.z);
      const crown = project(cam, zone.x, y + 420, zone.z);
      if (foot && crown) {
        const beam = ctx.createLinearGradient(foot.x, foot.y, crown.x, crown.y);
        beam.addColorStop(0, 'rgba(255,196,96,0.4)');
        beam.addColorStop(1, 'rgba(255,196,96,0)');
        ctx.strokeStyle = beam;
        ctx.lineWidth = Math.min(38, Math.max(3, 13 * foot.scale));
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(crown.x, crown.y); ctx.stroke();
      }
    }
  });
}

function drawCrates(ctx, cam, sortie) {
  for (const crate of sortie.crates) {
    const p = project(cam, crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = Math.max(3, 4.2 * p.scale);
    if (!crate.landed) {
      ctx.fillStyle = '#ff8a5c';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.5, s * 1.15, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,220,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.1, p.y - s * 1.5); ctx.lineTo(p.x - s * 0.4, p.y - s * 0.4);
      ctx.moveTo(p.x + s * 1.1, p.y - s * 1.5); ctx.lineTo(p.x + s * 0.4, p.y - s * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = crate.scored ? '#7ac74f' : '#b07a45';
    ctx.fillRect(p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9);
    ctx.strokeStyle = '#6e4a28';
    ctx.strokeRect(p.x - s * 0.45, p.y - s * 0.45, s * 0.9, s * 0.9);
  }
}

// Ember Cone's smoke plume, drifting in the dawn breeze.
function drawVolcanoSmoke(ctx, cam, time) {
  const peak = ISLANDS[2];
  const topY = terrainHeight(peak.x, peak.z);
  for (let i = 0; i < 16; i++) {
    const t = ((time * 0.022) + i / 16) % 1;
    const x = peak.x + t * 520 + Math.sin(time * 0.4 + i * 2.2) * 46;
    const y = topY + 24 + t * 430;
    const z = peak.z - t * 130;
    const p = project(cam, x, y, z);
    if (!p) continue;
    const r = (46 + t * 210) * p.scale;
    if (r < 2) continue;
    const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    grad.addColorStop(0, `rgba(238,220,225,${0.34 * (1 - t)})`);
    grad.addColorStop(1, 'rgba(238,220,225,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // A thread of ember glow in the crater.
  const crater = project(cam, peak.x, topY + 6, peak.z);
  if (crater && crater.depth < 7000) {
    const r = Math.max(2, 64 * crater.scale);
    const glow = ctx.createRadialGradient(crater.x, crater.y, 0, crater.x, crater.y, r);
    glow.addColorStop(0, 'rgba(255,120,60,0.75)');
    glow.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(crater.x, crater.y, r, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawWorld(ctx, cam, plane, sortie, assets, time) {
  const { horizonY, sun } = drawSky(ctx, cam, time);
  drawClouds(ctx, cam, assets.clouds, time);
  drawSea(ctx, cam, horizonY, sun, time);
  drawTerrain(ctx, cam, assets.mesh);
  drawVolcanoSmoke(ctx, cam, time);
  drawCargoZones(ctx, cam, sortie, time);
  drawRunway(ctx, cam, time);
  drawBuildings(ctx, cam, assets.huts);
  drawBoats(ctx, cam, assets.boats, time);
  drawPalms(ctx, cam, assets.palms, time);
  drawCrates(ctx, cam, sortie);
  drawRings(ctx, cam, sortie, time);
  // The plane's shadow, the pilot's oldest altimeter.
  const groundY = Math.max(terrainHeight(plane.x, plane.z), 0);
  const shadow = project(cam, plane.x + 14, groundY + 0.6, plane.z + 6);
  if (shadow && plane.y - groundY < 700) {
    const s = 27 * shadow.scale * (1 - (plane.y - groundY) / 900);
    if (s > 3) {
      ctx.fillStyle = `rgba(20,26,44,${0.34 * (1 - (plane.y - groundY) / 760)})`;
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, s, s * 0.3, -plane.heading * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { sun, horizonY };
}

export { onRunway };

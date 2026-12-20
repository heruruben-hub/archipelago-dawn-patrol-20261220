// The island chain of Archipelago Dawn Patrol: seven dawn-lit islands in a
// warm sea, one grass-and-coral runway, a ring course and three cargo coves.
// World units are metres. x grows east, z grows south, y is height above sea.

export const SEA_LEVEL = 0;

export const ISLANDS = [
  { name: 'Tern Island',    x: 0,     z: 0,     r: 1050, peak: 95,  seed: 11, palms: 46 },
  { name: 'Kite Atoll',     x: -2300, z: -1900, r: 1150, peak: 210, seed: 23, palms: 60 },
  { name: 'Ember Cone',     x: 1900,  z: -2700, r: 1400, peak: 430, seed: 37, palms: 38 },
  { name: 'Sago Cay',       x: 3400,  z: -700,  r: 950,  peak: 150, seed: 41, palms: 72 },
  { name: 'Far Lantern',    x: -3500, z: -4400, r: 1250, peak: 300, seed: 53, palms: 44 },
  { name: 'Mother Reef',    x: 500,   z: -5400, r: 1500, peak: 260, seed: 67, palms: 66 },
  { name: 'Sleeping Turtle',x: -1800, z: 2400,  r: 1100, peak: 170, seed: 71, palms: 58 },
  { name: 'Gull Rocks',     x: 3000,  z: 2100,  r: 900,  peak: 130, seed: 83, palms: 30 },
];

// Runway 36/18 on Tern Island: a coral strip running north-south.
export const RUNWAY = {
  cx: 260, cz: 60, halfWidth: 26, halfLength: 430, headingDeg: 0, elevation: 14,
};

// The dawn ring course: eight hoops threaded between the islands.
export const RINGS = [
  { x: 260,   y: 150, z: -950,  r: 62, headingDeg: 0 },
  { x: -700,  y: 210, z: -1650, r: 58, headingDeg: 315 },
  { x: -1850, y: 300, z: -2150, r: 56, headingDeg: 285 },
  { x: -900,  y: 380, z: -3300, r: 54, headingDeg: 35 },
  { x: 700,   y: 330, z: -3600, r: 54, headingDeg: 95 },
  { x: 2050,  y: 470, z: -3200, r: 52, headingDeg: 120 },
  { x: 3050,  y: 250, z: -1750, r: 56, headingDeg: 165 },
  { x: 1700,  y: 190, z: -700,  r: 60, headingDeg: 215 },
];

// Cargo coves: marked drop zones on three beaches.
export const CARGO_ZONES = [
  { name: 'Kite Atoll cove',  x: -1550, z: -1180, r: 140 },
  { name: 'Sago Cay beach',   x: 2900,  z: -100,  r: 140 },
  { name: 'Mother Reef dock', x: 560,   z: -4180, r: 150 },
];

// A tiny deterministic noise so every pilot flies the same dawn.
function hashNoise(a, b, seed) {
  let n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hashNoise(xi, zi, seed), b = hashNoise(xi + 1, zi, seed);
  const c = hashNoise(xi, zi + 1, seed), d = hashNoise(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Height of one island at a point: a soft cone with ridged shoulders,
// a pale beach shelf at the waterline, and a flattened home field.
function islandHeight(isl, x, z) {
  const dx = x - isl.x, dz = z - isl.z;
  const d = Math.hypot(dx, dz) / isl.r;
  if (d > 1.25) return -30;
  const cone = Math.max(0, 1 - d);
  const ridge = smoothNoise(x / 420, z / 420, isl.seed) * 0.55
              + smoothNoise(x / 150, z / 150, isl.seed + 5) * 0.22;
  let h = isl.peak * Math.pow(cone, 1.55) * (0.72 + ridge);
  h += 9 * Math.max(0, 1 - Math.abs(d - 0.92) * 6); // beach shelf
  if (d > 1) h = Math.min(h, -6 - (d - 1) * 90);    // fall away under the sea
  return h;
}

// Flatten the ground around the runway so the strip sits on a level shelf.
function flattenHomeField(x, z, h) {
  const dx = Math.abs(x - RUNWAY.cx), dz = Math.abs(z - RUNWAY.cz);
  const ex = Math.max(0, dx - 120) / 260, ez = Math.max(0, dz - 520) / 300;
  const t = Math.min(1, Math.hypot(ex, ez));
  const shelf = RUNWAY.elevation - 2 + Math.max(0, dx - 90) * 0.01;
  return shelf + (h - shelf) * (t * t * (3 - 2 * t));
}

export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    if (dx * dx + dz * dz > (isl.r * 1.3) ** 2) continue;
    h = Math.max(h, islandHeight(isl, x, z));
  }
  if (Math.abs(x - RUNWAY.cx) < 700 && Math.abs(z - RUNWAY.cz) < 1000) {
    h = flattenHomeField(x, z, h);
  }
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.cx) <= RUNWAY.halfWidth
      && Math.abs(z - RUNWAY.cz) <= RUNWAY.halfLength;
}

// Palm groves and beach huts, placed once with the same seeded noise.
export function scatterPalms() {
  const palms = [];
  for (const isl of ISLANDS) {
    let placed = 0, guard = 0;
    while (placed < isl.palms && guard++ < isl.palms * 30) {
      const a = hashNoise(guard, isl.seed, 3) * Math.PI * 2;
      const d = (0.35 + hashNoise(guard, isl.seed, 9) * 0.55) * isl.r;
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h < 4 || h > isl.peak * 0.55) continue;
      if (Math.abs(x - RUNWAY.cx) < 150 && Math.abs(z - RUNWAY.cz) < 560) continue;
      palms.push({ x, z, y: h, lean: hashNoise(guard, 1, isl.seed) * 0.5 - 0.25,
                   size: 13 + hashNoise(guard, 2, isl.seed) * 9 });
      placed++;
    }
  }
  return palms;
}

export function scatterHuts() {
  const spots = [
    [-420, 380], [-520, 260], [-350, 520], [620, 420], [700, 300],
    [-1750, -1250], [2900, -180], [240, -4450], [3050, 1750], [-1500, 2050],
  ];
  return spots.map(([x, z], i) => ({
    x, z, y: terrainHeight(x, z), rot: hashNoise(i, 7, 2) * Math.PI,
    wall: ['#f3e2c2', '#e8b4a0', '#cfe3d8', '#f6d8a8'][i % 4],
  })).filter(hut => hut.y > 2);
}

export function scatterClouds() {
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: (hashNoise(i, 1, 99) - 0.5) * 15000,
      z: (hashNoise(i, 2, 99) - 0.5) * 15000 - 1500,
      y: 620 + hashNoise(i, 3, 99) * 420,
      w: 420 + hashNoise(i, 4, 99) * 700,
      warm: hashNoise(i, 5, 99),
    });
  }
  return clouds;
}

export function scatterBoats() {
  const boats = [];
  for (let i = 0; i < 9; i++) {
    boats.push({
      x: (hashNoise(i, 11, 7) - 0.5) * 9000,
      z: (hashNoise(i, 12, 7) - 0.5) * 9000 - 1200,
      heading: hashNoise(i, 13, 7) * Math.PI * 2,
      sail: i % 3 !== 0,
    });
  }
  return boats;
}

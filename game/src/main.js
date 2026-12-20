// Archipelago Dawn Patrol — main loop, input and sortie state.
// A complete little flight game: three dawn sorties over seven islands,
// throttle and stall discipline, fuel and hull, rings, cargo and landings.

import {
  MISSIONS, newPlane, newSortie, stepFlight, checkRings, dropCrate,
  stepCrates, checkSortieEnd, say,
} from './flight.js';
import {
  buildTerrainMesh, makeCamera, drawWorld,
} from './render.js';
import {
  scatterPalms, scatterHuts, scatterClouds, scatterBoats, RUNWAY,
} from './world.js';
import { drawAircraft, stepExhaust } from './aircraft.js';
import {
  drawHud, drawTitleCard, drawBriefCard, drawDebriefCard, drawPauseCard, BUTTONS,
} from './hud.js';
import { DawnAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = new DawnAudio();

const assets = {
  mesh: buildTerrainMesh(),
  palms: scatterPalms(),
  huts: scatterHuts(),
  clouds: scatterClouds(),
  boats: scatterBoats(),
};

let width = 1280, height = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let plane = newPlane();
let sortie = newSortie(MISSIONS[0]);
let screen = 'title'; // title | brief | flying | paused | debrief
let selectedMission = 0;
let exhaust = [];
let camMode = 0; // 0 chase, 1 cockpit
let lastStallHorn = 0;
let gullTimer = 9;

function resetSortie(missionIndex) {
  selectedMission = missionIndex;
  plane = newPlane();
  sortie = newSortie(MISSIONS[missionIndex]);
  plane.fuel = MISSIONS[missionIndex].fuel;
  exhaust = [];
}

function startFlying() {
  sortie.phase = 'flying';
  sortie.time = 0;
  screen = 'flying';
  say(sortie, 'Tower: Dawn Kite, wind calm, runway 36 clear. Good hunting!', 4.5);
  statusLine.textContent = `${sortie.mission.name}. ${sortie.mission.brief}`;
}

// ---- input ---------------------------------------------------------------

const keys = new Set();
const mouse = { down: false, x: 0, y: 0, startX: 0, startY: 0 };

window.addEventListener('keydown', event => {
  audio.wake();
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  if (event.repeat) return;
  keys.add(key);

  if (screen === 'title') {
    if (key >= '1' && key <= '3') { resetSortie(Number(key) - 1); screen = 'brief'; }
    if (key === 'enter') { resetSortie(selectedMission); screen = 'brief'; }
    return;
  }
  if (screen === 'brief' && (key === 'enter' || key === ' ')) { startFlying(); return; }
  if (key === 'p' || key === 'escape') {
    if (screen === 'flying') screen = 'paused';
    else if (screen === 'paused') screen = 'flying';
    return;
  }
  if (key === 'r' && screen !== 'title') {
    resetSortie(selectedMission);
    screen = 'brief';
    return;
  }
  if (screen !== 'flying') return;
  if (key === ' ') {
    if (dropCrate(plane, sortie)) audio.tone(520, 0.25, 'triangle', 0.08, 340);
    else if (sortie.mission.kind === 'cargo') say(sortie, 'No crates left — or not airborne!');
  }
  if (key === 'g') {
    plane.gearDown = !plane.gearDown;
    say(sortie, plane.gearDown ? 'Gear down — three greens.' : 'Gear up — she slips through the dawn.');
    audio.tone(plane.gearDown ? 340 : 460, 0.3, 'triangle', 0.09);
  }
  if (key === 'f') {
    plane.flap = plane.flap > 0 ? 0 : 1;
    say(sortie, plane.flap ? 'Flaps out — slower, floatier, kinder.' : 'Flaps up.');
  }
  if (key === 'c') {
    camMode = (camMode + 1) % 2;
    say(sortie, camMode ? 'Cockpit view.' : 'Chase view.');
  }
  if (key === 'm') say(sortie, audio.toggleMute() ? 'Sound off.' : 'Sound on.');
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('pointerdown', event => {
  audio.wake();
  mouse.down = true;
  mouse.x = mouse.startX = event.clientX;
  mouse.y = mouse.startY = event.clientY;
  const hit = BUTTONS.find(b =>
    event.clientX >= b.x && event.clientX <= b.x + b.w
    && event.clientY >= b.y && event.clientY <= b.y + b.h);
  if (hit) {
    const [action, arg] = hit.action.split(':');
    if (action === 'mission') { resetSortie(Number(arg)); screen = 'brief'; }
    else if (action === 'takeoff') startFlying();
    else if (action === 'restart') { resetSortie(selectedMission); screen = 'brief'; }
    else if (action === 'title') { resetSortie(selectedMission); screen = 'title'; }
    else if (action === 'resume') screen = 'flying';
    mouse.down = false;
  }
});
canvas.addEventListener('pointermove', event => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
window.addEventListener('pointerup', () => { mouse.down = false; });

function readStick() {
  const stick = { pitch: 0, roll: 0, throttle: 0, throttleSnap: null };
  if (keys.has('arrowup')) stick.pitch += 1;
  if (keys.has('arrowdown')) stick.pitch -= 1;
  if (keys.has('arrowleft') || keys.has('a')) stick.roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) stick.roll += 1;
  if (keys.has('w') || keys.has('shift')) stick.throttle += 1;
  if (keys.has('s') || keys.has('control')) stick.throttle -= 1;
  for (let digit = 0; digit <= 9; digit++) {
    if (keys.has(String(digit)) && screen === 'flying') {
      stick.throttleSnap = digit / 9;
    }
  }
  if (mouse.down && screen === 'flying') {
    stick.roll += Math.max(-1, Math.min(1, (mouse.x - mouse.startX) / 130));
    stick.pitch += Math.max(-1, Math.min(1, (mouse.startY - mouse.y) / 130));
  }
  stick.pitch = Math.max(-1, Math.min(1, stick.pitch));
  stick.roll = Math.max(-1, Math.min(1, stick.roll));
  return stick;
}

// ---- screenshot scenes ---------------------------------------------------
// ?shot=cover|bank|cargo|landing poses the real game mid-sortie so the
// maker's screenshots are honest renders of the game's own code.

const shotName = new URLSearchParams(location.search).get('shot');
function poseShot(name) {
  if (name === 'cover') {
    resetSortie(0);
    Object.assign(plane, {
      x: -180, y: 368, z: -3610, heading: 1.55, pitch: 0.04, roll: -0.3,
      speed: 58, throttle: 0.78, airborne: true, fuel: 86, hull: 100, gearDown: false,
    });
    sortie.ringIndex = 4; sortie.ringsHit = 4; sortie.score = 3650; sortie.combo = 2;
  } else if (name === 'bank') {
    resetSortie(0);
    Object.assign(plane, {
      x: 1513, y: 462, z: -3510, heading: 2.09, pitch: 0.08, roll: 0.66,
      speed: 64, throttle: 0.86, airborne: true, fuel: 71, hull: 96, gearDown: false,
    });
    sortie.ringIndex = 5; sortie.ringsHit = 5; sortie.score = 4380; sortie.combo = 3;
  } else if (name === 'cargo') {
    resetSortie(1);
    Object.assign(plane, {
      x: 2350, y: 235, z: 480, heading: 0.76, pitch: 0.02, roll: 0.2,
      speed: 47, throttle: 0.62, airborne: true, fuel: 64, hull: 100, gearDown: false,
    });
    sortie.cargoDone = 1; sortie.cargoLeft = 1; sortie.score = 1720;
    sortie.crates.push({
      x: 2560, y: 112, z: 250, vx: 14, vz: -16, vy: -11,
      landed: false, scored: false, sway: 2,
    });
  } else if (name === 'landing') {
    resetSortie(0);
    Object.assign(plane, {
      x: RUNWAY.cx + 6, y: 86, z: RUNWAY.cz + 980, heading: 0.015, pitch: -0.07,
      roll: 0.05, speed: 33, throttle: 0.3, airborne: true, fuel: 42,
      hull: 100, gearDown: true, flap: 1,
    });
    sortie.ringIndex = 8; sortie.ringsHit = 8; sortie.score = 6910;
  } else {
    return false;
  }
  sortie.phase = 'flying';
  sortie.time = 148;
  screen = 'flying';
  say(sortie, name === 'landing'
    ? 'Tower: Dawn Kite, cleared to land runway 36. PAPI two red, two white.'
    : name === 'cargo'
      ? 'Crate away — watch it drift into Sago Cay beach.'
      : 'Dead centre! The dawn ring sings.', 30);
  return true;
}
const posing = shotName ? poseShot(shotName) : false;

// ---- the loop --------------------------------------------------------------

let lastStamp = performance.now();
let elapsed = 0;

function frame(stamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  elapsed += dt;

  let stalled = false;
  if (screen === 'flying' && !posing) {
    sortie.time += dt;
    const prev = { x: plane.x, z: plane.z };
    const ringsBefore = sortie.ringIndex;
    const cargoBefore = sortie.cargoDone;
    const gradeBefore = sortie.landingGrade;
    stalled = stepFlight(plane, readStick(), dt, sortie);
    checkRings(plane, sortie, prev);
    stepCrates(sortie, dt);
    checkSortieEnd(plane, sortie);
    if (sortie.ringIndex > ringsBefore) audio.ringChime(sortie.combo);
    if (sortie.cargoDone > cargoBefore) audio.cargoThunk();
    if (sortie.landingGrade !== gradeBefore && sortie.landingGrade) {
      audio.touchdown(sortie.score);
    }
    if (stalled && elapsed - lastStallHorn > 0.55) {
      audio.stallHorn();
      lastStallHorn = elapsed;
    }
    if (sortie.phase === 'done' || sortie.phase === 'crashed') {
      if (sortie.phase === 'crashed') audio.crash();
      screen = 'debrief';
    }
    gullTimer -= dt;
    if (gullTimer < 0) { audio.gull(); gullTimer = 11 + Math.random() * 14; }
  }
  if (posing) {
    plane.propAngle += dt * 46;
    sortie.time += dt * 0.25; // keep the message alive, clocks nearly still
  }
  stepExhaust(exhaust, plane, dt);
  audio.update(plane, screen === 'flying');

  const cam = makeCamera(plane, width, height);
  if (camMode === 1) {
    cam.x = plane.x; cam.y = plane.y + 3.4; cam.z = plane.z;
    cam.pitch = plane.pitch;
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
  }
  drawWorld(ctx, cam, plane, sortie, assets, elapsed);
  if (camMode === 0) drawAircraft(ctx, width, height, plane, elapsed, exhaust);
  drawHud(ctx, width, height, plane, sortie, cam, elapsed, stalled);

  if (screen === 'title') drawTitleCard(ctx, width, height, selectedMission);
  else if (screen === 'brief') drawBriefCard(ctx, width, height, sortie);
  else if (screen === 'paused') drawPauseCard(ctx, width, height);
  else if (screen === 'debrief') drawDebriefCard(ctx, width, height, plane, sortie);
}
requestAnimationFrame(frame);

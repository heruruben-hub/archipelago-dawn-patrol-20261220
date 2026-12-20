// Flight model and sortie rules for the little patrol plane "Dawn Kite".
// Arcade-honest: throttle, drag, stall, banked turns, fuel and hull all
// matter, but the aeroplane always answers the stick.

import { terrainHeight, onRunway, RUNWAY, RINGS, CARGO_ZONES } from './world.js';

export const MISSIONS = [
  {
    id: 'rings', name: 'Sortie 1 · Dawn Rings',
    brief: 'Thread all 8 dawn rings, then land back on Tern Island.',
    kind: 'rings', timeLimit: 360, fuel: 100,
  },
  {
    id: 'cargo', name: 'Sortie 2 · Cove Post',
    brief: 'Drop a supply crate (SPACE) into each glowing cove, then land.',
    kind: 'cargo', timeLimit: 420, fuel: 100,
  },
  {
    id: 'landing', name: 'Sortie 3 · Short Final',
    brief: 'One circuit of Ember Cone, then a greased landing. Style counts.',
    kind: 'landing', timeLimit: 300, fuel: 72,
  },
];

export function newPlane() {
  return {
    x: RUNWAY.cx, y: RUNWAY.elevation + 2.2, z: RUNWAY.cz + 360,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    airborne: false, fuel: 100, hull: 100,
    propAngle: 0, gearDown: true, flap: 0,
  };
}

export function newSortie(mission) {
  return {
    mission, phase: 'brief', // brief -> flying -> landed | crashed | done
    time: 0, score: 0, message: '', messageUntil: 0,
    ringIndex: 0, ringsHit: 0, cargoLeft: 3, cargoDone: 0,
    crates: [], touchedDown: false, coneRounded: false,
    landingGrade: '', stallWarned: false, bestCombo: 0, combo: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const headingDeg = plane =>
  ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;

// One physics step. `stick` carries -1..1 pitch/roll and throttle nudges.
export function stepFlight(plane, stick, dt, sortie) {
  const wasAirborne = plane.airborne;

  // Throttle: W/S or Shift/Ctrl walk it, digits snap it.
  plane.throttle = clamp(plane.throttle + stick.throttle * dt * 0.55, 0, 1);
  if (stick.throttleSnap !== null && stick.throttleSnap !== undefined) {
    plane.throttle = stick.throttleSnap;
  }
  const engineOn = plane.fuel > 0;
  const thrust = engineOn ? plane.throttle * 26 : 0;
  const drag = 0.0032 * plane.speed * plane.speed
             + (plane.gearDown ? 0.7 : 0.2)
             + plane.flap * 1.2
             + Math.abs(plane.roll) * 1.4;
  const gravityAlongPath = -Math.sin(plane.pitch) * 9.8;
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlongPath) * dt, 0, 96);

  // Fuel burns with throttle; an empty tank turns the sortie into a glide.
  if (engineOn) plane.fuel = Math.max(0, plane.fuel - dt * (0.16 + plane.throttle * 0.85));

  // Stick authority grows with airspeed; the nose drops in a stall.
  const authority = clamp(plane.speed / 38, 0.25, 1.15);
  const stallSpeed = 24 - plane.flap * 5;
  const stalled = plane.airborne && plane.speed < stallSpeed;
  if (stalled) {
    const nearGround = plane.y - Math.max(terrainHeight(plane.x, plane.z), 0) < 26;
    plane.pitch = clamp(plane.pitch - dt * (nearGround ? 0.14 : 0.38), -0.62, 0.6);
    if (!sortie.stallWarned) { say(sortie, 'STALL — nose down, add power!'); sortie.stallWarned = true; }
  } else {
    sortie.stallWarned = false;
    plane.pitch = clamp(plane.pitch + stick.pitch * dt * 0.85 * authority, -0.62, 0.6);
  }
  plane.roll = clamp(plane.roll + stick.roll * dt * 2.4 * authority, -1.25, 1.25);
  if (Math.abs(stick.roll) < 0.05) plane.roll *= Math.pow(0.35, dt); // wings level themselves

  // Banked turn: heading follows the bank, tighter when slow and steep.
  if (plane.airborne) {
    const turnRate = Math.tan(plane.roll) * 9.8 / Math.max(plane.speed, 18);
    plane.heading += clamp(turnRate, -0.85, 0.85) * dt;
  } else if (plane.speed > 4) {
    plane.heading += stick.roll * dt * 0.35 * clamp(plane.speed / 20, 0, 1); // rudder steering
  }

  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  plane.x += fx * Math.cos(plane.pitch) * plane.speed * dt;
  plane.z += fz * Math.cos(plane.pitch) * plane.speed * dt;
  // Lift fades as speed bleeds off: level pitch at approach speed still
  // settles toward the ground, flaps softening the sink.
  const heightAboveGround = plane.y - Math.max(terrainHeight(plane.x, plane.z), 0);
  const groundEffect = Math.max(0.35, Math.min(1, heightAboveGround / 20));
  const liftSink = plane.airborne
    ? Math.max(0, (42 - plane.flap * 7 - plane.speed)) * 0.16 * groundEffect : 0;
  plane.verticalSpeed = Math.sin(plane.pitch) * plane.speed
                      - (stalled ? 4.2 * groundEffect : 0) - liftSink;
  plane.y += plane.verticalSpeed * dt;
  plane.propAngle += dt * (4 + plane.throttle * 90 + plane.speed * 0.4);

  // Ground contact: runway, beach, hillside or sea each read differently.
  const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
  const floorY = ground + 2.2;
  if (plane.y <= floorY) {
    const sink = -plane.verticalSpeed;
    const overWater = terrainHeight(plane.x, plane.z) < 1;
    if (!wasAirborne) {
      plane.y = floorY; plane.pitch = Math.max(plane.pitch, 0);
      if (plane.speed > 34 && plane.pitch > 0.06) plane.airborne = true;
    } else if (overWater && plane.speed > 12) {
      crash(sortie, plane, 'You ditched in the lagoon. The gulls approve; the insurer does not.');
    } else if (sink > 11.5 || Math.abs(plane.roll) > 0.55) {
      crash(sortie, plane, sink > 11.5
        ? 'You arrived like a dropped piano. The Dawn Kite is kindling.'
        : 'A wingtip dug in and cartwheeled the little plane.');
    } else {
      plane.y = floorY;
      plane.airborne = false;
      plane.pitch = Math.max(0, plane.pitch - dt * 2);
      if (sink > 4.5) {
        plane.hull -= (sink - 4.5) * 9;
        say(sortie, 'Heavy arrival — hull creaking!');
        sortie.combo = 0;
      }
      if (!sortie.touchedDown && plane.speed < 46) {
        sortie.touchedDown = true;
        gradeTouchdown(plane, sortie, sink);
      }
    }
  } else if (plane.y > floorY + 3) {
    plane.airborne = true;
    sortie.touchedDown = false;
  }

  // Rolling resistance and a gentle stop.
  if (!plane.airborne) {
    plane.speed = Math.max(0, plane.speed - dt * (onRunway(plane.x, plane.z) ? 2.2 : 7));
    if (plane.throttle < 0.05 && plane.speed < 0.6) plane.speed = 0;
  }
  plane.y = Math.min(plane.y, 2400);
  return stalled;
}

function gradeTouchdown(plane, sortie, sink) {
  const onStrip = onRunway(plane.x, plane.z);
  const aligned = Math.min(headingDeg(plane), 360 - headingDeg(plane)) < 14
               || Math.abs(headingDeg(plane) - 180) < 14;
  let grade, points;
  if (onStrip && aligned && sink < 1.6 && plane.speed < 40) { grade = 'GREASED IT'; points = 1200; }
  else if (onStrip && sink < 3.2) { grade = 'Firm but fair'; points = 700; }
  else if (onStrip) { grade = 'Runway found, eventually'; points = 350; }
  else if (sink < 2.5) { grade = 'Beach landing — romantic, unauthorised'; points = 250; }
  else { grade = 'Any landing you walk from…'; points = 100; }
  sortie.landingGrade = grade;
  sortie.score += points;
  say(sortie, `Touchdown: ${grade}  +${points}`);
}

function crash(sortie, plane, why) {
  sortie.phase = 'crashed';
  sortie.message = why;
  plane.hull = Math.max(0, plane.hull - 65);
  plane.speed = 0; plane.throttle = 0;
}

export function say(sortie, text, seconds = 3.2) {
  sortie.message = text;
  sortie.messageUntil = sortie.time + seconds;
}

// Ring threading: crossing the hoop plane inside the rim scores, nearer
// the centre scores more, and consecutive clean rings build a combo.
export function checkRings(plane, sortie, prev) {
  if (sortie.mission.kind !== 'rings') return;
  const ring = RINGS[sortie.ringIndex];
  if (!ring) return;
  const h = ring.headingDeg * Math.PI / 180;
  const nx = Math.sin(h), nz = -Math.cos(h); // hoop normal, direction of travel
  const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const after = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
  if (before < 0 && after >= 0) { // crossed the hoop plane travelling its way
    const rx = Math.cos(h), rz = Math.sin(h);
    const side = (plane.x - ring.x) * rx + (plane.z - ring.z) * rz;
    const up = plane.y - ring.y;
    const off = Math.hypot(side, up);
    if (off < ring.r) {
      const centreBonus = Math.round(400 * (1 - off / ring.r));
      sortie.combo += 1;
      sortie.bestCombo = Math.max(sortie.bestCombo, sortie.combo);
      const points = 500 + centreBonus + (sortie.combo - 1) * 100;
      sortie.score += points;
      sortie.ringsHit += 1;
      sortie.ringIndex += 1;
      say(sortie, off < ring.r * 0.3
        ? `Dead centre! +${points}` : `Ring ${sortie.ringsHit} threaded  +${points}`);
      if (sortie.ringIndex >= RINGS.length) {
        say(sortie, 'All rings threaded — bring her home to Tern Island.', 5);
      }
    } else if (off < ring.r * 1.7) {
      sortie.combo = 0;
      say(sortie, 'Clipped the dawn ring — circle back and try again.');
    }
  }
}

// Cargo: crates fall with the plane's momentum and a little parachute drag.
export function dropCrate(plane, sortie) {
  if (sortie.mission.kind !== 'cargo' || sortie.cargoLeft <= 0 || !plane.airborne) return false;
  sortie.cargoLeft -= 1;
  sortie.crates.push({
    x: plane.x, y: plane.y - 3, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vz: -Math.cos(plane.heading) * plane.speed * 0.92,
    vy: plane.verticalSpeed - 1, landed: false, scored: false, sway: Math.random() * 6,
  });
  say(sortie, `Crate away — ${sortie.cargoLeft} left aboard.`);
  return true;
}

export function stepCrates(sortie, dt) {
  for (const crate of sortie.crates) {
    if (crate.landed) continue;
    crate.vy = Math.max(crate.vy - 9.8 * dt * 0.55, -11.5); // parachute
    crate.vx *= Math.pow(0.86, dt); crate.vz *= Math.pow(0.86, dt);
    crate.x += crate.vx * dt + Math.sin(sortie.time * 1.7 + crate.sway) * dt * 2.4;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
    if (crate.y <= ground + 1.4) {
      crate.y = ground + 1.4;
      crate.landed = true;
      const zone = CARGO_ZONES[sortie.cargoDone];
      if (zone && Math.hypot(crate.x - zone.x, crate.z - zone.z) < zone.r) {
        const near = 1 - Math.hypot(crate.x - zone.x, crate.z - zone.z) / zone.r;
        const points = 600 + Math.round(500 * near);
        sortie.score += points;
        sortie.cargoDone += 1;
        crate.scored = true;
        say(sortie, `Post delivered to ${zone.name}! +${points}`, 4);
        if (sortie.cargoDone >= CARGO_ZONES.length) {
          say(sortie, 'Every cove supplied — land back on Tern Island.', 5);
        }
      } else {
        say(sortie, ground <= 1 ? 'Splash. The fish get the post today.'
                               : 'Crate down outside the cove marker.');
      }
    }
  }
}

// Sortie completion: objectives done, wheels stopped on the home strip.
export function checkSortieEnd(plane, sortie) {
  if (sortie.phase !== 'flying') return;
  if (sortie.mission.kind === 'landing' && !sortie.coneRounded) {
    if (Math.hypot(plane.x - 1900, plane.z + 2700) < 1500 && plane.y > 480) {
      sortie.coneRounded = true;
      sortie.score += 600;
      say(sortie, 'Ember Cone rounded at altitude — now the short final. +600', 4.5);
    }
  }
  const objectivesDone =
    (sortie.mission.kind === 'rings' && sortie.ringIndex >= RINGS.length) ||
    (sortie.mission.kind === 'cargo' && sortie.cargoDone >= CARGO_ZONES.length) ||
    (sortie.mission.kind === 'landing' && sortie.coneRounded);
  const stoppedHome = !plane.airborne && plane.speed < 1.2 && onRunway(plane.x, plane.z)
                   && sortie.time > 20;
  if (objectivesDone && stoppedHome) {
    const timeBonus = Math.max(0, Math.round((sortie.mission.timeLimit - sortie.time) * 4));
    const fuelBonus = Math.round(plane.fuel * 6);
    const hullBonus = Math.round(plane.hull * 4);
    sortie.score += timeBonus + fuelBonus + hullBonus;
    sortie.phase = 'done';
    sortie.message = `Sortie complete. Time +${timeBonus} · Fuel +${fuelBonus} · Hull +${hullBonus}`;
  } else if (sortie.time > sortie.mission.timeLimit && sortie.phase === 'flying') {
    say(sortie, 'The dawn patrol window has closed — land anyway for pride.', 5);
    sortie.mission = { ...sortie.mission, timeLimit: sortie.time + 9999 };
  }
  if (plane.hull <= 0 && sortie.phase === 'flying') {
    crash(sortie, plane, 'The hull gave up. She settles into the shallows, dignity intact.');
  }
}

export function objectiveText(plane, sortie) {
  if (sortie.mission.kind === 'rings') {
    return sortie.ringIndex < RINGS.length
      ? `Ring ${sortie.ringIndex + 1} of ${RINGS.length} — follow the beacon`
      : 'All rings done — land on runway 36';
  }
  if (sortie.mission.kind === 'cargo') {
    const zone = CARGO_ZONES[sortie.cargoDone];
    return zone ? `Drop at ${zone.name} (SPACE) · ${sortie.cargoLeft} crates`
                : 'Coves supplied — land on runway 36';
  }
  return sortie.coneRounded
    ? 'Cone rounded — land gently on runway 36'
    : 'Climb over Ember Cone (the smoking peak, north-east)';
}

export function objectivePoint(sortie) {
  if (sortie.mission.kind === 'rings') {
    const ring = RINGS[sortie.ringIndex];
    return ring ? { x: ring.x, y: ring.y, z: ring.z } : { x: RUNWAY.cx, y: 40, z: RUNWAY.cz };
  }
  if (sortie.mission.kind === 'cargo') {
    const zone = CARGO_ZONES[sortie.cargoDone];
    return zone ? { x: zone.x, y: 30, z: zone.z } : { x: RUNWAY.cx, y: 40, z: RUNWAY.cz };
  }
  return sortie.coneRounded
    ? { x: RUNWAY.cx, y: 40, z: RUNWAY.cz }
    : { x: 1900, y: 560, z: -2700 };
}

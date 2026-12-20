// The Dawn Kite herself, drawn from the chase camera: cream fuselage,
// coral cheatline, teal wings, a blurred propeller disc, lit navigation
// lamps and a glass canopy catching the first sun.

export function drawAircraft(ctx, width, height, plane, time, exhaust) {
  const cx = width / 2;
  const cy = height * 0.635 - plane.pitch * height * 0.10;
  const u = height / 720 * 0.8; // design unit at 720p
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  ctx.scale(u, u * 0.88);

  // Exhaust puffs trail behind when the throttle is open.
  for (const puff of exhaust) {
    ctx.globalAlpha = puff.alpha;
    ctx.fillStyle = '#e8dfe8';
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const wingSpan = 330, wingY = 6;
  const dihedral = 26 + Math.abs(plane.roll) * 8;

  // Tailplane first, behind the fuselage.
  ctx.fillStyle = '#1f6f6b';
  ctx.beginPath();
  ctx.moveTo(-118, 58); ctx.lineTo(-30, 44); ctx.lineTo(30, 44); ctx.lineTo(118, 58);
  ctx.lineTo(104, 72); ctx.lineTo(-104, 72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a45';
  ctx.fillRect(-118, 56, 20, 13); ctx.fillRect(98, 56, 20, 13);

  // Vertical fin with the patrol's rising-sun roundel.
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath();
  ctx.moveTo(-7, 62); ctx.lineTo(-4, -6); ctx.quadraticCurveTo(0, -22, 12, -8);
  ctx.lineTo(17, 62);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(4, 22, 13, Math.PI, 0); ctx.fill();
  ctx.fillRect(-9, 22, 26, 3.4);
  ctx.fillStyle = '#1f6f6b';
  ctx.fillRect(-9, 30, 26, 3);

  // Main wing: teal top surface, coral tips, ailerons that answer the stick.
  const aileron = plane.roll * 9;
  for (const side of [-1, 1]) {
    const tipX = side * wingSpan / 2, tipY = wingY - dihedral;
    const grad = ctx.createLinearGradient(0, wingY - 30, 0, wingY + 34);
    grad.addColorStop(0, '#2b8a82');
    grad.addColorStop(0.55, '#1f6f6b');
    grad.addColorStop(1, '#174f4d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, wingY - 16);
    ctx.lineTo(tipX, tipY - 12);
    ctx.quadraticCurveTo(tipX + side * 9, tipY, tipX, tipY + 13);
    ctx.lineTo(side * 30, wingY + 26 + aileron * side);
    ctx.closePath(); ctx.fill();
    // Coral tip and white patrol stripe.
    ctx.fillStyle = '#ff7a45';
    ctx.beginPath();
    ctx.moveTo(side * (wingSpan / 2 - 44), tipY - 9);
    ctx.lineTo(tipX, tipY - 12);
    ctx.quadraticCurveTo(tipX + side * 9, tipY, tipX, tipY + 13);
    ctx.lineTo(side * (wingSpan / 2 - 44), tipY + 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(246,234,210,0.9)';
    ctx.fillRect(side > 0 ? 58 : -70, wingY - 8, 12, 26);
    // Wing struts down to the fuselage.
    ctx.strokeStyle = '#d9c9a8';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(side * 96, wingY + 8);
    ctx.lineTo(side * 20, 66);
    ctx.stroke();
    // Navigation lamp: port red, starboard green, both lit.
    const lampColour = side < 0 ? '#ff4a3d' : '#39e07a';
    const lamp = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, 26);
    lamp.addColorStop(0, lampColour);
    lamp.addColorStop(0.35, lampColour + 'aa');
    lamp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.arc(tipX, tipY, 26, 0, Math.PI * 2); ctx.fill();
  }

  // Fixed landing gear with spatted wheels, tucked under the wing roots.
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#8a7a5e'; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * 34, 52); ctx.lineTo(side * 58, 104);
      ctx.stroke();
      ctx.fillStyle = '#2c2c34';
      ctx.beginPath(); ctx.ellipse(side * 60, 112, 13, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f6ead2';
      ctx.beginPath(); ctx.ellipse(side * 60, 112, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Fuselage: a tapered cream teardrop, coral cheatline, rivet rows.
  const body = ctx.createLinearGradient(-44, 0, 44, 0);
  body.addColorStop(0, '#d9c6a4');
  body.addColorStop(0.32, '#fbf2dc');
  body.addColorStop(0.62, '#f3e3c2');
  body.addColorStop(1, '#c4a87e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.bezierCurveTo(38, -58, 46, -18, 40, 26);
  ctx.bezierCurveTo(34, 66, 18, 92, 0, 96);
  ctx.bezierCurveTo(-18, 92, -34, 66, -40, 26);
  ctx.bezierCurveTo(-46, -18, -38, -58, 0, -64);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-41, 18); ctx.quadraticCurveTo(0, 30, 41, 18);
  ctx.lineTo(39, 32); ctx.quadraticCurveTo(0, 44, -39, 32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,70,50,0.5)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(-36 + i * 2.2, -34 + i * 9, 1.8, 1.8);
    ctx.fillRect(34 - i * 2.2, -34 + i * 9, 1.8, 1.8);
  }
  // Registration on the rear fuselage.
  ctx.fillStyle = '#37505e';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('DK-07', 0, 82);

  // Canopy glass with the dawn reflected in it, pilot's helmet inside.
  const glass = ctx.createLinearGradient(-24, -52, 24, 6);
  glass.addColorStop(0, '#ffe3b0');
  glass.addColorStop(0.4, '#7fb6c9');
  glass.addColorStop(1, '#2c5a72');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.bezierCurveTo(24, -50, 28, -22, 24, 4);
  ctx.quadraticCurveTo(0, 14, -24, 4);
  ctx.bezierCurveTo(-28, -22, -24, -50, 0, -56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-9, -34, 6, 15, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8c4a3f'; // leather helmet
  ctx.beginPath(); ctx.arc(0, -12, 10.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(0, -10, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#37505e'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-24, 4); ctx.quadraticCurveTo(0, 14, 24, 4); ctx.stroke();

  // Engine cowling and the blurred propeller disc.
  ctx.fillStyle = '#1f6f6b';
  ctx.beginPath(); ctx.ellipse(0, -62, 27, 15, 0, 0, Math.PI * 2); ctx.fill();
  const blur = 0.16 + plane.throttle * 0.3;
  const disc = ctx.createRadialGradient(0, -66, 6, 0, -66, 86);
  disc.addColorStop(0, `rgba(60,50,50,${blur + 0.22})`);
  disc.addColorStop(0.82, `rgba(80,66,60,${blur})`);
  disc.addColorStop(0.97, `rgba(240,220,190,${blur + 0.18})`);
  disc.addColorStop(1, 'rgba(240,220,190,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(0, -66, 86, 30, 0, 0, Math.PI * 2); ctx.fill();
  // Two blade ghosts sweeping through the disc.
  ctx.save();
  ctx.translate(0, -66);
  ctx.rotate(plane.propAngle);
  ctx.scale(1, 0.36);
  ctx.fillStyle = `rgba(44,36,34,${0.35 + plane.throttle * 0.3})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 46, 0, 40, 8.5, side * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc44d';
    ctx.beginPath();
    ctx.ellipse(side * 80, side * 3, 7, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(44,36,34,${0.35 + plane.throttle * 0.3})`;
  }
  ctx.restore();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.ellipse(0, -66, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(-3, -69, 3.4, 2.4, -0.5, 0, Math.PI * 2); ctx.fill();

  // Tail strobe, blinking white.
  if (Math.sin(time * 5.2) > 0.72) {
    const strobe = ctx.createRadialGradient(0, 96, 0, 0, 96, 30);
    strobe.addColorStop(0, 'rgba(255,255,255,0.95)');
    strobe.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = strobe;
    ctx.beginPath(); ctx.arc(0, 96, 30, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Exhaust particles, updated in screen space behind the cowling.
export function stepExhaust(exhaust, plane, dt) {
  if (plane.throttle > 0.12 && Math.random() < plane.throttle * 0.85) {
    exhaust.push({
      x: (Math.random() - 0.5) * 26, y: 30 + Math.random() * 18,
      r: 3 + Math.random() * 5, alpha: 0.2 + plane.throttle * 0.22, age: 0,
    });
  }
  for (let i = exhaust.length - 1; i >= 0; i--) {
    const puff = exhaust[i];
    puff.age += dt;
    puff.y += dt * (60 + plane.speed * 1.5);
    puff.x += dt * plane.roll * -70;
    puff.r += dt * 26;
    puff.alpha *= Math.pow(0.12, dt);
    if (puff.alpha < 0.012) exhaust.splice(i, 1);
  }
  if (exhaust.length > 90) exhaust.splice(0, exhaust.length - 90);
}

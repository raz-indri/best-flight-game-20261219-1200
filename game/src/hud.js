// HUD and lit instruments: altitude, airspeed and heading always
// readable, plus compass tape, artificial horizon, fuel/hull, minimap,
// objective, score, combo, menu and sortie-end panels.
import { TITLE, TAGLINE, SCOPE_LINE, WEATHERS, clamp, formatClock, headingDegrees, wrapAngle } from './config.js';
import { ISLANDS, RUNWAY, nearestIslandName } from './world.js';
import { currentTarget, gradeFor } from './flight.js';
import { CONTROL_LINES } from './input.js';
import { project } from './render.js';

const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(14,20,30,' + (alpha || 0.62) + ')';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, label, valueText, fraction, colour) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#141c26';
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(240,230,205,0.8)';
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - (i % 5 === 0 ? 16 : 12)), cy + Math.sin(a) * (r - (i % 5 === 0 ? 16 : 12)));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
  ctx.stroke();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 13px ' + FONT;
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px ' + FONT;
  ctx.fillText(valueText, cx, cy + r * 0.52 + 23);
}

function bar(ctx, x, y, w, label, fraction, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ead2';
  ctx.font = 'bold 13px ' + FONT;
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = fraction < 0.22 ? '#ff5a47' : colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * clamp(fraction, 0, 1)), 13, 6); ctx.fill();
}

export function drawCompassTape(ctx, state, width) {
  const heading = headingDegrees(state.plane.heading);
  panel(ctx, width / 2 - 215, 14, 430, 54, 0.55);
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((heading + d) % 360 + 360) % 360;
    const x = width / 2 + d * 3.1;
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.fillStyle = deg % 45 === 0 ? '#ffd98a' : 'rgba(240,235,220,0.75)';
    ctx.font = deg % 45 === 0 ? 'bold 19px ' + FONT : '13px ' + FONT;
    ctx.fillText(names[deg] || String(deg), x, 42);
    ctx.fillRect(x - 1, 48, 2, 9);
  }
  ctx.fillStyle = '#ffcf6e';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 9, 14);
  ctx.lineTo(width / 2 + 9, 14);
  ctx.lineTo(width / 2, 27);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 16px ' + FONT;
  ctx.fillText('HDG ' + String(heading).padStart(3, '0') + '°', width / 2, 64);
}

export function drawInstruments(ctx, state, width, height) {
  const p = state.plane;
  const cockpit = state.camera === 'cockpit';
  const baseY = cockpit ? height - 92 : height - 86;
  const r = cockpit ? 66 : 58;
  panel(ctx, 16, baseY - r - 14, 372, r * 2 + 28, cockpit ? 0.35 : 0.62);
  gauge(ctx, 92, baseY, r, 'ALTITUDE m', String(Math.round(p.y)), p.y / 620, '#7fd4ff');
  gauge(ctx, 228, baseY, r, 'SPEED km/h', String(Math.round(p.speed * 3.6)), p.speed / 140, p.stalled ? '#ff5a47' : '#ffd98a');
  // Artificial horizon.
  const hx = 338, hy = baseY, hr = r * 0.78;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-p.roll);
  ctx.fillStyle = '#3f74a8';
  ctx.fillRect(-hr, -hr + p.pitch * 90, hr * 2, hr * 2);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(-hr, p.pitch * 90, hr * 2, hr);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hr, p.pitch * 90); ctx.lineTo(hr, p.pitch * 90); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - 30, hy); ctx.lineTo(hx - 9, hy); ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 9, hy); ctx.lineTo(hx + 30, hy);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 12px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', hx, hy + hr + 16);

  // Throttle, fuel and hull in the centre.
  const bx = width / 2 - 130, by = height - 96;
  panel(ctx, bx - 16, by - 30, 292, 112, cockpit ? 0.35 : 0.62);
  bar(ctx, bx, by, 260, 'THROTTLE ' + Math.round(p.throttle * 100) + '%', p.throttle, '#ffb347');
  bar(ctx, bx, by + 34, 260, 'FUEL ' + Math.round(p.fuel) + '%', p.fuel / 100, '#7fd4ff');
  bar(ctx, bx, by + 68, 260, 'HULL ' + Math.round(p.hull) + '%', p.hull / 100, '#8fe388');
}

export function drawMinimap(ctx, state, width, height) {
  const mw = 196, mh = 196, x0 = width - mw - 18, y0 = height - mh - 18;
  panel(ctx, x0, y0, mw, mh, 0.62);
  const mapX = (x) => x0 + mw / 2 + x * 0.032;
  const mapY = (z) => y0 + mh - 14 - (z + 500) * 0.0215;
  ctx.fillStyle = 'rgba(50,110,140,0.55)';
  ctx.beginPath(); ctx.roundRect(x0 + 8, y0 + 8, mw - 16, mh - 16, 10); ctx.fill();
  for (const isle of ISLANDS) {
    ctx.fillStyle = '#6f9a55';
    ctx.beginPath();
    ctx.ellipse(mapX(isle.x), mapY(isle.z), isle.r * 0.032, isle.r * 0.0215, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#f4ead2';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mapX(RUNWAY.x), mapY(RUNWAY.z - RUNWAY.length / 2));
  ctx.lineTo(mapX(RUNWAY.x), mapY(RUNWAY.z + RUNWAY.length / 2));
  ctx.stroke();
  state.rings.forEach((ring, i) => {
    ctx.fillStyle = ring.done ? 'rgba(140,230,150,0.8)' : i === state.ringsDone ? '#ffcf6e' : 'rgba(140,225,255,0.85)';
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === state.ringsDone ? 5.5 : 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  const p = state.plane;
  ctx.save();
  ctx.translate(mapX(p.x), mapY(p.z));
  ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 12px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('6 ISLANDS · N ↑', x0 + mw / 2, y0 + 22);
}

export function drawObjectiveAndScore(ctx, state, width) {
  const target = currentTarget(state);
  const p = state.plane;
  const dist = Math.round(Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z));
  panel(ctx, 16, 14, 392, 104, 0.62);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 21px ' + FONT;
  ctx.fillText(TITLE, 32, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px ' + FONT;
  ctx.fillText(target.label + ' · ' + dist + ' m', 32, 70);
  ctx.font = '14px ' + FONT;
  ctx.fillStyle = 'rgba(240,235,220,0.9)';
  ctx.fillText(WEATHERS[state.weather].name + ' over ' + nearestIslandName(p.x, p.z)
    + ' · mail ' + state.satchelsDone + '/9', 32, 94);

  panel(ctx, width - 268, 14, 252, 104, 0.62);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px ' + FONT;
  ctx.fillText(state.score.toLocaleString('en-US'), width - 34, 48);
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('SCORE · COMBO x' + state.combo, width - 34, 72);
  ctx.fillStyle = 'rgba(240,235,220,0.92)';
  ctx.font = '15px ' + FONT;
  ctx.fillText('TIME ' + formatClock(state.time) + ' · RINGS ' + state.ringsDone + '/24', width - 34, 96);
}

export function drawTargetArrow(ctx, state, cam, width, height) {
  const target = currentTarget(state);
  const q = project(cam, target.x, target.y, target.z);
  const p = state.plane;
  const bearing = Math.atan2(target.x - p.x, target.z - p.z);
  const rel = wrapAngle(bearing - p.heading);
  if (q && q.x > 60 && q.x < width - 60 && q.y > 90 && q.y < height - 170) return;
  const cx = width / 2, cy = height * 0.42;
  const ax = cx + Math.sin(rel) * width * 0.36;
  const ay = cy - Math.cos(rel) * 30 + clamp((p.y - target.y) * 0.25, -70, 70);
  ctx.save();
  ctx.translate(clamp(ax, 70, width - 70), clamp(ay, 110, height - 210));
  ctx.rotate(rel);
  ctx.fillStyle = '#ffcf6e';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(19, 16); ctx.lineTo(0, 6); ctx.lineTo(-19, 16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawWarningsAndMessage(ctx, state, width, height) {
  const p = state.plane;
  if (p.stalled && state.mode === 'flying') {
    ctx.fillStyle = Math.sin(state.time * 10) > 0 ? '#ff5a47' : '#ffb0a0';
    ctx.font = 'bold 30px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('STALL — nose down, add throttle', width / 2, height * 0.30);
  } else if (p.fuel < 20 && state.mode === 'flying') {
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 24px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('LOW FUEL — thread rings, grab satchels', width / 2, height * 0.30);
  }
  if (state.messageTime > 0 && state.mode === 'flying') {
    ctx.globalAlpha = clamp(state.messageTime, 0, 1);
    panel(ctx, width / 2 - 330, height * 0.155, 660, 46, 0.6);
    ctx.fillStyle = '#fff2cf';
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(state.message, width / 2, height * 0.155 + 30);
    ctx.globalAlpha = 1;
  }
  if (state.flash > 0) {
    ctx.fillStyle = 'rgba(255,205,110,' + state.flash * 0.13 + ')';
    ctx.fillRect(0, 0, width, height);
  }
}

export function drawMenu(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(10,14,24,0.34)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 430, 64, 860, 330, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 64px ' + FONT;
  ctx.fillText(TITLE, width / 2, 142);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 24px ' + FONT;
  ctx.fillText(TAGLINE, width / 2, 182);
  ctx.font = 'bold 19px ' + FONT;
  ctx.fillStyle = '#9fe0ff';
  ctx.fillText(SCOPE_LINE, width / 2, 216);
  ctx.fillStyle = 'rgba(244,234,210,0.96)';
  ctx.font = '17px ' + FONT;
  ctx.fillText('Thread each glowing ring in order — dead-centre hits build your combo.', width / 2, 252);
  ctx.fillText('Recover 9 mail satchels for fuel, mind stall, gusts and hull,', width / 2, 278);
  ctx.fillText('then land northbound, slow and flat, on the lantern-lit runway.', width / 2, 304);
  ctx.fillStyle = '#ffcf6e';
  ctx.font = 'bold 25px ' + FONT;
  ctx.fillText('Press ENTER or click to take off', width / 2, 352);
  panel(ctx, width / 2 - 430, height - 128, 860, 104, 0.72);
  ctx.fillStyle = '#f4ead2';
  ctx.font = '16px ' + FONT;
  CONTROL_LINES.forEach((line, i) => ctx.fillText(line, width / 2, height - 92 + i * 27));
}

export function drawEndPanel(ctx, state, width, height) {
  const won = state.mode === 'landed';
  ctx.fillStyle = 'rgba(10,14,24,0.42)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 380, 120, 760, 380, 0.85);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#8fe388' : '#ff8a76';
  ctx.font = 'bold 52px ' + FONT;
  ctx.fillText(won ? 'MAIL DELIVERED' : 'SORTIE LOST', width / 2, 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px ' + FONT;
  ctx.fillText(state.message, width / 2, 238);
  ctx.font = 'bold 30px ' + FONT;
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('Score ' + state.score.toLocaleString('en-US') + ' · ' + gradeFor(state), width / 2, 292);
  ctx.font = '18px ' + FONT;
  ctx.fillStyle = '#f4ead2';
  ctx.fillText('Rings ' + state.ringsDone + '/24 · Satchels ' + state.satchelsDone + '/9 · Best combo x'
    + state.bestCombo + ' · Time ' + formatClock(state.time), width / 2, 336);
  ctx.fillText('Fuel left ' + Math.round(state.plane.fuel) + '% · Hull ' + Math.round(state.plane.hull) + '%', width / 2, 368);
  ctx.fillStyle = '#ffcf6e';
  ctx.font = 'bold 24px ' + FONT;
  ctx.fillText('Press R or ENTER to fly again', width / 2, 440);
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(10,14,24,0.45)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', width / 2, height / 2 - 10);
  ctx.font = '20px ' + FONT;
  ctx.fillText('P resume · R restart · C camera · M mute', width / 2, height / 2 + 34);
}

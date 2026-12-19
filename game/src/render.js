// Rendering: pseudo-3D projection of the archipelago — terrain mesh,
// sea, lit runway, glowing rings, villages, lighthouses and the
// Emberwing herself in chase view, or her nose and prop in cockpit view.
import { WEATHERS, clamp, lerp } from './config.js';
import { RUNWAY, LIGHTHOUSES, terrainHeight } from './world.js';
import { currentTarget } from './flight.js';

export function makeCamera(state, width, height) {
  const p = state.plane;
  const chase = state.camera === 'chase';
  const back = chase ? 46 : -3;
  const cam = {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y + (chase ? 14 : 3),
    z: p.z - Math.cos(p.heading) * back,
    heading: p.heading,
    pitch: p.pitch * (chase ? 0.55 : 0.92),
    roll: p.roll * (chase ? 0.45 : 0.85),
    width, height, focal: height * 0.98,
  };
  if (state.shake > 0) {
    cam.x += Math.sin(state.time * 47) * state.shake * 2.4;
    cam.y += Math.cos(state.time * 53) * state.shake * 2.0;
  }
  return cam;
}

export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dz * cosH;
  const right = dx * cosH - dz * sinH;
  const sinP = Math.sin(cam.pitch), cosP = Math.cos(cam.pitch);
  const f2 = fwd * cosP + dy * sinP;
  const up = -fwd * sinP + dy * cosP;
  if (f2 < 6) return null;
  const s = cam.focal / f2;
  let sx = right * s, sy = -up * s;
  const sinR = Math.sin(cam.roll), cosR = Math.cos(cam.roll);
  const rx = sx * cosR - sy * sinR;
  const ry = sx * sinR + sy * cosR;
  return { x: cam.width / 2 + rx, y: cam.height * 0.46 + ry, s, f: f2 };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function terrainColor(h, slope, weather, x, z, time) {
  const light = weather.light;
  if (h < 1.5) {
    const sparkle = 0.92 + 0.14 * Math.sin(x * 0.05 + z * 0.04 + time * 2.2);
    return shade('#1d5f78', light * sparkle);
  }
  let base = '#c9a86a';                       // sand
  if (h > 9) base = '#5d8a4a';                // grass
  if (h > 55) base = '#4a7a52';               // forest green
  if (h > 130) base = '#7a7264';              // rock
  if (h > 230) base = '#e8e2d4';              // pale summit
  if (slope > 0.55 && h > 20) base = '#6b5a48'; // cliff
  const vary = 0.9 + 0.18 * Math.sin(x * 0.013 + z * 0.017);
  return shade(base, light * vary);
}

export function drawSky(ctx, state, width, height) {
  const w = WEATHERS[state.weather];
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, w.skyTop);
  grad.addColorStop(0.52, w.skyMid);
  grad.addColorStop(0.78, w.skyLow);
  grad.addColorStop(1, w.skyMid);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Low sun with a halo, sliding as the heading turns.
  const p = state.plane;
  const sunX = width * (0.72 - Math.sin(p.heading) * 0.35);
  const sunY = height * (0.34 - p.pitch * 0.5);
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,236,190,0.95)');
  halo.addColorStop(0.18, 'rgba(255,190,110,0.55)');
  halo.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.beginPath();
  ctx.arc(sunX, sunY, state.weather === 2 ? 30 : 38, 0, Math.PI * 2);
  ctx.fillStyle = state.weather === 2 ? '#ffb37a' : '#fff3cf';
  ctx.fill();
  // Early stars in storm dusk.
  if (state.weather === 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173 + 41) % width, sy = (i * 97 + 23) % (height * 0.4);
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
}

export function drawTerrain(ctx, state, cam) {
  const weather = WEATHERS[state.weather];
  const step = 150, extent = 3000;
  const gx = Math.round(cam.x / step) * step;
  const gz = Math.round(cam.z / step) * step;
  const cells = [];
  for (let ix = -extent; ix < extent; ix += step) {
    for (let iz = -extent; iz < extent; iz += step) {
      const x = gx + ix, z = gz + iz;
      const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
      const h01 = terrainHeight(x, z + step), h11 = terrainHeight(x + step, z + step);
      const avg = (h00 + h10 + h01 + h11) / 4;
      const pts = [
        project(cam, x, Math.max(0, h00), z),
        project(cam, x + step, Math.max(0, h10), z),
        project(cam, x + step, Math.max(0, h11), z + step),
        project(cam, x, Math.max(0, h01), z + step),
      ];
      if (pts.some((q) => !q)) continue;
      const depth = Math.hypot(x - cam.x, z - cam.z);
      if (depth > extent) continue;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      cells.push({ pts, avg, slope, depth, x, z });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const c of cells) {
    poly(ctx, c.pts, terrainColor(c.avg, c.slope, weather, c.x, c.z, state.time));
    const fogA = clamp((c.depth - 900) / 2600, 0, 0.72);
    if (fogA > 0.02) poly(ctx, c.pts, weather.fog + fogA + ')');
  }
}

export function drawRunway(ctx, state, cam) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, y = RUNWAY.altitude + 1.5;
  const corners = [
    project(cam, RUNWAY.x - hw, y, RUNWAY.z - hl),
    project(cam, RUNWAY.x + hw, y, RUNWAY.z - hl),
    project(cam, RUNWAY.x + hw, y, RUNWAY.z + hl),
    project(cam, RUNWAY.x - hw, y, RUNWAY.z + hl),
  ];
  if (corners.some((q) => !q)) return;
  poly(ctx, corners, '#33383f');
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = 'rgba(255,246,220,0.95)';
  for (let i = 0; i < 9; i++) {
    const z0 = RUNWAY.z - hl + 50 + i * 76;
    const a = project(cam, RUNWAY.x, y + 0.4, z0);
    const b = project(cam, RUNWAY.x, y + 0.4, z0 + 38);
    if (a && b) {
      ctx.lineWidth = Math.max(1.5, a.s * 3);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Edge lights: amber lanterns guiding the final approach.
  for (let i = 0; i <= 12; i++) {
    const z = RUNWAY.z - hl + (i / 12) * RUNWAY.length;
    for (const side of [-1, 1]) {
      const q = project(cam, RUNWAY.x + side * (hw + 7), y + 3, z);
      if (!q) continue;
      const r = clamp(q.s * 3.2, 1.6, 7);
      const glow = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 3.4);
      glow.addColorStop(0, 'rgba(255,214,130,0.95)');
      glow.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(q.x, q.y, r * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath(); ctx.arc(q.x, q.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach chevrons south of the threshold.
  ctx.fillStyle = 'rgba(255,190,90,0.9)';
  for (let i = 1; i <= 4; i++) {
    const z = RUNWAY.z - hl - i * 90;
    const a = project(cam, RUNWAY.x - 26, RUNWAY.altitude + 8, z);
    const b = project(cam, RUNWAY.x, RUNWAY.altitude + 8, z + 34);
    const c = project(cam, RUNWAY.x + 26, RUNWAY.altitude + 8, z);
    if (a && b && c) {
      ctx.lineWidth = Math.max(2, a.s * 4);
      ctx.strokeStyle = 'rgba(255,190,90,0.9)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
  }
}

export function drawRingsAndSatchels(ctx, state, cam) {
  const target = currentTarget(state);
  const ordered = [...state.rings].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const ring of ordered) {
    if (ring.done) continue;
    const isNext = target.kind === 'ring' && ring.index === state.ringsDone;
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const q = project(cam, ring.x + Math.cos(a) * ring.radius, ring.y + Math.sin(a) * ring.radius, ring.z);
      if (!q) { pts.length = 0; break; }
      pts.push(q);
    }
    if (!pts.length) continue;
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (isNext && centre) {
      // Light pillar so the next ring reads from a kilometre away.
      const top = project(cam, ring.x, ring.y + 260, ring.z);
      const bottom = project(cam, ring.x, Math.max(0, terrainHeight(ring.x, ring.z)), ring.z);
      if (top && bottom) {
        ctx.strokeStyle = 'rgba(255,205,110,0.35)';
        ctx.lineWidth = clamp(centre.s * 10, 3, 22);
        ctx.beginPath(); ctx.moveTo(bottom.x, bottom.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.closePath();
    ctx.fillStyle = isNext ? 'rgba(255,190,80,0.13)' : 'rgba(120,220,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = isNext ? '#ffcf6e' : 'rgba(140,225,255,0.8)';
    ctx.lineWidth = clamp((centre ? centre.s : 1) * (isNext ? 7 : 4), 2, 16);
    ctx.shadowColor = isNext ? '#ffb347' : '#57c8ff';
    ctx.shadowBlur = isNext ? 26 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (isNext && centre) {
      ctx.fillStyle = '#fff2cf';
      ctx.font = 'bold ' + clamp(centre.s * 22, 15, 34) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(ring.index + 1), centre.x, centre.y + 8);
    }
  }
  for (const s of state.satchels) {
    if (s.taken) continue;
    const bobY = s.y + Math.sin(state.time * 2 + s.bob) * 6;
    const q = project(cam, s.x, bobY, s.z);
    if (!q || q.f > 2600) continue;
    const r = clamp(q.s * 13, 3, 26);
    const glow = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 2.6);
    glow.addColorStop(0, 'rgba(255,220,140,0.9)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(q.x, q.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(q.x - r * 0.7, q.y - r * 0.5, r * 1.4, r);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(q.x - r * 0.7, q.y - r * 0.12, r * 1.4, r * 0.24);
  }
}

export function drawVillagesAndLighthouses(ctx, state, cam, houses) {
  // Pine trees scattered by a deterministic hash over green slopes.
  const step = 95;
  const gx = Math.round(cam.x / step) * step;
  const gz = Math.round(cam.z / step) * step;
  for (let ix = -1600; ix < 1600; ix += step) {
    for (let iz = -200; iz < 2200; iz += step) {
      const x = gx + ix + ((ix * 31 + iz * 17) % 41);
      const z = gz + iz + ((ix * 13 + iz * 29) % 37);
      const h = terrainHeight(x, z);
      if (h < 10 || h > 150) continue;
      const q = project(cam, x, h, z);
      if (!q || q.f > 2100) continue;
      const th = clamp(q.s * 17, 3, 34);
      ctx.fillStyle = state.weather === 2 ? '#274d33' : '#2f6b3c';
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - th);
      ctx.lineTo(q.x - th * 0.34, q.y);
      ctx.lineTo(q.x + th * 0.34, q.y);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const h of houses) {
    const q = project(cam, h.x, h.y, h.z);
    if (!q || q.f > 2400) continue;
    const w = clamp(q.s * h.size, 2, 30), hh = w * 0.8;
    ctx.fillStyle = h.hue > 0.5 ? '#e6d7bd' : '#cbb493';
    ctx.fillRect(q.x - w / 2, q.y - hh, w, hh);
    ctx.fillStyle = '#9c4a34';
    ctx.beginPath();
    ctx.moveTo(q.x - w * 0.62, q.y - hh);
    ctx.lineTo(q.x, q.y - hh * 1.55);
    ctx.lineTo(q.x + w * 0.62, q.y - hh);
    ctx.closePath(); ctx.fill();
    if (state.weather > 0 || w > 7) {
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(q.x - w * 0.14, q.y - hh * 0.62, w * 0.28, hh * 0.34);
    }
  }
  for (const lh of LIGHTHOUSES) {
    const baseY = Math.max(2, terrainHeight(lh.x, lh.z));
    const base = project(cam, lh.x, baseY, lh.z);
    const top = project(cam, lh.x, baseY + 74, lh.z);
    if (!base || !top || base.f > 3400) continue;
    const w = clamp(base.s * 13, 3, 26);
    for (let i = 0; i < 4; i++) {
      const y0 = lerp(base.y, top.y, i / 4), y1 = lerp(base.y, top.y, (i + 1) / 4);
      ctx.fillStyle = i % 2 ? '#d84f3d' : '#f4ead8';
      ctx.fillRect(base.x - w / 2, y1, w, y0 - y1);
    }
    const beamA = state.time * 0.7 + lh.x;
    ctx.fillStyle = 'rgba(255,236,170,0.20)';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + Math.cos(beamA) * 240, top.y + Math.sin(beamA) * 46 - 14);
    ctx.lineTo(top.x + Math.cos(beamA) * 240, top.y + Math.sin(beamA) * 46 + 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff0bc';
    ctx.beginPath(); ctx.arc(top.x, top.y, clamp(w * 0.42, 2, 9), 0, Math.PI * 2); ctx.fill();
  }
}

export function drawCloudsRainBirds(ctx, state, cam, clouds) {
  for (const cloud of clouds) {
    cloud.x += cloud.drift * 0.016 * (1 + state.weather);
    if (cloud.x > 2800) cloud.x = -2800;
    const q = project(cam, cloud.x, cloud.y, cloud.z);
    if (!q || q.f > 4200) continue;
    const r = clamp(q.s * cloud.scale * 0.62, 8, 150);
    ctx.fillStyle = state.weather === 0 ? 'rgba(255,244,230,0.5)' : 'rgba(190,200,215,0.45)';
    for (const [ox, oy, s] of [[0, 0, 1], [-0.55, 0.12, 0.7], [0.55, 0.1, 0.75], [0.1, -0.22, 0.65]]) {
      ctx.beginPath();
      ctx.ellipse(q.x + ox * r, q.y + oy * r * 0.5, r * s, r * 0.34 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Gulls wheeling over the water.
  ctx.strokeStyle = 'rgba(30,40,55,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const bx = state.plane.x + Math.sin(state.time * 0.24 + i * 2.4) * (180 + i * 36);
    const bz = state.plane.z + 260 + Math.cos(state.time * 0.19 + i * 1.9) * 220;
    const q = project(cam, bx, state.plane.y + 24 + Math.sin(state.time * 2 + i) * 8, bz);
    if (!q) continue;
    const flap = Math.sin(state.time * 9 + i * 2) * 5;
    ctx.beginPath();
    ctx.moveTo(q.x - 11, q.y + flap);
    ctx.quadraticCurveTo(q.x, q.y - 5, q.x + 11, q.y + flap);
    ctx.stroke();
  }
  const rain = WEATHERS[state.weather].rain;
  if (rain > 0) {
    ctx.strokeStyle = 'rgba(210,230,245,' + (0.24 + rain * 0.3) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const slant = 9 + state.weather * 7;
    for (let i = 0; i < 150 * rain; i++) {
      const rx = ((i * 137 + state.time * 620) % (cam.width + 80)) - 40;
      const ry = ((i * 251 + state.time * 1150) % (cam.height + 60)) - 30;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - slant, ry + 24);
    }
    ctx.stroke();
  }
}

export function drawEmberwingChase(ctx, state, width, height) {
  const p = state.plane;
  const cx = width / 2;
  const cy = height * 0.66 + Math.sin(state.time * 2.1) * 4;
  const bank = p.roll;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.72);
  ctx.scale(0.82, 0.6); // foreshortened chase view, ring stays visible ahead
  const wingY = 6 + Math.abs(bank) * 10;
  // Main wing with lantern pods and lit nav lights.
  const wing = ctx.createLinearGradient(-215, 0, 215, 0);
  wing.addColorStop(0, '#b8432f');
  wing.addColorStop(0.5, '#e8e0cc');
  wing.addColorStop(1, '#b8432f');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-218, wingY + 26);
  ctx.lineTo(-58, wingY - 14);
  ctx.lineTo(58, wingY - 14);
  ctx.lineTo(218, wingY + 26);
  ctx.lineTo(206, wingY + 48);
  ctx.lineTo(-206, wingY + 48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#31435c';
  ctx.fillRect(-150, wingY + 8, 52, 15);
  ctx.fillRect(98, wingY + 8, 52, 15);
  for (const side of [-1, 1]) {
    const lx = side * 168, ly = wingY + 42;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 44);
    glow.addColorStop(0, 'rgba(255,214,130,0.95)');
    glow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(lx - 11, ly - 13, 22, 26);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(lx - 7, ly - 8, 14, 16);
    const blink = Math.sin(state.time * 6) > 0;
    ctx.fillStyle = side < 0 ? (blink ? '#ff4444' : '#7a2222') : (blink ? '#44ff88' : '#1d6b3a');
    ctx.beginPath(); ctx.arc(side * 214, wingY + 34, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Fuselage, canopy, tail.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#c9bda2');
  body.addColorStop(0.5, '#f2ead6');
  body.addColorStop(1, '#b3a284');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.quadraticCurveTo(36, -70, 34, 8);
  ctx.quadraticCurveTo(30, 82, 13, 128);
  ctx.lineTo(-13, 128);
  ctx.quadraticCurveTo(-30, 82, -34, 8);
  ctx.quadraticCurveTo(-36, -70, 0, -118);
  ctx.fill();
  ctx.fillStyle = '#b8432f';
  ctx.fillRect(-34, -6, 68, 17);
  const canopy = ctx.createLinearGradient(0, -92, 0, -18);
  canopy.addColorStop(0, '#bfe6f2');
  canopy.addColorStop(1, '#2c5a78');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -52, 24, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-8, -68, 7, 20, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Pilot silhouette and scarf.
  ctx.fillStyle = '#4a3220';
  ctx.beginPath(); ctx.arc(0, -48, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e2703a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(8, -40);
  ctx.quadraticCurveTo(34, -26 + Math.sin(state.time * 7) * 6, 52, -8 + Math.sin(state.time * 9) * 8);
  ctx.stroke();
  // Tailplane and fin with the ember mark.
  ctx.fillStyle = '#d8cdb2';
  ctx.beginPath();
  ctx.moveTo(-86, 128); ctx.lineTo(86, 128); ctx.lineTo(70, 150); ctx.lineTo(-70, 150);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b8432f';
  ctx.beginPath();
  ctx.moveTo(-7, 82); ctx.lineTo(0, 42); ctx.lineTo(9, 82); ctx.lineTo(7, 140); ctx.lineTo(-7, 140);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(0, 104, 8, 0, Math.PI * 2); ctx.fill();
  // Propeller blur at the nose.
  ctx.save();
  ctx.translate(0, -122);
  ctx.rotate(state.time * (6 + p.throttle * 26));
  ctx.fillStyle = 'rgba(40,34,28,0.34)';
  ctx.beginPath(); ctx.ellipse(0, 0, 92, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#5a3d22';
  ctx.beginPath(); ctx.arc(0, -122, 11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawCockpitFrame(ctx, state, width, height) {
  const p = state.plane;
  // Nose and spinning prop ahead of the windscreen.
  ctx.fillStyle = '#a63d2b';
  ctx.beginPath();
  ctx.moveTo(width * 0.40, height * 0.74);
  ctx.quadraticCurveTo(width * 0.5, height * 0.52, width * 0.60, height * 0.74);
  ctx.lineTo(width * 0.60, height * 0.80);
  ctx.lineTo(width * 0.40, height * 0.80);
  ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.translate(width / 2, height * 0.585);
  ctx.rotate(state.time * (6 + p.throttle * 26));
  ctx.fillStyle = 'rgba(35,30,26,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 0, width * 0.19, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Windscreen pillars and coaming.
  ctx.strokeStyle = '#26303c';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height);
  ctx.lineTo(width * 0.24, height * 0.30);
  ctx.moveTo(width * 0.94, height);
  ctx.lineTo(width * 0.76, height * 0.30);
  ctx.stroke();
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(width * 0.24, height * 0.30);
  ctx.quadraticCurveTo(width * 0.5, height * 0.16, width * 0.76, height * 0.30);
  ctx.stroke();
  // Dashboard mass; the lit gauges are drawn by the HUD over it.
  const dash = ctx.createLinearGradient(0, height * 0.70, 0, height);
  dash.addColorStop(0, '#3d4652');
  dash.addColorStop(1, '#1c222b');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.80);
  ctx.quadraticCurveTo(width * 0.5, height * 0.68, width, height * 0.80);
  ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWING · LANTERN POST', width / 2, height * 0.775);
  // Yoke that moves with roll and pitch.
  const yx = width / 2 + p.roll * 46, yy = height * 0.92 + p.pitch * 60;
  ctx.strokeStyle = '#141a21';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(width / 2, height);
  ctx.lineTo(yx, yy);
  ctx.moveTo(yx - 62, yy - 14);
  ctx.quadraticCurveTo(yx, yy + 22, yx + 62, yy - 14);
  ctx.stroke();
}

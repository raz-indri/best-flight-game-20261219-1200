// The archipelago: six islands, a winding ring route, mail satchels,
// lighthouses, villages and the final lit runway on Ember Atoll.
import { WORLD } from './config.js';

export const ISLANDS = [
  { x: 0, z: 0, r: 620, peak: 95, name: 'Tern Holm' },
  { x: -1150, z: 1250, r: 780, peak: 210, name: 'Kite Ridge' },
  { x: 950, z: 2450, r: 640, peak: 120, name: 'Brine Cay' },
  { x: -850, z: 3850, r: 900, peak: 320, name: 'Lantern Peak' },
  { x: 1050, z: 5250, r: 700, peak: 150, name: 'Gull Shoal' },
  { x: 0, z: 6800, r: 980, peak: 130, name: 'Ember Atoll' },
];

// Final runway: flat strip on Ember Atoll, heading north (0 rad).
export const RUNWAY = { x: 0, z: 6800, length: 760, width: 88, altitude: 26, heading: 0 };

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0041 + z * 0.0027) * 0.55
    + Math.sin(x * -0.0019 + z * 0.0063 + 1.7) * 0.3
    + Math.sin((x + z) * 0.011) * 0.15;
}

export function terrainHeight(x, z) {
  let h = -14; // seabed
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d < 1.6) {
      const dome = Math.max(0, 1 - d * d);
      const rough = 1 + ridgeNoise(x, z) * 0.38 * dome;
      h = Math.max(h, dome * dome * isle.peak * rough - 6);
    }
  }
  // Flatten the runway plateau so a landing reads as a landing.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  if (rx < 170 && rz < RUNWAY.length / 2 + 150) {
    const m = Math.max(rx / 170, rz / (RUNWAY.length / 2 + 150));
    const t = Math.min(1, Math.max(0, (m - 0.5) / 0.5)); // dead-flat core
    h = h * t + RUNWAY.altitude * (1 - t);
  }
  // Approach funnel south of the runway: terrain steps down so the
  // lit strip is visible and landable on final, never behind a hill.
  if (Math.abs(x - RUNWAY.x) < 260 && z > RUNWAY.z - 1500 && z < RUNWAY.z - RUNWAY.length / 2) {
    const cap = RUNWAY.altitude + (RUNWAY.z - RUNWAY.length / 2 - z) * 0.045;
    const side = Math.min(1, Math.abs(x - RUNWAY.x) / 260);
    h = Math.min(h, cap + side * side * 160);
  }
  // Home strip on Tern Holm where the sortie begins.
  if (Math.abs(x) < 140 && Math.abs(z + 60) < 360) {
    const m = Math.max(Math.abs(x) / 140, Math.abs(z + 60) / 360);
    const t = Math.min(1, Math.max(0, (m - 0.5) / 0.5));
    h = h * t + 18 * (1 - t);
  }
  return h;
}

export function buildRingRoute() {
  const rings = [];
  for (let i = 0; i < WORLD.ringCount; i++) {
    const t = i / (WORLD.ringCount - 1);
    const z = 420 + t * 5850;
    // The route winds wide early, then settles onto the runway centreline.
    const x = Math.sin(t * Math.PI * 3.1) * 780 * (1 - t * 0.88);
    const ground = Math.max(0, terrainHeight(x, z));
    let y = ground + 150 + Math.sin(t * Math.PI * 5) * 55 + (i % 4 === 3 ? 70 : 0);
    if (i >= 19) y = Math.min(y, 215 - (i - 19) * 20); // glidepath into the runway
    rings.push({
      index: i, x, y: Math.min(y, 520), z,
      radius: 46 - Math.min(16, i * 0.7),
      weather: i < 8 ? 0 : i < 16 ? 1 : 2,
      done: false,
    });
  }
  return rings;
}

export function buildSatchels(rings) {
  const satchels = [];
  for (let i = 0; i < WORLD.satchelCount; i++) {
    const ring = rings[2 + i * 2];
    satchels.push({
      x: ring.x + (i % 2 ? 95 : -95), y: ring.y - 28, z: ring.z + 130,
      taken: false, bob: i * 1.37,
    });
  }
  return satchels;
}

export const LIGHTHOUSES = [
  { x: 430, z: 260 }, { x: -1620, z: 1650 }, { x: 1400, z: 2700 },
  { x: -1500, z: 4200 }, { x: 1500, z: 5450 }, { x: 620, z: 7150 },
];

export function buildVillages() {
  const houses = [];
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const isle of ISLANDS) {
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, d = isle.r * (0.35 + rnd() * 0.45);
      const x = isle.x + Math.cos(a) * d, z = isle.z + Math.sin(a) * d;
      const y = terrainHeight(x, z);
      if (y > 6 && y < 90) houses.push({ x, y, z, hue: rnd(), size: 9 + rnd() * 8 });
    }
  }
  return houses;
}

export function buildClouds() {
  const clouds = [];
  let seed = 987654;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 5200, y: 460 + rnd() * 240, z: rnd() * 7600 - 400,
      scale: 80 + rnd() * 150, drift: 2 + rnd() * 5,
    });
  }
  return clouds;
}

export function nearestIslandName(x, z) {
  let best = ISLANDS[0], bd = Infinity;
  for (const isle of ISLANDS) {
    const d = (x - isle.x) ** 2 + (z - isle.z) ** 2;
    if (d < bd) { bd = d; best = isle; }
  }
  return best.name;
}

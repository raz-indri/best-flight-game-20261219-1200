// EMBERWING POST — shared tuning for the lantern-mail flight.
// One evocative job: thread 24 glowing rings over 6 islands through
// 3 weathers and land the last mail before fuel and storm run out.

export const TITLE = 'EMBERWING POST';
export const TAGLINE = 'Fly the last lantern mail before the storm closes the pass';
export const SCOPE_LINE = '24 rings · 6 islands · 3 weathers · 9 mail satchels · 1 lit runway';

export const WORLD = {
  ringCount: 24,
  satchelCount: 9,
  seaLevel: 0,
  ceiling: 620,
  startFuel: 100,
  startHull: 100,
  stallSpeed: 33, // forgiving enough to recover, slow enough to fear
  cruiseSpeed: 78,
  maxSpeed: 132,
};

export const WEATHERS = [
  { name: 'Dawn Calm', skyTop: '#2b4a7a', skyMid: '#e8906a', skyLow: '#ffd9a0', fog: 'rgba(255,205,160,', wind: 0.4, rain: 0, light: 1.0 },
  { name: 'Rain Squall', skyTop: '#24344d', skyMid: '#5d7d96', skyLow: '#b8c8c4', fog: 'rgba(170,190,195,', wind: 2.6, rain: 0.7, light: 0.78 },
  { name: 'Storm Dusk', skyTop: '#171a33', skyMid: '#5a3d63', skyLow: '#e2703a', fog: 'rgba(120,90,120,', wind: 5.2, rain: 1.0, light: 0.6 },
];

export const ISLAND_NAMES = ['Tern Holm', 'Kite Ridge', 'Brine Cay', 'Lantern Peak', 'Gull Shoal', 'Ember Atoll'];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDegrees(rad) {
  let d = Math.round(rad * 180 / Math.PI) % 360;
  if (d < 0) d += 360;
  return d;
}
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

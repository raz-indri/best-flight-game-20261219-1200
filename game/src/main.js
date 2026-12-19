// EMBERWING POST — entry point: game loop, state changes, camera,
// screenshot staging (?shot=chase|cockpit|storm|landing) for the maker.
import { newSortie, stepFlight } from './flight.js';
import { buildVillages, buildClouds } from './world.js';
import {
  makeCamera, drawSky, drawTerrain, drawRunway, drawRingsAndSatchels,
  drawVillagesAndLighthouses, drawCloudsRainBirds,
  drawEmberwingChase, drawCockpitFrame,
} from './render.js';
import {
  drawCompassTape, drawInstruments, drawMinimap, drawObjectiveAndScore,
  drawTargetArrow, drawWarningsAndMessage, drawMenu, drawEndPanel, drawPaused,
} from './hud.js';
import { PilotInput } from './input.js';
import { LanternAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const houses = buildVillages();
const clouds = buildClouds();
const audio = new LanternAudio();
let state = newSortie();
let lastRingCount = 0;
let lastSatchelCount = 0;
let lastHull = state.plane.hull;

function resize() {
  canvas.width = Math.min(1600, window.innerWidth);
  canvas.height = Math.min(1000, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function startSortie() {
  const camera = state.camera;
  state = newSortie();
  state.camera = camera;
  state.mode = 'flying';
  lastRingCount = 0;
  lastSatchelCount = 0;
  lastHull = state.plane.hull;
  audio.start();
}

const input = new PilotInput(canvas, {
  onKey(key) {
    if (key === 'enter' || key === 'click') {
      if (state.mode === 'menu' || state.mode === 'landed' || state.mode === 'crashed' || state.mode === 'stranded') startSortie();
    } else if (key === 'r') {
      startSortie();
    } else if (key === 'c') {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    } else if (key === 'p' || key === 'escape') {
      if (state.mode === 'flying') state.mode = 'paused';
      else if (state.mode === 'paused') state.mode = 'flying';
    } else if (key === 'm') {
      audio.start();
      audio.toggleMute();
    }
  },
});

// Deterministic staging so screenshots are real renders of this code
// at its best moments: ring ahead, cockpit, storm, final approach.
function stageShot(name) {
  state = newSortie();
  state.mode = 'flying';
  const p = state.plane;
  if (name === 'chase') {
    state.ringsDone = 3;
    state.rings.forEach((r, i) => { r.done = i < 3; });
    const ring = state.rings[3];
    p.x = ring.x - 26; p.y = ring.y - 14; p.z = ring.z - 330;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = 0.28; p.pitch = 0.05; p.speed = 86; p.throttle = 0.72;
    state.score = 2840; state.combo = 4; state.bestCombo = 4;
    state.satchelsDone = 1; state.time = 96; state.weather = 0;
    state.message = 'Ring 4 ahead — dead centre builds the combo';
    state.messageTime = 3;
  } else if (name === 'cockpit') {
    state.camera = 'cockpit';
    state.ringsDone = 10;
    state.rings.forEach((r, i) => { r.done = i < 10; });
    const ring = state.rings[10];
    p.x = ring.x + 30; p.y = ring.y - 4; p.z = ring.z - 520;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = -0.16; p.pitch = 0.08; p.speed = 92; p.throttle = 0.8;
    p.fuel = 63; p.hull = 88;
    state.score = 6920; state.combo = 5; state.bestCombo = 6;
    state.satchelsDone = 4; state.time = 231; state.weather = 1;
    state.message = 'Rain squall — instruments lit, ring 11 ahead';
    state.messageTime = 3;
  } else if (name === 'storm') {
    state.ringsDone = 18;
    state.rings.forEach((r, i) => { r.done = i < 18; });
    const ring = state.rings[18];
    p.x = ring.x - 34; p.y = ring.y - 10; p.z = ring.z - 380;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = 0.42; p.pitch = 0.1; p.speed = 101; p.throttle = 0.9;
    p.fuel = 38; p.hull = 74;
    state.score = 10180; state.combo = 6; state.bestCombo = 7;
    state.satchelsDone = 7; state.time = 402; state.weather = 2;
    state.message = 'Storm dusk — the pass is closing, fly home';
    state.messageTime = 3;
  } else if (name === 'landing') {
    state.ringsDone = 24;
    state.rings.forEach((r) => { r.done = true; });
    p.x = -14; p.y = 104; p.z = 6060;
    p.heading = 0.03; p.roll = 0.08; p.pitch = -0.06;
    p.speed = 58; p.throttle = 0.34; p.fuel = 27; p.hull = 82;
    state.score = 12840; state.combo = 8; state.bestCombo = 8;
    state.satchelsDone = 9; state.time = 511; state.weather = 2;
    state.message = 'All 24 rings! Land northbound on the lit runway';
    state.messageTime = 3;
  } else if (name === 'menu') {
    const ring = state.rings[0];
    p.x = ring.x - 30; p.y = ring.y + 10; p.z = ring.z - 520;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = 0.18; p.speed = 80;
    state.mode = 'menu';
  }
  lastRingCount = state.ringsDone;
  lastSatchelCount = state.satchelsDone;
  lastHull = p.hull;
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) stageShot(shot);

function draw() {
  const width = canvas.width, height = canvas.height;
  const cam = makeCamera(state, width, height);
  drawSky(ctx, state, width, height);
  drawTerrain(ctx, state, cam);
  drawRunway(ctx, state, cam);
  drawVillagesAndLighthouses(ctx, state, cam, houses);
  drawRingsAndSatchels(ctx, state, cam);
  drawCloudsRainBirds(ctx, state, cam, clouds);
  if (state.camera === 'chase') drawEmberwingChase(ctx, state, width, height);
  else drawCockpitFrame(ctx, state, width, height);
  drawObjectiveAndScore(ctx, state, width);
  drawCompassTape(ctx, state, width);
  drawTargetArrow(ctx, state, cam, width, height);
  drawInstruments(ctx, state, width, height);
  drawMinimap(ctx, state, width, height);
  drawWarningsAndMessage(ctx, state, width, height);
  if (state.mode === 'menu') drawMenu(ctx, state, width, height);
  if (state.mode === 'paused') drawPaused(ctx, width, height);
  if (state.mode === 'landed' || state.mode === 'crashed' || state.mode === 'stranded') {
    drawEndPanel(ctx, state, width, height);
  }
  // Vignette to seat the scene.
  const vig = ctx.createRadialGradient(width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,10,18,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (state.mode === 'flying' && !shot) {
    stepFlight(state, input.read(), dt);
    if (state.ringsDone > lastRingCount) { audio.chime(state.combo); lastRingCount = state.ringsDone; }
    if (state.satchelsDone > lastSatchelCount) { audio.bell(); lastSatchelCount = state.satchelsDone; }
    if (state.plane.hull < lastHull - 1) { audio.thud(); lastHull = state.plane.hull; }
    audio.update(state.plane.throttle, state.plane.speed, state.weather);
  } else if (state.mode === 'menu' && !shot) {
    // Slow scenic autopilot behind the menu.
    state.time += dt;
    state.plane.roll = Math.sin(state.time * 0.4) * 0.22;
    state.plane.heading += Math.sin(state.time * 0.22) * 0.05 * dt;
    state.plane.x += Math.sin(state.plane.heading) * 34 * dt;
    state.plane.z += Math.cos(state.plane.heading) * 34 * dt;
    if (state.plane.z > 1500) { state.plane.z = -200; state.plane.x = 0; state.plane.heading = 0; }
  } else if (shot) {
    state.time += dt * 0.35; // gentle life in staged renders: prop, rain, beams
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

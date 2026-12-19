// Flight model and sortie rules: throttle discipline, stall, wind,
// fuel and hull turning every ring into a decision, then the landing.
import { WORLD, clamp, wrapAngle } from './config.js';
import { RUNWAY, terrainHeight, buildRingRoute, buildSatchels } from './world.js';

export function newSortie() {
  const rings = buildRingRoute();
  return {
    mode: 'menu', // menu | flying | paused | landed | crashed | stranded
    camera: 'chase', // chase | cockpit
    time: 0, score: 0, combo: 1, bestCombo: 1, ringsDone: 0, satchelsDone: 0,
    message: '', messageTime: 0, weather: 0, shake: 0, flash: 0,
    rings, satchels: buildSatchels(rings),
    plane: {
      x: 0, y: 120, z: -260, heading: 0, pitch: 0.04, roll: 0,
      speed: 74, throttle: 0.62, fuel: WORLD.startFuel, hull: WORLD.startHull,
      verticalSpeed: 0, stalled: false, gearDown: true,
    },
  };
}

export function currentTarget(state) {
  const ring = state.rings[state.ringsDone];
  if (ring) return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z, label: 'Ring ' + (state.ringsDone + 1) + ' / ' + WORLD.ringCount };
  // Aim through the far threshold so the approach stays a straight
  // northbound descent instead of orbiting a point above the strip.
  return { kind: 'runway', x: RUNWAY.x, y: RUNWAY.altitude + 4, z: RUNWAY.z - 60, label: 'Land on Ember Atoll runway' };
}

export function stepFlight(state, input, dt) {
  const p = state.plane;
  state.time += dt;
  state.messageTime = Math.max(0, state.messageTime - dt);
  state.shake = Math.max(0, state.shake - dt * 2.2);
  state.flash = Math.max(0, state.flash - dt * 2);

  // Controls answer at every speed; authority fades near the stall.
  const authority = clamp((p.speed - 18) / 55, 0.25, 1);
  const rollTarget = input.roll * 0.95 * authority;
  p.roll += (rollTarget - p.roll) * Math.min(1, dt * 5.5);
  const pitchTarget = input.pitch * 0.42 * authority;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 4.2);
  p.heading = wrapAngle(p.heading + Math.sin(p.roll) * 0.62 * authority * dt * (72 / Math.max(40, p.speed)));

  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);

  // Energy: throttle adds, climbing and hard turns spend, diving repays.
  const thrust = p.throttle * 46;
  const drag = 0.0038 * p.speed * p.speed * (input.brake ? 2.4 : 1) + Math.abs(Math.sin(p.roll)) * 7;
  const gravityTrade = -Math.sin(p.pitch) * 34;
  p.speed = clamp(p.speed + (thrust - drag + gravityTrade) * dt, 12, WORLD.maxSpeed);
  p.stalled = p.speed < WORLD.stallSpeed;

  const wind = [0.4, 2.6, 5.2][state.weather];
  const gust = Math.sin(state.time * 1.7 + p.z * 0.002) * wind;
  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + gust;
  const vz = Math.cos(p.heading) * Math.cos(p.pitch) * p.speed;
  let vy = Math.sin(p.pitch) * p.speed;
  if (p.stalled) vy -= (WORLD.stallSpeed - p.speed) * 0.9; // nose-heavy sink
  p.verticalSpeed = vy;
  p.x += vx * dt; p.z += vz * dt; p.y += vy * dt;
  p.y = Math.min(p.y, WORLD.ceiling);

  // Fuel burns with throttle; storm flying burns pride and petrol alike.
  // Tuned so a human-paced clean line lands with ~25% left; detours cost fuel.
  p.fuel = Math.max(0, p.fuel - dt * (0.24 + p.throttle * 0.5 + state.weather * 0.05));
  if (p.fuel <= 0) { p.throttle = 0; if (p.speed < 40) return endSortie(state, 'stranded', 'Out of fuel — the mail glides to the sea.'); }

  checkRingAndSatchels(state);
  return checkGroundContact(state);
}

function say(state, text) { state.message = text; state.messageTime = 3.2; }

function checkRingAndSatchels(state) {
  const p = state.plane;
  const ring = state.rings[state.ringsDone];
  if (ring) {
    state.weather = ring.weather;
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < ring.radius + 14) {
      ring.done = true;
      state.ringsDone++;
      const centred = d < ring.radius * 0.45;
      state.combo = centred ? Math.min(8, state.combo + 1) : 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const points = (centred ? 300 : 180) * state.combo;
      state.score += points;
      p.fuel = Math.min(100, p.fuel + 2.5);
      state.flash = 1;
      say(state, (centred ? 'Dead centre! +' : 'Ring threaded +') + points + '  combo x' + state.combo);
      if (state.ringsDone === 8) say(state, 'Rain squall ahead — watch the gusts.');
      if (state.ringsDone === 16) say(state, 'Storm dusk. The pass is closing — fly home.');
      if (state.ringsDone >= WORLD.ringCount) say(state, 'All 24 rings! Land northbound on the lit runway.');
    }
  } else {
    state.weather = 2;
  }
  for (const s of state.satchels) {
    if (!s.taken && Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < 34) {
      s.taken = true;
      state.satchelsDone++;
      state.score += 250;
      p.fuel = Math.min(100, p.fuel + 7);
      p.hull = Math.min(100, p.hull + 4);
      say(state, 'Mail satchel recovered +250 · fuel +7');
    }
  }
}

function checkGroundContact(state) {
  const p = state.plane;
  const ground = Math.max(0, terrainHeight(p.x, p.z));
  if (p.y > ground + 7) return null;
  const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 22
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2 + 30
    && Math.abs(wrapAngle(p.heading - RUNWAY.heading)) < 0.45;
  const gentle = p.verticalSpeed > -11 && p.speed < 88 && Math.abs(p.roll) < 0.45;
  if (onRunway && state.ringsDone >= WORLD.ringCount) {
    if (gentle) {
      const bonus = Math.round(p.fuel * 12 + p.hull * 8 + Math.max(0, 900 - state.time) * 2);
      state.score += bonus;
      return endSortie(state, 'landed', 'The lantern mail is home. Landing bonus +' + bonus);
    }
    p.hull -= 34; state.shake = 1;
    if (p.hull <= 0) return endSortie(state, 'crashed', 'Hard arrival — the Emberwing folds a wing.');
    p.y = ground + 26; p.speed = Math.max(52, p.speed * 0.8); p.pitch = 0.12;
    say(state, 'Too hard! Go around — slower, flatter, wings level.');
    return null;
  }
  if (ground <= 1) return endSortie(state, 'crashed', 'Ditched in the swell. The lanterns bob, unlit.');
  p.hull -= 26 + Math.max(0, -p.verticalSpeed) * 1.6;
  state.shake = 1.2;
  if (p.hull <= 0) return endSortie(state, 'crashed', 'The ridge wins. Hull gone.');
  p.y = ground + 42; p.pitch = 0.16; p.speed = Math.max(56, p.speed * 0.82);
  say(state, 'Scraped the terrain! Hull ' + Math.round(p.hull) + '%');
  return null;
}

function endSortie(state, mode, text) {
  state.mode = mode;
  say(state, text);
  return mode;
}

export function gradeFor(state) {
  if (state.mode !== 'landed') return '—';
  if (state.score > 9500) return 'S · Postmaster of the Pass';
  if (state.score > 6800) return 'A · Lantern Ace';
  if (state.score > 4600) return 'B · Trusted Courier';
  return 'C · Mail Delivered';
}

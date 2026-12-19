// Keyboard and mouse controls: arrows / A,D bank, W,S throttle,
// mouse position steers gently, Space brakes, C camera, P pause.
import { clamp } from './config.js';

export class PilotInput {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseActive = false;
    this.hooks = hooks;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) hooks.onKey(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      this.mouseY = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      this.mouseActive = true;
    });
    canvas.addEventListener('mousedown', () => hooks.onKey('click'));
    canvas.addEventListener('mouseleave', () => { this.mouseActive = false; });
  }

  read() {
    const k = this.keys;
    let roll = 0, pitch = 0;
    if (k.has('a') || k.has('arrowleft')) roll -= 1;
    if (k.has('d') || k.has('arrowright')) roll += 1;
    if (k.has('arrowup')) pitch -= 1;   // push: nose down
    if (k.has('arrowdown')) pitch += 1; // pull: nose up
    if (roll === 0 && this.mouseActive) roll = clamp(this.mouseX * 1.35, -1, 1);
    if (pitch === 0 && this.mouseActive) pitch = clamp(this.mouseY * 1.1, -1, 1);
    return {
      roll, pitch,
      throttleUp: k.has('w') || k.has('shift'),
      throttleDown: k.has('s') || k.has('control'),
      brake: k.has(' ') || k.has('b'),
    };
  }
}

export const CONTROL_LINES = [
  'Mouse steers · A/D or ←/→ bank · ↑/↓ pitch (pull up)',
  'W/S throttle · Space brake/flaps · C cockpit/chase camera',
  'P pause · M mute · R restart · Enter start',
];

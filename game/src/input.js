// Keyboard and mouse input, gathered into one state object the world reads
// each step. The playtest bot and the screenshot director write into the very
// same fields (through setVirtual), so staged and scripted play travels the
// real input path instead of bypassing it. A live mouse point is a screen
// point: the camera's inverse turns it back into the pitch point under the
// cursor before the world ever sees it, so aiming still means "there".

import { unproject } from './camera.js';

export const KEY = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pass: ['Space', 'KeyJ'],
  through: ['KeyE', 'KeyK'],
  shoot: ['KeyL'],
  confirm: ['Enter', 'Space'],
  pause: ['KeyP', 'Escape'],
};

function anyDown(down, codes) {
  for (const code of codes) if (down.has(code)) return true;
  return false;
}

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set(); // edge-triggered: codes that went down since last read
  const mouse = { x: 640, y: 400, down: false, clicked: false };
  let virtual = null; // when set, overrides the live devices (tests, staging)

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    down.add(event.code);
    pressed.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
  });
  window.addEventListener('blur', () => {
    down.clear();
    mouse.down = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  const api = {
    mouse,
    /** Replace live input with a scripted source (or null to go live again). */
    setVirtual(source) {
      virtual = source;
    },
    /** The movement axis the player is asking for, each component -1..1. */
    axis() {
      if (virtual) return virtual.axis;
      let x = 0;
      let y = 0;
      if (anyDown(down, KEY.left)) x -= 1;
      if (anyDown(down, KEY.right)) x += 1;
      if (anyDown(down, KEY.up)) y -= 1;
      if (anyDown(down, KEY.down)) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    sprint() {
      return virtual ? virtual.sprint : anyDown(down, KEY.sprint);
    },
    shootHeld() {
      return virtual ? virtual.shoot : anyDown(down, KEY.shoot) || mouse.down;
    },
    /** Edge-triggered reads: true once per press, then consumed. */
    passPressed() {
      if (virtual) return virtual.passEdge;
      return anyDown(pressed, KEY.pass);
    },
    throughPressed() {
      if (virtual) return virtual.throughEdge;
      return anyDown(pressed, KEY.through);
    },
    confirmPressed() {
      if (virtual) return virtual.confirmEdge;
      return anyDown(pressed, KEY.confirm) || mouse.clicked;
    },
    pausePressed() {
      if (virtual) return false;
      return anyDown(pressed, KEY.pause);
    },
    /**
     * Forget pending edge presses for these codes: the UI layer in
     * main.js sometimes spends a key itself (Escape closing the tactics
     * board must not also land as a pause press in the world).
     */
    dropKeys(codes) {
      for (const code of codes) pressed.delete(code);
    },
    aim() {
      if (virtual) return virtual.aim;
      return unproject(mouse.x, mouse.y);
    },
    /** Called once per rendered frame: edge triggers last exactly one step window. */
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
      if (virtual) {
        virtual.passEdge = false;
        virtual.throughEdge = false;
        virtual.confirmEdge = false;
      }
    },
  };
  return api;
}

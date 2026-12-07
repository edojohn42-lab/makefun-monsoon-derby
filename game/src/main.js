// Boot and the one loop: the world advances in fixed 1/60 s steps (several in
// a slow frame, none in a fast one), input is read every step, the renderer
// paints what is there, and the audio follows the events the steps produced.
//
// ?seed=N fixes the match's randomness. ?shot=hero|goal|buildup|fulltime
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot. ?timescale=N (tests)
// runs N times as many steps per frame — the steps themselves never change.
// ?autoplay=1 lets the brain play both sides (tests, attract mode).

import { CORAL, STEP, TEAMS, VALE, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { shotSummary, stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const MAX_STEPS = 480;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const timescale = Math.max(1, Math.min(8, Number.parseInt(params.get('timescale') ?? '1', 10) || 1));

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const status = document.getElementById('status');
const state = createWorld(createRandom(seed));
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const audio = createAudio();
state.autoplay = params.get('autoplay') === '1';

window.__MONSOON = { state, input, audio };
window.__shotState = null;

function announce() {
  if (!status) return;
  const label = state.phase === 'play'
    ? `Monsoon Derby: ${TEAMS[CORAL].name} ${state.score[CORAL]}, ${TEAMS[VALE].name} ${state.score[VALE]}`
    : `Monsoon Derby: ${state.phase}`;
  if (status.textContent !== label) status.textContent = label;
}

if (shot) {
  stageShot(shot, state, input);
  window.__shotState = shotSummary(state);
  let painted = 0;
  const paint = () => {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  window.addEventListener('pointerdown', () => audio.unlock(), { once: false });
  window.addEventListener('keydown', () => audio.unlock(), { once: false });
  let last = performance.now();
  let accumulator = 0;
  let paused = false;
  const frame = (now) => {
    requestAnimationFrame(frame);
    let elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > MAX_FRAME) elapsed = MAX_FRAME;
    if (input.pausePressed()) paused = !paused;
    if (!paused) {
      accumulator += elapsed * timescale;
      let steps = 0;
      while (accumulator >= STEP && steps < MAX_STEPS) {
        const events = stepWorld(state, input, STEP);
        audio.play(events);
        accumulator -= STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS) accumulator = 0;
      audio.setExcitement(state.excitement);
    }
    input.endFrame();
    renderer.draw(state);
    if (paused) {
      const g = canvas.getContext('2d');
      g.fillStyle = 'rgba(20, 12, 8, 0.45)';
      g.fillRect(0, 0, VIEW.width, VIEW.height);
      g.fillStyle = '#f5edd8';
      g.font = '900 40px sans-serif';
      g.textAlign = 'center';
      g.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
      g.textAlign = 'left';
    }
    announce();
  };
  requestAnimationFrame(frame);
}

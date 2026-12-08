// Boot and the one loop: the world advances in fixed 1/60 s steps (several in
// a slow frame, none in a fast one), input is read every step, the renderer
// paints what is there, and the audio follows the events the steps produced.
// Around that loop sits the UI layer: the title screen's difficulty keys,
// the tactics board (Tab — the match holds while it is open), the sound
// toggle, and clicks on the buttons the renderer draws.
//
// ?seed=N fixes the match's randomness. ?shot=hero|tactics|title|fulltime
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot. ?timescale=N (tests)
// runs N times as many steps per frame — the steps themselves never change.
// ?autoplay=1 lets the brain play both sides (tests, attract mode).

import { CLUBS, CORAL, DIFFICULTY_ORDER, MENTALITY_ORDER, STEP, VALE, VIEW, clubAt } from './config.js';
import { createRandom } from './random.js';
import {
  PHASE_FULLTIME, PHASE_PLAY, PHASE_TITLE,
  confirmFulltime, createWorld, resetToTitle, startMatch, stepWorld,
} from './world.js';
import { createInput } from './input.js';
import { createRenderer, uiRects } from './render.js';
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

window.__MONSOON = { state, input, audio, uiRects };
window.__shotState = null;

function announce() {
  if (!status) return;
  const label = state.phase === 'play'
    ? `Monsoon Derby: ${clubAt(state, CORAL).name} ${state.score[CORAL]}, ${clubAt(state, VALE).name} ${state.score[VALE]}`
    : `Monsoon Derby: ${state.phase}`;
  if (status.textContent !== label) status.textContent = label;
}

/** Pick the player's club; picking the current opponent swaps the two. */
function pickClub(i) {
  const ui = state.ui;
  if (i === ui.homeClub) return;
  if (i === ui.awayClub) ui.awayClub = ui.homeClub;
  ui.homeClub = i;
}

function cycleClub(dir) {
  let next = state.ui.homeClub;
  do { next = (next + dir + CLUBS.length) % CLUBS.length; } while (next === state.ui.awayClub);
  state.ui.homeClub = next;
}

function cycleOpponent(dir) {
  const ui = state.ui;
  let next = ui.awayClub < 0 ? ui.homeClub : ui.awayClub;
  do { next = (next + dir + CLUBS.length) % CLUBS.length; } while (next === ui.homeClub);
  ui.awayClub = next;
}

function cycleDifficulty(dir) {
  const idx = DIFFICULTY_ORDER.indexOf(state.ui.difficulty);
  state.ui.difficulty = DIFFICULTY_ORDER[(idx + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
}

function cycleMentality(dir) {
  const idx = MENTALITY_ORDER.indexOf(state.ui.mentality);
  const next = (idx + dir + MENTALITY_ORDER.length) % MENTALITY_ORDER.length;
  state.ui.mentality = MENTALITY_ORDER[next];
}

function toggleMute() {
  state.ui.muted = !state.ui.muted;
  audio.setMuted(state.ui.muted);
}

// The UI keys. The world's own input module still owns movement, passing
// and the confirm key; these are the keys that belong to the screens.
window.addEventListener('keydown', (event) => {
  const ui = state.ui;
  if (event.code === 'Tab') {
    event.preventDefault();
    if (state.phase === PHASE_PLAY) ui.tacticsOpen = !ui.tacticsOpen;
    return;
  }
  if (ui.tacticsOpen) {
    if (event.code === 'Escape') {
      ui.tacticsOpen = false;
      input.dropKeys(['Escape']); // closing the board is not a pause press
    } else if (event.code === 'KeyE') cycleMentality(1);
    else if (event.code === 'KeyQ') cycleMentality(-1);
    return;
  }
  if (event.code === 'KeyM') {
    toggleMute();
    return;
  }
  if (state.phase === PHASE_TITLE) {
    // The club picker: number keys 1–0 pick a club outright, the
    // left/right arrows walk the grid, up/down set the difficulty,
    // O walks the friendly opponent, C flips the mode.
    const digit = /^Digit([0-9])$/.exec(event.code);
    if (digit) pickClub((Number(digit[1]) + 9) % 10);
    else if (event.code === 'ArrowLeft') cycleClub(-1);
    else if (event.code === 'ArrowRight') cycleClub(1);
    else if (event.code === 'ArrowUp') cycleDifficulty(1);
    else if (event.code === 'ArrowDown') cycleDifficulty(-1);
    else if (event.code === 'KeyO' && ui.mode !== 'CUP') cycleOpponent(1);
    else if (event.code === 'KeyC') ui.mode = ui.mode === 'CUP' ? 'FRIENDLY' : 'CUP';
  }
  if (state.phase === PHASE_FULLTIME && event.code === 'Escape') {
    state.cup = null;
    resetToTitle(state);
    input.dropKeys(['Escape']);
  }
});

// Clicks on the drawn buttons. Registered after the input module's own
// canvas listener, so a click this layer spends can still be kept from
// the world's confirm key (a difficulty pill must not kick the match off).
canvas.addEventListener('mousedown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
  for (const r of uiRects(state)) {
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) continue;
    input.mouse.clicked = false;
    if (r.id === 'kickoff') startMatch(state);
    else if (r.id === 'again') confirmFulltime(state);
    else if (r.id === 'title') {
      state.cup = null;
      resetToTitle(state);
    }
    else if (r.id === 'tactics') state.ui.tacticsOpen = true;
    else if (r.id === 'resume') state.ui.tacticsOpen = false;
    else if (r.id === 'sfx') toggleMute();
    else if (r.id.startsWith('club:')) pickClub(Number(r.id.slice(5)));
    else if (r.id.startsWith('mode:')) state.ui.mode = r.id.slice(5);
    else if (r.id === 'opp:prev') cycleOpponent(-1);
    else if (r.id === 'opp:next') cycleOpponent(1);
    else if (r.id === 'opp:random') state.ui.awayClub = -1;
    else if (r.id.startsWith('diff:')) state.ui.difficulty = r.id.slice(5);
    else if (r.id.startsWith('mentality:')) state.ui.mentality = r.id.slice(10);
    return;
  }
});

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
    const boardOpen = state.ui.tacticsOpen && state.phase === PHASE_PLAY;
    if (!boardOpen && input.pausePressed()) paused = !paused;
    if (!paused && !boardOpen) {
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
    if (paused && !boardOpen) {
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

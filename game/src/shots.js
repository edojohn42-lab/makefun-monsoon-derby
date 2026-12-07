// The screenshot director: each scene starts a real match from the seed and
// plays it forward under a scripted striker bot that drives the human's side
// through the real virtual-input path — the same fields the keyboard fills.
// No state is faked: a goal frame is a goal the rules awarded, the full-time
// frame is a match that was actually played to the whistle. The same seed
// always stages the same frame.

import { CORAL, PITCH, STEP } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_PLAY, startMatch, stepWorld } from './world.js';

const GOAL_Y = PITCH.y + PITCH.height / 2;
const RIGHT_GOAL = PITCH.x + PITCH.width;

/** The goal Coral attack this half (they swap ends at half-time). */
function targetGoal(state) {
  return state.attackDir[CORAL] > 0 ? RIGHT_GOAL : PITCH.x;
}

/** A fresh scripted input source (the shape input.setVirtual expects). */
export function createBot() {
  return {
    axis: { x: 0, y: 0 },
    sprint: false,
    shoot: false,
    passEdge: false,
    throughEdge: false,
    confirmEdge: false,
    aim: { x: RIGHT_GOAL, y: GOAL_Y },
    chargeSteps: 0,
    passCooldown: 0,
  };
}

function resetEdges(bot) {
  bot.passEdge = false;
  bot.throughEdge = false;
  bot.confirmEdge = false;
}

/**
 * One bot decision for this step: chase the ball, dribble at goal, pass when
 * closed down, and charge a shot in range — aimed at the far corner, away
 * from the keeper.
 */
function botThink(state, bot, aggression = 1) {
  resetEdges(bot);
  const me = state.active;
  const ball = state.ball;
  if (!me) return;
  bot.passCooldown = Math.max(0, bot.passCooldown - STEP);

  if (ball.owner === me) {
    const gx = targetGoal(state);
    const dir = state.attackDir[CORAL];
    const dGoal = Math.hypot(gx - me.x, GOAL_Y - me.y);
    const keeper = state.squads[1][0];
    // Charge and loose a shot in range.
    if (bot.chargeSteps > 0) {
      bot.shoot = true;
      bot.chargeSteps -= 1;
      bot.axis.x = 0;
      bot.axis.y = 0;
      bot.aim.x = gx;
      bot.aim.y = GOAL_Y + (keeper.y < GOAL_Y ? 46 : -46);
      if (bot.chargeSteps === 0) bot.shoot = false; // release: the shot fires
      return;
    }
    if (dGoal < 245 * aggression) {
      bot.chargeSteps = 44;
      bot.shoot = true;
      return;
    }
    // A foe closing in: move the ball on, sometimes through the line.
    let foeNear = Infinity;
    for (const foe of state.squads[1]) foeNear = Math.min(foeNear, Math.hypot(foe.x - me.x, foe.y - me.y));
    if (foeNear < 75 && bot.passCooldown <= 0) {
      // Aim at the mate furthest up the pitch so the pass goes to him.
      let mate = null;
      let bestAdvance = -Infinity;
      for (const m of state.squads[CORAL]) {
        if (m === me || m.role === 'GK') continue;
        const advance = m.x * dir;
        if (advance > bestAdvance) {
          bestAdvance = advance;
          mate = m;
        }
      }
      if (mate) {
        bot.aim.x = mate.x;
        bot.aim.y = mate.y;
        const mateAdvanced = (mate.x - PITCH.x) / PITCH.width;
        if (mate.role === 'FW' && (dir > 0 ? mateAdvanced > 0.45 : mateAdvanced < 0.55) && foeNear < 52) bot.throughEdge = true;
        else bot.passEdge = true;
        bot.passCooldown = 1.1;
        return;
      }
    }
    // Dribble toward goal, weaving off the nearest foe.
    let ty = GOAL_Y + Math.sin(state.time * 1.3) * 70;
    bot.axis.x = dir;
    bot.axis.y = Math.max(-1, Math.min(1, (ty - me.y) / 60));
    bot.sprint = foeNear > 120 && me.stamina > 35;
    bot.aim.x = gx;
    bot.aim.y = GOAL_Y;
    return;
  }

  // Without the ball: run to it (or to where it is going).
  bot.shoot = false;
  bot.chargeSteps = 0;
  const tx = ball.x + ball.vx * 0.25;
  const ty = ball.y + ball.vy * 0.25;
  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy) || 1;
  bot.axis.x = dx / d;
  bot.axis.y = dy / d;
  bot.sprint = d > 130 && me.stamina > 30;
  bot.aim.x = targetGoal(state);
  bot.aim.y = GOAL_Y;
}

export function runSteps(state, input, bot, steps, aggression = 1) {
  for (let i = 0; i < steps; i += 1) {
    if (state.phase === PHASE_HALFTIME) {
      resetEdges(bot);
      bot.confirmEdge = true;
    } else if (state.phase === PHASE_PLAY) {
      botThink(state, bot, aggression);
    } else {
      resetEdges(bot);
    }
    stepWorld(state, input, STEP);
  }
}

/** Summary the screenshot tool logs, so a human can see what a frame holds. */
export function shotSummary(state) {
  return {
    phase: state.phase,
    half: state.half,
    clock: state.clock,
    score: [...state.score],
    ball: { x: Math.round(state.ball.x), y: Math.round(state.ball.y), z: Math.round(state.ball.z) },
    scorers: state.scorers.map((s) => `${s.name} ${s.minute}'`),
    excitement: Math.round(state.excitement * 100) / 100,
  };
}

/**
 * Stage the named scene on a fresh world (already created with the seed) and
 * leave it frozen in the moment the screenshot wants.
 */
export function stageShot(name, state, input) {
  const bot = createBot();
  input.setVirtual(bot);
  startMatch(state);

  if (name === 'goal') {
    // Play hard until Coral score, then sit inside the celebration. Prefer
    // a goal struck from the NEAR half of the pitch — the scorer and the
    // mob that swallows him stand closer to the tribune there, and bigger
    // in the frame; a far-side goal is let pass and the hunt plays on. If
    // whole matches pass without one, the attempts relax until the last
    // takes any Coral goal — the frame must be a real goal either way.
    const NEAR_LINE = PITCH.y + PITCH.height * 0.52;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) {
        state.rng = createRandom(1000 + attempt * 77);
        startMatch(state);
      }
      const anySide = attempt === 3;
      let guard = 0;
      let seen = 0;
      let frozen = false;
      while (guard < 60 * 420) {
        runSteps(state, input, bot, 1, 1.25);
        guard += 1;
        if (state.scorers.length > seen) {
          seen = state.scorers.length;
          const latest = state.scorers[seen - 1];
          if (latest.team === CORAL) {
            const scorer = state.squads[CORAL].find((q) => q.name === latest.name);
            if (anySide || (scorer && scorer.y > NEAR_LINE)) {
              runSteps(state, input, bot, 42); // confetti falling, crowd up, banner up
              frozen = true;
              break;
            }
          }
        }
        if (state.phase === PHASE_FULLTIME) break;
      }
      if (frozen) return;
    }
    return;
  }

  if (name === 'buildup') {
    // Possession football: freeze just after a through ball splits the line.
    let guard = 0;
    let frozen = false;
    while (guard < 60 * 240 && !frozen) {
      const before = state.ball.owner;
      runSteps(state, input, bot, 1, 0.8);
      guard += 1;
      const ball = state.ball;
      if (state.phase === PHASE_PLAY && state.clock > 6 && state.stats.passes[CORAL] >= 2
        && before && before.team === CORAL && !ball.owner
        && ball.intended && ball.intended.role === 'FW'
        && Math.sign(ball.vx) === state.attackDir[CORAL] && Math.abs(ball.vx) > 260
        && ball.x > PITCH.x + PITCH.width * 0.3 && ball.x < PITCH.x + PITCH.width * 0.72) {
        runSteps(state, input, bot, 24);
        frozen = true;
      }
      if (state.phase === PHASE_HALFTIME) break;
    }
    if (!frozen) runSteps(state, input, bot, 30);
    return;
  }

  if (name === 'fulltime') {
    // The brain plays both sides to the whistle; the director only confirms
    // the half-time restart.
    state.autoplay = true;
    let guard = 0;
    while (state.phase !== PHASE_FULLTIME && guard < 60 * 600) {
      resetEdges(bot);
      if (state.phase === PHASE_HALFTIME) bot.confirmEdge = true;
      stepWorld(state, input, STEP);
      guard += 1;
    }
    runSteps(state, input, bot, 20);
    return;
  }

  // 'hero' (and any unknown name): a second-half attack, frozen with a
  // rising shot in the air — hunted on the NEAR side of the pitch, where
  // the tribune camera makes the figures largest. If two whole matches
  // pass without a near-side finish, the last attempt takes a rising shot
  // anywhere: the frame must be a rising shot either way.
  const NEAR_Y = PITCH.y + PITCH.height * 0.56;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      state.rng = createRandom(500 + attempt * 131);
      startMatch(state);
    }
    const nearOnly = attempt < 2;
    let guard = 0;
    let frozen = false;
    while (guard < 60 * 420) {
      runSteps(state, input, bot, 1, 1);
      guard += 1;
      if (state.half === 2 && state.clock > 18 && state.phase === PHASE_PLAY) {
        const ball = state.ball;
        if (!ball.owner && ball.z > 17 && Math.sign(ball.vx) === state.attackDir[CORAL]
          && Math.abs(ball.vx) > 180 && ball.lastTouch === CORAL
          && (!nearOnly || ball.y > NEAR_Y)) {
          // A few more steps put the ball clear of the shooter's cluster and
          // higher on its arc — from the tribune that separation is the shot.
          runSteps(state, input, bot, 8);
          frozen = true;
          break;
        }
      }
      if (state.phase === PHASE_FULLTIME) break;
    }
    if (frozen) return;
  }
}

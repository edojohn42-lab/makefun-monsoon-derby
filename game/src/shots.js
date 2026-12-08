// The screenshot director: each scene starts a real match from the seed and
// plays it forward under a scripted striker bot that drives the human's side
// through the real virtual-input path — the same fields the keyboard fills.
// No state is faked: a goal frame is a goal the rules awarded, the full-time
// frame is a match that was actually played to the whistle. The same seed
// always stages the same frame.

import { CORAL, PITCH, STEP, VALE } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_PLAY, confirmFulltime, gustAt, startMatch, stepWorld } from './world.js';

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
  const g = gustAt(state.time);
  return {
    gust: {
      active: g.active,
      strength: Math.round(g.strength),
      bent: state.lastShot ? Math.round((state.lastShot.bent || 0) * 10) / 10 : 0,
    },
    phase: state.phase,
    half: state.half,
    clock: state.clock,
    score: [...state.score],
    ball: { x: Math.round(state.ball.x), y: Math.round(state.ball.y), z: Math.round(state.ball.z) },
    scorers: state.scorers.map((s) => `${s.name} ${s.minute}'`),
    stats: {
      shots: [...state.stats.shots],
      onTarget: [...state.stats.shotsOnTarget],
      xg: state.stats.xg.map((v) => Math.round(v * 100) / 100),
    },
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

  if (name === 'title') {
    // The world already sits on the title screen; let the sides settle
    // onto their marks behind the card and freeze it as first seen.
    runSteps(state, input, bot, 30);
    return;
  }

  startMatch(state);

  if (name === 'tactics') {
    // The brain plays both sides until the match has real telemetry to
    // show — passes strung, shots struck — then the board opens, frozen.
    state.autoplay = true;
    let guard = 0;
    while (guard < 60 * 300) {
      resetEdges(bot);
      if (state.phase === PHASE_HALFTIME) bot.confirmEdge = true;
      stepWorld(state, input, STEP);
      guard += 1;
      if (state.phase === PHASE_PLAY && state.clock > 16
        && state.stats.passes[CORAL] + state.stats.passes[VALE] >= 5) break;
      if (state.phase === PHASE_FULLTIME) break;
    }
    state.ui.tacticsOpen = true;
    return;
  }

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
        // Freeze early (pass 5: 10 steps, was 24) — the ball is still
        // travelling at pass speed with its lane ahead of it, instead of
        // arriving and dying at the receiver's feet.
        runSteps(state, input, bot, 10);
        frozen = true;
      }
      if (state.phase === PHASE_HALFTIME) break;
    }
    if (!frozen) runSteps(state, input, bot, 30);
    return;
  }

  if (name === 'fulltime') {
    // A whole CUP RUN with the brain on both sides: the frame is the
    // final's full-time panel, the ladder filled in behind it. Attempts
    // reseed until a run ends in a coronation — the frame the cup
    // exists for; if none of them crowns the home side, the deepest
    // run is replayed from its seed (every run is deterministic, so
    // the replay lands on the very same frame).
    state.ui.mode = 'CUP';
    state.ui.homeClub = CORAL;
    state.ui.difficulty = 'DERBY';
    state.autoplay = true;
    const runAttempt = (seed) => {
      state.rng = createRandom(seed);
      state.time = 0; // a fresh world's clock too — the brain's weave reads it
      startMatch(state);
      let guard = 0;
      while (guard < 60 * 1800) {
        resetEdges(bot);
        if (state.phase === PHASE_HALFTIME) bot.confirmEdge = true;
        stepWorld(state, input, STEP);
        guard += 1;
        if (state.phase === PHASE_FULLTIME) {
          if (state.cup && state.cup.status === 'advanced') {
            confirmFulltime(state); // the next round's match
            continue;
          }
          break;
        }
      }
      runSteps(state, input, bot, 20);
      if (!state.cup) return -1;
      return (state.cup.status === 'champion' ? 100 : 0)
        + state.cup.results.length * 10
        + (state.cup.status === 'advanced' ? 5 : 0);
    };
    let bestSeed = 700;
    let bestScore = -1;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const seed = 700 + attempt * 271;
      const score = runAttempt(seed);
      if (score > bestScore) {
        bestScore = score;
        bestSeed = seed;
      }
      if (state.cup && state.cup.status === 'champion') break;
    }
    if (state.cup && state.cup.status !== 'champion' && bestSeed !== 700 + 5 * 271) {
      runAttempt(bestSeed);
    }
    return;
  }

  // 'hero' (and any unknown name): a second-half attack frozen at the
  // reference frame's moment — the instant a charged strike has been
  // loosed and is most of the way to goal. The hunt tracks each Coral
  // shot from its release and freezes it MID-FLIGHT: the ball still
  // clear of the goal mouth with its glowing ribbon stretched all the
  // way back to the shooter's feet, the keeper already in the air
  // toward it, and no other man standing in the strike. A strike fed
  // by a fresh Coral pass is preferred — the director remembers the
  // pass and leaves its dashed lane on the grass under the shot, the
  // way the reference keeps the through ball's lane — and only the
  // last attempt settles for an unfed strike rather than none.
  for (let attempt = 0; attempt < 7; attempt += 1) {
    if (attempt > 0) {
      state.rng = createRandom(500 + attempt * 131);
      startMatch(state);
    }
    const needFeed = attempt < 2;
    const strict = attempt < 4; // the later attempts relax the posing gates
    let guard = 0;
    let frozen = false;
    let lastShotSeen = null;
    let feed = null; // a Coral pass in flight: {x, y, receiver, at}
    let pendingFeed = null; // that pass, collected by its receiver
    let shot = null; // the strike being tracked: {fromX, goalX, shooter}
    while (guard < 60 * 420 && !frozen) {
      // While the storm is up (or about to be), the director leans
      // harder on the striker — the bot's own aggression rises, so
      // it looses more of its shots while a gust can bend them. It
      // is still the game's own bot on the real input path; the
      // director only wants more, never places anything.
      const sky = gustAt(state.time);
      runSteps(state, input, bot, 1, (sky.active || sky.incoming > 0) ? 1.6 : 1.25);
      guard += 1;
      const ball = state.ball;
      // Watch for a Coral pass that might feed a strike: remember
      // where it was played from and who it was played to.
      if (!ball.owner && ball.intended && ball.lastTouch === CORAL
        && state.lastKicker && state.lastKicker.team === CORAL && state.lastKicker.role !== 'GK') {
        feed = { x: state.lastKicker.x, y: state.lastKicker.y, receiver: ball.intended, at: state.time };
      }
      if (ball.owner && feed && ball.owner === feed.receiver) {
        pendingFeed = feed;
        feed = null;
      }
      // A fresh shot marker: start tracking a qualifying Coral strike.
      if (state.lastShot && state.lastShot !== lastShotSeen) {
        lastShotSeen = state.lastShot;
        const ls = state.lastShot;
        shot = null;
        state.feedLane = null;
        if (ls.team === CORAL && state.half === 2 && state.clock > 18 && state.phase === PHASE_PLAY
          && ls.power >= 0.62) {
          const shooter = state.squads[CORAL].find((q) => q.name === ls.name);
          const dist = Math.abs(targetGoal(state) - ls.x);
          if (shooter && dist >= 235) {
            const fed = pendingFeed && pendingFeed.receiver === shooter
              && state.time - pendingFeed.at <= 2.6;
            if (!needFeed || fed) {
              shot = { fromX: ls.x, goalX: targetGoal(state), shooter };
              if (fed) {
                state.feedLane = { x: pendingFeed.x, y: pendingFeed.y, name: shooter.name, team: CORAL };
              }
            }
          }
        }
        pendingFeed = null;
      }
      if (shot) {
        const keeper = state.squads[VALE][0];
        const frac = (ball.x - shot.fromX) / (shot.goalX - shot.fromX);
        if (ball.owner || ball.lastTouch !== CORAL || state.phase !== PHASE_PLAY || frac > 0.88) {
          // Saved, blocked, gathered, scored, or flown past the
          // freeze window: this strike will not pose. Hunt on.
          shot = null;
          state.feedLane = null;
        } else if (frac >= 0.55 && keeper.diving && ball.z >= 8) {
          // The moment itself — provided the ball is alone in its
          // patch of grass AND the shooter stands clear of every
          // other man: a striker swallowed by his marker (only a
          // shoulder showing behind the defender) does not pose,
          // however good the strike was.
          let clear = true;
          if (strict) {
            for (let team = 0; team < 2 && clear; team += 1) {
              for (const p of state.squads[team]) {
                if (p === shot.shooter || p.role === 'GK') continue;
                if (Math.hypot(p.x - ball.x, p.y - ball.y) < 34
                  || Math.hypot(p.x - shot.shooter.x, p.y - shot.shooter.y) < 30) {
                  clear = false;
                  break;
                }
              }
            }
          }
          if (clear && attempt < 6) {
            // v5: the cover must show the storm at work, not at rest.
            // The strike must have been genuinely bent by a live gust
            // — the world measured the shove on the ball itself — and
            // the gust must still be blowing as the frame freezes, so
            // the gauge in the chrome reads BLOWING and the rain leans
            // with it. Only the last attempt relaxes this gate: a real
            // strike either way.
            const bent = state.lastShot ? (state.lastShot.bent || 0) : 0;
            if (bent < 20 || !gustAt(state.time).active) clear = false;
          }
          if (clear) frozen = true;
        }
      }
      if (state.phase === PHASE_FULLTIME) break;
    }
    if (frozen) return;
  }
}

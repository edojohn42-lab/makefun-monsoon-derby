// The match itself: phases (title, kickoff, play, goal, half-time, full-time),
// the clock, the score, who scored and when, the stats, and the step that
// advances everything by one fixed tick. The brain (ai.js) moves the players
// nobody controls; this file owns the rules — goals, saves, resets, the
// whistle — and the human's player when a keyboard is attached.

import { CLUBS, CORAL, MATCH, PITCH, VALE, clubAt, effectiveAI } from './config.js';
import { collectable, createBall, kickBall, placeBall, stepBall } from './ball.js';
import { bestPassTarget, createSquads, homePosition, resetFormation, steer } from './players.js';
import { executePass, executeShoot, executeThrough, thinkTeam } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
const GOAL_Y = CENTRE.y;

export function createWorld(rng, options = {}) {
  const clubs = options.clubs ? [...options.clubs] : [CORAL, VALE];
  const squads = createSquads(clubs);
  const state = {
    rng,
    squads,
    clubs, // which CLUBS stand on side 0 (the player's) and side 1 (the CPU's)
    cup: null, // an active cup run: { round, opponents, results, status }
    goldenGoal: false, // a cup tie level at the whistle: next goal wins it
    goldenGoalAt: 0,
    ball: null,
    phase: PHASE_TITLE,
    phaseTime: 0,
    half: 1,
    clock: 0, // seconds of play in the current half
    halfSeconds: options.halfSeconds || MATCH.halfSeconds,
    attackDir: [1, -1], // side 0 attacks right in the first half
    score: [0, 0],
    scorers: [], // { team, name, minute }
    stats: { shots: [0, 0], shotsOnTarget: [0, 0], passes: [0, 0], pressTurnovers: [0, 0], possession: [0, 0], xg: [0, 0] },
    momentum: 0, // the swing of the match, -100 (VALE surging) .. 100 (CORAL surging)
    // The broadcast layer's own state: choices made on the title screen
    // and the tactics board, the commentator's current line, the pass
    // streak the player card brags about, and the last shot struck (the
    // renderer hangs its callout on it). None of it moves a player.
    ui: {
      difficulty: 'DERBY', mentality: 'BALANCED', tacticsOpen: false, muted: false,
      // The title screen's choices: the player's club, the friendly
      // opponent (a club index, or -1 for RANDOM), and the mode.
      homeClub: clubs[CORAL], awayClub: clubs[VALE], mode: 'FRIENDLY',
    },
    commentary: { text: '', until: 0 },
    kickStreak: { team: -1, count: 0 },
    lastShot: null,
    active: null, // the human's current player (CORAL)
    charge: { held: false, power: 0 },
    excitement: 0.3, // the crowd's mood, 0..1 — render bounces, audio swells
    confetti: [],
    netRipple: 0, // seconds of net shiver left after a goal
    lastScorer: null,
    lastKicker: null, // player who last struck the ball (for scorer credit)
    keeperHold: 0, // seconds the keeper has held the ball
    switchTimer: 0,
    time: 0, // total simulated seconds (drives idle animation phases)
    autoplay: false, // staging/tests: the brain also plays CORAL
    events: [],
  };
  state.ball = createBall();
  resetToTitle(state);
  return state;
}

/** Back to the title screen: teams lined up, ball on the centre spot. */
export function resetToTitle(state) {
  state.phase = PHASE_TITLE;
  state.phaseTime = 0;
  state.half = 1;
  state.clock = 0;
  state.attackDir = [1, -1];
  state.score = [0, 0];
  state.scorers = [];
  state.stats = { shots: [0, 0], shotsOnTarget: [0, 0], passes: [0, 0], pressTurnovers: [0, 0], possession: [0, 0], xg: [0, 0] };
  state.momentum = 0;
  state.commentary = { text: '', until: 0 };
  state.kickStreak = { team: -1, count: 0 };
  state.lastShot = null;
  state.goldenGoal = false;
  state.ui.tacticsOpen = false;
  state.confetti = [];
  state.excitement = 0.3;
  state.lastScorer = null;
  resetFormation(state.squads, state.attackDir);
  placeBall(state.ball, CENTRE.x, CENTRE.y);
  state.active = state.squads[CORAL][3];
}

/** Three opponents drawn for a cup run: distinct clubs, never the player's own. */
function drawCupOpponents(state) {
  const pool = CLUBS.map((club, i) => i).filter((i) => i !== state.ui.homeClub);
  const drawn = [];
  for (let k = 0; k < 3; k += 1) {
    drawn.push(pool.splice(state.rng.int(0, pool.length - 1), 1)[0]);
  }
  return drawn;
}

/**
 * Start a fresh match (or a fresh cup run) from the title screen, on
 * the choices made there: the player's club, the mode, and — for a
 * friendly — the chosen or randomly drawn opponent.
 */
export function startMatch(state) {
  if (state.ui.mode === 'CUP') {
    state.cup = { round: 0, opponents: drawCupOpponents(state), results: [], status: 'playing' };
    state.clubs = [state.ui.homeClub, state.cup.opponents[0]];
  } else {
    state.cup = null;
    let away = state.ui.awayClub;
    if (away < 0) {
      const pool = CLUBS.map((club, i) => i).filter((i) => i !== state.ui.homeClub);
      away = pool[state.rng.int(0, pool.length - 1)];
    }
    if (away === state.ui.homeClub) away = (away + 1) % CLUBS.length;
    state.clubs = [state.ui.homeClub, away];
  }
  beginMatch(state);
}

/**
 * The ENTER key (or the button) on the full-time screen: in a cup run
 * that the player survived, it starts the NEXT round's match against
 * the next drawn club; anywhere else it starts afresh.
 */
export function confirmFulltime(state) {
  if (state.cup && state.cup.status === 'advanced') {
    state.cup.round += 1;
    state.cup.status = 'playing';
    state.clubs = [state.ui.homeClub, state.cup.opponents[state.cup.round]];
    beginMatch(state);
    return;
  }
  startMatch(state);
}

/** Put the pairing's squads on the pitch and kick a match off. */
function beginMatch(state) {
  state.squads = createSquads(state.clubs);
  resetToTitle(state);
  // Each side's legs carry its club's pace — the CPU side's scaled by
  // the difficulty chosen on the title screen.
  for (let team = 0; team < 2; team += 1) {
    const pace = effectiveAI(state, team).pace;
    for (const p of state.squads[team]) p.paceMult = pace;
  }
  state.commentary = { text: 'And we are under way at Monsoon Park!', until: state.time + 4 };
  setupKickoff(state, CORAL);
}

/** Formation reset with `team` taking the kickoff. */
export function setupKickoff(state, team) {
  resetFormation(state.squads, state.attackDir);
  placeBall(state.ball, CENTRE.x, CENTRE.y);
  const taker = state.squads[team][3];
  taker.x = CENTRE.x - state.attackDir[team] * 16;
  taker.y = CENTRE.y;
  taker.faceX = state.attackDir[team];
  state.ball.owner = taker;
  state.active = team === CORAL ? taker : nearestOutfield(state, CORAL, state.ball);
  state.phase = PHASE_KICKOFF;
  state.phaseTime = 0;
  state.charge.held = false;
  state.charge.power = 0;
}

function nearestOutfield(state, team, point) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.squads[team]) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - point.x, p.y - point.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** Match-clock text, e.g. "63:12" — the two halves show as 0–45 and 45–90. */
export function clockText(state) {
  if (state.goldenGoal) return '90:00'; // golden-goal time stands at the whistle it ignored
  const shown = (state.half - 1) * MATCH.halfDisplayMinutes
    + (state.clock / state.halfSeconds) * MATCH.halfDisplayMinutes;
  const minutes = Math.floor(shown);
  const seconds = Math.floor((shown - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function matchMinute(state) {
  const shown = (state.half - 1) * MATCH.halfDisplayMinutes
    + (state.clock / state.halfSeconds) * MATCH.halfDisplayMinutes;
  return Math.min(90, Math.floor(shown) + 1);
}

function clampMomentum(v) {
  return Math.max(-100, Math.min(100, v));
}

/**
 * MONSOON GUST — the storm over Monsoon Park, on a fixed weather
 * clock. Every 44 seconds the wind gathers: three seconds of warning
 * (the gauge in the chrome shows the arrow and the countdown), then a
 * five-second gust that genuinely bends a free ball, then calm again.
 * A cycle's direction and peak strength are dealt by a fixed hash of
 * the cycle number, so the weather is a pure function of the world's
 * own clock — the same second of the same match always brings the
 * same wind, and a staged frame's rain slants the same way on every
 * render. One sentence for the title screen: monsoon gusts bend the
 * ball — ride the arrow, or fight it.
 */
const GUST_PERIOD = 44;
const GUST_WARN_AT = 35;
const GUST_START = 38;
const GUST_END = 43;

function gustHash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function gustAt(time) {
  const cycle = Math.floor(time / GUST_PERIOD);
  const t = time - cycle * GUST_PERIOD;
  const h1 = gustHash(cycle);
  const h2 = gustHash(cycle + 977);
  const peak = 140 + h1 * 100; // peak lateral push, px/s^2
  const rawX = (h1 - 0.5) * 0.9;
  const rawY = h2 < 0.5 ? -1 : 1; // the storm blows across the pitch
  const len = Math.hypot(rawX, rawY) || 1;
  const dirX = rawX / len;
  const dirY = rawY / len;
  let strength = 0;
  if (t >= GUST_START && t < GUST_END) {
    strength = peak * Math.sin((Math.PI * (t - GUST_START)) / (GUST_END - GUST_START));
  }
  return {
    x: dirX * strength,
    y: dirY * strength,
    strength,
    peak,
    dirX,
    dirY,
    active: strength > 6,
    incoming: t >= GUST_WARN_AT && t < GUST_START ? GUST_START - t : 0,
    untilNext: t < GUST_START ? GUST_START - t : GUST_PERIOD - t + GUST_START,
  };
}

function erfApprox(x) {
  const s = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return s * y;
}

const normCdf = (z) => 0.5 * (1 + erfApprox(z / Math.SQRT2));

/**
 * Live win probability — [CORAL win, draw, VALE win] in percent —
 * from the score, the clock, the two sides' accumulated xG and the
 * momentum between them. Each side's scoring rate (its xG so far,
 * shrunk toward the derby's ordinary 3.2 goals a side so the first
 * minutes are not madness) is projected over the time left, with the
 * surging side's rate nudged up; the final goal difference is then
 * read off a normal curve. At the whistle the answer is the result
 * itself. Pure arithmetic on the state — every screen that prints
 * it prints the same number.
 */
export function winProbability(state) {
  if (state.phase === PHASE_FULLTIME) {
    if (state.score[CORAL] > state.score[VALE]) return [100, 0, 0];
    if (state.score[CORAL] < state.score[VALE]) return [0, 0, 100];
    return [0, 100, 0];
  }
  const total = state.halfSeconds * 2;
  const played = (state.half - 1) * state.halfSeconds + Math.min(state.clock, state.halfSeconds);
  const elapsed = Math.max(0.02, played / total);
  let remain = Math.max(0, 1 - played / total);
  if (state.goldenGoal) remain = Math.max(remain, 0.1);
  const future = [CORAL, VALE].map((team) => {
    const mom = 1 + ((team === CORAL ? state.momentum : -state.momentum) / 100) * 0.3;
    const rate = ((state.stats.xg[team] + 1.12) / (elapsed + 0.35)) * mom;
    return rate * remain;
  });
  const mu = state.score[CORAL] - state.score[VALE] + future[CORAL] - future[VALE];
  const sigma = Math.sqrt(Math.max(0.3, future[CORAL] + future[VALE] + 0.3));
  const pCoral = 1 - normCdf((0.5 - mu) / sigma);
  const pVale = normCdf((-0.5 - mu) / sigma);
  const c = Math.round(pCoral * 100);
  const v = Math.round(pVale * 100);
  return [c, Math.max(0, 100 - c - v), v];
}

function spawnConfetti(state, goalSideX) {
  // The paper falls in both clubs' colours, whoever scored.
  const colours = ['#f5edd8', clubAt(state, CORAL).kit, clubAt(state, VALE).kit, '#e9a13b', '#7fb4d8'];
  for (let i = 0; i < 110; i += 1) {
    state.confetti.push({
      x: goalSideX + state.rng.range(-30, 30),
      y: PITCH.y + state.rng.range(0, PITCH.height),
      vx: state.rng.range(-30, 30),
      vy: state.rng.range(-95, -25),
      rot: state.rng.range(0, Math.PI * 2),
      vr: state.rng.range(-6, 6),
      colour: colours[state.rng.int(0, colours.length - 1)],
      life: state.rng.range(1.4, 2.6),
    });
  }
}

function stepConfetti(state, dt) {
  for (const bit of state.confetti) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 130 * dt;
    bit.vx *= 0.99;
    bit.rot += bit.vr * dt;
    bit.life -= dt;
  }
  state.confetti = state.confetti.filter((bit) => bit.life > 0);
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  // A goal is a shot on target — but only the strike itself earns the
  // credit, and only once: a strike the keeper already turned away
  // was counted at its save, and a ball poked or bundled in with no
  // strike behind it was never a shot at all. (The old line credited
  // every goal blindly, which is how ON TARGET outgrew SHOTS.)
  if (state.ball.shot && state.ball.shot.team === scoringTeam && !state.ball.shot.counted) {
    state.stats.shotsOnTarget[scoringTeam] += 1;
    state.ball.shot.counted = true;
  }
  const scorer = state.lastKicker && state.lastKicker.team === scoringTeam
    ? state.lastKicker
    : nearestOutfield(state, scoringTeam, state.ball);
  state.scorers.push({ team: scoringTeam, name: scorer.name, minute: matchMinute(state) });
  state.lastScorer = { team: scoringTeam, name: scorer.name };
  state.phase = PHASE_GOAL;
  state.phaseTime = 0;
  state.excitement = 1;
  state.netRipple = 1.1;
  const goalX = state.attackDir[scoringTeam] > 0 ? PITCH.x + PITCH.width : PITCH.x;
  spawnConfetti(state, goalX);
  for (const p of state.squads[scoringTeam]) p.celebrate = MATCH.goalSeconds;
  state.events.push({ type: 'goal', team: scoringTeam, player: scorer });
  // The ball dies in the net.
  state.ball.vx *= 0.2;
  state.ball.vy *= 0.2;
}

function endHalf(state) {
  state.ball.owner = null;
  if (state.half === 1) {
    state.phase = PHASE_HALFTIME;
    state.events.push({ type: 'whistle', count: 2 });
  } else {
    state.phase = PHASE_FULLTIME;
    state.events.push({ type: 'whistle', count: 3 });
    state.excitement = Math.max(state.excitement, 0.65);
    settleCup(state);
  }
  state.phaseTime = 0;
}

/**
 * Record a finished cup match on the run's ladder: a win in the first
 * two rounds advances the run, a win in the final crowns it, anything
 * else ends it. (A cup match cannot finish level — golden goal sees
 * to that; were one somehow level, it would count as not won.)
 */
function settleCup(state) {
  const cup = state.cup;
  if (!cup || cup.status !== 'playing') return;
  const won = state.score[CORAL] > state.score[VALE];
  cup.results.push({
    round: cup.round, opp: state.clubs[VALE],
    gf: state.score[CORAL], ga: state.score[VALE], won,
  });
  if (!won) cup.status = 'eliminated';
  else if (cup.round >= 2) cup.status = 'champion';
  else cup.status = 'advanced';
}

/** The keeper, after holding the ball a moment, punts it to a midfielder. */
function keeperDistribute(state, keeper) {
  const mates = state.squads[keeper.team].filter((p) => p.role === 'MF');
  const target = mates[state.rng.int(0, mates.length - 1)];
  kickBall(state.ball, target.x + state.attackDir[keeper.team] * 60, target.y, 540, 0.62, keeper.team);
  state.ball.intended = target;
  keeper.kickTimer = 0.4;
  state.keeperHold = 0;
  state.events.push({ type: 'kick', team: keeper.team, player: keeper });
}

/** Try to give a free ball to a nearby player; a fast shot at a keeper is saved instead. */
function tryCollect(state) {
  const ball = state.ball;
  if (ball.owner) return;
  let best = null;
  let bestDist = Infinity;
  for (let team = 0; team < 2; team += 1) {
    for (const p of state.squads[team]) {
      if (p.kickTimer > 0) continue;
      const reach = MATCH.collectRadius + (p.role === 'GK' ? 9 + (p.diving ? 11 : 0) : 0) + (ball.intended === p ? 11 : 0);
      if (!collectable(ball, p, reach, p.role === 'GK' ? 60 : 14)) continue;
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  if (!best) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (best.role === 'GK' && speed > 300 && ball.lastTouch !== best.team && ball.z < 60) {
    // The save: parried away toward the nearest touchline, up the field.
    // The strike it stopped was on target — if it was a strike at all.
    // (The old line credited ANY fast ball that reached the gloves: a
    // through ball, a long pass or the other keeper's punt running
    // through all counted as shots on target nobody had shot. Now the
    // credit belongs to the marked strike, and only once.)
    if (ball.shot && ball.shot.team === ball.lastTouch && !ball.shot.counted) {
      state.stats.shotsOnTarget[ball.shot.team] += 1;
      ball.shot.counted = true;
    }
    const up = best.y < GOAL_Y ? -170 : 170;
    kickBall(ball, best.x + state.attackDir[best.team] * 300, best.y + up, 470, 0.38, best.team);
    best.kickTimer = 0.5;
    state.events.push({ type: 'save', team: best.team, player: best });
    return;
  }
  ball.owner = best;
  ball.intended = null;
  ball.shot = null; // gathered: the strike in flight, if any, is over
  if (best.role === 'GK') state.keeperHold = 0;
  if (best.team === CORAL && !state.autoplay) state.active = best;
}

/** The human's player for one step: run, pass, thread it, or charge a shot. */
function controlHuman(state, input, dt) {
  const me = state.active;
  if (!me) return;
  const axis = input.axis();
  const ball = state.ball;
  const hasBall = ball.owner === me;

  if (hasBall) {
    // Shooting: hold to charge, release to strike toward the aim.
    if (input.shootHeld()) {
      state.charge.held = true;
      state.charge.power = Math.min(1, state.charge.power + dt / 0.85);
    } else if (state.charge.held) {
      const aim = input.aim();
      executeShoot(state, me, aim.x, aim.y, Math.max(0.18, state.charge.power), state.rng);
      state.lastKicker = me;
      state.charge.held = false;
      state.charge.power = 0;
      return;
    }
    if (input.passPressed()) {
      const aim = input.aim();
      let ax = aim.x - me.x;
      let ay = aim.y - me.y;
      if (Math.hypot(ax, ay) < 12) {
        ax = me.faceX;
        ay = me.faceY;
      }
      const len = Math.hypot(ax, ay) || 1;
      const target = bestPassTarget(state.squads, me, ax / len, ay / len);
      if (target) {
        executePass(state, me, target);
        state.lastKicker = me;
        return;
      }
    }
    if (input.throughPressed()) {
      // Into the space ahead of the most advanced runner.
      let runner = null;
      let bestX = -Infinity;
      for (const mate of state.squads[CORAL]) {
        if (mate === me || mate.role === 'GK') continue;
        const advance = mate.x * state.attackDir[CORAL];
        if (advance > bestX) {
          bestX = advance;
          runner = mate;
        }
      }
      if (runner) {
        executeThrough(state, me, runner.x + state.attackDir[CORAL] * 115, runner.y);
        state.lastKicker = me;
        return;
      }
    }
  } else {
    state.charge.held = false;
    state.charge.power = 0;
  }

  // Movement: steer toward a point a stride ahead in the asked direction.
  const sprint = input.sprint();
  if (axis.x !== 0 || axis.y !== 0) {
    steer(me, me.x + axis.x * 60, me.y + axis.y * 60, 1, dt, sprint, hasBall ? 208 : 0);
    me.faceX = axis.x !== 0 ? axis.x : me.faceX;
    if (axis.y !== 0) me.faceY = axis.y;
  } else {
    steer(me, me.x, me.y, 0, dt, false);
  }
}

/** Walk every player back toward their formation home (dead-ball phases). */
function holdFormation(state, dt, pace) {
  for (let team = 0; team < 2; team += 1) {
    for (const p of state.squads[team]) {
      if (state.ball.owner === p) {
        steer(p, p.x, p.y, 0, dt, false);
        continue;
      }
      const home = homePosition(p, state.attackDir[team]);
      steer(p, home.x, home.y, pace, dt, false);
    }
  }
}

function stepPlay(state, input, dt) {
  state.clock += dt;
  const ball = state.ball;
  if (ball.owner) {
    state.stats.possession[ball.owner.team] += dt;
    // Holding the ball is its own slow momentum.
    state.momentum = clampMomentum(state.momentum + (ball.owner.team === CORAL ? 1 : -1) * dt * 2.0);
  }

  // Brains first (they may kick), then the human, then the ball.
  thinkTeam(state, VALE, dt, state.rng, null);
  if (state.autoplay) {
    thinkTeam(state, CORAL, dt, state.rng, null);
  } else {
    thinkTeam(state, CORAL, dt, state.rng, state.active);
    controlHuman(state, input, dt);
  }

  // Auto-switch the human to the Coral player nearest the ball when out of possession.
  state.switchTimer -= dt;
  if (!state.autoplay && state.switchTimer <= 0) {
    state.switchTimer = 0.25;
    if (!ball.owner || ball.owner.team !== CORAL) {
      state.active = nearestOutfield(state, CORAL, ball);
    } else {
      state.active = ball.owner;
    }
  }

  // A keeper holding the ball restarts play himself.
  if (ball.owner && ball.owner.role === 'GK') {
    state.keeperHold += dt;
    if (state.keeperHold > 1.0) keeperDistribute(state, ball.owner);
  } else {
    state.keeperHold = 0;
  }

  // The monsoon gust: while a gust is up, a free ball is bent by it.
  // A lofted ball, all sail, feels the whole push; a rolling ball,
  // gripped by the wet grass, feels only a seventh of it — the gust
  // is a marksman's problem, not a passer's. The brains and the
  // human play under the same sky — nobody is exempt.
  if (!ball.owner) {
    const gust = gustAt(state.time);
    if (gust.strength > 0) {
      const bite = ball.z > 1 ? 1 : 0.15;
      ball.vx += gust.x * bite * dt;
      ball.vy += gust.y * bite * dt;
      // If the ball in the air is a strike, remember how hard the
      // storm itself has shoved it (the lateral speed the gust added,
      // and nothing else). The broadcast may then honestly call the
      // strike gust-bent, and the screenshot director can hunt for
      // one — the shove is measured on the ball, never assumed.
      if (ball.shot) {
        ball.shot.bent = (ball.shot.bent || 0) + gust.strength * bite * dt;
        if (state.lastShot && state.lastShot.team === ball.shot.team && state.time < state.lastShot.until) {
          state.lastShot.bent = ball.shot.bent;
        }
      }
    }
  }

  const flags = stepBall(ball, dt);
  // Record the ball's true path for the ribbon trail (the renderer draws
  // only the last half-second of it). A dribbled ball leaves no trail.
  if (!ball.owner) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, at: state.time });
    while (ball.trail.length && ball.trail[0].at < state.time - 1.2) ball.trail.shift();
  } else if (ball.trail.length) {
    ball.trail.length = 0;
  }
  if (flags & 2) {
    // Crossed a goal line inside the mouth: over the line is a goal, even if
    // the keeper's gloves are a step behind it. Whoever attacks that goal scores.
    const rightGoal = ball.x > CENTRE.x;
    const scoringTeam = (state.attackDir[CORAL] > 0) === rightGoal ? CORAL : VALE;
    onGoal(state, scoringTeam);
    return;
  }
  tryCollect(state);

  // Crowd mood drifts toward how dangerous the ball's position feels.
  const danger = 1 - Math.min(1, Math.abs(ball.x - CENTRE.x) / (PITCH.width / 2));
  const target = 0.28 + danger * 0.3;
  state.excitement += (target - state.excitement) * Math.min(1, dt * 0.7);

  if (state.clock >= state.halfSeconds) {
    if (state.half === 2 && state.cup && state.cup.status === 'playing'
      && state.score[CORAL] === state.score[VALE] && !state.goldenGoal) {
      // A cup tie level at the whistle is not over: golden goal — the
      // clock stops being obeyed and the next strike wins the tie.
      state.goldenGoal = true;
      state.goldenGoalAt = state.time;
      state.commentary = { text: 'GOLDEN GOAL — the next strike wins the tie!', until: state.time + 4.5 };
    } else if (!state.goldenGoal) {
      endHalf(state);
    }
  }
}

/**
 * Advance the match one fixed step. `input` is the input module's state (or
 * null when staged). Returns the events this step produced (kicks, goals,
 * whistles) for the audio module; the array is also cleared for next time.
 */
export function stepWorld(state, input, dt) {
  state.events.length = 0;
  state.time += dt;
  state.phaseTime += dt;
  // Momentum is a mood, not a ratchet: left alone it settles to level.
  state.momentum *= Math.exp(-dt / 18);
  if (state.netRipple > 0) state.netRipple -= dt;
  stepConfetti(state, dt);

  switch (state.phase) {
    case PHASE_TITLE:
      holdFormation(state, dt, 0.4);
      if (input && input.confirmPressed()) {
        startMatch(state);
        state.events.push({ type: 'whistle', count: 1 });
      }
      break;
    case PHASE_KICKOFF:
      holdFormation(state, dt, 0.85);
      if (state.phaseTime >= MATCH.kickoffSeconds) {
        state.phase = PHASE_PLAY;
        state.phaseTime = 0;
      }
      break;
    case PHASE_PLAY:
      if (input) stepPlay(state, input, dt);
      break;
    case PHASE_GOAL:
      // Celebrate, then either kick off again or close the half.
      for (const team of [CORAL, VALE]) {
        for (const p of state.squads[team]) {
          if (p.celebrate > 0) steer(p, p.x, p.y, 0, dt, false);
          else {
            const home = homePosition(p, state.attackDir[team]);
            steer(p, home.x, home.y, 0.45, dt, false);
          }
        }
      }
      stepBall(state.ball, dt);
      // The net catches the ball: it may bulge the netting, never leave the goal.
      if (state.ball.x < PITCH.x - PITCH.goalDepth + 9) {
        state.ball.x = PITCH.x - PITCH.goalDepth + 9;
        state.ball.vx = 0;
      }
      if (state.ball.x > PITCH.x + PITCH.width + PITCH.goalDepth - 9) {
        state.ball.x = PITCH.x + PITCH.width + PITCH.goalDepth - 9;
        state.ball.vx = 0;
      }
      state.excitement = Math.max(0.55, state.excitement - dt * 0.12);
      if (state.phaseTime >= MATCH.goalSeconds) {
        if (state.clock >= state.halfSeconds) {
          endHalf(state);
        } else {
          const conceded = state.lastScorer ? 1 - state.lastScorer.team : CORAL;
          setupKickoff(state, conceded);
        }
      }
      break;
    case PHASE_HALFTIME:
      holdFormation(state, dt, 0.4);
      if (input && input.confirmPressed()) {
        state.half = 2;
        state.clock = 0;
        state.attackDir = [-state.attackDir[0], -state.attackDir[1]];
        state.commentary = { text: 'Back under way for the second half at Monsoon Park!', until: state.time + 4 };
        setupKickoff(state, VALE);
        state.events.push({ type: 'whistle', count: 1 });
      }
      break;
    case PHASE_FULLTIME:
      holdFormation(state, dt, 0.3);
      if (input && input.confirmPressed()) {
        confirmFulltime(state);
        state.events.push({ type: 'whistle', count: 1 });
      }
      break;
    default:
      break;
  }

  // Fold this step's happenings into the stats the screens show, the
  // pass streak, the commentator's line, and the last-shot marker the
  // renderer hangs its callout on.
  const say = (text, seconds) => {
    state.commentary = { text, until: state.time + seconds };
  };
  for (const event of state.events) {
    if (event.type === 'pass') {
      state.stats.passes[event.team] += 1;
      if (state.kickStreak.team === event.team) state.kickStreak.count += 1;
      else state.kickStreak = { team: event.team, count: 1 };
      if (state.kickStreak.count === 3) {
        say(`${clubAt(state, event.team).name} are flowing — three passes strung together!`, 2.6);
      } else if (state.kickStreak.count === 6) {
        say(`${clubAt(state, event.team).name} are running the show — six passes in a row!`, 2.6);
      }
    }
    if (event.type === 'shoot') {
      state.stats.shots[event.team] += 1;
      state.stats.xg[event.team] += event.xg || 0;
      state.momentum += (event.team === CORAL ? 1 : -1) * 4;
      state.kickStreak = { team: -1, count: 0 };
      state.lastShot = {
        name: event.player ? event.player.name : '',
        team: event.team,
        power: event.power ?? 0.5,
        bent: state.ball.shot && state.ball.shot.team === event.team ? (state.ball.shot.bent || 0) : 0,
        x: event.player ? event.player.x : state.ball.x,
        y: event.player ? event.player.y : state.ball.y,
        until: state.time + 1.15,
      };
      if (event.player) {
        say(event.power >= 0.6
          ? `${event.player.name} bends a rising strike toward the corner!`
          : `${event.player.name} lets fly!`, 2.6);
      }
    }
    if (event.type === 'tackle') {
      state.stats.pressTurnovers[event.team] += 1;
      state.momentum += (event.team === CORAL ? 1 : -1) * 3;
      state.kickStreak = { team: -1, count: 0 };
      if (event.player) say(`${event.player.name} wins it back for ${clubAt(state, event.team).name}!`, 2.4);
    }
    if (event.type === 'save') {
      state.momentum += (event.team === CORAL ? 1 : -1) * 6;
      if (event.player) say(`${event.player.name} flies across to make the save!`, 3);
    }
    if (event.type === 'goal') {
      state.momentum += (event.team === CORAL ? 1 : -1) * 22;
      state.kickStreak = { team: -1, count: 0 };
      say(`GOAL! ${event.player ? event.player.name : 'It'} scores for ${clubAt(state, event.team).name} — ${state.score[CORAL]}–${state.score[VALE]} at Monsoon Park!`, 5);
    }
    if (event.type === 'kick' && event.player && event.player.role === 'GK') state.lastKicker = event.player;
    if ((event.type === 'pass' || event.type === 'shoot') && event.player) state.lastKicker = event.player;
  }
  state.momentum = clampMomentum(state.momentum);
  return state.events;
}

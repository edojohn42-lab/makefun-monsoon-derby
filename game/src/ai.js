// The football brain: every player nobody is holding a keyboard for is moved
// from here. It presses the ball carrier with its nearest man, screens the
// lane to goal with its second, keeps a formation that slides toward the
// ball, sends forwards running off the shoulder, and works the goalkeeper
// along his arc. It also holds the three kicks — pass, through ball, shot —
// as shared actions, so the human's keys and the brain's choices strike the
// ball exactly the same way.

import { CORAL, MATCH, PITCH, PLAYER, effectiveAI } from './config.js';
import { kickBall } from './ball.js';
import { bestPassTarget, homePosition, steer } from './players.js';

/** A shot at (tx, ty): the harder it is charged, the faster and higher it rises. */
export function executeShoot(state, player, tx, ty, power, rng) {
  const spread = (1 - power) * 14 + 4;
  const ay = ty + rng.range(-spread, spread);
  const speed = 440 + power * 360;
  const loft = power > 0.42 ? (power - 0.42) * 1.45 : 0;
  kickBall(state.ball, tx, ay, speed, Math.min(loft, 0.8), player.team);
  player.kickTimer = 0.35;
  // The strike is in flight, and it is marked as one: the world may
  // credit it with a shot on target exactly once (see world.js).
  state.ball.shot = { team: player.team, counted: false, bent: 0 };
  // Its xG, from the shooter's own feet: how far the goal is, and how
  // wide the mouth looms from there.
  const gx = goalX(player.team, state);
  const dx = gx - player.x;
  const distGoal = Math.hypot(dx, GOAL_Y - player.y);
  const toPost = (py) => Math.atan2(py - player.y, dx);
  const mouthAngle = Math.abs(
    toPost(GOAL_Y + PITCH.goalHeight / 2) - toPost(GOAL_Y - PITCH.goalHeight / 2),
  );
  const xg = shotXG(distGoal, mouthAngle);
  state.events.push({ type: 'shoot', team: player.team, player, power, xg });
}

const GOAL_Y = PITCH.y + PITCH.height / 2;

function goalX(team, state) {
  // The goal `team` attacks this half.
  return state.attackDir[team] > 0 ? PITCH.x + PITCH.width : PITCH.x;
}
function ownGoalX(team, state) {
  return state.attackDir[team] > 0 ? PITCH.x : PITCH.x + PITCH.width;
}
function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A ground pass to a teammate, led by their run. */
export function executePass(state, player, target, lead = 0.8) {
  const ball = state.ball;
  const d = dist(player, target);
  const time = d / 430;
  const tx = target.x + target.vx * time * lead;
  const ty = target.y + target.vy * time * lead;
  kickBall(ball, tx, ty, Math.max(280, Math.min(540, d * 2.1)), 0, player.team);
  ball.intended = target;
  player.kickTimer = 0.3;
  state.events.push({ type: 'pass', team: player.team, player });
}

/** A through ball into the space at (tx, ty), for the nearest runner to chase. */
export function executeThrough(state, player, tx, ty) {
  const ball = state.ball;
  kickBall(ball, tx, ty, Math.max(320, Math.min(560, dist(player, { x: tx, y: ty }) * 2)), 0, player.team);
  let runner = null;
  let best = Infinity;
  for (const mate of state.squads[player.team]) {
    if (mate === player || mate.role === 'GK') continue;
    const d = Math.hypot(mate.x - tx, mate.y - ty);
    if (d < best) {
      best = d;
      runner = mate;
    }
  }
  ball.intended = runner;
  player.kickTimer = 0.3;
  state.events.push({ type: 'pass', team: player.team, player });
}

/**
 * Expected goals for one strike, from where it was struck: the angle
 * the goal mouth subtends at the shooter's feet, discounted by the
 * distance the ball still has to travel. Close and central is a big
 * chance; far out or squeezed wide is a prayer. Pure geometry — the
 * same strike from the same spot always carries the same number.
 */
export function shotXG(distance, angle) {
  const p = (angle / (angle + 0.62)) * Math.exp(-Math.max(0, distance - 110) / 230);
  return Math.min(0.93, Math.max(0.01, p));
}

/**
 * How likely a won challenge is to poke the ball loose, per side: the
 * side's resolved temperament (its club, scaled by difficulty for the
 * CPU side and by the tactics-board mentality for the player's).
 */
function tackleChance(state, team) {
  return effectiveAI(state, team).tackle;
}

/** Where a free ball will be in `t` seconds (for chasing an intercept). */
function ballAhead(ball, t) {
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t };
}

/** The goalkeeper: arc positioning, rushing a loose ball close in, diving at shots. */
function controlKeeper(state, keeper, dt, rng) {
  const ball = state.ball;
  const gx = ownGoalX(keeper.team, state);
  const dir = state.attackDir[keeper.team]; // keeper defends the goal behind -dir
  const lineX = gx - dir * 17;
  // A shot on its way: dive toward where the ball will cross the line.
  const incoming = !ball.owner
    && ((gx === PITCH.x && ball.vx < -160) || (gx === PITCH.x + PITCH.width && ball.vx > 160));
  if (incoming && Math.abs(ball.x - gx) < 300) {
    const t = Math.abs((gx - ball.x) / (ball.vx || 1));
    const py = ball.y + ball.vy * t;
    if (Math.abs(py - GOAL_Y) < PITCH.goalHeight / 2 + 42) {
      steer(keeper, gx - dir * 6, py, 1, dt, true);
      keeper.diving = Math.abs(py - keeper.y) > 26;
      return;
    }
  }
  keeper.diving = false;
  // A loose ball on the doorstep is the keeper's to claim.
  if (!ball.owner && Math.abs(ball.x - gx) < 95 && Math.abs(ball.y - GOAL_Y) < 120) {
    steer(keeper, ball.x, ball.y, 1, dt, true);
    return;
  }
  // Otherwise hold the arc: a step off the line, following the ball's height.
  const ty = GOAL_Y + (ball.y - GOAL_Y) * 0.62;
  steer(keeper, lineX, Math.max(GOAL_Y - 74, Math.min(GOAL_Y + 74, ty)), 0.85, dt, false);
}

/** One AI carrier with the ball: dribble, and decide when to pass or shoot. */
function controlCarrier(state, player, dt, rng) {
  const ball = state.ball;
  const gx = goalX(player.team, state);
  const dGoal = Math.hypot(gx - player.x, GOAL_Y - player.y);
  let nearestFoe = null;
  let foeDist = Infinity;
  for (const foe of state.squads[1 - player.team]) {
    const d = dist(player, foe);
    if (d < foeDist) {
      foeDist = d;
      nearestFoe = foe;
    }
  }

  player.think -= dt;
  if (player.think <= 0) {
    // Each side decides at its resolved tempo (the CPU side's comes
    // from the chosen difficulty; the player's side at the base one).
    const tempo = effectiveAI(state, player.team).think;
    player.think = rng.range(tempo[0], tempo[1]);
    if (dGoal < 225 && rng.chance(0.55)) {
      // Struck at the far corner, away from the keeper — not at his chest.
      const keeper = state.squads[1 - player.team][0];
      const cornerY = GOAL_Y + (keeper.y <= GOAL_Y ? 1 : -1) * rng.range(26, 50);
      executeShoot(state, player, gx, cornerY, Math.min(0.95, 0.45 + (225 - dGoal) / 300), rng);
      return;
    }
    if (foeDist < 62 || rng.chance(0.3)) {
      // Pass toward the attack: prefer a mate ahead, else the best-aligned one.
      const dirx = state.attackDir[player.team];
      const target = bestPassTarget(state.squads, player, dirx, 0.15) ;
      if (target && target !== player) {
        // Thread it through instead of to feet — as often as this
        // club's temperament says (a counter side lives on it, a
        // patient side hardly ever risks it).
        if (rng.chance(effectiveAI(state, player.team).through) && (target.role === 'FW')) {
          executeThrough(state, player, target.x + dirx * 95, target.y + rng.range(-24, 24));
        } else {
          executePass(state, player, target);
        }
        return;
      }
    }
  }

  // Dribble at goal, veering away from the nearest foe.
  let tx = gx;
  let ty = GOAL_Y + Math.sin(state.time * 0.7 + player.index * 2.1) * 60;
  if (nearestFoe && foeDist < 85) {
    ty += (player.y < nearestFoe.y ? -1 : 1) * 95;
    tx = player.x + state.attackDir[player.team] * 160;
  }
  const sprint = foeDist > 110 && player.stamina > 32;
  steer(player, tx, ty, 1, dt, sprint, 208);
  ball.owner = player;
}

/** Move one AI outfield player for this step, given the match context. */
function controlOutfield(state, player, dt, rng) {
  const ball = state.ball;
  const team = player.team;
  const mates = state.squads[team];
  const carrier = ball.owner;
  const home = homePosition(player, state.attackDir[team]);
  player.pressing = false;

  if (carrier && carrier.team === team) {
    // Attacking: forwards run off the shoulder, mids offer behind the ball.
    const dirx = state.attackDir[team];
    if (player.role === 'FW') {
      const lane = player.index === 5 ? -70 : 70;
      steer(player, Math.min(PITCH.x + PITCH.width - 60, Math.max(PITCH.x + 60, carrier.x + dirx * 150)), carrier.y + lane + Math.sin(state.time + player.index) * 18, 0.95, dt, carrier.x * dirx > 0 && player.stamina > 40);
    } else if (player.role === 'MF') {
      steer(player, carrier.x - dirx * 105, carrier.y + (player.index === 3 ? -80 : 80), 0.8, dt, false);
    } else {
      steer(player, home.x + (ball.x - home.x) * 0.18, home.y, 0.7, dt, false);
    }
    return;
  }

  // The side's resolved temperament for this step: how many hunt,
  // how deep or high the rest hold their line.
  const eff = effectiveAI(state, team);
  const lineShift = state.attackDir[team] * eff.line * PITCH.width;

  if (!carrier) {
    // Loose ball: the two nearest go, everyone else keeps the shape.
    const ranked = mates.filter((m) => m.role !== 'GK').sort((a, b) => dist(a, ball) - dist(b, ball));
    const rank = ranked.indexOf(player);
    if (rank <= 1 && player.kickTimer <= 0) {
      const spot = ballAhead(ball, Math.min(0.5, dist(player, ball) / 300));
      steer(player, spot.x, spot.y, 1, dt, dist(player, ball) > 90 && player.stamina > 25);
    } else {
      steer(player, home.x + lineShift * 0.5 + (ball.x - home.x) * 0.2, home.y + (ball.y - home.y) * 0.12, 0.75, dt, false);
    }
    return;
  }

  // Defending: the nearest men press — as many as the side's
  // temperament sends (its club, sharpened by the player's mentality;
  // under ALL-OUT a third joins whenever the ball is in the half the
  // player's side attacks) — the next screens the lane to goal, and
  // the rest shift with the ball along the side's defensive line: a
  // deep-block club's shape sits toward its own goal, a high-line
  // club's steps up the field.
  const foes = state.squads[team].filter((m) => m.role !== 'GK');
  const ranked = foes.sort((a, b) => dist(a, carrier) - dist(b, carrier));
  const rank = ranked.indexOf(player);
  let pressers = eff.pressers;
  if (team === CORAL && state.ui.mentality === 'ALLOUT'
    && (ball.x - (PITCH.x + PITCH.width / 2)) * state.attackDir[team] > 0) pressers = 3;
  if (rank < pressers) {
    player.pressing = true;
    steer(player, carrier.x, carrier.y, 1, dt, dist(player, carrier) > 80 && player.stamina > 20);
    if (dist(player, carrier) < PLAYER.tackleRange && player.tackleTimer <= 0) {
      player.tackleTimer = PLAYER.tackleCooldown;
      if (rng.chance(tackleChance(state, team))) {
        // Poked loose: the ball squirts away from the carrier's feet.
        const away = Math.atan2(carrier.y - player.y, carrier.x - player.x);
        kickBall(ball, carrier.x + Math.cos(away) * 60, carrier.y + Math.sin(away) * 60, 210, 0, team);
        state.events.push({ type: 'tackle', team, player });
      }
    }
  } else if (rank === pressers) {
    const gx = ownGoalX(team, state);
    steer(player, (carrier.x + gx) / 2 + (carrier.x - gx) * 0.12, (carrier.y + GOAL_Y) / 2, 0.95, dt, false);
  } else {
    steer(player, home.x + lineShift + (ball.x - home.x) * 0.3, home.y + (ball.y - home.y) * 0.18, 0.8, dt, false);
  }
}

/**
 * Run the brain for one team for one step. `skip` is the human-controlled
 * player (their own team's brain still moves everyone else). The keeper is
 * always brain-run.
 */
export function thinkTeam(state, team, dt, rng, skip) {
  for (const player of state.squads[team]) {
    if (player === skip) continue;
    if (player.role === 'GK') {
      controlKeeper(state, player, dt, rng);
    } else if (state.ball.owner === player) {
      controlCarrier(state, player, dt, rng);
    } else {
      controlOutfield(state, player, dt, rng);
    }
  }
}

export { GOAL_Y };

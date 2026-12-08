// The fourteen players: who they are, where their formation home sits, how
// they move, and how their stamina ebbs. Movement is steering — a player is
// given a target and a pace each step (by the human, by the AI, or by the
// screenshot director) and this file turns that into motion, facing and
// tired legs. Tackling and decisions live in ai.js and world.js.

import { CLUBS, FORMATION, PITCH, PLAYER } from './config.js';

/**
 * Build both squads for a pairing: `clubs` is [homeClub, awayClub] —
 * indices into CLUBS — and each man takes his name from his club's
 * squad list and carries his club index with him, so the renderer can
 * dress him without asking the world. `attackDir` is +1 for the team
 * attacking the right-hand goal this half, -1 for the other; homes are
 * stored in absolute pitch coordinates for the current half and
 * rebuilt when the sides swap.
 */
export function createSquads(clubs = [0, 1]) {
  const squads = [];
  for (let team = 0; team < 2; team += 1) {
    const players = [];
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team,
        index,
        club: clubs[team],
        role: spot.role,
        name: CLUBS[clubs[team]].names[index],
        homeFx: spot.x,
        homeFy: spot.y,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        faceX: team === 0 ? 1 : -1,
        faceY: 0,
        radius: PLAYER.radius,
        stamina: PLAYER.staminaMax,
        speedFactor: 1, // set by stamina each step
        paceMult: 1, // set from the club's pace (and difficulty for the CPU side) when a match begins
        sprinting: false,
        pressing: false, // marked by ai.js for the closest chaser (stamina cost)
        tackleTimer: 0,
        kickTimer: 0, // brief recovery after kicking, so a pass is not re-collected instantly
        celebrate: 0, // seconds of goal celebration left (arms up, small hops)
        think: 0, // the brain's decision clock (ai.js)
        diving: false, // set by the keeper brain while throwing himself at a shot
      });
    }
    squads.push(players);
  }
  return squads;
}

/** Absolute home position of a player for the half being played. */
export function homePosition(player, attackDir) {
  const fx = attackDir > 0 ? player.homeFx : 1 - player.homeFx;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + player.homeFy * PITCH.height,
  };
}

/** Put every player on their formation home (kickoff, half-time, after a goal). */
export function resetFormation(squads, attackDirs) {
  for (let team = 0; team < 2; team += 1) {
    for (const player of squads[team]) {
      const home = homePosition(player, attackDirs[team]);
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
      player.faceX = attackDirs[team];
      player.faceY = 0;
      player.tackleTimer = 0;
      player.kickTimer = 0;
      player.celebrate = 0;
    }
  }
}

/**
 * Steer a player toward (tx, ty) at `pace` (0..1 of their current top speed),
 * or brake to a stop when `pace` is 0 and they are already close. Sprinting
 * and pressing drain stamina; everything else lets it creep back. A tired
 * player's top speed falls away — at empty legs they run at two-thirds pace.
 */
export function steer(player, tx, ty, pace, dt, sprint, topSpeed = 0) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (dist > 3 && pace > 0) {
    const base = topSpeed > 0 ? topSpeed : sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const top = base * player.speedFactor * (player.paceMult || 1);
    const speed = Math.min(top * pace, (dist / dt) * 0.9 + 30);
    wantX = (dx / dist) * speed;
    wantY = (dy / dist) * speed;
  }
  const blend = Math.min(1, (PLAYER.accel * dt) / 240);
  player.vx += (wantX - player.vx) * blend;
  player.vy += (wantY - player.vy) * blend;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep everyone on the grass (keepers may step a little into their goal).
  const inGoalLane = Math.abs(player.y - (PITCH.y + PITCH.height / 2)) < 90;
  const minX = PITCH.x - (player.role === 'GK' && inGoalLane ? PITCH.goalDepth - 4 : 4);
  const maxX = PITCH.x + PITCH.width + (player.role === 'GK' && inGoalLane ? PITCH.goalDepth - 4 : 4);
  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(PITCH.y - 4, Math.min(PITCH.y + PITCH.height + 4, player.y));

  const moving = Math.hypot(player.vx, player.vy);
  if (moving > 12) {
    player.faceX = player.vx / moving;
    player.faceY = player.vy / moving;
  }

  // Stamina bookkeeping.
  player.sprinting = sprint && moving > PLAYER.walkSpeed * 0.92;
  if (player.sprinting) player.stamina -= PLAYER.sprintDrain * dt;
  else if (player.pressing && moving > 60) player.stamina -= PLAYER.pressDrain * dt;
  else player.stamina += PLAYER.regen * dt * (moving < 30 ? 1.6 : 1);
  player.stamina = Math.max(0, Math.min(PLAYER.staminaMax, player.stamina));
  player.speedFactor = 0.68 + 0.32 * (player.stamina / PLAYER.staminaMax);

  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.kickTimer > 0) player.kickTimer -= dt;
  if (player.celebrate > 0) player.celebrate -= dt;
}

/** The teammate of `player` whose position best matches a pass toward (ax, ay). */
export function bestPassTarget(squads, player, ax, ay) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of squads[player.team]) {
    if (mate === player || mate.role === 'GK') continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) continue;
    const align = (dx * ax + dy * ay) / (dist || 1);
    const score = align * 2 - dist / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

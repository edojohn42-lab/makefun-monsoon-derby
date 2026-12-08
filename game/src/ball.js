// The ball: position, velocity, and height above the grass. A lofted ball
// carries z (height) and vz; while it is up it cannot be collected at feet,
// its drawn size grows and its shadow stays on the ground and separates —
// that is what makes a charged shot visibly rise. The world owns the ball's
// owner; this file owns only how it travels.

import { BALL, PITCH } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0, // visual rotation, radians
    owner: null, // a player object while dribbled, else null
    intended: null, // the player a pass was aimed at (they get a head start collecting)
    lastTouch: -1, // team index that last kicked it
    shot: null, // while a strike is in flight: { team, counted } — the world
    // may credit that strike with exactly one shot on target (at its save
    // or its goal), never more, and never for a ball nobody shot
    lofted: false, // true while z is high enough to pass over feet
    trail: [], // recent path points {x, y, z, at} — the world records them; the renderer ribbons them
  };
}

export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.intended = null;
  ball.lofted = false;
  ball.shot = null;
  ball.trail = [];
}

/** Kick the ball from its spot toward (tx, ty) at `speed`, lifting it by `loft` (0 = ground, 1 = high). */
export function kickBall(ball, tx, ty, speed, loft, team) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = loft * 330;
  ball.owner = null;
  ball.intended = null;
  ball.lastTouch = team;
  ball.shot = null; // any fresh kick ends the flight of the shot before it
  ball.lofted = ball.vz > 40;
}

/**
 * Advance the ball one step. Returns a flag word: 1 = bounced off a post,
 * 2 = crossed a goal line inside the mouth (the world decides goal vs. save),
 * 4 = crossed a boundary line (touchline, or goal line outside the mouth).
 * The caller (world) turns flags into whistles, resets and goals.
 */
export function stepBall(ball, dt) {
  if (ball.owner) {
    // Dribbled: the ball sits a step ahead of the owner's feet, toward their facing.
    const o = ball.owner;
    ball.x = o.x + o.faceX * (o.radius + BALL.radius - 2);
    ball.y = o.y + o.faceY * (o.radius + BALL.radius - 2);
    ball.z = 0;
    ball.vz = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.spin += (Math.hypot(o.vx, o.vy) * dt) / BALL.radius;
    return 0;
  }

  let flags = 0;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  ball.spin += (Math.hypot(ball.vx, ball.vy) * dt) / BALL.radius;

  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -120 ? -ball.vz * BALL.bounce * 0.5 : 0;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
    }
  }
  ball.lofted = ball.z > 26;

  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const midY = PITCH.y + PITCH.height / 2;
  const mouthTop = midY - PITCH.goalHeight / 2;
  const mouthBottom = midY + PITCH.goalHeight / 2;

  // Touchlines: a dead bounce back in (this derby keeps the ball rolling — no throw-in stalls).
  if (ball.y < top + BALL.radius) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  } else if (ball.y > bottom - BALL.radius) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }

  // Goal lines: inside the mouth is a goal crossing; the posts turn the ball back.
  const nearPost = (py) => Math.abs(ball.y - py) < BALL.radius + 3;
  if (ball.x < left + BALL.radius) {
    if (ball.y > mouthTop && ball.y < mouthBottom) {
      flags |= 2;
    } else if (nearPost(mouthTop) || nearPost(mouthBottom)) {
      ball.x = left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.7;
      flags |= 1;
    } else {
      ball.x = left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
      flags |= 4;
    }
  } else if (ball.x > right - BALL.radius) {
    if (ball.y > mouthTop && ball.y < mouthBottom) {
      flags |= 2;
    } else if (nearPost(mouthTop) || nearPost(mouthBottom)) {
      ball.x = right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.7;
      flags |= 1;
    } else {
      ball.x = right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
      flags |= 4;
    }
  }
  return flags;
}

/**
 * True when the ball is close enough — and low enough — for a player to
 * collect. A ball above head height (maxZ) sails over feet; only a keeper's
 * gloves may reach higher, and the world passes his taller limit in.
 */
export function collectable(ball, player, radius, maxZ = 14) {
  if (ball.z > maxZ) return false;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  return dx * dx + dy * dy < radius * radius;
}

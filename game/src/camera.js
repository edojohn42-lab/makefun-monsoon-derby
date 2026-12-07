// The tribune camera: a broadcast side view from the main stand. The world
// still plays on its flat pitch coordinates; this file is the only place
// that knows how those coordinates land on the screen — the pitch plane in
// perspective, far touchline up-screen and smaller, near touchline at the
// bottom edge — and the inverse mapping that turns a mouse point back into
// the pitch point it hovers over, so aiming still points at the grass the
// player is looking at.
//
// Over the base projection sits the broadcast framing: in live play the
// whole picture eases a little toward the ball's end of the ground and
// pushes in during the goal beat. That framing is a pure function of the
// match state it is handed — ball position, phase, phase clock — never of
// the wall clock. While a screenshot is staged the live framing gives way
// to a composed one: a fixed framing per scene, chosen for the still, so a
// staged frame is the same frame every time.

import { PITCH } from './config.js';
import { PHASE_GOAL } from './world.js';

/** Screen y of the far touchline (up-screen) and the near touchline (bottom edge). */
export const FAR_Y = 344;
export const NEAR_Y = 748;
/** Screen x of the pitch corners: the far edge is narrower — the trapezoid of perspective. */
const FAR_XL = 118;
const FAR_XR = 1162;
const NEAR_XL = 36;
const NEAR_XR = 1244;

/** The pivot the broadcast framing scales about, and its current values. */
export const CAM_CX = 640;
export const CAM_CY = 500;
let view = { panX: 0, zoom: 1 };

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Projective squash along the pitch's depth: equal world steps shrink as they recede. */
function squash(v) {
  return v / (1.9 - 0.9 * v);
}

function unsquash(f) {
  return (1.9 * f) / (1 + 0.9 * f);
}

/**
 * World point -> screen point (base projection, before the broadcast
 * framing). `s` is the local scale (a far-side figure is drawn at ~0.58 of
 * a near-side one) and `f` the squashed depth 0..1, which the pitch
 * painter uses to lay the grass down in strips.
 */
export function project(wx, wy) {
  const u = (wx - PITCH.x) / PITCH.width;
  const v = (wy - PITCH.y) / PITCH.height;
  const f = squash(v);
  const x = lerp(lerp(FAR_XL, FAR_XR, u), lerp(NEAR_XL, NEAR_XR, u), f);
  const y = FAR_Y + (NEAR_Y - FAR_Y) * f;
  return { x, y, s: 0.58 + 0.62 * f, f };
}

/** The screen y and scale at a pitch-depth fraction v (0 = far line, 1 = near line). */
export function depthAt(v) {
  const f = squash(v);
  return { y: FAR_Y + (NEAR_Y - FAR_Y) * f, s: 0.58 + 0.62 * f, f };
}

/**
 * The broadcast framing for a match state: the pan eases toward whichever
 * third the ball is working in (the ball's own motion is smooth, so the
 * framing is too), the lens breathes in a touch as the ball nears a goal,
 * and during the goal beat it pushes in on the goal the ball crossed,
 * settling back to rest by the whistle of the beat. At rest — kickoff,
 * title, a staged frame — this is the identity framing.
 */
export function frameFor(state) {
  const centreX = PITCH.x + PITCH.width / 2;
  const tt = clamp((state.ball.x - centreX) / 340, -1, 1);
  const ease = tt * (1 - 0.25 * Math.abs(tt));
  let panX = -16 * ease;
  let zoom = 1 + 0.012 * Math.abs(tt);
  if (state.phase === PHASE_GOAL) {
    const t = state.phaseTime;
    const env = smoothstep(0, 0.6, t) * (1 - smoothstep(2.1, 3.0, t));
    panX = panX * (1 - env) + -22 * Math.sign(state.ball.x - centreX || 1) * env;
    zoom = 1 + 0.05 * env + 0.012 * Math.abs(tt);
  }
  return { panX, zoom };
}

/**
 * The composed framing of each staged screenshot: constants, not state —
 * the hero leaning in toward the goalmouth Coral are attacking (the left
 * goal in the second half the director stages) while keeping the whole
 * ground in frame, the goal frame tight on the right-hand goal the
 * staged goal goes in at, the build-up a touch wider so the through-ball
 * lane and the press around it both breathe, and full-time centred,
 * calm, barely pushed in over the result panel's shoulder.
 */
const STAGED_FRAMING = {
  hero: { panX: 44, zoom: 1.08 },
  goal: { panX: -120, zoom: 1.13 },
  buildup: { panX: 0, zoom: 0.97 },
  fulltime: { panX: 0, zoom: 1.04 },
};

/** The fixed framing a staged scene is composed with (identity if unknown). */
export function stagedFraming(name) {
  return STAGED_FRAMING[name] || { panX: 0, zoom: 1 };
}

/** Pin the framing the renderer is about to draw with (identity at rest). */
export function setView(next) {
  view = next;
}

export function currentView() {
  return view;
}

/** Apply the broadcast framing to a base-projection screen point. */
export function applyView(x, y) {
  return {
    x: CAM_CX + view.panX + view.zoom * (x - CAM_CX),
    y: CAM_CY + view.zoom * (y - CAM_CY),
  };
}

/** Screen point -> the world point under it (mouse aim, framing undone first). */
export function unproject(sx, sy) {
  const bx = CAM_CX + (sx - CAM_CX - view.panX) / view.zoom;
  const by = CAM_CY + (sy - CAM_CY) / view.zoom;
  const f = clamp((by - FAR_Y) / (NEAR_Y - FAR_Y), 0, 1);
  const v = unsquash(f);
  const xl = lerp(FAR_XL, NEAR_XL, f);
  const xr = lerp(FAR_XR, NEAR_XR, f);
  const u = (bx - xl) / (xr - xl);
  return { x: PITCH.x + u * PITCH.width, y: PITCH.y + v * PITCH.height };
}

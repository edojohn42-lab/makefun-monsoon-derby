// The camera: the ground seen the way the reference broadcast sees it —
// not from directly overhead, but from a seat in the stand, so the pitch
// plane TILTS away from the viewer. Two things give the tilt away, and
// both live here, in the one ground-plane warp that every element
// touching the grass is projected through:
//   * foreshortening — depth is squeezed, hardest at midfield, so a
//     circle painted on the grass reads as a flat ellipse (its screen
//     height ~0.39 of its width), and
//   * the trapezoid — the far touchline is ~8% narrower on screen than
//     the near one, the side edges leaning inward as they rise.
// The rectangle itself is sized off the reference broadcast frame:
// the near touchline spans ~89% of the frame's width and the ground
// ~62% of its height, the proportions measured off that frame.
// The men, the goal cages and the corner flags are NOT warped: they
// stand upright in screen space from their warped ground points, the
// way figures stand in the reference frame. A ball's height (z) stays
// a plain screen-vertical lift off its warped ground point. The
// inverse mapping turns a mouse point back into the pitch point it
// hovers over, so aiming still points at the grass the player is
// looking at.
//
// There is no pan and no zoom: the framing never moves, whole pitch in
// view at all times, so a staged screenshot is the same frame every
// time by construction.

import { PITCH } from './config.js';

/**
 * The screen rectangle the pitch's NEAR edge spans (the goals reach
 * past it). It sits with real margin on every side — room above for
 * the stand to rise behind the far touchline, room at each end for
 * the goal cages and a diving keeper to live wholly inside the frame.
 * The far edge of the ground lands narrower than this rectangle: that
 * narrowing is the trapezoid, applied by the warp below.
 */
export const PITCH_RECT = { x: 68, y: 176, w: 1144, h: 496 };

/** Kept for the modules that still ask: the framing is always identity now. */
export const CAM_CX = 640;
export const CAM_CY = 500;
export const FAR_Y = PITCH_RECT.y;
export const NEAR_Y = PITCH_RECT.y + PITCH_RECT.h;
let view = { panX: 0, zoom: 1 };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * The tilt's sine warp: screen depth fraction as a function of pitch
 * depth fraction. The identity at both touchlines, its slope dipping
 * to 1 − TILT at midfield — depth there is squeezed to ~43% of its
 * flat rate, which is what flattens the centre circle into its
 * ellipse — and swelling toward the lines, so the ground still fills
 * the same frame.
 */
const TILT = 0.57;
export function warpV(v) {
  return v + (TILT / (Math.PI * 2)) * Math.sin(Math.PI * 2 * v);
}
function warpVSlope(v) {
  return 1 + TILT * Math.cos(Math.PI * 2 * v);
}

/** Screen width of the ground at the far touchline, as a fraction of the near. */
const FAR_SCALE = 0.917;
/** The ground's horizontal scale at a screen depth fraction (far → near). */
function depthScale(mv) {
  return FAR_SCALE + (1 - FAR_SCALE) * mv;
}

/**
 * World point -> screen point, through the ground warp. `s` is the
 * ground's horizontal scale at that depth and `q` the local ground
 * ratio (screen height per world unit over screen width per world
 * unit) — the flatness of anything painted flat on the grass there.
 * `f` stays the raw pitch-depth fraction.
 */
export function project(wx, wy) {
  const u = (wx - PITCH.x) / PITCH.width;
  const v = (wy - PITCH.y) / PITCH.height;
  const mv = warpV(v);
  const s = depthScale(mv);
  const cx = PITCH_RECT.x + PITCH_RECT.w / 2;
  return {
    x: cx + (u - 0.5) * PITCH_RECT.w * s,
    y: PITCH_RECT.y + mv * PITCH_RECT.h,
    s,
    f: v,
    q: (PITCH_RECT.h * warpVSlope(v) / PITCH.height) / (PITCH_RECT.w * s / PITCH.width),
  };
}

/** The screen y and ground scale at a pitch-depth fraction v. */
export function depthAt(v) {
  const mv = warpV(v);
  return { y: PITCH_RECT.y + mv * PITCH_RECT.h, s: depthScale(mv), f: v };
}

/** The broadcast framing of a state: identity, always — the frame is fixed. */
export function frameFor() {
  return { panX: 0, zoom: 1 };
}

/** The composed framing of a staged scene: identity, always. */
export function stagedFraming() {
  return { panX: 0, zoom: 1 };
}

/** Pin the framing the renderer is about to draw with (identity at rest). */
export function setView(next) {
  view = next;
}

export function currentView() {
  return view;
}

/** Apply the (identity) framing to a screen point. */
export function applyView(x, y) {
  return {
    x: CAM_CX + view.panX + view.zoom * (x - CAM_CX),
    y: CAM_CY + view.zoom * (y - CAM_CY),
  };
}

/** Screen point -> the world point under it (mouse aim): the warp, inverted. */
export function unproject(sx, sy) {
  const mv = clamp((sy - PITCH_RECT.y) / PITCH_RECT.h, 0, 1);
  // Newton steps invert the sine warp; its slope stays within
  // [0.43, 1.57], so a handful of iterations lands on the depth.
  let v = mv;
  for (let i = 0; i < 6; i += 1) v -= (warpV(v) - mv) / warpVSlope(v);
  const s = depthScale(mv);
  const cx = PITCH_RECT.x + PITCH_RECT.w / 2;
  const u = clamp(0.5 + (sx - cx) / (PITCH_RECT.w * s), 0, 1);
  return { x: PITCH.x + u * PITCH.width, y: PITCH.y + clamp(v, 0, 1) * PITCH.height };
}

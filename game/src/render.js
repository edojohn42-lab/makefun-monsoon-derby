// The picture: the match seen from the main stand — a broadcast side view.
// The backdrop (dusk sky, rooftops and palms, string lights, floodlights,
// the far stand with its MONSOON DERBY fascia) is painted once; the pitch
// itself is the world's own painted grass, laid onto the screen through
// the tribune camera in horizontal strips so the far touchline sits
// up-screen and smaller and the near touchline runs along the bottom edge.
// Over it, depth-sorted, stand the upright players — feet on their pitch
// point, legs cycling as they run — and the ball, whose height is now true
// vertical rise: the shadow stays on the grass, the ball climbs the sky.
// The wet grass throws a faint ghost of every figure back at the sky, mist
// drifts over the far side, and the crowd in the far stand bounces with
// the match's excitement. The Cream & Bronze chrome — scoreboard, stamina,
// banners, result panels — rides on top, unmoved by the broadcast framing
// that eases the world beneath it in live play. Everything animated is
// driven by the world's own clock, so a staged frame is the same frame
// every time.

import { BALL, CHROME, CORAL, PITCH, VALE, TEAMS, VIEW } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_KICKOFF, PHASE_PLAY, PHASE_TITLE, clockText } from './world.js';
import { CAM_CX, CAM_CY, FAR_Y, NEAR_Y, depthAt, frameFor, project, setView, stagedFraming } from './camera.js';
import { createRandom } from './random.js';

const GOAL_Y = PITCH.y + PITCH.height / 2;
/** Keepers dress apart: dark slate kits and neon gloves, told apart by a tint. */
const KEEPER_KITS = ['#2f333b', '#38303e'];
const KEEPER_DARK = ['#1d2026', '#272029'];
const KEEPER_GLOVE = '#d7f651';
const CONFETTI_COLOURS = ['#f5edd8', '#e8503a', '#1f7a72', '#e9a13b', '#7fb4d8'];

/** True while a screenshot is being staged (?shot=…): the framing rests. */
const SHOT_MODE = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('shot');
/** Which scene is being staged, if any — each carries its own composed framing. */
const SHOT_NAME = typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('shot')
  : null;

/**
 * One player's look, dealt deterministically from his squad number: hair
 * style and colour, a skin tone from a wider deck than the kit list, a
 * head size, his shirt number, and — for each side's midfield leader —
 * the captain's band. Appearance never touches the simulation; it only
 * changes how the figure is painted.
 */
const HAIR_COLOURS = ['#241a12', '#17110c', '#33241a', '#0f0d0b', '#4a3220', '#5d4028', '#2c1e14'];
const SKIN_TONES = ['#8a5a34', '#6e4525', '#a06a3c', '#7c4f2c', '#c98d5f', '#5d3d22', '#96603c'];
const SHIRT_NUMBERS = [1, 4, 5, 8, 10, 9, 11];
const CAPTAIN_INDEX = 3;
/** Each captain wears the other side's colour on his sleeve. */
const ARMBANDS = [TEAMS[VALE].trim, TEAMS[CORAL].kit];

function appearanceFor(p) {
  const rng = createRandom(9100 + p.team * 131 + p.index * 17);
  return {
    hairStyle: rng.int(0, 4),
    hairColour: HAIR_COLOURS[rng.int(0, HAIR_COLOURS.length - 1)],
    skin: SKIN_TONES[rng.int(0, SKIN_TONES.length - 1)],
    headR: rng.range(0.94, 1.06),
    number: SHIRT_NUMBERS[p.index],
    captain: p.index === CAPTAIN_INDEX,
  };
}

/**
 * The puddles, in world coordinates — the same five glints paintPitch lays
 * on the grass (its list is pitch-local; the world adds the pitch offset).
 * The splash system below keys off them; nothing here moves the ball.
 */
const PUDDLES = [[210, 408, 52], [618, 132, 40], [842, 452, 58], [392, 210, 30], [730, 330, 34]]
  .map(([lx, ly, w]) => ({ x: PITCH.x + lx, y: PITCH.y + ly, rx: w, ry: w * 0.32 }));

function insidePuddle(x, y) {
  for (const p of PUDDLES) {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function limb(ctx, x1, y1, x2, y2, w, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** A cream information panel with a bronze frame and corner studs. */
function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = CHROME.panelShadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = CHROME.cream;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = CHROME.bronze;
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140, 106, 47, 0.35)';
  ctx.lineWidth = 1;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 7);
  ctx.stroke();
  ctx.fillStyle = CHROME.bronze;
  for (const [sx, sy] of [[x + 11, y + 11], [x + w - 11, y + 11], [x + 11, y + h - 11], [x + w - 11, y + h - 11]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * The world from the tribune: dusk sky, the neighbourhood behind the stand
 * (terracotta rooftops, palms, string lights), floodlight towers, the far
 * stand's shell with its fascia, the side aprons sloping away, and along
 * the near touchline the advertising boards and the track the camera sits
 * above. The crowd itself is drawn live over the stand shell.
 */
function paintBackdrop() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const rng = createRandom(20261207);

  // Sky: deep violet up top melting into monsoon orange at the rooftops.
  const sky = g.createLinearGradient(0, 0, 0, 320);
  sky.addColorStop(0, '#2c2140');
  sky.addColorStop(0.38, '#6e3455');
  sky.addColorStop(0.72, '#c65a35');
  sky.addColorStop(1, '#e88a4a');
  g.fillStyle = sky;
  g.fillRect(0, 0, VIEW.width, 330);
  const glow = g.createRadialGradient(640, 315, 30, 640, 315, 430);
  glow.addColorStop(0, 'rgba(255, 170, 90, 0.20)');
  glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, VIEW.width, 340);

  // Rooftop + palm silhouette band, peeking over the stand's roof.
  g.fillStyle = '#241a30';
  let x = -10;
  while (x < VIEW.width + 20) {
    const w = rng.range(52, 96);
    const h = rng.range(20, 44);
    g.fillRect(x, 216 - h, w, h + 30);
    g.beginPath(); // a pitched terracotta roof, caught by the last light
    g.moveTo(x - 4, 218 - h);
    g.lineTo(x + w / 2, 200 - h);
    g.lineTo(x + w + 4, 218 - h);
    g.closePath();
    g.fillStyle = '#7a3b2c';
    g.fill();
    g.fillStyle = '#241a30';
    x += w + rng.range(4, 16);
  }
  g.strokeStyle = '#1c1428';
  g.lineWidth = 5;
  for (const px of [90, 330, 700, 1010, 1215]) {
    g.beginPath();
    g.moveTo(px, 222);
    g.quadraticCurveTo(px + 6, 150, px + 2, 96);
    g.stroke();
    g.lineWidth = 3.4;
    for (let frond = 0; frond < 6; frond += 1) {
      const a = -0.4 - frond * 0.42;
      g.beginPath();
      g.moveTo(px + 2, 96);
      g.quadraticCurveTo(px + 2 + Math.cos(a) * 30, 96 + Math.sin(a) * 22 - 8, px + 2 + Math.cos(a) * 52, 96 + Math.sin(a) * 34 + 8);
      g.stroke();
    }
    g.lineWidth = 5;
  }

  // String lights sagging between poles above the stand.
  g.strokeStyle = 'rgba(30, 20, 30, 0.8)';
  g.lineWidth = 1.6;
  const spans = [[30, 420], [430, 850], [860, 1250]];
  for (const [x0, x1] of spans) {
    g.beginPath();
    g.moveTo(x0, 92);
    g.quadraticCurveTo((x0 + x1) / 2, 124, x1, 92);
    g.stroke();
    for (let i = 1; i < 16; i += 1) {
      const t = i / 16;
      const lx = x0 + (x1 - x0) * t;
      const ly = 92 + Math.sin(t * Math.PI) * 30 + 3;
      const bulbGlow = g.createRadialGradient(lx, ly, 0, lx, ly, 9);
      bulbGlow.addColorStop(0, 'rgba(255, 205, 120, 0.95)');
      bulbGlow.addColorStop(1, 'rgba(255, 205, 120, 0)');
      g.fillStyle = bulbGlow;
      g.fillRect(lx - 9, ly - 9, 18, 18);
      g.fillStyle = '#ffd9a0';
      g.beginPath();
      g.arc(lx, ly, 1.9, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Floodlight towers at the corners, heads lit over the stand.
  for (const fx of [70, 1210]) {
    g.strokeStyle = '#191224';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(fx, 350);
    g.lineTo(fx, 96);
    g.stroke();
    const headGlow = g.createRadialGradient(fx, 86, 4, fx, 86, 64);
    headGlow.addColorStop(0, 'rgba(255, 224, 160, 0.4)');
    headGlow.addColorStop(1, 'rgba(255, 224, 160, 0)');
    g.fillStyle = headGlow;
    g.fillRect(fx - 64, 22, 128, 128);
    g.fillStyle = '#191224';
    g.fillRect(fx - 20, 76, 40, 20);
    g.fillStyle = '#ffe9bb';
    for (let r = 0; r < 2; r += 1) {
      for (let col = 0; col < 4; col += 1) g.fillRect(fx - 16 + col * 9, 79 + r * 9, 6, 6);
    }
  }

  // The far stand: roof slab, the fascia that names the place, the crowd
  // backing (the crowd itself bounces live over this), and the front wall.
  g.fillStyle = '#221628';
  g.fillRect(0, 196, VIEW.width, 16);
  g.fillStyle = '#3a2430';
  g.fillRect(0, 212, VIEW.width, 17);
  g.fillStyle = CHROME.creamDim;
  g.font = '700 12px sans-serif';
  g.textAlign = 'center';
  g.fillText('M O N S O O N   D E R B Y', VIEW.width / 2, 225);
  g.textAlign = 'left';
  // Two flags on the roofline: home coral, visitors' teal-trimmed white.
  for (const [fx, colour] of [[120, TEAMS[CORAL].kit], [1144, TEAMS[VALE].kit]]) {
    g.strokeStyle = '#191224';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(fx, 196);
    g.lineTo(fx, 172);
    g.stroke();
    g.fillStyle = colour;
    g.fillRect(fx, 172, 17, 10);
  }
  g.fillStyle = '#33222e';
  g.fillRect(0, 229, VIEW.width, 103);
  g.fillStyle = '#2a1a26';
  g.fillRect(0, 332, VIEW.width, FAR_Y - 332);
  g.fillStyle = 'rgba(255, 220, 160, 0.22)';
  g.fillRect(0, 332, VIEW.width, 2);

  // Side aprons: the bowl's track sloping away beside the pitch trapezoid.
  g.fillStyle = '#38241f';
  for (const pts of [
    [[118, FAR_Y], [36, NEAR_Y], [36, VIEW.height], [0, VIEW.height], [0, FAR_Y]],
    [[1162, FAR_Y], [1244, NEAR_Y], [1244, VIEW.height], [VIEW.width, VIEW.height], [VIEW.width, FAR_Y]],
  ]) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
    g.fill();
  }

  // Dress the goal ends so the frame reads as one ground: low crowd banks
  // in each apron, a fence line with posts along the bowl's slanted edge,
  // floodlight glow pooling in the corners, and speckle worn into the
  // track. Behind each goal the layers separate, as they do at a real
  // ground: the goal stands on the pitch, then a clear apron of open
  // track, then a fence, and only beyond the fence does the bank begin.
  const dress = createRandom(31337);
  const bankClothes = ['#7a4a56', '#4a5d7a', '#7a6a3f', '#54683f', '#8a5a3a', '#5d4a7a', '#96604a', '#3f6a6a'];
  const bankSkins = ['#8a5a34', '#6e4525', '#c98d5f', '#4a3220'];
  // The goal band: the screen rows a goal's whole silhouette lives in
  // (far post top ~385, near post base ~529), with a margin each way.
  // Inside it the bank holds back behind the fence line.
  const BAND_Y0 = 372;
  const BAND_Y1 = 542;
  // The fence line behind a goal, in screen space, for the LEFT end (the
  // right end mirrors it about the centre line): a piecewise line that
  // shadows the net silhouette's own slant — the top slope, the back
  // plane's slant, then the near post's line — a clear 12 px of apron
  // outside it at every height.
  const fenceXAt = (y) => {
    if (y <= 401.3) return 60.5 - (y - BAND_Y0) * 0.249;
    if (y <= 478.8) return 53.2 - (y - 401.3) * 0.236;
    return 34.9;
  };
  for (const side of [0, 1]) {
    const edgeAt = (y) => (side === 0
      ? 118 - ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y)
      : 1162 + ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y));
    g.save();
    g.beginPath();
    if (side === 0) {
      g.moveTo(118, FAR_Y); g.lineTo(36, NEAR_Y); g.lineTo(36, VIEW.height); g.lineTo(0, VIEW.height); g.lineTo(0, FAR_Y);
    } else {
      g.moveTo(1162, FAR_Y); g.lineTo(1244, NEAR_Y); g.lineTo(1244, VIEW.height); g.lineTo(VIEW.width, VIEW.height); g.lineTo(VIEW.width, FAR_Y);
    }
    g.closePath();
    g.clip();
    g.fillStyle = '#2b1a24';
    g.fillRect(side === 0 ? 0 : 1162, FAR_Y, 118, VIEW.height - FAR_Y);
    // In the goal band the bank steps back: the apron's own track runs
    // behind the goal, so what shows through the net is open ground.
    g.fillStyle = '#38241f';
    g.beginPath();
    if (side === 0) {
      g.moveTo(0, BAND_Y0); g.lineTo(edgeAt(BAND_Y0), BAND_Y0); g.lineTo(edgeAt(BAND_Y1), BAND_Y1); g.lineTo(0, BAND_Y1);
    } else {
      g.moveTo(VIEW.width, BAND_Y0); g.lineTo(edgeAt(BAND_Y0), BAND_Y0); g.lineTo(edgeAt(BAND_Y1), BAND_Y1); g.lineTo(VIEW.width, BAND_Y1);
    }
    g.closePath();
    g.fill();
    for (let ry = FAR_Y + 18; ry < 738; ry += 15) {
      const edge = edgeAt(ry);
      let x0 = side === 0 ? 5 : edge + 5;
      let x1 = side === 0 ? edge - 5 : VIEW.width - 5;
      if (ry >= BAND_Y0 && ry <= BAND_Y1) {
        // Behind the goal, the crowd begins only beyond the fence.
        const fx = side === 0 ? fenceXAt(ry) : VIEW.width - fenceXAt(ry);
        if (side === 0) x1 = Math.min(x1, fx - 6);
        else x0 = Math.max(x0, fx + 6);
      }
      for (let rx = x0; rx < x1; rx += 11.5) {
        const jx = rx + dress.range(-1.6, 1.6);
        g.fillStyle = bankClothes[dress.int(0, bankClothes.length - 1)];
        g.beginPath();
        g.arc(jx, ry + 2.6, 4.1, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = bankSkins[dress.int(0, bankSkins.length - 1)];
        g.beginPath();
        g.arc(jx, ry - 1.2, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
    // The fence behind the goal: two pale rails on dark posts, shadowing
    // the net's slant a clear apron outside it — the line the bank's
    // crowd holds behind throughout the goal band.
    const fencePts = [BAND_Y0, 401.3, 478.8, BAND_Y1].map((y) => ({
      x: side === 0 ? fenceXAt(y) : VIEW.width - fenceXAt(y),
      y,
    }));
    g.strokeStyle = 'rgba(245, 237, 216, 0.30)';
    g.lineWidth = 2;
    for (const [ox, oy] of [[0, 0], [side === 0 ? -5 : 5, -6]]) {
      g.beginPath();
      fencePts.forEach((p, i) => {
        if (i === 0) g.moveTo(p.x + ox, p.y + oy);
        else g.lineTo(p.x + ox, p.y + oy);
      });
      g.stroke();
    }
    g.fillStyle = 'rgba(20, 12, 18, 0.9)';
    for (let i = 0; i < fencePts.length - 1; i += 1) {
      const a = fencePts[i];
      const b = fencePts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 4; d < len; d += 26) {
        const px = a.x + ((b.x - a.x) * d) / len;
        const py = a.y + ((b.y - a.y) * d) / len;
        g.fillRect(px - 1.4, py - 4, 2.8, 14);
      }
    }
    // The fence along the slant: a pale rail, dark posts at intervals —
    // broken where the goal crosses it; the goal band has its own fence.
    const slantX = (y) => (side === 0
      ? 118 - ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y)
      : 1162 + ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y));
    g.strokeStyle = 'rgba(245, 237, 216, 0.28)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(slantX(FAR_Y), FAR_Y);
    g.lineTo(slantX(BAND_Y0), BAND_Y0);
    g.moveTo(slantX(BAND_Y1), BAND_Y1);
    g.lineTo(slantX(NEAR_Y), NEAR_Y);
    g.stroke();
    g.fillStyle = 'rgba(20, 12, 18, 0.9)';
    for (let t = 0.08; t < 1; t += 0.115) {
      const fx = (side === 0 ? 118 : 1162) + ((side === 0 ? 36 : 1244) - (side === 0 ? 118 : 1162)) * t;
      const fy = FAR_Y + (NEAR_Y - FAR_Y) * t;
      if (fy > BAND_Y0 - 4 && fy < BAND_Y1 + 4) continue;
      g.fillRect(fx - 1.4, fy - 7, 2.8, 9);
    }
    // Floodlight glow pooling in the corner of the bowl.
    const gx = side === 0 ? 58 : 1222;
    const poolGlow = g.createRadialGradient(gx, 585, 8, gx, 585, 150);
    poolGlow.addColorStop(0, 'rgba(255, 224, 160, 0.10)');
    poolGlow.addColorStop(1, 'rgba(255, 224, 160, 0)');
    g.fillStyle = poolGlow;
    g.fillRect(gx - 150, 435, 300, 300);
  }
  for (let i = 0; i < 700; i += 1) {
    const leftSide = dress.chance(0.5);
    const y = dress.range(FAR_Y + 6, VIEW.height);
    const edge = leftSide
      ? 118 - ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y)
      : 1162 + ((y - FAR_Y) * 82) / (NEAR_Y - FAR_Y);
    const x = leftSide ? dress.range(2, Math.max(3, edge)) : dress.range(edge, VIEW.width - 2);
    g.fillStyle = dress.chance(0.5) ? 'rgba(0,0,0,0.10)' : 'rgba(255,230,190,0.05)';
    g.fillRect(x, y, 2.2, 2.2);
  }

  // Cloth banners hung high on the two behind-goal crowd banks — the
  // home end's words at the left, the visitors' at the right — well
  // clear of the goalmouths below them, in the same cloth language as
  // the stand banners: cream sheet, striped ends, a sagging top edge,
  // words shrunk to fit their cloth. Static here (the backdrop is
  // painted once); the banks' own crowd stirs beneath them.
  const endBanner = (cx, cy, w, h, angle, text, stripe) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(angle);
    g.translate(-w / 2, -h / 2);
    const sag = h * 0.16;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(w / 2, sag, w, 0);
    g.lineTo(w, h - sag * 0.4);
    g.quadraticCurveTo(w / 2, h + sag * 0.6, 0, h - sag * 0.4);
    g.closePath();
    g.fillStyle = CHROME.cream;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = stripe;
    g.fillRect(0, 0, 9, h + sag);
    g.fillRect(w - 9, 0, 9, h + sag);
    g.fillStyle = 'rgba(46, 33, 24, 0.16)';
    g.fillRect(0, h - 4, w, 4);
    g.restore();
    g.strokeStyle = CHROME.bronze;
    g.lineWidth = 1.4;
    g.stroke();
    let fs = 13;
    g.font = `800 ${fs}px sans-serif`;
    const tw = g.measureText(text).width;
    if (tw > w - 30) {
      fs = Math.max(9, Math.floor((fs * (w - 30)) / tw));
      g.font = `800 ${fs}px sans-serif`;
    }
    g.fillStyle = CHROME.ink;
    g.textAlign = 'center';
    g.fillText(text, w / 2, h * 0.78 + sag * 0.3);
    g.textAlign = 'left';
    g.restore();
  };
  endBanner(68, 359, 80, 26, -0.05, 'TILL I DIE', TEAMS[CORAL].kit);
  endBanner(1212, 359, 80, 26, 0.05, 'COME ON VALE', TEAMS[VALE].trim);

  // A grass verge, then the advertising boards along the near touchline —
  // the surest sign in football that you are watching from the stand.
  g.fillStyle = '#2c5a26';
  g.fillRect(0, NEAR_Y, VIEW.width, 5);
  const boardFills = ['#f5edd8', '#173f3a', '#8c6a2f', '#f5edd8', '#7a2e22', '#173f3a', '#f5edd8', '#8c6a2f'];
  const boardTexts = ['MONSOON DERBY', 'CORAL', 'VALE', 'MONSOON DERBY', 'DERBY DAY', '7 v 7', 'MONSOON DERBY', 'MONSOON PARK'];
  g.font = '800 14px sans-serif';
  g.textAlign = 'center';
  for (let i = 0; i < 8; i += 1) {
    g.fillStyle = boardFills[i];
    g.fillRect(i * 160, NEAR_Y + 5, 160, 24);
    g.fillStyle = boardFills[i] === '#f5edd8' ? CHROME.ink : CHROME.cream;
    g.fillText(boardTexts[i], i * 160 + 80, NEAR_Y + 22);
  }
  g.textAlign = 'left';
  g.fillStyle = CHROME.bronze;
  g.fillRect(0, NEAR_Y + 5, VIEW.width, 2);
  // The track strip under the boards, where the chrome hint pill sits.
  g.fillStyle = '#20141c';
  g.fillRect(0, NEAR_Y + 29, VIEW.width, VIEW.height - NEAR_Y - 29);
  return c;
}

/**
 * A tile of crowd: rows of heads and shoulders in muted colours — and,
 * dealt by the same seed, the individuality a real stand has: two-tone
 * scarves in the home colours, the odd pair of arms thrown up, and flags
 * on poles in both teams' colours.
 */
function paintCrowdTile() {
  const c = document.createElement('canvas');
  c.width = 288;
  c.height = 96;
  const g = c.getContext('2d');
  const rng = createRandom(777);
  const clothes = ['#7a4a56', '#4a5d7a', '#7a6a3f', '#54683f', '#8a5a3a', '#5d4a7a', '#96604a', '#3f6a6a', '#a08a5a', '#6e3a4a'];
  const skins = ['#8a5a34', '#6e4525', '#c98d5f', '#4a3220'];
  g.fillStyle = '#33222e';
  g.fillRect(0, 0, c.width, c.height);
  for (let row = 0; row < 8; row += 1) {
    for (let i = 0; i < 24; i += 1) {
      const cx = i * 12 + (row % 2) * 6 + rng.range(-1.5, 1.5);
      const cy = row * 12 + 8;
      const skin = skins[rng.int(0, 3)];
      // Arms up first, so the shoulders paint over their roots.
      if (rng.chance(0.05)) {
        g.strokeStyle = skin;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(cx - 3.4, cy + 3);
        g.lineTo(cx - 5.2, cy - 5.5);
        g.moveTo(cx + 3.4, cy + 3);
        g.lineTo(cx + 5.2, cy - 5.5);
        g.stroke();
      }
      g.fillStyle = clothes[rng.int(0, clothes.length - 1)];
      g.beginPath();
      g.arc(cx, cy + 3, 4.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = skin;
      g.beginPath();
      g.arc(cx, cy - 1.5, 2.9, 0, Math.PI * 2);
      g.fill();
      // A scarf across the shoulders: coral and cream in segments, with
      // one end hanging down the chest.
      if (rng.chance(0.08)) {
        const home = rng.chance(0.7);
        const a = home ? TEAMS[CORAL].kit : TEAMS[VALE].trim;
        const b = home ? CHROME.cream : TEAMS[VALE].kit;
        for (let seg = 0; seg < 4; seg += 1) {
          g.fillStyle = seg % 2 === 0 ? a : b;
          g.fillRect(cx - 4.6 + seg * 2.3, cy + 1.6, 2.3, 2.4);
        }
        g.fillStyle = a;
        g.fillRect(cx + 2.2, cy + 3.6, 2.3, 4.6);
      }
    }
  }
  // Flags on poles in the tile: coral for the home end, teal for the visitors.
  for (const [fx, fy, colour] of [[60, 26, TEAMS[CORAL].kit], [215, 68, TEAMS[VALE].trim], [150, 14, TEAMS[CORAL].kit]]) {
    g.strokeStyle = '#191224';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(fx, fy + 13);
    g.lineTo(fx, fy - 7);
    g.stroke();
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(fx, fy - 7);
    g.lineTo(fx + 16, fy - 4.4);
    g.lineTo(fx, fy - 1.6);
    g.closePath();
    g.fill();
  }
  return c;
}

/** The wet pitch in world space: stripes, speckle, worn patches, puddles, markings. */
function paintPitch() {
  const c = document.createElement('canvas');
  c.width = PITCH.width;
  c.height = PITCH.height;
  const g = c.getContext('2d');
  const rng = createRandom(4242);

  // Mowing stripes, dusk-lit.
  const stripeW = PITCH.width / 10;
  for (let i = 0; i < 10; i += 1) {
    g.fillStyle = i % 2 === 0 ? '#3f7a35' : '#356b2d';
    g.fillRect(i * stripeW, 0, stripeW + 1, PITCH.height);
  }
  // Wet sheen: two soft diagonal washes of floodlight.
  for (const [sx, sy, r] of [[240, 120, 420], [760, 430, 480]]) {
    const sheen = g.createRadialGradient(sx, sy, 20, sx, sy, r);
    sheen.addColorStop(0, 'rgba(255, 240, 200, 0.10)');
    sheen.addColorStop(1, 'rgba(255, 240, 200, 0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, PITCH.width, PITCH.height);
  }
  // The ground's own wordmark, painted on the grass across the centre
  // the way broadcast grounds carry theirs — laid down before the wear
  // passes below, so speckle, scuffs and the worn centre patch all chew
  // at it like a season of boots. A darker twin offset gives the paint
  // its thickness; the letters themselves stay a whisper over the green.
  g.font = '900 56px sans-serif';
  try { g.letterSpacing = '7px'; } catch { /* older canvas: spacing is a garnish */ }
  g.textAlign = 'center';
  g.fillStyle = 'rgba(18, 38, 14, 0.20)';
  g.fillText('MONSOON DERBY', PITCH.width / 2, PITCH.height / 2 + 22);
  g.fillStyle = 'rgba(240, 244, 222, 0.15)';
  g.fillText('MONSOON DERBY', PITCH.width / 2, PITCH.height / 2 + 19);
  g.textAlign = 'left';
  try { g.letterSpacing = '0px'; } catch { /* no-op */ }
  // Speckle and worn patches.
  for (let i = 0; i < 2600; i += 1) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,220,0.045)';
    g.fillRect(rng.range(0, PITCH.width), rng.range(0, PITCH.height), 2.2, 2.2);
  }
  for (const [wx, wy, wr] of [[500, 276, 90], [88, 276, 60], [912, 276, 60], [300, 120, 44], [700, 440, 48]]) {
    const worn = g.createRadialGradient(wx, wy, 4, wx, wy, wr);
    worn.addColorStop(0, 'rgba(122, 96, 52, 0.20)');
    worn.addColorStop(1, 'rgba(122, 96, 52, 0)');
    g.fillStyle = worn;
    g.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
  }
  // Scuffs: boot-worn scars where boots strike and slide — the centre
  // spot, both penalty spots and both goalmouths carry the match's traffic.
  const scuff = createRandom(90210);
  for (const [sx, sy, sr, n] of [[500, 276, 30, 26], [86, 276, 20, 18], [914, 276, 20, 18], [40, 276, 30, 14], [960, 276, 30, 14]]) {
    for (let i = 0; i < n; i += 1) {
      const a = scuff.range(0, Math.PI * 2);
      const d = scuff.range(0, sr);
      const x = sx + Math.cos(a) * d;
      const y = sy + Math.sin(a) * d * 0.6;
      const len = scuff.range(4, 11);
      const dir = scuff.range(0, Math.PI);
      g.strokeStyle = scuff.chance(0.72) ? 'rgba(62, 48, 28, 0.28)' : 'rgba(232, 226, 192, 0.13)';
      g.lineWidth = scuff.range(0.8, 1.7);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len * 0.5);
      g.stroke();
    }
  }
  // Puddle glints: the rain has only just stopped.
  for (const [px, py, pw] of [[210, 408, 52], [618, 132, 40], [842, 452, 58], [392, 210, 30], [730, 330, 34]]) {
    g.fillStyle = 'rgba(190, 220, 235, 0.16)';
    g.beginPath();
    g.ellipse(px, py, pw, pw * 0.32, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 244, 214, 0.20)';
    g.beginPath();
    g.ellipse(px - pw * 0.2, py - 2, pw * 0.4, pw * 0.1, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Markings, slightly weathered white.
  g.strokeStyle = 'rgba(248, 246, 238, 0.92)';
  g.fillStyle = 'rgba(248, 246, 238, 0.92)';
  g.lineWidth = PITCH.lineWidth;
  g.strokeRect(0, 0, PITCH.width, PITCH.height);
  const midY = PITCH.height / 2;
  g.beginPath();
  g.moveTo(PITCH.width / 2, 0);
  g.lineTo(PITCH.width / 2, PITCH.height);
  g.stroke();
  g.beginPath();
  g.arc(PITCH.width / 2, midY, PITCH.circleRadius, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(PITCH.width / 2, midY, 3.4, 0, Math.PI * 2);
  g.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    g.strokeRect(Math.min(gx, gx + dir * PITCH.boxDepth), midY - PITCH.boxHeight / 2, PITCH.boxDepth, PITCH.boxHeight);
    g.strokeRect(Math.min(gx, gx + dir * PITCH.sixDepth), midY - PITCH.sixHeight / 2, PITCH.sixDepth, PITCH.sixHeight);
    g.beginPath();
    g.arc(gx + dir * PITCH.spotDistance, midY, 3.2, 0, Math.PI * 2);
    g.fill();
    g.beginPath(); // penalty arc
    g.arc(gx + dir * PITCH.spotDistance, midY, 52, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    g.stroke();
  }
  for (const [cx, cy, a0] of [[0, 0, 0], [PITCH.width, 0, Math.PI / 2], [0, PITCH.height, -Math.PI / 2], [PITCH.width, PITCH.height, Math.PI]]) {
    g.beginPath();
    g.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    g.stroke();
  }
  return c;
}

/**
 * The scoreboard ticker's line: the latest thing the match has done, in
 * the chrome's own factual voice — the goal while it is celebrated, the
 * last goal while play runs on, the break and the whistle by their names.
 * A pure read of the match state, so a staged frame ticks the same line
 * every time.
 */
function tickerText(state) {
  const score = `${TEAMS[CORAL].short} ${state.score[CORAL]} — ${state.score[VALE]} ${TEAMS[VALE].short}`;
  const last = state.scorers[state.scorers.length - 1];
  if (state.phase === PHASE_GOAL && state.lastScorer) {
    return `GOAL — ${state.lastScorer.name} ${last ? last.minute : 0}' · ${score}`;
  }
  if (state.phase === PHASE_HALFTIME) return `HALF TIME — ${score}`;
  if (state.phase === PHASE_FULLTIME) {
    if (state.score[CORAL] === state.score[VALE]) return `FULL TIME — DRAW · ${score}`;
    const winner = TEAMS[state.score[CORAL] > state.score[VALE] ? CORAL : VALE].name;
    return `FULL TIME — ${winner} WIN · ${score}`;
  }
  if (last) return `LATEST GOAL — ${last.name} ${last.minute}'`;
  if (state.phase === PHASE_TITLE) return `${TEAMS[CORAL].name} vs ${TEAMS[VALE].name} — AT MONSOON PARK`;
  return `${state.half === 1 ? '1ST HALF' : '2ND HALF'} — NO GOALS YET`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const backdrop = paintBackdrop();
  const crowdTile = paintCrowdTile();
  const pitch = paintPitch();
  // Per-player stride state, kept here in the render layer: how far each
  // figure has run (its leg phase) and which way it last committed to face.
  const anim = new Map();
  // Per-player looks, dealt once from the appearance deck.
  const looks = new Map();
  function lookFor(p) {
    let look = looks.get(p);
    if (!look) {
      look = appearanceFor(p);
      looks.set(p, look);
    }
    return look;
  }

  function animFor(p, x, y) {
    let a = anim.get(p);
    if (!a) {
      a = { px: x, py: y, phase: p.index * 1.37, flip: p.team === 0 ? 1 : -1, topY: 0 };
      anim.set(p, a);
    }
    const moved = Math.hypot(x - a.px, y - a.py);
    a.phase += moved * 0.052;
    a.px = x;
    a.py = y;
    if (p.faceX > 0.25) a.flip = 1;
    else if (p.faceX < -0.25) a.flip = -1;
    return a;
  }

  // ---- Wet-pitch life: splash droplets and a bonus confetti burst -------
  // Render-side particles only: they read the world's state and never feed
  // back into it. They advance strictly by simulated time — a frame drawn
  // twice from the same state (the screenshot staging does exactly that)
  // spawns nothing and moves nothing, so staged frames stay identical.
  const fx = [];
  const fxRng = createRandom(20261208);
  const splashCd = new Map();
  let lastFxTime = null;
  let prevOwner; // undefined until the first advancing frame records it
  let prevPhase = null;

  function spawnDroplets(x, y, n, power) {
    if (fx.length > 260) return;
    for (let i = 0; i < n; i += 1) {
      const ang = fxRng.range(0, Math.PI * 2);
      const sp = power * fxRng.range(0.4, 1.1);
      fx.push({
        kind: 'drop',
        x: x + fxRng.range(-4, 4),
        y: y + fxRng.range(-3, 3),
        z: 1,
        vx: Math.cos(ang) * sp * 0.7,
        vy: Math.sin(ang) * sp * 0.45,
        vz: fxRng.range(60, 150),
        life: fxRng.range(0.28, 0.5),
        size: fxRng.range(1.2, 2.4),
      });
    }
  }

  function spawnBonusConfetti(state) {
    const team = state.lastScorer.team;
    const goalX = state.attackDir[team] > 0 ? PITCH.x + PITCH.width : PITCH.x;
    for (let i = 0; i < 44; i += 1) {
      fx.push({
        kind: 'confetti',
        x: goalX + fxRng.range(-26, 26),
        y: PITCH.y + fxRng.range(0, PITCH.height),
        vx: fxRng.range(-26, 26),
        vy: fxRng.range(-90, -20),
        rot: fxRng.range(0, Math.PI * 2),
        vr: fxRng.range(-6, 6),
        colour: CONFETTI_COLOURS[fxRng.int(0, CONFETTI_COLOURS.length - 1)],
        life: fxRng.range(2.0, 3.3),
        seed: fxRng.range(0, Math.PI * 2),
      });
    }
  }

  function updateFx(state, dt) {
    const ball = state.ball;
    // A ball skidding low through a puddle throws spray off the grass.
    const bSpeed = Math.hypot(ball.vx, ball.vy);
    if (!ball.owner && ball.z < 7 && bSpeed > 150 && insidePuddle(ball.x, ball.y)) {
      spawnDroplets(ball.x, ball.y, 2, 60);
    }
    // Sprinting feet crossing a puddle kick droplets up.
    for (const team of [CORAL, VALE]) {
      for (const p of state.squads[team]) {
        const cd = (splashCd.get(p) || 0) - dt;
        splashCd.set(p, cd);
        if (cd <= 0 && Math.hypot(p.vx, p.vy) > 205 && insidePuddle(p.x, p.y)) {
          spawnDroplets(p.x, p.y, 3, 46);
          splashCd.set(p, 0.16);
        }
      }
    }
    // A steal — possession ripped straight from one side to the other —
    // and a keeper's save both land hard enough to spray.
    const owner = ball.owner;
    if (prevOwner && owner && owner !== prevOwner && owner.team !== prevOwner.team) {
      spawnDroplets(ball.x, ball.y, 8, 95);
    }
    prevOwner = owner;
    for (const ev of state.events) {
      if (ev.type === 'save') spawnDroplets(ball.x, ball.y, 6, 80);
    }
    // A goal earns a second, longer confetti burst from the render layer,
    // so the celebration is still raining colour at the whistle of it.
    if (prevPhase !== null && prevPhase !== PHASE_GOAL && state.phase === PHASE_GOAL && state.lastScorer) {
      spawnBonusConfetti(state);
    }
    prevPhase = state.phase;

    for (const q of fx) {
      q.life -= dt;
      if (q.kind === 'drop') {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        q.vz -= 920 * dt;
        if (q.z < 0) {
          q.z = 0;
          q.vz = 0;
          q.life = Math.min(q.life, 0.05);
        }
      } else {
        q.x += (q.vx + Math.sin(state.time * 5 + q.seed) * 14) * dt;
        q.y += q.vy * dt;
        q.vy += 130 * dt;
        q.rot += q.vr * dt;
      }
    }
    for (let i = fx.length - 1; i >= 0; i -= 1) {
      if (fx[i].life <= 0) fx.splice(i, 1);
    }
  }

  function drawFx(state) {
    for (const q of fx) {
      const gp = project(q.x, q.y);
      if (q.kind === 'drop') {
        const lift = q.z * 1.45 * gp.s;
        ctx.strokeStyle = `rgba(198, 226, 242, ${Math.min(0.85, q.life * 2.4)})`;
        ctx.lineWidth = Math.max(0.7, q.size * gp.s);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gp.x, gp.y - lift);
        ctx.lineTo(gp.x - q.vx * 0.02 * gp.s, gp.y - lift - q.vz * 0.02 * gp.s);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(gp.x, gp.y);
        ctx.rotate(q.rot);
        ctx.fillStyle = q.colour;
        ctx.globalAlpha = Math.min(1, q.life * 1.2);
        ctx.fillRect(-3 * gp.s, -2 * gp.s, 6 * gp.s, 4 * gp.s);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Celebration convergence, as a pure render offset: while a goal is
   * celebrated, the scorer's outfield teammates drift toward him — the
   * further into the beat, the tighter the mob. The world never moves;
   * positions, shadows and stride all read the same offset, and because
   * the offset is a pure function of the phase clock, a staged goal frame
   * is the same frame every time.
   */
  function goalOffsets(state) {
    if (state.phase !== PHASE_GOAL || !state.lastScorer) return null;
    const team = state.lastScorer.team;
    const scorer = state.squads[team].find((q) => q.name === state.lastScorer.name);
    if (!scorer) return null;
    const t = Math.min(1, state.phaseTime / 1.7);
    const ease = t * t * (3 - 2 * t);
    const map = new Map();
    for (const p of state.squads[team]) {
      if (p === scorer || p.role === 'GK') continue;
      let ox = (scorer.x - p.x) * 0.52 * ease;
      let oy = (scorer.y - p.y) * 0.52 * ease;
      const len = Math.hypot(ox, oy);
      if (len > 130) {
        ox *= 130 / len;
        oy *= 130 / len;
      }
      if (len > 1) map.set(p, { x: p.x + ox, y: p.y + oy });
    }
    return map;
  }

  /** Lay the world-space grass through the camera: strips, far to near. */
  function drawPitchSurface() {
    const STRIPS = 56;
    for (let i = 0; i < STRIPS; i += 1) {
      const v0 = i / STRIPS;
      const v1 = (i + 1) / STRIPS;
      const d0 = depthAt(v0);
      const d1 = depthAt(v1);
      const wy = PITCH.y + ((v0 + v1) / 2) * PITCH.height;
      const xl = project(PITCH.x, wy).x;
      const xr = project(PITCH.x + PITCH.width, wy).x;
      ctx.drawImage(pitch, 0, v0 * PITCH.height, PITCH.width, (v1 - v0) * PITCH.height,
        xl, d0.y, xr - xl, d1.y - d0.y + 1);
    }
    // The far side falls off into dusk; two floodlight pools warm the grass.
    const shade = ctx.createLinearGradient(0, FAR_Y, 0, FAR_Y + 110);
    shade.addColorStop(0, 'rgba(24, 12, 30, 0.20)');
    shade.addColorStop(1, 'rgba(24, 12, 30, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, FAR_Y, VIEW.width, 110);
    for (const [lx, ly] of [[390, 610], [890, 610]]) {
      const pool = ctx.createRadialGradient(lx, ly, 20, lx, ly, 310);
      pool.addColorStop(0, 'rgba(255, 224, 160, 0.07)');
      pool.addColorStop(1, 'rgba(255, 224, 160, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(lx - 310, ly - 310, 620, 620);
    }
  }

  /**
   * One figure's wet-pitch ghost: a simplified silhouette flipped under
   * its feet and squashed by the projection — legs, shirt, head in flat
   * colours at a whisper of alpha. No stride state is read or advanced;
   * the ghost is a pure function of where the figure stands.
   */
  function drawGhost(x, y, s, flip, kit, skin) {
    ctx.save();
    ctx.translate(x, y + 2.5);
    ctx.scale(1, -0.55);
    ctx.beginPath();
    ctx.moveTo(-8.6 * s, -23 * s);
    ctx.lineTo(-11 * s, -42 * s);
    ctx.quadraticCurveTo(0, -46.5 * s, 11 * s, -42 * s);
    ctx.lineTo(8.6 * s, -23 * s);
    ctx.quadraticCurveTo(0, -21 * s, -8.6 * s, -23 * s);
    ctx.closePath();
    ctx.fillStyle = kit;
    ctx.fill();
    limb(ctx, -2 * s, -24 * s, -5 * s, -1 * s, 6.4 * s, kit);
    limb(ctx, 2 * s, -24 * s, 5 * s, -1 * s, 6.4 * s, kit);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(flip * 1.2 * s, -50 * s, 6.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * The just-rained look: every figure and the loose ball throw a faint
   * mirrored ghost onto the wet sheen, and the floodlights smear down
   * the grass at the corners. All of it lives on the ground plane —
   * clipped to the pitch trapezoid, under the shadows and the bodies —
   * and a ghost standing in a puddle shines twice as strong.
   */
  function drawReflections(state, eff) {
    ctx.save();
    const tl = project(PITCH.x, PITCH.y);
    const tr = project(PITCH.x + PITCH.width, PITCH.y);
    const br = project(PITCH.x + PITCH.width, PITCH.y + PITCH.height);
    const bl = project(PITCH.x, PITCH.y + PITCH.height);
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.clip();
    // Floodlight smears at the two far corners and the near left.
    for (const [wx, wy, len] of [[PITCH.x + 90, PITCH.y + 30, 120], [PITCH.x + PITCH.width - 90, PITCH.y + 30, 120], [PITCH.x + 120, PITCH.y + PITCH.height - 40, 70]]) {
      const gp = project(wx, wy);
      const smear = ctx.createLinearGradient(0, gp.y, 0, gp.y + len * gp.s);
      smear.addColorStop(0, 'rgba(255, 232, 175, 0.10)');
      smear.addColorStop(1, 'rgba(255, 232, 175, 0)');
      ctx.fillStyle = smear;
      ctx.fillRect(gp.x - 15 * gp.s, gp.y, 30 * gp.s, len * gp.s);
    }
    for (const team of [CORAL, VALE]) {
      for (const p of state.squads[team]) {
        const e = eff && eff.get(p);
        const wx = e ? e.x : p.x;
        const wy = e ? e.y : p.y;
        const pos = project(wx, wy);
        const a = anim.get(p);
        const keeper = p.role === 'GK';
        const kit = keeper ? KEEPER_KITS[p.team] : TEAMS[p.team].kit;
        ctx.globalAlpha = insidePuddle(wx, wy) ? 0.30 : 0.17;
        drawGhost(pos.x, pos.y, pos.s * 1.35, a ? a.flip : p.team === 0 ? 1 : -1, kit, lookFor(p).skin);
      }
    }
    // The ball's own smear, fading as it climbs away from the grass.
    const ball = state.ball;
    if (!ball.owner) {
      const gp = project(ball.x, ball.y);
      ctx.globalAlpha = Math.max(0, 0.2 - ball.z * 0.0022);
      ctx.fillStyle = '#f7f4ec';
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y + 6 * gp.s, 8 * gp.s, 3.2 * gp.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /**
   * The puddle glints breathe in live play: a slow shimmer rolling over
   * each painted puddle, a pure function of the match clock — frozen, like
   * everything else, in a staged frame.
   */
  function drawPuddleShimmer(state) {
    PUDDLES.forEach((p, i) => {
      const c = project(p.x, p.y);
      const east = project(p.x + p.rx, p.y);
      const alpha = 0.05 + 0.028 * Math.sin(state.time * 2.1 + i * 1.37);
      ctx.fillStyle = `rgba(235, 246, 252, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, Math.max(2, east.x - c.x), Math.max(1, (east.x - c.x) * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /**
   * Corner flags in the derby's own colours — coral and teal alternating
   * — on cream poles. The cloth flutters with the match clock (a staged
   * frame catches it mid-flutter, the same flutter every time); the far
   * pair is drawn before the bodies, the near pair after, so each flag
   * stands in its own depth.
   */
  function drawCornerFlags(state, near) {
    const corners = [
      { x: PITCH.x, y: PITCH.y, colour: TEAMS[CORAL].kit },
      { x: PITCH.x + PITCH.width, y: PITCH.y, colour: TEAMS[VALE].trim },
      { x: PITCH.x, y: PITCH.y + PITCH.height, colour: TEAMS[VALE].trim },
      { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height, colour: TEAMS[CORAL].kit },
    ];
    corners.forEach((c, i) => {
      const isNear = c.y > PITCH.y + PITCH.height / 2;
      if (isNear !== near) return;
      const pos = project(c.x, c.y);
      const s = pos.s;
      const h = 36 * s;
      const flutter = Math.sin(state.time * 6.1 + i * 1.7) * 2.2 * s;
      const flutter2 = Math.sin(state.time * 6.1 + i * 1.7 + 0.9) * 1.4 * s;
      ctx.strokeStyle = '#f6f3ea';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pos.x, pos.y - h);
      ctx.stroke();
      ctx.fillStyle = c.colour;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - h);
      ctx.quadraticCurveTo(pos.x + 8 * s, pos.y - h + 2.4 * s + flutter2, pos.x + 15 * s, pos.y - h + 4.6 * s + flutter);
      ctx.quadraticCurveTo(pos.x + 8 * s, pos.y - h + 7 * s + flutter2, pos.x, pos.y - h + 9.4 * s);
      ctx.closePath();
      ctx.fill();
    });
  }

  /**
   * Floodlight haze: the towers' beams made visible by the damp air —
   * soft additive cones falling from each head onto the far corners of
   * the pitch, drawn over the grass but behind the players.
   */
  function drawLightCones() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [hx, spread] of [[70, 300], [1210, -300]]) {
      const grad = ctx.createLinearGradient(0, 86, 0, 560);
      grad.addColorStop(0, 'rgba(255, 228, 165, 0.075)');
      grad.addColorStop(1, 'rgba(255, 228, 165, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hx - 13, 92);
      ctx.lineTo(hx + 13, 92);
      ctx.lineTo(hx + spread + 120, 560);
      ctx.lineTo(hx + spread - 120, 560);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Drifting mist over the far side, in two depths: a back layer the far
   * players stand in front of, and one faint wisp in front of everything
   * but the chrome. Each sheet's drift is a slow sine of the match clock,
   * so live play breathes and a staged frame holds its breath.
   */
  function drawMist(state, front) {
    const sheets = front
      ? [{ y: FAR_Y + 128, w: 620, h: 44, a: 0.038, sp: 0.07, ph: 2.4 }]
      : [
        { y: FAR_Y + 6, w: 700, h: 52, a: 0.075, sp: 0.1, ph: 0 },
        { y: FAR_Y + 42, w: 520, h: 40, a: 0.06, sp: 0.13, ph: 1.6 },
        { y: FAR_Y - 14, w: 860, h: 58, a: 0.05, sp: 0.08, ph: 3.4 },
      ];
    for (const sh of sheets) {
      const cx = VIEW.width / 2 + Math.sin(state.time * sh.sp + sh.ph) * 90;
      const mist = ctx.createRadialGradient(cx, sh.y, 10, cx, sh.y, sh.w / 2);
      mist.addColorStop(0, `rgba(214, 226, 238, ${sh.a})`);
      mist.addColorStop(1, 'rgba(214, 226, 238, 0)');
      ctx.save();
      ctx.translate(cx, sh.y);
      ctx.scale(1, sh.h / (sh.w / 2));
      ctx.translate(-cx, -sh.y);
      ctx.fillStyle = mist;
      ctx.fillRect(cx - sh.w / 2, sh.y - sh.h, sh.w, sh.h * 2);
      ctx.restore();
    }
  }

  /**
   * The far stand's crowd, bouncing with the match's excitement. The tile
   * is laid in vertical segments so that, while a goal is celebrated, a
   * wave can roll along the stand — each segment riding the crest as it
   * passes. With no wave running the segments reproduce the plain tiled
   * crowd exactly.
   */
  function drawCrowd(state) {
    const goalBeat = state.phase === PHASE_GOAL ? 1 : 0;
    const amp = 0.4 + state.excitement * 1.7 + goalBeat * 2.6;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 229, VIEW.width, 103);
    ctx.clip();
    const SEG = 92;
    for (let row = 0; row < 8; row += 1) {
      const bounce = Math.sin(state.time * 3.1 + row * 0.85) * amp * (0.45 + row * 0.08);
      const baseDy = 230 + row * 13 + bounce;
      const off = (row * 37) % 288;
      for (let sx = 0; sx < VIEW.width; sx += SEG) {
        const crest = Math.max(0, Math.sin(sx * 0.0105 - state.time * 6.2 + row * 0.55));
        const dy = baseDy - goalBeat * 6.5 * crest * crest;
        let remaining = Math.min(SEG, VIEW.width - sx);
        let dx = sx;
        let srcX = (sx + off) % 288;
        while (remaining > 0) {
          const w = Math.min(remaining, 288 - srcX);
          ctx.drawImage(crowdTile, srcX, 0, w, 96, dx, dy - 26, w, 96);
          dx += w;
          srcX = 0;
          remaining -= w;
        }
      }
    }
    ctx.restore();

    // Cloth banners hung over the stand's lower rows — the home end's
    // colours and words, the derby's other name for itself. The cloth
    // sags between its ties and stirs a little with the match clock.
    drawBanner(state, 452, 296, 376, 34, 'CORAL TILL I DIE', TEAMS[CORAL].kit, 0);
    drawBanner(state, 972, 300, 238, 27, 'DERBY DAY', TEAMS[VALE].trim, 1.9);
  }

  /** One hung cloth banner: sagging top edge, striped ends, painted words. */
  function drawBanner(state, x, y, w, h, text, stripe, phase) {
    const sway = Math.sin(state.time * 1.25 + phase) * 0.005;
    const sag = h * 0.16;
    ctx.save();
    ctx.translate(x + w / 2, y);
    ctx.rotate(sway);
    ctx.translate(-w / 2, 0);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w / 2, sag, w, 0);
    ctx.lineTo(w, h - sag * 0.4);
    ctx.quadraticCurveTo(w / 2, h + sag * 0.6, 0, h - sag * 0.4);
    ctx.closePath();
    ctx.fillStyle = CHROME.cream;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 0, 13, h + sag);
    ctx.fillRect(w - 13, 0, 13, h + sag);
    ctx.fillStyle = 'rgba(46, 33, 24, 0.16)';
    ctx.fillRect(0, h - 4, w, 4);
    ctx.restore();
    ctx.strokeStyle = CHROME.bronze;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = CHROME.ink;
    ctx.font = `800 ${Math.round(h * 0.52)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, h * 0.78 + sag * 0.3);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  /** The projected corners of one goal: line posts, crossbar tops, net back. */
  function goalGeometry(state, side) {
    const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const out = side === 0 ? -1 : 1;
    const half = PITCH.goalHeight / 2;
    const farBase = project(lineX, GOAL_Y - half);
    const nearBase = project(lineX, GOAL_Y + half);
    const backX = lineX + out * PITCH.goalDepth;
    const farBack = project(backX, GOAL_Y - half);
    const nearBack = project(backX, GOAL_Y + half);
    const rip = state.netRipple > 0 ? Math.sin(state.time * 42) * 2.4 * state.netRipple : 0;
    const top = (b, h) => ({ x: b.x, y: b.y - h * b.s });
    return {
      farBase,
      nearBase,
      farTop: top(farBase, 80),
      nearTop: top(nearBase, 80),
      farBackTop: { x: farBack.x + rip, y: farBack.y - 58 * farBack.s },
      nearBackTop: { x: nearBack.x + rip, y: nearBack.y - 58 * nearBack.s },
      farBackBase: { x: farBack.x + rip, y: farBack.y },
      nearBackBase: { x: nearBack.x + rip, y: nearBack.y },
    };
  }

  /**
   * The goal's netting — back plane, sloped top, near side sheet. Drawn
   * AFTER the bodies: the mesh hangs behind the line, so a player who has
   * followed the ball in is seen through it, never painted over it.
   */
  function drawGoalNet(state, side) {
    const { farTop, nearTop, farBackTop, nearBackTop, farBackBase, nearBackBase } = goalGeometry(state, side);
    ctx.strokeStyle = 'rgba(240, 240, 235, 0.38)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(245, 245, 240, 0.06)';
    ctx.beginPath();
    ctx.moveTo(nearBackBase.x, nearBackBase.y);
    ctx.lineTo(farBackBase.x, farBackBase.y);
    ctx.lineTo(farBackTop.x, farBackTop.y);
    ctx.lineTo(nearBackTop.x, nearBackTop.y);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i <= 4; i += 1) {
      const t = i / 4;
      const bx = nearBackBase.x + (farBackBase.x - nearBackBase.x) * t;
      const by = nearBackBase.y + (farBackBase.y - nearBackBase.y) * t;
      const txp = nearBackTop.x + (farBackTop.x - nearBackTop.x) * t;
      const typ = nearBackTop.y + (farBackTop.y - nearBackTop.y) * t;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(txp, typ);
      ctx.stroke();
      const mx = nearTop.x + (farTop.x - nearTop.x) * t;
      const my = nearTop.y + (farTop.y - nearTop.y) * t;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(txp, typ);
      ctx.stroke();
    }
    for (let j = 1; j <= 3; j += 1) {
      const t = j / 4;
      ctx.beginPath();
      ctx.moveTo(nearBackBase.x + (nearBackTop.x - nearBackBase.x) * t, nearBackBase.y + (nearBackTop.y - nearBackBase.y) * t);
      ctx.lineTo(farBackBase.x + (farBackTop.x - farBackBase.x) * t, farBackBase.y + (farBackTop.y - farBackBase.y) * t);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(nearTop.x, nearTop.y);
    ctx.lineTo(nearBackTop.x, nearBackTop.y);
    ctx.lineTo(nearBackBase.x, nearBackBase.y);
    ctx.stroke();
  }

  /**
   * One goal's frame in profile: back posts thin behind, then far post,
   * crossbar slanting down to the near post, near post. Drawn before the
   * bodies, so anyone standing in the mouth plays in front of the woodwork.
   */
  function drawGoalFrame(state, side) {
    const { farBase, nearBase, farTop, nearTop, farBackTop, nearBackTop, farBackBase, nearBackBase } = goalGeometry(state, side);
    ctx.strokeStyle = 'rgba(244, 241, 230, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(farBackBase.x, farBackBase.y);
    ctx.lineTo(farBackTop.x, farBackTop.y);
    ctx.moveTo(nearBackBase.x, nearBackBase.y);
    ctx.lineTo(nearBackTop.x, nearBackTop.y);
    ctx.stroke();
    ctx.strokeStyle = '#f6f3ea';
    ctx.lineWidth = 3.4 * ((farBase.s + nearBase.s) / 2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(farBase.x, farBase.y);
    ctx.lineTo(farTop.x, farTop.y);
    ctx.lineTo(nearTop.x, nearTop.y);
    ctx.lineTo(nearBase.x, nearBase.y);
    ctx.stroke();
  }

  /** Ground shadows for every figure, before any body is drawn. */
  function drawShadows(state, eff) {
    ctx.fillStyle = 'rgba(10, 20, 8, 0.30)';
    for (const team of [CORAL, VALE]) {
      for (const p of state.squads[team]) {
        const e = eff && eff.get(p);
        const pos = project(e ? e.x : p.x, e ? e.y : p.y);
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 2, 15.5 * pos.s, 5.4 * pos.s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * The ball's ground shadow — drawn in the depth order, right under the
   * ball itself, so a nearer player's boots paint over it and a farther
   * player's never hide beneath it: the shadow belongs to the ball's depth.
   */
  function drawBallShadow(state) {
    const ball = state.ball;
    const g = project(ball.x, ball.y);
    ctx.fillStyle = `rgba(10, 20, 8, ${Math.max(0.1, 0.34 - ball.z * 0.0022)})`;
    ctx.beginPath();
    const rx = 11 * g.s * (1 - Math.min(0.35, ball.z * 0.0028));
    ctx.ellipse(g.x, g.y + 3, rx, rx * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * An upright figure in local space: feet at (0, 0), head at about
   * (0, -56·s). Far leg and far arm behind the shirt, near ones in front;
   * legs swing with the stride phase, arms counter-swing, and the whole
   * figure leans and flips with its facing.
   */
  function drawBody(o) {
    const { s, flip, run, phase } = o;
    const vert = o.vert || 0; // 0 = running across the screen, 1 = toward/away
    const far = o.far || 0; // 0 = near touchline, 1 = far touchline
    const hipY = -24 * s;
    const sw = Math.sin(phase) * 10 * run;
    const liftA = Math.max(0, Math.cos(phase)) * 5 * run;
    const liftB = Math.max(0, Math.cos(phase + Math.PI)) * 5 * run;
    // A lateral stride swings the feet wide along x; a toward/away stride
    // scissors them in place — feet near the centre line, lifts taller —
    // and the two blend by the run's dominant axis, so turns never pop.
    const footA = {
      x: (sw * (1 - vert) + Math.sin(phase) * 2.4 * run * vert) * s,
      y: -liftA * (1 + 0.8 * vert) * s,
    };
    const footB = {
      x: (-sw * (1 - vert) + Math.sin(phase + Math.PI) * 2.4 * run * vert) * s,
      y: -liftB * (1 + 0.8 * vert) * s,
    };
    if (o.feetSplit) {
      footA.x = 3 * s;
      footA.y = 0;
      footB.x = -4 * s;
      footB.y = -2 * s;
    }
    const shoulderN = { x: flip * 10 * s, y: -41 * s };
    const shoulderF = { x: -flip * 10 * s, y: -41 * s };
    let handN;
    let handF;
    if (o.armsUp) {
      handN = { x: flip * 13.5 * s, y: -56 * s };
      handF = { x: -flip * 11.5 * s, y: -54 * s };
    } else {
      const armSwing = 6.5 * run * (1 - 0.45 * vert);
      handN = { x: flip * 10 * s + Math.sin(phase + Math.PI) * armSwing * s, y: -25 * s };
      handF = { x: -flip * 10 * s + Math.sin(phase) * armSwing * s, y: -25 * s };
    }
    const leg = (foot, sock) => {
      limb(ctx, 0, hipY, foot.x, foot.y, 6.6 * s, o.skin);
      const sockTop = { x: foot.x * 0.45, y: hipY + (foot.y - hipY) * 0.55 };
      limb(ctx, sockTop.x, sockTop.y, foot.x, foot.y, 7 * s, sock);
      // The sock's trim band, a stripe of the shirt's contrast at its top.
      const bandA = { x: sockTop.x + (foot.x - sockTop.x) * 0.04, y: sockTop.y + (foot.y - sockTop.y) * 0.04 };
      const bandB = { x: sockTop.x + (foot.x - sockTop.x) * 0.3, y: sockTop.y + (foot.y - sockTop.y) * 0.3 };
      limb(ctx, bandA.x, bandA.y, bandB.x, bandB.y, 7.2 * s, o.trim);
      ctx.fillStyle = '#241d18';
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y - 0.5 * s, 5.4 * s, 2.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const arm = (shoulder, hand, isNear) => {
      const midX = shoulder.x + (hand.x - shoulder.x) * 0.42;
      const midY = shoulder.y + (hand.y - shoulder.y) * 0.42;
      limb(ctx, shoulder.x, shoulder.y, midX, midY, 6.4 * s, o.kit);
      // The captain's band rides the near sleeve, in the other side's colour.
      if (o.captain && isNear) {
        const bx = shoulder.x + (midX - shoulder.x) * 0.45;
        const by = shoulder.y + (midY - shoulder.y) * 0.45;
        const dx = midX - shoulder.x;
        const dy = midY - shoulder.y;
        const dl = Math.hypot(dx, dy) || 1;
        limb(ctx, bx - (dx / dl) * 2.6 * s, by - (dy / dl) * 2.6 * s,
          bx + (dx / dl) * 2.6 * s, by + (dy / dl) * 2.6 * s, 7 * s, o.armband);
      }
      limb(ctx, midX, midY, hand.x, hand.y, 5.2 * s, o.skin);
      if (o.keeper) {
        // Neon gloves, big enough to read as a keeper's reach.
        ctx.fillStyle = KEEPER_GLOVE;
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 3.7 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 26, 10, 0.55)';
        ctx.lineWidth = 0.9 * s;
        ctx.stroke();
      }
    };

    leg(footB, o.kitDark);
    arm(shoulderF, handF, false);
    // Torso: the shirt, its trailing shade, the trim stripe, a rim of light.
    ctx.beginPath();
    ctx.moveTo(-8.6 * s, -23 * s);
    ctx.lineTo(-11 * s, -42 * s);
    ctx.quadraticCurveTo(0, -46.5 * s, 11 * s, -42 * s);
    ctx.lineTo(8.6 * s, -23 * s);
    ctx.quadraticCurveTo(0, -21 * s, -8.6 * s, -23 * s);
    ctx.closePath();
    ctx.fillStyle = o.kit;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = o.kitDark;
    ctx.fillRect(flip > 0 ? -13 * s : 0, -47 * s, 13 * s, 26 * s);
    ctx.globalAlpha = 1;
    ctx.fillStyle = o.trim;
    ctx.fillRect(flip * 5.4 * s - 1.5 * s, -42 * s, 3 * s, 17 * s);
    ctx.restore();
    // A dark outline that thickens with distance, so a far figure's kit
    // stays unmistakable long after its trim has vanished.
    ctx.beginPath();
    ctx.moveTo(-8.6 * s, -23 * s);
    ctx.lineTo(-11 * s, -42 * s);
    ctx.quadraticCurveTo(0, -46.5 * s, 11 * s, -42 * s);
    ctx.lineTo(8.6 * s, -23 * s);
    ctx.quadraticCurveTo(0, -21 * s, -8.6 * s, -23 * s);
    ctx.closePath();
    ctx.strokeStyle = `rgba(22, 12, 8, ${0.16 + 0.5 * far})`;
    ctx.lineWidth = (1.1 + 1.6 * far) * s;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 240, 200, ${0.5 + 0.4 * far})`;
    ctx.lineWidth = (1.8 + 0.9 * far) * s;
    ctx.beginPath();
    ctx.moveTo(-9.5 * s, -43 * s);
    ctx.quadraticCurveTo(0, -46.8 * s, 10 * s, -43.5 * s);
    ctx.stroke();
    // The shirt number, worn on the chest — painted only where the
    // figure is big enough for a digit to survive.
    if (o.number && s >= 0.72) {
      ctx.fillStyle = o.numberColour;
      ctx.font = `800 ${Math.round(10.5 * s)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(o.number), flip * 1.5 * s, -29.5 * s);
      ctx.textAlign = 'left';
    }
    // Shorts over the hip joints.
    ctx.fillStyle = o.kitDark;
    rr(ctx, -9.8 * s, -27.5 * s, 19.6 * s, 10 * s, 3 * s);
    ctx.fill();
    leg(footA, o.kit);
    arm(shoulderN, handN, true);
    // Head and hair — his own cut, dealt by the appearance deck: a plain
    // cap, a flat top, a quiff swept toward his facing, curls, or a shaved
    // head that catches the floodlight.
    const hx = flip * 1.2 * s;
    const hy = -50 * s;
    const hr = 7 * s * (o.headR || 1);
    ctx.fillStyle = o.skin;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.hairColour;
    if (o.hairStyle === 1) {
      // Flat top: a level slab with short sides.
      ctx.fillRect(hx - hr * 0.92, hy - hr * 1.02, hr * 1.84, hr * 0.52);
      ctx.fillRect(hx - hr * 0.92, hy - hr * 0.6, hr * 0.34, hr * 0.62);
      ctx.fillRect(hx + hr * 0.58, hy - hr * 0.6, hr * 0.34, hr * 0.62);
    } else if (o.hairStyle === 2) {
      // Quiff: the cap plus a swept bump toward the facing side.
      ctx.beginPath();
      ctx.arc(hx - flip * 0.8 * s, hy - 1.8 * s, hr * 0.88, Math.PI * 0.92, Math.PI * 2.08);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + flip * hr * 0.42, hy - hr * 0.92, hr * 0.52, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.hairStyle === 3) {
      // Curls: three bumps along the crown.
      for (const off of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        ctx.arc(hx + off * hr, hy - hr * 0.78, hr * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(hx, hy - hr * 0.55, hr * 0.8, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    } else if (o.hairStyle === 4) {
      // Shaved: no cap at all — a shine line where the light catches.
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.4)';
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.arc(hx, hy, hr * 0.82, Math.PI * 1.15, Math.PI * 1.65);
      ctx.stroke();
    } else {
      // The plain cap the figures have always worn.
      ctx.beginPath();
      ctx.arc(hx - flip * 0.8 * s, hy - 1.8 * s, hr * 0.88, Math.PI * 0.92, Math.PI * 2.08);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(22, 12, 8, ${0.12 + 0.38 * far})`;
    ctx.lineWidth = (1 + 1.3 * far) * s;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawFigure(state, p, e) {
    const wx = e ? e.x : p.x;
    const wy = e ? e.y : p.y;
    const a = animFor(p, wx, wy);
    const team = TEAMS[p.team];
    const keeper = p.role === 'GK';
    const pos = project(wx, wy);
    // How far up the pitch this figure stands (0 near, 1 far): far figures
    // get a touch more size, a bolder outline and a stronger rim, so their
    // kit reads at contact-sheet size.
    const far = Math.max(0, Math.min(1, (1.18 - pos.s) / 0.6));
    // Figures stand larger than the raw pitch scale — a broadcast side view
    // lives or dies on its kits being readable across the frame.
    const s = pos.s * (1.35 + 0.16 * far);
    // The stride's dominant axis: mostly-up/down-screen runs scissor the
    // legs instead of swinging them wide.
    const avx = Math.abs(p.vx);
    const avy = Math.abs(p.vy);
    const dirRatio = avy / (avx + avy + 0.001);
    const vert = Math.max(0, Math.min(1, (dirRatio - 0.45) / 0.35))
      * Math.min(1, Math.hypot(p.vx, p.vy) / 120);
    const look = lookFor(p);
    const o = {
      s,
      flip: a.flip,
      run: Math.min(1, Math.hypot(p.vx, p.vy) / 230),
      phase: a.phase,
      vert,
      far,
      kit: keeper ? KEEPER_KITS[p.team] : team.kit,
      kitDark: keeper ? KEEPER_DARK[p.team] : team.kitDark,
      trim: keeper ? KEEPER_GLOVE : team.trim,
      skin: look.skin,
      hairStyle: look.hairStyle,
      hairColour: look.hairColour,
      headR: look.headR,
      number: keeper ? 1 : look.number,
      numberColour: keeper ? CHROME.cream : p.team === CORAL ? '#fffaea' : '#14524c',
      captain: look.captain,
      armband: ARMBANDS[p.team],
      keeper,
      armsUp: p.celebrate > 0,
      feetSplit: false,
    };
    if (p.diving) {
      // Thrown sideways at the ball: the body rotates toward its facing,
      // arms stretched along it, legs trailing together.
      ctx.save();
      ctx.translate(pos.x + a.flip * 6 * s, pos.y - 8 * s);
      ctx.rotate(a.flip * 1.02);
      o.armsUp = true;
      o.feetSplit = true;
      o.run = 0;
      drawBody(o);
      ctx.restore();
      a.topY = pos.y - 30 * s;
      return;
    }
    const hop = p.celebrate > 0 ? Math.abs(Math.sin(state.time * 9 + p.index * 1.7)) * 7 * s : 0;
    const bob = Math.abs(Math.sin(a.phase)) * 3.2 * o.run * s;
    ctx.save();
    ctx.translate(pos.x, pos.y - hop - bob);
    drawBody(o);
    ctx.restore();
    a.topY = pos.y - hop - bob - 57 * s;
  }

  /**
   * The struck ball's wake: a short streak of fading ghosts trailing a
   * fast or lofted ball, so a rising shot in a still reads as struck, not
   * floating. Each ghost is the ball's own past, rebuilt from its state —
   * position wound back along its velocity, height along its arc under
   * gravity — so the trail is a pure function of the frozen state and a
   * staged frame trails the same way every time.
   */
  function drawBallTrail(state) {
    const ball = state.ball;
    if (ball.owner) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 230 && ball.z < 12) return;
    const strength = Math.min(1, speed / 620 + ball.z / 90);
    const STEPS = 6;
    for (let k = STEPS; k >= 1; k -= 1) {
      const t = k * 0.046;
      const wz = Math.max(0, ball.z - ball.vz * t - 0.5 * BALL.gravity * t * t);
      const gp = project(ball.x - ball.vx * t, ball.y - ball.vy * t);
      const lift = wz * 1.45 * gp.s;
      const r = BALL.radius * 1.2 * gp.s * (1 + wz / 160) * (1 - k / (STEPS + 2));
      ctx.fillStyle = `rgba(247, 244, 236, ${(0.42 * strength * (1 - k / (STEPS + 1))).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y - lift, Math.max(0.8, r), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBallBody(state) {
    drawBallTrail(state);
    const ball = state.ball;
    const g = project(ball.x, ball.y);
    const lift = ball.z * 1.45 * g.s;
    const r = BALL.radius * 1.2 * g.s * (1 + ball.z / 160);
    const bx = g.x;
    const by = g.y - lift;
    ctx.fillStyle = '#f7f4ec';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 40, 46, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#2c2c33';
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.68, by + Math.sin(a) * r * 0.68, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function staminaColour(value) {
    if (value > 55) return '#5d9b4a';
    if (value > 28) return '#d89a2e';
    return '#c7432f';
  }

  function bar(x, y, w, h, fraction, colour) {
    ctx.fillStyle = 'rgba(30, 20, 12, 0.55)';
    rr(ctx, x - 1, y - 1, w + 2, h + 2, 3);
    ctx.fill();
    ctx.fillStyle = colour;
    if (fraction > 0.01) {
      rr(ctx, x, y, Math.max(3, w * Math.min(1, fraction)), h, 2);
      ctx.fill();
    }
  }

  function teamStamina(state, team) {
    let total = 0;
    for (const p of state.squads[team]) total += p.stamina;
    return total / state.squads[team].length;
  }

  function drawChrome(state) {
    // Scoreboard, top-left over the sky.
    panel(ctx, 14, 12, 330, 92);
    ctx.fillStyle = CHROME.bronze;
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('M O N S O O N   D E R B Y', 30, 33);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(clockText(state), 328, 36);
    ctx.textAlign = 'left';
    ctx.font = '800 26px sans-serif';
    ctx.fillText(`${TEAMS[CORAL].short} ${state.score[CORAL]} — ${state.score[VALE]} ${TEAMS[VALE].short}`, 30, 68);
    // Team stamina, two thin bars under the score line; the phase sits right.
    bar(30, 78, 96, 5, teamStamina(state, CORAL) / 100, staminaColour(teamStamina(state, CORAL)));
    bar(140, 78, 96, 5, teamStamina(state, VALE) / 100, staminaColour(teamStamina(state, VALE)));
    ctx.font = '700 11px sans-serif';
    ctx.fillStyle = CHROME.bronze;
    ctx.textAlign = 'right';
    const phaseLabel = state.phase === PHASE_HALFTIME ? 'HALF TIME'
      : state.phase === PHASE_FULLTIME ? 'FULL TIME'
        : state.half === 1 ? '1ST HALF' : '2ND HALF';
    ctx.fillText(phaseLabel, 328, 86);
    ctx.textAlign = 'left';

    // The event ticker: a slim cream strip riding under the scoreboard,
    // carrying the match's latest event where a broadcast would crawl it.
    const ticker = tickerText(state);
    ctx.fillStyle = CHROME.cream;
    rr(ctx, 14, 110, 330, 22, 7);
    ctx.fill();
    ctx.strokeStyle = CHROME.bronze;
    ctx.lineWidth = 1.6;
    rr(ctx, 14, 110, 330, 22, 7);
    ctx.stroke();
    ctx.fillStyle = CHROME.amber;
    ctx.beginPath();
    ctx.arc(27, 121, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CHROME.ink;
    ctx.font = '700 12px sans-serif';
    ctx.fillText(ticker, 38, 125);

    // The human's player: name + stamina, top-right over the sky, mirroring
    // the scoreboard — the bottom of the frame belongs to the boards now.
    if (state.active && (state.phase === PHASE_PLAY || state.phase === PHASE_KICKOFF)) {
      const me = state.active;
      const px = VIEW.width - 246;
      panel(ctx, px, 12, 232, 44);
      ctx.fillStyle = TEAMS[me.team].kit;
      ctx.fillRect(px + 14, 24, 10, 20);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '800 16px sans-serif';
      ctx.fillText(me.name, px + 32, 40);
      ctx.font = '600 10px sans-serif';
      ctx.fillStyle = CHROME.bronze;
      ctx.fillText('STAMINA', px + 118, 40);
      bar(px + 160, 30, 70, 7, me.stamina / 100, staminaColour(me.stamina));
    }

    // Controls hint, centred on the track strip under the boards.
    ctx.font = '600 11px sans-serif';
    const hint = 'WASD MOVE · SPACE PASS · E THROUGH · HOLD L / CLICK — CHARGED SHOT · SHIFT SPRINT';
    const w = ctx.measureText(hint).width + 22;
    ctx.fillStyle = 'rgba(24, 14, 10, 0.55)';
    rr(ctx, (VIEW.width - w) / 2, NEAR_Y + 30, w, 19, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(245, 237, 216, 0.9)';
    ctx.fillText(hint, (VIEW.width - w) / 2 + 11, NEAR_Y + 43);
  }

  function centrePanel(w, h) {
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2 - 20;
    panel(ctx, x, y, w, h);
    return { x, y };
  }

  function scorerLines(state, x, y, align = 'left') {
    ctx.font = '600 14px sans-serif';
    ctx.fillStyle = CHROME.ink;
    ctx.textAlign = align;
    let line = 0;
    for (const team of [CORAL, VALE]) {
      const goals = state.scorers.filter((s) => s.team === team);
      if (goals.length === 0) continue;
      const text = `${TEAMS[team].name}: ${goals.map((s) => `${s.name} ${s.minute}'`).join(', ')}`;
      ctx.fillText(text, x, y + line * 20);
      line += 1;
    }
    ctx.textAlign = 'left';
    return line;
  }

  function drawOverlays(state) {
    if (state.phase === PHASE_TITLE) {
      const { x, y } = centrePanel(560, 252);
      ctx.textAlign = 'center';
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '700 13px sans-serif';
      ctx.fillText('A NEIGHBOURHOOD STADIUM · JUST AFTER THE RAIN', VIEW.width / 2, y + 42);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 54px sans-serif';
      ctx.fillText('MONSOON DERBY', VIEW.width / 2, y + 100);
      ctx.font = '700 19px sans-serif';
      ctx.fillText(`${TEAMS[CORAL].name}  vs  ${TEAMS[VALE].name}`, VIEW.width / 2, y + 134);
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '600 14px sans-serif';
      ctx.fillText('7v7 · 2 HALVES · PRESSING AI · STAMINA · RISING SHOTS', VIEW.width / 2, y + 164);
      ctx.fillStyle = CHROME.amber;
      ctx.font = '800 17px sans-serif';
      ctx.fillText('CLICK OR PRESS ENTER TO KICK OFF', VIEW.width / 2, y + 204);
      ctx.textAlign = 'left';
    } else if (state.phase === PHASE_KICKOFF) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(24, 14, 10, 0.6)';
      rr(ctx, VIEW.width / 2 - 135, 350, 270, 34, 9);
      ctx.fill();
      ctx.fillStyle = CHROME.cream;
      ctx.font = '800 17px sans-serif';
      ctx.fillText(state.half === 1 ? 'KICK OFF — 1ST HALF' : 'KICK OFF — 2ND HALF', VIEW.width / 2, 373);
      ctx.textAlign = 'left';
    } else if (state.phase === PHASE_GOAL && state.lastScorer) {
      const scorer = state.lastScorer;
      ctx.textAlign = 'center';
      panel(ctx, VIEW.width / 2 - 210, 100, 420, 104);
      ctx.fillStyle = TEAMS[scorer.team].kit === '#f2ede2' ? CHROME.bronze : TEAMS[scorer.team].kit;
      ctx.font = '900 46px sans-serif';
      ctx.fillText('GOAL!', VIEW.width / 2, 148);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '800 18px sans-serif';
      ctx.fillText(`${scorer.name} · ${TEAMS[scorer.team].name} · ${state.scorers[state.scorers.length - 1].minute}'`, VIEW.width / 2, 178);
      ctx.textAlign = 'left';
    } else if (state.phase === PHASE_HALFTIME) {
      const { x, y } = centrePanel(430, 208);
      ctx.textAlign = 'center';
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 34px sans-serif';
      ctx.fillText('HALF TIME', VIEW.width / 2, y + 56);
      ctx.font = '800 26px sans-serif';
      ctx.fillText(`${TEAMS[CORAL].short} ${state.score[CORAL]} — ${state.score[VALE]} ${TEAMS[VALE].short}`, VIEW.width / 2, y + 96);
      scorerLines(state, VIEW.width / 2, y + 128, 'center');
      ctx.fillStyle = CHROME.amber;
      ctx.font = '800 15px sans-serif';
      ctx.fillText('CLICK OR PRESS ENTER FOR THE 2ND HALF', VIEW.width / 2, y + 178);
      ctx.textAlign = 'left';
    } else if (state.phase === PHASE_FULLTIME) {
      const { x, y } = centrePanel(480, 300);
      ctx.textAlign = 'center';
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '700 13px sans-serif';
      ctx.fillText('M O N S O O N   D E R B Y', VIEW.width / 2, y + 36);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 38px sans-serif';
      ctx.fillText('FULL TIME', VIEW.width / 2, y + 78);
      ctx.font = '900 40px sans-serif';
      const result = state.score[CORAL] === state.score[VALE]
        ? `${TEAMS[CORAL].short} ${state.score[CORAL]} — ${state.score[VALE]} ${TEAMS[VALE].short}`
        : `${TEAMS[state.score[CORAL] > state.score[VALE] ? CORAL : VALE].name} WIN ${Math.max(...state.score)} — ${Math.min(...state.score)}`;
      ctx.fillText(result, VIEW.width / 2, y + 124);
      ctx.textAlign = 'left';
      scorerLines(state, x + 36, y + 158);
      // Match stats, the numbers on the surface.
      const possTotal = state.stats.possession[CORAL] + state.stats.possession[VALE] || 1;
      const poss = Math.round((state.stats.possession[CORAL] / possTotal) * 100);
      ctx.font = '700 15px sans-serif';
      ctx.fillStyle = CHROME.ink;
      const rows = [
        ['SHOTS', `${state.stats.shots[CORAL]} — ${state.stats.shots[VALE]}`],
        ['PASSES', `${state.stats.passes[CORAL]} — ${state.stats.passes[VALE]}`],
        ['POSSESSION', `${poss}% — ${100 - poss}%`],
      ];
      rows.forEach(([label, value], i) => {
        ctx.fillStyle = CHROME.bronze;
        ctx.fillText(label, x + 36, y + 206 + i * 24);
        ctx.fillStyle = CHROME.ink;
        ctx.fillText(value, x + 190, y + 206 + i * 24);
      });
      ctx.textAlign = 'center';
      ctx.fillStyle = CHROME.amber;
      ctx.font = '800 15px sans-serif';
      ctx.fillText('PLAY AGAIN — CLICK OR PRESS ENTER', VIEW.width / 2, y + 282);
      ctx.textAlign = 'left';
    }
  }

  function draw(state) {
    // The broadcast framing: eased toward the ball in live play; for a
    // staged frame, the scene's own composed framing — a fixed push or
    // widening chosen for the still. The world — backdrop, crowd, pitch,
    // bodies — is drawn through it; the chrome is not.
    const framing = SHOT_MODE ? stagedFraming(SHOT_NAME) : frameFor(state);
    setView(framing);
    ctx.fillStyle = '#171019';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    if (framing.panX !== 0 || framing.zoom !== 1) {
      ctx.translate(CAM_CX + framing.panX, CAM_CY);
      ctx.scale(framing.zoom, framing.zoom);
      ctx.translate(-CAM_CX, -CAM_CY);
    }
    ctx.drawImage(backdrop, 0, 0);
    drawCrowd(state);

    // Splashes and bonus confetti advance only when the match clock does.
    const fxDt = lastFxTime === null ? 0 : Math.min(0.06, Math.max(0, state.time - lastFxTime));
    if (fxDt > 0) updateFx(state, fxDt);
    lastFxTime = state.time;

    drawPitchSurface();
    const eff = goalOffsets(state);
    drawReflections(state, eff);
    drawPuddleShimmer(state);
    drawLightCones();
    drawMist(state, false);
    drawShadows(state, eff);
    drawGoalFrame(state, 0);
    drawGoalFrame(state, 1);
    drawCornerFlags(state, false);

    // Bodies in depth order, far side first; the ball takes its place in
    // the same order, shadow and all, so a rising shot climbs over the
    // feet it has left.
    const items = [];
    for (const team of [CORAL, VALE]) {
      for (const p of state.squads[team]) {
        const e = eff && eff.get(p);
        items.push({ y: e ? e.y : p.y, p, e });
      }
    }
    items.push({ y: state.ball.y + 0.5, ball: true });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) {
      if (item.ball) {
        drawBallShadow(state);
        drawBallBody(state);
      } else drawFigure(state, item.p, item.e);
    }

    // The netting hangs behind the line: drawn over the bodies, so a
    // player who followed the ball in is seen through the mesh.
    drawGoalNet(state, 0);
    drawGoalNet(state, 1);
    drawCornerFlags(state, true);
    drawMist(state, true);
    drawFx(state);

    // The human's marker and the charge meter ride above the bodies.
    if (state.active && state.phase === PHASE_PLAY && !state.autoplay) {
      const me = state.active;
      const pos = project(me.x, me.y);
      const a = anim.get(me);
      const topY = a && a.topY ? a.topY : pos.y - 62 * pos.s;
      ctx.strokeStyle = CHROME.creamBright;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 2, 22 * pos.s, 7.5 * pos.s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = CHROME.creamBright;
      ctx.beginPath();
      ctx.moveTo(pos.x - 6, topY - 9);
      ctx.lineTo(pos.x + 6, topY - 9);
      ctx.lineTo(pos.x, topY - 2);
      ctx.closePath();
      ctx.fill();
      // A small stamina bar travels with the marker, under the feet.
      bar(pos.x - 25 * pos.s, pos.y + 9, 50 * pos.s, 5, me.stamina / 100, staminaColour(me.stamina));
      if (state.charge.held) {
        const w = 64 * pos.s;
        ctx.fillStyle = 'rgba(24, 14, 10, 0.6)';
        rr(ctx, pos.x - w / 2, topY - 26 * pos.s, w, 9 * pos.s, 4);
        ctx.fill();
        ctx.fillStyle = state.charge.power > 0.75 ? '#c7432f' : CHROME.amber;
        rr(ctx, pos.x - w / 2 + 2, topY - 26 * pos.s + 2, (w - 4) * state.charge.power, 5 * pos.s, 2);
        ctx.fill();
      }
    }

    // Confetti over the goal it burst from, projected like everything else.
    for (const bit of state.confetti) {
      const bp = project(bit.x, bit.y);
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bit.rot);
      ctx.fillStyle = bit.colour;
      ctx.globalAlpha = Math.min(1, bit.life * 1.7);
      ctx.fillRect(-3 * bp.s, -2 * bp.s, 6 * bp.s, 4 * bp.s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore(); // the broadcast framing ends; the chrome sits still

    drawChrome(state);
    drawOverlays(state);
  }

  return { draw };
}

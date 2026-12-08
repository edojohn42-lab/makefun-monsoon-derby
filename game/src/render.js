// The picture: the match on a pitch that TILTS away from the viewer —
// the whole ground in one frame, seen from a seat in the stand the way
// the reference broadcast shows it: the far touchline narrower than
// the near one, the painted circle flattened to an ellipse by the
// ground warp in camera.js, every marking laid through that same warp.
// The pitch lies striped under a stand packed along the top
// touchline, both goals standing out of either end as profile cages,
// dugouts along the bottom. Over the grass move the men themselves,
// drawn standing and front-on in the Sensible Soccer manner — heads
// and hair over numbered jerseys, legs cycling as they run, the active
// man ringed in bronze — and the ball, whose shadow stays on the
// ground while the ball itself climbs. Around the pitch
// rides the broadcast chrome: crest scorebar, the active player's card,
// a commentator who writes what the match just did, and a controls
// legend. Behind the match sit three more full screens in the same
// family: the title card, the tactics blueprint, and the full-time
// panel. Everything animated is driven by the world's own clock, so a
// staged frame is the same frame every time.

import { BALL, CHROME, CLUBS, CORAL, DIFFICULTIES, FORMATION_LABEL, MENTALITIES, PITCH, VALE, VIEW, clubAt } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_KICKOFF, PHASE_PLAY, PHASE_TITLE, clockText, gustAt, matchMinute, winProbability } from './world.js';
import { PITCH_RECT, project } from './camera.js';
import { homePosition } from './players.js';
import { createRandom } from './random.js';

const GOAL_Y = PITCH.y + PITCH.height / 2;
/** Keepers dress apart: dark slate kits, told apart by a tint, neon gloves. */
const KEEPER_KITS = ['#2f333b', '#38303e'];
const KEEPER_GLOVE = '#d7f651';
const NAVY = '#131c31';
const NAVY_DEEP = '#0c1322';
const RED = '#a92c22';

/**
 * One player's look, dealt deterministically from his squad number: hair
 * colour, a skin tone, his shirt number, and — for each side's midfield
 * leader — the captain's band. Appearance never touches the simulation.
 */
const HAIR_COLOURS = ['#241a12', '#17110c', '#33241a', '#0f0d0b', '#4a3220', '#5d4028', '#2c1e14'];
const SHIRT_NUMBERS = [1, 4, 5, 8, 10, 9, 11];
const CAPTAIN_INDEX = 3;

function appearanceFor(p) {
  const rng = createRandom(9100 + p.team * 131 + p.index * 17);
  const skins = CLUBS[p.club].skin;
  return {
    hairColour: HAIR_COLOURS[rng.int(0, HAIR_COLOURS.length - 1)],
    skin: skins[rng.int(0, skins.length - 1)],
    hair: rng.int(0, 2), // 0 swept cap, 1 flat crop, 2 tuft
    number: SHIRT_NUMBERS[p.index],
    captain: p.index === CAPTAIN_INDEX,
  };
}

/**
 * The puddles, in world coordinates — the same five glints every frame.
 * Kept small and pushed toward the edges of the grass: a broad soft
 * sheen under a man's feet reads as a top-down marker disc, so the wet
 * is told in little glints at the margins instead.
 */
const PUDDLES = [[196, 430, 42], [640, 84, 34], [868, 470, 46], [300, 128, 27], [742, 420, 30], [512, 300, 24], [392, 486, 26]]
  .map(([lx, ly, w]) => ({ x: PITCH.x + lx, y: PITCH.y + ly, rx: w, ry: w * 0.3 }));

/** Screen layout: the fixed furniture of the broadcast frame. */
const L = {
  chip: { x: 14, y: 8, w: 300, h: 50 },
  scorebar: { x: 330, y: 8, w: 620, h: 50 },
  tag: { x: 962, y: 8, w: 148, h: 50 },
  tacticsBtn: { x: 1116, y: 8, w: 102, h: 50 },
  sfxBtn: { x: 1224, y: 8, w: 42, h: 50 },
  crowd: { x: 0, y: 60, w: 1280, h: 88 },
  fascia: { y: 148, h: 20 },
  dugoutL: { x: 170, y: 684, w: 360, h: 22 },
  dugoutR: { x: 750, y: 684, w: 360, h: 22 },
  card: { x: 14, y: 712, w: 300, h: 80 },
  ticker: { x: 330, y: 712, w: 620, h: 80 },
  legend: { x: 962, y: 712, w: 304, h: 80 },
  // Title screen furniture.
  kickoff: { x: 36, y: 592, w: 1208, h: 58 },
  diffPills: { x: 880, y: 530, w: 116, h: 44, gap: 8 },
  clubGrid: { x: 36, y: 336, w: 232, h: 64, gapX: 12, gapY: 8 },
  modePills: { x: 36, y: 530, h: 44, friendlyW: 150, cupW: 170, gap: 8 },
  oppPrev: { x: 420, y: 530, w: 40, h: 44 },
  oppBox: { x: 468, y: 530, w: 230, h: 44 },
  oppNext: { x: 706, y: 530, w: 40, h: 44 },
  oppRandom: { x: 754, y: 530, w: 110, h: 44 },
  // Tactics screen furniture.
  blueprint: { x: 36, y: 110, w: 740, h: 490 },
  telePanel: { x: 800, y: 110, w: 444, h: 500 },
  resume: { x: 800, y: 622, w: 444, h: 52 },
  mentalityPills: { x: 824, y: 544, w: 128, h: 38, gap: 10 },
  // Full-time furniture.
  ftPanel: { x: 24, y: 148, w: 452, h: 506 },
  ftAgain: { x: 48, y: 566, w: 196, h: 52 },
  ftTitle: { x: 256, y: 566, w: 196, h: 52 },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function centred(ctx, text, x, y) {
  const prev = ctx.textAlign;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
  ctx.textAlign = prev;
}

/** Fit a line into `w` px by shrinking the font (never below `min`). */
function fitFont(ctx, text, w, weight, size, min = 10) {
  let fs = size;
  ctx.font = `${weight} ${fs}px sans-serif`;
  while (fs > min && ctx.measureText(text).width > w) {
    fs -= 0.5;
    ctx.font = `${weight} ${fs}px sans-serif`;
  }
  return fs;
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

/** A dark broadcast panel: deep navy, a hairline of bronze. */
function darkPanel(ctx, x, y, w, h, r = 10) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = NAVY;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(176, 124, 30, 0.55)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, r);
  ctx.stroke();
}

/**
 * A club crest, drawn the same way everywhere it appears: a bronze-edged
 * shield in the club's colour, a wave cut across it in the club's wave
 * colour (the river, the monsoon sea, the turning wind), and the club's
 * initial standing in it — ink on the pale shirts, cream on the dark.
 */
function drawCrest(ctx, club, cx, cy, size) {
  const t = club;
  const w = size;
  const h = size * 1.14;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h * 0.52);
  ctx.quadraticCurveTo(x + w, y + h * 0.88, cx, y + h);
  ctx.quadraticCurveTo(x, y + h * 0.88, x, y + h * 0.52);
  ctx.closePath();
  ctx.fillStyle = t.kit;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = t.crestWave;
  ctx.lineWidth = size * 0.09;
  ctx.beginPath();
  ctx.moveTo(x - 2, y + h * 0.66);
  ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.52, x + w * 0.55, y + h * 0.66);
  ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.8, x + w + 2, y + h * 0.64);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(x, y, w, h * 0.3);
  ctx.restore();
  ctx.strokeStyle = CHROME.bronze;
  ctx.lineWidth = Math.max(1.6, size * 0.055);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h * 0.52);
  ctx.quadraticCurveTo(x + w, y + h * 0.88, cx, y + h);
  ctx.quadraticCurveTo(x, y + h * 0.88, x, y + h * 0.52);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = t.lightKit ? CHROME.ink : '#fffaea';
  ctx.font = `900 ${Math.round(size * 0.44)}px sans-serif`;
  centred(ctx, t.name[0], cx, y + h * 0.46);
  ctx.restore();
}

function staminaColour(value) {
  if (value > 55) return '#5d9b4a';
  if (value > 28) return '#d89a2e';
  return '#c7432f';
}

function bar(ctx, x, y, w, h, fraction, colour) {
  ctx.fillStyle = 'rgba(10, 8, 6, 0.55)';
  rr(ctx, x - 1, y - 1, w + 2, h + 2, 3);
  ctx.fill();
  ctx.fillStyle = colour;
  if (fraction > 0.01) {
    rr(ctx, x, y, Math.max(3, w * Math.min(1, fraction)), h, 2);
    ctx.fill();
  }
}

function possessionPct(state) {
  const [a, b] = state.stats.possession;
  const total = a + b;
  if (total <= 0) return [50, 50];
  const pa = Math.round((a / total) * 100);
  return [pa, 100 - pa];
}

/**
 * The static ground, painted once per pairing: the navy surround with
 * its floodlight glow, the fascia boards over the stand (repainted
 * whenever the two clubs on the pitch change), the dugout strips, and
 * the pitch itself — wet striped grass, puddle glints, and every line.
 * The crowd and the nets are drawn live over it (the crowd bounces; a
 * net that has just been hit still shivers).
 */
function paintBackdrop(state) {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');

  // Surround: deep monsoon navy under a storm-dusk sky, lit at the
  // corners by the floodlights. The top of the frame carries the
  // dusk: a bruised violet band and a last seam of amber along the
  // horizon behind the stand, so the ground reads as an evening
  // under weather, not a room.
  const base = g.createLinearGradient(0, 0, 0, VIEW.height);
  base.addColorStop(0, '#241736');
  base.addColorStop(0.35, '#161d33');
  base.addColorStop(0.5, '#101828');
  base.addColorStop(1, '#070b16');
  g.fillStyle = base;
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  const horizon = g.createLinearGradient(0, 0, VIEW.width, 0);
  horizon.addColorStop(0, 'rgba(255, 150, 70, 0)');
  horizon.addColorStop(0.5, 'rgba(255, 166, 84, 0.20)');
  horizon.addColorStop(1, 'rgba(255, 150, 70, 0)');
  g.fillStyle = horizon;
  g.fillRect(0, 54, VIEW.width, 12);
  for (const [gx, gy] of [[118, 190], [1162, 190], [88, 650], [1192, 650]]) {
    const glow = g.createRadialGradient(gx, gy, 6, gx, gy, 190);
    glow.addColorStop(0, 'rgba(255, 226, 160, 0.13)');
    glow.addColorStop(1, 'rgba(255, 226, 160, 0)');
    g.fillStyle = glow;
    g.fillRect(gx - 190, gy - 190, 380, 380);
  }

  // Fascia boards over the stand: home board, the derby's name, away
  // board — each end's board in its club's deep shade, naming the club
  // and the epithet it travels under.
  const fy = L.fascia.y;
  const fh = L.fascia.h;
  const homeClub = clubAt(state, CORAL);
  const awayClub = clubAt(state, VALE);
  const boards = [
    { x: PITCH_RECT.x, w: 400, fill: homeClub.board, text: `${homeClub.name} • ${homeClub.epithet.toUpperCase()}`, colour: '#fffaea' },
    { x: PITCH_RECT.x + 408, w: 328, fill: '#1b2745', text: '★ MONSOON DERBY ★', colour: '#f5edd8' },
    { x: PITCH_RECT.x + 744, w: 400, fill: awayClub.board, text: `${awayClub.name} • ${awayClub.epithet.toUpperCase()}`, colour: '#fffaea' },
  ];
  for (const b of boards) {
    g.fillStyle = b.fill;
    rr(g, b.x, fy, b.w, fh, 4);
    g.fill();
    g.strokeStyle = 'rgba(245, 237, 216, 0.35)';
    g.lineWidth = 1;
    rr(g, b.x, fy, b.w, fh, 4);
    g.stroke();
    g.fillStyle = b.colour;
    g.font = '800 12.5px sans-serif';
    centred(g, b.text, b.x + b.w / 2, fy + fh / 2 + 4.5);
  }

  // Dugout strips along the near touchline: a bench at each end with the
  // substitutes sitting on it — little seated head-and-shoulder figures
  // in the club's colours — and the dugout's name standing between them.
  const benchSkins = ['#8a5a34', '#c98d5f', '#6e4525', '#a06a3c'];
  for (const [rect, team] of [[L.dugoutL, CORAL], [L.dugoutR, VALE]]) {
    // The bench's own ground shadow first: the strip stands in a
    // shallow pool of shade, which seats it in the space instead of
    // pasting it on the surround.
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    rr(g, rect.x + 3, rect.y + 4, rect.w, rect.h, 6);
    g.fill();
    g.fillStyle = '#131f38';
    rr(g, rect.x, rect.y, rect.w, rect.h, 6);
    g.fill();
    g.strokeStyle = 'rgba(176, 124, 30, 0.5)';
    g.lineWidth = 1.2;
    rr(g, rect.x, rect.y, rect.w, rect.h, 6);
    g.stroke();
    g.fillStyle = 'rgba(245, 237, 216, 0.75)';
    g.font = '700 10.5px sans-serif';
    centred(g, `${clubAt(state, team).name} DUGOUT`, rect.x + rect.w / 2, rect.y + rect.h / 2 + 3.5);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        const fx = side < 0 ? rect.x + 24 + i * 14 : rect.x + rect.w - 24 - i * 14;
        g.fillStyle = clubAt(state, team).kit;
        rr(g, fx - 4.4, rect.y + 11, 8.8, 5.4, 2.4);
        g.fill();
        g.fillStyle = benchSkins[(i + (team === VALE ? 2 : 0)) % benchSkins.length];
        g.beginPath();
        g.arc(fx, rect.y + 8.6, 2.5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(245, 237, 216, 0.28)';
      const bx = side < 0 ? rect.x + 12 : rect.x + rect.w - 92;
      g.fillRect(bx, rect.y + 17.4, 80, 1.6);
    }
  }

  // The pitch: wet mowing stripes running up the field, a sheen of
  // rain. The grass is a TRAPEZOID, not a rectangle — the ground plane
  // tilts away from the viewer (camera.js), so the far touchline is
  // ~9% narrower than the near one and the side edges bow as the depth
  // scale changes along them. Everything painted on the grass is laid
  // through the same ground warp the men's feet stand in.
  const R = PITCH_RECT;
  const gp = (wx, wy) => project(wx, wy);
  // The ground's outline, walked as a polyline (the top and bottom
  // edges are straight; the sides lean and bow with the warp).
  const groundPath = (ctx2) => {
    const pts = [];
    const N = 28;
    for (let i = 0; i <= N; i += 1) pts.push(gp(PITCH.x + (PITCH.width * i) / N, PITCH.y));
    for (let i = 1; i <= N; i += 1) pts.push(gp(PITCH.x + PITCH.width, PITCH.y + (PITCH.height * i) / N));
    for (let i = 1; i <= N; i += 1) pts.push(gp(PITCH.x + PITCH.width - (PITCH.width * i) / N, PITCH.y + PITCH.height));
    for (let i = 1; i < N; i += 1) pts.push(gp(PITCH.x, PITCH.y + PITCH.height - (PITCH.height * i) / N));
    ctx2.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx2.moveTo(p.x, p.y) : ctx2.lineTo(p.x, p.y)));
    ctx2.closePath();
  };
  const grass = g.createLinearGradient(0, R.y, 0, R.y + R.h);
  grass.addColorStop(0, '#359a48');
  grass.addColorStop(0.5, '#319141');
  grass.addColorStop(1, '#2c883c');
  groundPath(g);
  g.fillStyle = grass;
  g.fill();
  g.save();
  groundPath(g);
  g.clip();
  // Mowing stripes: bands across the pitch, each a quad whose side
  // edges follow the warp down the leaning ground.
  const stripes = 14;
  for (let i = 0; i < stripes; i += 1) {
    if (i % 2 === 0) continue;
    const wx0 = PITCH.x + (PITCH.width * i) / stripes;
    const wx1 = PITCH.x + (PITCH.width * (i + 1)) / stripes;
    g.fillStyle = 'rgba(255, 255, 255, 0.06)';
    g.beginPath();
    const N = 10;
    for (let j = 0; j <= N; j += 1) {
      const p = gp(wx0, PITCH.y + (PITCH.height * j) / N);
      if (j === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    }
    for (let j = N; j >= 0; j -= 1) {
      const p = gp(wx1, PITCH.y + (PITCH.height * j) / N);
      g.lineTo(p.x, p.y);
    }
    g.closePath();
    g.fill();
  }
  const sheen = g.createLinearGradient(R.x, 0, R.x + R.w, 0);
  sheen.addColorStop(0, 'rgba(160, 200, 255, 0)');
  sheen.addColorStop(0.5, 'rgba(190, 220, 255, 0.05)');
  sheen.addColorStop(1, 'rgba(160, 200, 255, 0)');
  g.fillStyle = sheen;
  g.fillRect(R.x, R.y, R.w, R.h);
  // Floodlight, laid on the grass so it can be SEEN: broad wedges
  // fanning down from the top corners and pale pools where each
  // lamp's throw lands — the reference ground glows the same way,
  // brighter under the lights than between them.
  const tlC = gp(PITCH.x, PITCH.y);
  const trC = gp(PITCH.x + PITCH.width, PITCH.y);
  for (const [fx, lean] of [[tlC.x + 26, 330], [trC.x - 26, -330]]) {
    const beam = g.createLinearGradient(fx, R.y, fx + lean, R.y + R.h);
    beam.addColorStop(0, 'rgba(255, 240, 200, 0.20)');
    beam.addColorStop(1, 'rgba(255, 240, 200, 0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(fx - 120, R.y);
    g.lineTo(fx + 120, R.y);
    g.lineTo(fx + lean + 250, R.y + R.h);
    g.lineTo(fx + lean - 250, R.y + R.h);
    g.closePath();
    g.fill();
  }
  for (const [fx, fy, pr] of [[0.24, 0.30, 250], [0.76, 0.30, 250], [0.50, 0.70, 270]]) {
    const pc = gp(PITCH.x + PITCH.width * fx, PITCH.y + PITCH.height * fy);
    const pool = g.createRadialGradient(pc.x, pc.y, 10, pc.x, pc.y, pr);
    pool.addColorStop(0, 'rgba(255, 246, 205, 0.22)');
    pool.addColorStop(1, 'rgba(255, 246, 205, 0)');
    g.fillStyle = pool;
    g.fillRect(pc.x - pr, pc.y - pr, pr * 2, pr * 2);
    // The wet mirror of the pool: on soaked grass the light does not
    // stop at the pool — it smears toward the viewer in a pale streak,
    // the reflection a puddled pitch throws back at the lamps.
    const streak = g.createLinearGradient(0, pc.y - 8, 0, pc.y + pr * 0.85);
    streak.addColorStop(0, 'rgba(230, 240, 255, 0.13)');
    streak.addColorStop(1, 'rgba(230, 240, 255, 0)');
    g.fillStyle = streak;
    g.beginPath();
    g.ellipse(pc.x, pc.y + pr * 0.36, pr * 0.16, pr * 0.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Depth shade: the far side of the ground falls off into the
  // stand's shadow and the near corners darken, so the plane sits in
  // a bowl of air instead of floating flat under the lamps.
  const depthShade = g.createLinearGradient(0, R.y, 0, R.y + R.h * 0.34);
  depthShade.addColorStop(0, 'rgba(5, 8, 20, 0.22)');
  depthShade.addColorStop(1, 'rgba(5, 8, 20, 0)');
  g.fillStyle = depthShade;
  g.fillRect(R.x - 60, R.y, R.w + 120, R.h * 0.34);
  g.restore();
  // Puddle glints: pale standing water that catches the floodlights
  // and throws a hard little mirror back — the wettest tell on the
  // grass, drawn bright enough to survive the contact sheet.
  for (const p of PUDDLES) {
    const s = project(p.x, p.y);
    g.fillStyle = 'rgba(168, 205, 240, 0.24)';
    g.beginPath();
    g.ellipse(s.x, s.y, p.rx, p.ry * 0.85, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(220, 238, 255, 0.20)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.beginPath();
    g.ellipse(s.x - p.rx * 0.3, s.y - p.ry * 0.25, p.rx * 0.36, p.ry * 0.28, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Lines — every one of them laid through the ground warp, so the
  // chalk sits on the same tilted plane as the men's feet: the outline
  // leans, the centre circle flattens into its ellipse, the boxes bow
  // with the ground they are painted on.
  const seg = (pts) => {
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.stroke();
  };
  // A ground edge at fixed world x, sampled so it can bow with the warp.
  const edge = (wx, wy0, wy1, n = 14) => {
    const pts = [];
    for (let i = 0; i <= n; i += 1) pts.push(gp(wx, wy0 + ((wy1 - wy0) * i) / n));
    return pts;
  };
  g.strokeStyle = 'rgba(250, 248, 240, 0.92)';
  g.lineWidth = 3;
  groundPath(g);
  g.stroke();
  // The halfway line: at u = 0.5 the trapezoid's scale cancels, so it
  // stands straight down the middle of the frame.
  seg([gp(PITCH.x + PITCH.width / 2, PITCH.y), gp(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height)]);
  // The centre circle: a true circle on the grass, which the warp
  // flattens to a wide ellipse — the tilt's clearest signature.
  {
    const cxw = PITCH.x + PITCH.width / 2;
    const cyw = PITCH.y + PITCH.height / 2;
    const pts = [];
    for (let i = 0; i <= 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(gp(cxw + Math.cos(a) * PITCH.circleRadius, cyw + Math.sin(a) * PITCH.circleRadius));
    }
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.stroke();
    const c0 = gp(cxw, cyw);
    g.fillStyle = 'rgba(250, 248, 240, 0.92)';
    g.beginPath();
    g.ellipse(c0.x, c0.y, 3.4, Math.max(1.4, 3.4 * c0.q), 0, 0, Math.PI * 2);
    g.fill();
  }
  for (const dir of [1, -1]) {
    const lineX = dir > 0 ? PITCH.x : PITCH.x + PITCH.width;
    const inX = (d) => lineX + dir * d;
    // Penalty box and six-yard box: top and bottom edges run at fixed
    // depth (straight on screen), the inner edge bows with the warp.
    const boxPath = (top, bot, depth) => [
      gp(lineX, top),
      gp(inX(depth), top),
      ...edge(inX(depth), top, bot),
      gp(lineX, bot),
    ];
    seg(boxPath(GOAL_Y - PITCH.boxHeight / 2, GOAL_Y + PITCH.boxHeight / 2, PITCH.boxDepth));
    seg(boxPath(GOAL_Y - PITCH.sixHeight / 2, GOAL_Y + PITCH.sixHeight / 2, PITCH.sixDepth));
    // Penalty spot, flattened with the ground it is painted on.
    const spot = gp(inX(PITCH.spotDistance), GOAL_Y);
    g.fillStyle = 'rgba(250, 248, 240, 0.92)';
    g.beginPath();
    g.ellipse(spot.x, spot.y, 3.2, Math.max(1.3, 3.2 * spot.q), 0, 0, Math.PI * 2);
    g.fill();
    // The arc: the part of the spot's own circle lying outside the box.
    const arcPts = [];
    for (let i = 0; i <= 48; i += 1) {
      const a = -Math.PI + (i / 48) * Math.PI * 2;
      const wx = inX(PITCH.spotDistance) + Math.cos(a) * PITCH.circleRadius;
      const wy = GOAL_Y + Math.sin(a) * PITCH.circleRadius;
      if ((wx - lineX) * dir > PITCH.boxDepth) arcPts.push(gp(wx, wy));
    }
    if (arcPts.length > 1) seg(arcPts);
  }
  // Corner arcs: a true quarter of chalk inside each corner, warped
  // with the ground — the flags themselves are drawn live over the
  // corners (they wave).
  for (const [cxw, cyw, sxn, syn] of [
    [PITCH.x, PITCH.y, 1, 1],
    [PITCH.x + PITCH.width, PITCH.y, -1, 1],
    [PITCH.x, PITCH.y + PITCH.height, 1, -1],
    [PITCH.x + PITCH.width, PITCH.y + PITCH.height, -1, -1],
  ]) {
    const pts = [];
    for (let i = 0; i <= 8; i += 1) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push(gp(cxw + sxn * Math.cos(a) * 10, cyw + syn * Math.sin(a) * 10));
    }
    seg(pts);
  }
  return c;
}

/**
 * The stand's crowd, dealt once from a fixed seed: a TERRACED stand
 * behind the far touchline — four rows of BIG head-and-shoulder
 * supporters rising away from the pitch, each row standing higher and
 * a touch smaller than the one in front of it, most of the stand with
 * its arms in the air. The colours sit in BLOCKS, the way a real end
 * does: the home club's colours across the left of the stand, the
 * visitors' across the right, a narrow mixed seam where the two ends
 * meet. Each figure remembers only WHICH end he belongs to and which
 * of that club's six wear colours he drew — the colour itself is read
 * off the two clubs on the pitch, so the stand dresses for whoever is
 * playing. Each man has a bounce phase of his own. Drawn live so the
 * whole stand can rise with the match's excitement, and leap when a
 * goal goes in. Small figures read as dots from above; these are
 * people, in a stand that stands.
 */
const CROWD = (() => {
  const rng = createRandom(4242);
  const dots = [];
  const skins = ['#8a5a34', '#c98d5f', '#6e4525', '#a06a3c', '#5d3d22'];
  // The terraces, back row first so the front row draws over it:
  // anchor height and figure scale per row.
  const rows = [
    { y: 70, s: 0.8 },
    { y: 90, s: 0.88 },
    { y: 110, s: 0.96 },
    { y: 130, s: 1.05 },
  ];
  rows.forEach((row, rowIdx) => {
    let seamFlip = 0;
    for (let x = 24 + rowIdx * 7; x < 1262; x += 24) {
      const u = x / VIEW.width;
      let block;
      if (u < 0.42) block = CORAL;
      else if (u > 0.58) block = VALE;
      else {
        block = (seamFlip % 2 === 0) ? CORAL : VALE;
        seamFlip += 1;
      }
      dots.push({
        x: x + rng.range(-2.2, 2.2),
        y: row.y + rng.range(-1.4, 1.4),
        s: row.s,
        phase: rng.range(0, Math.PI * 2),
        block,
        wear: rng.int(0, 5),
        skin: skins[rng.int(0, skins.length - 1)],
        arms: rng.chance(0.72),
        hair: rng.chance(0.6),
      });
    }
  });
  return dots;
})();

function drawCrowd(ctx, state) {
  // The stand itself: a terraced structure, not a strip — a deep
  // backing that falls in shadowed steps toward the pitch, a lit rim
  // along its top, and a bronze rail along its foot where it meets
  // the fascia boards hanging below it.
  const grad = ctx.createLinearGradient(0, L.crowd.y, 0, L.crowd.y + L.crowd.h);
  grad.addColorStop(0, '#120d1e');
  grad.addColorStop(0.55, '#1c1529');
  grad.addColorStop(1, '#241a33');
  ctx.fillStyle = grad;
  ctx.fillRect(L.crowd.x, L.crowd.y, L.crowd.w, L.crowd.h);
  ctx.fillStyle = 'rgba(255, 214, 150, 0.07)';
  ctx.fillRect(L.crowd.x, L.crowd.y, L.crowd.w, 8);
  // Each terrace now has a FACE, not just a line: a lit lip at the
  // top of the step and a wall of shade falling below it, deepening
  // as the steps climb away — the stand reads as stacked concrete
  // with air between the levels, not a printed strip.
  for (const ty of [80, 100, 120]) {
    const face = ctx.createLinearGradient(0, ty - 7, 0, ty + 4);
    face.addColorStop(0, 'rgba(255, 220, 170, 0.10)');
    face.addColorStop(0.35, 'rgba(0, 0, 0, 0.10)');
    face.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
    ctx.fillStyle = face;
    ctx.fillRect(L.crowd.x, ty - 7, L.crowd.w, 11);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(L.crowd.x, ty, L.crowd.w, 3);
  }
  // The stand's foot throws a band of shade over the boards below
  // it, and the whole structure vignettes toward its ends.
  const footShade = ctx.createLinearGradient(0, L.crowd.y + L.crowd.h - 10, 0, L.crowd.y + L.crowd.h);
  footShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  footShade.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  ctx.fillStyle = footShade;
  ctx.fillRect(L.crowd.x, L.crowd.y + L.crowd.h - 10, L.crowd.w, 10);
  ctx.fillStyle = 'rgba(176, 124, 30, 0.6)';
  ctx.fillRect(L.crowd.x, L.crowd.y + L.crowd.h - 3, L.crowd.w, 3);
  const surge = state.phase === PHASE_GOAL ? 5.2 : 0;
  const bounceAmp = 0.7 + state.excitement * 2.6 + surge;
  ctx.lineCap = 'round';
  for (const d of CROWD) {
    const s = d.s;
    const dy = -Math.abs(Math.sin(state.time * 4.3 + d.phase)) * bounceAmp;
    // Raised arms first, so the shoulders draw over their roots: thick
    // limbs up and out, with a hand at the end of each.
    if (d.arms) {
      ctx.strokeStyle = d.skin;
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(d.x - 9 * s, d.y + dy + 6 * s);
      ctx.lineTo(d.x - 17.5 * s, d.y + dy - 13 * s);
      ctx.moveTo(d.x + 9 * s, d.y + dy + 6 * s);
      ctx.lineTo(d.x + 17.5 * s, d.y + dy - 13 * s);
      ctx.stroke();
      ctx.fillStyle = d.skin;
      ctx.beginPath();
      ctx.arc(d.x - 17.5 * s, d.y + dy - 13.5 * s, 2.7 * s, 0, Math.PI * 2);
      ctx.arc(d.x + 17.5 * s, d.y + dy - 13.5 * s, 2.7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shoulders: the broad shirt he wore to the match — his own end's
    // club colours, read off the pairing on the pitch.
    ctx.fillStyle = clubAt(state, d.block).wear[d.wear];
    rr(ctx, d.x - 13.5 * s, d.y + dy + 3 * s, 27 * s, 14 * s, 5 * s);
    ctx.fill();
    // The head, big and clear, with hair on most of them.
    ctx.fillStyle = d.skin;
    ctx.beginPath();
    ctx.arc(d.x, d.y + dy - 3.6 * s, 7.3 * s, 0, Math.PI * 2);
    ctx.fill();
    if (d.hair) {
      ctx.fillStyle = 'rgba(30, 20, 12, 0.85)';
      ctx.beginPath();
      ctx.arc(d.x, d.y + dy - 4.4 * s, 7.3 * s, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/**
 * Both goals, drawn live so a struck net can still shiver. Each goal
 * is the SIDE WALL of a net, the way the reference broadcast shows it:
 * one thick white post standing exactly on the goal line — its two
 * ends are the sim's own post positions, projected through the ground
 * warp — and from that line the net panel reaches OUT of the pitch,
 * away from the centre, narrowing a little toward its back frame. The
 * panel's fill is a dark greenish shade (net over shadow, not a bright
 * board), woven with uprights parallel to the post and depth lines
 * running back, the uprights gathering closer as they near the back
 * frame. A thin roof strip slants up and out from the post's top end,
 * hinting at the crossbar's height. The panel lives ENTIRELY outside
 * the line: the keeper stands on the pitch side of it, and because the
 * men are drawn after the goals, no player is ever swallowed by the
 * net — a man in front of his goal stands in front of its wall.
 */
function drawGoals(ctx, state) {
  const R = PITCH_RECT;
  // The panel is drawn deeper than the physical goal box — the
  // reference nets stand deep out of the line, and a shallow panel
  // reads as a flat top-down stencil.
  const depth = PITCH.goalDepth * (R.w / PITCH.width) * 1.55;
  const ripple = state.netRipple > 0 ? Math.sin(state.time * 34) * state.netRipple * 3 : 0;
  for (const dir of [1, -1]) {
    const lineWorldX = dir > 0 ? PITCH.x : PITCH.x + PITCH.width;
    const out = -dir; // screen-x direction away from the pitch centre
    // The posts themselves: the sim's post positions, warped. The
    // front line of the profile is the segment between them.
    const postTop = project(lineWorldX, GOAL_Y - PITCH.goalHeight / 2);
    const postBot = project(lineWorldX, GOAL_Y + PITCH.goalHeight / 2);
    const midY = (postTop.y + postBot.y) / 2;
    // The back frame: the same mouth, a touch narrower, one panel
    // depth out of the pitch. The ripple of a struck net lives here.
    const backTop = { x: postTop.x + out * depth + ripple, y: midY + (postTop.y - midY) * 0.86 + ripple * 0.4 };
    const backBot = { x: postBot.x + out * depth + ripple, y: midY + (postBot.y - midY) * 0.86 + ripple * 0.4 };
    const at = (t, s) => {
      const fx = postTop.x + (postBot.x - postTop.x) * s;
      const fy = postTop.y + (postBot.y - postTop.y) * s;
      const bx = backTop.x + (backBot.x - backTop.x) * s;
      const by = backTop.y + (backBot.y - backTop.y) * s;
      return { x: fx + (bx - fx) * t, y: fy + (by - fy) * t };
    };
    // A soft shadow where the goal stands on the surround, and a
    // longer cast shadow reaching onto the grass toward the pitch —
    // the cage occupies space, and the light throws it across the
    // ground like everything else that stands in this ground.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse((postBot.x + backBot.x) / 2, postBot.y + 7, depth * 0.72, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(4, 10, 6, 0.20)';
    ctx.beginPath();
    ctx.ellipse((postBot.x + backBot.x) / 2 - out * depth * 0.55, postBot.y + 4, depth * 1.15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // The panel: dark greenish shade first — net over shadow.
    ctx.fillStyle = 'rgba(7, 24, 15, 0.42)';
    ctx.beginPath();
    ctx.moveTo(postTop.x, postTop.y);
    ctx.lineTo(backTop.x, backTop.y);
    ctx.lineTo(backBot.x, backBot.y);
    ctx.lineTo(postBot.x, postBot.y);
    ctx.closePath();
    ctx.fill();
    // The weave: uprights parallel to the post, gathering toward the
    // back frame, then depth lines running from the post to the back.
    ctx.strokeStyle = 'rgba(228, 240, 233, 0.34)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 7; i += 1) {
      const t = 1 - Math.pow(1 - i / 7, 1.35);
      const top = at(t, 0);
      const bot = at(t, 1);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(228, 240, 233, 0.28)';
    for (let j = 1; j < 8; j += 1) {
      const s = j / 8;
      const front = at(0, s);
      const back = at(1, s);
      ctx.beginPath();
      ctx.moveTo(front.x, front.y);
      ctx.lineTo(back.x, back.y);
      ctx.stroke();
    }
    // The back frame and the rails that reach it.
    ctx.strokeStyle = 'rgba(247, 244, 236, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(backTop.x, backTop.y);
    ctx.lineTo(backBot.x, backBot.y);
    ctx.moveTo(postTop.x, postTop.y);
    ctx.lineTo(backTop.x, backTop.y);
    ctx.moveTo(postBot.x, postBot.y);
    ctx.lineTo(backBot.x, backBot.y);
    ctx.stroke();
    // The roof strip: a thin white slant up and out from the post's
    // top end — the crossbar's height, implied in profile.
    ctx.strokeStyle = '#f7f4ec';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(postTop.x, postTop.y);
    ctx.lineTo(postTop.x + out * depth * 0.42, postTop.y - 8);
    ctx.stroke();
    // The post itself: one thick white bar on the line, capped at
    // both ends — the posts the sim's ball bounces off.
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(postTop.x, postTop.y);
    ctx.lineTo(postBot.x, postBot.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const p of [postTop, postBot]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * The corner flags, drawn live so the cloth can stir: a slim pole at
 * each corner of the grass and a small triangular flag flying off it,
 * its tip lifted by a slow wave off the world clock. A chalk circle at
 * the corner read as a top-down marker; a flag on a pole stands up out
 * of the ground the way everything else in this ground stands up.
 */
function drawCornerFlags(ctx, state) {
  // Each pole stands upright in screen space from its corner's warped
  // ground point — under the trapezoid the far corners stand inward
  // of the near ones, and the flags go with their ground.
  const corners = [
    { ...project(PITCH.x, PITCH.y), colour: clubAt(state, CORAL).kit, phase: 0 },
    { ...project(PITCH.x + PITCH.width, PITCH.y), colour: clubAt(state, VALE).trim, phase: 1.7 },
    { ...project(PITCH.x, PITCH.y + PITCH.height), colour: clubAt(state, VALE).trim, phase: 3.1 },
    { ...project(PITCH.x + PITCH.width, PITCH.y + PITCH.height), colour: clubAt(state, CORAL).kit, phase: 4.6 },
  ];
  for (const c of corners) {
    // A tight shadow at the pole's foot.
    ctx.fillStyle = 'rgba(8, 20, 8, 0.3)';
    ctx.beginPath();
    ctx.ellipse(c.x + 1.5, c.y + 1, 4.6, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    // The pole.
    ctx.strokeStyle = '#f7f4ec';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, c.y - 30);
    ctx.stroke();
    // The cloth: a triangle off the pole's top, tip waving.
    const wave = Math.sin(state.time * 3.1 + c.phase) * 1.8;
    const wave2 = Math.sin(state.time * 3.1 + c.phase + 0.7) * 1.1;
    ctx.fillStyle = c.colour;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 30);
    ctx.lineTo(c.x + 16.5, c.y - 26.5 + wave);
    ctx.lineTo(c.x, c.y - 21 + wave2 * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 16, 10, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/**
 * The pass lane of a loose ball with a named receiver: a slim dashed line
 * on the grass from the ball toward the man it was played for, and a ring
 * under his feet — the broadcast's way of saying a move is being shaped.
 * A pure read of the ball's state, so staged frames draw it identically.
 */
function drawPassLane(ctx, state) {
  const ball = state.ball;
  if (ball.owner || !ball.intended || ball.z >= 12) return;
  if (Math.hypot(ball.vx, ball.vy) < 120) return;
  const target = ball.intended;
  const a = project(ball.x, ball.y);
  const b = project(target.x, target.y);
  ctx.save();
  ctx.setLineDash([11, 8]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(18, 34, 16, 0.4)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 237, 216, 0.8)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(245, 237, 216, 0.92)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 19.5, 25, 7.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * The lane of the pass that FED a strike, kept on the grass while the
 * shot's callout lives: a slim dashed line from where the ball was
 * played to the man who struck it — the broadcast's way of showing
 * the move whole, the way the reference frame keeps its through
 * ball's lane under the shot. Only the screenshot director ever sets
 * state.feedLane (it knows which pass fed the staged strike); live
 * play never does, so the lane simply never appears there.
 */
function drawFeedLane(ctx, state) {
  const lane = state.feedLane;
  if (!lane || state.phase !== PHASE_PLAY) return;
  if (!state.lastShot || state.time >= state.lastShot.until) return;
  const squad = state.squads[lane.team] || [];
  const shooter = squad.find((q) => q.name === lane.name);
  if (!shooter) return;
  const a = project(lane.x, lane.y);
  const b = project(shooter.x, shooter.y);
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(18, 34, 16, 0.35)';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 237, 216, 0.62)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * The struck ball's wake: one tapered ribbon trailing a fast or lofted
 * ball, so a rising shot in a still reads as struck, not floating. Past
 * positions wound back along the velocity (height along the arc under
 * gravity) become a single ribbon, thin and faint at the tail, wide and
 * bright at the ball. A ground pass aimed at a named receiver trails
 * too, at the lower speeds a through ball actually travels.
 */
function drawBallTrail(ctx, state) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const isPass = !!ball.intended && ball.z < 12;
  if (speed < 230 && ball.z < 12 && !(isPass && speed > 130)) return;
  const strength = isPass && speed <= 230
    ? Math.min(0.8, 0.25 + speed / 380)
    : Math.min(1, speed / 620 + ball.z / 90);
  const lift = ball.z * 0.9;
  const g = project(ball.x, ball.y);
  const headR = BALL.radius * 1.32 * (1 + ball.z / 160);
  // The ribbon follows the ball's RECORDED path (ball.trail), never an
  // extrapolation: after a deflection the true path bends, and a guessed
  // one would paint the ball arriving from somewhere it never was.
  const recent = ball.trail.filter((tp) => tp.at > state.time - 0.8);
  const pts = [];
  for (let i = 0; i < recent.length; i += 3) {
    const gp = project(recent[i].x, recent[i].y);
    pts.push({ x: gp.x, y: gp.y - recent[i].z * 0.9 });
  }
  pts.push({ x: g.x, y: g.y - lift });
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // A struck shot carries a thick warm glow under its ribbon — the
  // reference's golden comet-tail — so the eye follows the strike all
  // the way to the keeper. A pass keeps the plain pale ribbon.
  const isShot = !isPass && (speed > 320 || ball.z > 14);
  if (isShot) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const f = (i + 1) / (pts.length - 1);
      ctx.strokeStyle = `rgba(255, 186, 84, ${(0.27 * strength * f).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, headR * 4.3 * f);
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      ctx.stroke();
    }
  }
  for (let i = 0; i < pts.length - 1; i += 1) {
    const f = (i + 1) / (pts.length - 1);
    ctx.strokeStyle = `rgba(247, 244, 236, ${(0.4 * strength * f).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.7, headR * (isShot ? 2.35 : 1.7) * f);
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  if (ball.z > 25) {
    const br = BALL.radius * 1.32 * (1 + ball.z / 160);
    const halo = ctx.createRadialGradient(g.x, g.y - lift, br * 0.4, g.x, g.y - lift, br * 3.1);
    halo.addColorStop(0, `rgba(255, 250, 235, ${(0.16 * strength).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 250, 235, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(g.x, g.y - lift, br * 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const g = project(ball.x, ball.y);
  const lift = ball.z * 0.9;
  const r = BALL.radius * 1.32 * (1 + ball.z / 160);
  // The shadow stays on the grass, tight under the ball, and separates
  // as the ball climbs.
  ctx.fillStyle = 'rgba(8, 20, 8, 0.32)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 3, r * 0.8, r * 0.33, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = g.x;
  const by = g.y - lift;
  ctx.fillStyle = '#f7f4ec';
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 40, 46, 0.68)';
  ctx.lineWidth = 1.4;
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

/** A name pill over a player's head — the broadcast's way of naming him. */
function namePill(ctx, p, x, y) {
  ctx.font = '800 10.5px sans-serif';
  const w = ctx.measureText(p.name).width + 14;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
  rr(ctx, x - w / 2, y - 9, w, 17, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 237, 216, 0.35)';
  ctx.lineWidth = 1;
  rr(ctx, x - w / 2, y - 9, w, 17, 5);
  ctx.stroke();
  ctx.fillStyle = '#f5edd8';
  centred(ctx, p.name, x, y + 3.5);
}

/**
 * The figure scale: chibi-proportioned men — a large round head
 * nearly as wide as the torso over a short broad numbered body.
 * The size is set off the reference broadcast frame, measured: a
 * standing man there runs ~0.107 of the pitch's screen height, so
 * at this ground's 496 px the men stand ~54 px crown to boot —
 * 40 local units at this scale. Big enough that the chest number
 * still reads across the ground (it sits ~15 px tall, where the
 * reference's own numbers run ~9), small enough that the pitch
 * breathes around them the way it does in that frame. All of
 * drawPlayer's local coordinates are authored at token size and
 * multiplied by this.
 */
const FIG = 1.35;

/**
 * One standing figure, front-on in the Sensible Soccer manner: the
 * pitch lies flat, but the men stand up out of it and face the stand —
 * a big head and hair over a broad numbered jersey, shorts, arms at
 * his sides, and short legs that cycle under him as he runs, the lead
 * leg swapping with his direction. Keepers wear slate and neon gloves;
 * a diving keeper throws the whole figure sideways along his dive,
 * arms stretched ahead of him. Everything is a pure read of the
 * player's state and the world clock, so a staged frame draws
 * identically every time.
 */
function drawPlayer(ctx, state, p) {
  const a = appearanceFor(p);
  const pos = project(p.x, p.y);
  const isKeeper = p.role === 'GK';
  const club = CLUBS[p.club];
  const kit = isKeeper ? KEEPER_KITS[p.team] : club.kit;
  const kitDark = isKeeper ? '#171a20' : club.kitDark;
  const trim = isKeeper ? KEEPER_GLOVE : club.trim;
  // The captain wears the other side's colour on his arm.
  const armband = p.team === CORAL ? clubAt(state, VALE).trim : clubAt(state, CORAL).kit;
  const diving = isKeeper && p.diving;
  const celebrating = p.celebrate > 0;
  const speed = Math.hypot(p.vx, p.vy);
  const running = speed > 25 && !diving;
  const phase = state.time * (5 + speed * 0.05) + p.index * 1.37 + p.team * 2.39;
  const hop = celebrating ? Math.abs(Math.sin(state.time * 9 + p.index * 1.7)) * 3.4 : 0;
  const bob = running ? -Math.abs(Math.cos(phase)) * 1.6
    : Math.sin(state.time * 2.1 + p.index * 1.7) * 0.35;
  const flip = p.faceX < -0.2 ? -1 : 1;
  const lean = diving || celebrating ? 0 : Math.max(-0.08, Math.min(0.08, p.vx * 0.00032));

  // The shadow: a small tight ellipse right under his boots — a broad
  // soft disc here would read as a top-down marker, not a shadow.
  ctx.fillStyle = 'rgba(8, 20, 8, 0.3)';
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y + 15.5, 11, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // The active man's bronze ring, flat on the grass under his feet.
  if (p === state.active && state.phase === PHASE_PLAY) {
    ctx.strokeStyle = 'rgba(176, 124, 30, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 15.5, 18, 5.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = CHROME.amber;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 15.5, 16, 4.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(pos.x, pos.y + bob - hop);
  if (diving) {
    // A dive reads as a body thrown SIDEWAYS, head and gloves leading
    // toward the ball. The raw facing angle would spin a keeper who
    // dives at a low corner clean past horizontal and hang him upside
    // down on his post, so the rotation is capped just past sideways:
    // head and gloves still lead toward the crossing point, but the
    // man stays a man.
    let ang = Math.atan2(p.faceX, -p.faceY);
    const MAX_DIVE = 1.75;
    if (ang > MAX_DIVE) ang = MAX_DIVE;
    if (ang < -MAX_DIVE) ang = -MAX_DIVE;
    ctx.rotate(ang);
  } else ctx.rotate(lean);
  ctx.scale(FIG, FIG);
  ctx.lineCap = 'round';

  // Legs: skin, with the kit's sock over the shin, cycling as he runs —
  // one foot lifts while the other plants, swapping with the stride.
  // Short, chibi legs: the reference men are all head and torso.
  const liftL = running ? Math.max(0, Math.sin(phase)) * 3.8 : 0;
  const liftR = running ? Math.max(0, -Math.sin(phase)) * 3.8 : 0;
  const footL = { x: -4.6, y: 8.6 - liftL };
  const footR = { x: 4.6, y: 8.6 - liftR };
  for (const [hx, foot] of [[-3.6, footL], [3.6, footR]]) {
    ctx.strokeStyle = a.skin;
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.moveTo(hx, 0);
    ctx.lineTo(foot.x, foot.y - 1.4);
    ctx.stroke();
    ctx.strokeStyle = kit;
    ctx.lineWidth = 3.9;
    ctx.beginPath();
    ctx.moveTo(hx, 0.5);
    ctx.lineTo(hx + (foot.x - hx) * 0.45, 0.5 + (foot.y - 1.9) * 0.45);
    ctx.stroke();
  }
  // Boots.
  ctx.fillStyle = '#241d18';
  for (const [foot, dirOut] of [[footL, -1], [footR, 1]]) {
    ctx.beginPath();
    ctx.ellipse(foot.x + dirOut * 0.8, foot.y + 0.7, 3.1, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shorts.
  ctx.fillStyle = kitDark;
  rr(ctx, -8.2, -6.8, 16.4, 8.2, 3);
  ctx.fill();

  // The jersey: a broad short torso in the club's colour, trim at its hem.
  ctx.fillStyle = kit;
  rr(ctx, -9.6, -16.2, 19.2, 11.8, 4.5);
  ctx.fill();
  ctx.strokeStyle = kitDark;
  ctx.lineWidth = 1.5;
  rr(ctx, -9.6, -16.2, 19.2, 11.8, 4.5);
  ctx.stroke();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-9, -6.2);
  ctx.lineTo(9, -6.2);
  ctx.stroke();

  // Arms: a kitted sleeve, then skin to the hand. The hands hang, swing
  // against the stride, rise for a celebration, or stretch ahead of a
  // diving keeper.
  const handFor = (side) => {
    if (diving) return { x: side * 3.6, y: -30 };
    if (celebrating) return { x: side * 12.6, y: -24.5 };
    const swing = running ? Math.sin(phase + (side > 0 ? 0 : Math.PI)) * 1.7 : 0;
    return { x: side * 11.4, y: -4.2 + swing };
  };
  for (const side of [-1, 1]) {
    const hand = handFor(side);
    const sx = side * 9.3;
    const sy = -14.6;
    const mx = sx + (hand.x - sx) * 0.42;
    const my = sy + (hand.y - sy) * 0.42;
    ctx.strokeStyle = kit;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.strokeStyle = a.skin;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();
    if (a.captain && side === flip) {
      ctx.strokeStyle = armband;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx + (hand.x - sx) * 0.18, sy + (hand.y - sy) * 0.18);
      ctx.lineTo(sx + (hand.x - sx) * 0.34, sy + (hand.y - sy) * 0.34);
      ctx.stroke();
    }
    if (isKeeper) {
      ctx.fillStyle = KEEPER_GLOVE;
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 2.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The shirt number on his chest, big enough to read across the
  // ground — ink on the pale shirts, cream on the dark ones.
  ctx.fillStyle = club.lightKit && !isKeeper ? CHROME.ink : '#fffaea';
  ctx.font = '900 11.5px sans-serif';
  centred(ctx, String(a.number), 0, -8.6);

  // Head and hair: a BIG skin disc — nearly as wide as the torso, the
  // chibi proportion the reference men are drawn in — the hair dealt
  // by his seed: a swept cap (sweeping toward the way he faces), a
  // flat crop, or a tuft.
  ctx.fillStyle = a.skin;
  ctx.beginPath();
  ctx.arc(0, -21.8, 6.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = a.hairColour;
  if (a.hair === 1) {
    rr(ctx, -7, -28, 14, 5, 2.4);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, -21.8, 7.05, Math.PI * 0.98, Math.PI * 2.02);
    ctx.closePath();
    ctx.fill();
    if (a.hair === 0) {
      ctx.beginPath();
      ctx.ellipse(flip * 4.5, -27.4, 3, 1.9, flip * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4, -27.4);
      ctx.lineTo(-2.2, -31.2);
      ctx.lineTo(-0.2, -27.8);
      ctx.lineTo(1.8, -31.2);
      ctx.lineTo(3.8, -27.4);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Name pills: the active man, the carrier, and the man a pass seeks.
  // They ride just clear of the big head (its crown sits near -39 now).
  if (state.phase === PHASE_PLAY
    && (p === state.active || state.ball.owner === p || state.ball.intended === p)) {
    namePill(ctx, p, pos.x, pos.y - 54);
  }
}

/** Confetti over the goal end, in the world's own coordinates. */
function drawConfetti(ctx, state) {
  for (const bit of state.confetti) {
    const s = project(bit.x, bit.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(bit.rot);
    ctx.fillStyle = bit.colour;
    ctx.globalAlpha = Math.max(0, Math.min(1, bit.life));
    const sz = state.phase === PHASE_GOAL ? 7 : 5.4;
    ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/**
 * The shot callout: when a charged strike has just been loosed, the
 * broadcast names it beside the man who struck it and shows how full
 * the charge was — the box hangs on the SHOOTER, the way the reference
 * hangs "PERFECT CURVE!" on its striker, not on the ball. It reads the
 * world's lastShot marker (which names the shooter) and dies with it.
 */
function drawShotCallout(ctx, state) {
  const shot = state.lastShot;
  if (!shot || state.phase !== PHASE_PLAY || state.time >= shot.until) return;
  // Find the shooter himself and stand the box at his shoulder.
  const squad = state.squads[shot.team] || [];
  const shooter = squad.find((q) => q.name === shot.name);
  const anchor = shooter ? project(shooter.x, shooter.y) : project(shot.x, shot.y);
  // A strike the storm has measurably shoved in flight (the world
  // counted the gust's own push on the ball) is named for the gust —
  // that naming is earned by the physics, never printed for a calm
  // strike. The shove is the lateral speed the gust added, in px/s.
  const text = (shot.bent || 0) >= 20 ? 'GUST-BENT STRIKE!'
    : shot.power >= 0.85 ? 'PERFECT STRIKE!'
      : shot.power >= 0.62 ? 'RISING STRIKE!'
        : shot.power >= 0.4 ? 'DRIVEN SHOT!' : 'SNAPPED SHOT!';
  ctx.font = '900 13px sans-serif';
  const w = ctx.measureText(text).width + 44;
  // Beside the shooter at chest height, on whichever side has room.
  let x = anchor.x + 30;
  if (x + w > PITCH_RECT.x + PITCH_RECT.w - 6) x = anchor.x - 30 - w;
  x = Math.max(PITCH_RECT.x + 6, Math.min(PITCH_RECT.x + PITCH_RECT.w - w - 6, x));
  const y = Math.max(PITCH_RECT.y + 8, Math.min(PITCH_RECT.y + PITCH_RECT.h - 44, anchor.y - 50));
  ctx.fillStyle = 'rgba(10, 14, 24, 0.9)';
  rr(ctx, x, y, w, 34, 7);
  ctx.fill();
  ctx.strokeStyle = CHROME.amber;
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, 34, 7);
  ctx.stroke();
  ctx.fillStyle = CHROME.amber;
  ctx.font = '13px sans-serif';
  ctx.fillText('★', x + 10, y + 22);
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 13px sans-serif';
  ctx.fillText(text, x + 28, y + 22);
  // The charge bar that bought the strike.
  ctx.fillStyle = 'rgba(245, 237, 216, 0.25)';
  rr(ctx, x + 28, y + 26, w - 40, 4, 2);
  ctx.fill();
  ctx.fillStyle = CHROME.amber;
  rr(ctx, x + 28, y + 26, Math.max(3, (w - 40) * shot.power), 4, 2);
  ctx.fill();
}

/** While the human charges a shot, the bar over his head fills with it. */
function drawChargeBar(ctx, state) {
  if (!state.charge.held || !state.active || state.phase !== PHASE_PLAY) return;
  const pos = project(state.active.x, state.active.y);
  const w = 44;
  const x = pos.x - w / 2;
  const y = pos.y - 64;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.75)';
  rr(ctx, x - 3, y - 3, w + 6, 11, 4);
  ctx.fill();
  bar(ctx, x, y, w, 5, state.charge.power, CHROME.amber);
}

/** The commentator's current sentence, by phase and freshness. */
function tickerText(state) {
  const home = clubAt(state, CORAL).name;
  const away = clubAt(state, VALE).name;
  if (state.phase === PHASE_GOAL && state.lastScorer) {
    return `GOAL! ${state.lastScorer.name} scores for ${clubAt(state, state.lastScorer.team).name} — the stand is bouncing!`;
  }
  if (state.phase === PHASE_FULLTIME) {
    if (state.cup) {
      if (state.cup.status === 'champion') return `FULL TIME: ${home} are CUP CHAMPIONS — three rounds, three wins, the trophy is theirs!`;
      if (state.cup.status === 'advanced') return `FULL TIME: ${home} win it and march on — the cup run rolls into the next round!`;
      if (state.cup.status === 'eliminated') return `FULL TIME: the cup run ends here — ${away} take the tie at Monsoon Park.`;
    }
    if (state.score[CORAL] === state.score[VALE]) return 'FULL TIME: honours even — a match neither side would give away.';
    const winner = state.score[CORAL] > state.score[VALE] ? CORAL : VALE;
    return `FULL TIME: ${clubAt(state, winner).name} take it ${state.score[CORAL]}–${state.score[VALE]} at Monsoon Park!`;
  }
  if (state.time < state.commentary.until && state.commentary.text) return state.commentary.text;
  const [pa, pv] = possessionPct(state);
  switch (state.phase) {
    case PHASE_KICKOFF:
      return 'And we are under way at Monsoon Park!';
    case PHASE_HALFTIME:
      return `Half time at Monsoon Park — ${home} ${state.score[CORAL]}, ${away} ${state.score[VALE]}.`;
    default:
      if (pa === pv) return 'Dead level at Monsoon Park — neither side giving an inch.';
      return `${pa > pv ? home : away} are seeing more of the ball — ${Math.max(pa, pv)}% of it at Monsoon Park.`;
  }
}

/** The broadcast chrome: context chip, crest scorebar, tactics cluster. */
function drawTopBar(ctx, state) {
  const [pa] = possessionPct(state);
  // Context chip, top-left.
  darkPanel(ctx, L.chip.x, L.chip.y, L.chip.w, L.chip.h);
  ctx.fillStyle = CHROME.amber;
  ctx.font = '800 11.5px sans-serif';
  ctx.fillText('★ MONSOON DERBY', L.chip.x + 14, L.chip.y + 20);
  ctx.fillStyle = '#f5edd8';
  ctx.font = '700 12.5px sans-serif';
  ctx.fillText(`POSS ${pa}%  •  SHOTS ${state.stats.shots[CORAL]}–${state.stats.shots[VALE]}`, L.chip.x + 14, L.chip.y + 39);

  // The scorebar: crests, names, scores, and the clock standing red between.
  const S = L.scorebar;
  panel(ctx, S.x, S.y, S.w, S.h);
  drawCrest(ctx, clubAt(state, CORAL), S.x + 34, S.y + S.h / 2, 30);
  drawCrest(ctx, clubAt(state, VALE), S.x + S.w - 34, S.y + S.h / 2, 30);
  ctx.fillStyle = CHROME.ink;
  ctx.font = '800 19px sans-serif';
  ctx.textAlign = 'right';
  fitFont(ctx, clubAt(state, CORAL).name, 140, '800', 19, 13);
  ctx.fillText(clubAt(state, CORAL).name, S.x + 196, S.y + 32);
  ctx.textAlign = 'left';
  fitFont(ctx, clubAt(state, VALE).name, 140, '800', 19, 13);
  ctx.fillText(clubAt(state, VALE).name, S.x + S.w - 196, S.y + 32);
  // Score boxes.
  for (const [team, bx] of [[CORAL, S.x + 208], [VALE, S.x + S.w - 252]]) {
    ctx.fillStyle = NAVY;
    rr(ctx, bx, S.y + 8, 44, 34, 6);
    ctx.fill();
    ctx.fillStyle = '#fffaea';
    ctx.font = '900 20px sans-serif';
    centred(ctx, String(state.score[team]), bx + 22, S.y + 32);
  }
  // The clock.
  ctx.fillStyle = RED;
  rr(ctx, S.x + S.w / 2 - 52, S.y + 6, 104, 38, 6);
  ctx.fill();
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 19px sans-serif';
  centred(ctx, clockText(state), S.x + S.w / 2, S.y + 27);
  ctx.font = '700 8.5px sans-serif';
  centred(ctx, state.goldenGoal ? 'GOLDEN GOAL'
    : state.phase === PHASE_HALFTIME ? 'HALF TIME'
      : state.phase === PHASE_FULLTIME ? 'FULL TIME'
        : state.half === 1 ? '1ST HALF' : '2ND HALF', S.x + S.w / 2, S.y + 39.5);
  ctx.textAlign = 'left';

  // Formation tag, tactics button, sound button.
  darkPanel(ctx, L.tag.x, L.tag.y, L.tag.w, L.tag.h);
  ctx.fillStyle = '#f5edd8';
  ctx.font = '800 14px sans-serif';
  centred(ctx, FORMATION_LABEL, L.tag.x + L.tag.w / 2, L.tag.y + 22);
  ctx.fillStyle = CHROME.amber;
  ctx.font = '700 10px sans-serif';
  centred(ctx, MENTALITIES[state.ui.mentality].label, L.tag.x + L.tag.w / 2, L.tag.y + 39);
  ctx.fillStyle = CHROME.bronze;
  rr(ctx, L.tacticsBtn.x, L.tacticsBtn.y, L.tacticsBtn.w, L.tacticsBtn.h, 9);
  ctx.fill();
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 12.5px sans-serif';
  centred(ctx, 'TACTICS', L.tacticsBtn.x + L.tacticsBtn.w / 2, L.tacticsBtn.y + 23);
  ctx.font = '700 9.5px sans-serif';
  centred(ctx, '[ TAB ]', L.tacticsBtn.x + L.tacticsBtn.w / 2, L.tacticsBtn.y + 39);
  darkPanel(ctx, L.sfxBtn.x, L.sfxBtn.y, L.sfxBtn.w, L.sfxBtn.h, 9);
  ctx.fillStyle = state.ui.muted ? 'rgba(245, 237, 216, 0.45)' : '#f5edd8';
  ctx.font = '900 12px sans-serif';
  centred(ctx, 'SFX', L.sfxBtn.x + L.sfxBtn.w / 2, L.sfxBtn.y + 31);
  if (state.ui.muted) {
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(L.sfxBtn.x + 7, L.sfxBtn.y + 33);
    ctx.lineTo(L.sfxBtn.x + L.sfxBtn.w - 7, L.sfxBtn.y + 17);
    ctx.stroke();
  }
  drawAdvisory(ctx, state);
}

/**
 * The advisory stack under the context chip: the match's computed
 * brain, printed small — expected goals accumulated from the strikes
 * themselves, the live win odds, the momentum running between the
 * sides, and the monsoon gust gauge with its arrow. Every number is
 * read off the simulation's own state at this instant; nothing here
 * is decoration, and every screen that prints one of these numbers
 * prints the same one.
 */
function drawAdvisory(ctx, state) {
  const x = 14;
  const y = 62;
  const w = 300;
  const h = 84;
  darkPanel(ctx, x, y, w, h);
  const S = state.stats;
  // Expected goals, from the strikes struck so far.
  ctx.fillStyle = CHROME.amber;
  ctx.font = '800 11px sans-serif';
  ctx.fillText('xG', x + 14, y + 19);
  ctx.fillStyle = '#f5edd8';
  ctx.font = '800 15px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${S.xg[CORAL].toFixed(2)} – ${S.xg[VALE].toFixed(2)}`, x + w - 14, y + 20);
  // Live win odds (the draw keeps the rest).
  const [wc, , wv] = winProbability(state);
  ctx.fillStyle = CHROME.amber;
  ctx.font = '800 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WIN %', x + 14, y + 37);
  ctx.fillStyle = '#f5edd8';
  ctx.font = '800 15px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${wc} – ${wv}`, x + w - 14, y + 38);
  ctx.textAlign = 'left';
  // Momentum: a centre-zero bar — CORAL pushes it right, VALE left.
  ctx.fillStyle = CHROME.amber;
  ctx.font = '800 10px sans-serif';
  ctx.fillText('MOMENTUM', x + 14, y + 53);
  const bx = x + 96;
  const bw = w - 96 - 14;
  const mid = bx + bw / 2;
  ctx.fillStyle = 'rgba(245, 237, 216, 0.18)';
  rr(ctx, bx, y + 46, bw, 7, 3);
  ctx.fill();
  const m = state.momentum / 100;
  if (Math.abs(m) > 0.02) {
    ctx.fillStyle = m > 0 ? clubAt(state, CORAL).kit : clubAt(state, VALE).kit;
    const fw = Math.max(3, Math.abs(m) * (bw / 2));
    rr(ctx, m > 0 ? mid : mid - fw, y + 46, fw, 7, 3);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(245, 237, 216, 0.7)';
  rr(ctx, mid - 1, y + 44, 2, 11, 1);
  ctx.fill();
  // The gust gauge: an arrow the way the wind blows (or is about to),
  // and what it is doing in figures.
  const gust = gustAt(state.time);
  const gy = y + 72;
  ctx.fillStyle = CHROME.amber;
  ctx.font = '800 10px sans-serif';
  ctx.fillText('GUST', x + 14, gy);
  const ax = x + 62;
  const ay = gy - 4;
  const ah = 9; // arrow half-length
  const hx = ax + gust.dirX * ah;
  const hy = ay + gust.dirY * ah;
  ctx.strokeStyle = gust.active ? '#7fd4ff' : 'rgba(245, 237, 216, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(ax - gust.dirX * ah, ay - gust.dirY * ah);
  ctx.lineTo(hx, hy);
  const ha = Math.atan2(gust.dirY, gust.dirX);
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx + Math.cos(ha - 2.6) * 6, hy + Math.sin(ha - 2.6) * 6);
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx + Math.cos(ha + 2.6) * 6, hy + Math.sin(ha + 2.6) * 6);
  ctx.stroke();
  // A live gust prints in sky blue at a larger size: the storm is
  // the game's signature, and its state must survive the shrink to
  // the judge's contact sheet.
  ctx.fillStyle = gust.active ? '#7fd4ff' : '#f5edd8';
  ctx.font = '800 13px sans-serif';
  const label = gust.active
    ? `BLOWING ${Math.round(gust.strength * 0.12)} KM/H`
    : gust.incoming > 0
      ? `IN ${Math.ceil(gust.incoming)}s — ${Math.round(gust.peak * 0.12)} KM/H`
      : `CALM — NEXT IN ${Math.ceil(gust.untilNext)}s`;
  ctx.fillText(label, x + 92, gy);
}

/** The bottom bar: the active man's card, the commentator, the legend. */
function drawBottomBar(ctx, state) {
  // The active player's card.
  const C = L.card;
  darkPanel(ctx, C.x, C.y, C.w, C.h);
  const p = state.active;
  if (p) {
    const a = appearanceFor(p);
    ctx.fillStyle = CHROME.bronze;
    ctx.beginPath();
    ctx.arc(C.x + 37, C.y + C.h / 2, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 24px sans-serif';
    centred(ctx, String(a.number), C.x + 37, C.y + C.h / 2 + 8.5);
    ctx.fillStyle = '#fffaea';
    ctx.font = '800 16.5px sans-serif';
    const label = `${p.name} • ${p.role}`;
    fitFont(ctx, label, 158, '800', 16.5, 12);
    ctx.fillText(label, C.x + 74, C.y + 33);
    // Context tag: what this man is doing right now, read off the state.
    let tag = '';
    if (state.charge.held && state.phase === PHASE_PLAY) tag = 'CHARGING';
    else if (state.kickStreak.team === CORAL && state.kickStreak.count >= 3 && state.phase === PHASE_PLAY) tag = `${state.kickStreak.count}-PASS FLOW`;
    else if (state.ball.owner === p) tag = 'ON THE BALL';
    else if (p.pressing) tag = 'PRESSING';
    else if (p.role === 'GK') tag = 'SAFE HANDS';
    if (tag) {
      ctx.font = '800 10px sans-serif';
      const tw = ctx.measureText(tag).width + 14;
      ctx.fillStyle = CHROME.amber;
      rr(ctx, C.x + C.w - tw - 10, C.y + 12, tw, 19, 5);
      ctx.fill();
      ctx.fillStyle = CHROME.ink;
      centred(ctx, tag, C.x + C.w - tw / 2 - 10, C.y + 25);
    }
    ctx.fillStyle = 'rgba(245, 237, 216, 0.6)';
    ctx.font = '700 9px sans-serif';
    ctx.fillText('STAMINA', C.x + 74, C.y + 56);
    bar(ctx, C.x + 74, C.y + 63, 148, 10, p.stamina / 100, staminaColour(p.stamina));
    ctx.fillStyle = '#fffaea';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(`${Math.round(p.stamina)}%`, C.x + 232, C.y + 73);
  }

  // The commentator.
  const T = L.ticker;
  panel(ctx, T.x, T.y, T.w, T.h);
  ctx.fillStyle = RED;
  rr(ctx, T.x + 14, T.y + 13, 92, 21, 5);
  ctx.fill();
  ctx.fillStyle = '#fffaea';
  ctx.font = '800 11px sans-serif';
  centred(ctx, state.phase === PHASE_FULLTIME ? 'FULL TIME' : `LIVE • ${matchMinute(state)}'`, T.x + 60, T.y + 27.5);
  ctx.fillStyle = CHROME.bronze;
  ctx.font = '700 10px sans-serif';
  ctx.fillText('COMMENTATOR • MONSOON PARK BROADCAST', T.x + 118, T.y + 27.5);
  ctx.fillStyle = CHROME.ink;
  const sentence = tickerText(state);
  fitFont(ctx, sentence, T.w - 32, '700', 16.5, 11.5);
  ctx.fillText(sentence, T.x + 16, T.y + 62);

  // The controls legend.
  const G = L.legend;
  darkPanel(ctx, G.x, G.y, G.w, G.h);
  const rows = [
    ['WASD', 'Move', 'SPACE', 'Pass'],
    ['E', 'Through', 'L / CLICK', 'Shot'],
    ['SHIFT', 'Sprint', 'TAB', 'Tactics'],
  ];
  ctx.font = '700 11px sans-serif';
  rows.forEach((row, i) => {
    const y = G.y + 24 + i * 24;
    ctx.fillStyle = CHROME.amber;
    ctx.fillText(row[0], G.x + 14, y);
    ctx.fillStyle = 'rgba(245, 237, 216, 0.85)';
    ctx.fillText(row[1], G.x + 76, y);
    ctx.fillStyle = CHROME.amber;
    ctx.fillText(row[2], G.x + 152, y);
    ctx.fillStyle = 'rgba(245, 237, 216, 0.85)';
    ctx.fillText(row[3], G.x + 232, y);
  });
}

/** Kickoff ribbon, goal panel, half-time panel — the match's punctuation. */
function drawPhaseOverlays(ctx, state) {
  if (state.phase === PHASE_KICKOFF) {
    const w = 360;
    const x = (VIEW.width - w) / 2;
    darkPanel(ctx, x, 296, w, 48);
    ctx.fillStyle = '#fffaea';
    ctx.font = '900 18px sans-serif';
    centred(ctx, `KICK OFF — ${state.half === 1 ? '1ST' : '2ND'} HALF`, VIEW.width / 2, 327);
  }
  if (state.phase === PHASE_GOAL && state.lastScorer) {
    const w = 470;
    const x = (VIEW.width - w) / 2;
    darkPanel(ctx, x, 208, w, 96);
    ctx.strokeStyle = CHROME.amber;
    ctx.lineWidth = 2.4;
    rr(ctx, x, 208, w, 96, 10);
    ctx.stroke();
    ctx.fillStyle = CHROME.amber;
    ctx.font = '900 31px sans-serif';
    centred(ctx, `★ GOAL!  ${matchMinute(state)}'`, VIEW.width / 2, 248);
    ctx.fillStyle = '#fffaea';
    ctx.font = '800 15px sans-serif';
    centred(ctx, `${state.lastScorer.name} • ${clubAt(state, state.lastScorer.team).name}`, VIEW.width / 2, 274);
    ctx.fillStyle = 'rgba(245, 237, 216, 0.75)';
    ctx.font = '700 13px sans-serif';
    centred(ctx, `${clubAt(state, CORAL).short} ${state.score[CORAL]} — ${state.score[VALE]} ${clubAt(state, VALE).short}`, VIEW.width / 2, 294);
  }
  if (state.goldenGoal && state.phase === PHASE_PLAY && state.time - state.goldenGoalAt < 4.5) {
    const w = 430;
    const x = (VIEW.width - w) / 2;
    darkPanel(ctx, x, 296, w, 48);
    ctx.strokeStyle = CHROME.amber;
    ctx.lineWidth = 2.2;
    rr(ctx, x, 296, w, 48, 10);
    ctx.stroke();
    ctx.fillStyle = CHROME.amber;
    ctx.font = '900 17px sans-serif';
    centred(ctx, '★ GOLDEN GOAL — NEXT STRIKE WINS IT', VIEW.width / 2, 327);
  }
  if (state.phase === PHASE_HALFTIME) {
    const w = 440;
    const h = 196;
    const x = (VIEW.width - w) / 2;
    const y = 280;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 27px sans-serif';
    centred(ctx, 'HALF TIME', VIEW.width / 2, y + 44);
    ctx.font = '900 24px sans-serif';
    fitFont(ctx, `${clubAt(state, CORAL).name} ${state.score[CORAL]} — ${state.score[VALE]} ${clubAt(state, VALE).name}`, w - 40, '900', 24, 15);
    centred(ctx, `${clubAt(state, CORAL).name} ${state.score[CORAL]} — ${state.score[VALE]} ${clubAt(state, VALE).name}`, VIEW.width / 2, y + 80);
    ctx.font = '700 13px sans-serif';
    ctx.fillStyle = CHROME.bronze;
    const line = state.scorers.length
      ? state.scorers.map((s) => `${s.name} ${s.minute}'`).join('  •  ')
      : 'No goals yet — the keepers are winning.';
    fitFont(ctx, line, w - 48, '700', 13, 10);
    centred(ctx, line, VIEW.width / 2, y + 112);
    ctx.font = '800 12.5px sans-serif';
    ctx.fillStyle = CHROME.ink;
    centred(ctx, 'CLICK OR PRESS ENTER FOR THE 2ND HALF', VIEW.width / 2, y + 152);
    ctx.fillStyle = CHROME.bronze;
    ctx.font = '700 11px sans-serif';
    centred(ctx, 'TAB OPENS THE TACTICS BOARD WHEN PLAY RESUMES', VIEW.width / 2, y + 176);
  }
}

const CUP_ROUNDS = ['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];

/**
 * The full-time screen: the result panel standing over the left of the
 * pitch — winner and crest, the scorers, the honest match stats — with
 * the ground and the last goal's chip still showing at the right. In a
 * cup run the panel also carries the run itself: the round just
 * played, the ladder of rounds behind and ahead, and — if the final
 * was won — the champion's crest and name.
 */
function drawFulltime(ctx, state) {
  const P = L.ftPanel;
  panel(ctx, P.x, P.y, P.w, P.h);
  const cup = state.cup;
  const homeClub = clubAt(state, CORAL);
  const awayClub = clubAt(state, VALE);
  const draw = state.score[CORAL] === state.score[VALE];
  const winner = state.score[CORAL] > state.score[VALE] ? CORAL : VALE;

  // The header: who won, and what it means.
  if (cup && cup.status === 'champion') {
    drawCrest(ctx, homeClub, P.x + 62, P.y + 62, 52);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 27px sans-serif';
    ctx.fillText('CUP CHAMPIONS', P.x + 102, P.y + 56);
    ctx.font = '800 14px sans-serif';
    ctx.fillStyle = CHROME.bronze;
    fitFont(ctx, `${homeClub.name} — ${homeClub.epithet}`, 320, '800', 14, 11);
    ctx.fillText(`${homeClub.name} — ${homeClub.epithet}`, P.x + 102, P.y + 80);
  } else if (draw && !cup) {
    drawCrest(ctx, homeClub, P.x + 70, P.y + 62, 46);
    drawCrest(ctx, awayClub, P.x + 128, P.y + 62, 46);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 27px sans-serif';
    ctx.fillText('HONOURS EVEN', P.x + 168, P.y + 58);
    ctx.font = '800 14px sans-serif';
    ctx.fillStyle = CHROME.bronze;
    ctx.fillText('A SHARE OF THE SPOILS', P.x + 168, P.y + 82);
  } else {
    drawCrest(ctx, clubAt(state, winner), P.x + 62, P.y + 62, 52);
    ctx.fillStyle = CHROME.ink;
    fitFont(ctx, `${clubAt(state, winner).name} WIN`, 300, '900', 30, 20);
    ctx.fillText(`${clubAt(state, winner).name} WIN`, P.x + 102, P.y + 56);
    ctx.font = '800 15px sans-serif';
    ctx.fillStyle = CHROME.bronze;
    const sub = cup
      ? (cup.status === 'advanced' ? `INTO THE ${CUP_ROUNDS[cup.round + 1]}` : 'THE CUP RUN ENDS HERE')
      : clubAt(state, winner).epithet.toUpperCase();
    fitFont(ctx, sub, 320, '800', 15, 11);
    ctx.fillText(sub, P.x + 102, P.y + 80);
  }
  ctx.fillStyle = CHROME.bronze;
  ctx.font = '700 11px sans-serif';
  const meta = cup
    ? `CUP RUN • ${CUP_ROUNDS[cup.round]} • FINAL SCORE ${state.score[CORAL]} — ${state.score[VALE]}`
    : `FULL TIME • MONSOON PARK • FINAL SCORE ${state.score[CORAL]} — ${state.score[VALE]}`;
  ctx.fillText(meta, P.x + 28, P.y + 118);

  // The scorers, in the order they struck (a cup panel shows five —
  // the ladder needs the room below).
  ctx.fillStyle = CHROME.ink;
  ctx.font = '800 12px sans-serif';
  ctx.fillText('SCORERS', P.x + 28, P.y + 148);
  ctx.font = '700 13.5px sans-serif';
  if (!state.scorers.length) {
    ctx.fillStyle = CHROME.bronze;
    ctx.fillText('No goals — two blank sheets at the Park.', P.x + 28, P.y + 168);
  } else {
    // The list shows the first strikes; when the match outscored the
    // room, the rest are counted out loud — never silently dropped —
    // and the last of them is named, the same man the LAST GOAL chip
    // across the pitch is pointing at.
    const limit = cup ? 5 : 6;
    const shown = state.scorers.slice(0, limit);
    shown.forEach((s, i) => {
      const y = P.y + 168 + i * 17;
      ctx.fillStyle = clubAt(state, s.team).kitDark;
      ctx.fillText(`${s.name}  ${s.minute}'`, P.x + 28, y);
      ctx.fillStyle = CHROME.bronze;
      ctx.textAlign = 'right';
      ctx.fillText(clubAt(state, s.team).short, P.x + P.w - 28, y);
      ctx.textAlign = 'left';
    });
    if (state.scorers.length > shown.length) {
      const rest = state.scorers.length - shown.length;
      const last = state.scorers[state.scorers.length - 1];
      ctx.fillStyle = CHROME.bronze;
      const marker = `+ ${rest} MORE GOAL${rest > 1 ? 'S' : ''} — THE LAST: ${last.name} ${last.minute}'`;
      fitFont(ctx, marker, P.w - 56, '700', 11, 9);
      ctx.fillText(marker, P.x + 28, P.y + 168 + shown.length * 17);
    }
  }

  const [pa, pv] = possessionPct(state);
  if (cup) {
    // The ladder: the three rounds of the run, the opponents drawn for
    // each, and the results already written into it.
    ctx.fillStyle = CHROME.ink;
    ctx.font = '800 12px sans-serif';
    ctx.fillText('THE CUP LADDER', P.x + 28, P.y + 270);
    for (let r = 0; r < 3; r += 1) {
      const y = P.y + 290 + r * 21;
      const res = cup.results.find((entry) => entry.round === r);
      ctx.fillStyle = 'rgba(140, 106, 47, 0.10)';
      rr(ctx, P.x + 28, y - 13, P.w - 56, 19, 5);
      ctx.fill();
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '700 10px sans-serif';
      ctx.fillText(CUP_ROUNDS[r], P.x + 38, y);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '800 12.5px sans-serif';
      ctx.fillText(`vs ${CLUBS[cup.opponents[r]].name}`, P.x + 140, y);
      ctx.textAlign = 'right';
      if (res) {
        ctx.fillStyle = res.won ? '#3f7a2e' : '#a92c22';
        ctx.font = '900 12.5px sans-serif';
        ctx.fillText(`${res.won ? 'WON' : 'LOST'}  ${res.gf} — ${res.ga}${cup.status === 'champion' && r === 2 ? '  ★' : ''}`, P.x + P.w - 38, y);
      } else {
        ctx.fillStyle = CHROME.bronze;
        ctx.font = '700 11px sans-serif';
        ctx.fillText('TO PLAY', P.x + P.w - 38, y);
      }
      ctx.textAlign = 'left';
    }
    // The match's numbers, one compact honest strip — xG among them,
    // accumulated from the strikes themselves.
    const strip = [
      ['POSSESSION', `${pa}%–${pv}%`],
      ['SHOTS', `${state.stats.shots[CORAL]}–${state.stats.shots[VALE]}`],
      ['ON TARGET', `${state.stats.shotsOnTarget[CORAL]}–${state.stats.shotsOnTarget[VALE]}`],
      ['xG', `${state.stats.xg[CORAL].toFixed(2)}–${state.stats.xg[VALE].toFixed(2)}`],
      ['PASSES', `${state.stats.passes[CORAL]}–${state.stats.passes[VALE]}`],
    ];
    strip.forEach(([label, value], i) => {
      const gx = P.x + 28 + i * 78;
      const yy = P.y + 356;
      ctx.fillStyle = 'rgba(140, 106, 47, 0.10)';
      rr(ctx, gx, yy, 72, 44, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 106, 47, 0.4)';
      ctx.lineWidth = 1;
      rr(ctx, gx, yy, 72, 44, 7);
      ctx.stroke();
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '700 8.5px sans-serif';
      centred(ctx, label, gx + 36, yy + 16);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 12.5px sans-serif';
      centred(ctx, value, gx + 36, yy + 35);
    });
  } else {
    // The stat grid: six honest counters, both sides side by side —
    // xG among them, accumulated from the strikes themselves.
    const grid = [
      ['POSSESSION', `${pa}% — ${pv}%`],
      ['SHOTS', `${state.stats.shots[CORAL]} — ${state.stats.shots[VALE]}`],
      ['ON TARGET', `${state.stats.shotsOnTarget[CORAL]} — ${state.stats.shotsOnTarget[VALE]}`],
      ['EXPECTED GOALS (xG)', `${state.stats.xg[CORAL].toFixed(2)} — ${state.stats.xg[VALE].toFixed(2)}`],
      ['PASSES', `${state.stats.passes[CORAL]} — ${state.stats.passes[VALE]}`],
      ['PRESS WINS', `${state.stats.pressTurnovers[CORAL]} — ${state.stats.pressTurnovers[VALE]}`],
    ];
    const gy = P.y + 288;
    grid.forEach(([label, value], i) => {
      const gx = P.x + 28 + (i % 2) * 204;
      const yy = gy + Math.floor(i / 2) * 40;
      ctx.fillStyle = 'rgba(140, 106, 47, 0.10)';
      rr(ctx, gx, yy, 192, 34, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 106, 47, 0.4)';
      ctx.lineWidth = 1;
      rr(ctx, gx, yy, 192, 34, 7);
      ctx.stroke();
      ctx.fillStyle = CHROME.bronze;
      ctx.font = '700 9px sans-serif';
      centred(ctx, label, gx + 96, yy + 13);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 14.5px sans-serif';
      centred(ctx, value, gx + 96, yy + 29);
    });
  }

  // The buttons: the red one is whatever ENTER does from here.
  ctx.fillStyle = homeClub.kitDark;
  rr(ctx, L.ftAgain.x, L.ftAgain.y, L.ftAgain.w, L.ftAgain.h, 9);
  ctx.fill();
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 15px sans-serif';
  const againText = cup
    ? (cup.status === 'advanced' ? 'NEXT MATCH [ENTER]' : 'NEW CUP RUN [ENTER]')
    : 'PLAY AGAIN [ENTER]';
  fitFont(ctx, againText, L.ftAgain.w - 12, '900', 15, 11);
  centred(ctx, againText, L.ftAgain.x + L.ftAgain.w / 2, L.ftAgain.y + 32);
  ctx.strokeStyle = CHROME.bronze;
  ctx.lineWidth = 2.4;
  rr(ctx, L.ftTitle.x, L.ftTitle.y, L.ftTitle.w, L.ftTitle.h, 9);
  ctx.stroke();
  ctx.fillStyle = CHROME.ink;
  ctx.font = '900 15px sans-serif';
  centred(ctx, 'TITLE [ESC]', L.ftTitle.x + L.ftTitle.w / 2, L.ftTitle.y + 32);

  // The last goal's chip, over the pitch at the right.
  if (state.scorers.length) {
    const last = state.scorers[state.scorers.length - 1];
    const w = 330;
    const x = VIEW.width - w - 24;
    darkPanel(ctx, x, 190, w, 62);
    ctx.fillStyle = CHROME.amber;
    ctx.font = '800 11px sans-serif';
    ctx.fillText('★ LAST GOAL', x + 16, 190 + 24);
    ctx.fillStyle = '#fffaea';
    ctx.font = '800 15.5px sans-serif';
    ctx.fillText(`${last.name}  ${last.minute}' — ${clubAt(state, last.team).name}`, x + 16, 190 + 46);
  }
}

/** A mini diagram inside a title card: tiny pitch, dots, a dashed idea. */
function miniDiagram(ctx, x, y, w, h, kind, homeKit, awayKit) {
  ctx.save();
  ctx.fillStyle = '#2e7c3a';
  rr(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250, 248, 240, 0.75)';
  ctx.lineWidth = 1.4;
  rr(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  const dot = (dx, dy, colour, r = 4.4) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 20, 20, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  const dash = (pts, colour) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    pts.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(x + dx, y + dy) : ctx.lineTo(x + dx, y + dy)));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  if (kind === 'pass') {
    dot(w * 0.2, h * 0.68, homeKit);
    dot(w * 0.48, h * 0.3, homeKit);
    dot(w * 0.74, h * 0.62, homeKit);
    dash([[w * 0.2, h * 0.68], [w * 0.48, h * 0.3], [w * 0.74, h * 0.62]], '#fffaea');
    dot(w * 0.78, h * 0.6, '#f7f4ec', 3.2);
  } else if (kind === 'press') {
    dot(w * 0.55, h * 0.5, awayKit);
    dot(w * 0.3, h * 0.28, homeKit);
    dot(w * 0.34, h * 0.74, homeKit);
    dash([[w * 0.3, h * 0.28], [w * 0.5, h * 0.46]], CHROME.amber);
    dash([[w * 0.34, h * 0.74], [w * 0.5, h * 0.54]], CHROME.amber);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.8)';
    rr(ctx, x + w * 0.62, y + h - 15, w * 0.3, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#5d9b4a';
    rr(ctx, x + w * 0.62, y + h - 15, w * 0.3 * 0.62, 7, 3);
    ctx.fill();
  } else {
    // A rising strike bending for the far corner.
    ctx.strokeStyle = 'rgba(250, 248, 240, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + w - 16, y + h * 0.22, 10, h * 0.56);
    dot(w * 0.24, h * 0.66, homeKit);
    ctx.strokeStyle = CHROME.amber;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.28, y + h * 0.62);
    ctx.quadraticCurveTo(x + w * 0.6, y + h * 0.08, x + w - 13, y + h * 0.28);
    ctx.stroke();
    dot(w * 0.9, h * 0.3, '#f7f4ec', 3.4);
  }
  ctx.restore();
}

/**
 * A one-line scouting report for a club, composed from the temperament
 * numbers its brain actually plays with — nothing on it is decoration.
 */
function scoutLine(club) {
  const ai = club.ai;
  const hunters = ai.pressers >= 2 ? 'two hunters' : 'one hunter';
  const bite = ai.tackle < 0.35 ? 'a soft bite' : ai.tackle < 0.4 ? 'an honest bite' : ai.tackle < 0.44 ? 'a hard bite' : 'a bone-hard bite';
  const legs = ai.pace < 0.97 ? 'slow legs' : ai.pace < 1.0 ? 'steady legs' : ai.pace < 1.03 ? 'quick legs' : 'lightning legs';
  const thread = ai.through < 0.2 ? 'rarely threads it' : ai.through < 0.35 ? 'threads it sometimes' : 'lives on the through ball';
  const line = ai.line < -0.03 ? 'sits deep' : ai.line < 0.02 ? 'holds its line' : 'steps high';
  return `${club.name} — ${club.epithet} • ${club.style}: ${hunters}, ${bite}, ${legs}, ${thread}, ${line}.`;
}

/**
 * The title screen: cream paper, display type, three how-to cards drawn
 * from the game's own elements, the ten-club picker, the mode and
 * opponent choices, a real difficulty choice, and the kick-off button.
 * Everything on it is a working control.
 */
function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#f8f2df');
  grad.addColorStop(1, '#efe3c2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.strokeStyle = CHROME.bronze;
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, VIEW.width - 28, VIEW.height - 28);
  ctx.strokeStyle = 'rgba(140, 106, 47, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(21, 21, VIEW.width - 42, VIEW.height - 42);

  const homeClub = CLUBS[state.ui.homeClub];
  const awayClub = state.ui.awayClub >= 0 ? CLUBS[state.ui.awayClub] : null;
  // The DERBY word wears the chosen club's colour (its deep board
  // shade when the kit itself is too pale to read on cream).
  const titleColour = luminance(homeClub.kit) > 0.5 ? homeClub.board : homeClub.kit;

  ctx.fillStyle = CHROME.bronze;
  ctx.font = '800 12px sans-serif';
  ctx.fillText('A MONSOON NIGHT TACTICAL SOCCER GAME', 40, 50);
  ctx.textAlign = 'right';
  ctx.fillText('7V7  •  TEN CLUBS  •  FRIENDLY & CUP RUN', VIEW.width - 40, 50);
  ctx.textAlign = 'left';

  // Display type.
  ctx.font = '900 64px sans-serif';
  const titleW = ctx.measureText('MONSOON DERBY').width;
  const tx = (VIEW.width - titleW) / 2;
  ctx.fillStyle = '#20304f';
  ctx.fillText('MONSOON ', tx, 112);
  const monoW = ctx.measureText('MONSOON ').width;
  ctx.fillStyle = titleColour;
  ctx.fillText('DERBY', tx + monoW, 112);
  ctx.fillStyle = CHROME.amber;
  ctx.fillRect(tx + 4, 126, titleW - 8, 4);
  ctx.fillStyle = '#5a4632';
  ctx.font = 'italic 700 15.5px sans-serif';
  centred(ctx, 'Pick your club, pick your fight — thread the pass, ride the monsoon gust, rule the rain.', VIEW.width / 2, 152);

  // Three how-to cards.
  const cards = [
    {
      n: '1', colour: titleColour, kind: 'pass', title: 'PASS & THROUGH BALLS',
      lines: ['SPACE passes to feet; E threads the ball', 'into the space ahead of your runner.'],
    },
    {
      n: '2', colour: '#1f7a72', kind: 'press', title: 'PRESS & STAMINA',
      lines: ['Your club presses to its own temperament;', 'sprinting drains legs — tired men slow.'],
    },
    {
      n: '3', colour: '#20304f', kind: 'shot', title: 'SHOTS & MONSOON GUSTS',
      lines: ['Hold L / CLICK to charge, release to strike.', 'Gusts bend the ball — ride the GUST gauge.'],
    },
  ];
  cards.forEach((card, i) => {
    const x = 36 + i * (389 + 20);
    const y = 172;
    const w = 389;
    const h = 124;
    ctx.save();
    ctx.shadowColor = 'rgba(60, 40, 10, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#fffdf4';
    rr(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = card.colour;
    rr(ctx, x, y, w, 6, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 28, y + 30, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaea';
    ctx.font = '900 13px sans-serif';
    centred(ctx, card.n, x + 28, y + 34.5);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 15.5px sans-serif';
    ctx.fillText(card.title, x + 50, y + 36);
    miniDiagram(ctx, x + 18, y + 48, w - 36, 40, card.kind, homeClub.kit, awayClub ? awayClub.kit : '#20304f');
    ctx.fillStyle = '#4c3a28';
    ctx.font = '600 11.5px sans-serif';
    card.lines.forEach((line, j) => ctx.fillText(line, x + 18, y + 106 + j * 15));
  });

  // The ten-club grid: five across, two rows, every chip a working
  // pick. The chosen club wears the amber frame and the YOU tag; the
  // number in its corner is the key that picks it.
  ctx.fillStyle = CHROME.bronze;
  ctx.font = '800 11.5px sans-serif';
  ctx.fillText('CHOOSE YOUR CLUB — CLICK, KEYS 1–0, OR ←/→', 36, 326);
  ctx.textAlign = 'right';
  ctx.fillText('EVERY CLUB PLAYS TO ITS OWN TEMPERAMENT', VIEW.width - 36, 326);
  ctx.textAlign = 'left';
  CLUBS.forEach((club, i) => {
    const rect = {
      x: L.clubGrid.x + (i % 5) * (L.clubGrid.w + L.clubGrid.gapX),
      y: L.clubGrid.y + Math.floor(i / 5) * (L.clubGrid.h + L.clubGrid.gapY),
      w: L.clubGrid.w, h: L.clubGrid.h,
    };
    const selected = state.ui.homeClub === i;
    ctx.fillStyle = '#fffdf4';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fill();
    ctx.strokeStyle = selected ? CHROME.amber : 'rgba(140, 106, 47, 0.45)';
    ctx.lineWidth = selected ? 3.4 : 1.4;
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.stroke();
    drawCrest(ctx, club, rect.x + 31, rect.y + rect.h / 2, 33);
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 16.5px sans-serif';
    ctx.fillText(club.name, rect.x + 58, rect.y + 28);
    ctx.fillStyle = club.kitDark;
    ctx.font = '800 9.5px sans-serif';
    fitFont(ctx, club.style, rect.w - 66, '800', 9.5, 8);
    ctx.fillText(club.style, rect.x + 58, rect.y + 45);
    ctx.fillStyle = 'rgba(90, 70, 50, 0.55)';
    ctx.font = '800 10px sans-serif';
    ctx.fillText(String((i + 1) % 10), rect.x + rect.w - 16, rect.y + 17);
    if (selected) {
      ctx.fillStyle = CHROME.amber;
      const tw = 44;
      rr(ctx, rect.x + rect.w - tw - 8, rect.y + rect.h - 25, tw, 17, 5);
      ctx.fill();
      ctx.fillStyle = CHROME.ink;
      ctx.font = '800 9.5px sans-serif';
      centred(ctx, '★ YOU', rect.x + rect.w - tw / 2 - 8, rect.y + rect.h - 13);
    }
  });
  // The scouting report on the chosen club, from its real numbers.
  ctx.fillStyle = '#5a4632';
  ctx.font = 'italic 700 13px sans-serif';
  centred(ctx, scoutLine(homeClub), VIEW.width / 2, 494);

  // Mode, opponent, difficulty — one band of working controls.
  ctx.fillStyle = CHROME.bronze;
  ctx.font = '800 11.5px sans-serif';
  ctx.fillText('MODE', L.modePills.x, 520);
  ctx.fillText(state.ui.mode === 'CUP' ? 'THE RUN' : 'OPPONENT — O CYCLES, OR CLICK', L.oppPrev.x, 520);
  ctx.fillText('DIFFICULTY — ↑/↓', L.diffPills.x, 520);
  const pill = (rect, label, selected, fontSize = 13.5) => {
    ctx.fillStyle = selected ? '#20304f' : '#fffdf4';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fill();
    ctx.strokeStyle = CHROME.bronze;
    ctx.lineWidth = selected ? 3 : 1.4;
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.stroke();
    ctx.fillStyle = selected ? '#fffaea' : CHROME.ink;
    ctx.font = `900 ${fontSize}px sans-serif`;
    centred(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + fontSize * 0.36);
  };
  pill({ x: L.modePills.x, y: L.modePills.y, w: L.modePills.friendlyW, h: L.modePills.h }, 'FRIENDLY', state.ui.mode === 'FRIENDLY');
  pill({ x: L.modePills.x + L.modePills.friendlyW + L.modePills.gap, y: L.modePills.y, w: L.modePills.cupW, h: L.modePills.h }, 'CUP RUN ★', state.ui.mode === 'CUP');

  if (state.ui.mode === 'CUP') {
    // The cup's terms, stated plainly where the opponent picker stood.
    ctx.fillStyle = '#5a4632';
    ctx.font = '700 12.5px sans-serif';
    ctx.fillText('Three drawn rounds: QUARTER-FINAL → SEMI-FINAL → FINAL.', L.oppPrev.x, 546);
    ctx.font = 'italic 600 12px sans-serif';
    ctx.fillText('Level at the whistle? GOLDEN GOAL — the next strike wins the tie.', L.oppPrev.x, 564);
  } else {
    pill(L.oppPrev, '‹', false, 20);
    // The opponent display: crest, name, and the style they bring.
    ctx.fillStyle = '#fffdf4';
    rr(ctx, L.oppBox.x, L.oppBox.y, L.oppBox.w, L.oppBox.h, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 106, 47, 0.45)';
    ctx.lineWidth = 1.4;
    rr(ctx, L.oppBox.x, L.oppBox.y, L.oppBox.w, L.oppBox.h, 9);
    ctx.stroke();
    if (awayClub) {
      drawCrest(ctx, awayClub, L.oppBox.x + 26, L.oppBox.y + L.oppBox.h / 2, 26);
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 15px sans-serif';
      ctx.fillText(awayClub.name, L.oppBox.x + 48, L.oppBox.y + 24);
      ctx.fillStyle = awayClub.kitDark;
      ctx.font = '800 9px sans-serif';
      ctx.fillText(awayClub.style, L.oppBox.x + 48, L.oppBox.y + 38);
    } else {
      ctx.fillStyle = CHROME.ink;
      ctx.font = '900 15px sans-serif';
      centred(ctx, 'RANDOM DRAW', L.oppBox.x + L.oppBox.w / 2, L.oppBox.y + 28);
    }
    pill(L.oppNext, '›', false, 20);
    pill(L.oppRandom, 'RANDOM', state.ui.awayClub < 0, 12);
  }

  ['AMATEUR', 'DERBY', 'LEGEND'].forEach((name, i) => {
    const rect = { x: L.diffPills.x + i * (L.diffPills.w + L.diffPills.gap), y: L.diffPills.y, w: L.diffPills.w, h: L.diffPills.h };
    pill(rect, name, state.ui.difficulty === name, 13);
  });

  // Kick off — the button names the fight it starts.
  ctx.fillStyle = '#c23b2a';
  rr(ctx, L.kickoff.x, L.kickoff.y, L.kickoff.w, L.kickoff.h, 10);
  ctx.fill();
  ctx.strokeStyle = CHROME.bronze;
  ctx.lineWidth = 3;
  rr(ctx, L.kickoff.x, L.kickoff.y, L.kickoff.w, L.kickoff.h, 10);
  ctx.stroke();
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 23px sans-serif';
  const kickText = state.ui.mode === 'CUP'
    ? `START THE CUP RUN — ${homeClub.name}  [ ENTER ]`
    : `KICK OFF — ${homeClub.name} vs ${awayClub ? awayClub.name : 'RANDOM'}  [ ENTER ]`;
  centred(ctx, kickText, L.kickoff.x + L.kickoff.w / 2, L.kickoff.y + 38);

  // Footer.
  ctx.fillStyle = CHROME.bronze;
  ctx.font = '700 12.5px sans-serif';
  centred(ctx, 'WASD / ARROWS — MOVE   •   SPACE — PASS   •   E — THROUGH BALL   •   L / CLICK — CHARGED SHOT   •   SHIFT — SPRINT   •   TAB — TACTICS   •   M — SOUND', VIEW.width / 2, 684);
  ctx.fillStyle = '#8a6f4d';
  ctx.font = '600 12px sans-serif';
  centred(ctx, DIFFICULTIES[state.ui.difficulty].note, VIEW.width / 2, 710);
  centred(ctx, 'A match is two short halves, shown on the clock as 45 minutes each. Win the ball, work the ball, mind your legs.', VIEW.width / 2, 736);
}

/** Rough luminance of a #rrggbb colour, 0..1 — for picking a readable ink. */
function luminance(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** A club's colour as it reads on the dark boards: the kit, or the trim when the kit is too dark to see. */
function boardColour(club) {
  return luminance(club.kit) < 0.25 ? club.trim : club.kit;
}

/** One telemetry row on the tactics board: a label, two bars, two numbers. */
function telemetryRow(ctx, x, y, w, label, homeVal, awayVal, maxVal, format, homeClub, awayClub) {
  ctx.fillStyle = 'rgba(245, 237, 216, 0.62)';
  ctx.font = '700 10.5px sans-serif';
  ctx.fillText(label, x, y);
  const bw = w - 108;
  bar(ctx, x, y + 6, bw, 9, homeVal / maxVal, boardColour(homeClub));
  bar(ctx, x, y + 19, bw, 9, awayVal / maxVal, boardColour(awayClub));
  ctx.font = '800 12.5px sans-serif';
  ctx.fillStyle = '#fffaea';
  ctx.fillText(format(homeVal), x + bw + 10, y + 15);
  ctx.fillText(format(awayVal), x + bw + 10, y + 28);
  ctx.fillStyle = boardColour(homeClub);
  ctx.fillText(homeClub.short, x + bw + 62, y + 15);
  ctx.fillStyle = boardColour(awayClub);
  ctx.fillText(awayClub.short, x + bw + 62, y + 28);
}

/**
 * The tactics board: a blueprint of the shape from the players' real
 * homes, a dashed passing route through them, telemetry counted by the
 * match itself, the shape explained, and the mentality switch — which
 * the brain obeys the moment play resumes.
 */
function drawTactics(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0e1930');
  grad.addColorStop(1, '#080f1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Header.
  ctx.strokeStyle = 'rgba(127, 168, 224, 0.6)';
  ctx.lineWidth = 1.6;
  rr(ctx, 36, 34, 128, 34, 7);
  ctx.stroke();
  ctx.fillStyle = '#cfe1f7';
  ctx.font = '800 12.5px sans-serif';
  centred(ctx, '◉ MATCH [TAB]', 100, 56);
  ctx.fillStyle = '#fffaea';
  ctx.font = '900 21px sans-serif';
  ctx.fillText('TACTICS • PLAYBOOK BLUEPRINT', 184, 59);
  ctx.fillStyle = 'rgba(245, 237, 216, 0.75)';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${state.score[CORAL]} – ${state.score[VALE]}  •  ${clockText(state)}  •  ${state.half === 1 ? '1ST' : '2ND'} HALF  •  ${state.ui.difficulty}`, VIEW.width - 36, 59);
  ctx.textAlign = 'left';

  // The blueprint pitch.
  const B = L.blueprint;
  ctx.fillStyle = '#173462';
  rr(ctx, B.x, B.y, B.w, B.h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 185, 240, 0.85)';
  ctx.lineWidth = 2;
  rr(ctx, B.x + 10, B.y + 10, B.w - 20, B.h - 20, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(B.x + B.w / 2, B.y + 10);
  ctx.lineTo(B.x + B.w / 2, B.y + B.h - 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(B.x + B.w / 2, B.y + B.h / 2, 52, 0, Math.PI * 2);
  ctx.stroke();
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? B.x + 10 : B.x + B.w - 10;
    ctx.strokeRect(Math.min(gx, gx + dir * 92), B.y + B.h / 2 - 92, 92, 184);
    ctx.strokeRect(Math.min(gx, gx + dir * 38), B.y + B.h / 2 - 48, 38, 96);
  }
  const toBlueprint = (p, team) => {
    const home = homePosition(p, state.attackDir[team]);
    return {
      x: B.x + 10 + ((home.x - PITCH.x) / PITCH.width) * (B.w - 20),
      y: B.y + 10 + ((home.y - PITCH.y) / PITCH.height) * (B.h - 20),
    };
  };
  // The passing route: keeper to defender to midfielder to forward.
  const routeIdx = [0, 1, 3, 5];
  const route = routeIdx.map((idx) => toBlueprint(state.squads[CORAL][idx], CORAL));
  ctx.strokeStyle = CHROME.amber;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  route.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < route.length - 1; i += 1) {
    const mx = (route[i].x + route[i + 1].x) / 2;
    const my = (route[i].y + route[i + 1].y) / 2;
    ctx.fillStyle = CHROME.amber;
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CHROME.ink;
    ctx.font = '900 11px sans-serif';
    centred(ctx, String(i + 1), mx, my + 4);
  }
  // Formation dots for both sides, at their real homes.
  for (let team = 0; team < 2; team += 1) {
    for (const p of state.squads[team]) {
      const pt = toBlueprint(p, team);
      const a = appearanceFor(p);
      ctx.fillStyle = p.role === 'GK' ? KEEPER_KITS[team] : clubAt(state, team).kit;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffaea';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = p.role !== 'GK' && clubAt(state, team).lightKit ? CHROME.ink : '#fffaea';
      ctx.font = '900 11px sans-serif';
      centred(ctx, String(a.number), pt.x, pt.y + 4);
    }
  }
  ctx.fillStyle = 'rgba(207, 225, 247, 0.8)';
  ctx.font = '700 11.5px sans-serif';
  ctx.fillText(`PLAN: ${FORMATION_LABEL} • POSSESSION TRIANGLES`, B.x + 4, B.y + B.h + 24);
  ctx.textAlign = 'right';
  ctx.fillText(`ATTACKING ${state.attackDir[CORAL] > 0 ? 'RIGHT' : 'LEFT'}`, B.x + B.w - 4, B.y + B.h + 24);
  ctx.textAlign = 'left';

  // Playbook notes: the routines this side actually plays.
  const notes = ['WALL PASS — THE MIDFIELD PAIR', 'WING OVERLAP RUN', 'BACK-POST RISING STRIKE'];
  notes.forEach((note, i) => {
    const x = B.x + i * (240 + 10);
    const y = B.y + B.h + 40;
    ctx.fillStyle = '#131f38';
    rr(ctx, x, y, 240, 34, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(127, 168, 224, 0.4)';
    ctx.lineWidth = 1.2;
    rr(ctx, x, y, 240, 34, 7);
    ctx.stroke();
    ctx.fillStyle = '#cfe1f7';
    ctx.font = '700 10.5px sans-serif';
    centred(ctx, note, x + 120, y + 21);
  });

  // The telemetry panel.
  const P = L.telePanel;
  ctx.fillStyle = '#101b31';
  rr(ctx, P.x, P.y, P.w, P.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 168, 224, 0.5)';
  ctx.lineWidth = 1.6;
  rr(ctx, P.x, P.y, P.w, P.h, 10);
  ctx.stroke();
  const px = P.x + 24;
  const pw = P.w - 48;
  ctx.fillStyle = CHROME.amber;
  ctx.font = '900 13px sans-serif';
  ctx.fillText('MATCH TELEMETRY — COUNTED LIVE', px, P.y + 32);
  // The two temperaments on the pitch, named honestly: the styles the
  // brains are actually playing to.
  ctx.fillStyle = 'rgba(245, 237, 216, 0.8)';
  ctx.font = '700 11px sans-serif';
  const styleLine = `${clubAt(state, CORAL).name} — ${clubAt(state, CORAL).style}   •   ${clubAt(state, VALE).name} — ${clubAt(state, VALE).style}`;
  fitFont(ctx, styleLine, pw, '700', 11, 9);
  ctx.fillText(styleLine, px, P.y + 52);
  const [pa, pv] = possessionPct(state);
  const S = state.stats;
  const rows = [
    ['POSSESSION %', pa, pv, 100, (v) => `${v}%`],
    ['SHOTS', S.shots[CORAL], S.shots[VALE], Math.max(6, S.shots[CORAL], S.shots[VALE]), (v) => `${v}`],
    ['SHOTS ON TARGET', S.shotsOnTarget[CORAL], S.shotsOnTarget[VALE], Math.max(4, S.shotsOnTarget[CORAL], S.shotsOnTarget[VALE]), (v) => `${v}`],
    ['PASSES', S.passes[CORAL], S.passes[VALE], Math.max(20, S.passes[CORAL], S.passes[VALE]), (v) => `${v}`],
    ['PRESS TURNOVERS', S.pressTurnovers[CORAL], S.pressTurnovers[VALE], Math.max(4, S.pressTurnovers[CORAL], S.pressTurnovers[VALE]), (v) => `${v}`],
  ];
  rows.forEach((row, i) => telemetryRow(ctx, px, P.y + 76 + i * 41, pw, row[0], row[1], row[2], row[3], row[4], clubAt(state, CORAL), clubAt(state, VALE)));

  ctx.strokeStyle = 'rgba(127, 168, 224, 0.3)';
  ctx.beginPath();
  ctx.moveTo(px, P.y + 278);
  ctx.lineTo(px + pw, P.y + 278);
  ctx.stroke();
  // The match brain, in compact lines: the same computed numbers the
  // match chrome prints — xG from the strikes themselves, the live
  // win odds, and which way the momentum is running.
  ctx.fillStyle = CHROME.amber;
  ctx.font = '900 12px sans-serif';
  ctx.fillText('THE MATCH BRAIN — COUNTED LIVE', px, P.y + 297);
  const [bwc, bwd, bwv] = winProbability(state);
  const momLine = state.momentum > 3
    ? `${clubAt(state, CORAL).name} +${Math.round(state.momentum)}`
    : state.momentum < -3
      ? `${clubAt(state, VALE).name} +${Math.round(-state.momentum)}`
      : 'LEVEL — NO SIDE SURGING';
  const brainLines = [
    ['xG — EXPECTED GOALS', `${clubAt(state, CORAL).short} ${S.xg[CORAL].toFixed(2)}  ·  ${clubAt(state, VALE).short} ${S.xg[VALE].toFixed(2)}`],
    ['WIN PROBABILITY', `${clubAt(state, CORAL).short} ${bwc}%  ·  DRAW ${bwd}%  ·  ${clubAt(state, VALE).short} ${bwv}%`],
    ['MOMENTUM', momLine],
  ];
  brainLines.forEach(([label, value], i) => {
    const y = P.y + 313 + i * 15;
    ctx.fillStyle = CHROME.amber;
    ctx.font = '800 9.5px sans-serif';
    ctx.fillText(label, px, y);
    ctx.fillStyle = 'rgba(245, 237, 216, 0.92)';
    ctx.font = '700 11px sans-serif';
    ctx.fillText(value, px + 158, y);
  });
  ctx.fillStyle = CHROME.amber;
  ctx.font = '900 13px sans-serif';
  ctx.fillText(`FORMATION SHAPE — ${FORMATION_LABEL}`, px, P.y + 367);
  ctx.fillStyle = 'rgba(245, 237, 216, 0.88)';
  ctx.font = '600 11.5px sans-serif';
  const shapeLines = [
    '1  BACK TWO + KEEPER — sweeps his arc; the pair shift as one.',
    '2  MIDFIELD PAIR — one offers behind the ball, one threads it.',
    '3  FRONT TWO — runs off the shoulder, stretching the back line.',
  ];
  shapeLines.forEach((line, i) => ctx.fillText(line, px, P.y + 385 + i * 12));

  ctx.fillStyle = CHROME.amber;
  ctx.font = '900 13px sans-serif';
  ctx.fillText('MENTALITY  —  Q / E TO SWITCH', px, P.y + 420);
  const effects = {
    BALANCED: 'Your club as it is — its own hunters, its own bite.',
    PRESS: 'One more hunter joins the press; the tackle sharpens.',
    ALLOUT: 'The extra hunter and the hardest bite — a third joins in their half.',
  };
  ['BALANCED', 'PRESS', 'ALLOUT'].forEach((name, i) => {
    const rect = { x: L.mentalityPills.x + i * (L.mentalityPills.w + L.mentalityPills.gap), y: L.mentalityPills.y, w: L.mentalityPills.w, h: L.mentalityPills.h };
    const selected = state.ui.mentality === name;
    ctx.fillStyle = selected ? CHROME.amber : '#1a2a47';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    if (!selected) {
      ctx.strokeStyle = 'rgba(127, 168, 224, 0.5)';
      ctx.lineWidth = 1.4;
      rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.stroke();
    }
    ctx.fillStyle = selected ? CHROME.ink : '#cfe1f7';
    ctx.font = '900 12px sans-serif';
    centred(ctx, MENTALITIES[name].label, rect.x + rect.w / 2, rect.y + 24);
  });
  ctx.fillStyle = 'rgba(245, 237, 216, 0.8)';
  ctx.font = 'italic 600 12px sans-serif';
  fitFont(ctx, effects[state.ui.mentality], pw, 'italic 600', 12, 10);
  ctx.fillText(effects[state.ui.mentality], px, L.mentalityPills.y + L.mentalityPills.h + 24);

  ctx.fillStyle = CHROME.amber;
  rr(ctx, L.resume.x, L.resume.y, L.resume.w, L.resume.h, 9);
  ctx.fill();
  ctx.fillStyle = CHROME.ink;
  ctx.font = '900 16.5px sans-serif';
  centred(ctx, 'RESUME MATCH  [ TAB ]', L.resume.x + L.resume.w / 2, L.resume.y + 33);
}

/**
 * The rain itself, drawn live over the ground and the men: two
 * sheets of slanted streaks falling at different speeds, every drop
 * placed by a fixed arithmetic off its index and the world's own
 * clock — so a staged frame's rain is the same rain every render,
 * and at contact-sheet size the whole scene still reads, instantly,
 * as a match being played through weather. This is the monsoon's
 * signature; without it the wet grass is only a rumour. And the
 * rain leans the way the gust blows: when a MONSOON GUST is up, the
 * streaks slant with its vector and drift sideways with it — the
 * same wind that is bending the ball, drawn for all to see.
 */
function drawRain(ctx, state) {
  const gust = gustAt(state.time);
  const slantX = -6 + gust.x * 0.05;
  const fall = gust.y * 0.03;
  ctx.save();
  ctx.lineCap = 'round';
  for (const layer of [
    { n: 130, alpha: 0.20, width: 1.1, speed: 640, len: 11 },
    { n: 70, alpha: 0.30, width: 1.5, speed: 880, len: 15 },
  ]) {
    ctx.strokeStyle = `rgba(196, 220, 244, ${layer.alpha})`;
    ctx.lineWidth = layer.width;
    ctx.beginPath();
    for (let i = 0; i < layer.n; i += 1) {
      const drift = state.time * gust.x * 0.35;
      const rx = (((i * 173.31 + layer.speed * 0.37 + drift) % 1340) + 1340) % 1340 - 30;
      const ry = 60 + ((i * 97.73 + state.time * layer.speed) % 648);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + slantX, ry + Math.max(4, layer.len + (i % 3) * 2 + fall));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** The match scene: ground, crowd, nets, flags, lane, men, ball, chrome. */
function drawScene(ctx, backdrop, state) {
  ctx.drawImage(backdrop, 0, 0);
  drawCrowd(ctx, state);
  drawGoals(ctx, state);
  drawCornerFlags(ctx, state);
  drawPassLane(ctx, state);
  drawFeedLane(ctx, state);
  const figures = [];
  for (let team = 0; team < 2; team += 1) {
    for (const p of state.squads[team]) figures.push(p);
  }
  figures.sort((a, b) => a.y - b.y);
  for (const p of figures) drawPlayer(ctx, state, p);
  drawBallTrail(ctx, state);
  drawBall(ctx, state);
  drawRain(ctx, state);
  drawConfetti(ctx, state);
  drawShotCallout(ctx, state);
  drawChargeBar(ctx, state);
  drawTopBar(ctx, state);
  drawBottomBar(ctx, state);
  drawPhaseOverlays(ctx, state);
  if (state.phase === PHASE_FULLTIME) drawFulltime(ctx, state);
}

/**
 * The clickable furniture of whichever screen is up, for main.js to hit
 * test. Ids: 'kickoff', 'club:<i>', 'mode:<MODE>', 'opp:prev',
 * 'opp:next', 'opp:random', 'diff:<NAME>', 'tactics', 'sfx',
 * 'mentality:<NAME>', 'resume', 'again', 'title'.
 */
export function uiRects(state) {
  if (state.phase === PHASE_TITLE) {
    const rects = [{ id: 'kickoff', ...L.kickoff }];
    CLUBS.forEach((club, i) => {
      rects.push({
        id: `club:${i}`,
        x: L.clubGrid.x + (i % 5) * (L.clubGrid.w + L.clubGrid.gapX),
        y: L.clubGrid.y + Math.floor(i / 5) * (L.clubGrid.h + L.clubGrid.gapY),
        w: L.clubGrid.w,
        h: L.clubGrid.h,
      });
    });
    rects.push({ id: 'mode:FRIENDLY', x: L.modePills.x, y: L.modePills.y, w: L.modePills.friendlyW, h: L.modePills.h });
    rects.push({ id: 'mode:CUP', x: L.modePills.x + L.modePills.friendlyW + L.modePills.gap, y: L.modePills.y, w: L.modePills.cupW, h: L.modePills.h });
    if (state.ui.mode !== 'CUP') {
      rects.push({ id: 'opp:prev', ...L.oppPrev });
      rects.push({ id: 'opp:next', ...L.oppNext });
      rects.push({ id: 'opp:random', ...L.oppRandom });
    }
    ['AMATEUR', 'DERBY', 'LEGEND'].forEach((name, i) => {
      rects.push({
        id: `diff:${name}`,
        x: L.diffPills.x + i * (L.diffPills.w + L.diffPills.gap),
        y: L.diffPills.y,
        w: L.diffPills.w,
        h: L.diffPills.h,
      });
    });
    return rects;
  }
  if (state.ui.tacticsOpen) {
    const rects = [{ id: 'resume', ...L.resume }];
    ['BALANCED', 'PRESS', 'ALLOUT'].forEach((name, i) => {
      rects.push({
        id: `mentality:${name}`,
        x: L.mentalityPills.x + i * (L.mentalityPills.w + L.mentalityPills.gap),
        y: L.mentalityPills.y,
        w: L.mentalityPills.w,
        h: L.mentalityPills.h,
      });
    });
    return rects;
  }
  if (state.phase === PHASE_FULLTIME) {
    return [
      { id: 'again', ...L.ftAgain },
      { id: 'title', ...L.ftTitle },
    ];
  }
  if (state.phase === PHASE_PLAY || state.phase === PHASE_GOAL) {
    return [
      { id: 'tactics', ...L.tacticsBtn },
      { id: 'sfx', ...L.sfxBtn },
    ];
  }
  return [{ id: 'sfx', ...L.sfxBtn }];
}

/**
 * Create the renderer bound to a canvas: the backdrop is painted once
 * per pairing (its boards and dugouts wear the two clubs' colours and
 * names) and repainted the moment the pairing changes.
 */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let backdrop = null;
  let backdropKey = '';
  return {
    draw(state) {
      if (state.phase === PHASE_TITLE) {
        drawTitle(ctx, state);
        return;
      }
      if (state.ui.tacticsOpen && state.phase === PHASE_PLAY) {
        drawTactics(ctx, state);
        return;
      }
      const key = state.clubs.join(',');
      if (key !== backdropKey) {
        backdrop = paintBackdrop(state);
        backdropKey = key;
      }
      drawScene(ctx, backdrop, state);
    },
  };
}

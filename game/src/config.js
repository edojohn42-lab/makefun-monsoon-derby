// MONSOON DERBY — every constant the game runs on: the view, the pitch, the
// match, the ten clubs and their formations. Nothing here moves or draws; the
// other files read these numbers and act on them.

export const VIEW = { width: 1280, height: 800 };

/** The pitch rectangle inside the stadium bowl, in canvas pixels. */
export const PITCH = {
  x: 140,
  y: 168,
  width: 1000,
  height: 552,
  lineWidth: 3,
  /** Goal mouth height (the gap between the posts), centred on the pitch. */
  goalHeight: 128,
  /** How deep each goal box reaches behind its line. */
  goalDepth: 30,
  boxDepth: 118,
  boxHeight: 308,
  sixDepth: 48,
  sixHeight: 176,
  circleRadius: 72,
  spotDistance: 86,
};

export const STEP = 1 / 60;

/** A match: two halves of real seconds, shown on the clock as 45 minutes each. */
export const MATCH = {
  halfSeconds: 80,
  halfDisplayMinutes: 45,
  kickoffSeconds: 1.6,
  goalSeconds: 3.0,
  /** Ball must be this close to a foot to be collected. */
  collectRadius: 17,
};

export const BALL = {
  radius: 8,
  friction: 0.42, // fraction of speed kept per second is exp(-friction * dt) style drag
  bounce: 0.55,
  gravity: 620, // px / s^2 pulling a lofted ball back down
  maxChargeSeconds: 0.85,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 178,
  sprintSpeed: 262,
  dribbleSpeed: 205,
  accel: 1500,
  staminaMax: 100,
  sprintDrain: 13, // per second while sprinting
  pressDrain: 9, // per second while pressing as the closest chaser
  regen: 5.5, // per second while walking or standing
  tackleRange: 19,
  tackleCooldown: 0.55,
};

/**
 * Side indices used across the whole game: side 0 is the player's side
 * (whoever he picked on the title screen), side 1 the CPU's. Club
 * identity — names, colours, temperaments — lives in CLUBS below; a
 * match pairs two clubs onto the two sides (state.clubs).
 */
export const CORAL = 0;
export const VALE = 1;

/**
 * The ten clubs of the Monsoon league. Each is a full identity: name,
 * epithet, a crest colour story (kit / kitDark / trim, a deep `board`
 * shade for the fascia and dugouts, the colours its end of the stand
 * wears), a hand-written seven-man squad in formation order (GK, DF,
 * DF, MF, MF, FW, FW), and a temperament — five numbers the brain
 * genuinely obeys (see effectiveAI):
 *   pressers — how many men hunt the carrier when defending (1 or 2)
 *   tackle   — the base chance a challenge pokes the ball loose
 *   pace     — the whole side's speed multiplier
 *   through  — how often a pass to a forward is threaded through instead
 *   line     — the defensive line, as a pitch fraction: negative sits
 *              deep toward its own goal, positive steps up the field
 * `lightKit` marks the pale shirts whose numbers and crest letter are
 * drawn in ink instead of cream.
 */
export const CLUBS = [
  {
    name: 'CORAL', short: 'COR', epithet: 'Kings of the Monsoon', style: 'BALANCED',
    kit: '#e8503a', kitDark: '#b73324', trim: '#ffd9a0', board: '#a33327',
    lightKit: false, crestWave: '#fffaea',
    skin: ['#8a5a34', '#6e4525', '#a06a3c', '#7c4f2c'],
    wear: ['#e8503a', '#e8503a', '#c7432f', '#b73324', '#f5edd8', '#e9a13b'],
    names: ['MARCO', 'LEO', 'FINN', 'OTTO', 'HUGO', 'ELIO', 'MATEO'],
    ai: { pressers: 1, tackle: 0.36, pace: 1.0, through: 0.3, line: 0 },
  },
  {
    name: 'VALE', short: 'VAL', epithet: 'Riders of the River', style: 'FAST COUNTER',
    kit: '#f2ede2', kitDark: '#cfc7b4', trim: '#1f7a72', board: '#14524c',
    lightKit: true, crestWave: '#e8503a',
    skin: ['#c98d5f', '#8a5a34', '#a06a3c', '#6e4525'],
    wear: ['#f2ede2', '#f2ede2', '#cfc7b4', '#1f7a72', '#1f7a72', '#7fb4d8'],
    names: ['IVAN', 'NOAH', 'LUCA', 'EMIL', 'SANDRO', 'MILO', 'RENZO'],
    ai: { pressers: 1, tackle: 0.34, pace: 1.05, through: 0.45, line: -0.03 },
  },
  {
    name: 'DELTA', short: 'DEL', epithet: 'Mud & Gold', style: 'DEEP BLOCK',
    kit: '#75812e', kitDark: '#4c551d', trim: '#e9c33b', board: '#434a1a',
    lightKit: false, crestWave: '#e9c33b',
    skin: ['#a06a3c', '#8a5a34', '#c98d5f', '#6e4525'],
    wear: ['#75812e', '#75812e', '#4c551d', '#e9c33b', '#e9c33b', '#f5edd8'],
    names: ['BORIS', 'TOMAS', 'MILAN', 'RADEK', 'FILIP', 'JAN', 'PAVEL'],
    ai: { pressers: 1, tackle: 0.42, pace: 0.95, through: 0.18, line: -0.08 },
  },
  {
    name: 'MARINA', short: 'MAR', epithet: 'Sails of the South Pier', style: 'PATIENT BUILD',
    kit: '#1d3f7c', kitDark: '#122a55', trim: '#f2f5f8', board: '#122a55',
    lightKit: false, crestWave: '#7fb4d8',
    skin: ['#8a5a34', '#c98d5f', '#6e4525', '#a06a3c'],
    wear: ['#1d3f7c', '#1d3f7c', '#122a55', '#7fb4d8', '#f2f5f8', '#2e5aa8'],
    names: ['ANDRE', 'TIAGO', 'RAFAEL', 'DIOGO', 'NUNO', 'PEDRO', 'JOAO'],
    ai: { pressers: 1, tackle: 0.33, pace: 0.98, through: 0.16, line: 0.02 },
  },
  {
    name: 'SUMMIT', short: 'SUM', epithet: 'The High Ground', style: 'HIGH LINE',
    kit: '#6d3fa0', kitDark: '#472a6e', trim: '#f5edd8', board: '#3c2260',
    lightKit: false, crestWave: '#b48ce0',
    skin: ['#c98d5f', '#a06a3c', '#8a5a34', '#96603c'],
    wear: ['#6d3fa0', '#6d3fa0', '#472a6e', '#b48ce0', '#f5edd8', '#8a5fc0'],
    names: ['ELIAS', 'JONAS', 'AMOS', 'FELIX', 'RUBEN', 'SILAS', 'TOBIAS'],
    ai: { pressers: 2, tackle: 0.38, pace: 1.0, through: 0.3, line: 0.07 },
  },
  {
    name: 'ORCHARD', short: 'ORC', epithet: 'The Green Rows', style: 'HIGH PRESS',
    kit: '#b7dfa8', kitDark: '#7fae72', trim: '#256b35', board: '#256b35',
    lightKit: true, crestWave: '#256b35',
    skin: ['#c98d5f', '#8a5a34', '#a06a3c', '#5d3d22'],
    wear: ['#b7dfa8', '#b7dfa8', '#7fae72', '#256b35', '#f5edd8', '#4c9a52'],
    names: ['CALLUM', 'FINLAY', 'ANGUS', 'HAMISH', 'EWAN', 'LACHIE', 'ROSS'],
    ai: { pressers: 2, tackle: 0.4, pace: 1.02, through: 0.28, line: 0.04 },
  },
  {
    name: 'QUARRY', short: 'QUA', epithet: 'Men of Stone', style: 'STONEWALL',
    kit: '#8a8f96', kitDark: '#5b6067', trim: '#e86a1e', board: '#33373d',
    lightKit: true, crestWave: '#e86a1e',
    skin: ['#8a5a34', '#6e4525', '#c98d5f', '#a06a3c'],
    wear: ['#8a8f96', '#8a8f96', '#5b6067', '#e86a1e', '#e86a1e', '#f5edd8'],
    names: ['BORJA', 'UNAI', 'IKER', 'GORKA', 'ANDER', 'XABI', 'JULEN'],
    ai: { pressers: 1, tackle: 0.46, pace: 0.94, through: 0.22, line: -0.04 },
  },
  {
    name: 'COMET', short: 'COM', epithet: 'The Night Runners', style: 'LIGHTNING COUNTER',
    kit: '#23232a', kitDark: '#101014', trim: '#f2c41e', board: '#101014',
    lightKit: false, crestWave: '#f2c41e',
    skin: ['#5d3d22', '#8a5a34', '#6e4525', '#a06a3c'],
    wear: ['#23232a', '#23232a', '#101014', '#f2c41e', '#f2c41e', '#f5edd8'],
    names: ['KENJI', 'SORA', 'DAIKI', 'REN', 'TAKU', 'HIRO', 'SHIN'],
    ai: { pressers: 1, tackle: 0.32, pace: 1.08, through: 0.5, line: -0.02 },
  },
  {
    name: 'HARVEST', short: 'HAR', epithet: 'The Golden Rows', style: 'DIRECT',
    kit: '#e9a13b', kitDark: '#9a641f', trim: '#5d3a14', board: '#6e451a',
    lightKit: true, crestWave: '#5d3a14',
    skin: ['#a06a3c', '#c98d5f', '#8a5a34', '#6e4525'],
    wear: ['#e9a13b', '#e9a13b', '#c9832a', '#7a4a1e', '#f5edd8', '#5d3a14'],
    names: ['JASPER', 'CEDRIC', 'ARLO', 'WYATT', 'BODHI', 'COLT', 'HOLLIS'],
    ai: { pressers: 1, tackle: 0.37, pace: 0.99, through: 0.42, line: 0.01 },
  },
  {
    name: 'CYCLONE', short: 'CYC', epithet: 'The Turning Wind', style: 'RELENTLESS PRESS',
    kit: '#0f5f57', kitDark: '#093f3a', trim: '#b8e62e', board: '#093f3a',
    lightKit: false, crestWave: '#b8e62e',
    skin: ['#6e4525', '#a06a3c', '#8a5a34', '#c98d5f'],
    wear: ['#0f5f57', '#0f5f57', '#093f3a', '#b8e62e', '#1f7a72', '#f5edd8'],
    names: ['MARLIN', 'CYRUS', 'DANTE', 'VITO', 'SORIN', 'KASIM', 'RAFI'],
    ai: { pressers: 2, tackle: 0.44, pace: 1.04, through: 0.34, line: 0.05 },
  },
];

/** The club standing on a side of this match. */
export function clubAt(state, team) {
  return CLUBS[state.clubs[team]];
}

/**
 * Formation homes in pitch fractions (x: 0 = own goal line, 1 = opponent's;
 * y: 0 = top touchline, 1 = bottom). Roles: GK, DF, MF, FW. Each team attacks
 * the goal its x grows toward; the world mirrors x for the side defending the
 * right-hand goal in the first half.
 */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.50 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'MF', x: 0.47, y: 0.38 },
  { role: 'MF', x: 0.47, y: 0.64 },
  { role: 'FW', x: 0.70, y: 0.32 },
  { role: 'FW', x: 0.70, y: 0.66 },
];

/** The shape both sides line up in, named the way the tactics board names it. */
export const FORMATION_LABEL = '2-2-2';

/**
 * Difficulty, picked on the title screen: it scales only the CPU side —
 * their pace, their bite in the tackle, and how quickly their carrier
 * decides — around whatever club they are (DERBY is the neutral point
 * the numbers were tuned against). The player's side is his own club,
 * his legs and his brain.
 */
export const DIFFICULTIES = {
  AMATEUR: { pace: 0.92, tackle: 0.27, think: [0.16, 0.28], note: 'A gentler press and slower opponents — learn the game.' },
  DERBY: { pace: 1.0, tackle: 0.36, think: [0.12, 0.22], note: 'The match as it should be: honest and hard.' },
  LEGEND: { pace: 1.07, tackle: 0.47, think: [0.09, 0.16], note: 'A relentless press and lightning opponents.' },
};
export const DIFFICULTY_ORDER = ['AMATEUR', 'DERBY', 'LEGEND'];

/**
 * Mentality, switched from the tactics board: the player's own lever on
 * top of his club's temperament — how many EXTRA shirts hunt the carrier
 * and how much harder they bite. BALANCED plays the club exactly as it
 * is; PRESS sends one more hunter and sharpens the tackle; ALL-OUT the
 * same again, and in the opponents' half a third man joins the hunt.
 * For CORAL as shipped (one presser, 0.36 tackle) BALANCED reproduces
 * the original derby exactly.
 */
export const MENTALITIES = {
  BALANCED: { pressAdd: 0, tackleAdd: 0, label: 'BALANCED' },
  PRESS: { pressAdd: 1, tackleAdd: 0.06, label: 'HIGH PRESS' },
  ALLOUT: { pressAdd: 1, tackleAdd: 0.12, label: 'ALL-OUT' },
};
export const MENTALITY_ORDER = ['BALANCED', 'PRESS', 'ALLOUT'];

function clampNum(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * The temperament a side's brain actually plays with, resolved from its
 * club and the match's own levers: the CPU side is scaled by the chosen
 * difficulty (DERBY leaves the club untouched — its tackle and pace are
 * the reference the difficulty numbers were tuned against), the
 * player's side by the mentality on the tactics board. `think` is the
 * carrier's decision tempo in seconds.
 */
export function effectiveAI(state, team) {
  const base = CLUBS[state.clubs[team]].ai;
  if (team === 1) {
    const diff = DIFFICULTIES[state.ui.difficulty];
    return {
      pressers: base.pressers,
      tackle: clampNum(base.tackle * (diff.tackle / 0.36), 0.05, 0.85),
      pace: base.pace * diff.pace,
      through: base.through,
      line: base.line,
      think: diff.think,
    };
  }
  const ment = MENTALITIES[state.ui.mentality];
  return {
    pressers: Math.min(3, base.pressers + ment.pressAdd),
    tackle: clampNum(base.tackle + ment.tackleAdd, 0.05, 0.85),
    pace: base.pace,
    through: base.through,
    line: base.line,
    think: [0.12, 0.22],
  };
}

/** Cream & Bronze chrome (the house UI family) plus dusk scene colours. */
export const CHROME = {
  cream: '#f5edd8',
  creamBright: '#fffaea',
  creamDim: '#dfcda0',
  ink: '#2e2118',
  bronze: '#8c6a2f',
  amber: '#b07c1e',
  panelShadow: 'rgba(20, 10, 4, 0.45)',
};

export const BEST_KEY = 'monsoon-derby-best';

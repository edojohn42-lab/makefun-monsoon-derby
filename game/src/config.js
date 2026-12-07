// MONSOON DERBY — every constant the game runs on: the view, the pitch, the
// match, the two teams and their formations. Nothing here moves or draws; the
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

/** Team indices used across the whole game. */
export const CORAL = 0;
export const VALE = 1;

export const TEAMS = [
  {
    name: 'CORAL',
    short: 'COR',
    fullName: 'CORAL — the home side',
    kit: '#e8503a',
    kitDark: '#b73324',
    trim: '#ffd9a0',
    skin: ['#8a5a34', '#6e4525', '#a06a3c', '#7c4f2c'],
    names: ['MARCO', 'LEO', 'FINN', 'OTTO', 'HUGO', 'ELIO', 'MATEO'],
  },
  {
    name: 'VALE',
    short: 'VAL',
    fullName: 'VALE — the visitors',
    kit: '#f2ede2',
    kitDark: '#cfc7b4',
    trim: '#1f7a72',
    skin: ['#c98d5f', '#8a5a34', '#a06a3c', '#6e4525'],
    names: ['IVAN', 'NOAH', 'LUCA', 'EMIL', 'SANDRO', 'MILO', 'RENZO'],
  },
];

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

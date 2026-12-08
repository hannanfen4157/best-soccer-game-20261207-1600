// Ember Foxes vs Azure Herons — every tuning number, colour and size in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Logical canvas size, the same size the screenshots are taken at. */
export const VIEW = { width: 1280, height: 720 };

/** The playable pitch, inside the crowd stands. */
export const PITCH = {
  left: 76,
  top: 84,
  right: 1204,
  bottom: 636,
  /** Half-width of each goal mouth, in pixels. */
  goalHalf: 62,
  /** How deep the net sticks out past the goal line. */
  goalDepth: 26,
  /** A shot lower than this clears the crossbar. */
  crossbar: 30,
};

export const MATCH = {
  /** Seconds in each half; two halves make a match. */
  halfSeconds: 60,
  halves: 2,
  /** How long the goal celebration holds play, in seconds. */
  goalHold: 3.0,
  /** How long the half-time board shows, in seconds. */
  halftimeHold: 3.5,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'EMBER FOXES',
    short: 'FOX',
    shirt: '#f97316',
    trim: '#fff7ed',
    shorts: '#7c2d12',
    /** Attacks the right-hand goal in the first half. */
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'AZURE HERONS',
    short: 'HER',
    shirt: '#2563eb',
    trim: '#dbeafe',
    shorts: '#172554',
    attacksRight: false,
  },
};

/** Outfield roles, each with a home-spot on its own half (fractions of the pitch). */
export const ROLES = [
  { role: 'GK', spot: [0.06, 0.5] },
  { role: 'DF', spot: [0.24, 0.28] },
  { role: 'DF', spot: [0.24, 0.72] },
  { role: 'MF', spot: [0.44, 0.5] },
  { role: 'FW', spot: [0.62, 0.5] },
];

export const PLAYER = {
  radius: 15,
  /** Top speed walking the ball, pixels a second. */
  walk: 205,
  /** Top speed sprinting, pixels a second. */
  sprint: 305,
  accel: 1500,
  /** Velocity kept after one second of coasting (per-second retention). */
  friction: 0.08,
  /** Stamina drained per second of sprinting, and recovered while not sprinting. */
  sprintDrain: 26,
  recover: 13,
  /** Below this stamina a player cannot sprint. */
  sprintFloor: 18,
  /** A tired player's top speed is scaled by this much at zero stamina. */
  tiredScale: 0.72,
  /** How close a loose ball must be to be trapped. */
  trapRadius: 26,
  /** How close an opponent must be to win a tackle. */
  tackleRadius: 34,
  /** Seconds between one player's tackles. */
  tackleCooldown: 0.9,
  /** Seconds a tackle lunge lasts. */
  tackleLunge: 0.28,
};

export const BALL = {
  radius: 9,
  /** Velocity kept after one second of rolling (per-second retention). */
  roll: 0.42,
  /** A ball in the air keeps more of its speed than one on the grass. */
  airRoll: 0.85,
  /** Gravity pulling a lifted ball back down, pixels per second squared. */
  gravity: 1500,
  /** A shot's speed; a pass is slower and stays on the ground. */
  shotSpeed: 800,
  passSpeed: 560,
  /** How far ahead of a moving carrier the ball is dribbled. */
  dribbleLead: 20,
  /** How fast the ball settles back to a carrier's feet. */
  dribblePull: 14,
  /** Speed under which the ball counts as loose enough to trap. */
  trapSpeed: 420,
};

export const AI = {
  /** How far an opponent chases the ball before holding its shape. */
  chaseRadius: 420,
  /** How close to the ball a defender presses before tackling. */
  pressRadius: 46,
  /** Distance from its own goal at which an attacker shoots. */
  shootRange: 300,
  /** How often the AI re-picks its plan, in seconds. */
  rethink: 0.35,
  /** Jitter added to AI target picks, in pixels. */
  jitter: 26,
};

export const CROWD = {
  rows: 5,
  cols: 46,
  /** Pixels the crowd jumps on a goal. */
  jump: 9,
};

export const PALETTE = {
  backdrop: '#0d1f14',
  stand: '#12291b',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.85)',
  text: '#f8fafc',
  muted: '#cbd5e1',
  panel: 'rgba(10, 20, 14, 0.82)',
  gold: '#fbbf24',
  ball: '#f8fafc',
  shadow: 'rgba(0,0,0,0.28)',
  trail: 'rgba(255,255,255,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-foxes.best';

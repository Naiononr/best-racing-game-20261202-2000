// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// EMBER CIRCUIT: a top-down arcade racer. One full lap of the circuit is visible at once.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** The circuit's centreline, as control points for a closed Catmull-Rom spline. */
export const CONTROL = [
  [210, 580], [175, 320], [215, 155], [420, 105],
  [560, 185], [700, 105], [975, 115], [1115, 215],
  [1095, 430], [950, 495], [885, 615], [610, 640],
  [480, 545], [330, 620],
];

/** Half the drivable width of the asphalt, in pixels. */
export const TRACK_HALF = 48;

export const PLAYER = {
  maxSpeed: 375, // px/s on asphalt
  offTrackMax: 175,
  accel: 430,
  brake: 950,
  reverseMax: 150,
  steerRate: 3.0, // rad/s at full lock, scaled by speed
  radius: 17,
};

export const AI = [
  { name: 'Vex', color: '#2f7bff', dark: '#1d4fd7', maxSpeed: 322, skill: 0.92 },
  { name: 'Juno', color: '#37c978', dark: '#1f9d55', maxSpeed: 338, skill: 0.96 },
  { name: 'Pip', color: '#b45cff', dark: '#8a2be2', maxSpeed: 352, skill: 1.0 },
];

export const PLAYER_CAR = { name: 'You', color: '#ff8c1a', dark: '#d96a00' };

export const COUNTDOWN_SECONDS = 3;

/** km/h shown for a speed in px/s. */
export const KMH = 0.85;

export const PALETTE = {
  grass: '#4a9e4f',
  grassDark: '#438f47',
  grassLight: '#55ad59',
  asphalt: '#3c4048',
  asphaltEdge: '#2e323a',
  curbRed: '#e5484d',
  curbWhite: '#f5f5f0',
  line: '#f5f5f0',
  startLine: '#111111',
  panel: 'rgba(16, 20, 28, 0.82)',
  panelSolid: '#141a24',
  text: '#f2f4f7',
  muted: '#aab3c0',
  accent: '#ffb020',
  danger: '#ff5a5a',
  good: '#4ade80',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time (ms) is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-ms';

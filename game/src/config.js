// Valley Runway: Ring Flight — world and flight constants.
// Every number the game, the physics and the renderer share lives here,
// so the course, the runway and the instruments can never drift apart.

export const WORLD = {
  seed: 20261126,
  // Valley floor, metres. The playable bowl is roughly x in [-2600, 2600],
  // z in [-2600, 2600]; mountains rise beyond it.
  halfSize: 3000,
  waterLevel: 2.0,
  maxTerrain: 170,
  // Seeded value-noise hills, three octaves.
  hillAmp: 46,
  hillFreq: 0.00042,
  ridgeAmp: 90,
  ridgeFreq: 0.00016,
};

export const RUNWAY = {
  // Runway centreline at x = 0, running north-south (heading 0 = north,
  // which is -z). Threshold (south end, takeoff point) at z = +520.
  x: 0,
  zSouth: 520,
  zNorth: -680,
  length: 1200,
  width: 45,
  halfWidth: 22.5,
  headingDeg: 0,
  // Touchdown zone: aim for the first third past the north threshold.
  touchdownZ: -420,
};

// Six rings along the course: climb out over the river, swing east over
// the town, climb to the ridge, then descend back to final approach.
export const RINGS = [
  { x: 120, z: -120, y: 70, r: 24 },
  { x: 620, z: -780, y: 95, r: 24 },
  { x: 1180, z: -420, y: 120, r: 24 },
  { x: 980, z: 620, y: 160, r: 24 },
  { x: 240, z: 1180, y: 140, r: 24 },
  { x: -260, z: 420, y: 90, r: 24 },
];
export const RING_COUNT = RINGS.length;

export const TOWN = {
  // Flat-roofed blocks beside the river, east side of the valley.
  x0: 880,
  z0: -560,
  cols: 6,
  rows: 5,
  block: 64,
  gap: 26,
  // Building heights, metres, picked by lattice hash (see world.js).
  minH: 9,
  maxH: 30,
};

export const RIVER = {
  // The river meanders north-south; x(z) = base + amp * sin(z * k + phase).
  baseX: -620,
  amp: 260,
  k: 0.00042,
  phase: 0.7,
  halfWidth: 55,
  // A lake where the river widens, south-west of the runway.
  lakeX: -980,
  lakeZ: 900,
  lakeR: 320,
};

export const FLIGHT = {
  maxSpeed: 95, // m/s, full throttle level
  minFlySpeed: 28, // below this the wing stalls
  rotateSpeed: 35, // rotate for takeoff
  accel: 14, // m/s^2 at full throttle
  drag: 0.055, // quadratic-ish drag coefficient
  climbRate: 9.5, // m/s at full throttle, level pitch
  pitchRate: 42, // deg/s of pitch input
  rollRate: 95, // deg/s of roll input
  turnRate: 40, // deg/s of heading per full bank
  maxPitch: 32,
  maxRoll: 68,
  gravity: 9.81,
  ceiling: 620,
  landingSpeedMax: 58,
  landingDescentMax: 3.2, // m/s, gentle touchdown
  hardDescent: 6.5, // m/s, anything harder is a crash
};

export const SCORING = {
  ring: 150,
  landing: 500,
  timeBonusMax: 300,
  timeBonusStart: 120, // seconds; -5/s after this
  timeBonusRate: 5,
};

export const VIEW = {
  fovDeg: 62,
  camBehind: 15, // metres behind the jet
  camAbove: 4.5, // metres above the jet
  camLookAhead: 26, // metres ahead of the jet the camera looks at
  far: 2600, // terrain draw distance, metres — the mountain ring at
  // 2200 m+ sits inside it, hazed, as a distant horizon
  near: 6,
};

// Flight model for Valley Runway: arcade physics, ring course,
// landing and crash rules, and scoring. Pure functions over a plain
// state object, so the game loop and the screenshot staging share them.

import { FLIGHT, RUNWAY, RING_COUNT, SCORING } from './config.js';
import { groundHeight, makeRings, onRunway, ringDistance } from './world.js';

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// A fresh flight: parked on the runway threshold, engine idling,
// heading north down the strip.
export function newFlight() {
  return {
    x: RUNWAY.x,
    y: 4,
    z: RUNWAY.zSouth - 40,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    verticalSpeed: 0,
    airborne: false,
    rings: makeRings(),
    ringsPassed: 0,
    score: 0,
    time: 0,
    started: false,
    state: 'takeoff', // takeoff | flying | landed | crashed
    message: '',
    crashReason: '',
    finalTime: 0,
    finalScore: 0,
  };
}

// One physics step, dt seconds. `ctrl` carries pitch/roll/throttle
// inputs in [-1, 1]. Mutates and returns the flight state.
export function stepFlight(f, ctrl, dt) {
  if (f.state === 'landed' || f.state === 'crashed') return f;

  // Throttle spools at a fixed rate; full throttle is 1.
  f.throttle = clamp(f.throttle + ctrl.throttle * dt * 0.55, 0, 1);

  // Roll and pitch follow the stick, easing back toward level.
  const targetRoll = ctrl.roll * FLIGHT.maxRoll;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.2);
  const targetPitch = ctrl.pitch * FLIGHT.maxPitch;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 2.6);

  // Heading follows bank: a banked jet turns.
  f.heading += (f.roll / FLIGHT.maxRoll) * FLIGHT.turnRate * dt;
  f.heading = ((f.heading + 540) % 360) - 180;

  // Speed: thrust minus drag. On the ground, rolling resistance too.
  const thrust = f.throttle * FLIGHT.accel;
  const drag = FLIGHT.drag * f.speed * Math.abs(f.speed) * 0.12;
  const rolling = f.airborne ? 0 : 2.2;
  f.speed = Math.max(0, f.speed + (thrust - drag - rolling) * dt);
  f.speed = Math.min(f.speed, FLIGHT.maxSpeed);

  // Lift: once fast enough the jet leaves the ground; in the air the
  // climb follows pitch, scaled by how far above stall speed we are.
  // The floor of 0.3 keeps the stick alive at approach speed, so a slow
  // jet can still be flown down onto the runway instead of floating.
  const liftFactor = clamp((f.speed - 24) / 26, 0.3, 1);
  if (!f.airborne && f.speed >= FLIGHT.rotateSpeed && f.pitch > 4) {
    f.airborne = true;
    f.state = 'flying';
    f.message = 'AIRBORNE — FLY THE RINGS';
  }
  if (f.airborne) {
    const climb = Math.sin(degToRad(f.pitch)) * f.speed * liftFactor;
    const throttleLift = (f.throttle - 0.55) * 5 * liftFactor;
    f.verticalSpeed = climb + throttleLift;
    // A stalled wing drops the nose and the jet with it.
    if (f.speed < FLIGHT.minFlySpeed) {
      f.verticalSpeed -= (FLIGHT.minFlySpeed - f.speed) * 0.55;
      f.pitch = Math.max(f.pitch - 14 * dt, -18);
    }
  } else {
    f.verticalSpeed = 0;
  }

  // Move along the heading, climbing or descending as pitched.
  const hRad = degToRad(f.heading);
  const forward = f.airborne ? Math.cos(degToRad(f.pitch)) : 1;
  f.x += Math.sin(hRad) * f.speed * forward * dt;
  f.z -= Math.cos(hRad) * f.speed * forward * dt;
  f.y += f.verticalSpeed * dt;
  if (f.y > FLIGHT.ceiling) {
    f.y = FLIGHT.ceiling;
    f.verticalSpeed = Math.min(f.verticalSpeed, 0);
  }
  if (f.started) f.time += dt;

  checkRings(f);
  checkGround(f);
  return f;
}

// A ring scores when the jet passes within its radius.
function checkRings(f) {
  if (!f.airborne) return;
  const next = f.rings[f.ringsPassed];
  if (!next) return;
  if (ringDistance(f.x, f.y, f.z, next) < next.r) {
    next.passed = true;
    f.ringsPassed += 1;
    f.score += SCORING.ring;
    if (f.ringsPassed >= RING_COUNT) {
      f.message = 'ALL RINGS — RETURN TO THE RUNWAY';
    } else {
      f.message = `RING ${f.ringsPassed}/${RING_COUNT} — NEXT RING AHEAD`;
    }
  }
}

// Terrain contact: a crash, unless it is a gentle touchdown on the strip.
function checkGround(f) {
  const ground = groundHeight(f.x, f.z);
  if (f.y > ground + 0.4) return;
  // Climbing away just after liftoff: the wheels are still near the pad
  // but the jet is going up, so this is not a touchdown.
  if (f.airborne && f.verticalSpeed > 0.5) {
    f.y = Math.max(f.y, ground + 0.05);
    return;
  }
  f.y = ground;
  if (!f.airborne) {
    // Rolling on the ground: only a runway touchdown counts as landing.
    if (onRunway(f.x, f.z) && f.ringsPassed >= RING_COUNT && f.speed <= FLIGHT.landingSpeedMax) {
      land(f);
    } else if (!onRunway(f.x, f.z) && f.speed > 5) {
      crash(f, 'OFF THE RUNWAY — YOU ROLLED INTO THE GRASS');
    }
    return;
  }
  const descent = -f.verticalSpeed;
  const onStrip = onRunway(f.x, f.z);
  const gentle = descent <= FLIGHT.landingDescentMax;
  const slow = f.speed <= FLIGHT.landingSpeedMax;
  const level = Math.abs(f.pitch) < 12 && Math.abs(f.roll) < 25;
  if (onStrip && gentle && slow && level && f.ringsPassed >= RING_COUNT) {
    land(f);
  } else if (onStrip && descent > FLIGHT.hardDescent) {
    crash(f, 'HARD LANDING — YOU CAME DOWN TOO FAST');
  } else if (onStrip && !slow) {
    crash(f, 'TOO FAST FOR THE RUNWAY');
  } else if (onStrip && f.ringsPassed < RING_COUNT) {
    crash(f, 'YOU LANDED BEFORE FLYING THE RINGS');
  } else {
    crash(f, 'TERRAIN — YOU FLEW INTO THE GROUND');
  }
}

function land(f) {
  f.state = 'landed';
  f.airborne = false;
  f.finalTime = f.time;
  const bonus = Math.max(0, SCORING.timeBonusMax - Math.max(0, f.time - SCORING.timeBonusStart) * SCORING.timeBonusRate);
  f.finalScore = f.score + SCORING.landing + Math.round(bonus);
  f.message = 'TOUCHDOWN — COURSE COMPLETE';
}

function crash(f, reason) {
  f.state = 'crashed';
  f.airborne = false;
  f.crashReason = reason;
  f.finalTime = f.time;
  f.finalScore = f.score;
  f.message = reason;
}

// The next unflown ring, or null once the course is done.
export function nextRing(f) {
  return f.ringsPassed < RING_COUNT ? f.rings[f.ringsPassed] : null;
}

// Compass heading in degrees 0..359, north = 0.
export function heading360(f) {
  return ((f.heading % 360) + 360) % 360;
}

// Knots and feet, for the HUD: pilots read speed in knots, height in feet.
export function speedKnots(f) {
  return Math.round(f.speed * 1.94384);
}

export function altitudeFeet(f) {
  return Math.round(Math.max(0, f.y - groundHeight(f.x, f.z)) * 3.28084);
}

export function altitudeMslFeet(f) {
  return Math.round(f.y * 3.28084);
}

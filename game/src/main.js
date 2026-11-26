// Valley Runway: Ring Flight — game loop, screens and screenshot staging.
// Wires input, physics, rendering and HUD together. The `?shot=` query
// stages a fixed scene for screenshots and freezes it after the first
// frames, so a headless capture always sees the same picture.

import { createInput } from './input.js';
import { newFlight, stepFlight, clamp } from './physics.js';
import { renderFrame } from './render.js';
import { drawHud } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const SHOTS = ['takeoff', 'flight', 'ring', 'landing'];

let flight = newFlight();
let screen = 'title'; // title | playing | end | paused
let messageAt = 0;
let pausedKeyDown = false;
let frozen = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas);

function startFlight() {
  flight = newFlight();
  flight.started = true;
  flight.message = 'FULL THROTTLE — ROTATE AT 70 KT';
  messageAt = performance.now();
  screen = 'playing';
}

// --- screenshot staging ---------------------------------------------------
// Each shot is a fixed, hand-placed flight state: no physics runs, so the
// frame is identical on every capture.

function stageShot(name) {
  const f = newFlight();
  f.started = true;
  if (name === 'takeoff') {
    f.x = 0;
    f.y = 12;
    f.z = -60;
    f.heading = 0;
    f.pitch = 9;
    f.roll = 0;
    f.speed = 58;
    f.throttle = 1;
    f.verticalSpeed = 4.5;
    f.airborne = true;
    f.state = 'flying';
    f.message = 'AIRBORNE — FLY THE RINGS';
  } else if (name === 'flight') {
    f.x = 300;
    f.y = 95;
    f.z = -500;
    f.heading = 45;
    f.pitch = 3;
    f.roll = -8;
    f.speed = 62;
    f.throttle = 0.8;
    f.verticalSpeed = 1.5;
    f.airborne = true;
    f.state = 'flying';
    f.rings[0].passed = true;
    f.ringsPassed = 1;
    f.score = 150;
    f.time = 42;
    f.message = 'RING 1/6 — NEXT RING AHEAD';
  } else if (name === 'ring') {
    f.x = 1060;
    f.y = 118;
    f.z = -300;
    f.heading = 40;
    f.pitch = 2;
    f.roll = 8;
    f.speed = 70;
    f.throttle = 0.85;
    f.verticalSpeed = 1;
    f.airborne = true;
    f.state = 'flying';
    f.rings[0].passed = true;
    f.rings[1].passed = true;
    f.ringsPassed = 2;
    f.score = 300;
    f.time = 75;
    f.message = 'RING 2/6 — NEXT RING AHEAD';
  } else if (name === 'landing') {
    f.x = 8;
    f.y = 34;
    f.z = 320;
    f.heading = 0;
    f.pitch = -3;
    f.roll = 0;
    f.speed = 46;
    f.throttle = 0.35;
    f.verticalSpeed = -2.4;
    f.airborne = true;
    f.state = 'flying';
    for (const r of f.rings) r.passed = true;
    f.ringsPassed = 6;
    f.score = 900;
    f.time = 168;
    f.message = 'ALL RINGS — RETURN TO THE RUNWAY';
  }
  return f;
}

if (shot && SHOTS.includes(shot)) {
  flight = stageShot(shot);
  screen = 'playing';
  frozen = true;
  document.title = `Valley Runway — shot ${shot}`;
}

// --- main loop ------------------------------------------------------------

let last = performance.now();
let lastMessage = '';

function frame(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  const W = window.innerWidth;
  const H = window.innerHeight;

  if (!frozen) {
    if (screen === 'title' || screen === 'end') {
      if (input.consumeStart()) startFlight();
    } else if (screen === 'playing') {
      const pDown = input.pausedPressed();
      if (pDown && !pausedKeyDown) screen = 'paused';
      pausedKeyDown = pDown;
      if (input.restartPressed()) startFlight();
      const ctrl = {
        pitch: input.pitchInput(),
        roll: input.rollInput(),
        throttle: input.throttleInput(),
      };
      stepFlight(flight, ctrl, dt);
      if (flight.state === 'landed' || flight.state === 'crashed') {
        screen = 'end';
      }
    } else if (screen === 'paused') {
      const pDown = input.pausedPressed();
      if (pDown && !pausedKeyDown) screen = 'playing';
      pausedKeyDown = pDown;
    }
    // A fresh message restarts its 4.5 s on-screen life.
    if (flight.message !== lastMessage) {
      lastMessage = flight.message;
      messageAt = now;
    }
    if (flight.message && now - messageAt > 4500) {
      flight.message = '';
      lastMessage = '';
    }
  }

  renderFrame(ctx, W, H, flight);
  drawHud(ctx, W, H, flight, screen);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

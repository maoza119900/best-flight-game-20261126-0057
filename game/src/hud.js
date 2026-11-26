// HUD for Valley Runway: compass tape, score bar, message line and the
// lit instrument panel — attitude, airspeed, altitude, vertical speed
// and throttle — drawn on the canvas so every screenshot carries them.

import { FLIGHT, RING_COUNT } from './config.js';
import { heading360, speedKnots, altitudeFeet, altitudeMslFeet, nextRing } from './physics.js';
import { degToRad } from './physics.js';

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,22,0.82)';
  ctx.strokeStyle = 'rgba(120,200,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, size, color) {
  ctx.save();
  ctx.fillStyle = color || '#9fd8ff';
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function value(ctx, text, x, y, size, color) {
  ctx.save();
  ctx.fillStyle = color || '#eaf6ff';
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Heading compass tape across the top: cardinal ticks + a centre caret.
function drawCompass(ctx, W, flight) {
  const cx = W / 2;
  const y = 26;
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,22,0.6)';
  ctx.fillRect(0, 0, W, 46);
  ctx.strokeStyle = 'rgba(120,200,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.lineTo(W, 46);
  ctx.stroke();
  const pxPerDeg = 3.2;
  const hdg = heading360(flight);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg) + d) % 360 + 360) % 360;
    const x = cx + d * pxPerDeg;
    const major = deg % 45 === 0;
    const minor = deg % 15 === 0;
    ctx.strokeStyle = major ? '#eaf6ff' : 'rgba(160,210,255,0.6)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, major ? 12 : 20);
    ctx.lineTo(x, 30);
    ctx.stroke();
    if (major) label(ctx, names[deg] || String(deg).padStart(3, '0'), x, 38, 12, '#eaf6ff');
    else if (minor) label(ctx, String(deg).padStart(3, '0'), x, 38, 10, '#9fd8ff');
  }
  // Centre caret + readout.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(cx - 8, 2);
  ctx.lineTo(cx + 8, 2);
  ctx.lineTo(cx, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Score / rings / timer, top-left and top-right.
function drawScoreBar(ctx, W, flight) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,22,0.55)';
  ctx.beginPath();
  ctx.roundRect(8, 54, 132, 52, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(W - 140, 54, 132, 52, 8);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`SCORE ${flight.score}`, 16, 66);
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(`RINGS ${flight.ringsPassed}/${RING_COUNT}`, 16, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(fmtTime(flight.time), W - 16, 66);
  const ring = nextRing(flight);
  ctx.fillStyle = ring ? '#9fd8ff' : '#37d67a';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(ring ? 'NEXT RING AHEAD' : 'LAND ON THE RUNWAY', W - 16, 92);
  ctx.restore();
}

// Centre crosshair + flight-path marker.
function drawCrosshair(ctx, W, H, flight) {
  const cx = W / 2;
  const cy = H * 0.56;
  ctx.save();
  ctx.strokeStyle = 'rgba(234,246,255,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy);
  ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4, cy);
  ctx.lineTo(cx + 14, cy);
  ctx.moveTo(cx, cy - 14);
  ctx.lineTo(cx, cy - 4);
  ctx.moveTo(cx, cy + 4);
  ctx.lineTo(cx, cy + 14);
  ctx.stroke();
  // Flight-path marker: a small circle offset by pitch.
  const my = cy - flight.pitch * 1.4;
  ctx.strokeStyle = '#37d67a';
  ctx.beginPath();
  ctx.arc(cx, my, 9, 0, Math.PI * 2);
  ctx.moveTo(cx - 13, my);
  ctx.lineTo(cx - 9, my);
  ctx.moveTo(cx + 9, my);
  ctx.lineTo(cx + 13, my);
  ctx.moveTo(cx, my - 13);
  ctx.lineTo(cx, my - 9);
  ctx.stroke();
  ctx.restore();
}

// Attitude indicator: a horizon ball that rolls with the jet and slides
// with pitch, with a fixed aircraft symbol on top.
function drawAttitude(ctx, x, y, r, flight) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(degToRad(-flight.roll));
  const pitchPx = (flight.pitch / 90) * r * 1.6;
  ctx.translate(0, pitchPx);
  // Sky half / ground half.
  ctx.fillStyle = '#2f6fb2';
  ctx.fillRect(-r - 2, -r * 2 - 2, r * 2 + 4, r * 2 + 2);
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(-r - 2, 0, r * 2 + 4, r * 2 + 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  // Pitch ladder, every 10 degrees.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 9px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const p of [-20, -10, 10, 20]) {
    const py = -(p / 90) * r * 1.6;
    const w = Math.abs(p) === 20 ? r * 0.5 : r * 0.34;
    ctx.beginPath();
    ctx.moveTo(-w, py);
    ctx.lineTo(w, py);
    ctx.stroke();
    ctx.fillText(String(Math.abs(p)), w + 3, py + 3);
  }
  ctx.restore();
  // Fixed aircraft symbol + bezel.
  ctx.save();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x - 16, y);
  ctx.lineTo(x - 5, y);
  ctx.moveTo(x + 5, y);
  ctx.lineTo(x + 16, y);
  ctx.moveTo(x, y - 3);
  ctx.lineTo(x, y + 3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,200,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// A vertical tape: current value in a box, ticks above and below. Tick
// labels stay clear of the value box; the section label above the tape
// names the unit, so the tape carries no unit of its own.
function drawTape(ctx, x, y, h, current, step, fmt) {
  const half = h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 34, y - half, 68, h);
  ctx.clip();
  const pxPerUnit = (h / (step * 6)) * 1;
  const base = Math.round(current / step) * step;
  ctx.strokeStyle = 'rgba(160,210,255,0.55)';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = -2; i <= 2; i += 1) {
    const v = base + i * step;
    if (v < 0) continue;
    const vy = y - (v - current) * pxPerUnit;
    // Keep ticks and their labels clear of the current-value box.
    if (Math.abs(vy - y) < 20) continue;
    ctx.lineWidth = i === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x - 30, vy);
    ctx.lineTo(x - 18, vy);
    ctx.stroke();
    ctx.fillText(fmt(v), x - 14, vy);
  }
  ctx.restore();
  // Current-value box.
  ctx.save();
  ctx.fillStyle = '#0b1520';
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - 34, y - 13, 68, 26, 4);
  ctx.fill();
  ctx.stroke();
  value(ctx, fmt(current), x, y, 15, '#ffb347');
  ctx.restore();
}

// Bottom instrument panel: attitude, airspeed, altitude, VSI, throttle.
export function drawInstruments(ctx, W, H, flight) {
  const pw = Math.min(620, W * 0.72);
  const ph = 120;
  const px = (W - pw) / 2;
  const py = H - ph - 14;
  panel(ctx, px, py, pw, ph);
  const cy = py + ph / 2;
  // Attitude, left.
  drawAttitude(ctx, px + 58, cy, 40, flight);
  label(ctx, 'ATT', px + 58, py + ph - 8, 10);
  // Airspeed tape.
  drawTape(ctx, px + 158, cy + 2, 64, speedKnots(flight), 20, (v) => String(Math.round(v)));
  label(ctx, 'AIRSPEED · KT', px + 158, py + 12, 10);
  // Altitude tape (feet AGL).
  drawTape(ctx, px + 262, cy + 2, 64, altitudeFeet(flight), 100, (v) => String(Math.round(v)));
  label(ctx, 'ALTITUDE · FT', px + 262, py + 12, 10);
  // Vertical speed needle gauge.
  const vx = px + 372;
  ctx.save();
  ctx.strokeStyle = 'rgba(160,210,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(vx, cy, 34, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  const vs = Math.max(-10, Math.min(10, flight.verticalSpeed));
  const ang = Math.PI * 0.75 + ((vs + 10) / 20) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(vx, cy);
  ctx.lineTo(vx + Math.cos(ang) * 28, cy + Math.sin(ang) * 28);
  ctx.stroke();
  ctx.restore();
  label(ctx, 'VERT SPD', vx, py + 12, 10);
  value(ctx, `${flight.verticalSpeed >= 0 ? '+' : ''}${flight.verticalSpeed.toFixed(1)}`, vx, cy + 26, 12, '#eaf6ff');
  // Throttle bar.
  const tx = px + 452;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(tx, py + 22, 14, 62, 4);
  ctx.fill();
  const th = flight.throttle * 62;
  ctx.fillStyle = flight.throttle > 0.85 ? '#ff9a2e' : '#37d67a';
  ctx.beginPath();
  ctx.roundRect(tx, py + 22 + (62 - th), 14, th, 4);
  ctx.fill();
  ctx.restore();
  label(ctx, 'THR', tx + 7, py + 12, 10);
  value(ctx, `${Math.round(flight.throttle * 100)}%`, tx + 7, py + ph - 8, 12, '#eaf6ff');
  // MSL readout, right.
  const mx = px + pw - 52;
  label(ctx, 'MSL', mx, py + 12, 10);
  value(ctx, `${altitudeMslFeet(flight)}`, mx, cy - 8, 16);
  label(ctx, 'FT', mx, cy + 12, 10);
  label(ctx, `HDG ${String(Math.round(heading360(flight))).padStart(3, '0')}°`, mx, py + ph - 8, 11, '#eaf6ff');
}

// Centre message line under the compass (ring calls, warnings).
function drawMessage(ctx, W, flight) {
  if (!flight.message) return;
  ctx.save();
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(flight.message).width + 36;
  ctx.fillStyle = 'rgba(8,14,22,0.65)';
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, 56, w, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.fillText(flight.message, W / 2, 74);
  ctx.restore();
}

// Stall / speed warnings near the crosshair.
function drawWarnings(ctx, W, H, flight) {
  if (flight.state !== 'flying' && flight.state !== 'takeoff') return;
  ctx.save();
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (flight.airborne && flight.speed < FLIGHT.minFlySpeed + 6) {
    ctx.fillStyle = '#ff5a3c';
    ctx.fillText('STALL — ADD POWER, NOSE DOWN', W / 2, H * 0.56 - 92);
  }
  if (!flight.airborne && flight.speed >= FLIGHT.rotateSpeed - 6 && flight.speed < FLIGHT.rotateSpeed) {
    ctx.fillStyle = '#37d67a';
    ctx.fillText('ROTATE — PULL UP', W / 2, H * 0.56 - 92);
  }
  ctx.restore();
}

// Title screen: name, course, controls.
export function drawTitle(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.fillText('VALLEY RUNWAY', W / 2, H * 0.3);
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('RING FLIGHT', W / 2, H * 0.3 + 44);
  ctx.fillStyle = '#cfe6ff';
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText('Take off from the valley runway, thread all six glowing rings,', W / 2, H * 0.46);
  ctx.fillText('then bring her home and land on the strip.', W / 2, H * 0.46 + 26);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('W / S — throttle      ↑ / ↓ — pitch      ← / → — bank & turn', W / 2, H * 0.58);
  ctx.fillText('Mouse — steer by pointer      P — pause      R — restart', W / 2, H * 0.58 + 28);
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO FLY', W / 2, H * 0.7);
  ctx.restore();
}

// End screens: landed results or crash reason.
export function drawEnd(ctx, W, H, flight) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,20,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  if (flight.state === 'landed') {
    ctx.fillStyle = '#37d67a';
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText('TOUCHDOWN — COURSE COMPLETE', W / 2, H * 0.34);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(`TIME ${fmtTime(flight.finalTime)}      RINGS ${flight.ringsPassed}/${RING_COUNT}`, W / 2, H * 0.46);
    ctx.fillStyle = '#ffb347';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(`SCORE ${flight.finalScore}`, W / 2, H * 0.56);
  } else {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText('CRASHED', W / 2, H * 0.34);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(flight.crashReason, W / 2, H * 0.44);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(`RINGS ${flight.ringsPassed}/${RING_COUNT}      SCORE ${flight.finalScore}`, W / 2, H * 0.54);
  }
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO FLY AGAIN', W / 2, H * 0.68);
  ctx.restore();
}

// Paused overlay.
export function drawPaused(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 36);
  ctx.restore();
}

// The whole HUD layer, in order.
export function drawHud(ctx, W, H, flight, screen) {
  if (screen === 'title') {
    drawTitle(ctx, W, H);
    return;
  }
  drawCompass(ctx, W, flight);
  drawScoreBar(ctx, W, flight);
  drawMessage(ctx, W, flight);
  drawCrosshair(ctx, W, H, flight);
  drawWarnings(ctx, W, H, flight);
  drawInstruments(ctx, W, H, flight);
  if (screen === 'end') drawEnd(ctx, W, H, flight);
  if (screen === 'paused') drawPaused(ctx, W, H);
}

// Renderer for Valley Runway: sky, terrain, runway, town, rings and jet,
// all on one Canvas 2D context. The terrain is a projected heightfield:
// log-spaced depth rows ahead of the chase camera, painted far to near.

import { WORLD, RUNWAY, TOWN, RIVER, VIEW } from './config.js';
import { groundHeight, groundType, buildingHeight } from './world.js';
import { degToRad } from './physics.js';
import { hash2, mulberry32 } from './random.js';

const ROWS = 30;
const COLS = 44;

// Fixed cloud puffs, seeded once: position, size and drift are stable.
const CLOUDS = (() => {
  const rnd = mulberry32(WORLD.seed + 77);
  const list = [];
  for (let i = 0; i < 16; i += 1) {
    list.push({
      x: (rnd() - 0.5) * 5200,
      z: (rnd() - 0.5) * 5200,
      y: 300 + rnd() * 130,
      s: 90 + rnd() * 150,
      a: 0.5 + rnd() * 0.35,
    });
  }
  return list;
})();

// --- colour helpers -------------------------------------------------------

function shadeRgb(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return [
    Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f))),
    Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f))),
    Math.max(0, Math.min(255, Math.round((n & 255) * f))),
  ];
}

function cssRgb(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

const PALETTE = {
  fieldA: '#69a24b',
  fieldB: '#c2a95e',
  forest: '#3e6b34',
  water: '#2f6fb2',
  rock: '#7d7468',
  town: '#9a938a',
  runway: '#3c3f45',
};

// Haze: distant ground fades toward the horizon sky, so far mountains
// read as distant peaks instead of a wall.
const HAZE = [168, 186, 205];

function hazeRgb(rgb, t) {
  return [
    Math.round(rgb[0] * (1 - t) + HAZE[0] * t),
    Math.round(rgb[1] * (1 - t) + HAZE[1] * t),
    Math.round(rgb[2] * (1 - t) + HAZE[2] * t),
  ];
}

// --- camera ---------------------------------------------------------------

function cameraBasis(flight) {
  const h = degToRad(flight.heading);
  // Chase camera: behind and above the jet, looking ahead past it.
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const cam = {
    x: flight.x - fx * VIEW.camBehind,
    y: flight.y + VIEW.camAbove,
    z: flight.z - fz * VIEW.camBehind,
  };
  const look = {
    x: flight.x + fx * VIEW.camLookAhead,
    y: flight.y + Math.sin(degToRad(flight.pitch)) * 10,
    z: flight.z + fz * VIEW.camLookAhead,
  };
  let fwd = { x: look.x - cam.x, y: look.y - cam.y, z: look.z - cam.z };
  const len = Math.hypot(fwd.x, fwd.y, fwd.z) || 1;
  fwd = { x: fwd.x / len, y: fwd.y / len, z: fwd.z / len };
  // Right = fwd x world-up, up = right x fwd.
  let right = { x: -fwd.z, y: 0, z: fwd.x };
  const rl = Math.hypot(right.x, right.z) || 1;
  right = { x: right.x / rl, y: 0, z: right.z / rl };
  const up = {
    x: right.y * fwd.z - right.z * fwd.y,
    y: right.z * fwd.x - right.x * fwd.z,
    z: right.x * fwd.y - right.y * fwd.x,
  };
  return { cam, fwd, right, up };
}

function makeProjector(W, H, basis) {
  const focal = (H / 2) / Math.tan(degToRad(VIEW.fovDeg) / 2);
  const { cam, fwd, right, up } = basis;
  function project(px, py, pz) {
    const dx = px - cam.x;
    const dy = py - cam.y;
    const dz = pz - cam.z;
    const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (cz < VIEW.near) return null;
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * up.x + dy * up.y + dz * up.z;
    return {
      x: W / 2 + (cx / cz) * focal,
      y: H / 2 - (cy / cz) * focal,
      d: cz,
      s: focal / cz, // pixels per metre at this depth
    };
  }
  return { project, focal };
}

// --- sky, sun, clouds -----------------------------------------------------

function drawSky(ctx, W, H, flight) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b4a7a');
  g.addColorStop(0.45, '#7fa8cf');
  g.addColorStop(0.62, '#cfd9de');
  g.addColorStop(1, '#e8e2d2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun: fixed azimuth, drawn where it falls on screen.
  const sunAz = degToRad(235);
  const sunEl = degToRad(26);
  const dir = {
    x: Math.sin(sunAz) * Math.cos(sunEl),
    y: Math.sin(sunEl),
    z: -Math.cos(sunAz) * Math.cos(sunEl),
  };
  const h = degToRad(flight.heading);
  const fwd = { x: Math.sin(h), y: 0, z: -Math.cos(h) };
  const dot = dir.x * fwd.x + dir.z * fwd.z;
  if (dot > 0.15) {
    const sx = W / 2 + (dir.x * fwd.z - dir.z * fwd.x) * W * 0.9;
    const sy = H * 0.2 - dir.y * H * 0.55;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,220,140,0.55)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 95, sy - 95, 190, 190);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(sx, sy, 22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(ctx, project, W, H) {
  ctx.save();
  for (const c of CLOUDS) {
    const p = project(c.x, c.y, c.z);
    if (!p || p.x < -300 || p.x > W + 300 || p.y < -120 || p.y > H * 0.75) continue;
    const s = c.s * p.s;
    if (s < 6) continue;
    // One filled ellipse per puff, so the puffs union into a soft cloud
    // instead of cutting notches out of each other.
    ctx.fillStyle = `rgba(255,255,255,${c.a})`;
    for (const [ox, oy, rx, ry] of [
      [0, 0, 1, 0.36],
      [-0.5, 0.08, 0.6, 0.3],
      [0.55, 0.06, 0.62, 0.3],
    ]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- terrain --------------------------------------------------------------

function drawTerrain(ctx, W, H, basis, flight) {
  const { project } = makeProjector(W, H, basis);
  const aspect = W / H;
  const halfH = Math.tan(degToRad(VIEW.fovDeg) / 2);
  const halfW = halfH * aspect;
  const h = degToRad(flight.heading);
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = -fz;
  const rz = fx;

  // Depth rows, log-spaced from just ahead of the camera to the far plane.
  // The first row sits 6 m out, so the ground covers the bottom of the
  // frame even when the camera is low and nearly level.
  const depths = [];
  for (let i = 0; i < ROWS; i += 1) {
    depths.push(6 * Math.pow(VIEW.far / 6, i / (ROWS - 1)));
  }
  // Sampled ground points per row, reused to build quads.
  const grid = depths.map((d) => {
    const half = d * halfW * 1.12;
    const row = [];
    for (let j = 0; j <= COLS; j += 1) {
      const lat = -half + (2 * half * j) / COLS;
      const wx = basis.cam.x + fx * d + rx * lat;
      const wz = basis.cam.z + fz * d + rz * lat;
      const wy = groundHeight(wx, wz);
      row.push({ wx, wy, wz, p: project(wx, wy, wz) });
    }
    return row;
  });

  // Paint far rows first so near ground overdraws them.
  for (let i = ROWS - 2; i >= 0; i -= 1) {
    const far = grid[i + 1];
    const near = grid[i];
    for (let j = 0; j < COLS; j += 1) {
      const a = far[j];
      const b = far[j + 1];
      const c = near[j + 1];
      const d = near[j];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const type = groundType((a.wx + c.wx) / 2, (a.wz + c.wz) / 2);
      // Colour varies per field (260 m cells), not per render quad, so
      // the patchwork follows the land and the mesh leaves no seams.
      const jitter = 0.96 + hash2(Math.floor(a.wx / 260), Math.floor(a.wz / 260), WORLD.seed + 5) * 0.08;
      const slope = Math.max(0.92, Math.min(1.04, 1 + (a.wy - d.wy) * 0.005));
      const depth = (depths[i] + depths[i + 1]) / 2;
      const hazeT = Math.max(0, Math.min(0.6, (depth - 700) / 1900));
      ctx.fillStyle = cssRgb(hazeRgb(shadeRgb(PALETTE[type], jitter * slope), hazeT));
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// Runway strip + markings, drawn over the terrain so the strip reads at
// any distance. The strip sits a hair above the graded pad.
function drawRunway(ctx, W, H, basis) {
  const { project } = makeProjector(W, H, basis);
  const step = 40;
  const y = 4.15;
  const strip = [];
  for (let z = RUNWAY.zSouth; z >= RUNWAY.zNorth; z -= step) {
    strip.push(z);
  }
  strip.push(RUNWAY.zNorth);
  ctx.fillStyle = '#3c3f45';
  for (let i = 0; i < strip.length - 1; i += 1) {
    const z0 = strip[i];
    const z1 = strip[i + 1];
    const p0 = project(RUNWAY.x - RUNWAY.halfWidth, y, z0);
    const p1 = project(RUNWAY.x + RUNWAY.halfWidth, y, z0);
    const p2 = project(RUNWAY.x + RUNWAY.halfWidth, y, z1);
    const p3 = project(RUNWAY.x - RUNWAY.halfWidth, y, z1);
    if (!p0 || !p1 || !p2 || !p3) continue;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fill();
  }
  // Centreline dashes + edge lines + threshold bars, as thin white quads.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let z = RUNWAY.zSouth - 60; z > RUNWAY.zNorth + 60; z -= 80) {
    const p0 = project(-2, y + 0.06, z);
    const p1 = project(2, y + 0.06, z);
    const p2 = project(2, y + 0.06, z - 40);
    const p3 = project(-2, y + 0.06, z - 40);
    if (!p0 || !p1 || !p2 || !p3) continue;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fill();
  }
  for (const z of [RUNWAY.zSouth - 14, RUNWAY.zNorth + 14]) {
    const p0 = project(-RUNWAY.halfWidth + 3, y + 0.06, z);
    const p1 = project(RUNWAY.halfWidth - 3, y + 0.06, z);
    const p2 = project(RUNWAY.halfWidth - 3, y + 0.06, z - 8);
    const p3 = project(-RUNWAY.halfWidth + 3, y + 0.06, z - 8);
    if (!p0 || !p1 || !p2 || !p3) continue;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fill();
  }
}

// Town buildings as simple projected boxes: roof + two lit faces.
function drawTown(ctx, W, H, basis) {
  const { project } = makeProjector(W, H, basis);
  const pitch = TOWN.block + TOWN.gap;
  const boxes = [];
  for (let col = 0; col < TOWN.cols; col += 1) {
    for (let row = 0; row < TOWN.rows; row += 1) {
      const x0 = TOWN.x0 + col * pitch;
      const z0 = TOWN.z0 + row * pitch;
      const x1 = x0 + TOWN.block;
      const z1 = z0 + TOWN.block;
      const h = buildingHeight(col, row);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const dx = cx - basis.cam.x;
      const dz = cz - basis.cam.z;
      boxes.push({ x0, x1, z0, z1, h, d: dx * dx + dz * dz });
    }
  }
  boxes.sort((a, b) => b.d - a.d);
  for (const b of boxes) {
    const gy = 4;
    const top = b.h + gy;
    const c = [
      project(b.x0, top, b.z0),
      project(b.x1, top, b.z0),
      project(b.x1, top, b.z1),
      project(b.x0, top, b.z1),
    ];
    const f0 = project(b.x0, gy, b.z0);
    const f1 = project(b.x1, gy, b.z0);
    const f2 = project(b.x1, gy, b.z1);
    const f3 = project(b.x0, gy, b.z1);
    if (!c.every(Boolean) || !f0 || !f1 || !f2 || !f3) continue;
    // South face, east face, then roof.
    ctx.fillStyle = '#6f6a72';
    ctx.beginPath();
    ctx.moveTo(f0.x, f0.y);
    ctx.lineTo(f1.x, f1.y);
    ctx.lineTo(c[1].x, c[1].y);
    ctx.lineTo(c[0].x, c[0].y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#857f88';
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(f2.x, f2.y);
    ctx.lineTo(c[2].x, c[2].y);
    ctx.lineTo(c[1].x, c[1].y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8a3ab';
    ctx.beginPath();
    ctx.moveTo(c[0].x, c[0].y);
    ctx.lineTo(c[1].x, c[1].y);
    ctx.lineTo(c[2].x, c[2].y);
    ctx.lineTo(c[3].x, c[3].y);
    ctx.closePath();
    ctx.fill();
  }
}

// Rings: glowing ellipses facing the approaching jet, far to near.
function drawRings(ctx, W, H, basis, flight) {
  const { project } = makeProjector(W, H, basis);
  const ordered = [...flight.rings].sort((a, b) => {
    const da = (a.x - basis.cam.x) ** 2 + (a.z - basis.cam.z) ** 2;
    const db = (b.x - basis.cam.x) ** 2 + (b.z - basis.cam.z) ** 2;
    return db - da;
  });
  for (const ring of ordered) {
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    // Ring plane faces the jet: right vector is horizontal, perpendicular
    // to the view direction at the ring.
    const dx = ring.x - basis.cam.x;
    const dz = ring.z - basis.cam.z;
    const dl = Math.hypot(dx, dz) || 1;
    const rx = -dz / dl;
    const rz = dx / dl;
    const pr = project(ring.x + rx * ring.r, ring.y, ring.z + rz * ring.r);
    const pt = project(ring.x, ring.y + ring.r, ring.z);
    if (!pr || !pt) continue;
    const sx = Math.abs(pr.x - centre.x);
    const sy = Math.abs(pt.y - centre.y);
    if (sx < 2 || sy < 2) continue;
    const next = ring.index === flight.ringsPassed;
    const done = ring.passed;
    const col = done ? '#37d67a' : next ? '#ff9a2e' : '#ff5a3c';
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, centre.s * 1.6);
    ctx.shadowColor = col;
    ctx.shadowBlur = 18;
    ctx.globalAlpha = done ? 0.55 : 0.95;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, sx, sy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // Beacon pole down to the ground, so the ring reads from far away.
    const base = project(ring.x, groundHeight(ring.x, ring.z), ring.z);
    if (base) {
      ctx.save();
      ctx.strokeStyle = next ? 'rgba(255,154,46,0.8)' : 'rgba(255,90,60,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(centre.x, centre.y);
      ctx.lineTo(base.x, base.y);
      ctx.stroke();
      ctx.restore();
    }
    if (next) {
      ctx.save();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(13, Math.round(centre.s * 2.2))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`RING ${ring.index + 1}`, centre.x, centre.y - sy - 10);
      ctx.restore();
    }
  }
}

// The jet, drawn in screen space at the centre, banking with roll.
function drawJet(ctx, W, H, flight) {
  const cx = W / 2;
  const cy = H * 0.56;
  const s = Math.min(W, H) / 620;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(degToRad(-flight.roll) * 0.9);
  ctx.scale(s, s);
  // Engine glow, brighter with throttle.
  const glow = 0.25 + flight.throttle * 0.75;
  const grad = ctx.createRadialGradient(0, 26, 2, 0, 26, 34 * glow + 8);
  grad.addColorStop(0, `rgba(255,180,80,${0.85 * glow})`);
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 26, 34 * glow + 8, 0, Math.PI * 2);
  ctx.fill();
  // Main wings, swept back.
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.lineTo(-118, 34);
  ctx.lineTo(-112, 46);
  ctx.lineTo(-10, 26);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, 6);
  ctx.lineTo(118, 34);
  ctx.lineTo(112, 46);
  ctx.lineTo(10, 26);
  ctx.closePath();
  ctx.fill();
  // Tailplane + twin fins.
  ctx.fillStyle = '#9aa0ab';
  ctx.beginPath();
  ctx.moveTo(-8, 22);
  ctx.lineTo(-52, 44);
  ctx.lineTo(-46, 52);
  ctx.lineTo(-4, 34);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 22);
  ctx.lineTo(52, 44);
  ctx.lineTo(46, 52);
  ctx.lineTo(4, 34);
  ctx.closePath();
  ctx.fill();
  // Fuselage: tapered body, seen from behind and above.
  const body = ctx.createLinearGradient(-14, 0, 14, 0);
  body.addColorStop(0, '#8f96a3');
  body.addColorStop(0.5, '#e8ebef');
  body.addColorStop(1, '#7d838f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.quadraticCurveTo(13, -30, 15, 8);
  ctx.quadraticCurveTo(15, 30, 9, 38);
  ctx.lineTo(-9, 38);
  ctx.quadraticCurveTo(-15, 30, -15, 8);
  ctx.quadraticCurveTo(-13, -30, 0, -72);
  ctx.closePath();
  ctx.fill();
  // Canopy glint.
  ctx.fillStyle = 'rgba(70,140,200,0.85)';
  ctx.beginPath();
  ctx.ellipse(0, -44, 7, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-2, -50, 2.4, 7, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Engine nozzles.
  ctx.fillStyle = '#2c2f36';
  ctx.beginPath();
  ctx.arc(-6, 34, 5, 0, Math.PI * 2);
  ctx.arc(6, 34, 5, 0, Math.PI * 2);
  ctx.fill();
  // Nav lights: red port, green starboard.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-116, 40, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#34d17b';
  ctx.beginPath();
  ctx.arc(116, 40, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// One full frame: sky, clouds, terrain, runway, town, rings, jet.
export function renderFrame(ctx, W, H, flight) {
  const basis = cameraBasis(flight);
  drawSky(ctx, W, H, flight);
  const { project } = makeProjector(W, H, basis);
  drawClouds(ctx, project, W, H);
  drawTerrain(ctx, W, H, basis, flight);
  drawRunway(ctx, W, H, basis);
  drawTown(ctx, W, H, basis);
  drawRings(ctx, W, H, basis, flight);
  drawJet(ctx, W, H, flight);
}

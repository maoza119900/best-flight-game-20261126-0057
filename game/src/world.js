// The valley: terrain height, river, lake, town, runway and rings.
// All of it is analytic — heightAt(x, z) is a pure function of the seed —
// so the renderer, the physics and the screenshots always agree.

import { WORLD, RUNWAY, RINGS, TOWN, RIVER } from './config.js';
import { fbm, hash2 } from './random.js';

// Where the river's centreline sits at a given z (it meanders).
export function riverXAt(z) {
  return RIVER.baseX + RIVER.amp * Math.sin(z * RIVER.k + RIVER.phase);
}

// Distance from (x, z) to the river centreline, in metres.
export function riverDistance(x, z) {
  return Math.abs(x - riverXAt(z));
}

// Is (x, z) inside the lake disc?
export function inLake(x, z) {
  const dx = x - RIVER.lakeX;
  const dz = z - RIVER.lakeZ;
  return dx * dx + dz * dz < RIVER.lakeR * RIVER.lakeR;
}

// Is (x, z) on the runway strip?
export function onRunway(x, z) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth &&
    z >= RUNWAY.zNorth &&
    z <= RUNWAY.zSouth
  );
}

// Is (x, z) inside the town's block grid?
export function townBlockAt(x, z) {
  const lx = x - TOWN.x0;
  const lz = z - TOWN.z0;
  if (lx < 0 || lz < 0) return null;
  const pitch = TOWN.block + TOWN.gap;
  const col = Math.floor(lx / pitch);
  const row = Math.floor(lz / pitch);
  if (col >= TOWN.cols || row >= TOWN.rows) return null;
  const bx = lx - col * pitch;
  const bz = lz - row * pitch;
  if (bx > TOWN.block || bz > TOWN.block) return null;
  return { col, row };
}

// Height of one town building, metres, from its lattice hash.
export function buildingHeight(col, row) {
  const h = hash2(col * 7 + 3, row * 11 + 5, WORLD.seed);
  return TOWN.minH + h * (TOWN.maxH - TOWN.minH);
}

// Flat-ground mask: 1 on the runway and in town, fading to 0 outside.
// The runway and the town sit on a graded pad, not on the hills.
function flatMask(x, z) {
  let m = 0;
  const rdx = Math.abs(x - RUNWAY.x) - RUNWAY.halfWidth;
  const rdz = Math.max(RUNWAY.zNorth - z, z - RUNWAY.zSouth, 0);
  const rd = Math.max(rdx, rdz);
  if (rd < 90) m = Math.max(m, 1 - Math.max(0, rd) / 90);
  const tdx = Math.max(TOWN.x0 - x, x - (TOWN.x0 + TOWN.cols * (TOWN.block + TOWN.gap)), 0);
  const tdz = Math.max(TOWN.z0 - z, z - (TOWN.z0 + TOWN.rows * (TOWN.block + TOWN.gap)), 0);
  const td = Math.max(tdx, tdz);
  if (td < 70) m = Math.max(m, 1 - Math.max(0, td) / 70);
  return Math.min(1, m);
}

// Raw hill height before flattening: rolling fbm hills plus a mountain
// ring that rises with distance from the valley centre.
function hillHeight(x, z) {
  const rolling = fbm(x * WORLD.hillFreq, z * WORLD.hillFreq, WORLD.seed, 3);
  const ridge = fbm(x * WORLD.ridgeFreq + 40, z * WORLD.ridgeFreq - 17, WORLD.seed + 7, 2);
  let h = rolling * WORLD.hillAmp + ridge * WORLD.ridgeAmp * 0.4;
  const dist = Math.sqrt(x * x + z * z);
  const edge = Math.max(0, (dist - 2200) / 800);
  h += edge * edge * 190;
  return h;
}

// Ground height at (x, z), metres above the datum. The river carves a
// channel down to the waterline; the lake is a flat disc at water level.
export function groundHeight(x, z) {
  let h = hillHeight(x, z);
  const rd = riverDistance(x, z);
  if (rd < RIVER.halfWidth + 140) {
    const t = Math.max(0, (rd - RIVER.halfWidth) / 140);
    const target = WORLD.waterLevel - 1.5;
    h = target + (h - target) * t * t;
  }
  if (inLake(x, z)) h = Math.min(h, WORLD.waterLevel - 1.5);
  const flat = flatMask(x, z);
  if (flat > 0) h = h * (1 - flat) + 4 * flat;
  return h;
}

// Is the ground at (x, z) under water?
export function isWater(x, z) {
  if (inLake(x, z)) return true;
  return riverDistance(x, z) < RIVER.halfWidth && groundHeight(x, z) < WORLD.waterLevel;
}

// Land type for colouring: water, runway, town, field, forest, rock.
// Fields are 260 m cells, so the patchwork reads at flying altitude
// instead of flickering cell by cell.
export function groundType(x, z) {
  if (onRunway(x, z)) return 'runway';
  if (isWater(x, z)) return 'water';
  if (townBlockAt(x, z)) return 'town';
  const h = groundHeight(x, z);
  if (h > 120) return 'rock';
  const fx = Math.floor(x / 260);
  const fz = Math.floor(z / 260);
  const field = hash2(fx, fz, WORLD.seed + 31);
  if (field < 0.16) return 'forest';
  if (field < 0.2) return 'fieldB';
  return 'fieldA';
}

// The ring course, with a lit flag the game toggles as rings are passed.
export function makeRings() {
  return RINGS.map((r, i) => ({ ...r, index: i, passed: false }));
}

// Distance from a point to the centre of ring `i`, in metres.
export function ringDistance(px, py, pz, ring) {
  const dx = px - ring.x;
  const dy = py - ring.y;
  const dz = pz - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

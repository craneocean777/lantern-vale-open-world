// Lantern Vale — world generation. A seeded painter lays the terrain once
// onto an offscreen canvas (biomes, river, lake, roads, fields), then
// scatters trees, rocks, houses and lantern posts the renderer culls by
// camera. Same seed every visit, so the map always matches the world.

import { WORLD, TOWNS, ROADS, LANDMARKS, BEACONS, VISTAS } from './world-data.js';
import { CURIOS, SECRET_PLACES } from './secrets.js';

export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const LAKE = { x: 3500, y: 2220, rx: 660, ry: 440 };
export const RIVER = [[2350, 560], [2420, 980], [2560, 1420], [2720, 1820], [2920, 2080], [3120, 2200]];
// Where roads cross the water, bridges carry you over. Each bridge lies
// along its road: the north road fords the river on the way to Frostmere,
// and the lakeside climb crosses Mirror Lake's south-east shore. Angle is
// the road's heading there, length spans the water with both ends on land.
export const BRIDGES = [
  { x: 2385, y: 815, angle: Math.atan2(780 - 900, 2600 - 1900), length: 340 },
  { x: 3530, y: 2470, angle: Math.atan2(2250 - 2750, 3650 - 3350), length: 380 },
];

function onBridge(x, y) {
  return BRIDGES.some((b) => {
    const dx = Math.cos(b.angle) * b.length / 2;
    const dy = Math.sin(b.angle) * b.length / 2;
    return distanceToSegment(x, y, b.x - dx, b.y - dy, b.x + dx, b.y + dy) < 58;
  });
}
// A hidden isle in Mirror Lake, reached by stepping stones from the south
// shore — walkable, but on no map and no road.
export const LAKE_ISLE = { x: 3550, y: 2150, r: 120 };
export const STEPPING_STONES = [
  { x: 3520, y: 2560, r: 62 }, { x: 3545, y: 2450, r: 58 },
  { x: 3525, y: 2350, r: 58 }, { x: 3545, y: 2260, r: 62 },
];

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function roadDistance(x, y) {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const d = distanceToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

export function isWater(x, y) {
  // Roads that cross water run on stone causeways (painted as such), so
  // the road you see is always the road you can walk — no air walls.
  if (roadDistance(x, y) < 56) return false;
  const lakeNorm = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeNorm < 1) {
    if (onBridge(x, y)) return false;
    if (Math.hypot(x - LAKE_ISLE.x, y - LAKE_ISLE.y) < LAKE_ISLE.r) return false;
    for (const stone of STEPPING_STONES) {
      if (Math.hypot(x - stone.x, y - stone.y) < stone.r) return false;
    }
    return true;
  }
  for (let i = 0; i < RIVER.length - 1; i++) {
    if (distanceToSegment(x, y, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]) < 52) {
      return !onBridge(x, y);
    }
  }
  // The falls' feeder stream and the lake outlet are water too.
  const creeks = [
    [[2280, 60], [2310, 220], [2290, 380], [2330, 500], [2350, 580]],
    [[4120, 2380], [4480, 2520], [4920, 2620], [5480, 2760], [6100, 2920], [6420, 3000]],
  ];
  for (const creek of creeks) {
    for (let i = 0; i < creek.length - 1; i++) {
      if (distanceToSegment(x, y, creek[i][0], creek[i][1], creek[i + 1][0], creek[i + 1][1]) < 24) {
        return true;
      }
    }
  }
  return false;
}

export function biomeAt(x, y) {
  if (isWater(x, y)) return 'Mirror Lake';
  const lakeNorm = ((x - LAKE.x) / (LAKE.rx + 130)) ** 2 + ((y - LAKE.y) / (LAKE.ry + 130)) ** 2;
  if (lakeNorm < 1) return 'Mirror Lake Shore';
  if (y < 1500 && x > 3450) return 'Frostmere Snowfield';
  if (x > 4250 && y > 2650) return 'Amber Dunes';
  if (x < 2450 && y < 2350) return 'Pinewood Reach';
  if (y > 3300 && x < 2600) return 'Ember Meadow';
  return 'Lantern Vale Heartland';
}

const BIOME_PAINT = {
  'Ember Meadow': ['#7fae56', '#8fbc62', '#749f4e', '#a5c96e'],
  'Pinewood Reach': ['#4d7a4a', '#568551', '#426e42', '#5f9157'],
  'Mirror Lake Shore': ['#c9bd8f', '#b7c48a', '#d6c99c', '#a9bd7f'],
  'Amber Dunes': ['#e0b96e', '#eac67e', '#d4a95c', '#f0d08c'],
  'Frostmere Snowfield': ['#e8eef4', '#dfe9f2', '#f2f6fa', '#d3e2ee'],
  'Lantern Vale Heartland': ['#79a85b', '#86b464', '#6f9c52', '#93bd6c'],
};

function paintTerrain(rng) {
  const scale = 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width * scale;
  canvas.height = WORLD.height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#79a85b';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Painterly biome patches: thousands of soft ellipses in biome colours.
  for (let i = 0; i < 5200; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const palette = BIOME_PAINT[biomeAt(x, y)] || BIOME_PAINT['Lantern Vale Heartland'];
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.globalAlpha = 0.5 + rng() * 0.5;
    ctx.beginPath();
    ctx.ellipse(x, y, 60 + rng() * 190, 40 + rng() * 120, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Crop fields around Emberbrook and Dunehaven.
  paintFields(ctx, rng, 620, 3850, '#c9a94e');
  paintFields(ctx, rng, 1500, 3980, '#9db45c');
  paintFields(ctx, rng, 4780, 4080, '#b98a3e');

  // Dune ripples.
  ctx.strokeStyle = 'rgba(180,130,60,0.35)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 90; i++) {
    const x = 4300 + rng() * 2000;
    const y = 2750 + rng() * 1950;
    ctx.beginPath();
    ctx.arc(x, y, 40 + rng() * 90, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  paintRiverAndLake(ctx, makeRng(0x51ab)); // own rng: decor scatter stays put
  paintCauseways(ctx);
  paintRoads(ctx);
  paintTownPlazas(ctx);
  paintBridges(ctx);
  return canvas;
}

function paintFields(ctx, rng, cx, cy, colour) {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.55 + rng() * 0.3;
      ctx.fillRect(cx + col * 150, cy + row * 92, 138, 80);
      ctx.strokeStyle = 'rgba(90,70,30,0.35)';
      ctx.lineWidth = 2;
      for (let line = 1; line < 5; line++) {
        ctx.beginPath();
        ctx.moveTo(cx + col * 150, cy + row * 92 + line * 16);
        ctx.lineTo(cx + col * 150 + 138, cy + row * 92 + line * 16);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function paintRiverAndLake(ctx, rng) {
  // A river is not one blue stroke: wet dark bank, pale sand, shallow
  // rim, deep heart, then flow streaks and foam so it reads as moving
  // water with banks a player can trust (visual edge = collision edge).
  const smoothPath = (offsetX = 0, offsetY = 0) => {
    ctx.beginPath();
    ctx.moveTo(RIVER[0][0] + offsetX, RIVER[0][1] + offsetY);
    for (let i = 1; i < RIVER.length - 1; i++) {
      const mx = (RIVER[i][0] + RIVER[i + 1][0]) / 2 + offsetX;
      const my = (RIVER[i][1] + RIVER[i + 1][1]) / 2 + offsetY;
      ctx.quadraticCurveTo(RIVER[i][0] + offsetX, RIVER[i][1] + offsetY, mx, my);
    }
    const last = RIVER[RIVER.length - 1];
    ctx.lineTo(last[0] + offsetX, last[1] + offsetY);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Lake shore: wet ring, sand ring, then graded water.
  ctx.fillStyle = '#8a9a5e';
  ctx.beginPath();
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 74, LAKE.ry + 74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e3d29b';
  ctx.beginPath();
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 40, LAKE.ry + 40, 0, 0, Math.PI * 2);
  ctx.fill();
  const water = ctx.createRadialGradient(LAKE.x - 200, LAKE.y - 150, 60, LAKE.x, LAKE.y, LAKE.rx);
  water.addColorStop(0, '#8fd0dd');
  water.addColorStop(0.45, '#55a3c0');
  water.addColorStop(0.8, '#3a7fa3');
  water.addColorStop(1, '#2e6a8f');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shallow rim light just inside the lake edge.
  ctx.strokeStyle = 'rgba(205,240,245,0.5)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx - 14, LAKE.ry - 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  // River layers, widest bank to deepest heart.
  const layers = [
    ['#7d8f57', 168], // wet grassy bank
    ['#e0cd96', 140], // sand
    ['#79bccf', 114], // shallows
    ['#478fb2', 88],  // main flow
    ['#33769c', 54],  // deep channel
  ];
  for (const [colour, width] of layers) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    smoothPath();
    ctx.stroke();
  }
  // Sunlit flow line, offset toward the light.
  ctx.strokeStyle = 'rgba(200,238,248,0.45)';
  ctx.lineWidth = 20;
  smoothPath(-16, -6);
  ctx.stroke();
  // Flow streaks: short pale dashes following the current downstream.
  ctx.strokeStyle = 'rgba(230,250,255,0.55)';
  ctx.lineWidth = 4;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, ay] = RIVER[i];
    const [bx, by] = RIVER[i + 1];
    const ang = Math.atan2(by - ay, bx - ax);
    const nx = Math.cos(ang + Math.PI / 2);
    const ny = Math.sin(ang + Math.PI / 2);
    for (let t = 0.06; t < 1; t += 0.09) {
      const spread = (rng() - 0.5) * 56;
      const x = ax + (bx - ax) * t + nx * spread;
      const y = ay + (by - ay) * t + ny * spread;
      const len = 26 + rng() * 44;
      ctx.globalAlpha = 0.25 + rng() * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(ang) * len * 0.5 + nx * 6, y + Math.sin(ang) * len * 0.5 + ny * 6,
        x + Math.cos(ang) * len, y + Math.sin(ang) * len,
      );
      ctx.stroke();
    }
    // Foam flecks hugging both banks.
    ctx.fillStyle = 'rgba(245,253,255,0.8)';
    for (let t = 0.02; t < 1; t += 0.045) {
      for (const side of [-1, 1]) {
        if (rng() < 0.35) continue;
        const off = side * (44 + rng() * 14);
        const x = ax + (bx - ax) * t + nx * off;
        const y = ay + (by - ay) * t + ny * off;
        ctx.globalAlpha = 0.35 + rng() * 0.5;
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + rng() * 9, 2.5 + rng() * 3.5, ang, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Reeds and bank stones where water meets land.
    for (let t = 0.03; t < 1; t += 0.07) {
      for (const side of [-1, 1]) {
        if (rng() < 0.45) continue;
        const off = side * (62 + rng() * 22);
        const x = ax + (bx - ax) * t + nx * off;
        const y = ay + (by - ay) * t + ny * off;
        ctx.globalAlpha = 1;
        if (rng() < 0.6) {
          ctx.strokeStyle = '#5d8a4a';
          ctx.lineWidth = 3;
          for (let blade = -2; blade <= 2; blade++) {
            ctx.beginPath();
            ctx.moveTo(x + blade * 4, y);
            ctx.quadraticCurveTo(x + blade * 6, y - 16, x + blade * 9, y - 26 - rng() * 12);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = '#98a2a4';
          ctx.beginPath();
          ctx.ellipse(x, y, 10 + rng() * 12, 7 + rng() * 7, rng() * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.ellipse(x - 4, y - 4, 6, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.globalAlpha = 1;
  // Lake sparkle: still-water glints, denser toward the light.
  ctx.strokeStyle = 'rgba(235,252,255,0.6)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 130; i++) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng()) * 0.92;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr;
    const y = LAKE.y + Math.sin(a) * LAKE.ry * rr;
    const len = 16 + rng() * 42;
    ctx.globalAlpha = 0.15 + rng() * 0.45;
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.quadraticCurveTo(x, y - 4 - rng() * 5, x + len / 2, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Where the water comes from and where it goes: a hill stream feeds
  // Veil Falls from the north, and Mirror Lake drains east to the vale edge.
  const creek = (pts, width) => {
    for (const [colour, wdt] of [['#e0cd96', width + 26], ['#79bccf', width + 8], ['#478fb2', width]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = wdt;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
  };
  creek([[2280, 60], [2310, 220], [2290, 380], [2330, 500], [2350, 580]], 34);
  creek([[4120, 2380], [4480, 2520], [4920, 2620], [5480, 2760], [6100, 2920], [6420, 3000]], 40);
  // The hidden isle and its stepping stones, painted over the water.
  for (const stone of STEPPING_STONES) {
    ctx.fillStyle = 'rgba(30,70,90,0.35)';
    ctx.beginPath();
    ctx.ellipse(stone.x + 6, stone.y + 10, stone.r * 0.85, stone.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa5a8';
    ctx.beginPath();
    ctx.ellipse(stone.x, stone.y, stone.r * 0.82, stone.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bcc7c9';
    ctx.beginPath();
    ctx.ellipse(stone.x - 8, stone.y - 8, stone.r * 0.55, stone.r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,253,255,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(stone.x, stone.y + 6, stone.r * 0.95, stone.r * 0.66, 0, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = '#e3d29b';
  ctx.beginPath();
  ctx.ellipse(LAKE_ISLE.x, LAKE_ISLE.y, LAKE_ISLE.r + 24, (LAKE_ISLE.r + 24) * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#86b464';
  ctx.beginPath();
  ctx.ellipse(LAKE_ISLE.x, LAKE_ISLE.y, LAKE_ISLE.r, LAKE_ISLE.r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Stone causeways under every stretch of road that crosses water, with a
// pale stone rim, so a road over the lake reads as built ground.
function paintCauseways(ctx) {
  const rawWater = (x, y) => {
    const lakeNorm = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
    if (lakeNorm < 1.04) return true;
    for (let i = 0; i < RIVER.length - 1; i++) {
      if (distanceToSegment(x, y, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]) < 62) return true;
    }
    return false;
  };
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i];
      const [bx, by] = road[i + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 26);
      for (let s = 0; s <= steps; s++) {
        const x = ax + (bx - ax) * (s / steps);
        const y = ay + (by - ay) * (s / steps);
        if (!rawWater(x, y)) continue;
        ctx.fillStyle = '#7e858c';
        ctx.beginPath();
        ctx.ellipse(x, y + 5, 66, 58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#99a0a6';
        ctx.beginPath();
        ctx.ellipse(x, y, 62, 54, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function paintRoads(ctx) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of ROADS) {
    // Pale worn edge, warm dirt heart, then a dashed centre line.
    for (const [width, colour] of [[92, '#cbb98a'], [76, '#bfa06e'], [58, '#c9ab77']]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,244,214,0.75)';
    ctx.lineWidth = 5;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function paintTownPlazas(ctx) {
  for (const town of TOWNS) {
    ctx.fillStyle = '#cdbb92';
    ctx.beginPath();
    ctx.ellipse(town.x, town.y, 330, 262, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c2ab7e';
    ctx.beginPath();
    ctx.ellipse(town.x, town.y, 190, 148, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,95,55,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(town.x, town.y, 190, 148, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paintBridges(ctx) {
  for (const bridge of BRIDGES) {
    const half = bridge.length / 2;
    ctx.save();
    ctx.translate(bridge.x, bridge.y);
    ctx.rotate(bridge.angle);
    // Stone abutments where the deck meets the road at both ends.
    ctx.fillStyle = '#8d9299';
    ctx.fillRect(-half - 26, -58, 44, 116);
    ctx.fillRect(half - 18, -58, 44, 116);
    // Deck with cross planks.
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(-half, -46, bridge.length, 92);
    ctx.fillStyle = '#a07a50';
    for (let x = -half + 6; x < half - 12; x += 24) ctx.fillRect(x, -46, 17, 92);
    // Rails with posts, so it reads as a bridge from any distance.
    ctx.fillStyle = '#6e5133';
    ctx.fillRect(-half, -56, bridge.length, 11);
    ctx.fillRect(-half, 45, bridge.length, 11);
    ctx.fillStyle = '#5d4429';
    for (let x = -half + 8; x < half; x += 56) {
      ctx.fillRect(x, -60, 12, 20);
      ctx.fillRect(x, 40, 12, 20);
    }
    ctx.restore();
  }
}

function scatterDecor(rng) {
  const decor = [];
  const colliders = [];
  const clearOfTown = (x, y, pad) => TOWNS.every((t) => Math.hypot(x - t.x, y - t.y) > 360 + pad);
  const clearOfLandmark = (x, y) => LANDMARKS.every((l) => Math.hypot(x - l.x, y - l.y) > 150);

  // Trees: pines in the north-west, round trees in the meadow, snow pines
  // in Frostmere, cacti in the dunes. Density follows the biome.
  for (let i = 0; i < 2600; i++) {
    const x = 80 + rng() * (WORLD.width - 160);
    const y = 80 + rng() * (WORLD.height - 160);
    const biome = biomeAt(x, y);
    if (biome === 'Mirror Lake' || roadDistance(x, y) < 78) continue;
    if (!clearOfTown(x, y, 0) || !clearOfLandmark(x, y)) continue;
    const density = { 'Pinewood Reach': 0.92, 'Frostmere Snowfield': 0.55, 'Amber Dunes': 0.3,
      'Ember Meadow': 0.42, 'Mirror Lake Shore': 0.35, 'Lantern Vale Heartland': 0.5 }[biome] ?? 0.4;
    if (rng() > density) continue;
    const kind = biome === 'Amber Dunes' ? 'cactus'
      : biome === 'Pinewood Reach' || biome === 'Frostmere Snowfield' ? 'pine' : 'roundtree';
    const size = 0.8 + rng() * 0.7;
    decor.push({ kind, x, y, size, seed: rng() * 100, snow: biome === 'Frostmere Snowfield' });
    // Only the trunk blocks walking; canopies may overlap, so a forest
    // reads dense but always has a way through.
    colliders.push({ x, y: y + 8, r: 11 * size });
  }

  // Rocks and boulders, heavier near the snowfield and the spire.
  for (let i = 0; i < 420; i++) {
    const x = 80 + rng() * (WORLD.width - 160);
    const y = 80 + rng() * (WORLD.height - 160);
    if (isWater(x, y) || roadDistance(x, y) < 70 || !clearOfTown(x, y, -60)) continue;
    const size = 0.6 + rng() * 1.3;
    decor.push({ kind: 'rock', x, y, size, seed: rng() * 100, snow: biomeAt(x, y) === 'Frostmere Snowfield' });
    // Every rock blocks: what looks solid is solid, at any size.
    colliders.push({ x, y, r: 15 * size });
  }

  // Flowers and grass tufts: pure colour, no collision, culled hard.
  for (let i = 0; i < 2200; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const biome = biomeAt(x, y);
    if (biome === 'Mirror Lake' || biome === 'Amber Dunes' || biome === 'Frostmere Snowfield') continue;
    if (roadDistance(x, y) < 52) continue;
    decor.push({ kind: rng() < 0.45 ? 'flowers' : 'grass', x, y, size: 0.7 + rng() * 0.8, seed: rng() * 100 });
  }

  decor.sort((a, b) => a.y - b.y);
  return { decor, colliders };
}

function buildHouses(rng) {
  const houses = [];
  const colliders = [];
  for (const town of TOWNS) {
    // A ring of homes around each plaza, plus one larger inn with a sign.
    // Houses keep a lane between them: bounding boxes never overlap, and
    // a slot that cannot fit clear of roads, water and neighbours is
    // simply left empty rather than stacked.
    const count = 9;
    const placed = [];
    for (let i = 0; i < count; i++) {
      const w = 104 + rng() * 44;
      const h = 84 + rng() * 30;
      let spot = null;
      for (let attempt = 0; attempt < 40 && !spot; attempt++) {
        const angle = (i / count) * Math.PI * 2 + (attempt % 8) * 0.09;
        const radius = 255 + Math.floor(attempt / 8) * 75 + rng() * 30;
        const x = town.x + Math.cos(angle) * radius;
        const y = town.y + Math.sin(angle) * radius * 0.8;
        if (roadDistance(x, y) <= 165 || isWater(x, y)) continue;
        const overlaps = placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 38
          && Math.abs(p.y - y) < (p.h + h) / 2 + 38);
        if (!overlaps) spot = { x, y };
      }
      if (!spot) continue;
      placed.push({ ...spot, w, h });
      houses.push({ ...spot, w, h, roof: town.roof, wall: ['#f3e5c8', '#ecd9b8', '#f7ecd4'][i % 3],
        inn: i === 0, town: town.id, seed: rng() * 100 });
      colliders.push({ x: spot.x, y: spot.y + 6, r: Math.max(w, h) * 0.36 });
    }
  }
  return { houses, colliders };
}

function buildLanternPosts() {
  // A lantern every stretch of road: they draw the route at dusk and give
  // the night screenshots their dotted line of light.
  const posts = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i];
      const [bx, by] = road[i + 1];
      const length = Math.hypot(bx - ax, by - ay);
      const steps = Math.floor(length / 300);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        const side = s % 2 === 0 ? 58 : -58;
        const nx = -(by - ay) / length;
        const ny = (bx - ax) / length;
        posts.push({ x: ax + (bx - ax) * t + nx * side, y: ay + (by - ay) * t + ny * side });
      }
    }
  }
  return posts;
}

function scatterGlowshards(rng) {
  // Thirty shards: a few near landmarks to reward the famous views, the
  // rest off-road so detours pay.
  const shards = [];
  for (const landmark of LANDMARKS) {
    // Beside the landmark, but never in the water: walk a small ring of
    // candidate spots until one stands on dry land.
    let spot = { x: landmark.x + 120, y: landmark.y + 90 };
    for (let a = 0; a < 16 && isWater(spot.x, spot.y); a++) {
      const angle = (a / 16) * Math.PI * 2;
      spot = { x: landmark.x + Math.cos(angle) * 170, y: landmark.y + Math.sin(angle) * 150 };
    }
    shards.push({ ...spot, taken: false });
  }
  let guard = 0;
  while (shards.length < 30 && guard++ < 4000) {
    const x = 160 + rng() * (WORLD.width - 320);
    const y = 160 + rng() * (WORLD.height - 320);
    if (isWater(x, y) || roadDistance(x, y) < 130) continue;
    if (TOWNS.some((t) => Math.hypot(x - t.x, y - t.y) < 460)) continue;
    if (shards.some((s) => Math.hypot(s.x - x, s.y - y) < 340)) continue;
    shards.push({ x, y, taken: false });
  }
  return shards;
}

export function buildWorld() {
  const rng = makeRng(20261226);
  const terrain = paintTerrain(rng);
  const { decor, colliders: decorColliders } = scatterDecor(rng);
  const { houses, colliders: houseColliders } = buildHouses(rng);
  const shards = scatterGlowshards(rng);
  // Every goal stands in a clearing. Trees and rocks are thinned around
  // shards, postcards, beacons and the valley's quieter corners, so a
  // player who spots one always sees a way to walk to it — no prize
  // glinting unreachable inside a wall of pines.
  const clearings = [
    ...shards.map((s) => ({ x: s.x, y: s.y, r: 165 })),
    ...VISTAS.map((v) => ({ x: v.x, y: v.y, r: 150 })),
    ...BEACONS.map((b) => ({ x: b.x, y: b.y, r: 150 })),
    ...CURIOS.map((c) => ({ x: c.x, y: c.y, r: 130 })),
    ...SECRET_PLACES.map((p) => ({ x: p.x, y: p.y, r: 180 })),
  ];
  const inClearing = (x, y) => clearings.some((c) => Math.hypot(x - c.x, y - c.y) < c.r);
  return {
    terrain,
    decor: decor.filter((d) => d.kind === 'flowers' || d.kind === 'grass' || !inClearing(d.x, d.y)),
    houses,
    lanterns: buildLanternPosts(),
    shards,
    colliders: [...decorColliders.filter((c) => !inClearing(c.x, c.y)), ...houseColliders],
  };
}

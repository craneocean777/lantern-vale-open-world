// Lantern Vale — the painter. Draws the pre-painted terrain, then every
// visible house, tree, landmark and character in y-order so the world
// overlaps like a place, and finishes with light: dusk, lantern glow,
// weather and drifting cloud shadow. Everything is canvas shapes; the
// game ships no image files at all.

import { TOWNS, LANDMARKS, BEACONS, VISTAS, CHECKPOINTS } from './world-data.js';
import { CURIOS, SECRET_PLACES } from './secrets.js';
import { REALMS, realmDecor } from './realms.js';
import { RIVER, LAKE } from './world-gen.js';

const realmDecorCache = {
  heaven: realmDecor(REALMS.heaven),
  hell: realmDecor(REALMS.hell),
};

export function worldToScreen(view, x, y) {
  return {
    x: (x - view.camX) * view.zoom + view.width / 2,
    y: (y - view.camY) * view.zoom + view.height / 2,
  };
}

export function screenToWorld(view, sx, sy) {
  return {
    x: (sx - view.width / 2) / view.zoom + view.camX,
    y: (sy - view.height / 2) / view.zoom + view.camY,
  };
}

function visibleRect(view, pad = 260) {
  const halfW = view.width / 2 / view.zoom + pad;
  const halfH = view.height / 2 / view.zoom + pad;
  return { left: view.camX - halfW, right: view.camX + halfW, top: view.camY - halfH, bottom: view.camY + halfH };
}

function shadowEllipse(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.fillStyle = `rgba(30,45,25,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawWorld(ctx, state, world, view) {
  if (state.realm !== 'vale') {
    drawRealmWorld(ctx, state, view);
    return;
  }
  const rect = visibleRect(view);
  drawTerrain(ctx, world, view);
  drawWaterLife(ctx, state, view);
  drawRouteLine(ctx, state, view);
  drawGroundDecor(ctx, world, view, rect);
  drawCheckpoints(ctx, state, view);
  drawShardsAndVistas(ctx, state, world, view, rect);
  drawCuriosAndDrops(ctx, state, view, rect);
  drawRealmPortals(ctx, state, view);

  // One y-sorted pass for everything that stands up in the world.
  const standing = [];
  for (const item of world.decor) {
    if (item.kind === 'flowers' || item.kind === 'grass') continue;
    if (item.x < rect.left || item.x > rect.right || item.y < rect.top || item.y > rect.bottom) continue;
    standing.push({ y: item.y, draw: () => drawDecor(ctx, item, view) });
  }
  for (const house of world.houses) {
    if (house.x < rect.left || house.x > rect.right || house.y < rect.top || house.y > rect.bottom) continue;
    standing.push({ y: house.y + house.h / 2, draw: () => drawHouse(ctx, house, state, view) });
  }
  for (const landmark of LANDMARKS) {
    if (landmark.x < rect.left - 200 || landmark.x > rect.right + 200) continue;
    if (landmark.y < rect.top - 200 || landmark.y > rect.bottom + 200) continue;
    standing.push({ y: landmark.y + 60, draw: () => drawLandmark(ctx, landmark, state, view) });
  }
  for (const beacon of BEACONS) {
    standing.push({ y: beacon.y + 30, draw: () => drawBeacon(ctx, beacon, state, view) });
  }
  for (const place of SECRET_PLACES) {
    if (place.x < rect.left - 220 || place.x > rect.right + 220) continue;
    if (place.y < rect.top - 220 || place.y > rect.bottom + 220) continue;
    standing.push({ y: place.y + 40, draw: () => drawSecretPlace(ctx, place, state, view) });
  }
  for (const post of world.lanterns) {
    if (post.x < rect.left || post.x > rect.right || post.y < rect.top || post.y > rect.bottom) continue;
    standing.push({ y: post.y, draw: () => drawLanternPost(ctx, post, state, view) });
  }
  for (const npc of state.npcs) {
    standing.push({ y: npc.y, draw: () => {
      drawPerson(ctx, npc, state, view, false);
      if (npc.asleep) {
        const p = worldToScreen(view, npc.x, npc.y);
        const bob = Math.sin(state.time * 1.6 + npc.phase) * 4;
        ctx.fillStyle = 'rgba(220,232,255,0.9)';
        ctx.font = `700 ${17 * view.zoom}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText('z', p.x + 20 * view.zoom, p.y - (62 + bob) * view.zoom);
        ctx.font = `700 ${23 * view.zoom}px Georgia, serif`;
        ctx.fillText('Z', p.x + 32 * view.zoom, p.y - (80 + bob) * view.zoom);
      }
    } });
  }
  for (const sprite of state.sprites) {
    if (sprite.dispersed) continue;
    standing.push({ y: sprite.y, draw: () => drawMossSprite(ctx, sprite, state, view) });
  }
  if (!state.player.inCart) {
    standing.push({ y: state.cart.y, draw: () => drawCart(ctx, state.cart, state, view, false) });
  }
  standing.push({ y: state.player.y, draw: () => drawPlayer(ctx, state, view) });
  standing.push({ y: 3690, draw: () => drawMarketStall(ctx, state, view) });
  standing.sort((a, b) => a.y - b.y);
  for (const item of standing) item.draw();

  drawTownSigns(ctx, view, rect);
  drawParticles(ctx, state, view);
  drawLightAndWeather(ctx, state, world, view, rect);
}

// When the conditions align, the vale itself shows the way: a stair of
// dawn light at the tower, a glowing crack in the hollow floor.
function drawRealmPortals(ctx, state, view) {
  const s = view.zoom;
  if (state.heavenPortal) {
    const p = worldToScreen(view, 2050, 2840);
    for (let i = 0; i < 7; i++) {
      const y = p.y - i * 34 * s + Math.sin(state.time * 2 + i) * 3 * s;
      ctx.save();
      ctx.globalAlpha = 0.95 - i * 0.1;
      ctx.fillStyle = i % 2 ? '#fff3d6' : '#ffe3a3';
      ctx.beginPath();
      ctx.roundRect(p.x - (64 - i * 6) * s, y, (128 - i * 12) * s, 15 * s, 7 * s);
      ctx.fill();
      ctx.restore();
    }
    const glow = ctx.createRadialGradient(p.x, p.y - 110 * s, 4, p.x, p.y - 110 * s, 190 * s);
    glow.addColorStop(0, 'rgba(255,240,200,0.75)');
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 110 * s, 190 * s, 0, Math.PI * 2);
    ctx.fill();
    drawNameLabel(ctx, '☁️ The stair of dawn light', p.x, p.y - 268 * s, s, 0.95);
  }
  if (state.hellPortal) {
    const p = worldToScreen(view, 880, 2150);
    ctx.save();
    ctx.fillStyle = '#1c1210';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 30 * s, 92 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff8c42';
    ctx.lineWidth = 4 * s;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x + i * 30 * s, p.y + 44 * s);
      ctx.lineTo(p.x + i * 16 * s, p.y + 30 * s);
      ctx.lineTo(p.x + i * 34 * s, p.y + 16 * s);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(p.x, p.y + 28 * s, 4, p.x, p.y + 28 * s, 150 * s);
    glow.addColorStop(0, 'rgba(255,120,50,0.65)');
    glow.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 28 * s, 150 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawNameLabel(ctx, '🌋 The earth has cracked open', p.x, p.y - 66 * s, s, 0.95);
  }
}

// A hidden realm, painted whole: cloud isles and gold light above,
// obsidian and lava below. The portal home always glows.
function drawRealmWorld(ctx, state, view) {
  const realm = REALMS[state.realm];
  const heaven = realm.id === 'heaven';
  const s = view.zoom;
  // Sky / abyss backdrop.
  const backdrop = ctx.createLinearGradient(0, 0, 0, view.height);
  if (heaven) {
    backdrop.addColorStop(0, '#bfe3f2');
    backdrop.addColorStop(0.55, '#fdeecb');
    backdrop.addColorStop(1, '#fff7e0');
  } else {
    backdrop.addColorStop(0, '#160b0d');
    backdrop.addColorStop(0.55, '#2b1214');
    backdrop.addColorStop(1, '#3d1710');
  }
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, view.width, view.height);
  if (heaven) {
    // Drifting cloud sea under everything.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 26; i++) {
      const cx = ((i * 331 + state.time * 12) % (view.width + 360)) - 180;
      const cy = (i * 173) % view.height;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 120, 34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Rising embers.
    ctx.fillStyle = 'rgba(255,150,70,0.8)';
    for (let i = 0; i < 42; i++) {
      const ex = (i * 197) % view.width;
      const ey = view.height - ((state.time * 34 + i * 89) % view.height);
      ctx.beginPath();
      ctx.arc(ex + Math.sin(state.time * 2 + i) * 9, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (heaven) {
    for (const [ax, ay, bx, by] of realm.bridges) {
      const a = worldToScreen(view, ax, ay);
      const b = worldToScreen(view, bx, by);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 74 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,214,150,0.8)';
      ctx.lineWidth = 5 * s;
      ctx.setLineDash([16 * s, 20 * s]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const isle of realm.isles) {
      const p = worldToScreen(view, isle.x, isle.y);
      ctx.fillStyle = 'rgba(190,170,140,0.55)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 26 * s, isle.rx * 0.82 * s, isle.ry * 0.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Scalloped cloud edge: overlapping puffs, not a plate.
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(p.x + Math.cos(angle) * isle.rx * 0.88 * s,
          p.y + Math.sin(angle) * isle.ry * 0.86 * s,
          isle.rx * 0.24 * s, isle.ry * 0.34 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, isle.rx * 0.94 * s, isle.ry * 0.92 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f9e7ba';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 6 * s, isle.rx * 0.78 * s, isle.ry * 0.72 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(150,196,122,0.6)';
      ctx.beginPath();
      ctx.ellipse(p.x - isle.rx * 0.3 * s, p.y - 14 * s, isle.rx * 0.3 * s, isle.ry * 0.36 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x + isle.rx * 0.34 * s, p.y + 6 * s, isle.rx * 0.25 * s, isle.ry * 0.3 * s, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const pillar of realm.pillars) {
      const p = worldToScreen(view, pillar.x, pillar.y);
      shadowEllipse(ctx, p.x, p.y + 8 * s, 30 * s, 9 * s, 0.18);
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(p.x - 13 * s, p.y - 128 * s, 26 * s, 136 * s);
      ctx.fillStyle = '#e8c87a';
      ctx.fillRect(p.x - 20 * s, p.y - 142 * s, 40 * s, 16 * s);
      ctx.fillRect(p.x - 20 * s, p.y - 2 * s, 40 * s, 12 * s);
      drawLanternGlow(ctx, p.x, p.y - 152 * s, s * 1.1, state);
    }
  } else {
    // Basalt ground.
    const origin = worldToScreen(view, 0, 0);
    ctx.fillStyle = '#241417';
    ctx.fillRect(origin.x, origin.y, realm.width * s, realm.height * s);
    for (const pool of realm.lavaPools) {
      const p = worldToScreen(view, pool.x, pool.y);
      const lava = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, pool.rx * s);
      lava.addColorStop(0, '#ffb84d');
      lava.addColorStop(0.55, '#f06a28');
      lava.addColorStop(1, '#a83218');
      ctx.fillStyle = lava;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, pool.rx * s, pool.ry * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,150,0.75)';
      for (let i = 0; i < 6; i++) {
        const bx = p.x + Math.sin(state.time * 1.6 + i * 2.1 + pool.x) * pool.rx * 0.55 * s;
        const by = p.y + Math.cos(state.time * 1.3 + i * 1.7) * pool.ry * 0.5 * s;
        ctx.beginPath();
        ctx.arc(bx, by, (7 + Math.sin(state.time * 3 + i) * 3) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const [ax, ay, bx, by] of realm.causeways) {
      const a = worldToScreen(view, ax, ay);
      const b = worldToScreen(view, bx, by);
      ctx.strokeStyle = '#3a2a30';
      ctx.lineWidth = 128 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,140,66,0.5)';
      ctx.lineWidth = 4 * s;
      ctx.setLineDash([18 * s, 24 * s]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const spike of realm.spikes) {
      const p = worldToScreen(view, spike.x, spike.y);
      shadowEllipse(ctx, p.x, p.y + 10 * s, 36 * s, 10 * s, 0.4);
      ctx.fillStyle = '#17101a';
      ctx.beginPath();
      ctx.moveTo(p.x - 30 * s, p.y + 12 * s);
      ctx.lineTo(p.x - 6 * s, p.y - 118 * s);
      ctx.lineTo(p.x + 14 * s, p.y - 62 * s);
      ctx.lineTo(p.x + 30 * s, p.y + 12 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,60,0.65)';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(p.x - 6 * s, p.y - 118 * s);
      ctx.lineTo(p.x + 2 * s, p.y - 30 * s);
      ctx.stroke();
    }
  }
  // Scattered decor.
  for (const item of realmDecorCache[realm.id]) {
    const p = worldToScreen(view, item.x, item.y);
    if (p.x < -80 || p.x > view.width + 80 || p.y < -80 || p.y > view.height + 80) continue;
    const ds = item.size * s;
    if (item.kind === 'cloud-puff') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 34 * ds, 15 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'star-flower') {
      ctx.fillStyle = '#ffd166';
      ctx.font = `${15 * ds}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('✦', p.x, p.y);
    } else if (item.kind === 'ember-rock') {
      ctx.fillStyle = '#33202a';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 20 * ds, 12 * ds, item.seed, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,140,66,0.8)';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 3 * ds, 3 * ds, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(150,140,145,0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 24 * ds, 9 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Collectibles.
  for (const item of realm.collectibles) {
    if (state.realmCollectibles.has(item.id)) continue;
    const p = worldToScreen(view, item.x, item.y);
    const bob = Math.sin(state.time * 2.8 + item.x) * 6;
    const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, 52 * s);
    glow.addColorStop(0, heaven ? 'rgba(255,240,200,0.9)' : 'rgba(255,150,70,0.9)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 52 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${30 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(realm.collectibleIcon, p.x, p.y + bob + 10 * s);
  }
  // Portal home: a ring of light / a ring of fire.
  const portal = worldToScreen(view, realm.portal.x, realm.portal.y);
  const pulse = 1 + Math.sin(state.time * 3) * 0.08;
  ctx.save();
  ctx.strokeStyle = heaven ? '#e8b93e' : '#ff8c42';
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.ellipse(portal.x, portal.y - 52 * s, 52 * s * pulse, 76 * s * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = heaven ? 'rgba(255,243,214,0.55)' : 'rgba(255,120,50,0.4)';
  ctx.beginPath();
  ctx.ellipse(portal.x, portal.y - 52 * s, 46 * s * pulse, 70 * s * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawNameLabel(ctx, heaven ? '☁️ Portal to Lantern Vale' : '🌋 Portal to Lantern Vale',
    portal.x, portal.y + 34 * s, s, 0.95);
  drawCuriosAndDrops(ctx, state, view, visibleRect(view));
  const standing = [];
  if (realm.id === 'hell') {
    for (const sprite of state.emberSprites) {
      if (!sprite.dispersed) standing.push({ y: sprite.y, draw: () => drawMossSprite(ctx, sprite, state, view) });
    }
  }
  standing.push({ y: state.player.y, draw: () => drawPlayer(ctx, state, view) });
  standing.sort((a, b) => a.y - b.y);
  for (const item of standing) item.draw();
  drawParticles(ctx, state, view);
  if (state.transition > 0) {
    ctx.fillStyle = heaven
      ? `rgba(255,250,230,${state.transition * 0.85})`
      : `rgba(30,8,8,${state.transition * 0.85})`;
    ctx.fillRect(0, 0, view.width, view.height);
  }
}

function drawTerrain(ctx, world, view) {
  // Terrain was painted at half scale; blit only the visible window.
  const scale = 0.5;
  const srcW = view.width / view.zoom;
  const srcH = view.height / view.zoom;
  const srcX = (view.camX - srcW / 2) * scale;
  const srcY = (view.camY - srcH / 2) * scale;
  ctx.fillStyle = '#5d8a4a';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.drawImage(world.terrain, srcX, srcY, srcW * scale, srcH * scale, 0, 0, view.width, view.height);
}

// Living water: ripple rings drift downstream on the river and breathe
// on the lake, so still screenshots still read as flowing water.
function drawWaterLife(ctx, state, view) {
  const t = state.time;
  ctx.save();
  ctx.strokeStyle = 'rgba(235,252,255,0.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, ay] = RIVER[i];
    const [bx, by] = RIVER[i + 1];
    const ang = Math.atan2(by - ay, bx - ax);
    for (let k = 0; k < 5; k++) {
      const phase = (t * 0.14 + k / 5 + i * 0.37) % 1;
      const spread = Math.sin(k * 12.9898 + i * 78.233) * 30;
      const x = ax + (bx - ax) * phase - Math.sin(ang) * spread;
      const y = ay + (by - ay) * phase + Math.cos(ang) * spread;
      const p = worldToScreen(view, x, y);
      if (p.x < -80 || p.y < -80 || p.x > view.width + 80 || p.y > view.height + 80) continue;
      const r = (16 + phase * 26) * view.zoom;
      ctx.globalAlpha = 0.32 * (1 - phase);
      ctx.lineWidth = 2.4 * view.zoom;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.36, ang, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39996;
    const rr = 0.25 + (k % 5) * 0.16;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * rr;
    const y = LAKE.y + Math.sin(a) * LAKE.ry * rr;
    const p = worldToScreen(view, x, y);
    if (p.x < -80 || p.y < -80 || p.x > view.width + 80 || p.y > view.height + 80) continue;
    const phase = (t * 0.22 + k / 14) % 1;
    const r = (10 + phase * 34) * view.zoom;
    ctx.globalAlpha = 0.3 * (1 - phase);
    ctx.lineWidth = 2 * view.zoom;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRouteLine(ctx, state, view) {
  const target = state.questTarget;
  if (target && state.mode === 'play') {
    const from = worldToScreen(view, state.player.x, state.player.y);
    const to = worldToScreen(view, target.x, target.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,205,92,0.9)';
    ctx.lineWidth = 4;
    ctx.setLineDash([4, 16]);
    ctx.lineCap = 'round';
    ctx.lineDashOffset = -state.time * 46;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
    // Pulsing ring on the destination itself.
    const pulse = 26 + Math.sin(state.time * 3.2) * 7;
    ctx.strokeStyle = 'rgba(255,214,120,0.95)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(to.x, to.y, pulse, pulse * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (state.waypoint) {
    const pin = worldToScreen(view, state.waypoint.x, state.waypoint.y);
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.arc(pin.x, pin.y - 26, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pin.x - 8, pin.y - 19);
    ctx.lineTo(pin.x + 8, pin.y - 19);
    ctx.lineTo(pin.x, pin.y);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(pin.x, pin.y - 26, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGroundDecor(ctx, world, view, rect) {
  for (const item of world.decor) {
    if (item.kind !== 'flowers' && item.kind !== 'grass') continue;
    if (item.x < rect.left || item.x > rect.right || item.y < rect.top || item.y > rect.bottom) continue;
    const p = worldToScreen(view, item.x, item.y);
    const s = item.size * view.zoom;
    if (item.kind === 'grass') {
      ctx.strokeStyle = 'rgba(70,120,55,0.8)';
      ctx.lineWidth = Math.max(1, 2 * view.zoom);
      for (let blade = -2; blade <= 2; blade++) {
        ctx.beginPath();
        ctx.moveTo(p.x + blade * 4 * s, p.y);
        ctx.quadraticCurveTo(p.x + blade * 5 * s, p.y - 9 * s, p.x + blade * 7 * s, p.y - 14 * s);
        ctx.stroke();
      }
    } else {
      const colours = ['#ff8fab', '#ffd166', '#ffffff', '#c39bd3'];
      for (let i = 0; i < 6; i++) {
        const angle = item.seed + i * 1.05;
        ctx.fillStyle = colours[i % colours.length];
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(angle) * 11 * s, p.y + Math.sin(angle) * 6 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawCheckpoints(ctx, state, view) {
  if (!state.checkpointsActive) return;
  CHECKPOINTS.forEach((point, index) => {
    const p = worldToScreen(view, point.x, point.y);
    const done = index < state.checkpointIndex;
    const next = index === state.checkpointIndex;
    ctx.save();
    ctx.globalAlpha = done ? 0.35 : 1;
    ctx.strokeStyle = next ? '#ffd166' : '#ffe9b0';
    ctx.lineWidth = next ? 7 : 4;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 58 * view.zoom, 24 * view.zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(p.x - 62 * view.zoom, p.y - 92 * view.zoom, 7 * view.zoom, 92 * view.zoom);
    ctx.fillRect(p.x + 55 * view.zoom, p.y - 92 * view.zoom, 7 * view.zoom, 92 * view.zoom);
    ctx.fillStyle = done ? '#9db45c' : '#e2725b';
    ctx.beginPath();
    const flagY = p.y - 92 * view.zoom;
    ctx.moveTo(p.x - 62 * view.zoom, flagY);
    ctx.lineTo(p.x + 62 * view.zoom, flagY);
    ctx.lineTo(p.x, flagY + 30 * view.zoom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

function drawShardsAndVistas(ctx, state, world, view, rect) {
  for (const shard of world.shards) {
    if (shard.taken || shard.x < rect.left || shard.x > rect.right || shard.y < rect.top || shard.y > rect.bottom) continue;
    const p = worldToScreen(view, shard.x, shard.y);
    const bob = Math.sin(state.time * 2.6 + shard.x * 0.01) * 6;
    const s = view.zoom;
    shadowEllipse(ctx, p.x, p.y + 16 * s, 13 * s, 5 * s, 0.25);
    const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, 42 * s);
    glow.addColorStop(0, 'rgba(255,225,140,0.85)');
    glow.addColorStop(1, 'rgba(255,225,140,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 42 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob - 17 * s);
    ctx.lineTo(p.x + 10 * s, p.y + bob);
    ctx.lineTo(p.x, p.y + bob + 17 * s);
    ctx.lineTo(p.x - 10 * s, p.y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob - 17 * s);
    ctx.lineTo(p.x + 10 * s, p.y + bob);
    ctx.lineTo(p.x, p.y + bob);
    ctx.closePath();
    ctx.fill();
  }
  for (const vista of VISTAS) {
    if (vista.x < rect.left || vista.x > rect.right || vista.y < rect.top || vista.y > rect.bottom) continue;
    const p = worldToScreen(view, vista.x, vista.y);
    const s = view.zoom;
    const collected = state.vistasFound.has(vista.name);
    shadowEllipse(ctx, p.x, p.y + 14 * s, 20 * s, 6 * s);
    ctx.strokeStyle = '#7a5a36';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - 14 * s, p.y + 14 * s);
    ctx.lineTo(p.x, p.y - 18 * s);
    ctx.lineTo(p.x + 14 * s, p.y + 14 * s);
    ctx.stroke();
    ctx.fillStyle = collected ? '#d8e6c8' : '#fdf6e3';
    ctx.fillRect(p.x - 17 * s, p.y - 34 * s, 34 * s, 24 * s);
    ctx.strokeStyle = '#8a6844';
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(p.x - 17 * s, p.y - 34 * s, 34 * s, 24 * s);
    ctx.fillStyle = '#7fb3d5';
    ctx.beginPath();
    ctx.moveTo(p.x - 14 * s, p.y - 12 * s);
    ctx.lineTo(p.x - 4 * s, p.y - 26 * s);
    ctx.lineTo(p.x + 3 * s, p.y - 18 * s);
    ctx.lineTo(p.x + 8 * s, p.y - 24 * s);
    ctx.lineTo(p.x + 14 * s, p.y - 12 * s);
    ctx.fill();
  }
}

// Hidden curios: invisible from afar, a faint glimmer and a small chest
// only when the hero is already close. Drops from scattered sprites bob
// on the ground until collected.
function drawCuriosAndDrops(ctx, state, view, rect) {
  const player = state.player;
  for (const curio of CURIOS) {
    if (state.curiosFound.has(curio.id)) continue;
    const distance = Math.hypot(curio.x - player.x, curio.y - player.y);
    if (distance > 330) continue;
    const p = worldToScreen(view, curio.x, curio.y);
    const s = view.zoom;
    const reveal = Math.max(0, 1 - distance / 330);
    ctx.save();
    ctx.globalAlpha = 0.25 + reveal * 0.75;
    const pulse = 0.7 + Math.sin(state.time * 3.4 + curio.x) * 0.3;
    const glow = ctx.createRadialGradient(p.x, p.y - 12 * s, 2, p.x, p.y - 12 * s, 56 * s * pulse);
    glow.addColorStop(0, 'rgba(255,240,190,0.9)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 12 * s, 56 * s * pulse, 0, Math.PI * 2);
    ctx.fill();
    shadowEllipse(ctx, p.x, p.y + 12 * s, 22 * s, 7 * s, 0.3);
    ctx.fillStyle = '#7a4a26';
    ctx.beginPath();
    ctx.roundRect(p.x - 20 * s, p.y - 12 * s, 40 * s, 24 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#96602f';
    ctx.beginPath();
    ctx.roundRect(p.x - 20 * s, p.y - 22 * s, 40 * s, 13 * s, [7 * s, 7 * s, 2 * s, 2 * s]);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(p.x - 4 * s, p.y - 14 * s, 8 * s, 11 * s);
    ctx.font = `${19 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(curio.icon, p.x, p.y - 30 * s + Math.sin(state.time * 2.6) * 3 * s);
    ctx.restore();
  }
  for (const drop of state.drops) {
    if (drop.x < rect.left || drop.x > rect.right || drop.y < rect.top || drop.y > rect.bottom) continue;
    const p = worldToScreen(view, drop.x, drop.y);
    const s = view.zoom;
    const bob = Math.sin(state.time * 4 + drop.phase) * 5;
    shadowEllipse(ctx, p.x, p.y + 12 * s, 13 * s, 5 * s, 0.28);
    if (drop.kind === 'coins') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(p.x, p.y + bob * s, 11 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();
      ctx.fillStyle = '#8a5a10';
      ctx.font = `900 ${13 * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('◉', p.x, p.y + bob * s + 4.5 * s);
    } else if (drop.kind === 'heart') {
      ctx.fillStyle = '#ff5d73';
      const y = p.y + bob * s;
      ctx.beginPath();
      ctx.moveTo(p.x, y + 11 * s);
      ctx.bezierCurveTo(p.x - 15 * s, y - 3 * s, p.x - 7 * s, y - 15 * s, p.x, y - 6 * s);
      ctx.bezierCurveTo(p.x + 7 * s, y - 15 * s, p.x + 15 * s, y - 3 * s, p.x, y + 11 * s);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + bob * s - 13 * s);
      ctx.lineTo(p.x + 8 * s, p.y + bob * s);
      ctx.lineTo(p.x, p.y + bob * s + 13 * s);
      ctx.lineTo(p.x - 8 * s, p.y + bob * s);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// The six hidden places, each drawn as a small scene of its own. Their
// names appear only after discovery — before that, they are just places.
function drawSecretPlace(ctx, place, state, view) {
  const p = worldToScreen(view, place.x, place.y);
  const s = view.zoom;
  const found = state.placesFound.has(place.id);
  if (place.kind === 'cave') {
    ctx.fillStyle = '#6b7a72';
    ctx.beginPath();
    ctx.moveTo(p.x - 95 * s, p.y + 34 * s);
    ctx.quadraticCurveTo(p.x - 70 * s, p.y - 105 * s, p.x, p.y - 118 * s);
    ctx.quadraticCurveTo(p.x + 78 * s, p.y - 100 * s, p.x + 95 * s, p.y + 34 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a6a60';
    ctx.beginPath();
    ctx.ellipse(p.x - 34 * s, p.y - 62 * s, 34 * s, 22 * s, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141a16';
    ctx.beginPath();
    ctx.moveTo(p.x - 34 * s, p.y + 34 * s);
    ctx.quadraticCurveTo(p.x - 36 * s, p.y - 46 * s, p.x, p.y - 52 * s);
    ctx.quadraticCurveTo(p.x + 36 * s, p.y - 46 * s, p.x + 34 * s, p.y + 34 * s);
    ctx.closePath();
    ctx.fill();
    if (found) drawLanternGlow(ctx, p.x, p.y - 6 * s, s * 1.1, state);
  } else if (place.kind === 'falls-path') {
    ctx.fillStyle = '#8d9a90';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (i - 2) * 30 * s, p.y + 26 * s - Math.abs(i - 2) * 7 * s,
        19 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(230,245,250,0.75)';
    for (let i = 0; i < 7; i++) {
      const drift = Math.sin(state.time * 1.8 + i * 1.7) * 8 * s;
      ctx.beginPath();
      ctx.arc(p.x + (i - 3) * 24 * s + drift, p.y - 14 * s - (i % 3) * 13 * s, 13 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (place.kind === 'isle') {
    // One leaning tree and a ring of white stones.
    ctx.strokeStyle = '#6e5133';
    ctx.lineWidth = 9 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - 6 * s, p.y + 16 * s);
    ctx.quadraticCurveTo(p.x + 4 * s, p.y - 42 * s, p.x + 22 * s, p.y - 74 * s);
    ctx.stroke();
    ctx.fillStyle = '#4d8a3f';
    for (const [dx, dy, r] of [[22, -92, 40], [-6, -76, 30], [48, -74, 28]]) {
      ctx.beginPath();
      ctx.arc(p.x + dx * s, p.y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8e2cf';
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(p.x + Math.cos(angle) * 58 * s, p.y + 22 * s + Math.sin(angle) * 17 * s,
        9 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (found) drawLanternGlow(ctx, p.x, p.y - 30 * s, s * 1.2, state);
  } else if (place.kind === 'spring') {
    ctx.fillStyle = '#c7d3de';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 8 * s, 96 * s, 44 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    const water = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 84 * s);
    water.addColorStop(0, '#9fe0dc');
    water.addColorStop(1, '#4fa8b8');
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4 * s, 82 * s, 36 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 6; i++) {
      const rise = ((state.time * 14 + i * 23) % 64) * s;
      ctx.beginPath();
      ctx.arc(p.x + (i - 2.5) * 26 * s + Math.sin(state.time + i) * 6 * s,
        p.y - 8 * s - rise, (9 + rise * 0.12) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (place.kind === 'shrine') {
    const awake = state.beaconsLit.has('beacon-dune');
    for (const dx of [-72, -36, 36, 72]) {
      ctx.fillStyle = '#cbb27f';
      ctx.fillRect(p.x + (dx - 11) * s, p.y - 88 * s + Math.abs(dx) * 0.22 * s, 22 * s, 118 * s);
      ctx.fillStyle = '#b39b63';
      ctx.fillRect(p.x + (dx - 15) * s, p.y - 96 * s + Math.abs(dx) * 0.22 * s, 30 * s, 12 * s);
    }
    ctx.fillStyle = '#a98f5c';
    ctx.fillRect(p.x - 88 * s, p.y - 108 * s, 176 * s, 15 * s);
    ctx.fillStyle = awake ? '#3a2c14' : '#8a7648';
    ctx.beginPath();
    ctx.roundRect(p.x - 26 * s, p.y - 64 * s, 52 * s, 92 * s, [24 * s, 24 * s, 3 * s, 3 * s]);
    ctx.fill();
    if (awake) drawLanternGlow(ctx, p.x, p.y - 34 * s, s * 1.5, state);
    ctx.fillStyle = '#e0b96e';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 32 * s, 104 * s, 20 * s, 0, 0, Math.PI);
    ctx.fill();
  } else if (place.kind === 'watchtower') {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(0.045);
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.moveTo(-34 * s, 38 * s);
    ctx.lineTo(-24 * s, -118 * s);
    ctx.lineTo(24 * s, -118 * s);
    ctx.lineTo(34 * s, 38 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6e5f4f';
    ctx.fillRect(-38 * s, -140 * s, 76 * s, 26 * s);
    ctx.fillStyle = '#57493a';
    ctx.beginPath();
    ctx.moveTo(-46 * s, -140 * s);
    ctx.lineTo(0, -178 * s);
    ctx.lineTo(46 * s, -140 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2e2620';
    ctx.fillRect(-11 * s, -104 * s, 22 * s, 30 * s);
    ctx.restore();
    if (state.daylight < 0.3 || found) {
      drawLanternGlow(ctx, p.x, p.y - 128 * s, s * 1.6, state);
    }
  }
  if (found) drawNameLabel(ctx, `🧭 ${place.name}`, p.x, p.y + 62 * s, s * 0.9, 0.92);
}

function drawDecor(ctx, item, view) {
  const p = worldToScreen(view, item.x, item.y);
  const s = item.size * view.zoom;
  if (item.kind === 'pine') {
    shadowEllipse(ctx, p.x + 10 * s, p.y + 6 * s, 30 * s, 10 * s);
    ctx.fillStyle = '#6e5133';
    ctx.fillRect(p.x - 4 * s, p.y - 16 * s, 8 * s, 20 * s);
    const tint = Math.floor((item.seed % 1) * 3);
    const pineSets = [['#2e5c3a', '#38704a', '#45855a'], ['#27543a', '#32684a', '#3f7d58'], ['#356244', '#407a52', '#4f9163']];
    const greens = item.snow ? ['#3d6b57', '#4a7d66', '#5c8f76'] : pineSets[tint];
    for (let tier = 0; tier < 3; tier++) {
      const w = (46 - tier * 11) * s;
      const top = p.y - (52 + tier * 30) * s;
      ctx.fillStyle = greens[tier];
      ctx.beginPath();
      ctx.moveTo(p.x - w, top + 44 * s);
      ctx.lineTo(p.x, top);
      ctx.lineTo(p.x + w, top + 44 * s);
      ctx.closePath();
      ctx.fill();
      if (item.snow) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.42, top + 19 * s);
        ctx.lineTo(p.x, top);
        ctx.lineTo(p.x + w * 0.42, top + 19 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (item.kind === 'roundtree') {
    shadowEllipse(ctx, p.x + 12 * s, p.y + 8 * s, 36 * s, 12 * s);
    ctx.fillStyle = '#7a5a36';
    ctx.fillRect(p.x - 5 * s, p.y - 34 * s, 10 * s, 38 * s);
    const sway = Math.sin(item.seed * 7.3) * 7;
    const blobs = [[sway, -66, 38], [-28 + sway, -48, 27], [28 + sway, -48, 27], [sway * 0.5, -42, 30]];
    const leafSets = [['#4d8a3f', '#5da34c', '#6fb45a', '#579a47'], ['#578a35', '#6aa544', '#7cb854', '#619a3e'], ['#43823f', '#52984b', '#63ab57', '#4c9047']];
    const greens = leafSets[Math.floor((item.seed % 1) * 3)];
    blobs.forEach(([dx, dy, r], i) => {
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.arc(p.x + dx * s, p.y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,214,140,0.5)';
    for (let i = 0; i < 5; i++) {
      const angle = item.seed + i * 1.7;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(angle) * 26 * s, p.y - 56 * s + Math.sin(angle) * 18 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item.kind === 'cactus') {
    shadowEllipse(ctx, p.x + 8 * s, p.y + 5 * s, 20 * s, 7 * s);
    ctx.fillStyle = '#4e8a5a';
    ctx.beginPath();
    ctx.roundRect(p.x - 9 * s, p.y - 58 * s, 18 * s, 62 * s, 9 * s);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(p.x - 26 * s, p.y - 40 * s, 12 * s, 26 * s, 6 * s);
    ctx.roundRect(p.x + 14 * s, p.y - 48 * s, 12 * s, 30 * s, 6 * s);
    ctx.fill();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 62 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'rock') {
    shadowEllipse(ctx, p.x + 6 * s, p.y + 8 * s, 28 * s, 9 * s);
    ctx.fillStyle = item.snow ? '#aebfd0' : '#8d9299';
    ctx.beginPath();
    ctx.moveTo(p.x - 28 * s, p.y + 8 * s);
    ctx.lineTo(p.x - 16 * s, p.y - 20 * s);
    ctx.lineTo(p.x + 4 * s, p.y - 30 * s);
    ctx.lineTo(p.x + 26 * s, p.y - 8 * s);
    ctx.lineTo(p.x + 30 * s, p.y + 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = item.snow ? '#e6eef6' : '#a7adb5';
    ctx.beginPath();
    ctx.moveTo(p.x - 16 * s, p.y - 20 * s);
    ctx.lineTo(p.x + 4 * s, p.y - 30 * s);
    ctx.lineTo(p.x + 12 * s, p.y - 6 * s);
    ctx.lineTo(p.x - 4 * s, p.y - 2 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHouse(ctx, house, state, view) {
  const p = worldToScreen(view, house.x, house.y);
  const s = view.zoom;
  const w = house.w * s;
  const h = house.h * s;
  shadowEllipse(ctx, p.x + 14 * s, p.y + h / 2, w * 0.58, 16 * s, 0.28);
  // Walls with a timber frame.
  ctx.fillStyle = house.wall;
  ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
  ctx.strokeStyle = 'rgba(122,90,54,0.65)';
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(p.x - w / 2, p.y - h / 2, w, h);
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y);
  ctx.lineTo(p.x + w / 2, p.y);
  ctx.stroke();
  // Roof: a wide trapezoid with a ridge and shingle lines.
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h / 2);
  ctx.lineTo(p.x - w * 0.3, p.y - h / 2 - 46 * s);
  ctx.lineTo(p.x + w * 0.3, p.y - h / 2 - 46 * s);
  ctx.lineTo(p.x + w * 0.62, p.y - h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2 * s;
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(p.x - w * (0.62 - 0.32 * t), p.y - h / 2 - 46 * s * t);
    ctx.lineTo(p.x + w * (0.62 - 0.32 * t), p.y - h / 2 - 46 * s * t);
    ctx.stroke();
  }
  // Chimney with drifting woodsmoke — someone lives here.
  ctx.fillStyle = '#9a8a7a';
  ctx.fillRect(p.x + w * 0.22, p.y - h / 2 - 62 * s, 16 * s, 30 * s);
  ctx.fillStyle = '#7d6f60';
  ctx.fillRect(p.x + w * 0.22 - 2 * s, p.y - h / 2 - 66 * s, 20 * s, 6 * s);
  for (let i = 0; i < 3; i++) {
    const phase = (state.time * 0.16 + i / 3 + (house.x % 97) / 97) % 1;
    ctx.fillStyle = `rgba(245,248,250,${0.4 * (1 - phase)})`;
    ctx.beginPath();
    ctx.arc(
      p.x + w * 0.22 + 8 * s + phase * 26 * s,
      p.y - h / 2 - 72 * s - phase * 44 * s,
      (6 + phase * 13) * s, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  // Stone foundation the walls sit on.
  ctx.fillStyle = '#a49a8a';
  ctx.fillRect(p.x - w / 2 - 3 * s, p.y + h / 2 - 10 * s, w + 6 * s, 10 * s);
  // Door and glowing windows.
  ctx.fillStyle = '#6e5133';
  ctx.beginPath();
  ctx.roundRect(p.x - 13 * s, p.y + h / 2 - 46 * s, 26 * s, 46 * s, [12 * s, 12 * s, 0, 0]);
  ctx.fill();
  const lit = state.daylight < 0.55;
  ctx.fillStyle = lit ? '#ffd98a' : '#bfe0ea';
  for (const dx of [-w * 0.32, w * 0.32]) {
    ctx.fillRect(p.x + dx - 11 * s, p.y - 12 * s, 22 * s, 26 * s);
    ctx.strokeStyle = '#7a5a36';
    ctx.lineWidth = 2.5 * s;
    ctx.strokeRect(p.x + dx - 11 * s, p.y - 12 * s, 22 * s, 26 * s);
    ctx.beginPath();
    ctx.moveTo(p.x + dx, p.y - 12 * s);
    ctx.lineTo(p.x + dx, p.y + 14 * s);
    ctx.stroke();
    // Flower box under each window.
    ctx.fillStyle = '#7a5a36';
    ctx.fillRect(p.x + dx - 14 * s, p.y + 15 * s, 28 * s, 7 * s);
    for (let f = 0; f < 4; f++) {
      ctx.fillStyle = ['#e86a7a', '#f2b04e', '#e8e3f2', '#e86a7a'][f];
      ctx.beginPath();
      ctx.arc(p.x + dx + (-10 + f * 7) * s, p.y + 14 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (house.inn) {
    // Hanging inn sign: a little lantern on a bracket.
    ctx.strokeStyle = '#5d4630';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y - h / 2 + 6 * s);
    ctx.lineTo(p.x - w / 2 - 30 * s, p.y - h / 2 + 6 * s);
    ctx.stroke();
    drawLanternGlow(ctx, p.x - w / 2 - 30 * s, p.y - h / 2 + 26 * s, s, state);
  }
}

export function drawLanternGlow(ctx, x, y, s, state) {
  const flicker = 1 + Math.sin(state.time * 9 + x * 0.05) * 0.08;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 54 * s * flicker);
  glow.addColorStop(0, 'rgba(255,214,120,0.75)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 54 * s * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d2c18';
  ctx.fillRect(x - 7 * s, y - 11 * s, 14 * s, 22 * s);
  ctx.fillStyle = '#ffe3a3';
  ctx.fillRect(x - 4.5 * s, y - 7 * s, 9 * s, 14 * s);
}

function drawLanternPost(ctx, post, state, view) {
  const p = worldToScreen(view, post.x, post.y);
  const s = view.zoom;
  shadowEllipse(ctx, p.x + 5 * s, p.y + 3 * s, 12 * s, 4 * s);
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(p.x - 3 * s, p.y - 52 * s, 6 * s, 54 * s);
  ctx.fillRect(p.x - 3 * s, p.y - 56 * s, 20 * s, 5 * s);
  drawLanternGlow(ctx, p.x + 15 * s, p.y - 40 * s, s * 0.85, state);
}

function drawBeacon(ctx, beacon, state, view) {
  const p = worldToScreen(view, beacon.x, beacon.y);
  const s = view.zoom;
  const lit = state.beaconsLit.has(beacon.id);
  shadowEllipse(ctx, p.x + 10 * s, p.y + 10 * s, 44 * s, 13 * s, 0.3);
  ctx.fillStyle = '#8d9299';
  ctx.beginPath();
  ctx.moveTo(p.x - 30 * s, p.y + 12 * s);
  ctx.lineTo(p.x - 16 * s, p.y - 78 * s);
  ctx.lineTo(p.x + 16 * s, p.y - 78 * s);
  ctx.lineTo(p.x + 30 * s, p.y + 12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a7adb5';
  ctx.fillRect(p.x - 20 * s, p.y - 92 * s, 40 * s, 16 * s);
  if (lit) {
    const flame = 1 + Math.sin(state.time * 7 + beacon.x) * 0.14;
    const glow = ctx.createRadialGradient(p.x, p.y - 112 * s, 4, p.x, p.y - 112 * s, 130 * s);
    glow.addColorStop(0, 'rgba(255,205,92,0.9)');
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 112 * s, 130 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9d45';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 108 * s, 15 * s * flame, 26 * s * flame, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 102 * s, 8 * s, 15 * s * flame, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(p.x - 12 * s, p.y - 100 * s, 24 * s, 10 * s);
    if (state.questKind === 'beacons') {
      const bob = Math.sin(state.time * 3) * 6 * s;
      ctx.fillStyle = '#ffd166';
      ctx.font = `800 ${30 * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x, p.y - 122 * s + bob);
    }
  }
  drawNameLabel(ctx, beacon.name, p.x, p.y + 34 * s, s, 0.8);
}

export function drawNameLabel(ctx, text, x, y, s, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 16 * s;
  ctx.fillStyle = 'rgba(20,28,50,0.72)';
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 15 * s, width, 22 * s, 11 * s);
  ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  ctx.fillText(text, x, y + 1 * s);
  ctx.restore();
}

function drawLandmark(ctx, landmark, state, view) {
  const p = worldToScreen(view, landmark.x, landmark.y);
  const s = view.zoom;
  shadowEllipse(ctx, p.x + 18 * s, p.y + 46 * s, 90 * s, 22 * s, 0.3);
  const kind = landmark.kind;
  if (kind === 'tower') {
    ctx.fillStyle = '#b8a88e';
    ctx.beginPath();
    ctx.moveTo(p.x - 44 * s, p.y + 52 * s);
    ctx.lineTo(p.x - 30 * s, p.y - 190 * s);
    ctx.lineTo(p.x + 30 * s, p.y - 190 * s);
    ctx.lineTo(p.x + 44 * s, p.y + 52 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,75,55,0.5)';
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - (40 - i * 3) * s, p.y + (10 - i * 46) * s);
      ctx.lineTo(p.x + (40 - i * 3) * s, p.y + (10 - i * 46) * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a4a3a';
    ctx.beginPath();
    ctx.moveTo(p.x - 52 * s, p.y - 188 * s);
    ctx.lineTo(p.x, p.y - 268 * s);
    ctx.lineTo(p.x + 52 * s, p.y - 188 * s);
    ctx.closePath();
    ctx.fill();
    drawLanternGlow(ctx, p.x, p.y - 205 * s, s * 1.7, state);
    ctx.fillStyle = '#5d4630';
    ctx.beginPath();
    ctx.roundRect(p.x - 16 * s, p.y + 6 * s, 32 * s, 46 * s, [15 * s, 15 * s, 0, 0]);
    ctx.fill();
  } else if (kind === 'windmill') {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(p.x - 46 * s, p.y + 52 * s);
    ctx.lineTo(p.x - 28 * s, p.y - 120 * s);
    ctx.lineTo(p.x + 28 * s, p.y - 120 * s);
    ctx.lineTo(p.x + 46 * s, p.y + 52 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8432a';
    ctx.beginPath();
    ctx.moveTo(p.x - 38 * s, p.y - 118 * s);
    ctx.lineTo(p.x, p.y - 168 * s);
    ctx.lineTo(p.x + 38 * s, p.y - 118 * s);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y - 118 * s);
    ctx.rotate(state.time * 0.45);
    for (let blade = 0; blade < 4; blade++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fdf6e3';
      ctx.fillRect(6 * s, -13 * s, 104 * s, 26 * s);
      ctx.strokeStyle = '#b8a88e';
      ctx.lineWidth = 2.5 * s;
      ctx.strokeRect(6 * s, -13 * s, 104 * s, 26 * s);
    }
    ctx.restore();
    ctx.fillStyle = '#6e5133';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 118 * s, 11 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'greattree') {
    ctx.fillStyle = '#6e5133';
    ctx.beginPath();
    ctx.moveTo(p.x - 26 * s, p.y + 56 * s);
    ctx.quadraticCurveTo(p.x - 12 * s, p.y - 60 * s, p.x - 30 * s, p.y - 120 * s);
    ctx.lineTo(p.x + 30 * s, p.y - 120 * s);
    ctx.quadraticCurveTo(p.x + 12 * s, p.y - 60 * s, p.x + 26 * s, p.y + 56 * s);
    ctx.closePath();
    ctx.fill();
    const canopy = [[0, -190, 105], [-95, -140, 72], [95, -140, 72], [-45, -225, 68], [50, -228, 66]];
    const greens = ['#3e7a3a', '#4d8a44', '#5da34c', '#45853f', '#67ad55'];
    canopy.forEach(([dx, dy, r], i) => {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.arc(p.x + dx * s, p.y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    });
    // Lanterns strung in the branches.
    for (let i = 0; i < 7; i++) {
      const lx = p.x + (-110 + i * 36) * s;
      const ly = p.y + (-118 + Math.sin(i * 1.4) * 16) * s;
      drawLanternGlow(ctx, lx, ly, s * 0.62, state);
    }
  } else if (kind === 'arch') {
    ctx.fillStyle = '#c98f5e';
    ctx.beginPath();
    ctx.moveTo(p.x - 110 * s, p.y + 52 * s);
    ctx.lineTo(p.x - 78 * s, p.y - 150 * s);
    ctx.quadraticCurveTo(p.x, p.y - 205 * s, p.x + 78 * s, p.y - 150 * s);
    ctx.lineTo(p.x + 110 * s, p.y + 52 * s);
    ctx.lineTo(p.x + 52 * s, p.y + 52 * s);
    ctx.lineTo(p.x + 40 * s, p.y - 92 * s);
    ctx.quadraticCurveTo(p.x, p.y - 128 * s, p.x - 40 * s, p.y - 92 * s);
    ctx.lineTo(p.x - 52 * s, p.y + 52 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,90,45,0.55)';
    ctx.lineWidth = 4 * s;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(p.x, p.y - 60 * s, (118 - i * 22) * s, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    drawLanternGlow(ctx, p.x, p.y - 150 * s, s * 1.2, state);
  } else if (kind === 'spire') {
    const shards = [[0, -260, 44], [-58, -170, 30], [58, -185, 33], [-95, -95, 20], [95, -105, 22]];
    for (const [dx, dy, w] of shards) {
      const gradient = ctx.createLinearGradient(p.x + dx * s, p.y + dy * s, p.x + dx * s, p.y + 52 * s);
      gradient.addColorStop(0, '#cfe8ff');
      gradient.addColorStop(0.5, '#7fb8e8');
      gradient.addColorStop(1, '#4a7fc4');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(p.x + (dx - w) * s, p.y + 52 * s);
      ctx.lineTo(p.x + dx * s, p.y + dy * s);
      ctx.lineTo(p.x + (dx + w) * s, p.y + 52 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.moveTo(p.x + dx * s, p.y + dy * s);
      ctx.lineTo(p.x + (dx + w * 0.45) * s, p.y + 52 * s);
      ctx.lineTo(p.x + dx * s, p.y + 52 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'observatory') {
    ctx.fillStyle = '#d8d2c4';
    ctx.fillRect(p.x - 78 * s, p.y - 40 * s, 156 * s, 92 * s);
    ctx.fillStyle = '#5d7fa5';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 40 * s, 82 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#46678c';
    ctx.save();
    ctx.translate(p.x + 18 * s, p.y - 96 * s);
    ctx.rotate(-0.65);
    ctx.fillRect(0, -13 * s, 118 * s, 26 * s);
    ctx.fillStyle = '#2c4a6b';
    ctx.fillRect(104 * s, -17 * s, 18 * s, 34 * s);
    ctx.restore();
    ctx.fillStyle = state.daylight < 0.55 ? '#ffd98a' : '#bfe0ea';
    for (const dx of [-48, 0, 48]) ctx.fillRect(p.x + (dx - 11) * s, p.y - 6 * s, 22 * s, 30 * s);
  } else if (kind === 'stonecircle') {
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const sx = p.x + Math.cos(angle) * 105 * s;
      const sy = p.y + Math.sin(angle) * 52 * s;
      const h = (74 + (i % 3) * 18) * s;
      ctx.fillStyle = i % 2 ? '#9aa0a8' : '#878e98';
      ctx.beginPath();
      ctx.roundRect(sx - 17 * s, sy - h, 34 * s, h + 12 * s, 8 * s);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(sx - 17 * s, sy - h, 10 * s, h);
    }
    drawLanternGlow(ctx, p.x, p.y - 30 * s, s * 1.1, state);
  } else if (kind === 'lighthouse') {
    for (let band = 0; band < 5; band++) {
      ctx.fillStyle = band % 2 ? '#fdf6e3' : '#c65b3a';
      const topW = 30 - band * 2.4;
      const botW = 32.4 - band * 2.4;
      const yTop = p.y + 52 * s - (band + 1) * 44 * s;
      const yBot = p.y + 52 * s - band * 44 * s;
      ctx.beginPath();
      ctx.moveTo(p.x - botW * s, yBot);
      ctx.lineTo(p.x - topW * s, yTop);
      ctx.lineTo(p.x + topW * s, yTop);
      ctx.lineTo(p.x + botW * s, yBot);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#3d2c18';
    ctx.fillRect(p.x - 24 * s, p.y - 196 * s, 48 * s, 30 * s);
    drawLanternGlow(ctx, p.x, p.y - 181 * s, s * 1.9, state);
    if (state.daylight < 0.6) {
      ctx.save();
      ctx.globalAlpha = 0.16 + (0.6 - state.daylight) * 0.3;
      ctx.fillStyle = '#ffe9b0';
      const sweep = Math.sin(state.time * 0.5) * 0.7;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 181 * s);
      ctx.lineTo(p.x + Math.cos(sweep) * 520 * s, p.y - 181 * s + Math.sin(sweep) * 200 * s - 60 * s);
      ctx.lineTo(p.x + Math.cos(sweep) * 520 * s, p.y - 181 * s + Math.sin(sweep) * 200 * s + 90 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'falls') {
    // Veil Falls: a mossy rock cliff with strata and an irregular
    // curtain of falling water, mist where it lands in the river.
    const cliff = [
      [-150, 56], [-138, -30], [-118, -96], [-92, -152], [-40, -166],
      [30, -160], [88, -150], [116, -92], [136, -24], [150, 56],
    ];
    ctx.fillStyle = '#7e868d';
    ctx.beginPath();
    cliff.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(p.x + dx * s, p.y + dy * s) : ctx.lineTo(p.x + dx * s, p.y + dy * s)));
    ctx.closePath();
    ctx.fill();
    // Sunlit face and shadowed face.
    ctx.fillStyle = 'rgba(255,246,220,0.20)';
    ctx.beginPath();
    ctx.moveTo(p.x - 150 * s, p.y + 56 * s);
    ctx.lineTo(p.x - 92 * s, p.y - 152 * s);
    ctx.lineTo(p.x - 40 * s, p.y - 166 * s);
    ctx.lineTo(p.x - 34 * s, p.y + 56 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40,50,60,0.22)';
    ctx.beginPath();
    ctx.moveTo(p.x + 40 * s, p.y - 158 * s);
    ctx.lineTo(p.x + 88 * s, p.y - 150 * s);
    ctx.lineTo(p.x + 150 * s, p.y + 56 * s);
    ctx.lineTo(p.x + 44 * s, p.y + 56 * s);
    ctx.closePath();
    ctx.fill();
    // Rock strata lines and cracks.
    ctx.strokeStyle = 'rgba(70,80,88,0.55)';
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 5; i++) {
      const yy = p.y + (-118 + i * 40) * s;
      ctx.beginPath();
      ctx.moveTo(p.x - (112 - i * 6) * s, yy);
      ctx.quadraticCurveTo(p.x - 40 * s, yy + 10 * s, p.x - 36 * s, yy + 4 * s);
      ctx.moveTo(p.x + 38 * s, yy + 6 * s);
      ctx.quadraticCurveTo(p.x + 80 * s, yy - 6 * s, p.x + (114 - i * 5) * s, yy + 8 * s);
      ctx.stroke();
    }
    // Moss on ledges and the cliff top.
    ctx.fillStyle = '#6f9c52';
    for (const [dx, dy, r] of [[-104, -128, 34], [-64, -158, 40], [6, -164, 46], [72, -152, 36], [112, -104, 28], [-126, -52, 24], [128, -40, 22]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * s, p.y + dy * s, r * s, r * 0.42 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#86b464';
    for (const [dx, dy, r] of [[-70, -162, 26], [16, -168, 30], [84, -156, 22]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * s, p.y + dy * s, r * s, r * 0.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Broken rock facets so the cliff face is not one flat trapezoid.
    const facets = [
      ['#99a1a8', [[-138, -30], [-104, -118], [-58, -96], [-70, -18], [-110, 30], [-146, 20]]],
      ['#868f97', [[-70, -18], [-58, -96], [-38, -60], [-36, 56], [-96, 56], [-110, 30]]],
      ['#939ca4', [[44, -120], [96, -128], [118, -70], [92, -6], [52, -30]]],
      ['#7a838c', [[52, -30], [92, -6], [128, 34], [140, 56], [46, 56]]],
      ['#a2aab1', [[-104, -118], [-72, -152], [-40, -140], [-58, -96]]],
      ['#8b949d', [[70, -148], [104, -120], [96, -128], [52, -138]]],
    ];
    for (const [colour, pts] of facets) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      pts.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(p.x + dx * s, p.y + dy * s) : ctx.lineTo(p.x + dx * s, p.y + dy * s)));
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(52,62,70,0.6)';
    ctx.lineWidth = 2.4 * s;
    for (const crack of [[[-96, -108], [-84, -62], [-94, -16]], [[86, -112], [76, -58], [90, -8]], [[-124, -44], [-104, -6], [-112, 34]]]) {
      ctx.beginPath();
      crack.forEach(([dx, dy], i) => (i === 0 ? ctx.moveTo(p.x + dx * s, p.y + dy * s) : ctx.lineTo(p.x + dx * s, p.y + dy * s)));
      ctx.stroke();
    }
    // Moss sheets creeping over the damp rock near the water.
    ctx.fillStyle = 'rgba(95,140,74,0.75)';
    for (const [dx, dy, r] of [[-58, -70, 30], [-52, -6, 24], [58, -84, 28], [64, -18, 22], [-88, -136, 26], [96, -128, 24]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * s, p.y + dy * s, r * s, r * 0.55 * s, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // The pool at the top the falls pour from.
    const pool = ctx.createRadialGradient(p.x, p.y - 168 * s, 6, p.x, p.y - 164 * s, 86 * s);
    pool.addColorStop(0, '#a8dcf0');
    pool.addColorStop(1, '#4f9dbd');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 164 * s, 84 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,253,255,0.7)';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 160 * s, 44 * s, 10 * s, 0, Math.PI * 0.05, Math.PI * 0.95);
    ctx.stroke();
    // The curtain: layered strands, wider and foamier at the base.
    const fall = ctx.createLinearGradient(0, p.y - 160 * s, 0, p.y + 56 * s);
    fall.addColorStop(0, '#e8f8fd');
    fall.addColorStop(0.5, '#a8dcf0');
    fall.addColorStop(1, '#6fb8d8');
    ctx.fillStyle = fall;
    ctx.beginPath();
    ctx.moveTo(p.x - 36 * s, p.y - 162 * s);
    ctx.quadraticCurveTo(p.x - 44 * s, p.y - 40 * s, p.x - 54 * s, p.y + 54 * s);
    ctx.lineTo(p.x + 54 * s, p.y + 54 * s);
    ctx.quadraticCurveTo(p.x + 44 * s, p.y - 40 * s, p.x + 36 * s, p.y - 162 * s);
    ctx.closePath();
    ctx.fill();
    // Falling strands at different speeds.
    for (let i = 0; i < 9; i++) {
      const fx = p.x + (-34 + i * 8.5) * s;
      const speed = 170 + (i % 3) * 60;
      const offset = (state.time * speed + i * 53) % 210;
      ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(190,232,248,0.7)';
      ctx.lineWidth = (i % 2 ? 3.4 : 5) * s;
      ctx.beginPath();
      ctx.moveTo(fx, p.y - 156 * s + offset * s);
      ctx.lineTo(fx + (offset > 150 ? (fx > p.x ? 5 : -5) * s : 0), p.y - 112 * s + offset * s);
      ctx.stroke();
    }
    // Plunge pool foam and drifting mist.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 7; i++) {
      const wobble = Math.sin(state.time * 2.4 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.ellipse(p.x + (-54 + i * 18) * s, p.y + (50 + wobble * 0.3) * s, (20 + wobble) * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,250,255,0.28)';
    for (let i = 0; i < 4; i++) {
      const drift = Math.sin(state.time * 0.7 + i * 2.1) * 16;
      ctx.beginPath();
      ctx.ellipse(p.x + (-40 + i * 28 + drift) * s, p.y + (34 - i * 5) * s, 34 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawNameLabel(ctx, landmark.name, p.x, p.y + 78 * s, s, 0.92);
}

function drawMarketStall(ctx, state, view) {
  const p = worldToScreen(view, 1245, 3690);
  const s = view.zoom;
  if (p.x < -220 || p.y < -220 || p.x > view.width + 220 || p.y > view.height + 220) return;
  shadowEllipse(ctx, p.x + 10 * s, p.y + 34 * s, 78 * s, 16 * s, 0.3);
  // Counter with honey jars and tonic bottles.
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(p.x - 62 * s, p.y - 6 * s, 124 * s, 40 * s);
  ctx.fillStyle = '#a87c48';
  ctx.fillRect(p.x - 68 * s, p.y - 14 * s, 136 * s, 12 * s);
  for (let i = 0; i < 5; i++) {
    const jx = p.x + (-46 + i * 23) * s;
    ctx.fillStyle = i % 2 ? '#e8a33d' : '#c96f2e';
    ctx.beginPath();
    ctx.roundRect(jx - 8 * s, p.y - 34 * s, 16 * s, 20 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#6e5133';
    ctx.fillRect(jx - 6 * s, p.y - 39 * s, 12 * s, 6 * s);
  }
  // Striped awning on posts.
  ctx.fillStyle = '#6e5133';
  ctx.fillRect(p.x - 66 * s, p.y - 86 * s, 7 * s, 76 * s);
  ctx.fillRect(p.x + 59 * s, p.y - 86 * s, 7 * s, 76 * s);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fdf3d8' : '#c65b4a';
    ctx.beginPath();
    const x0 = p.x + (-78 + i * 26) * s;
    ctx.moveTo(x0, p.y - 64 * s);
    ctx.lineTo(x0 + 13 * s, p.y - 92 * s);
    ctx.lineTo(x0 + 26 * s, p.y - 64 * s);
    ctx.closePath();
    ctx.fill();
  }
  drawNameLabel(ctx, '🍯 Market stall', p.x, p.y + 56 * s, s, 0.92);
}

function drawTownSigns(ctx, view, rect) {
  for (const town of TOWNS) {
    if (town.x < rect.left || town.x > rect.right || town.y < rect.top || town.y > rect.bottom) continue;
    const p = worldToScreen(view, town.x, town.y - 395);
    drawNameLabel(ctx, `✦ ${town.name} ✦`, p.x, p.y, view.zoom * 1.25, 0.95);
  }
}

function drawPerson(ctx, npc, state, view, isPlayer) {
  const p = worldToScreen(view, npc.x, npc.y);
  const s = view.zoom;
  const walking = npc.moving ? Math.sin(state.time * 10 + npc.phase) : 0;
  shadowEllipse(ctx, p.x, p.y + 22 * s, 20 * s, 7 * s, 0.3);
  // Legs and boots.
  ctx.fillStyle = '#4a3a28';
  ctx.fillRect(p.x + (-11 + walking * 6) * s, p.y + 8 * s, 8 * s, 15 * s);
  ctx.fillRect(p.x + (3 - walking * 6) * s, p.y + 8 * s, 8 * s, 15 * s);
  // Cloak body in the person's colour.
  ctx.fillStyle = npc.colour;
  ctx.beginPath();
  ctx.moveTo(p.x - 17 * s, p.y + 14 * s);
  ctx.quadraticCurveTo(p.x - 19 * s, p.y - 22 * s, p.x - 9 * s, p.y - 34 * s);
  ctx.lineTo(p.x + 9 * s, p.y - 34 * s);
  ctx.quadraticCurveTo(p.x + 19 * s, p.y - 22 * s, p.x + 17 * s, p.y + 14 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(p.x - 3 * s, p.y - 32 * s, 6 * s, 44 * s);
  // Head, hair and a friendly face.
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 46 * s, 14 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = npc.hair || '#5d4630';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 52 * s, 14 * s, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(p.x - 14 * s, p.y - 54 * s, 28 * s, 6 * s);
  ctx.fillStyle = '#2b2118';
  const look = (npc.facing || 1) * 3 * s;
  ctx.beginPath();
  ctx.arc(p.x - 5 * s + look, p.y - 45 * s, 1.9 * s, 0, Math.PI * 2);
  ctx.arc(p.x + 5 * s + look, p.y - 45 * s, 1.9 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2b2118';
  ctx.lineWidth = 1.8 * s;
  ctx.beginPath();
  ctx.arc(p.x + look, p.y - 40 * s, 5 * s, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  if (!isPlayer) {
    drawNameLabel(ctx, npc.name, p.x, p.y - 76 * s, s * 0.82, 0.88);
    if (npc.marker) {
      const bob = Math.sin(state.time * 3.4) * 5 * s;
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#8a5a10';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 104 * s + bob, 14 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5d3a05';
      ctx.font = `900 ${20 * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(npc.marker, p.x, p.y - 97 * s + bob);
    }
  }
}

function drawPlayer(ctx, state, view) {
  const player = state.player;
  if (player.inCart) {
    drawCart(ctx, state.cart, state, view, true);
    return;
  }
  drawPerson(ctx, { ...player, colour: '#1f7a72', hair: '#3a2a1a' }, state, view, true);
  const p = worldToScreen(view, player.x, player.y);
  const s = view.zoom;
  // Scarf tails flutter behind the hero.
  ctx.fillStyle = '#e2725b';
  const flutter = Math.sin(state.time * 8) * 4 * s;
  ctx.beginPath();
  ctx.moveTo(p.x - player.facing * 8 * s, p.y - 34 * s);
  ctx.quadraticCurveTo(p.x - player.facing * 30 * s, p.y - 26 * s + flutter,
    p.x - player.facing * 38 * s, p.y - 12 * s + flutter);
  ctx.quadraticCurveTo(p.x - player.facing * 22 * s, p.y - 16 * s, p.x - player.facing * 6 * s, p.y - 24 * s);
  ctx.closePath();
  ctx.fill();
  // Lantern swing: a bright arc sweeping through the swing direction.
  if (player.swingTimer > 0) {
    const progress = 1 - player.swingTimer / 0.24;
    const sweep = player.swingAngle - 1.15 + progress * 2.3;
    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - progress * 0.5);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 13 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 18 * s, 92 * s, player.swingAngle - 1.15, sweep);
    ctx.stroke();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 18 * s, 92 * s, Math.max(player.swingAngle - 1.15, sweep - 0.7), sweep);
    ctx.stroke();
    ctx.restore();
    drawLanternGlow(ctx,
      p.x + Math.cos(sweep) * 96 * s, p.y - 18 * s + Math.sin(sweep) * 96 * s, s * 1.3, state);
  }
  // The hero's own lantern, always lit.
  drawLanternGlow(ctx, p.x + player.facing * 24 * s, p.y - 8 * s, s * 0.95, state);
  if (player.hurtFlash > 0) {
    ctx.strokeStyle = `rgba(255,90,90,${player.hurtFlash})`;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 24 * s, 34 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCart(ctx, cart, state, view, occupied) {
  const p = worldToScreen(view, cart.x, cart.y);
  const s = view.zoom;
  const facing = cart.facing || 1;
  shadowEllipse(ctx, p.x, p.y + 30 * s, 62 * s, 15 * s, 0.32);
  // Wheels with spokes, turning with distance travelled.
  for (const dx of [-38, 38]) {
    ctx.fillStyle = '#5d4630';
    ctx.beginPath();
    ctx.arc(p.x + dx * s, p.y + 20 * s, 19 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9ab77';
    ctx.lineWidth = 3.5 * s;
    for (let spoke = 0; spoke < 3; spoke++) {
      const angle = cart.wheelAngle + spoke * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(p.x + dx * s - Math.cos(angle) * 16 * s, p.y + 20 * s - Math.sin(angle) * 16 * s);
      ctx.lineTo(p.x + dx * s + Math.cos(angle) * 16 * s, p.y + 20 * s + Math.sin(angle) * 16 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(p.x + dx * s, p.y + 20 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wooden bed and side rails.
  ctx.fillStyle = '#a07a50';
  ctx.beginPath();
  ctx.roundRect(p.x - 58 * s, p.y - 16 * s, 116 * s, 34 * s, 8 * s);
  ctx.fill();
  ctx.fillStyle = '#8a6844';
  ctx.fillRect(p.x - 58 * s, p.y - 16 * s, 116 * s, 9 * s);
  ctx.strokeStyle = 'rgba(70,50,28,0.6)';
  ctx.lineWidth = 2.5 * s;
  for (let plank = -2; plank <= 2; plank++) {
    ctx.beginPath();
    ctx.moveTo(p.x + plank * 23 * s, p.y - 7 * s);
    ctx.lineTo(p.x + plank * 23 * s, p.y + 16 * s);
    ctx.stroke();
  }
  // Canopy on four posts, striped in vale teal and cream.
  ctx.strokeStyle = '#6e5133';
  ctx.lineWidth = 5 * s;
  for (const dx of [-48, 48]) {
    ctx.beginPath();
    ctx.moveTo(p.x + dx * s, p.y - 14 * s);
    ctx.lineTo(p.x + dx * s, p.y - 72 * s);
    ctx.stroke();
  }
  for (let stripe = 0; stripe < 6; stripe++) {
    ctx.fillStyle = stripe % 2 ? '#fdf6e3' : '#1f7a72';
    const x0 = p.x + (-63 + stripe * 21) * s;
    const lift = Math.sin((stripe + 0.5) / 6 * Math.PI) * 16;
    ctx.beginPath();
    ctx.roundRect(x0, p.y - (78 + lift) * s, 21 * s, (30 + lift) * s, [9 * s, 9 * s, 4 * s, 4 * s]);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,70,64,0.55)';
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.moveTo(p.x - 63 * s, p.y - 50 * s);
  ctx.lineTo(p.x + 63 * s, p.y - 50 * s);
  ctx.stroke();
  if (occupied) {
    // Hero at the reins, scarf flying.
    ctx.fillStyle = '#1f7a72';
    ctx.beginPath();
    ctx.roundRect(p.x - 15 * s, p.y - 52 * s, 30 * s, 40 * s, 12 * s);
    ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 62 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 68 * s, 14 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e2725b';
    const flutter = Math.sin(state.time * 10) * 5 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - facing * 8 * s, p.y - 50 * s);
    ctx.quadraticCurveTo(p.x - facing * 42 * s, p.y - 44 * s + flutter, p.x - facing * 52 * s, p.y - 30 * s + flutter);
    ctx.quadraticCurveTo(p.x - facing * 30 * s, p.y - 34 * s, p.x - facing * 6 * s, p.y - 40 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#c65b3a';
    ctx.beginPath();
    ctx.roundRect(p.x - 30 * s, p.y - 38 * s, 26 * s, 24 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = '#3a7ca5';
    ctx.beginPath();
    ctx.roundRect(p.x + 2 * s, p.y - 34 * s, 22 * s, 20 * s, 4 * s);
    ctx.fill();
  }
  // Front lantern: the cart's headlamp.
  drawLanternGlow(ctx, p.x + facing * 66 * s, p.y - 26 * s, s * 1.25, state);
  if (!occupied && state.mode === 'play') {
    drawNameLabel(ctx, 'Lantern cart · F to drive', p.x, p.y - 112 * s, s * 0.85, 0.9);
  }
}

function drawMossSprite(ctx, sprite, state, view) {
  const p = worldToScreen(view, sprite.x, sprite.y);
  const s = view.zoom;
  const squash = 1 + Math.sin(state.time * 6 + sprite.phase) * 0.12;
  shadowEllipse(ctx, p.x, p.y + 16 * s, 22 * s, 7 * s, 0.3);
  if (sprite.golden) {
    const glow = ctx.createRadialGradient(p.x, p.y - 10 * s, 2, p.x, p.y - 10 * s, 62 * s);
    glow.addColorStop(0, 'rgba(255,215,110,0.85)');
    glow.addColorStop(1, 'rgba(255,215,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 10 * s, 62 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = sprite.hitFlash > 0.4 ? '#ffffff'
    : sprite.ember ? '#8a3226' : sprite.golden ? '#e8b93e' : '#5da34c';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 8 * s, 24 * s * squash, 22 * s / squash, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sprite.ember ? '#5e2018' : sprite.golden ? '#c99327' : '#4d8a3f';
  for (let i = 0; i < 5; i++) {
    const angle = sprite.phase + i * 1.25;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(angle) * 16 * s, p.y - 24 * s + Math.sin(angle) * 6 * s, 8 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (sprite.golden) {
    ctx.fillStyle = '#fff3d6';
    ctx.font = `${15 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✨', p.x, p.y - 40 * s + Math.sin(state.time * 4) * 3 * s);
  }
  // Little health pips once a sprite has taken a hit.
  if (sprite.hp < sprite.maxHp) {
    for (let i = 0; i < sprite.maxHp; i++) {
      ctx.fillStyle = i < sprite.hp ? '#ffd166' : 'rgba(30,40,30,0.45)';
      ctx.beginPath();
      ctx.arc(p.x + (i - (sprite.maxHp - 1) / 2) * 11 * s, p.y - 46 * s, 3.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(p.x - 8 * s, p.y - 12 * s, 6 * s, 0, Math.PI * 2);
  ctx.arc(p.x + 8 * s, p.y - 12 * s, 6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#24351f';
  ctx.beginPath();
  ctx.arc(p.x - 8 * s + sprite.lookX * 2.4 * s, p.y - 12 * s + sprite.lookY * 2.4 * s, 3 * s, 0, Math.PI * 2);
  ctx.arc(p.x + 8 * s + sprite.lookX * 2.4 * s, p.y - 12 * s + sprite.lookY * 2.4 * s, 3 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#24351f';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 2 * s, 6 * s, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}

function drawParticles(ctx, state, view) {
  for (const particle of state.particles) {
    const p = worldToScreen(view, particle.x, particle.y);
    const s = view.zoom;
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, particle.size * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawLightAndWeather(ctx, state, world, view, rect) {
  // Drifting cloud shadows.
  ctx.fillStyle = 'rgba(40,60,80,0.13)';
  for (const cloud of state.clouds) {
    const p = worldToScreen(view, cloud.x, cloud.y);
    if (p.x < -320 || p.x > view.width + 320 || p.y < -200 || p.y > view.height + 200) continue;
    for (const [dx, dy, r] of cloud.puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * view.zoom, p.y + dy * view.zoom, r * view.zoom, r * 0.42 * view.zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Dusk and night: a blue veil, then warm pools around every light.
  const darkness = Math.max(0, 0.62 - state.daylight * 0.62);
  if (darkness > 0.02) {
    ctx.fillStyle = `rgba(12,18,48,${darkness})`;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [{ x: state.player.x, y: state.player.y, r: 300 }];
    for (const post of world.lanterns) {
      if (post.x > rect.left && post.x < rect.right && post.y > rect.top && post.y < rect.bottom) {
        lights.push({ x: post.x, y: post.y - 40, r: 170 });
      }
    }
    for (const beacon of BEACONS) {
      if (state.beaconsLit.has(beacon.id)) lights.push({ x: beacon.x, y: beacon.y - 110, r: 380 });
    }
    for (const light of lights) {
      const p = worldToScreen(view, light.x, light.y);
      const radius = light.r * view.zoom;
      const gradient = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, radius);
      gradient.addColorStop(0, `rgba(255,196,96,${0.34 * darkness + 0.1})`);
      gradient.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Fireflies in the dark.
    if (state.daylight < 0.4) {
      ctx.fillStyle = 'rgba(255,240,170,0.9)';
      for (let i = 0; i < 42; i++) {
        const fx = ((i * 173 + state.time * (14 + (i % 5) * 4)) % (view.width + 40)) - 20;
        const fy = (i * 97) % view.height + Math.sin(state.time * 1.7 + i) * 14;
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 2 + i * 1.3));
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  drawWeather(ctx, state, view);
  // Soft vignette to frame the scene.
  const vignette = ctx.createRadialGradient(
    view.width / 2, view.height / 2, view.height * 0.42,
    view.width / 2, view.height / 2, view.height * 0.95);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(10,14,30,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, view.width, view.height);
}

function drawWeather(ctx, state, view) {
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(190,220,240,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (i * 61 + state.time * 420) % (view.width + 60) - 30;
      const y = (i * 83 + state.time * 760) % (view.height + 40) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  } else if (state.weather === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 150; i++) {
      const x = (i * 47 + state.time * 36 + Math.sin(state.time + i) * 18) % (view.width + 20) - 10;
      const y = (i * 71 + state.time * 92) % (view.height + 20) - 10;
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

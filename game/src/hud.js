// Lantern Vale — heads-up display: hearts, stamina, purse, quest tracker,
// clock, minimap and the full valley map. The minimap is the real terrain
// painting shrunk down, so the map always matches the world underfoot.

import { WORLD, TOWNS, LANDMARKS, BEACONS } from './world-data.js';
import { worldToScreen } from './render.js';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(18,25,46,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawHud(ctx, state, world, view) {
  if (state.mode === 'title') return;
  drawVitals(ctx, state);
  drawQuestTracker(ctx, state);
  drawMinimap(ctx, state, world, view);
  drawEdgeArrow(ctx, state, view);
  drawBanner(ctx, state, view);
  drawPrompt(ctx, state, view);
  drawControlsHint(ctx, view);
  if (state.mapOpen) drawFullMap(ctx, state, world, view);
  if (state.paused) drawCentreCard(ctx, view, 'Paused', 'Press P to keep exploring · N mutes sound');
  if (state.finished && !state.mapOpen) {
    drawCentreCard(ctx, view, '✦ Festival of Lanterns ✦',
      'You lit the whole vale. Keep exploring for every glowshard and vista!');
  }
}

function drawVitals(ctx, state) {
  panel(ctx, 16, 14, 252, 86);
  // Hearts.
  for (let i = 0; i < state.player.maxHearts; i++) {
    const x = 40 + i * 34;
    const y = 40;
    ctx.fillStyle = i < state.player.hearts ? '#ff5d73' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.bezierCurveTo(x - 16, y - 4, x - 7, y - 17, x, y - 7);
    ctx.bezierCurveTo(x + 7, y - 17, x + 16, y - 4, x, y + 12);
    ctx.fill();
  }
  // Stamina bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.roundRect(28, 62, 150, 10, 5);
  ctx.fill();
  ctx.fillStyle = state.player.stamina > 0.25 ? '#8fd45e' : '#ffb84d';
  ctx.beginPath();
  ctx.roundRect(28, 62, 150 * Math.max(0, state.player.stamina), 10, 5);
  ctx.fill();
  ctx.fillStyle = '#fdf6e3';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RUN', 186, 71);
  // Purse and collection counts.
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`◉ ${state.coins}`, 28, 94);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(`✦ ${state.shardsFound}/30`, 104, 94);
  ctx.fillStyle = '#bfe0ea';
  ctx.fillText(`▣ ${state.vistasFound.size}/12`, 182, 94);
}

function drawQuestTracker(ctx, state) {
  const quest = state.currentQuest;
  const w = 372;
  panel(ctx, 16, 112, w, quest ? 122 : 62);
  ctx.textAlign = 'left';
  if (!quest) {
    ctx.fillStyle = '#ffd68c';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText('✦ The vale is lit ✦', 32, 140);
    ctx.fillStyle = '#e8e2cf';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Free exploration: shards, vistas and five towns await.', 32, 162);
    return;
  }
  ctx.fillStyle = '#ffd68c';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(quest.title.toUpperCase(), 32, 138);
  ctx.fillStyle = '#fdf6e3';
  ctx.font = '15px system-ui, sans-serif';
  wrapText(ctx, state.questBrief, 32, 162, w - 32, 20, 3);
  ctx.fillStyle = '#b9c2dc';
  ctx.font = '700 13px system-ui, sans-serif';
  const distance = state.questTarget
    ? Math.round(Math.hypot(state.questTarget.x - state.player.x, state.questTarget.y - state.player.y) / 10)
    : 0;
  ctx.fillText(`➤ ${state.questTarget ? state.questTarget.label : ''} · ${distance} m`, 32, 222);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function mapTransform(x, y, w, h) {
  return { x: x + (0 / WORLD.width) * w, y, w, h,
    toMap: (wx, wy) => ({ x: x + (wx / WORLD.width) * w, y: y + (wy / WORLD.height) * h }) };
}

function drawMapContents(ctx, state, world, x, y, w, h, labelled) {
  const map = mapTransform(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.clip();
  ctx.drawImage(world.terrain, x, y, w, h);
  // Route line from hero to quest target, across the whole map.
  if (state.questTarget) {
    const from = map.toMap(state.player.x, state.player.y);
    const to = map.toMap(state.questTarget.x, state.questTarget.y);
    ctx.strokeStyle = 'rgba(255,190,60,0.95)';
    ctx.lineWidth = labelled ? 3.4 : 2.2;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const landmark of LANDMARKS) {
    const p = map.toMap(landmark.x, landmark.y);
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 6);
    ctx.lineTo(p.x + 5, p.y + 4);
    ctx.lineTo(p.x - 5, p.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (labelled) {
      ctx.fillStyle = 'rgba(20,28,50,0.85)';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(landmark.name, p.x, p.y + 17);
    }
  }
  for (const beacon of BEACONS) {
    const p = map.toMap(beacon.x, beacon.y);
    ctx.fillStyle = state.beaconsLit.has(beacon.id) ? '#ffb84d' : '#5d6b85';
    ctx.beginPath();
    ctx.arc(p.x, p.y, labelled ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  for (const town of TOWNS) {
    const p = map.toMap(town.x, town.y);
    const visited = state.townsVisited.has(town.id);
    ctx.fillStyle = visited ? town.hue : '#8b95ad';
    ctx.beginPath();
    ctx.arc(p.x, p.y, labelled ? 9 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (labelled || w > 240) {
      ctx.font = `800 ${labelled ? 15 : 11}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(20,28,50,0.8)';
      ctx.strokeText(town.name, p.x, p.y - 13);
      ctx.fillStyle = '#fdf6e3';
      ctx.fillText(town.name, p.x, p.y - 13);
    }
  }
  if (state.waypoint) {
    const p = map.toMap(state.waypoint.x, state.waypoint.y);
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - 4.5, p.y - 3);
    ctx.lineTo(p.x + 4.5, p.y - 3);
    ctx.lineTo(p.x, p.y + 5);
    ctx.fill();
  }
  if (state.questTarget) {
    const p = map.toMap(state.questTarget.x, state.questTarget.y);
    const pulse = 10 + Math.sin(state.time * 4) * 3;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', p.x, p.y - pulse - 3);
  }
  // Hero arrow.
  const hero = map.toMap(state.player.x, state.player.y);
  ctx.save();
  ctx.translate(hero.x, hero.y);
  ctx.rotate(Math.atan2(state.player.facingY, state.player.facing) + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f7a72';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,140,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.stroke();
}

function drawMinimap(ctx, state, world, view) {
  const w = 264;
  const h = 198;
  const x = view.width - w - 16;
  const y = 14;
  panel(ctx, x - 8, y - 8, w + 16, h + 44);
  drawMapContents(ctx, state, world, x, y, w, h, false);
  ctx.fillStyle = '#fdf6e3';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🗺 ${state.biome}`, x, y + h + 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd68c';
  ctx.fillText(clockLabel(state), x + w, y + h + 24);
}

export function clockLabel(state) {
  const hours = Math.floor(state.clockHours);
  const minutes = Math.floor((state.clockHours - hours) * 60);
  const icon = state.daylight > 0.55 ? '☀' : state.daylight > 0.25 ? '◐' : '☾';
  return `${icon} ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function drawFullMap(ctx, state, world, view) {
  ctx.fillStyle = 'rgba(10,14,30,0.72)';
  ctx.fillRect(0, 0, view.width, view.height);
  const w = 920;
  const h = 600;
  const x = (view.width - w) / 2;
  const y = (view.height - h) / 2 - 8;
  panel(ctx, x - 18, y - 58, w + 36, h + 104, 20);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Lantern Vale', view.width / 2, y - 22);
  drawMapContents(ctx, state, world, x, y, w, h, true);
  ctx.fillStyle = '#e8e2cf';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('● town   ▲ landmark   ● beacon   ! quest route   — press M to close —',
    view.width / 2, y + h + 34);
}

function drawEdgeArrow(ctx, state, view) {
  if (!state.questTarget || state.mapOpen) return;
  const p = worldToScreen(view, state.questTarget.x, state.questTarget.y);
  const margin = 54;
  if (p.x > margin && p.x < view.width - margin && p.y > margin && p.y < view.height - margin) return;
  const cx = view.width / 2;
  const cy = view.height / 2;
  const angle = Math.atan2(p.y - cy, p.x - cx);
  const ax = Math.max(margin, Math.min(view.width - margin, p.x));
  // Keep the arrow clear of the vitals and quest panels in the top-left.
  const topMargin = ax < 430 ? 268 : margin + 40;
  const ay = Math.max(topMargin, Math.min(view.height - margin, p.y));
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#8a5a10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -13);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-12, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const distance = Math.round(Math.hypot(state.questTarget.x - state.player.x,
    state.questTarget.y - state.player.y) / 10);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${distance} m`, ax, ay + 34);
}

function drawBanner(ctx, state, view) {
  if (!state.banner || state.banner.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.banner.alpha);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 42px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 12;
  ctx.fillText(state.banner.title, view.width / 2, 118);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd68c';
  ctx.fillText(state.banner.subtitle, view.width / 2, 148);
  ctx.restore();
}

function drawPrompt(ctx, state, view) {
  if (!state.prompt || state.dialogue) return;
  ctx.font = '800 16px system-ui, sans-serif';
  const width = ctx.measureText(state.prompt).width + 44;
  panel(ctx, (view.width - width) / 2, view.height - 74, width, 40, 20);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.fillText(state.prompt, view.width / 2, view.height - 48);
}

function drawControlsHint(ctx, view) {
  ctx.fillStyle = 'rgba(18,25,46,0.66)';
  ctx.beginPath();
  ctx.roundRect(16, view.height - 42, 560, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#d8deee';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · Shift run · E interact · F cart · M map · click waypoint · wheel zoom · P pause',
    30, view.height - 22);
}

function drawCentreCard(ctx, view, title, subtitle) {
  const w = 560;
  panel(ctx, (view.width - w) / 2, view.height / 2 - 74, w, 132, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 34px Georgia, serif';
  ctx.fillText(title, view.width / 2, view.height / 2 - 14);
  ctx.fillStyle = '#e8e2cf';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(subtitle, view.width / 2, view.height / 2 + 26);
}

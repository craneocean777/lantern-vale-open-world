// Lantern Vale — game logic and the main loop. An original open world:
// five towns across meadow, pinewood, lake, dunes and snow, joined by a
// lantern road. Walk or drive, follow the six-chapter quest road, light
// the beacons, and detour for glowshards and vista postcards.

import { WORLD, TOWNS, PEOPLE, QUESTS, BEACONS, CHECKPOINTS, VISTAS, personHome } from './world-data.js';
import { buildWorld, biomeAt, isWater, roadDistance } from './world-gen.js';
import { drawWorld, screenToWorld } from './render.js';
import { drawHud } from './hud.js';
import { Input } from './input.js';
import { ValeAudio } from './audio.js';
import { questGuidance, checkQuestProgress, markerForPerson } from './quests.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const audio = new ValeAudio();
const world = buildWorld();
const SAVE_KEY = 'lantern-vale-save-v1';

const state = {
  mode: 'title',
  time: 0,
  clockHours: 9.6,
  daylight: 1,
  weather: 'clear',
  weatherTimer: 40,
  biome: 'Ember Meadow',
  paused: false,
  mapOpen: false,
  finished: false,
  coins: 0,
  shardsFound: 0,
  vistasFound: new Set(),
  townsVisited: new Set(['emberbrook']),
  beaconsLit: new Set(),
  questIndex: -1,
  questStage: 'talk-giver',
  questProgress: 0,
  checkpointIndex: 0,
  currentQuest: null,
  questBrief: '',
  questTarget: null,
  questKind: 'talk',
  checkpointsActive: false,
  waypoint: null,
  banner: null,
  prompt: null,
  dialogue: null,
  particles: [],
  clouds: makeClouds(),
  player: {
    x: 1150, y: 3620, facing: 1, facingY: 0, moving: false, phase: 0,
    hearts: 5, maxHearts: 5, stamina: 1, inCart: false, hurtFlash: 0, hurtCooldown: 0,
  },
  cart: { x: 1015, y: 3650, facing: 1, wheelAngle: 0, speed: 0 },
  npcs: PEOPLE.map((person, index) => {
    const home = personHome(person);
    return { ...person, x: home.x, y: home.y, homeX: home.x, homeY: home.y,
      facing: index % 2 ? -1 : 1, moving: false, phase: index * 1.7, wanderTimer: index, targetX: home.x, targetY: home.y, marker: null };
  }),
  sprites: makeMossSprites(),
};

const view = { camX: 1400, camY: 3300, zoom: 0.8, width: canvas.width, height: canvas.height };
let saveTimer = 0;
let toastTimer = null;

function makeClouds() {
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: (i * 977) % WORLD.width,
      y: (i * 613) % WORLD.height,
      speed: 14 + (i % 5) * 5,
      puffs: [[0, 0, 150], [-110, 18, 100], [115, 14, 105], [0, -34, 95]],
    });
  }
  return clouds;
}

function makeMossSprites() {
  const dens = [
    [1650, 1960], [1450, 1500], [2050, 1150], [950, 1750], [2850, 1650],
    [4200, 2350], [4750, 3300], [5450, 3150], [4900, 1650], [3850, 1050],
    [2400, 3450], [1500, 2520], [5600, 2350], [800, 2450],
  ];
  return dens.map(([x, y], index) => ({
    x, y, homeX: x, homeY: y, phase: index * 2.3, lookX: 0, lookY: 0, wanderTimer: index * 0.7,
    targetX: x, targetY: y,
  }));
}

function showToast(text, seconds = 3.4) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, seconds * 1000);
}

function showBanner(title, subtitle) {
  state.banner = { title, subtitle, alpha: 2.6 };
}

function openDialogue(name, text, onClose = null) {
  state.dialogue = { name, text, onClose };
  document.getElementById('dialogue-name').textContent = name;
  document.getElementById('dialogue-text').textContent = text;
  document.getElementById('dialogue').hidden = false;
}

function closeDialogue() {
  const dialogue = state.dialogue;
  state.dialogue = null;
  document.getElementById('dialogue').hidden = true;
  if (dialogue && dialogue.onClose) dialogue.onClose();
}

document.getElementById('dialogue').addEventListener('click', () => {
  audio.ensureStarted();
  if (state.dialogue) closeDialogue();
});

function burst(x, y, colour, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 46,
      life: 0.75, maxLife: 0.75, size: 3 + Math.random() * 4, colour,
    });
  }
}

function refreshQuestGuidance() {
  const guidance = questGuidance(state, world);
  state.currentQuest = guidance.quest;
  state.questBrief = guidance.brief;
  state.questTarget = guidance.target;
  state.questKind = guidance.kind;
  state.checkpointsActive = state.questStage === 'doing'
    && guidance.quest && guidance.quest.kind === 'checkpoints';
  for (const npc of state.npcs) npc.marker = markerForPerson(state, npc.id);
}

function startGame(fromSave = false) {
  audio.ensureStarted();
  state.mode = 'play';
  document.getElementById('title-screen').hidden = true;
  document.getElementById('how-screen').hidden = true;
  if (fromSave) loadSave();
  refreshQuestGuidance();
  showBanner('Emberbrook', 'Follow the golden route — talk to Mira the Postkeeper');
  view.camX = state.player.x;
  view.camY = state.player.y;
}

document.getElementById('play-button').addEventListener('click', () => startGame(false));
document.getElementById('continue-button').addEventListener('click', () => startGame(true));
document.getElementById('how-button').addEventListener('click', () => {
  document.getElementById('title-screen').hidden = true;
  document.getElementById('how-screen').hidden = false;
});
document.getElementById('how-close').addEventListener('click', () => {
  document.getElementById('how-screen').hidden = true;
  document.getElementById('title-screen').hidden = false;
});
if (localStorage.getItem(SAVE_KEY)) document.getElementById('continue-button').hidden = false;

function collides(x, y, radius) {
  if (x < 70 || y < 70 || x > WORLD.width - 70 || y > WORLD.height - 70) return true;
  if (isWater(x, y)) return true;
  for (const collider of world.colliders) {
    const dx = collider.x - x;
    if (dx > 90 || dx < -90) continue;
    const dy = collider.y - y;
    if (dy > 90 || dy < -90) continue;
    if (Math.hypot(dx, dy) < collider.r + radius) return true;
  }
  return false;
}

function movePlayer(dt) {
  const player = state.player;
  let move = input.moveVector();
  if (move.x || move.y) state.waypoint = null;
  if (!move.x && !move.y && state.waypoint) {
    const dx = state.waypoint.x - player.x;
    const dy = state.waypoint.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 26) state.waypoint = null;
    else move = { x: dx / distance, y: dy / distance };
  }
  player.moving = Boolean(move.x || move.y);
  if (!player.moving) {
    state.cart.speed = 0;
    player.stamina = Math.min(1, player.stamina + dt * 0.22);
    return;
  }
  if (move.x) player.facing = move.x > 0 ? 1 : -1;
  player.facingY = move.y;
  player.phase += dt * (player.inCart ? 4 : 11);

  let speed;
  if (player.inCart) {
    const onRoad = roadDistance(player.x, player.y) < 52;
    const topSpeed = onRoad ? 560 : 320;
    state.cart.speed = Math.min(topSpeed, state.cart.speed + dt * 620);
    speed = state.cart.speed;
    state.cart.facing = player.facing;
    state.cart.wheelAngle += (speed * dt) / 19;
    if (Math.random() < 0.55) {
      state.particles.push({
        x: player.x - move.x * 52, y: player.y + 24, vx: -move.x * 40, vy: -18 - Math.random() * 26,
        life: 0.6, maxLife: 0.6, size: 5 + Math.random() * 6, colour: 'rgba(203,185,138,0.8)',
      });
    }
  } else {
    const wantsRun = input.running() && player.stamina > 0.02;
    speed = wantsRun ? 372 : 238;
    player.stamina = wantsRun
      ? Math.max(0, player.stamina - dt * 0.24)
      : Math.min(1, player.stamina + dt * 0.16);
    const biome = biomeAt(player.x, player.y);
    if (biome === 'Frostmere Snowfield') speed *= 0.82;
    if (biome === 'Amber Dunes') speed *= 0.9;
  }

  const radius = player.inCart ? 30 : 17;
  const nextX = player.x + move.x * speed * dt;
  const nextY = player.y + move.y * speed * dt;
  if (!collides(nextX, player.y, radius)) player.x = nextX;
  if (!collides(player.x, nextY, radius)) player.y = nextY;
  if (player.inCart) {
    state.cart.x = player.x;
    state.cart.y = player.y;
  }
}

function toggleCart() {
  const player = state.player;
  if (player.inCart) {
    player.inCart = false;
    player.x = state.cart.x + 64;
    player.y = state.cart.y + 30;
    showToast('You hop down from the lantern cart.');
    return;
  }
  if (Math.hypot(state.cart.x - player.x, state.cart.y - player.y) < 120) {
    player.inCart = true;
    player.x = state.cart.x;
    player.y = state.cart.y;
    audio.checkpoint();
    showToast('Driving the lantern cart — roads are fast, open ground is slow. F to hop down.');
  }
}

function nearestNpc(maxDistance = 105) {
  let best = null;
  let bestDistance = maxDistance;
  for (const npc of state.npcs) {
    const distance = Math.hypot(npc.x - state.player.x, npc.y - state.player.y);
    if (distance < bestDistance) {
      best = npc;
      bestDistance = distance;
    }
  }
  return best;
}

function completeQuest() {
  const quest = QUESTS[state.questIndex];
  state.coins += quest.reward;
  audio.questComplete();
  burst(state.player.x, state.player.y - 40, '#ffd166', 34, 190);
  const finishedAll = state.questIndex >= QUESTS.length - 1;
  openDialogue(quest.title, `${quest.done}  (+${quest.reward} coins)`, () => {
    if (finishedAll) {
      state.questIndex = QUESTS.length;
      state.finished = true;
      for (const beacon of BEACONS) burst(beacon.x, beacon.y - 120, '#ffb84d', 24, 220);
      showToast('✦ Festival of Lanterns — the whole vale is lit! Free exploration continues.', 6);
    } else {
      state.questIndex += 1;
      state.questStage = 'talk-giver';
      state.questProgress = 0;
      state.checkpointIndex = 0;
    }
    refreshQuestGuidance();
    saveGame();
  });
}

function talkTo(npc) {
  const quest = state.questIndex >= 0 ? QUESTS[state.questIndex] : null;
  // First ever conversation starts chapter 1.
  if (state.questIndex < 0 && npc.id === 'mira') {
    state.questIndex = 0;
    state.questStage = 'doing';
    audio.questAccepted();
    openDialogue(npc.name, `${npc.lines[0]} First: ${QUESTS[0].brief}`);
    refreshQuestGuidance();
    return;
  }
  if (quest && state.questStage === 'talk-giver' && quest.giver === npc.id) {
    state.questStage = 'doing';
    state.questProgress = quest.kind === 'beacons' ? state.beaconsLit.size : 0;
    audio.questAccepted();
    openDialogue(npc.name, `${npc.lines[0]} ${quest.brief}`);
    refreshQuestGuidance();
    saveGame();
    return;
  }
  const marker = markerForPerson(state, npc.id);
  const handingIn = marker === '?'
    && (state.questStage === 'talk-target'
      || (state.questStage === 'doing' && quest && quest.kind === 'deliver'));
  if (quest && handingIn) {
    completeQuest();
    return;
  }
  openDialogue(npc.name, npc.lines[0]);
}

function interact() {
  if (state.dialogue) {
    closeDialogue();
    return;
  }
  const npc = nearestNpc();
  if (npc) {
    talkTo(npc);
    return;
  }
  for (const beacon of BEACONS) {
    if (Math.hypot(beacon.x - state.player.x, beacon.y - state.player.y) < 120
      && !state.beaconsLit.has(beacon.id)) {
      state.beaconsLit.add(beacon.id);
      state.questProgress = state.beaconsLit.size;
      audio.beaconLit();
      burst(beacon.x, beacon.y - 110, '#ffb84d', 40, 210);
      showToast(`🔥 ${beacon.name} lit! (${state.beaconsLit.size}/3 beacons)`);
      if (checkQuestProgress(state)) showToast('All three beacons burn — report to Noor in Lakeport!', 5);
      refreshQuestGuidance();
      saveGame();
      return;
    }
  }
  for (const vista of VISTAS) {
    if (Math.hypot(vista.x - state.player.x, vista.y - state.player.y) < 95
      && !state.vistasFound.has(vista.name)) {
      state.vistasFound.add(vista.name);
      state.coins += 8;
      audio.pickup();
      burst(vista.x, vista.y - 30, '#bfe0ea', 22, 150);
      showToast(`▣ Vista postcard collected: ${vista.name} (${state.vistasFound.size}/12, +8 coins)`, 4.5);
      saveGame();
      return;
    }
  }
}

function updatePrompt() {
  state.prompt = null;
  if (state.mode !== 'play' || state.dialogue) return;
  const npc = nearestNpc();
  if (npc) {
    state.prompt = `E — Talk to ${npc.name}`;
    return;
  }
  for (const beacon of BEACONS) {
    if (!state.beaconsLit.has(beacon.id)
      && Math.hypot(beacon.x - state.player.x, beacon.y - state.player.y) < 120) {
      state.prompt = `E — Light the ${beacon.name}`;
      return;
    }
  }
  for (const vista of VISTAS) {
    if (!state.vistasFound.has(vista.name)
      && Math.hypot(vista.x - state.player.x, vista.y - state.player.y) < 95) {
      state.prompt = `E — Collect vista: ${vista.name}`;
      return;
    }
  }
  if (!state.player.inCart
    && Math.hypot(state.cart.x - state.player.x, state.cart.y - state.player.y) < 120) {
    state.prompt = 'F — Drive the lantern cart';
  }
}

function updateNpcs(dt) {
  for (const npc of state.npcs) {
    npc.wanderTimer -= dt;
    if (npc.wanderTimer <= 0) {
      npc.wanderTimer = 2.4 + Math.random() * 3.4;
      npc.targetX = npc.homeX + (Math.random() - 0.5) * 260;
      npc.targetY = npc.homeY + (Math.random() - 0.5) * 190;
    }
    const dx = npc.targetX - npc.x;
    const dy = npc.targetY - npc.y;
    const distance = Math.hypot(dx, dy);
    npc.moving = distance > 14;
    if (npc.moving) {
      const speed = 52;
      const nextX = npc.x + (dx / distance) * speed * dt;
      const nextY = npc.y + (dy / distance) * speed * dt;
      if (!collides(nextX, npc.y, 15)) npc.x = nextX;
      if (!collides(npc.x, nextY, 15)) npc.y = nextY;
      npc.facing = dx > 0 ? 1 : -1;
    }
  }
}

function updateSprites(dt) {
  const player = state.player;
  player.hurtCooldown = Math.max(0, player.hurtCooldown - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.4);
  for (const sprite of state.sprites) {
    const dx = player.x - sprite.x;
    const dy = player.y - sprite.y;
    const distance = Math.hypot(dx, dy);
    sprite.lookX = distance ? dx / distance : 0;
    sprite.lookY = distance ? dy / distance : 0;
    let moveX = 0;
    let moveY = 0;
    let speed = 0;
    if (state.mode === 'play' && distance < 330 && distance > 8) {
      // Moss sprites hop after you, but give up beyond their grove.
      moveX = dx / distance;
      moveY = dy / distance;
      speed = player.inCart ? 96 : 128;
    } else {
      sprite.wanderTimer -= dt;
      if (sprite.wanderTimer <= 0) {
        sprite.wanderTimer = 2 + Math.random() * 3;
        sprite.targetX = sprite.homeX + (Math.random() - 0.5) * 300;
        sprite.targetY = sprite.homeY + (Math.random() - 0.5) * 300;
      }
      const tx = sprite.targetX - sprite.x;
      const ty = sprite.targetY - sprite.y;
      const td = Math.hypot(tx, ty);
      if (td > 16) {
        moveX = tx / td;
        moveY = ty / td;
        speed = 46;
      }
    }
    if (speed) {
      const nextX = sprite.x + moveX * speed * dt;
      const nextY = sprite.y + moveY * speed * dt;
      if (!collides(nextX, sprite.y, 16)) sprite.x = nextX;
      if (!collides(sprite.x, nextY, 16)) sprite.y = nextY;
    }
    if (state.mode === 'play' && distance < 46 && player.hurtCooldown <= 0 && !player.inCart) {
      player.hearts -= 1;
      player.hurtCooldown = 1.4;
      player.hurtFlash = 1;
      audio.bump();
      burst(player.x, player.y - 30, '#8fd45e', 14, 140);
      // Knockback away from the sprite.
      const knockX = player.x + (dx / (distance || 1)) * 74;
      const knockY = player.y + (dy / (distance || 1)) * 74;
      if (!collides(knockX, knockY, 17)) {
        player.x = knockX;
        player.y = knockY;
      }
      if (player.hearts <= 0) {
        player.hearts = player.maxHearts;
        player.x = 1150;
        player.y = 3620;
        showToast('The moss sprites got the better of you — you wake at the Emberbrook inn, hearts restored.', 5);
      } else {
        showToast(`A moss sprite bumps you! ${player.hearts} hearts left — inn plazas restore them.`);
      }
    }
  }
}

function updatePickupsAndPlaces() {
  const player = state.player;
  for (const shard of world.shards) {
    if (!shard.taken && Math.hypot(shard.x - player.x, shard.y - player.y) < 48) {
      shard.taken = true;
      state.shardsFound += 1;
      state.coins += 5;
      audio.pickup();
      burst(shard.x, shard.y - 10, '#ffd166', 20, 160);
      showToast(`✦ Glowshard found! (${state.shardsFound}/30, +5 coins)`);
      if (state.questStage === 'doing' && state.currentQuest && state.currentQuest.kind === 'gather') {
        state.questProgress += 1;
        if (checkQuestProgress(state)) showToast('Five glowshards gathered — return to Sella in Pinewatch!', 5);
      }
      refreshQuestGuidance();
      saveGame();
    }
  }
  for (const town of TOWNS) {
    if (Math.hypot(town.x - player.x, town.y - player.y) < 350) {
      if (!state.townsVisited.has(town.id)) {
        state.townsVisited.add(town.id);
        showBanner(town.name, town.biome);
        audio.questAccepted();
        if (checkQuestProgress(state)) showToast('Every town visited — return to Elder Frost in Frostmere!', 5);
        refreshQuestGuidance();
        saveGame();
      }
      // Inn plazas mend hearts.
      if (player.hearts < player.maxHearts && Math.random() < 0.012) {
        player.hearts += 1;
        burst(player.x, player.y - 44, '#ff8fab', 10, 90);
        showToast('The inn lanterns mend a heart. ♥');
      }
    }
  }
  if (state.checkpointsActive) {
    const point = CHECKPOINTS[state.checkpointIndex];
    if (point && Math.hypot(point.x - player.x, point.y - player.y) < 84) {
      state.checkpointIndex += 1;
      audio.checkpoint();
      burst(point.x, point.y - 40, '#ffd166', 26, 180);
      showToast(`🏁 Checkpoint ${state.checkpointIndex}/${CHECKPOINTS.length}!`);
      if (checkQuestProgress(state)) showToast('The checkpoint road is run — find Elder Frost in Frostmere!', 5);
      refreshQuestGuidance();
      saveGame();
    }
  }
  const biome = biomeAt(player.x, player.y);
  if (biome !== state.biome) {
    state.biome = biome;
    if (state.mode === 'play') showBanner(biome, 'Lantern Vale');
  }
}

function updateClockAndWeather(dt) {
  state.clockHours = (state.clockHours + dt * (24 / 480)) % 24; // a day lasts 8 minutes
  const sunAngle = ((state.clockHours - 6) / 12) * Math.PI;
  state.daylight = Math.max(0, Math.min(1, Math.sin(sunAngle) * 1.25));
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 38 + Math.random() * 30;
    if (state.biome === 'Frostmere Snowfield') state.weather = 'snow';
    else if (state.biome === 'Amber Dunes') state.weather = 'clear';
    else state.weather = Math.random() < 0.3 ? 'rain' : 'clear';
  }
  if (state.biome === 'Frostmere Snowfield') state.weather = 'snow';
  audio.ambient(dt, state.daylight);
}

function updateParticlesAndClouds(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 190 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const cloud of state.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > WORLD.width + 420) cloud.x = -420;
  }
  if (state.banner) state.banner.alpha -= dt * 0.55;
}

function handlePressedKeys() {
  for (const key of input.drainPressed()) {
    if (state.mode !== 'play') continue;
    if (key === 'e' || key === ' ') interact();
    else if (key === 'f') toggleCart();
    else if (key === 'm') state.mapOpen = !state.mapOpen;
    else if (key === 'p') state.paused = !state.paused;
    else if (key === 'n') showToast(audio.toggleMute() ? 'Sound muted.' : 'Sound on.');
    else if (key === 'escape') {
      state.mapOpen = false;
      if (state.dialogue) closeDialogue();
    }
  }
  const click = input.takeWaypointClick();
  if (click && state.mode === 'play' && !state.mapOpen && !state.dialogue) {
    audio.ensureStarted();
    const target = screenToWorld(view, click.sx, click.sy);
    state.waypoint = {
      x: Math.max(80, Math.min(WORLD.width - 80, target.x)),
      y: Math.max(80, Math.min(WORLD.height - 80, target.y)),
    };
  }
  const zoomDelta = input.takeZoomDelta();
  if (zoomDelta) view.zoom = Math.max(0.52, Math.min(1.4, view.zoom + zoomDelta));
}

function saveGame() {
  if (state.mode !== 'play') return;
  const save = {
    player: { x: state.player.x, y: state.player.y, hearts: state.player.hearts },
    cart: { x: state.cart.x, y: state.cart.y },
    coins: state.coins,
    shards: world.shards.map((s) => s.taken),
    vistas: [...state.vistasFound],
    towns: [...state.townsVisited],
    beacons: [...state.beaconsLit],
    questIndex: state.questIndex,
    questStage: state.questStage,
    questProgress: state.questProgress,
    checkpointIndex: state.checkpointIndex,
    clockHours: state.clockHours,
    finished: state.finished,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private browsing may refuse storage; the journey still plays.
  }
}

function loadSave() {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!save) return;
    state.player.x = save.player.x;
    state.player.y = save.player.y;
    state.player.hearts = save.player.hearts;
    state.cart.x = save.cart.x;
    state.cart.y = save.cart.y;
    state.coins = save.coins;
    save.shards.forEach((taken, i) => { if (world.shards[i]) world.shards[i].taken = taken; });
    state.shardsFound = world.shards.filter((s) => s.taken).length;
    state.vistasFound = new Set(save.vistas);
    state.townsVisited = new Set(save.towns);
    state.beaconsLit = new Set(save.beacons);
    state.questIndex = save.questIndex;
    state.questStage = save.questStage;
    state.questProgress = save.questProgress;
    state.checkpointIndex = save.checkpointIndex;
    state.clockHours = save.clockHours;
    state.finished = save.finished;
  } catch {
    showToast('Saved journey could not be read — starting fresh in Emberbrook.');
  }
}

function update(dt) {
  state.time += dt;
  handlePressedKeys();
  updateClockAndWeather(dt);
  updateParticlesAndClouds(dt);
  updateNpcs(dt);
  updateSprites(dt);
  if (state.mode === 'title') {
    // Slow cinematic pan across Ember Meadow toward the tower.
    view.camX = 1500 + Math.sin(state.time * 0.07) * 330;
    view.camY = 3220 + Math.cos(state.time * 0.05) * 190;
    view.zoom = 0.66;
    return;
  }
  if (state.paused || state.mapOpen || state.dialogue) return;
  movePlayer(dt);
  updatePickupsAndPlaces();
  updatePrompt();
  // Camera glides after the hero, looking a little ahead of travel.
  const lookX = state.player.x + state.player.facing * 60;
  const lookY = state.player.y + state.player.facingY * 40;
  view.camX += (lookX - view.camX) * Math.min(1, dt * 4.2);
  view.camY += (lookY - view.camY) * Math.min(1, dt * 4.2);
  saveTimer += dt;
  if (saveTimer > 6) {
    saveTimer = 0;
    saveGame();
  }
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  update(dt);
  drawWorld(ctx, state, world, view);
  drawHud(ctx, state, world, view);
  requestAnimationFrame(frame);
}

// Screenshot presets: ?shot=cover|map|night|dunes stages a real moment of
// play (same code paths, no compositing) for the entry screenshots.
function applyShotPreset(name) {
  startGame(false);
  state.banner = null;
  const player = state.player;
  if (name === 'cover') {
    state.questIndex = 2;
    state.questStage = 'doing';
    state.beaconsLit = new Set();
    state.questProgress = 0;
    state.coins = 85;
    state.shardsFound = 7;
    world.shards.slice(0, 7).forEach((s) => { s.taken = true; });
    state.townsVisited = new Set(['emberbrook', 'pinewatch']);
    player.x = 1480;
    player.y = 3340;
    player.facing = 1;
    state.cart.x = 1360;
    state.cart.y = 3420;
    state.vistasFound = new Set(VISTAS.slice(0, 3).map((v) => v.name));
    state.clockHours = 10.2;
    view.zoom = 0.56;
    view.camX = 1700;
    view.camY = 3080;
  } else if (name === 'map') {
    state.questIndex = 2;
    state.questStage = 'doing';
    state.beaconsLit = new Set(['beacon-meadow']);
    state.questProgress = 1;
    state.coins = 130;
    state.shardsFound = 11;
    state.townsVisited = new Set(['emberbrook', 'pinewatch', 'lakeport']);
    player.x = 3350;
    player.y = 2750;
    state.clockHours = 11.4;
    view.camX = player.x;
    view.camY = player.y;
    view.zoom = 0.8;
    state.mapOpen = true;
  } else if (name === 'night') {
    state.questIndex = 2;
    state.questStage = 'doing';
    state.beaconsLit = new Set(['beacon-meadow']);
    state.questProgress = 1;
    state.coins = 145;
    state.shardsFound = 13;
    state.townsVisited = new Set(['emberbrook', 'pinewatch', 'lakeport']);
    player.x = 2070;
    player.y = 2930;
    player.facing = 1;
    state.cart.x = 1955;
    state.cart.y = 2995;
    state.clockHours = 20.6;
    view.zoom = 0.7;
    view.camX = 1960;
    view.camY = 2720;
  } else if (name === 'dunes') {
    state.questIndex = 3;
    state.questStage = 'doing';
    state.checkpointIndex = 1;
    state.beaconsLit = new Set(['beacon-meadow', 'beacon-lake', 'beacon-dune']);
    state.coins = 210;
    state.shardsFound = 18;
    state.vistasFound = new Set(VISTAS.slice(0, 6).map((v) => v.name));
    state.townsVisited = new Set(['emberbrook', 'pinewatch', 'lakeport', 'dunehaven']);
    player.x = 4280;
    player.y = 3340;
    player.facing = 1;
    player.inCart = true;
    state.cart.x = player.x;
    state.cart.y = player.y;
    state.cart.facing = 1;
    state.clockHours = 16.7;
    view.zoom = 0.62;
    view.camX = 4550;
    view.camY = 3240;
  }
  state.biome = biomeAt(player.x, player.y);
  refreshQuestGuidance();
  updateClockAndWeather(0);
  // Freeze the staged camera: the loop would otherwise glide to the hero.
  state.shotCamera = { x: view.camX, y: view.camY, zoom: view.zoom };
}

// A tiny scripted playthrough for headless verification: ?test=1 moves the
// hero, accepts the first quest, gathers a shard, drives the cart and
// opens the map, then reports each check into the page.
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${name}:${ok ? 'ok' : 'FAIL'}`);
  startGame(false);
  check('starts-in-emberbrook', state.townsVisited.has('emberbrook'));
  const startX = state.player.x;
  state.waypoint = { x: state.player.x + 320, y: state.player.y };
  for (let i = 0; i < 240; i++) update(1 / 60);
  check('hero-moves', state.player.x > startX + 120);
  const mira = state.npcs.find((npc) => npc.id === 'mira');
  state.player.x = mira.x + 30;
  state.player.y = mira.y;
  interact();
  check('quest-accepted', state.questIndex === 0 && state.questStage === 'doing');
  if (state.dialogue) closeDialogue();
  const shard = world.shards.find((s) => !s.taken);
  state.player.x = shard.x;
  state.player.y = shard.y;
  updatePickupsAndPlaces();
  check('shard-collected', state.shardsFound === 1);
  state.player.x = state.cart.x + 20;
  state.player.y = state.cart.y;
  toggleCart();
  check('cart-mounted', state.player.inCart);
  state.waypoint = { x: 1850, y: 3520 };
  const cartStartX = state.player.x;
  for (let i = 0; i < 300; i++) update(1 / 60);
  check('cart-drives', state.player.x > cartStartX + 200);
  toggleCart();
  check('cart-dismounted', !state.player.inCart);
  state.mapOpen = true;
  drawWorld(ctx, state, world, view);
  drawHud(ctx, state, world, view);
  check('map-renders', state.mapOpen);
  check('quest-route', Boolean(state.questTarget));
  const passed = results.every((r) => r.endsWith(':ok'));
  const element = document.getElementById('test-result');
  element.hidden = false;
  element.textContent = `LANTERN-VALE-TEST ${passed ? 'PASS' : 'FAIL'} ${results.join(' ')}`;
  document.title = element.textContent;
}

const params = new URLSearchParams(location.search);
if (params.has('shot')) applyShotPreset(params.get('shot'));
if (params.has('test')) runSelfTest();

// Keep a staged screenshot camera still while the world animates.
const baseUpdate = update;
update = function stagedUpdate(dt) {
  baseUpdate(dt);
  if (state.shotCamera) {
    view.camX = state.shotCamera.x;
    view.camY = state.shotCamera.y;
    view.zoom = state.shotCamera.zoom;
  }
};

window.__lanternVale = { state, world, view, startGame, interact, toggleCart };
refreshQuestGuidance();
requestAnimationFrame(frame);

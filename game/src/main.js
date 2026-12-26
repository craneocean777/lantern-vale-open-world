// Lantern Vale — game logic and the main loop. An original action-
// exploration open world: five towns across meadow, pinewood, lake, dunes
// and snow, joined by a lantern road. Walk or drive, follow the six-
// chapter quest road, swing your lantern at moss sprites, and detour for
// glowshards, vista postcards, hidden curios and places no map names.

import { WORLD, TOWNS, PEOPLE, QUESTS, BEACONS, CHECKPOINTS, VISTAS, ROADS, personHome } from './world-data.js';
import { buildWorld, biomeAt, isWater, roadDistance, BRIDGES } from './world-gen.js';
import { drawWorld, screenToWorld } from './render.js';
import { drawHud } from './hud.js';
import { Input } from './input.js';
import { ValeAudio } from './audio.js';
import { questGuidance, checkQuestProgress, markerForPerson } from './quests.js';
import { CURIOS, SECRET_PLACES, ACHIEVEMENTS, achievementById } from './secrets.js';
import { REALMS, realmById } from './realms.js';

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
  journalOpen: false,
  finished: false,
  coins: 0,
  shardsFound: 0,
  vistasFound: new Set(),
  curiosFound: new Set(),
  placesFound: new Set(),
  achievements: new Set(),
  achievementToast: null,
  spritesScattered: 0,
  cartDistance: 0,
  drops: [],
  secretChimeTimer: 0,
  realm: 'vale',
  valePos: null,
  realmCollectibles: new Set(),
  heavenPortal: false,
  hellPortal: false,
  transition: 0,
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
    swingTimer: 0, swingCooldown: 0, swingAngle: 0,
  },
  cart: { x: 1015, y: 3650, facing: 1, wheelAngle: 0, speed: 0 },
  npcs: PEOPLE.map((person, index) => {
    const home = personHome(person);
    return { ...person, x: home.x, y: home.y, homeX: home.x, homeY: home.y,
      facing: index % 2 ? -1 : 1, moving: false, phase: index * 1.7, wanderTimer: index, targetX: home.x, targetY: home.y, marker: null };
  }),
  sprites: makeMossSprites(),
  emberSprites: REALMS.hell.spriteDens.map(([x, y], index) => ({
    x, y, homeX: x, homeY: y, phase: index * 1.9, lookX: 0, lookY: 0,
    wanderTimer: index, targetX: x, targetY: y, golden: false, ember: true,
    hp: 5, maxHp: 5, knockX: 0, knockY: 0, hitFlash: 0, dispersed: false, respawnTimer: 0,
  })),
};

function currentSprites() {
  if (state.realm === 'hell') return state.emberSprites;
  if (state.realm === 'heaven') return [];
  return state.sprites;
}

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
  return dens.map(([x, y], index) => {
    // About one sprite in thirty is golden — rare, tougher, worth it.
    const golden = Math.random() < 0.03;
    return {
      x, y, homeX: x, homeY: y, phase: index * 2.3, lookX: 0, lookY: 0, wanderTimer: index * 0.7,
      targetX: x, targetY: y, golden, hp: golden ? 5 : 3, maxHp: golden ? 5 : 3,
      knockX: 0, knockY: 0, hitFlash: 0, dispersed: false, respawnTimer: 0,
    };
  });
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

function openDialogue(name, text, onClose = null, focus = null) {
  state.dialogue = { name, text, onClose };
  document.getElementById('dialogue-name').textContent = name;
  document.getElementById('dialogue-text').textContent = text;
  if (focus) {
    // Cinematic beat: glide in and frame hero + speaker together,
    // then the textbox arrives once the camera has settled.
    state.dialogueNpc = focus;
    focus.moving = false;
    focus.facing = state.player.x >= focus.x ? 1 : -1;
    state.player.facing = focus.x >= state.player.x ? 1 : -1;
    state.dialogueCam = {
      x: (state.player.x + focus.x) / 2,
      y: (state.player.y + focus.y) / 2 + 95, // frame speakers above the textbox
      zoom: 1.45,
    };
    document.getElementById('dialogue').hidden = true;
    const mine = state.dialogue;
    setTimeout(() => {
      if (state.dialogue === mine) document.getElementById('dialogue').hidden = false;
    }, 620);
  } else {
    document.getElementById('dialogue').hidden = false;
  }
}

function closeDialogue() {
  const dialogue = state.dialogue;
  state.dialogue = null;
  state.dialogueCam = null;
  state.dialogueNpc = null;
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

function unlockAchievement(id) {
  if (state.achievements.has(id)) return;
  state.achievements.add(id);
  const achievement = achievementById(id);
  state.achievementToast = { ...achievement, alpha: 4.2 };
  audio.achievement();
  burst(state.player.x, state.player.y - 70, '#ffd166', 30, 200);
  saveGame();
}

// Swing the lantern in an arc. Space swings where you face; a left click
// swings toward the cursor. Sprites take knockback, then scatter into
// leaves and drop a reward — no more just running away.
function swingLantern(angle = null) {
  const player = state.player;
  if (state.mode !== 'play' || player.inCart || state.dialogue || state.mapOpen || state.journalOpen) return;
  if (player.swingCooldown > 0) return;
  player.swingCooldown = 0.38;
  player.swingTimer = 0.24;
  player.swingAngle = angle !== null
    ? angle
    : Math.atan2(player.facingY, player.facing);
  player.facing = Math.cos(player.swingAngle) >= 0 ? 1 : -1;
  audio.swing();
  const reach = 128;
  for (const sprite of currentSprites()) {
    if (sprite.dispersed) continue;
    const dx = sprite.x - player.x;
    const dy = sprite.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > reach) continue;
    let diff = Math.atan2(dy, dx) - player.swingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 1.15 && distance > 52) continue;
    sprite.hp -= 1;
    sprite.hitFlash = 1;
    const knock = sprite.golden ? 340 : 460;
    sprite.knockX = (dx / (distance || 1)) * knock;
    sprite.knockY = (dy / (distance || 1)) * knock;
    burst(sprite.x, sprite.y - 18, sprite.golden ? '#ffd166' : '#8fd45e', 12, 150);
    if (sprite.hp <= 0) scatterSprite(sprite);
    else audio.spriteHit();
  }
}

function scatterSprite(sprite) {
  sprite.dispersed = true;
  sprite.respawnTimer = 40 + Math.random() * 25;
  state.spritesScattered += 1;
  audio.spriteScatter(sprite.golden);
  burst(sprite.x, sprite.y - 16, sprite.golden ? '#ffd166' : '#5da34c', sprite.golden ? 46 : 28, 210);
  if (sprite.golden) {
    state.drops.push({ kind: 'coins', amount: 60, x: sprite.x, y: sprite.y, phase: Math.random() * 6 });
    state.drops.push({ kind: 'heart', amount: 1, x: sprite.x + 34, y: sprite.y + 18, phase: Math.random() * 6 });
    showToast('✨ The GOLDEN moss sprite scatters! A rare sight — and a rich one.', 5);
    unlockAchievement('golden-touch');
  } else {
    const roll = Math.random();
    if (roll < 0.55) {
      state.drops.push({ kind: 'coins', amount: 6 + Math.floor(Math.random() * 9), x: sprite.x, y: sprite.y, phase: Math.random() * 6 });
    } else if (roll < 0.8) {
      state.drops.push({ kind: 'shard-mote', amount: 1, x: sprite.x, y: sprite.y, phase: Math.random() * 6 });
    } else {
      state.drops.push({ kind: 'heart', amount: 1, x: sprite.x, y: sprite.y, phase: Math.random() * 6 });
    }
    showToast(`🏮 Moss sprite scattered! (${state.spritesScattered} so far)`);
  }
  unlockAchievement('first-scatter');
  if (state.spritesScattered >= 10) unlockAchievement('moss-menace');
  saveGame();
}

// The two hidden realms. Heaven answers light: every beacon lit, dawn
// breaking, standing at the Sky Lantern Tower. Hell answers darkness:
// deep night inside the Whispering Hollow, carrying at least three
// curios. Both portals stay open once found — come and go freely.
function portalConditions() {
  const player = state.player;
  const dawn = state.clockHours >= 5.4 && state.clockHours <= 7.6;
  state.heavenPortal = state.realm === 'vale'
    && state.beaconsLit.size >= 3 && dawn
    && Math.hypot(player.x - 2050, player.y - 2840) < 260;
  const deepNight = state.clockHours >= 21 || state.clockHours <= 3.5;
  state.hellPortal = state.realm === 'vale'
    && deepNight && state.placesFound.has('place-hollow')
    && state.curiosFound.size >= 3
    && Math.hypot(player.x - 880, player.y - 2150) < 240;
}

function enterRealm(id) {
  const realm = realmById(id);
  if (!realm) return;
  state.valePos = { x: state.player.x, y: state.player.y };
  state.realm = id;
  state.player.inCart = false;
  state.player.x = realm.spawn.x;
  state.player.y = realm.spawn.y;
  state.waypoint = null;
  state.transition = 1;
  view.camX = realm.spawn.x;
  view.camY = realm.spawn.y;
  audio.beaconLit();
  burst(realm.spawn.x, realm.spawn.y - 40, id === 'heaven' ? '#fff3d6' : '#ff8c42', 48, 240);
  showBanner(realm.name, realm.subtitle);
  unlockAchievement(id === 'heaven' ? 'cloud-court' : 'ember-abyss');
  saveGame();
}

function exitRealm() {
  const back = state.valePos || { x: 1150, y: 3620 };
  state.realm = 'vale';
  state.player.x = back.x;
  state.player.y = back.y;
  state.waypoint = null;
  state.transition = 1;
  view.camX = back.x;
  view.camY = back.y;
  audio.secretFound();
  showBanner('Lantern Vale', 'The lantern road is where you left it');
  saveGame();
}

// Hidden curios glimmer and chime only when you are close; hidden places
// announce themselves the first time you stumble into them. Neither is
// ever marked on the map or the quest route.
function updateSecrets(dt) {
  const player = state.player;
  state.secretChimeTimer = Math.max(0, state.secretChimeTimer - dt);
  state.transition = Math.max(0, state.transition - dt * 0.7);
  portalConditions();
  if (state.realm !== 'vale') {
    updateRealmSecrets(dt);
    return;
  }
  let nearSecret = false;
  for (const curio of CURIOS) {
    if (state.curiosFound.has(curio.id)) continue;
    const distance = Math.hypot(curio.x - player.x, curio.y - player.y);
    if (distance < 300) nearSecret = true;
    if (distance < 46) {
      state.curiosFound.add(curio.id);
      state.coins += 15;
      audio.secretFound();
      burst(curio.x, curio.y - 24, '#ffe9b0', 30, 180);
      const left = CURIOS.length - state.curiosFound.size;
      showToast(`${curio.icon} Hidden curio found: ${curio.name}! (${state.curiosFound.size}/${CURIOS.length}, +15 coins)`
        + (left === 1 ? ' One curio remains — think of the corner you have not searched.' : ''), 5);
      unlockAchievement('secret-keeper');
      if (state.curiosFound.size >= CURIOS.length) unlockAchievement('curio-cabinet');
      saveGame();
    }
  }
  for (const place of SECRET_PLACES) {
    if (state.placesFound.has(place.id)) continue;
    if (place.gate === 'night' && state.daylight > 0.25) continue;
    if (place.gate === 'dune-beacon' && !state.beaconsLit.has('beacon-dune')) continue;
    const distance = Math.hypot(place.x - player.x, place.y - player.y);
    if (distance < 320) nearSecret = true;
    if (distance < 135) {
      state.placesFound.add(place.id);
      state.coins += 25;
      audio.secretFound();
      showBanner(place.name, `Hidden place discovered · ${state.placesFound.size}/${SECRET_PLACES.length}`);
      showToast(`🧭 ${place.blurb} (+25 coins)`, 5.5);
      burst(place.x, place.y - 40, '#bfe0ea', 34, 190);
      unlockAchievement('off-the-map');
      if (state.placesFound.size >= SECRET_PLACES.length) unlockAchievement('cartographer');
      saveGame();
    }
  }
  if (nearSecret && state.secretChimeTimer <= 0) {
    state.secretChimeTimer = 2.6;
    audio.secretNear();
  }
  // Sprite drops drift toward the hero and collect on touch.
  for (const drop of state.drops) {
    const dx = player.x - drop.x;
    const dy = player.y - drop.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 150 && distance > 4) {
      drop.x += (dx / distance) * dt * 260;
      drop.y += (dy / distance) * dt * 260;
    }
    if (distance < 42 && !drop.taken) {
      drop.taken = true;
      audio.pickup();
      if (drop.kind === 'coins') {
        state.coins += drop.amount;
        showToast(`◉ +${drop.amount} coins`);
      } else if (drop.kind === 'heart') {
        player.hearts = Math.min(player.maxHearts, player.hearts + 1);
        showToast('♥ A heart mended!');
        burst(player.x, player.y - 44, '#ff8fab', 14, 110);
      } else {
        state.coins += 10;
        showToast('✦ A glowshard mote! (+10 coins)');
      }
      saveGame();
    }
  }
  state.drops = state.drops.filter((d) => !d.taken);
}

// Inside a hidden realm: gather what only grows there, mind the lava.
function updateRealmSecrets(dt) {
  const player = state.player;
  const realm = realmById(state.realm);
  for (const item of realm.collectibles) {
    if (state.realmCollectibles.has(item.id)) continue;
    if (Math.hypot(item.x - player.x, item.y - player.y) < 48) {
      state.realmCollectibles.add(item.id);
      state.coins += 20;
      if (realm.id === 'hell') player.hearts = Math.min(player.maxHearts, player.hearts + 1);
      audio.secretFound();
      burst(item.x, item.y - 24, realm.id === 'heaven' ? '#fff3d6' : '#ff8c42', 30, 180);
      const found = realm.collectibles.filter((c) => state.realmCollectibles.has(c.id)).length;
      showToast(`${realm.collectibleIcon} ${realm.collectibleName} gathered! (${found}/${realm.collectibles.length}, +20 coins)`, 4.5);
      saveGame();
    }
  }
  if (realm.id === 'hell' && player.hurtCooldown <= 0) {
    for (const pool of realm.lavaPools) {
      const norm = ((player.x - pool.x) / pool.rx) ** 2 + ((player.y - pool.y) / pool.ry) ** 2;
      // The obsidian causeways are safe even over the lava.
      const onCauseway = realm.causeways.some(([ax, ay, bx, by]) => {
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((player.x - ax) * dx + (player.y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(player.x - (ax + t * dx), player.y - (ay + t * dy)) < 74;
      });
      if (norm < 0.72 && !onCauseway) {
        player.hearts -= 1;
        player.hurtCooldown = 1.4;
        player.hurtFlash = 1;
        audio.bump();
        burst(player.x, player.y - 26, '#ff8c42', 18, 160);
        if (player.hearts <= 0) {
          player.hearts = player.maxHearts;
          player.x = realm.spawn.x;
          player.y = realm.spawn.y;
          showToast('The abyss spits you back at its gate, hearts restored.', 5);
        } else {
          showToast(`🔥 The lava burns! ${player.hearts} hearts left — keep to the obsidian causeways.`);
        }
        break;
      }
    }
  }
  // Drops work the same down here and up there.
  for (const drop of state.drops) {
    const distance = Math.hypot(player.x - drop.x, player.y - drop.y);
    if (distance < 150 && distance > 4) {
      drop.x += ((player.x - drop.x) / distance) * dt * 260;
      drop.y += ((player.y - drop.y) / distance) * dt * 260;
    }
    if (distance < 42 && !drop.taken) {
      drop.taken = true;
      audio.pickup();
      if (drop.kind === 'coins') state.coins += drop.amount;
      else if (drop.kind === 'heart') player.hearts = Math.min(player.maxHearts, player.hearts + 1);
      else state.coins += 10;
      saveGame();
    }
  }
  state.drops = state.drops.filter((d) => !d.taken);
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
  if (state.realm !== 'vale') {
    const realm = realmById(state.realm);
    return x < 70 || y < 70 || x > realm.width - 70 || y > realm.height - 70;
  }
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
    if (state.realm === 'vale') {
      const biome = biomeAt(player.x, player.y);
      if (biome === 'Frostmere Snowfield') speed *= 0.82;
      if (biome === 'Amber Dunes') speed *= 0.9;
    }
  }

  const radius = player.inCart ? 30 : 17;
  const beforeX = player.x;
  const beforeY = player.y;
  const nextX = player.x + move.x * speed * dt;
  const nextY = player.y + move.y * speed * dt;
  if (!collides(nextX, player.y, radius)) player.x = nextX;
  if (!collides(player.x, nextY, radius)) player.y = nextY;
  if (player.inCart) {
    state.cart.x = player.x;
    state.cart.y = player.y;
    state.cartDistance += Math.hypot(player.x - beforeX, player.y - beforeY);
    if (state.cartDistance >= 6000) unlockAchievement('long-haul');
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
      unlockAchievement('festival');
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
    openDialogue(npc.name, `${npc.lines[0]} First: ${QUESTS[0].brief}`, null, npc);
    refreshQuestGuidance();
    return;
  }
  if (quest && state.questStage === 'talk-giver' && quest.giver === npc.id) {
    state.questStage = 'doing';
    state.questProgress = quest.kind === 'beacons' ? state.beaconsLit.size : 0;
    // Already done before being asked (every town visited, beacons lit):
    // flip straight to reporting back instead of asking the impossible.
    checkQuestProgress(state);
    audio.questAccepted();
    openDialogue(npc.name, `${npc.lines[0]} ${quest.brief}`, null, npc);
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
  openDialogue(npc.name, npc.lines[0], null, npc);
}

function interact() {
  if (state.dialogue) {
    closeDialogue();
    return;
  }
  // Realm portals come before everything else.
  if (state.realm !== 'vale') {
    const realm = realmById(state.realm);
    if (Math.hypot(realm.portal.x - state.player.x, realm.portal.y - state.player.y) < 130) {
      exitRealm();
      return;
    }
    return;
  }
  portalConditions();
  if (state.heavenPortal) {
    enterRealm('heaven');
    return;
  }
  if (state.hellPortal) {
    enterRealm('hell');
    return;
  }
  const npc = nearestNpc();
  if (npc) {
    if (npc.asleep && !npc.marker) {
      showToast(`💤 ${npc.name} is asleep. Come back in the morning.`);
      return;
    }
    talkTo(npc);
    return;
  }
  if (Math.hypot(1340 - state.player.x, 3840 - state.player.y) < 110) {
    // Emberbrook market stall: coins finally have somewhere to go.
    if (state.player.hearts >= state.player.maxHearts) {
      showToast('🍯 Honey tonic 30 coins — but you are already hale and hearty.');
    } else if (state.coins >= 30) {
      state.coins -= 30;
      state.player.hearts = state.player.maxHearts;
      audio.pickup();
      showToast('🍯 Honey tonic bought for 30 coins. Hearts restored!');
      burst(state.player.x, state.player.y - 40, '#ffb84d', 18, 110);
      saveGame();
    } else {
      showToast(`🍯 Honey tonic costs 30 coins — you have ${state.coins}. Moss sprites drop coins!`);
    }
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
      if (state.vistasFound.size >= 12) unlockAchievement('postcard-album');
      saveGame();
      return;
    }
  }
}

function updatePrompt() {
  state.prompt = null;
  if (state.mode !== 'play' || state.dialogue) return;
  if (state.realm !== 'vale') {
    const realm = realmById(state.realm);
    if (Math.hypot(realm.portal.x - state.player.x, realm.portal.y - state.player.y) < 130) {
      state.prompt = `E — ${realm.portal.label}`;
    }
    return;
  }
  portalConditions();
  if (state.heavenPortal) {
    state.prompt = 'E — Ascend the stair of dawn light ☁️';
    return;
  }
  if (state.hellPortal) {
    state.prompt = 'E — Descend through the cracked earth 🌋';
    return;
  }
  if (!nearestNpc() && Math.hypot(1340 - state.player.x, 3840 - state.player.y) < 110) {
    state.prompt = 'E — Market stall: honey tonic, 30 coins 🍯';
    return;
  }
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
    // Mid-conversation: stand still and face the hero, like a person.
    if (state.dialogueNpc === npc) {
      npc.moving = false;
      npc.facing = state.player.x >= npc.x ? 1 : -1;
      continue;
    }
    // People keep hours: home to sleep at night, under the eaves in rain.
    const night = state.clockHours >= 22 || state.clockHours < 6;
    const sheltering = night || state.weather === 'rain';
    npc.asleep = night && Math.hypot(npc.x - npc.homeX, npc.y - npc.homeY) < 24;
    npc.wanderTimer -= dt;
    if (sheltering) {
      npc.targetX = npc.homeX;
      npc.targetY = npc.homeY;
    } else if (npc.wanderTimer <= 0) {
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
  player.swingTimer = Math.max(0, player.swingTimer - dt);
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  for (const sprite of currentSprites()) {
    sprite.hitFlash = Math.max(0, sprite.hitFlash - dt * 3);
    if (sprite.dispersed) {
      sprite.respawnTimer -= dt;
      if (sprite.respawnTimer <= 0) {
        sprite.dispersed = false;
        sprite.x = sprite.homeX;
        sprite.y = sprite.homeY;
        sprite.golden = Math.random() < 0.03;
        sprite.maxHp = sprite.golden ? 5 : 3;
        sprite.hp = sprite.maxHp;
        burst(sprite.x, sprite.y - 14, '#8fd45e', 12, 110);
      }
      continue;
    }
    // Lantern knockback slides the sprite before it hops again.
    if (Math.abs(sprite.knockX) > 4 || Math.abs(sprite.knockY) > 4) {
      const knockNextX = sprite.x + sprite.knockX * dt;
      const knockNextY = sprite.y + sprite.knockY * dt;
      if (!collides(knockNextX, sprite.y, 16)) sprite.x = knockNextX;
      if (!collides(sprite.x, knockNextY, 16)) sprite.y = knockNextY;
      sprite.knockX *= Math.max(0, 1 - dt * 6);
      sprite.knockY *= Math.max(0, 1 - dt * 6);
    }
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
      speed = sprite.ember ? 168 : player.inCart ? 96 : 128;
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
        showToast(`A moss sprite bumps you! ${player.hearts} hearts left — swing your lantern (Space / click) to scatter it.`);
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
      showToast(`✦ Glowshard found! (${state.shardsFound}/30, +5 coins)`
        + (state.shardsFound === 29 ? ' One shard remains, somewhere off the road…' : ''));
      if (state.shardsFound >= 30) unlockAchievement('shardlight');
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
      if (town.id === 'frostmere' && state.daylight < 0.25) unlockAchievement('night-owl');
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
  audio.music(dt, state.realm, state.daylight);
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
    if (key === 'e') interact();
    else if (key === ' ') swingLantern();
    else if (key === 'f') toggleCart();
    else if (key === 'm') { state.mapOpen = !state.mapOpen; state.journalOpen = false; }
    else if (key === 'j') { state.journalOpen = !state.journalOpen; state.mapOpen = false; }
    else if (key === 'p') state.paused = !state.paused;
    else if (key === 'n') showToast(audio.toggleMute() ? 'Sound muted.' : 'Sound on.');
    else if (key === 'escape') {
      state.mapOpen = false;
      state.journalOpen = false;
      if (state.dialogue) closeDialogue();
    }
  }
  const attack = input.takeAttackClick();
  if (attack && state.mode === 'play' && !state.mapOpen && !state.journalOpen) {
    audio.ensureStarted();
    if (state.dialogue) closeDialogue();
    else {
      const target = screenToWorld(view, attack.sx, attack.sy);
      swingLantern(Math.atan2(target.y - state.player.y, target.x - state.player.x));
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
  if (zoomDelta) { view.zoom = Math.max(0.52, Math.min(1.4, view.zoom + zoomDelta)); view.baseZoom = view.zoom; }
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
    realm: state.realm,
    valePos: state.valePos,
    realmCollectibles: [...state.realmCollectibles],
    curios: [...state.curiosFound],
    places: [...state.placesFound],
    achievements: [...state.achievements],
    spritesScattered: state.spritesScattered,
    cartDistance: state.cartDistance,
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
    // Older saves predate secrets and achievements; default them empty.
    state.curiosFound = new Set(save.curios || []);
    state.placesFound = new Set(save.places || []);
    state.achievements = new Set(save.achievements || []);
    state.spritesScattered = save.spritesScattered || 0;
    state.cartDistance = save.cartDistance || 0;
    state.realm = save.realm && REALMS[save.realm] ? save.realm : 'vale';
    state.valePos = save.valePos || null;
    state.realmCollectibles = new Set(save.realmCollectibles || []);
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
  if (state.achievementToast) state.achievementToast.alpha -= dt;
  if (state.dialogueCam) {
    const k = Math.min(1, dt * 3.4);
    view.camX += (state.dialogueCam.x - view.camX) * k;
    view.camY += (state.dialogueCam.y - view.camY) * k;
    view.zoom += (state.dialogueCam.zoom - view.zoom) * k;
  } else if (view.zoom !== (view.baseZoom || 0.8) && state.mode === 'play' && !state.shotCamera) {
    view.zoom += ((view.baseZoom || 0.8) - view.zoom) * Math.min(1, dt * 3.4);
  }
  if (state.paused || state.mapOpen || state.journalOpen || state.dialogue) return;
  movePlayer(dt);
  if (state.realm === 'vale') updatePickupsAndPlaces();
  updateSecrets(dt);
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

// Screenshot presets: ?shot=cover|map|combat|night stages a real moment
// of play (same code paths, no compositing) for the entry screenshots.
function applyShotPreset(name) {
  startGame(false);
  state.banner = null;
  state.shotName = name;
  document.getElementById('toast').hidden = true;
  const player = state.player;
  if (name === 'bridge' || name === 'lakebridge') {
    const b = name === 'bridge' ? BRIDGES[0] : BRIDGES[1];
    player.x = b.x - Math.cos(b.angle) * 120;
    player.y = b.y - Math.sin(b.angle) * 120;
    state.clockHours = 10.5;
    view.zoom = 0.85;
    view.camX = b.x;
    view.camY = b.y;
  } else if (name === 'cover') {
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
  } else if (name === 'combat') {
    // Mid-swing under the Grandmother Tree: two sprites closing in, one
    // of them golden, drops on the grass, journal counts in the HUD.
    state.questIndex = 1;
    state.questStage = 'doing';
    state.questProgress = 3;
    state.coins = 96;
    state.shardsFound = 9;
    world.shards.forEach((s) => { s.taken = true; });
    state.vistasFound = new Set(VISTAS.slice(0, 2).map((v) => v.name));
    state.curiosFound = new Set(CURIOS.slice(0, 2).map((c) => c.id));
    state.placesFound = new Set(['place-hollow']);
    state.achievements = new Set(['first-scatter', 'secret-keeper', 'off-the-map']);
    state.spritesScattered = 4;
    state.townsVisited = new Set(['emberbrook', 'pinewatch']);
    player.x = 1700;
    player.y = 2050;
    player.facing = 1;
    player.facingY = 0.2;
    state.cart.x = 1520;
    state.cart.y = 2150;
    const [first, second, third] = state.sprites;
    Object.assign(first, { x: 1830, y: 2040, homeX: 1830, homeY: 2040, hp: 2, golden: false, dispersed: false });
    Object.assign(second, { x: 1870, y: 2130, homeX: 1870, homeY: 2130, hp: 3, maxHp: 3, golden: false, dispersed: false });
    Object.assign(third, { x: 1605, y: 2145, homeX: 1605, homeY: 2145, hp: 3, golden: false, dispersed: false });
    state.drops = [
      { kind: 'coins', amount: 12, x: 1760, y: 2100, phase: 1 },
      { kind: 'heart', amount: 1, x: 1640, y: 2130, phase: 3 },
    ];
    state.clockHours = 11.1;
    view.zoom = 0.78;
    view.camX = 1720;
    view.camY = 2020;
    swingLantern(0.15);
    player.swingTimer = 0.15;
  } else if (name === 'night') {
    // Night at the Abandoned Watchtower, just discovered: its lantern
    // lit, a curio glimmering nearby, the route running on to Lakeport.
    state.questIndex = 2;
    state.questStage = 'doing';
    state.beaconsLit = new Set(['beacon-meadow']);
    state.questProgress = 1;
    state.coins = 172;
    state.shardsFound = 14;
    world.shards.forEach((s) => { s.taken = true; });
    state.vistasFound = new Set(VISTAS.slice(0, 4).map((v) => v.name));
    state.curiosFound = new Set(CURIOS.slice(0, 4).map((c) => c.id));
    state.placesFound = new Set(['place-hollow', 'place-watchtower']);
    state.achievements = new Set(['first-scatter', 'secret-keeper', 'off-the-map', 'moss-menace']);
    state.spritesScattered = 11;
    state.townsVisited = new Set(['emberbrook', 'pinewatch', 'lakeport']);
    player.x = 2845;
    player.y = 3600;
    player.facing = 1;
    state.cart.x = 2710;
    state.cart.y = 3670;
    state.clockHours = 20.7;
    view.zoom = 0.8;
    view.camX = 2930;
    view.camY = 3460;
  } else if (name === 'heaven') {
    // The Cloud Court at permanent dawn: isles, cloud bridges, pillars,
    // star feathers and the portal home.
    state.questIndex = 5;
    state.questStage = 'doing';
    state.beaconsLit = new Set(['beacon-meadow', 'beacon-lake', 'beacon-dune']);
    state.coins = 260;
    state.shardsFound = 21;
    world.shards.forEach((s) => { s.taken = true; });
    state.vistasFound = new Set(VISTAS.slice(0, 8).map((v) => v.name));
    state.curiosFound = new Set(CURIOS.slice(0, 7).map((c) => c.id));
    state.placesFound = new Set(['place-hollow', 'place-falls', 'place-isle', 'place-watchtower']);
    state.achievements = new Set(['first-scatter', 'moss-menace', 'secret-keeper', 'off-the-map', 'cloud-court']);
    state.spritesScattered = 16;
    state.townsVisited = new Set(['emberbrook', 'pinewatch', 'lakeport', 'dunehaven', 'frostmere']);
    state.valePos = { x: 2050, y: 2840 };
    state.realm = 'heaven';
    state.realmCollectibles = new Set(['feather-4']);
    player.x = 1300;
    player.y = 1010;
    player.facing = 1;
    state.clockHours = 6.4;
    view.zoom = 0.58;
    view.camX = 1300;
    view.camY = 780;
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
  state.mapOpen = false;
  check('quest-route', Boolean(state.questTarget));
  // Combat: swing at a sprite until it scatters and drops a reward.
  const sprite = state.sprites[0];
  Object.assign(sprite, { x: state.player.x + 70, y: state.player.y, hp: 3, maxHp: 3, golden: false, dispersed: false });
  const scatteredBefore = state.spritesScattered;
  for (let hit = 0; hit < 3; hit++) {
    sprite.x = state.player.x + 70;
    sprite.y = state.player.y;
    sprite.knockX = 0;
    sprite.knockY = 0;
    state.player.swingCooldown = 0;
    swingLantern(0);
  }
  check('sprite-scatters', sprite.dispersed && state.spritesScattered === scatteredBefore + 1);
  check('sprite-drops', state.drops.length > 0);
  check('achievement-first-scatter', state.achievements.has('first-scatter'));
  // Golden sprite: tougher, richer, its own hidden achievement.
  const golden = state.sprites[1];
  Object.assign(golden, { x: state.player.x + 70, y: state.player.y, hp: 1, maxHp: 5, golden: true, dispersed: false });
  state.player.swingCooldown = 0;
  swingLantern(0);
  check('golden-scatters', golden.dispersed && state.achievements.has('golden-touch'));
  // Hidden curio pickup and hidden place discovery.
  const curio = CURIOS[0];
  state.player.x = curio.x;
  state.player.y = curio.y;
  updateSecrets(0.016);
  check('curio-found', state.curiosFound.has(curio.id) && state.achievements.has('secret-keeper'));
  const hollow = SECRET_PLACES[0];
  state.player.x = hollow.x;
  state.player.y = hollow.y;
  updateSecrets(0.016);
  check('place-discovered', state.placesFound.has(hollow.id) && state.achievements.has('off-the-map'));
  // Gated place stays hidden by day, reveals at night.
  const tower = SECRET_PLACES.find((p) => p.id === 'place-watchtower');
  state.player.x = tower.x;
  state.player.y = tower.y;
  state.daylight = 1;
  updateSecrets(0.016);
  const gatedByDay = !state.placesFound.has(tower.id);
  state.daylight = 0;
  updateSecrets(0.016);
  check('gated-place', gatedByDay && state.placesFound.has(tower.id));
  // Journal renders with hidden achievements as ???.
  state.journalOpen = true;
  drawHud(ctx, state, world, view);
  check('journal-renders', state.journalOpen);
  state.journalOpen = false;
  // Old saves (no secrets fields) still load.
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    player: { x: 1200, y: 3600, hearts: 4 }, cart: { x: 1015, y: 3650 }, coins: 10,
    shards: [], vistas: [], towns: ['emberbrook'], beacons: [], questIndex: 0,
    questStage: 'doing', questProgress: 0, checkpointIndex: 0, clockHours: 10, finished: false,
  }));
  loadSave();
  check('old-save-loads', state.curiosFound.size === 0 && state.player.hearts === 4 && state.realm === 'vale');
  // Heaven: all beacons + dawn + tower opens the stair; enter, gather, leave.
  state.beaconsLit = new Set(['beacon-meadow', 'beacon-lake', 'beacon-dune']);
  state.clockHours = 6.4;
  state.player.x = 2050;
  state.player.y = 2840;
  portalConditions();
  check('heaven-portal-opens', state.heavenPortal);
  state.clockHours = 12;
  portalConditions();
  check('heaven-portal-needs-dawn', !state.heavenPortal);
  state.clockHours = 6.4;
  interact();
  check('heaven-entered', state.realm === 'heaven' && state.achievements.has('cloud-court'));
  const feather = REALMS.heaven.collectibles[0];
  state.player.x = feather.x;
  state.player.y = feather.y;
  updateSecrets(0.016);
  check('feather-gathered', state.realmCollectibles.has(feather.id));
  drawWorld(ctx, state, world, view);
  drawHud(ctx, state, world, view);
  state.player.x = REALMS.heaven.portal.x;
  state.player.y = REALMS.heaven.portal.y;
  interact();
  check('heaven-exit', state.realm === 'vale' && Math.hypot(state.player.x - 2050, state.player.y - 2840) < 4);
  // Hell: deep night + hollow + three curios cracks the earth.
  state.placesFound.add('place-hollow');
  state.curiosFound = new Set(CURIOS.slice(0, 3).map((c) => c.id));
  state.clockHours = 23;
  state.player.x = 880;
  state.player.y = 2150;
  portalConditions();
  check('hell-portal-opens', state.hellPortal);
  state.curiosFound = new Set(CURIOS.slice(0, 2).map((c) => c.id));
  portalConditions();
  check('hell-portal-needs-curios', !state.hellPortal);
  state.curiosFound = new Set(CURIOS.slice(0, 3).map((c) => c.id));
  interact();
  check('hell-entered', state.realm === 'hell' && state.achievements.has('ember-abyss'));
  const emberHeart = REALMS.hell.collectibles[0];
  state.player.x = emberHeart.x;
  state.player.y = emberHeart.y;
  updateSecrets(0.016);
  check('ember-heart-gathered', state.realmCollectibles.has(emberHeart.id));
  const emberSprite = state.emberSprites[0];
  Object.assign(emberSprite, { x: state.player.x + 70, y: state.player.y, hp: 1, dispersed: false });
  state.player.swingCooldown = 0;
  swingLantern(0);
  check('ember-sprite-scatters', emberSprite.dispersed);
  drawWorld(ctx, state, world, view);
  drawHud(ctx, state, world, view);
  state.player.x = REALMS.hell.portal.x;
  state.player.y = REALMS.hell.portal.y;
  interact();
  check('hell-exit', state.realm === 'vale');
  // Every place has its own music.
  // Every shard stands on dry land in a clearing a player can walk into.
  check('shards-reachable', world.shards.every((s) => !isWater(s.x, s.y)
    && world.colliders.every((c) => Math.hypot(c.x - s.x, c.y - s.y) > 120)));
  // Bridges carry the road over water; beside them the water still blocks.
  check('bridges-walkable', BRIDGES.every((b) => !isWater(b.x, b.y)
    && isWater(b.x - Math.sin(b.angle) * 150, b.y + Math.cos(b.angle) * 150)));
  // Every sampled point on every road is walkable ground, causeways
  // included — a drawn road never hides an air wall.
  check('roads-walkable', ROADS.every((road) => road.every(([x, y], i) => {
    if (i === 0) return !isWater(x, y);
    const [ax, ay] = road[i - 1];
    for (let s = 0; s <= 20; s++) {
      if (isWater(ax + (x - ax) * s / 20, ay + (y - ay) * s / 20)) return false;
    }
    return true;
  })));
  // Full playthrough: all six chapters, talking, gathering, lighting,
  // checkpointing and town-visiting exactly as a player would.
  state.questIndex = -1;
  state.questStage = 'talk-giver';
  state.questProgress = 0;
  state.checkpointIndex = 0;
  state.beaconsLit = new Set();
  state.townsVisited = new Set();
  state.shardsFound = 0;
  state.finished = false;
  state.realm = 'vale';
  world.shards.forEach((s) => { s.taken = false; });
  const go = (x, y) => { state.player.x = x; state.player.y = y; updatePickupsAndPlaces(); };
  const talk = (id) => {
    const npc = state.npcs.find((p) => p.id === id);
    go(npc.x, npc.y);
    interact();
    if (state.dialogue) interact();
  };
  talk('mira');
  talk('sella');
  check('qa-chapter1', state.questIndex === 1);
  talk('sella');
  world.shards.slice(0, 5).forEach((s) => go(s.x, s.y));
  talk('sella');
  check('qa-chapter2', state.questIndex === 2 && state.shardsFound >= 5);
  talk('noor');
  BEACONS.forEach((b) => { go(b.x, b.y); interact(); });
  talk('noor');
  check('qa-chapter3', state.questIndex === 3 && state.beaconsLit.size === 3);
  talk('zahra');
  CHECKPOINTS.forEach((c) => go(c.x, c.y));
  talk('frost');
  check('qa-chapter4', state.questIndex === 4);
  talk('frost');
  TOWNS.forEach((t) => go(t.x, t.y));
  talk('frost');
  check('qa-chapter5', state.questIndex === 5 && state.townsVisited.size === 5);
  talk('mira');
  talk('mira');
  check('qa-festival', state.finished === true);
  // Edges of the world block instead of letting the hero leave.
  check('qa-world-edge', collides(30, 2400, 17) && collides(3200, 30, 17)
    && collides(WORLD.width - 30, 2400, 17) && collides(3200, WORLD.height - 30, 17));
  // Save and reload round-trips progress.
  saveGame();
  const coinsBefore = state.coins;
  state.coins = 0;
  loadSave();
  check('qa-save-load', state.coins === coinsBefore && state.finished === true);
  // Monkey walk: thousands of random steps from spawn must never end in
  // water, outside the world, or inside a collider.
  let fuzzOk = true;
  let fx = 1150;
  let fy = 3550;
  let seed = 12345;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 6000; i++) {
    const angle = rand() * Math.PI * 2;
    const nx = fx + Math.cos(angle) * 34;
    const ny = fy + Math.sin(angle) * 34;
    if (!collides(nx, fy, 17)) fx = nx;
    if (!collides(fx, ny, 17)) fy = ny;
    if (isWater(fx, fy) || fx < 70 || fy < 70 || fx > WORLD.width - 70 || fy > WORLD.height - 70) {
      fuzzOk = false;
      break;
    }
  }
  check('qa-fuzz-walk', fuzzOk);
  // No two houses overlap: towns have lanes, not stacks.
  check('qa-houses-spaced', world.houses.every((a, i) => world.houses.every((b, j) => i >= j
    || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 20
    || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 + 20)));
  check('music-modes', ValeAudio.modeFor('vale', 1) === 'vale-day'
    && ValeAudio.modeFor('vale', 0) === 'vale-night'
    && ValeAudio.modeFor('heaven', 0) === 'heaven'
    && ValeAudio.modeFor('hell', 1) === 'hell');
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
    document.getElementById('toast').hidden = true;
    if (state.shotName === 'combat') {
      // Hold the staged moment: swing mid-arc, sprites pinned, no bumps.
      state.player.swingTimer = 0.15;
      state.player.swingAngle = 0.15;
      state.player.hurtCooldown = 999;
      const [first, second, third] = state.sprites;
      Object.assign(first, { x: 1830, y: 2040, knockX: 0, knockY: 0 });
      Object.assign(second, { x: 1870, y: 2130, knockX: 0, knockY: 0 });
      Object.assign(third, { x: 1605, y: 2145, knockX: 0, knockY: 0 });
    }
  }
};

window.__lanternVale = { state, world, view, startGame, interact, toggleCart, swingLantern, updateSecrets };
refreshQuestGuidance();
requestAnimationFrame(frame);

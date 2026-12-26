// Lantern Vale — the quest road. Six chapters string the five towns,
// three beacons and the checkpoint road into one journey. This module
// decides where the dotted route leads and when a chapter is complete;
// main.js owns talking to people and handing out rewards.

import { QUESTS, BEACONS, CHECKPOINTS, TOWNS, PEOPLE, personHome } from './world-data.js';

export function questGiverPerson(quest) {
  return PEOPLE.find((person) => person.id === quest.giver);
}

export function nearestOf(points, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const point of points) {
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < bestDistance) {
      best = point;
      bestDistance = distance;
    }
  }
  return best;
}

// Where should the route lead right now, and what should the tracker say?
export function questGuidance(state, world) {
  if (state.questIndex < 0) {
    const mira = personHome(questGiverPerson(QUESTS[0]));
    return {
      quest: QUESTS[0],
      brief: 'Talk to Mira the Postkeeper in Emberbrook to begin the lantern road.',
      target: { ...mira, label: 'Mira in Emberbrook' },
      kind: 'talk',
    };
  }
  if (state.questIndex >= QUESTS.length) {
    return { quest: null, brief: '', target: null, kind: 'done' };
  }
  const quest = QUESTS[state.questIndex];
  const giver = questGiverPerson(quest);
  const giverHome = personHome(giver);

  if (state.questStage === 'talk-giver') {
    return {
      quest,
      brief: `Talk to ${giver.name}.`,
      target: { ...giverHome, label: giver.name },
      kind: 'talk',
    };
  }
  if (state.questStage === 'talk-target') {
    return {
      quest,
      brief: `${quest.brief} (Done — report back!)`,
      target: quest.kind === 'deliver' || quest.kind === 'checkpoints' || quest.kind === 'towns'
        ? { ...quest.target }
        : { ...giverHome, label: giver.name },
      kind: 'talk',
    };
  }
  // Stage "doing": the objective itself is the destination.
  if (quest.kind === 'gather') {
    const shard = nearestOf(world.shards.filter((s) => !s.taken), state.player.x, state.player.y);
    return {
      quest,
      brief: `${quest.brief} (${state.questProgress}/${quest.need} glowshards)`,
      target: shard ? { x: shard.x, y: shard.y, label: 'Nearest glowshard' } : { ...quest.target },
      kind: 'gather',
    };
  }
  if (quest.kind === 'beacons') {
    const beacon = nearestOf(BEACONS.filter((b) => !state.beaconsLit.has(b.id)), state.player.x, state.player.y);
    return {
      quest,
      brief: `${quest.brief} (${state.questProgress}/${quest.need} lit)`,
      target: beacon ? { x: beacon.x, y: beacon.y, label: beacon.name } : { ...quest.target },
      kind: 'beacons',
    };
  }
  if (quest.kind === 'checkpoints') {
    const point = CHECKPOINTS[state.checkpointIndex];
    return {
      quest,
      brief: `${quest.brief} (${state.checkpointIndex}/${quest.need} checkpoints)`,
      target: point
        ? { x: point.x, y: point.y, label: `Checkpoint ${state.checkpointIndex + 1}` }
        : { ...quest.target },
      kind: 'checkpoints',
    };
  }
  if (quest.kind === 'towns') {
    const town = nearestOf(TOWNS.filter((t) => !state.townsVisited.has(t.id)), state.player.x, state.player.y);
    return {
      quest,
      brief: `${quest.brief} (${state.townsVisited.size}/${quest.need} towns)`,
      target: town ? { x: town.x, y: town.y, label: town.name } : { ...quest.target },
      kind: 'towns',
    };
  }
  return { quest, brief: quest.brief, target: { ...quest.target }, kind: quest.kind };
}

// Has the "doing" stage just been satisfied? Returns true once, when the
// chapter flips to reporting back.
export function checkQuestProgress(state) {
  if (state.questStage !== 'doing' || state.questIndex < 0) return false;
  const quest = QUESTS[state.questIndex];
  if (!quest || !quest.need) return false;
  const progress = quest.kind === 'towns' ? state.townsVisited.size
    : quest.kind === 'checkpoints' ? state.checkpointIndex
    : state.questProgress;
  if (progress >= quest.need) {
    state.questStage = 'talk-target';
    return true;
  }
  return false;
}

// Which person carries a marker right now: ! to start, ? to hand in.
export function markerForPerson(state, personId) {
  const guidanceQuest = state.questIndex < 0 ? QUESTS[0] : QUESTS[state.questIndex];
  if (!guidanceQuest) return null;
  if (state.questIndex < 0) return personId === 'mira' ? '!' : null;
  if (state.questStage === 'talk-giver' && guidanceQuest.giver === personId) return '!';
  if (state.questStage === 'talk-target') {
    if (guidanceQuest.kind === 'deliver' || guidanceQuest.kind === 'checkpoints' || guidanceQuest.kind === 'towns') {
      // Hand-in people are named by the target label's first word.
      return guidanceQuest.target.label.startsWith(personFirstName(personId)) ? '?' : null;
    }
    return guidanceQuest.giver === personId ? '?' : null;
  }
  if (state.questStage === 'doing' && guidanceQuest.kind === 'deliver') {
    return guidanceQuest.target.label.startsWith(personFirstName(personId)) ? '?' : null;
  }
  return null;
}

function personFirstName(personId) {
  const person = PEOPLE.find((p) => p.id === personId);
  if (!person) return '';
  return person.name.replace(/^(Elder|Mira|Sella|Noor|Zahra).*/, (m) => m).split(' ')[0];
}

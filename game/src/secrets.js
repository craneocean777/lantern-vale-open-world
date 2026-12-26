// Lantern Vale — the things the map does not tell you. Twelve curios are
// hidden off the lantern road (no marker anywhere; they only glimmer and
// chime when you wander close), six places wait to be discovered rather
// than visited, and a journal of achievements rewards the detours —
// including a few that stay "???" until the moment they happen.

export const CURIOS = [
  { id: 'curio-kite', name: 'Ember Kite', icon: '🪁', x: 420, y: 4320,
    clue: 'Something red flutters in the far south-west meadow.' },
  { id: 'curio-bell', name: 'Windmill Bell', icon: '🔔', x: 648, y: 2888,
    clue: 'Behind the Old Windmill, something rings when the sails turn.' },
  { id: 'curio-antler', name: 'Pine Antler', icon: '🦌', x: 560, y: 620,
    clue: 'The north-west pines keep what the deer leave behind.' },
  { id: 'curio-bottle', name: 'Message Bottle', icon: '🍾', x: 2780, y: 2520,
    clue: 'The lake shore south-west of the lighthouse washes up stories.' },
  { id: 'curio-compass', name: 'Brass Compass', icon: '🧭', x: 3980, y: 500,
    clue: 'An astronomer dropped something behind the observatory dome.' },
  { id: 'curio-prism', name: 'Spire Prism', icon: '🔷', x: 5740, y: 1860,
    clue: 'At the Crystal Spire\u2019s foot, the snow sparkles twice.' },
  { id: 'curio-flask', name: 'Dune Flask', icon: '🏺', x: 5880, y: 3320,
    clue: 'Deep in the eastern dunes, a traveller buried a drink.' },
  { id: 'curio-mask', name: 'Sun Mask', icon: '🎭', x: 6080, y: 4420,
    clue: 'The south-east corner of the world faces the sunrise.' },
  { id: 'curio-egg', name: 'Frost Egg', icon: '🥚', x: 6080, y: 470,
    clue: 'Something smooth and cold rests in the far north-east snow.' },
  { id: 'curio-pearl', name: 'Falls Pearl', icon: '🦪', x: 2240, y: 700,
    clue: 'West of Veil Falls, the mist keeps a pearl.' },
  { id: 'curio-seed', name: 'Grandmother Seed', icon: '🌰', x: 1780, y: 1620,
    clue: 'Under the Grandmother Tree\u2019s roots, a seed dreams of height.' },
  { id: 'curio-key', name: 'Causeway Key', icon: '🗝️', x: 2480, y: 4180,
    clue: 'South of the causeway, the meadow hides a key to nothing.' },
];

// Hidden places: never on the map, never on the quest route. `gate` names
// the condition under which the place can be discovered at all.
export const SECRET_PLACES = [
  { id: 'place-hollow', name: 'Whispering Hollow', kind: 'cave', x: 880, y: 2150,
    blurb: 'A cave mouth in the western pines, breathing cool air.' },
  { id: 'place-falls', name: 'Behind Veil Falls', kind: 'falls-path', x: 2350, y: 585,
    blurb: 'A dry ledge behind the waterfall, loud with mist.' },
  { id: 'place-isle', name: 'Mirror Lake Isle', kind: 'isle', x: 3550, y: 2150,
    blurb: 'One tree, one stone, and the whole lake holding its breath.' },
  { id: 'place-spring', name: 'Frostmere Hot Spring', kind: 'spring', x: 4720, y: 560,
    blurb: 'Steam rises off turquoise water in the middle of the snow.' },
  { id: 'place-shrine', name: 'Buried Sun Shrine', kind: 'shrine', x: 5620, y: 4180,
    blurb: 'Pillars the dunes tried to swallow. Its door wakes with the Dune Beacon.',
    gate: 'dune-beacon' },
  { id: 'place-watchtower', name: 'Abandoned Watchtower', kind: 'watchtower', x: 2950, y: 3520,
    blurb: 'A leaning tower that only shows its lantern after dark.',
    gate: 'night' },
];

// Achievements. Hidden ones show only a clue in the journal until earned.
export const ACHIEVEMENTS = [
  { id: 'first-scatter', name: 'First Scatter', icon: '🏮',
    text: 'Scatter your first moss sprite with the lantern.' },
  { id: 'moss-menace', name: 'Moss Menace', icon: '🌿',
    text: 'Scatter 10 moss sprites.' },
  { id: 'golden-touch', name: 'Golden Touch', icon: '✨', hidden: true,
    clue: 'One sprite in a hundred is not green. Be ready when it hops by.',
    text: 'Scatter the rare golden moss sprite.' },
  { id: 'secret-keeper', name: 'Secret Keeper', icon: '🤫',
    text: 'Find your first hidden curio.' },
  { id: 'curio-cabinet', name: 'Curio Cabinet', icon: '🗄️', hidden: true,
    clue: 'Twelve curios, none of them on any map.',
    text: 'Find all 12 hidden curios.' },
  { id: 'off-the-map', name: 'Off the Map', icon: '🧭',
    text: 'Discover your first hidden place.' },
  { id: 'cartographer', name: 'Vale Cartographer', icon: '🗺️', hidden: true,
    clue: 'Six places the map refuses to name.',
    text: 'Discover all 6 hidden places.' },
  { id: 'shardlight', name: 'Shardlight', icon: '✦',
    text: 'Gather all 30 glowshards.' },
  { id: 'postcard-album', name: 'Postcard Album', icon: '▣',
    text: 'Collect all 12 vista postcards.' },
  { id: 'night-owl', name: 'Night Owl of Frostmere', icon: '🦉', hidden: true,
    clue: 'Some towns are different after dark. The coldest one, say.',
    text: 'Reach Frostmere at night.' },
  { id: 'long-haul', name: 'The Long Haul', icon: '🛺',
    text: 'Drive the lantern cart a long, long way (600 m).' },
  { id: 'festival', name: 'Festival of Lanterns', icon: '🎆',
    text: 'Finish the six-chapter quest road.' },
  { id: 'cloud-court', name: 'Guest of the Cloud Court', icon: '☁️', hidden: true,
    clue: 'Light every beacon, then stand at the vale\u2019s highest lantern as dawn breaks.',
    text: 'Ascend to the Cloud Court above the vale.' },
  { id: 'ember-abyss', name: 'Walker of the Ember Abyss', icon: '🌋', hidden: true,
    clue: 'Carry secrets into the whispering dark, deep in the night, and the ground may answer.',
    text: 'Descend into the Ember Abyss below the vale.' },
];

export function achievementById(id) {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

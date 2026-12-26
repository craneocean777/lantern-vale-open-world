// Lantern Vale — the valley on paper: its size, towns, roads, landmarks,
// people and the quest road that strings them together. Pure data, no logic,
// so the map, the renderer and the quest system all read the same truth.

export const WORLD = { width: 6400, height: 4800 };

// Five towns, one per biome. `hue` colours roofs and map pins.
export const TOWNS = [
  { id: 'emberbrook', name: 'Emberbrook', x: 1150, y: 3550, biome: 'Ember Meadow', hue: '#c65b3a', roof: '#a8432a' },
  { id: 'pinewatch', name: 'Pinewatch', x: 1250, y: 1050, biome: 'Pinewood Reach', hue: '#3e7a4e', roof: '#2e5c3a' },
  { id: 'lakeport', name: 'Lakeport', x: 3350, y: 2750, biome: 'Mirror Lake', hue: '#3a7ca5', roof: '#2c5f80' },
  { id: 'dunehaven', name: 'Dunehaven', x: 5200, y: 3700, biome: 'Amber Dunes', hue: '#c98f2e', roof: '#a8741f' },
  { id: 'frostmere', name: 'Frostmere', x: 5250, y: 950, biome: 'Frostmere Snowfield', hue: '#7d9fc4', roof: '#5d7fa5' },
];

// The lantern road network. Each road is a polyline of waypoints; the same
// points draw the dirt track in the world and the route line on the map.
export const ROADS = [
  // Emberbrook -> Pinewatch (west road, through the meadow into the pines)
  [[1150, 3550], [1080, 3050], [980, 2550], [1050, 2050], [1150, 1550], [1250, 1050]],
  // Emberbrook -> Lakeport (the long east meadow road)
  [[1150, 3550], [1700, 3450], [2250, 3300], [2750, 3100], [3100, 2920], [3350, 2750]],
  // Pinewatch -> Frostmere (north road over the snow pass)
  [[1250, 1050], [1900, 900], [2600, 780], [3350, 820], [4100, 880], [4750, 920], [5250, 950]],
  // Lakeport -> Frostmere (lakeside climb)
  [[3350, 2750], [3650, 2250], [4050, 1800], [4550, 1400], [4950, 1150], [5250, 950]],
  // Lakeport -> Dunehaven (south shore into the dunes)
  [[3350, 2750], [3800, 3050], [4300, 3350], [4800, 3580], [5200, 3700]],
  // Emberbrook -> Dunehaven (the southern causeway)
  [[1150, 3550], [1900, 3850], [2750, 4000], [3600, 3980], [4450, 3880], [5200, 3700]],
  // Pinewatch -> Lakeport (forest cut, crosses the river at the stone bridge)
  [[1250, 1050], [1750, 1450], [2250, 1900], [2700, 2320], [3050, 2580], [3350, 2750]],
];

// Landmarks you can see from far off and steer by. `kind` picks the drawing.
export const LANDMARKS = [
  { id: 'tower', name: 'Sky Lantern Tower', kind: 'tower', x: 2050, y: 2750 },
  { id: 'windmill', name: 'Old Windmill', kind: 'windmill', x: 720, y: 2980 },
  { id: 'greattree', name: 'The Grandmother Tree', kind: 'greattree', x: 1650, y: 1750 },
  { id: 'arch', name: 'Sun Arch', kind: 'arch', x: 4600, y: 3050 },
  { id: 'spire', name: 'Crystal Spire', kind: 'spire', x: 5650, y: 1750 },
  { id: 'observatory', name: 'Star Observatory', kind: 'observatory', x: 3900, y: 620 },
  { id: 'stonecircle', name: 'Stone Circle of Bells', kind: 'stonecircle', x: 2650, y: 1250 },
  { id: 'lighthouse', name: 'Lake Lighthouse', kind: 'lighthouse', x: 3020, y: 2050 },
  { id: 'falls', name: 'Veil Falls', kind: 'falls', x: 2350, y: 620 },
];

// Beacons lit during the quest road; each starts dark.
export const BEACONS = [
  { id: 'beacon-meadow', name: 'Meadow Beacon', x: 1980, y: 2620 },
  { id: 'beacon-lake', name: 'Lake Beacon', x: 3120, y: 1960 },
  { id: 'beacon-dune', name: 'Dune Beacon', x: 4680, y: 2960 },
];

// People. Quest givers carry a chapter number; everyone else has small talk
// that hints at places worth the detour.
export const PEOPLE = [
  { id: 'mira', name: 'Mira the Postkeeper', town: 'emberbrook', dx: 60, dy: -40, colour: '#e2725b', quest: 0,
    lines: ['The lantern road is dark in three places, traveller. Help me relight the vale?'] },
  { id: 'tobin', name: 'Tobin', town: 'emberbrook', dx: -190, dy: 120, colour: '#5b8e7d',
    lines: ['The cart by the inn is yours to borrow. Press F beside it — roads are fast, grass is slow.'] },
  { id: 'wren', name: 'Wren', town: 'emberbrook', dx: 210, dy: 150, colour: '#f2c14e',
    lines: ['Glowshards hide off the road. Thirty of them, if your boots are brave.'] },
  { id: 'sella', name: 'Sella of Pinewatch', town: 'pinewatch', dx: 40, dy: 30, colour: '#4e7a51', quest: 1,
    lines: ['You came up the west road! The pines have been dropping glowshards like sparks.'] },
  { id: 'bram', name: 'Bram', town: 'pinewatch', dx: -220, dy: -90, colour: '#7a5c3e',
    lines: ['Grandmother Tree stands south-east of here. And west, a hollow whispers in the pines. Old folk say: carry secrets there deep in the night, and the ground itself answers.'] },
  { id: 'noor', name: 'Noor the Ferryman', town: 'lakeport', dx: -60, dy: 60, colour: '#3a7ca5', quest: 2,
    lines: ['Three beacons, three dark stretches of road. Light them and the whole vale can travel by night.'] },
  { id: 'pip', name: 'Pip', town: 'lakeport', dx: 230, dy: -120, colour: '#e28bb0',
    lines: ['The lighthouse keeper collects vista postcards. Twelve views, twelve cards, all off the beaten track.'] },
  { id: 'zahra', name: 'Zahra of the Dunes', town: 'dunehaven', dx: 30, dy: -30, colour: '#c98f2e', quest: 3,
    lines: ['Race the checkpoint road to Frostmere and back? The cart sings on the causeway.'] },
  { id: 'omer', name: 'Omer', town: 'dunehaven', dx: -240, dy: 110, colour: '#a8741f',
    lines: ['Sun Arch frames the sunset if you stand just so. Best view in the Amber Dunes.'] },
  { id: 'frost', name: 'Elder Frost', town: 'frostmere', dx: 0, dy: 40, colour: '#7d9fc4', quest: 4,
    lines: ['The Crystal Spire hums when the aurora comes. Bring me word of every town and we shall feast.'] },
  { id: 'lumi', name: 'Lumi', town: 'frostmere', dx: 220, dy: 130, colour: '#b8d4ea',
    lines: ['Snow slows your boots but the cart ploughs through. They say when every beacon burns, dawn at the Sky Lantern Tower shows a stair that is not on any map.'] },
];

// The six-chapter quest road. `target` is where the dotted route leads;
// `need` counts pickups, beacons or checkpoints for the gathering chapters.
export const QUESTS = [
  { title: 'Chapter 1 · The Postkeeper\u2019s Parcel',
    brief: 'Take Mira\u2019s parcel north to Sella in Pinewatch.',
    giver: 'mira', target: { x: 1250, y: 1050, label: 'Sella in Pinewatch' }, kind: 'deliver',
    reward: 20, done: 'Sella: "Emberbrook still writes! Tell Mira the pines send their love."' },
  { title: 'Chapter 2 · Sparks in the Pines',
    brief: 'Gather 5 glowshards anywhere in the vale, then return to Sella.',
    giver: 'sella', target: { x: 1250, y: 1050, label: 'Sella in Pinewatch' }, kind: 'gather', need: 5,
    reward: 30, done: 'Sella: "Five sparks. The road east to Lakeport is open — Noor is waiting."' },
  { title: 'Chapter 3 · Three Dark Roads',
    brief: 'Light the Meadow, Lake and Dune beacons (press E beside each), then report to Noor in Lakeport.',
    giver: 'noor', target: { x: 3350, y: 2750, label: 'Noor in Lakeport' }, kind: 'beacons', need: 3,
    reward: 45, done: 'Noor: "Look — the whole valley glows. Zahra in Dunehaven has a challenge for you."' },
  { title: 'Chapter 4 · The Checkpoint Road',
    brief: 'Drive or run through the 4 golden checkpoints on the road to Frostmere, then find Elder Frost.',
    giver: 'zahra', target: { x: 5250, y: 950, label: 'Elder Frost in Frostmere' }, kind: 'checkpoints', need: 4,
    reward: 55, done: 'Elder Frost: "Fast as meltwater. One last errand, and the vale is yours."' },
  { title: 'Chapter 5 · Word of Every Town',
    brief: 'Visit all five towns, then return to Elder Frost in Frostmere.',
    giver: 'frost', target: { x: 5250, y: 950, label: 'Elder Frost in Frostmere' }, kind: 'towns', need: 5,
    reward: 70, done: 'Elder Frost: "Every town, one road, one traveller. The festival lanterns are yours to light."' },
  { title: 'Chapter 6 · Festival of Lanterns',
    brief: 'Return to Mira in Emberbrook and light the festival lanterns.',
    giver: 'mira', target: { x: 1150, y: 3550, label: 'Mira in Emberbrook' }, kind: 'deliver',
    reward: 100, done: 'Mira: "The vale has never shone like this. Lantern Vale is yours, explorer — every shard and vista still waits."' },
];

// Golden checkpoints for chapter 4, laid along the Lakeport–Frostmere road.
export const CHECKPOINTS = [
  { x: 3650, y: 2250 }, { x: 4050, y: 1800 }, { x: 4550, y: 1400 }, { x: 4950, y: 1150 },
];

// Vista postcards: stand at the view, press E, keep the card.
export const VISTAS = [
  { name: 'Windmill over Ember Meadow', x: 720, y: 3060 },
  { name: 'Grandmother Tree Canopy', x: 1650, y: 1840 },
  { name: 'Veil Falls Mist', x: 2350, y: 720 },
  { name: 'Stone Circle Bells', x: 2650, y: 1340 },
  { name: 'Sky Lantern Tower Top', x: 2050, y: 2840 },
  { name: 'Lighthouse over Mirror Lake', x: 2780, y: 2140 },
  { name: 'Observatory Starfield', x: 3900, y: 720 },
  { name: 'Sun Arch at Dusk', x: 4600, y: 3140 },
  { name: 'Crystal Spire Aurora', x: 5650, y: 1840 },
  { name: 'Dune Sea from Dunehaven', x: 5450, y: 3950 },
  { name: 'Frostmere Rooftops', x: 5250, y: 820 },
  { name: 'The Whole Lantern Road', x: 3350, y: 2620 },
];

export function townById(id) {
  return TOWNS.find((town) => town.id === id);
}

export function personHome(person) {
  const town = townById(person.town);
  return { x: town.x + person.dx, y: town.y + person.dy };
}

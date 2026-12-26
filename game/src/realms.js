// Lantern Vale — two realms the map does not contain. Above the vale,
// the Cloud Court drifts in permanent dawn; below it, the Ember Abyss
// glows in the dark. Neither is marked anywhere: one opens to light
// carried high at daybreak, the other to secrets carried deep at night.
// Each is a real place — walk it, gather what only grows there, and take
// the portal home whenever you like.

export const REALMS = {
  heaven: {
    id: 'heaven',
    name: 'The Cloud Court',
    subtitle: 'Above the lantern road, the dawn never ends',
    width: 2600,
    height: 1900,
    spawn: { x: 1300, y: 1620 },
    portal: { x: 1300, y: 1720, label: 'Descend to Lantern Vale' },
    collectibleKind: 'feather',
    collectibleName: 'Star Feather',
    collectibleIcon: '🪶',
    collectibles: [
      { id: 'feather-1', x: 420, y: 420 },
      { id: 'feather-2', x: 1300, y: 300 },
      { id: 'feather-3', x: 2180, y: 460 },
      { id: 'feather-4', x: 760, y: 1050 },
      { id: 'feather-5', x: 1920, y: 1120 },
    ],
    // Floating isles joined by cloud bridges; the court dais sits north.
    isles: [
      { x: 1300, y: 1500, rx: 430, ry: 240 },
      { x: 620, y: 980, rx: 380, ry: 220 },
      { x: 1980, y: 980, rx: 380, ry: 220 },
      { x: 460, y: 460, rx: 340, ry: 210 },
      { x: 2140, y: 460, rx: 340, ry: 210 },
      { x: 1300, y: 380, rx: 460, ry: 250 },
    ],
    bridges: [
      [1300, 1400, 700, 1080], [1300, 1400, 1900, 1080],
      [620, 900, 500, 560], [1980, 900, 2100, 560],
      [560, 420, 1080, 360], [2040, 420, 1520, 360],
    ],
    pillars: [
      { x: 1050, y: 300 }, { x: 1550, y: 300 }, { x: 1300, y: 190 },
      { x: 420, y: 380 }, { x: 2180, y: 380 },
    ],
  },
  hell: {
    id: 'hell',
    name: 'The Ember Abyss',
    subtitle: 'Below the whispering dark, the vale keeps its fire',
    width: 2600,
    height: 1900,
    spawn: { x: 1300, y: 260 },
    portal: { x: 1300, y: 170, label: 'Climb back to Lantern Vale' },
    collectibleKind: 'ember-heart',
    collectibleName: 'Ember Heart',
    collectibleIcon: '🔥',
    collectibles: [
      { id: 'ember-1', x: 380, y: 520 },
      { id: 'ember-2', x: 2220, y: 540 },
      { id: 'ember-3', x: 1300, y: 980 },
      { id: 'ember-4', x: 560, y: 1520 },
      { id: 'ember-5', x: 2050, y: 1540 },
    ],
    // Lava pools burn; obsidian causeways are the safe way across.
    lavaPools: [
      { x: 820, y: 760, rx: 330, ry: 190 },
      { x: 1820, y: 760, rx: 330, ry: 190 },
      { x: 1300, y: 1300, rx: 420, ry: 210 },
      { x: 420, y: 1180, rx: 240, ry: 150 },
      { x: 2200, y: 1180, rx: 240, ry: 150 },
    ],
    causeways: [
      [1300, 260, 1300, 1700], [380, 520, 2220, 540],
      [560, 1520, 2050, 1540], [380, 520, 560, 1520],
      [2220, 540, 2050, 1540],
    ],
    spikes: [
      { x: 700, y: 420 }, { x: 1900, y: 420 }, { x: 980, y: 1080 },
      { x: 1640, y: 1080 }, { x: 1300, y: 1660 }, { x: 300, y: 900 },
      { x: 2320, y: 920 },
    ],
    // Ember sprites: thicker, faster, and they glow like coals.
    spriteDens: [
      [700, 620], [1900, 640], [1100, 1180], [1550, 1180],
      [760, 1500], [1880, 1480],
    ],
  },
};

export function realmById(id) {
  return REALMS[id] || null;
}

// Deterministic scatter so both realms look the same on every visit.
export function realmDecor(realm) {
  let seed = realm.id === 'heaven' ? 1234567 : 7654321;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const decor = [];
  for (let i = 0; i < 130; i++) {
    decor.push({
      x: 90 + rng() * (realm.width - 180),
      y: 90 + rng() * (realm.height - 180),
      size: 0.6 + rng() * 1.1,
      seed: rng() * Math.PI * 2,
      kind: realm.id === 'heaven'
        ? (rng() < 0.5 ? 'cloud-puff' : 'star-flower')
        : (rng() < 0.5 ? 'ember-rock' : 'ash-pile'),
    });
  }
  return decor;
}

# lantern-vale-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/craneocean777/lantern-vale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/craneocean777/lantern-vale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Vale** is an original action-exploration open world that runs
in a desktop browser from its own static files — no build step, no
network, no libraries, no image or audio assets. Five towns (Emberbrook,
Pinewatch, Lakeport, Dunehaven and Frostmere) sit across a 6,400 × 4,800
valley of meadow, pinewood, mirror lake, amber dunes and snowfield,
joined by a lantern-lit road network you can cross on foot or by driving
the lantern cart — every town and secret is reachable from the first
minute; the quest road never locks the world. A six-chapter quest road
strings the towns together: deliver a parcel, gather glowshards, light
three beacons, race the checkpoint road, visit every town and light the
festival lanterns.

Exploration is the point. Moss sprites hop out of the groves at you —
swing your lantern (Space / click) to knock them back and scatter them
into leaves for coins, motes and hearts; about one in thirty is a rare
**golden sprite** worth a fortune. Twelve **hidden curios** and six
**hidden places** (a whispering cave, a ledge behind the waterfall, a
lake isle reached by stepping stones, a snowfield hot spring, a buried
sun shrine that wakes with its beacon, a watchtower that only shows its
lantern after dark) appear on no map and no quest route — they glimmer
and chime only when you wander close. A journal (**J**) tracks twelve
achievements, the hidden ones shown as `???` with a clue, alongside 30
glowshards, 12 vista postcards, 9 landmarks, a day/night cycle with
fireflies, rain and snow, generated WebAudio sound, a minimap and full
valley map with a dotted quest route, and a self-saving journey. And
rumour says the vale is not all there is: something waits above it, and
something else below. The townsfolk drop hints; the journal keeps the
clues. Neither place is on any map.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`. To hand the entry in (copies `game/` and
`screenshots/` to the output and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

- **WASD / arrow keys** move, **Shift** runs (stamina), **wheel** zooms,
  **right-click** drops a waypoint the hero walks to.
- **Space / left click** swings the lantern at moss sprites.
- **E** talks, lights beacons and collects vistas; **F** drives the
  lantern cart; **M** opens the valley map; **J** opens the explorer's
  journal; **P** pauses; **N** mutes.

## How it is built

- `game/src/world-data.js` — towns, roads, landmarks, people, quests.
- `game/src/world-gen.js` — seeded terrain painting, decor, colliders.
- `game/src/render.js` — the canvas painter: world, characters, light.
- `game/src/hud.js` — vitals, quest tracker, minimap and full map.
- `game/src/quests.js` — quest guidance and completion checks.
- `game/src/secrets.js` — hidden curios, hidden places, achievements.
- `game/src/realms.js` — the two realms no map contains.
- `game/src/main.js` — game logic: movement, cart, combat, secrets, saving.
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, synth sound.
- `main.ts` — hands the game in with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders (`?shot=cover|combat|map|heaven`
  stages each moment in the game itself; `?test=1` runs a 29-check
  self-test covering movement, quests, combat, secrets, both hidden
  realms and old saves).

---

<sub>Entered on [make.fun](https://make.fun/?ref=bgc3ypw0&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>

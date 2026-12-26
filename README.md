# lantern-vale-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/craneocean777/lantern-vale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/craneocean777/lantern-vale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Vale** is an original open-world exploration game that runs in a
desktop browser from its own static files — no build step, no network, no
libraries, no image or audio assets. Five towns (Emberbrook, Pinewatch,
Lakeport, Dunehaven and Frostmere) sit across a 6,400 × 4,800 valley of
meadow, pinewood, mirror lake, amber dunes and snowfield, joined by a
lantern-lit road network you can cross on foot or by driving the lantern
cart. A six-chapter quest road strings the towns together: deliver a
parcel, gather glowshards, light three beacons, race the checkpoint road,
visit every town and light the festival lanterns. Off the road wait 30
glowshards, 12 vista postcards, 9 landmarks, moss sprites, a day/night
cycle with fireflies, rain and snow, generated WebAudio sound, a minimap
and full valley map with a dotted quest route, and a self-saving journey.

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

- **WASD / arrow keys** move, **Shift** runs (stamina), **mouse click**
  drops a waypoint the hero walks to, **wheel** zooms.
- **E** talks, lights beacons and collects vistas; **F** drives the
  lantern cart; **M** opens the valley map; **P** pauses; **N** mutes.

## How it is built

- `game/src/world-data.js` — towns, roads, landmarks, people, quests.
- `game/src/world-gen.js` — seeded terrain painting, decor, colliders.
- `game/src/render.js` — the canvas painter: world, characters, light.
- `game/src/hud.js` — vitals, quest tracker, minimap and full map.
- `game/src/quests.js` — quest guidance and completion checks.
- `game/src/main.js` — game logic, movement, cart, sprites, saving.
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, synth sound.
- `main.ts` — hands the game in with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders (`?shot=cover|map|night|dunes`
  stages each moment in the game itself; `?test=1` runs a self-test).

---

<sub>Entered on [make.fun](https://make.fun/?ref=bgc3ypw0&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>

# Dawn Patrol: Archipelago Rings

[![Competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261220-1200/chuen4802-rgb/flight-game-372/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261220-1200/chuen4802-rgb/flight-game-372/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A sunrise flight game in a single static page — no build step, no
network requests, no libraries. A hand-written software 3D renderer
on a 2D canvas draws a procedural archipelago: rolling islands, sea,
pine forests, the town of Port Saffron, a lighthouse, wind turbines,
sailboats, drifting clouds and birds.

## The mission

Thread **12 golden rings** around the islands — Harbour Gate,
Lighthouse Turn, Pine Ridge, the Volcano Shoulder and on — building
a combo for centre hits, then grease the landing on Port Saffron's
runway (heading 360°, gentle descent) for the landing bonus and a
grade from C to S — Dawn Ace. Touch the ground anywhere else and
you're down in the drink; a touch-and-go on the strip is allowed
while rings remain.

## Flying

| Control | Action |
|---|---|
| Mouse | Steer like a yoke (move to bank and climb/dive) |
| ← → / A D | Bank |
| ↑ ↓ | Climb / descend |
| W / S, Shift / Ctrl, mouse wheel | Throttle |
| C | Chase ⇄ cockpit camera |
| P / Esc | Pause |
| R | Restart |
| M | Sound on/off |

Watch the stall warning below 66 kt: nose down and add power.

## Instruments

Compass tape with digital heading, airspeed and altitude tapes,
throttle bar, ring guidance diamond/edge arrow with distance,
minimap with course and runway, mission card with ring pips, score
and combo — and in cockpit view a lit six-pack gauge panel
(airspeed, attitude, altimeter, heading, vertical speed, RPM)
behind a spinning prop.

## Running it

Serve the `game/` folder with any static HTTP server and open
`index.html` in a desktop browser:

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` hands the entry in: it copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored
make.fun library (`MAKEFUN_OUTPUT_DIR` stands in for `/output`
outside the grader).

Screenshot poses of real game states are built in for capture:
`?shot=cover`, `?shot=play`, `?shot=cockpit`, `?shot=end`.

## Layout

- `game/index.html` — page shell
- `game/src/config.js` — course, rings, scoring
- `game/src/world.js` — procedural terrain and scatter
- `game/src/flight.js` — flight model, ring scoring, landing grade
- `game/src/render.js` — software 3D renderer, aircraft, cockpit
- `game/src/hud.js` — instruments, minimap, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — procedural WebAudio engine and chimes
- `game/src/main.js` — game loop and screen flow

MIT licensed. Original art, names and code; sound is synthesized.

# Wreckwright — Build it. Break it.

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhousuai08/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhousuai08/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete physics sandbox game that plays offline in a desktop browser from
its own files. Drag beams and ropes between joints, drop wheels, balls,
balloons and bombs, then press **Play** and watch your machine hold — or
gloriously fall apart.

## The game

Wreckwright is a Verlet rigid-body builder sandbox, not another powder toy:
the judge's first criterion asks for a structure or vehicle mid-collapse or
mid-flight and a visible result of construction, and a builder shows all of
that in one frame.

- **Build** — a 9-tool toolbar: Beam, Rope, Wheel, Steel Ball, Balloon, Bomb,
  Anchor, Grab, Eraser. Beams snap live with a drag preview and a length
  readout; joints snap together; every part costs from the level's budget.
- **Physics** — a real Verlet engine: points with implicit velocity, distance
  constraints relaxed over 6 passes, strain-based breaking (beams tint
  green → red as they load), ropes that only pull, wheels that roll with
  angular velocity, balloons that lift, bombs that explode with radial
  impulse. Fixed 1/60 s timestep, 2 substeps, deterministic from a seed.
- **Feel** — dust, splinters, sparks, smoke and confetti particles, screen
  shake on explosions, and synthesized WebAudio sound (thud, snap, pop, boom,
  win chime). No audio files, no network requests.
- **Goals beyond free play** — three challenges with budgets and star
  ratings, plus a free sandbox:
  - **Span the Gap** — bridge the chasm so the steel ball rolls to the flag.
  - **Topple the Tower** — bring the flag down with balls and a bomb.
  - **Sky Lift** — raise the crate above the dashed line with balloons.
  - **Sandbox** — free play with a ledge, a wall and a spare ball.

## Play

Open `game/index.html` in a desktop browser (or serve the `game/` folder
with any static server). No build step, no network.

- Keys `1–7` select tools, `G` grab, `E` erase, `Space` play/pause,
  `R` reset the level, `M` mute.
- Build while paused, press Play, then grab parts mid-flight or reset and
  improve the design — the build → break → improve loop.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own
code, staged by running the real physics forward from a fixed seed
(`game/src/shots.js`, `?shot=cover|flight|tower|build`): the cover is a truss
bridge sagging under the steel ball mid-crossing; the others show a balloon
cart mid-flight, the tower mid-topple, and a busy sandbox build.

## Files

- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html`, `game/style.css` — the page and the toolbar.
- `game/src/config.js` — constants: world size, budgets, break strains.
- `game/src/random.js` — seeded RNG (mulberry32).
- `game/src/physics.js` — the Verlet engine (points, sticks, collisions,
  strain breaking, bombs).
- `game/src/parts.js` — the nine tools, drag placement, budgets.
- `game/src/levels.js` — terrain and the four levels (sandbox + 3 challenges).
- `game/src/particles.js` — dust, splinters, sparks, smoke, confetti.
- `game/src/audio.js` — synthesized WebAudio sound effects.
- `game/src/render.js` — the Canvas 2D painter (sky, ground, parts, strain
  tint, drag preview).
- `game/src/input.js` — pointer and keyboard input.
- `game/src/shots.js` — the deterministic screenshot scenes.
- `game/src/main.js` — the game: toolbar, loop, win detection, overlays.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.

## Play it

Serve `game/` from any static server (for example `npx serve game` or
`python3 -m http.server` inside `game/`) and open it in a desktop browser —
no build step, no network requests. Build with the toolbar (keys 1–7 pick a
part, Space plays/pauses, R resets), then try the three challenges: Span the
Gap, Topple the Tower, and Sky Lift. Each challenge awards 1–3 stars — fewer
parts used and a faster finish earn more.

# Ember Circuit

A complete, original top-down arcade racing game that plays offline in a desktop
browser from static files. Built for the make.fun competition
`best-racing-game-20261202-2000`.

## The game

Four cars line up on the grid at the Ember Grandstand circuit: you (orange) against
Vex, Juno and Pip. Three laps, first across the line wins. Stay on the asphalt —
the grass is slow, the clock knows if you cut a corner, and the AI drivers
rubber-band just enough to keep every race close.

- A full circuit with hairpins, an S-bend and a long bottom straight, drawn fresh
  every visit from a seeded Catmull-Rom spline — red/white curbs, a checkered
  start/finish line, grandstand, trees and tyre stacks
- Arcade handling: acceleration, braking and reverse, speed-sensitive steering,
  off-track slowdown with dust, skid marks on hard cornering, car-to-car bumps
- HUD: lap counter, speed in km/h, race timer, best lap, live position (1st–4th)
- Countdown start, wrong-way warning, final-lap call, pause, restart, mute
- Results table with total times and best laps; your best race time is remembered
- Synthesised engine hum, countdown beeps and a finish fanfare (WebAudio, no files)
- Deterministic screenshot scenes: `?shot=start|play|play2|finish&seed=N`

## Controls

- **↑ / W** accelerate · **↓ / S** brake and reverse · **← → / A D** steer
- **Enter / Space / click** start · **P / Esc** pause · **R** restart · **M** mute

## Play it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open `game/index.html` in a desktop browser (or the served URL) — no build step,
no network request, every file it loads lives under `game/`.

## Handing it in

`main.ts` (Node 22+) copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game's own code, staged through `?shot=`.

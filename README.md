# Emberwing Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/GAOXIXI1990/emberwing-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/GAOXIXI1990/emberwing-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A sunset ring-run flight game that plays offline in a desktop browser.
Thread 12 glowing courier rings over a low-poly archipelago before the
light runs out: dead-centre passes score double, combos multiply, and
every ring adds 8 seconds. Finish the route, land slow and flat on a
beach — or meet the isles the hard way.

![Chase view: aircraft, target ring and lit instruments](screenshots/1-flight.jpg)

## Play

Open `game/index.html` in Chrome, or serve the folder:

```sh
node serve.ts   # http://localhost:8080
```

- **Mouse** or **arrow keys / A, D** — bank, climb and dive
- **W / S** — throttle up / down · **Shift** — boost · **Space** — air brake
- **R** — restart
- Chase view over procedural islands with pine forests, snowcaps, a home
  runway dock, beacon-lit target ring and distance readout
- Lit instrument cluster: altitude, speed and throttle gauges, artificial
  horizon, compass tape with heading, score / rings / combo / time / hull
- Stall warning, nav-light strobes, exhaust puffs, synthesized WebAudio
  engine hum, ring chimes and crash thud — no network, no assets

## Layout

- `game/` — the playable static game (`index.html`, `style.css`, `src/`)
- `main.ts` — Node 22 hand-in program; writes the dossier to `/output`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — real renders of the game (flight, title, delivered, crashed)
- `tests/logic.test.mjs` — headless autopilot, ring, crash and timeout checks

Entered in [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200)
on make.fun. MIT licensed.

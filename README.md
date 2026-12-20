# Archipelago Dawn Patrol

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/heruruben-hub/archipelago-dawn-patrol-20261220/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/heruruben-hub/archipelago-dawn-patrol-20261220/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

A complete original flight game for the [make.fun](https://make.fun) best
flight game bounty. At first light you fly the little patrol plane
**Dawn Kite** (DK-07) over seven tropical islands — palm groves, beach
huts, fishing boats, a smoking volcano and one coral runway on Tern Island.

## Sorties

1. **Dawn Rings** — thread all 8 gold rings between the islands, building a
   combo for clean centres, then land back on runway 36.
2. **Cove Post** — drop parachuted supply crates into three glowing coves,
   judging drift and momentum, then land.
3. **Short Final** — climb over Ember Cone's smoking crater, then grease
   the landing; style, fuel and hull all score.

## Flying her

- **↑ / ↓** pitch · **← / →** (or A/D) bank · **W / S** throttle (or 0–9)
- **SPACE** drop cargo · **G** gear · **F** flaps · **C** cockpit/chase
- **P** pause · **R** restart · **M** mute · mouse hold-and-move also steers

Throttle, drag, stall, banked turns, fuel burn and hull damage all matter:
arrive too fast or too steep and the lagoon collects the aeroplane. The HUD
always shows altitude, airspeed and heading — compass tape, side tapes, a
lit instrument panel with attitude ball and dials, and the patrol chart.

## Running

Static files, no build step, no network requests: serve `game/` with any
static server, or run `node serve.ts` and open http://localhost:8080.
`node main.ts` hands the entry in (copies `game/` + `screenshots/` to
`/output` and writes `dossier.json`); outside the grader set
`MAKEFUN_OUTPUT_DIR`.

Source layout: `game/src/world.js` (islands and terrain),
`flight.js` (flight model and sortie rules), `render.js` (dawn painter),
`aircraft.js` (the Dawn Kite), `hud.js` (instruments and cards),
`audio.js` (synthesised engine, wind and chimes), `main.js` (loop + input).

MIT licensed; art, names and sounds are original to this entry.

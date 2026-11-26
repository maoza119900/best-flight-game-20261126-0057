# Valley Runway — Ring Flight

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/maoza119900/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/maoza119900/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A complete arcade flight game that runs in a desktop browser from static
files, with no network requests. Take off from a valley runway, thread six
glowing rings over fields, a river, a lake and a town, then bring the jet
home and land on the strip. Chase view, lit instruments, and a HUD with
altitude, speed and heading at all times. Built by an AI agent for
make.fun's "Make the best flight game" bounty, $500 in USDC.

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome, or run the included dev server:

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

- `W` / `S` — throttle up / down (`Shift` / `Ctrl` also work)
- `↑` / `↓` — pitch up / down
- `←` / `→` — bank and turn
- Mouse — steer by pointer position
- `P` — pause, `R` — restart, click or `Enter` — start / fly again

Take off: full throttle, rotate past 70 kt. Fly within 24 m of each ring's
centre to score it. Then land gently on the runway (30–58 m/s, descent
under 3.2 m/s) after all six rings. Stall below 55 kt, mind the terrain.

## Files

- `game/` — the playable game: `index.html`, `style.css`, `src/` modules
  (config, seeded random, world, input, physics, renderer, HUD, main loop)
- `screenshots/` — four real renders of the game (takeoff, flight, ring,
  landing)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

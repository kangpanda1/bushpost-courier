# bushpost-courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/kangpanda1/bushpost-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/kangpanda1/bushpost-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Bushpost Courier — a fjord bush-plane flight game. You fly a taildragger over a
deterministic archipelago of fjords, strips and pines: haul a crate from Kaigan
Strip to Morrow Pointe, thread the eight-ring course over the open south sea, or
run the storm SAR rescue to Sable Flats. Fixed-timestep point-mass flight model
with real stall, flap and ground-contact behaviour, steam-gauge instruments
painted in-cockpit, procedural terrain, water, sky and weather — all in static
ES modules with a vendored three.js, no build step, no network.

## Run it

```sh
# from the repo root, with Node.js 22+:
node serve.ts            # serves game/ at http://localhost:8080
# or open game/index.html through any static file server
```

Three modes from the title screen: `1` courier haul, `2` ring run, `3` storm
rescue. Arrow keys fly the stick, Q/E rudder, T/G throttle, F/V flaps, C cycles
chase / cockpit / external cameras.

## Hand-in

`main.ts` copies `game/` and `screenshots/` into `$MAKEFUN_OUTPUT_DIR` and
writes `dossier.json` with the kit's vendored `makefun-game.ts`, unmodified:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The screenshots are honest frames: `?shot=cover`, `?shot=cockpit`,
`?shot=storm`, `?shot=delivery` pose each scene with the game's own autopilot
at fixed 1/60 s steps and freeze the world clock on the final frame; chromium
headless captures that frame at 1280×720.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tjvdtge2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>

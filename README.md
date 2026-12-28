# House of Hammers — 锤定冰壶

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Zhou-bit0724/curling-house-of-hammers/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Zhou-bit0724/curling-house-of-hammers/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

![House of Hammers cover](screenshots/1-cover.jpg)

Championship curling in the browser: you skip the red stones against an AI yellow
team over 2, 4 or 6 ends. Aim the line, set the handle curl, charge the weight,
then sweep your stone home — draw to the button, post guards, freeze on shot stone,
or peel the opponent out of the house. Everything is original and code-drawn:
pebbled ice, painted house rings, glossy granite, aurora-lit arena, and WebAudio
sound synthesized from scratch (stone rumble, granite clack, brush swish, crowd).
No libraries, no assets, no network — plain ES modules on a canvas.

## Features

- **Real curling flow** — 8 stones per team per end, alternating deliveries, hammer
  (last stone) shown at all times, hammer passes to the team that did not score,
  blank ends keep the hammer, tied matches go to an extra end.
- **Honest physics** — friction, curl that bites harder as the stone slows, elastic
  stone-on-stone collisions with ice spray, hog-line rule (untouched and short of
  the far hog line = removed), back-line and side-board removal.
- **Sweeping that matters** — two sweepers work the ice ahead of your stone with a
  visible frost brush trail; hard sweeping carries the stone farther and holds it
  straighter, with a live sweep meter.
- **A skip with a brain** — the AI reads the house and calls draws, guards, freezes
  and takeouts, searching deliveries against the same physics integrator that drives
  your dotted curl preview. Three difficulties: Club, Pro, Champion.
- **Broadcast presentation** — end + hammer + score always on screen, stones-remaining
  pips, shot-stone crown, house-cam inset, shot callouts ("TAKEOUT!", "DRAW TO THE
  BUTTON!"), end summaries with counting stones numbered, trophy ceremony, confetti.

## Controls

| Input | Action |
| --- | --- |
| Mouse move | Aim the delivery line (dotted arc previews the curl) |
| A / D or Q / E | Set handle curl left / right |
| Hold Space or mouse, release | Charge power, deliver from the hack |
| Hold mouse / Space, or scrub mouse | Sweep while your stone slides |
| F (hold) | Fast-forward a sliding stone |
| Z | Toggle house-cam inset |
| P / M / H | Pause / mute / help |
| S | Scoreboard (per-end scores, hammer, match stats) |
| Enter | Start, next end |
| R | Back to title |

Power guide: the meter is zoned GUARD → DRAW → HIT → PEEL. Draw weight to the
button sits in the green; a peeling takeout wants the red.

## Rules in brief

Closest stone to the button (centre of the house) scores one point for each of that
team's stones closer than the opponent's best. Only stones touching the house count.
The hammer team throws last each end; after an end, hammer passes to the team that
did not score (a blank end keeps it). Most points after the final end wins; a tie
plays an extra end.

## Run it

Serve the `game/` folder with any static server and open it in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

`main.ts` is the make.fun entrypoint (Node 22, standard library only): it copies
`game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes a
deterministic `dossier.json` with the vendored make.fun library.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell and canvas
- `game/src/config.js` — sheet geometry, teams, difficulties, physics constants
- `game/src/physics.js` — friction/curl/collisions, preview path, scoring
- `game/src/ai.js` — the AI skip's shot selection and delivery search
- `game/src/game.js` — match state machine (ends, hammer, hog rule, ceremony)
- `game/src/render.js` — all canvas artwork and HUD
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sound
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover|aim|sweep|score`)

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=hcgjx3ht&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>

# Emberfall Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Skip-fbs/makefun-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Skip-fbs/makefun-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entered in make.fun's [best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A complete, original, turn-based tactics game in a single HTML file.
Lead a warband through a three-battle campaign: rout goblins at Ember Ford,
seize the fort across the Sunken Causeway, and defeat Warlord Brakka on the
Throne of Ash.

## Play

Open `game/index.html` in any desktop browser. Fully offline — no CDN, no
network requests, no build step. Progress and difficulty persist in
`localStorage`.

## Features

- **Grid movement** with Dijkstra range display and terrain movement costs
- **Turn order** panel tracking who has acted; player/enemy phases
- **Enemy AI with intent preview** — red arrows show planned attacks, plus a
  toggleable full threat-range overlay
- **5 hero classes**, each with a cooldown skill: Knight (Bulwark),
  Cavalier (Charge + move again), Archer (Piercing Shot), Mage (Fireball
  splash), Cleric (heal + Radiance)
- **5 enemy types**: Goblin Skirmisher, Orc Brute, Dark Archer, Ash Shaman,
  and boss Warlord Brakka
- **Terrain & cover**: forest (+1 DEF/+20 avoid), high ground (+1 ATK,
  archers +1 range), fort (+2 DEF/+20 avoid/heals), river & mountain block,
  bridges and roads
- **Combat forecast** (damage, hit/crit, doubling, counterattack, LETHAL
  marker) before you commit; **undo move**; clear unit cards
- **3-battle campaign** with distinct objectives (rout / seize / defeat the
  boss), Normal/Hard difficulty, 7-step tutorial overlay, victory rating,
  battle log, floating damage numbers, animated movement

## Verify and hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node serve.ts   # play at http://localhost:8080
```

Node.js 22+ standard library only. `main.ts` deterministically validates the
shipped level data, asserts the game is offline and within size budget, and
simulates all three battles AI-vs-AI with the game's own
movement/forecast/AI rules, printing a stable SHA-256 digest. It then hands
the entry in: copies `game/` and `screenshots/` to the output directory
(`/output` in the grader, `MAKEFUN_OUTPUT_DIR` locally) and writes
`dossier.json` with `buildDossier` from the vendored make.fun library.

## Layout

- `game/index.html` — the entire game (HTML/CSS/JS, canvas rendering)
- `main.ts` — verification harness + make.fun hand-in program
- `serve.ts` — tiny static server for local play
- `vendor/makefun-game.ts` — the bounty kit's library, copied unchanged
  (the game itself does not import it; `main.ts` uses its `buildDossier`)
- `screenshots/` — movement+threat (cover), combat forecast, boss battle, menu
- `shots.json` — screenshot manifest
- `dossier.md` — design dossier
- `LICENSE` — MIT

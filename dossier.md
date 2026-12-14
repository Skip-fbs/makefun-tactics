# Emberfall Tactics — Design Dossier

## Pitch
A Fire-Emblem-style grid tactics campaign compressed into one offline HTML
file: three hand-designed battles, five hero classes with cooldown skills,
terrain that genuinely changes decisions, and an enemy AI whose intentions
are telegraphed so every loss feels like your fault — and every win like
your plan.

## Campaign structure
1. **Ambush at Ember Ford** (rout) — teaches movement, terrain cover, intent
   arrows and forecasts against goblins across a river chokepoint.
2. **The Sunken Causeway** (seize the fort) — a bridge assault under archer
   and shaman fire; high ground extends archer range, so positioning the
   duel for the hills decides the crossing.
3. **Throne of Ash** (defeat the boss) — Warlord Brakka holds a twin-fort
   throne room flanked by orcs and shamans; the full five-hero roster must
   combine Bulwark guarding, Fireball splash and Charge hit-and-run.

Losing Ser Aldric loses any battle, giving every map a protection objective
layered over its stated goal. Normal/Hard difficulty, star rating by turns,
campaign unlocks persisted in localStorage.

## Tactical depth
- **Forecast-first combat**: damage, hit/crit, SPD doubling (≥4), and
  counterattacks are shown before committing; LETHAL is flagged.
- **Terrain economy**: forest/hill/fort bonuses and movement costs make
  Dijkstra range planning meaningful; rivers and mountains shape lanes.
- **Skill cooldowns** create tempo decisions: spend Fireball now or save it
  for the clustered throne guard? Charge in and retreat, or hold the line?
- **Intent & threat readability**: dashed red arrows preview each enemy's
  planned target; the threat overlay paints every strikeable tile.
- **Undo move** encourages experimentation without save-scumming whole turns.

## Enemy AI
Each enemy scores every reachable (destination, target) pair: expected
damage (doubling- and hit-weighted), kill secure bonus, lord-hunting,
squishy-target priority, finishing wounded units, counterattack fear, and
terrain quality; with no attack available it advances on the nearest hero
(the boss is leashed to his throne). The same scoring drives the intent
preview, so what you see is literally what the AI computed.

## Presentation
Canvas-rendered board with per-terrain decoration (pines, waves, fort with
banner, snow-capped peaks), gradient unit tokens with class glyphs, HP bars,
animated movement, floating damage/crit/miss/heal numbers, phase banners,
battle log, and a dark-fantasy gold-on-brown UI. Zero external assets.

## Verification
`node main.ts` (Node 22+ stdlib) extracts the shipped data tables, asserts
offline/size constraints, validates maps and placements, and deterministically
simulates all three battles AI-vs-AI, printing a stable digest.

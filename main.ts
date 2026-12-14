// Emberfall Tactics — make.fun hand-in program with a deterministic
// verification harness in front of it.
// Node.js 22+ standard library only. Run:  node main.ts
// (Node >=22.6 strips types natively; no build step, no dependencies.)
//
// Hand-in: copies game/ and screenshots/ from beside this file into the
// output directory (/output in the grader; MAKEFUN_OUTPUT_DIR stands in for
// it locally, e.g. `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`)
// and writes dossier.json there with buildDossier from the vendored make.fun
// library (vendor/makefun-game.ts, the kit's copy unchanged), under the
// scorer's caps. Both grader runs write the same bytes: nothing here reads
// the clock, randomness or the network. Play locally with `node serve.ts`.
//
// What it checks first, deterministically (seeded RNG, no clock, no network):
//   1. game/index.html exists, is fully offline (no http/https/CDN refs),
//      and stays within the size budget.
//   2. Level data embedded in the game parses and is well-formed:
//      rectangular maps, known terrain, units on passable tiles,
//      both sides present, exactly one lord, boss present on boss maps.
//   3. A headless AI-vs-AI simulation of every battle using the same
//      movement / forecast / intent-scoring rules as the game runs to a
//      conclusion, and produces a stable SHA-256 digest of the result.
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const html: string = readFileSync(new URL('./game/index.html', import.meta.url), 'utf8');
const sizeKiB = statSync(new URL('./game/index.html', import.meta.url)).size / 1024;
assert.ok(sizeKiB < 160, `index.html too large: ${sizeKiB.toFixed(1)} KiB`);
assert.ok(!/https?:\/\//.test(html), 'game must be fully offline: external URL found');
assert.ok(!/<script[^>]+src=|<link[^>]+href=|@import|url\(/.test(html),
  'game must not load external resources');
for (const needle of ['moveRange', 'forecast', 'planEnemy', 'computeIntents',
                      'localStorage', 'TUTORIAL', 'LEVELS'])
  assert.ok(html.includes(needle), `missing feature marker: ${needle}`);

// ---- extract the game's own data tables so we verify what actually ships ----
function extract(name: string): unknown {
  const start = html.indexOf(`const ${name} = `);
  assert.ok(start >= 0, `cannot find ${name}`);
  let i = html.indexOf(html[start + `const ${name} = `.length] === '[' ? '[' : '{', start);
  const open = html[i], close = open === '[' ? ']' : '}';
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < html.length; j++) {
    const ch = html[j];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true;
                 else if (ch === "'") inStr = false; continue; }
    if (ch === "'") inStr = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0)
      return eval(`(${html.slice(i, j + 1)})`); // data literal from our own file
  }
  throw new Error(`unterminated ${name}`);
}
type Terrain = { cost: number; def: number; avo: number; atk?: number; heal?: number };
type Cls = { hp: number; atk: number; def: number; spd: number; mov: number;
             rng: [number, number]; hit: number; magic?: boolean; boss?: boolean };
type Level = { name: string; win: string; map: string[];
               player: [string, string, number, number][];
               enemy: [string, string, number, number][] };
const TERRAIN = extract('TERRAIN') as Record<string, Terrain>;
const CLASSES = extract('CLASSES') as Record<string, Cls>;
const LEVELS = extract('LEVELS') as Level[];
assert.equal(LEVELS.length, 3, 'campaign must have 3 battles');
assert.ok(Object.keys(CLASSES).length >= 9, 'need 3+ player and 3+ enemy classes');

// ---- deterministic RNG (same LCG family as the game) ----
let seed = 20261214;
const rng = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

interface Unit { cls: string; name: string; x: number; y: number; side: string;
                 hp: number; maxhp: number; atk: number; def: number; spd: number;
                 mov: number; rng: [number, number]; hit: number; lord: boolean; boss: boolean }

function simulate(level: Level): string {
  const grid = level.map.map(r => r.split(''));
  const W = grid[0].length, H = grid.length;
  assert.ok(grid.every(r => r.length === W), `${level.name}: map not rectangular`);
  for (const row of grid) for (const ch of row)
    assert.ok(TERRAIN[ch], `${level.name}: unknown terrain '${ch}'`);
  const mk = ([cls, name, x, y]: [string, string, number, number], side: string): Unit => {
    const c = CLASSES[cls];
    assert.ok(c, `unknown class ${cls}`);
    assert.ok(x >= 0 && y >= 0 && x < W && y < H, `${name} out of bounds`);
    assert.ok(TERRAIN[grid[y][x]].cost < 50, `${name} starts on impassable terrain`);
    return { cls, name, x, y, side, hp: c.hp, maxhp: c.hp, atk: c.atk, def: c.def,
             spd: c.spd, mov: c.mov, rng: c.rng, hit: c.hit,
             lord: name === 'Ser Aldric', boss: !!c.boss };
  };
  const units: Unit[] = [...level.player.map(p => mk(p, 'player')),
                         ...level.enemy.map(p => mk(p, 'enemy'))];
  assert.equal(units.filter(u => u.lord).length, 1, 'exactly one lord');
  if (level.win === 'boss') assert.ok(units.some(u => u.boss), 'boss map needs a boss');
  if (level.win === 'seize') assert.ok(level.map.join('').includes('T'), 'seize map needs a fort');

  const alive = (s: string) => units.filter(u => u.hp > 0 && u.side === s);
  const at = (x: number, y: number) => units.find(u => u.hp > 0 && u.x === x && u.y === y);
  const range = (u: Unit): Map<string, number> => {
    const best = new Map<string, number>([[`${u.x},${u.y}`, 0]]);
    const pq: [number, number, number][] = [[0, u.x, u.y]];
    while (pq.length) {
      pq.sort((a, b) => a[0] - b[0]);
      const [c, x, y] = pq.shift()!;
      if (c > (best.get(`${x},${y}`) ?? 99)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const t = TERRAIN[grid[ny][nx]];
        if (t.cost > 50) continue;
        const occ = at(nx, ny);
        if (occ && occ.side !== u.side) continue;
        const nc = c + t.cost;
        if (nc <= u.mov && nc < (best.get(`${nx},${ny}`) ?? 99)) {
          best.set(`${nx},${ny}`, nc); pq.push([nc, nx, ny]);
        }
      }
    }
    for (const k of [...best.keys()]) {
      const [x, y] = k.split(',').map(Number);
      const occ = at(x, y);
      if (occ && occ !== u) best.delete(k);
    }
    return best;
  };
  const forecast = (att: Unit, def: Unit) => {
    const tD = TERRAIN[grid[def.y][def.x]], tA = TERRAIN[grid[att.y][att.x]];
    const dmg = Math.max(0, att.atk + (tA.atk ?? 0) - def.def - tD.def);
    const hit = Math.max(5, Math.min(100, att.hit - tD.avo + (att.spd - def.spd) * 2));
    return { dmg, hit, doubles: att.spd - def.spd >= 4 };
  };
  // Greedy intent scoring, mirroring the game's planEnemy.
  const plan = (u: Unit, foes: Unit[]) => {
    let best: { x: number; y: number; target: Unit | null; score: number } | null = null;
    for (const k of range(u).keys()) {
      const [x, y] = k.split(',').map(Number);
      const t = TERRAIN[grid[y][x]];
      const ground = t.def * 2 + t.avo / 10 + (t.atk ?? 0) * 2;
      for (const p of foes) {
        const d = Math.abs(p.x - x) + Math.abs(p.y - y);
        let hi = u.rng[1];
        if (u.cls === 'archer' && grid[y][x] === 'H') hi += 1;
        if (d < u.rng[0] || d > hi) continue;
        const f = forecast({ ...u, x, y }, p);
        let score = f.dmg * (f.doubles ? 2 : 1) * f.hit / 100 * 10 + ground;
        if (f.dmg * (f.doubles ? 2 : 1) >= p.hp) score += 120;
        if (p.lord) score += 25;
        if (!best || score > best.score) best = { x, y, target: p, score };
      }
      const nearest = Math.min(...foes.map(p => Math.abs(p.x - x) + Math.abs(p.y - y)));
      const score = ground - nearest * 3;
      if (!best || score > best.score) best = { x, y, target: null, score };
    }
    return best!;
  };
  const strike = (att: Unit, def: Unit) => {
    const f = forecast(att, def);
    for (let i = 0, n = f.doubles ? 2 : 1; i < n && def.hp > 0; i++)
      if (rng() * 100 < f.hit) def.hp = Math.max(0, def.hp - f.dmg);
    const d = Math.abs(att.x - def.x) + Math.abs(att.y - def.y);
    if (def.hp > 0 && d >= def.rng[0] && d <= def.rng[1]) {
      const c = forecast(def, att);
      for (let i = 0, n = c.doubles ? 2 : 1; i < n && att.hp > 0; i++)
        if (rng() * 100 < c.hit) att.hp = Math.max(0, att.hp - c.dmg);
    }
  };

  let turn = 0, winner = 'draw';
  while (turn++ < 60) {
    for (const side of ['player', 'enemy']) {
      for (const u of alive(side)) {
        const foes = alive(side === 'player' ? 'enemy' : 'player');
        if (!foes.length || u.hp <= 0) continue;
        const p = plan(u, foes);
        u.x = p.x; u.y = p.y;
        if (p.target && p.target.hp > 0) strike(u, p.target);
      }
      if (!alive('enemy').length) winner = 'player';
      else if (!alive('player').length || units.find(u => u.lord)!.hp <= 0) winner = 'enemy';
      else if (level.win === 'boss' && !units.some(u => u.boss && u.hp > 0)) winner = 'player';
      else if (level.win === 'seize' &&
               alive('player').some(u => grid[u.y][u.x] === 'T')) winner = 'player';
      if (winner !== 'draw') break;
    }
    if (winner !== 'draw') break;
  }
  assert.notEqual(winner, 'draw', `${level.name}: simulation did not conclude in 60 turns`);
  const survivors = units.filter(u => u.hp > 0)
    .map(u => `${u.name}:${u.hp}@${u.x},${u.y}`).join('|');
  return `${level.name} => ${winner} in ${turn} turns [${survivors}]`;
}

const lines = LEVELS.map(simulate);
const digest = createHash('sha256').update(lines.join('\n')).digest('hex');
console.log('Emberfall Tactics — deterministic check');
console.log(`index.html: ${sizeKiB.toFixed(1)} KiB, offline OK, features OK`);
for (const l of lines) console.log(' ', l);
console.log('digest:', digest);
console.log('ALL CHECKS PASSED');

// ---- hand-in: copy game/ + screenshots/ to the output dir, write dossier ----
const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const shots = readdirSync(join(here, 'screenshots'))
  .filter((name) => !name.startsWith('.')).sort();
assert.ok(shots.length >= 3 && shots.length <= 4,
  `screenshots/ holds ${shots.length} images (want 3 or 4)`);
for (const name of shots) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  assert.ok(bytes <= 262144, `screenshots/${name} is ${bytes} bytes (max 262144)`);
}
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
// The scorer's caps: 160 KiB of dossier text, at most 4 screenshots of at
// most 256 KiB, game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
let dossier: string;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: buildDossier refuses this entry: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`handed in: ${shots.length} screenshots (cover ${shots[0]}), ` +
  `dossier.json ${Buffer.byteLength(dossier)} bytes, ` +
  `sha256 ${createHash('sha256').update(dossier).digest('hex')}`);

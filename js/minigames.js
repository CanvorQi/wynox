'use strict';
// Minigames: small maps built in code and played without saving. Each kind has its own rules in Mini.tick.
const GAMES = [
  { id: 'parkour1', kind: 'parkour', level: 1 }, { id: 'parkour2', kind: 'parkour', level: 2 }, { id: 'parkour3', kind: 'parkour', level: 3 },
  { id: 'dropper1', kind: 'dropper', level: 1 }, { id: 'dropper2', kind: 'dropper', level: 2 }, { id: 'dropper3', kind: 'dropper', level: 3 },
  { id: 'escape1', kind: 'escape', level: 1 }, { id: 'escape2', kind: 'escape', level: 2 },
  { id: 'tntrun', kind: 'tntrun' }, { id: 'boatrace', kind: 'boatrace' }, { id: 'spleef', kind: 'spleef' },
  { id: 'herd', kind: 'herd' }, { id: 'defense', kind: 'defense' }, { id: 'treasure', kind: 'treasure' }, { id: 'speedbuild', kind: 'speedbuild' },
  { id: 'minetycoon', kind: 'tycoon', theme: 'mine' }, { id: 'farmtycoon', kind: 'tycoon', theme: 'farm' }
];
const GAME = Object.fromEntries(GAMES.map(g => [g.id, g]));

function gameMap(id) { // { cells: [[x, y, z, cell]], spawn, yaw, floor, time, ... }
  const g = GAME[id] || GAMES[0], cells = [], put = (x, y, z, k, m = 0) => cells.push([x, y, z, mk(ID[k], m)]);
  const map = { parkour: parkourMap, dropper: dropperMap, tntrun: tntMap, boatrace: raceMap, spleef: spleefMap, escape: escapeMap, herd: herdMap, defense: defenseMap, treasure: treasureMap, speedbuild: speedMap, tycoon: tycoonMap }[g.kind](g.theme || g.level, put, rng(7100 + GAMES.indexOf(g)));
  return { cells, ...map };
}

function parkourMap(level, put, r) {
  const th = [{ pad: 'crystal', alt: 'crystal_grass', glow: 'crystal_lamp_on', time: 70, jumps: 21 }, { pad: 'basalt', alt: 'obsidian', glow: 'magma', time: 168, jumps: 27 }, { pad: 'packed_ice', alt: 'snow', glow: 'light_block', time: 105, jumps: 33 }][level - 1];
  const D = [[0, 1], [1, 0]], square = (x0, y, z0, s, k) => { for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) put(x0 + i, y, z0 + j, k); };
  square(6, 50, 6, 5, th.alt); put(8, 49, 8, th.glow);
  let x0 = 6, z0 = 6, s = 5, y = 50, d = 0, cps = 0; const low = [50];
  for (let i = 1; i <= th.jumps; i++) {
    const cp = i % 7 === 0, fin = i === th.jumps, dy = y > 80 ? -1 : r() < .38 ? 1 : r() < .6 ? 0 : -1;
    const n = cp || fin ? 3 : level === 1 ? [2, 2, 3, 1][r() * 4 | 0] : level === 2 ? [1, 1, 2, 2, 3][r() * 5 | 0] : [1, 1, 1, 2][r() * 4 | 0];
    const most = level === 1 || dy > 0 || n === 1 && level < 3 ? 2 : 3, gap = 1 + (r() * most | 0) + (level === 3 && most === 3 && r() < .5 ? 1 : 0), far = Math.min(gap, 3);
    const side = Math.round((r() - .5) * (s + n - 2) * (far < 3 ? 1 : .5)), [fx, fz] = D[d];
    const nx = fx ? x0 + s + far : x0 + Math.max(-(n - 1), Math.min(s - 1, side)), nz = fz ? z0 + s + far : z0 + Math.max(-(n - 1), Math.min(s - 1, side));
    x0 = nx; z0 = nz; s = n; y += dy; low.push(y);
    const k = level === 3 && !cp && !fin && r() < .3 ? 'ice' : r() < .25 ? th.alt : th.pad; square(x0, y, z0, s, k);
    if (level === 2 && s === 3 && !cp && !fin && r() < .6) put(x0 + 1, y, z0 + 1, 'magma');
    if (s > 1) put(x0 + (s >> 1), y - 1, z0 + (s >> 1), th.glow);
    if (cp) { put(x0 + 1, y, z0 + 1, 'checkpoint'); cps++; d = 1 - d; }
    if (fin) { put(x0 + 1, y, z0 + 1, 'finish'); for (const [a, b] of [[0, 0], [2, 0], [0, 2], [2, 2]]) put(x0 + a, y + 1, z0 + b, 'lantern'); }
  }
  return { spawn: [8.5, 51, 8.5], yaw: Math.PI, floor: Math.min(...low) - 8, time: th.time, cps, par: th.jumps * 1.5 };
}

function dropperMap(level, put, r) {
  const th = [{ wall: 'cobblestone', alt: 'stone', lamp: 'light_block', layer: ['stone'], hole: 3, gap: 15, move: 3 }, { wall: 'white_clay', alt: 'orange_clay', lamp: 'light_block', layer: ['red_wool', 'yellow_wool', 'green_wool', 'blue_wool', 'purple_wool'], hole: 2, gap: 13, move: 2.6 }, { wall: 'crystal', alt: 'glass', lamp: 'crystal_lamp_on', layer: ['crystal_log', 'crystal'], hole: 2, gap: 11, move: 2.2 }][level - 1];
  const O = 20, top = 110, inside = (i, j) => i >= 0 && i < 9 && j >= 0 && j < 9;
  for (let y = 6; y <= top + 5; y++) for (let i = -1; i <= 9; i++) for (let j = -1; j <= 9; j++) if (!inside(i, j)) put(O + i, y, O + j, y % 4 === 0 && (i + j + y) % 5 === 0 ? th.lamp : (i * 7 + j * 3 + y) % 9 === 0 ? th.alt : th.wall);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { put(O + i, 6, O + j, 'sand'); for (let y = 7; y <= 9; y++) put(O + i, y, O + j, 'water'); if (j < 2) put(O + i, top, O + j, th.alt); }
  let hx = 3, hz = 4, n = 0, y = top - th.gap; const holes = [];
  for (; y > 14; y -= th.gap, n++) {
    const px = hx, a = r() * 6.283, far = th.move * (.5 + r() * .5); // the next hole is never further than a fall lets you steer
    hx = Math.max(0, Math.min(9 - th.hole, hx + Math.round(Math.cos(a) * far))); hz = Math.max(0, Math.min(9 - th.hole, hz + Math.round(Math.sin(a) * far)));
    holes.push([y, O + hx + th.hole / 2, O + hz + th.hole / 2]); const k = th.layer[n % th.layer.length]; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (i < hx || i >= hx + th.hole || j < hz || j >= hz + th.hole) put(O + i, y, O + j, k);
    if (level > 1 && n > 0) { const free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(v => v < Math.min(px, hx) - 1 || v > Math.max(px, hx) + th.hole), row = free[r() * free.length | 0]; /* a beam never sits under the hole above or on the way to the next */ if (row !== undefined) for (let j = 0; j < 9; j++) put(O + row, y + (th.gap >> 1), O + j, th.alt); }
  }
  return { spawn: [O + 4.5, top + 1, O + 0.9], yaw: Math.PI, floor: 2, time: 95, layers: n, holes };
}

function tntMap(level, put) {
  const O = 8, S = 21;
  for (const y of [60, 53, 46]) for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) put(O + i, y, O + j, 'tnt');
  for (let y = 44; y <= 64; y++) for (let i = -1; i <= S; i++) for (let j = -1; j <= S; j++) if (i < 0 || j < 0 || i === S || j === S) put(O + i, y, O + j, y % 7 === 4 ? 'light_block' : 'glass');
  return { spawn: [O + 10.5, 61, O + 10.5], yaw: Math.PI, floor: 40, time: 80, dig: 'tnt', bots: [[O + 2.5, 61, O + 2.5], [O + 18.5, 61, O + 2.5], [O + 10.5, 61, O + 18.5]] };
}

function spleefMap(level, put) {
  const C = 24, R = 11;
  for (let i = -R - 2; i <= R + 2; i++) for (let j = -R - 2; j <= R + 2; j++) {
    const d = Math.hypot(i, j), x = C + i, z = C + j; if (d > R + 1.6) continue;
    if (d <= R + .5) { put(x, 50, z, 'snow'); put(x, 42, z, 'stone'); for (let y = 43; y <= 44; y++) put(x, y, z, 'water'); }
    else for (let y = 42; y <= 53; y++) put(x, y, z, y === 53 ? 'light_block' : y <= 45 ? 'stone' : 'glass');
  }
  const bots = [0, 1, 2].map(k => [C + .5 + Math.sin(k * 2.1 + .5) * 7, 51, C + .5 + Math.cos(k * 2.1 + .5) * 7]);
  return { spawn: [C + .5, 51, C + .5], yaw: Math.PI, floor: 47, time: 85, dig: 'snow', bots, hot: [{ k: 'diamond_shovel', n: 1 }] };
}

function raceMap(level, put, r) {
  const P = [[10, 10], [90, 10], [90, 40], [56, 40], [56, 62], [90, 62], [90, 92], [10, 92]], W = 3.2;
  const seg = (x, z, [ax, az], [bx, bz]) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
  const dist = (x, z) => Math.min(...P.map((p, i) => seg(x, z, p, P[(i + 1) % P.length])));
  for (let x = -4; x <= 104; x++) for (let z = -4; z <= 106; z++) {
    const d = dist(x + .5, z + .5);
    if (d <= W) { put(x, 28, z, 'sand'); put(x, 29, z, 'water'); put(x, 30, z, 'water'); continue; }
    put(x, 28, z, 'dirt'); put(x, 29, z, 'dirt'); put(x, 30, z, d <= W + 1.2 ? 'sand' : 'grass');
    if (d > W + 2 && d < W + 3 && (x + z) % 4 === 0) put(x, 31, z, 'fence');
    if (d > 8 && r() < .012) { for (let y = 31; y < 35; y++) put(x, y, z, 'log'); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = 0; k < 3; k++) if (Math.abs(i) + Math.abs(j) + k < 4 && (i || j || k > 1)) put(x + i, 34 + k, z + j, 'leaf'); }
    else if (d > W + 1.2 && r() < .05) put(x, 31, z, ['tall_grass', 'flower_yellow', 'flower_blue'][r() * 3 | 0]);
  }
  const gates = P.map((p, i) => { const q = P[(i + 1) % P.length], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
    const a = [Math.round(mx + nx * (W + 1.5)), Math.round(mz + nz * (W + 1.5))], b = [Math.round(mx - nx * (W + 1.5)), Math.round(mz - nz * (W + 1.5))];
    for (const [x, z] of [a, b]) { for (let y = 31; y <= 35; y++) put(x, y, z, 'log'); put(x, 36, z, 'lantern'); }
    const steps = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); for (let s = 0; s <= steps; s++) put(Math.round(a[0] + (b[0] - a[0]) * s / steps), 35, Math.round(a[1] + (b[1] - a[1]) * s / steps), i === 0 ? (s % 2 ? 'white_wool' : 'obsidian') : s % 2 ? 'white_wool' : 'red_wool');
    return [mx, mz]; });
  const len = P.reduce((s, p, i) => s + Math.hypot(P[(i + 1) % P.length][0] - p[0], P[(i + 1) % P.length][1] - p[1]), 0);
  return { spawn: [gates[0][0] - 8, 31.5, gates[0][1]], boat: [gates[0][0] - 8, 30.74, gates[0][1]], yaw: Math.PI / 2, floor: 20, time: 95, gates, laps: 2, par: len * 2 / (0.19 * 60) };
}

// Escape rooms: four rooms in a row along +z, 9 x 9 inside, a doorway in each wall between them. Gates open when their puzzle is solved.
function escapeMap(level, put) {
  const O = [8, 40, 8], P = (x, y, z, k, m) => put(O[0] + x, O[1] + y, O[2] + z, k, m), W = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z];
  const lab = level === 2, h = (x, z) => (x * 7 + z * 13) % 5;
  for (let x = 0; x <= 10; x++) for (let z = 0; z <= 37; z++) for (let y = 0; y <= 5; y++) {
    const edge = x === 0 || x === 10 || z === 0 || z === 37 || z % 10 === 0;
    if (y === 0) P(x, y, z, lab ? (z % 3 ? 'white_clay' : 'orange_clay') : h(x, z) ? 'stone' : 'cobblestone');
    else if (y === 5) P(x, y, z, lab ? (x % 3 === 2 && z % 3 === 2 ? 'light_block' : 'white_clay') : x === 5 && z % 4 === 2 && (z < 21 || z > 30 || z === 22) ? 'light_block' : 'cobblestone');
    else if (edge) P(x, y, z, lab ? ((x === 0 || x === 10) && z % 4 === 2 && y > 1 && y < 4 ? 'glass' : 'white_clay') : h(x + y, z) ? 'cobblestone' : 'stone');
  }
  const gate = (z, k) => { P(5, 1, z, k); P(5, 2, z, k); return [W(5, 1, z), W(5, 2, z)]; }, signs = [], boxes = [], sign = (x, z, t) => { P(x, 1, z, 'sign', 6); signs.push([...W(x, 1, z), t]); };
  const chest = (x, z, items) => { P(x, 1, z, 'chest', 0); boxes.push([...W(x, 1, z), items]); };
  if (!lab) for (const z of [1, 11, 21]) { P(1, 1, z, 'torch', 4); if (z !== 21) P(9, 1, z, 'torch', 4); }
  P(5, 0, 34, 'finish'); for (const [x, z] of [[4, 34], [6, 34], [5, 33], [5, 35]]) P(x, 0, z, 'gold_block'); for (const [x, z] of [[3, 33], [7, 33], [3, 35], [7, 35]]) P(x, 1, z, 'lantern');
  let puzzles;
  if (!lab) {
    chest(1, 8, [['coal', 3], ['stick', 2]]); chest(9, 8, [['key', 1], ['bread', 1]]); chest(9, 2, [['flint', 2], ['white_wool', 1]]); sign(3, 4, 'sign_e1_1');
    const want = [true, false, true, true, false]; want.forEach((on, i) => { P(3 + i, 1, 18, 'lever', 0); P(3 + i, 3, 20, on ? 'light_block' : 'obsidian'); }); sign(2, 12, 'sign_e1_2');
    for (let x = 1; x <= 8; x++) for (let y = 1; y <= 2; y++) P(x, y, 23, 'bookshelf'); for (let x = 2; x <= 9; x++) for (let y = 1; y <= 2; y++) P(x, y, 26, 'bookshelf');
    P(9, 1, 29, 'button', 0); sign(3, 21, 'sign_e1_3');
    puzzles = [{ type: 'key', gate: gate(10, 'locked_door') }, { type: 'levers', levers: want.map((_, i) => W(3 + i, 1, 18)), want, gate: gate(20, 'iron_block') }, { type: 'button', button: W(9, 1, 29), gate: gate(30, 'iron_block') }];
  } else {
    chest(1, 2, [['crystal', 1], ['stick', 2]]); chest(9, 4, [['coal', 2]]); chest(1, 7, [['crystal', 1], ['bread', 1]]); chest(9, 8, [['crystal', 1], ['iron_ingot', 1]]); chest(3, 9, []); sign(6, 8, 'sign_e2_1');
    ['4', '2', '1'].forEach((t, i) => { P(3 + i * 2, 1, 18, 'lever', 0); sign(3 + i * 2, 19, t); }); sign(5, 12, 'sign_e2_2');
    const wool = ['green_wool', 'red_wool', 'blue_wool', 'yellow_wool']; wool.forEach((k, i) => { P(2 + i * 2, 1, 27, 'button', 0); P(2 + i * 2, 1, 28, k); P(2 + i * 2, 2, 28, k); }); sign(5, 22, 'sign_e2_3');
    puzzles = [{ type: 'altar', box: W(3, 1, 9), item: 'crystal', n: 3, gate: gate(10, 'iron_block') }, { type: 'levers', levers: [0, 1, 2].map(i => W(3 + i * 2, 1, 18)), want: [true, false, true], gate: gate(20, 'iron_block') },
      { type: 'order', buttons: [0, 1, 2, 3].map(i => W(2 + i * 2, 1, 27)), want: [1, 3, 0, 2], gate: gate(30, 'iron_block') }];
  }
  return { spawn: [O[0] + 5.5, O[1] + 1, O[2] + 2.5], yaw: Math.PI, floor: 20, time: lab ? 95 : 250, signs, boxes, puzzles, par: lab ? 80 : 60, cover: [O[0] + 5.5, O[1] + 1, O[2] + 1.5, Math.PI * 1.12, .12, 0] };
}

function herdMap(level, put, r) {
  const S = 40, sheep = [];
  for (let x = 0; x <= S; x++) for (let z = 0; z <= S; z++) {
    put(x, 29, z, 'dirt'); put(x, 30, z, 'grass'); if (x === 0 || z === 0 || x === S || z === S) put(x, 31, z, 'fence');
    else if ((x === 3 || x === 10) && z >= 3 && z <= 10 || (z === 3 || z === 10) && x >= 3 && x <= 10) { if (!(x === 10 && (z === 6 || z === 7))) put(x, 31, z, 'fence'); }
    else if (x > 15 && z > 2 && r() < .006) { for (let y = 31; y < 34; y++) put(x, y, z, 'log'); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 2; k++) put(x + i, 34 + k, z + j, 'leaf'); }
    else if (r() < .05) put(x, 31, z, ['tall_grass', 'flower_yellow', 'flower_purple'][r() * 3 | 0]);
  }
  for (let i = 0; i < 6; i++) sheep.push([17.5 + r() * 20 | 0, 31, 5.5 + r() * 31 | 0]);
  return { spawn: [13.5, 31, 8.5], yaw: Math.PI / 2, floor: 20, time: 75, hot: [{ k: 'wheat', n: 16 }], pen: [4, 4, 10, 10], sheep, npcs: [['farmer', 12.5, 31, 4.5, 0]], par: 60, cover: [13.5, 31, 8.5, Math.PI / 2 + .35, .22, 1] };
}

function defenseMap(level, put) {
  const C = 24, R = 12;
  for (let i = -R - 2; i <= R + 2; i++) for (let j = -R - 2; j <= R + 2; j++) {
    const d = Math.hypot(i, j), x = C + i, z = C + j;
    if (d <= R + .5) { put(x, 39, z, 'cobblestone'); put(x, 40, z, (i + j) & 1 ? 'stone' : 'cobblestone'); }
    else if (d <= R + 1.6) for (let y = 39; y <= 45; y++) put(x, y, z, y === 45 && (i + j) % 3 === 0 ? 'light_block' : 'cobblestone');
  }
  for (const [i, j] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) { for (let y = 41; y <= 43; y++) put(C + i, y, C + j, 'cobblestone'); put(C + i, 44, C + j, 'lantern'); }
  const waves = [[['shade', 3]], [['shade', 2], ['spider', 2]], [['shade', 3], ['spider', 2]], [['shade', 4], ['spider', 3]], [['shade', 5], ['spider', 4]]];
  return { spawn: [C + .5, 41, C + 8.5], yaw: 0, floor: 30, time: 265, hot: [{ k: 'diamond_sword', n: 1 }], npcs: [['guard', C + 2.5, 41, C + 9.5, 3]], waves, ring: [C + .5, 41, C + .5, 9.5], cover: [C + .5, 41, C + 8.5, .15, .2, 1] };
}

function treasureMap(level, put, r) {
  const C = 60, SEA = 56, ISLE = 30, spots = [];
  for (let x = C - SEA - 2; x <= C + SEA + 2; x++) for (let z = C - SEA - 2; z <= C + SEA + 2; z++) {
    const d = Math.hypot(x - C, z - C); if (d > SEA + 1.5) continue;
    if (d > SEA) for (let y = 27; y <= 31; y++) put(x, y, z, 'sand');
    else if (d > ISLE) { put(x, 27, z, 'sand'); for (let y = 28; y <= 30; y++) put(x, y, z, 'water'); }
    else { put(x, 27, z, 'sand'); for (let y = 28; y <= 30; y++) put(x, y, z, 'dirt'); put(x, 31, z, d > ISLE - 4 ? 'sand' : 'grass'); }
  }
  const chest = (x, y, z) => { put(x, y, z, 'chest', 0); spots.push(pkey(x, y, z)); };
  const [wx, wz] = [C - 10, C - 8]; // well: a dry hole with the chest at the bottom
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { put(wx + i, 31, wz + j, i || j ? 'cobblestone' : 'air'); put(wx + i, 34, wz + j, 'wood_slab'); if (i && j) for (let y = 32; y <= 33; y++) put(wx + i, y, wz + j, 'fence'); }
  chest(wx, 30, wz);
  const [tx, tz] = [C + 12, C - 12], ring = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]; // tall tree with steps winding up the trunk
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let y = 42; y <= 47; y++) if (Math.hypot(i, j, (y - 45) * 1.3) < 3.4) put(tx + i, y, tz + j, 'leaf');
  for (let y = 32; y <= 46; y++) put(tx, y, tz, 'log');
  for (let i = 0; i < 12; i++) { const [a, b] = ring[i % 8]; put(tx + a, 32 + i, tz + b, 'wood'); put(tx + a, 33 + i, tz + b, 'air'); put(tx + a, 34 + i, tz + b, 'air'); }
  ring.forEach(([a, b], i) => { if (i !== 2 && i !== 3) { put(tx + a, 44, tz + b, 'wood'); put(tx + a, 45, tz + b, 'air'); put(tx + a, 46, tz + b, 'air'); } }); chest(tx, 45, tz - 1);
  const [lx, lz] = [C - 14, C + 14]; // lighthouse, the chest inside on the ground
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const d = Math.hypot(i, j); if (d > 1.5 && d <= 2.6) for (let y = 32; y <= 45; y++) put(lx + i, y, lz + j, y % 4 < 2 ? 'white_wool' : 'red_wool'); if (d <= 2.6) { put(lx + i, 46, lz + j, d > 1.5 ? 'light_block' : 'air'); put(lx + i, 47, lz + j, 'red_wool'); } }
  for (let y = 32; y <= 33; y++) put(lx + 2, y, lz, 'air'); chest(lx, 32, lz);
  for (let x = C + 26; x <= C + 40; x++) for (let z = C + 4; z <= C + 6; z++) { put(x, 31, z, 'wood'); if (z !== C + 5 && x % 3 === 0) put(x, 32, z, 'fence'); } // dock, the chest under its end
  chest(C + 40, 28, C + 5);
  const [xx, xz] = [C - 4, C + 27]; for (let k = -2; k <= 2; k++) { put(xx + k, 31, xz + k, 'red_wool'); put(xx + k, 31, xz - k, 'red_wool'); } chest(xx, 32, xz);
  const keep = [[wx, wz], [tx, tz], [lx, lz], [C, C + 4]];
  for (let k = 0; k < 70; k++) { const a = r() * 6.283, d = 4 + r() * (ISLE - 10), x = Math.round(C + Math.cos(a) * d), z = Math.round(C + Math.sin(a) * d); if (keep.some(([u, v]) => Math.hypot(x - u, z - v) < 6)) continue;
    keep.push([x, z]); for (let y = 32; y < 36; y++) put(x, y, z, 'log'); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let y = 0; y < 3; y++) if (Math.abs(i) + Math.abs(j) + y < 4 && (i || j || y > 1)) put(x + i, 35 + y, z + j, 'leaf'); }
  return { spawn: [C + .5, 32, C + 6.5], yaw: 0, floor: 10, time: 100, npcs: [['captain', C + .5, 32, C + 2.5, 1]], treasure: spots, par: 150, cover: [C + .5, 32, C + 7.5, -.5, .12, 1] };
}

// Speed builder: copy the model on the left plot onto your own plot on the right before the time runs out. Each round the model grows.
function speedMap(level, put) {
  const plots = [[3, 3], [11, 3]], S = 5;
  for (let x = 0; x <= 18; x++) for (let z = 0; z <= 16; z++) {
    const plot = plots.find(([a, b]) => x >= a - 1 && x <= a + S && z >= b - 1 && z <= b + S), edge = plot && (x < plot[0] || x >= plot[0] + S || z < plot[1] || z >= plot[1] + S);
    put(x, 39, z, 'stone'); put(x, 40, z, plot ? (edge ? 'light_block' : 'white_clay') : (x + z) & 1 ? 'stone' : 'cobblestone');
    if (x === 0 || z === 0 || x === 18 || z === 16) put(x, 41, z, 'fence');
  }
  return { spawn: [9.5, 41, 12.5], yaw: 0, floor: 30, time: 90, plots, size: S, tall: 3, rounds: [40, 60, 80], hot: COLORS.map(c => ({ k: c + '_wool', n: 64 })), par: 100, cover: [9.5, 41, 12.5, 0, .25, 1] };
}

// Tycoons: coins come by hand (the pit or the fields) and from what you buy. Each pad on the floor buys one part; a gold box gathers the income.
const TY_VAL = { stone: 1, coal_ore: 3, iron_ore: 6, gold_ore: 15, diamond_ore: 40, wheat_crop: 4, carrot_crop: 9, corn_crop: 16 }, TY_GROW = { wheat_crop: 1, carrot_crop: 1.3, corn_crop: 1.6 };
function tycoonMap(theme, put) {
  const W = 34, mine = theme === 'mine', spots = [], col = [9, 26];
  const box = (x0, y0, z0, x1, y1, z1, k, keep) => { const c = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (!keep || keep(x, y, z)) c.push([x, y, z, k]); return c; };
  const rim = (x0, z0, x1, z1) => (x, y, z) => x === x0 || x === x1 || z === z0 || z === z1;
  for (let x = 0; x < W; x++) for (let z = 0; z < W; z++) {
    put(x, 39, z, mine ? 'bedrock' : 'dirt');
    if (mine) { const pit = x >= 4 && x <= 11 && z >= 4 && z <= 11, ring = x >= 3 && x <= 12 && z >= 3 && z <= 12; put(x, 40, z, pit ? 'stone' : ring ? 'light_block' : (x + z) & 1 ? 'stone' : 'cobblestone'); if (pit) spots.push([x, 40, z, 'ore']); }
    else { const f = x >= 4 && x <= 9 && z >= 4 && z <= 7; put(x, 40, z, f ? 'farmland_wet' : 'grass'); if (f) { put(x, 41, z, 'wheat_crop'); spots.push([x, 41, z, 'wheat_crop']); } }
    if (x === 0 || z === 0 || x === W - 1 || z === W - 1) put(x, 41, z, 'fence');
  }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) put(col[0] + i, 40, col[1] + j, 'gold_block');
  let pads;
  if (mine) {
    const drill = (cx, cz) => [...box(cx - 1, 41, cz - 1, cx + 1, 41, cz + 1, 'iron_block', (x, y, z) => x !== cx || z !== cz), ...box(cx, 41, cz, cx, 43, cz, 'steel_block'), [cx, 44, cz, 'lantern']];
    const smelter = [...box(28, 41, 4, 30, 43, 6, 'bronze_block'), [29, 44, 5, 'magma'], [29, 42, 6, 'magma']];
    const tower = [...box(3, 41, 16, 7, 44, 20, 'stone', (x, y, z) => rim(3, 16, 7, 20)(x, y, z) && !(z === 20 && x === 5 && y < 43)), ...[[3, 16], [7, 16], [3, 20], [7, 20]].flatMap(([x, z]) => box(x, 41, z, x, 48, z, 'gold_block')), ...box(3, 49, 16, 7, 49, 20, 'iron_block'), [5, 50, 18, 'diamond_block'], [5, 51, 18, 'lantern']];
    pads = [
      { n: 'drill1', cost: 15, inc: 1, cells: drill(16, 6), fx: [16, 44, 6, 'stone'] },
      { n: 'coal', cost: 40, ores: ['coal_ore', 'coal_ore'], cells: [[12, 41, 5, 'coal_ore']] },
      { n: 'drill2', cost: 90, need: [0], inc: 3, cells: drill(20, 6), fx: [20, 44, 6, 'coal_ore'] },
      { n: 'iron', cost: 160, need: [1], ores: ['iron_ore', 'iron_ore'], cells: [[12, 41, 7, 'iron_ore']] },
      { n: 'regrow', cost: 260, need: [3], regrow: 3, cells: [[3, 41, 3, 'lantern'], [12, 41, 3, 'lantern'], [3, 41, 12, 'lantern'], [12, 41, 12, 'lantern']] },
      { n: 'pick2', cost: 420, need: [2], mult: 2, tool: 'iron_pickaxe' },
      { n: 'drill3', cost: 750, need: [5], inc: 10, cells: drill(24, 6), fx: [24, 44, 6, 'iron_ore'] },
      { n: 'gold', cost: 1100, need: [4], ores: ['gold_ore', 'gold_ore'], cells: [[12, 41, 9, 'gold_ore']] },
      { n: 'smelter', cost: 1700, need: [6], inc: 25, cells: smelter, fx: [29, 45, 5, 'magma'] },
      { n: 'diamond', cost: 2600, need: [7], ores: ['diamond_ore'], cells: [[12, 41, 11, 'diamond_ore']] },
      { n: 'pick3', cost: 4000, need: [9], mult: 3, tool: 'diamond_pickaxe' },
      { n: 'tower', cost: 8000, need: [8, 10], goal: true, cells: tower }
    ];
  } else {
    const field = (x0, z0, x1, z1, k) => ({ cells: box(x0, 40, z0, x1, 40, z1, 'farmland_wet'), spots: box(x0, 41, z0, x1, 41, z1, k) }), pen = (x0, z0, x1, z1) => box(x0, 41, z0, x1, 41, z1, 'fence', rim(x0, z0, x1, z1));
    const mill = [...box(28, 41, 3, 30, 46, 5, 'wood'), [29, 45, 6, 'log'], ...box(29, 46, 6, 29, 48, 6, 'white_wool'), ...box(29, 42, 6, 29, 44, 6, 'white_wool'), ...box(26, 45, 6, 28, 45, 6, 'white_wool'), ...box(30, 45, 6, 32, 45, 6, 'white_wool')];
    const bakery = [...box(27, 41, 9, 32, 43, 13, 'red_clay', (x, y, z) => rim(27, 9, 32, 13)(x, y, z) && !(z === 13 && (x === 29 || x === 30) && y < 43)), ...box(27, 44, 9, 32, 44, 13, 'wood'), ...box(31, 45, 10, 31, 46, 10, 'cobblestone')];
    const bees = [[27, 41, 17, 'beehive'], [29, 41, 17, 'beehive'], [31, 41, 17, 'beehive'], [28, 41, 16, 'flower_yellow'], [30, 41, 16, 'flower_blue'], [28, 41, 18, 'flower_purple'], [30, 41, 18, 'flower_yellow'], [32, 41, 18, 'flower_blue']];
    const house = [...box(2, 41, 15, 9, 44, 20, 'wood', (x, y, z) => rim(2, 15, 9, 20)(x, y, z) && !(z === 20 && x >= 5 && x <= 6 && y <= 42)), [2, 42, 17, 'glass'], [2, 42, 18, 'glass'], [9, 42, 17, 'glass'], [9, 42, 18, 'glass'], ...box(1, 45, 14, 10, 45, 21, 'red_clay'), ...box(3, 46, 16, 8, 46, 19, 'red_clay'), [5, 47, 17, 'lantern']];
    pads = [
      { n: 'coop', cost: 20, inc: 1, cells: pen(20, 3, 25, 8), mobs: [['chicken', 21.5, 41, 4.5], ['chicken', 23.5, 41, 6.5], ['chicken', 22.5, 41, 5.5]] },
      { n: 'field2', cost: 50, ...field(4, 9, 9, 12, 'wheat_crop') },
      { n: 'water', cost: 120, need: [1], grow: .6, cells: box(3, 40, 4, 3, 40, 12, 'water') },
      { n: 'carrot', cost: 220, need: [1], ...field(12, 4, 17, 8, 'carrot_crop') },
      { n: 'cows', cost: 380, need: [0], inc: 4, cells: pen(20, 11, 26, 17), mobs: [['cow', 22.5, 41, 13.5], ['cow', 24.5, 41, 15.5]] },
      { n: 'mill', cost: 650, need: [4], inc: 9, cells: mill, fx: [29, 45, 6, 'white_wool'] },
      { n: 'seeds2', cost: 950, need: [3], mult: 2 },
      { n: 'bakery', cost: 1500, need: [5], inc: 20, cells: bakery, fx: [31, 47, 10, 'cobblestone'] },
      { n: 'corn', cost: 2100, need: [6], ...field(12, 10, 17, 13, 'corn_crop') },
      { n: 'bees', cost: 3000, need: [7], inc: 32, cells: bees, fx: [29, 42, 17, 'flower_yellow'] },
      { n: 'seeds3', cost: 4500, need: [8], mult: 3 },
      { n: 'house', cost: 8000, need: [9, 10], goal: true, cells: house }
    ];
  }
  pads.forEach((p, i) => { p.at = [14 + i % 4 * 4, 21 + (i / 4 | 0) * 4]; });
  return { spawn: [11.5, 41, 30.5], yaw: 0, floor: 30, time: 80, par: 600, ty: { pads, spots, collector: col, pool: ['stone', 'stone', 'stone', 'stone'], regrow: 6, grow: 10, tool: mine ? 'wood_pickaxe' : null, hint: mine ? 'tyhint_mine' : 'tyhint_farm' }, cover: [11.5, 41, 30.5, 0, .25, 1] };
}

const Mini = {
  prog: (() => { try { return JSON.parse(localStorage.getItem('wynox-games')) || {}; } catch { return {}; } })(),
  keep() { try { localStorage.setItem('wynox-games', JSON.stringify(this.prog)); } catch { } },
  open(g) { const i = GAMES.indexOf(g), prev = GAMES[i - 1]; return !g.level || g.level === 1 || !!this.prog[prev.id]?.stars; },
  play(id, fresh) {
    const g = GAME[id]; if (!g) return; if (fresh && this.prog[id]?.run) { delete this.prog[id].run; this.keep(); }
    const m = { id: 'game-' + id, name: T('game_' + id), seed: 7, mode: 'survival', type: 'game', game: id, played: Date.now(), hot: [] };
    Game.enter(m, new Map()); const map = G.w.map; G.hot = Object.assign(Array(8).fill(null), (map.hot || []).map(s => ({ ...s })));
    G.game = { ...g, map, t: 0, fails: 0, out: 0, n: 0, cp: map.spawn, cps: 0, done: false, gone: new Map(), wait: ['tntrun', 'spleef', 'boatrace', 'speedbuild'].includes(g.kind) ? 3 : 0, gate: 0, lap: -1, found: new Set(), penned: 0, wave: 0, fight: false, foes: 0, opened: 0 };
    G.p.yaw = map.yaw; G.time = map.time;
    if (map.boat) { const b = newBoat(...map.boat, map.yaw); G.boats.push(b); G.p.boat = b; G.game.boat = b; }
    for (const [x, y, z] of map.bots || []) G.w.mobs.push(Object.assign(newMob('villager', x, y, z, Math.random() * 360), { bot: 2.2, job: Math.random() * VILLAGER_JOBS.length | 0, run: 1e9, kept: true, dig: 90 + Math.random() * 90 | 0 }));
    for (const [x, y, z, t] of map.signs || []) G.signs.set(pkey(x, y, z), { t: t.startsWith('sign_') ? T(t) : t });
    for (const [x, y, z, items] of map.boxes || []) { const b = newBox('chest'); items.forEach(([k, n], i) => { b.s[i * 7 % 24] = { k, n }; }); G.boxes.set(pkey(x, y, z), b); }
    for (const [x, y, z] of map.sheep || []) G.w.mobs.push(Object.assign(newMob('sheep', x, y, z, Math.random() * 360), { kept: true }));
    for (const [who, x, y, z, job] of map.npcs || []) G.w.mobs.push(Object.assign(newMob('villager', x, y, z, 0), { npc: who, job, kept: true, pause: 1e9 }));
    if (map.npcs) setTimeout(() => G.game?.id === id && UI.toast(T('gm_talk_hint')), 1500);
    $('#gamehud').hidden = false; $('#gh-name').textContent = T('game_' + id); this.hud();
  },
  use(h, it) { // right click on a block during a minigame; true when the game took it
    const q = G.game, b = blk(h.c); if (!q || q.done) return false;
    if (b.id === ID.locked_door) { if (it?.key !== 'key') { UI.toast(T('gm_need_key'), 'bad'); Sfx.play('no'); return true; } const z = q.map.puzzles.find(z => z.type === 'key' && !z.done); if (z) this.unlock(z); Inv.useOne(); return true; }
    if (q.kind === 'treasure' && b.box) {
      const k = pkey(h.x, h.y, h.z); if (!q.map.treasure.includes(k)) return false; if (q.found.has(k)) return true;
      q.found.add(k); Game.edit([[h.x, h.y, h.z, 0]]); Game.bitsAt(h.x, h.y, h.z, blk(mk(ID.gold_block)), 18); Sfx.play('goal'); this.hud();
      if (q.found.size === q.map.treasure.length) this.end(true);
      else { UI.toast(`${T('gm_found')} ${q.found.size}/${q.map.treasure.length}`, 'goal'); setTimeout(() => G.game === q && UI.toast(`${T('npc_captain')}: ${T('clue_' + this.clue(q))}`), 1400); }
      return true;
    }
    return false;
  },
  clue(q) { return q.map.treasure.findIndex(k => !q.found.has(k)); },
  talk(e) { // right click on an animal or villager in a minigame: villagers with a role speak, nobody gets fed or trades
    const q = G.game, p = G.p; if (!q || !e.npc) return; e.yaw = Math.atan2(p.x - e.x, -(p.z - e.z)) / RAD; Sfx.play('hmm'); let say;
    if (q.kind === 'herd') say = T('gm_herd_talk');
    else if (q.kind === 'treasure') say = T('clue_' + Math.max(0, this.clue(q)));
    else if (q.kind === 'defense') { if (q.done) return; if (q.fight) say = T('gm_guard_busy'); else { say = T('gm_guard_go'); this.wave(); } }
    if (say) UI.toast(`${T('npc_' + e.npc)}: ${say}`);
  },
  wave() {
    const q = G.game, [cx, cy, cz, R] = q.map.ring; q.wave++; q.fight = true;
    for (const [t, n] of q.map.waves[q.wave - 1]) for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; G.w.mobs.push(Object.assign(newMob(t, cx + Math.sin(a) * R, cy, cz + Math.cos(a) * R, 0), { kept: true, foe: true })); }
    UI.toast(`${T('gm_wave')} ${q.wave}/${q.map.waves.length}`, 'bad'); Sfx.play('growl'); this.hud();
  },
  solved(z) {
    const w = G.w, on = c => !!(meta(w.get(...c)) & 4);
    if (z.type === 'key') return w.get(...z.gate[0]) === 0;
    if (z.type === 'levers') return z.levers.every((c, i) => on(c) === z.want[i]);
    if (z.type === 'button') return on(z.button);
    if (z.type === 'altar') { const b = G.boxes.get(pkey(...z.box)); return !!b && b.s.reduce((n, s) => n + (s?.k === z.item ? s.n || 1 : 0), 0) >= z.n; }
    if (z.type === 'order') { // buttons pressed in the right order; a wrong one starts it over
      z.was ||= z.buttons.map(() => false); z.at ||= 0;
      z.buttons.forEach((c, i) => { const v = on(c); if (v && !z.was[i]) { if (z.want[z.at] === i) { z.at++; Sfx.note(z.at * 4); } else { z.at = z.want[0] === i ? 1 : 0; UI.toast(T('gm_wrong'), 'bad'); Sfx.play('no'); } } z.was[i] = v; });
      return z.at >= z.want.length;
    }
    return false;
  },
  unlock(z) { // a puzzle gate goes away
    const q = G.game, b = blk(G.w.get(...z.gate[0])); z.done = true; q.opened++;
    for (const c of z.gate) Game.bitsAt(...c, b, 10); Game.edit(z.gate.map(c => [...c, 0])); UI.toast(T('gm_door_open'), 'goal'); Sfx.play('piston'); this.hud();
  },
  fail() { // back to the last checkpoint
    const q = G.game, p = G.p; if (!q || q.done) return; q.fails++;
    Object.assign(p, newPlayer(...q.cp), { yaw: q.map.yaw }); Game.wash = 0.45; Sfx.play('poof'); this.hud();
  },
  buildable(x, y, z) { // speed builder: only your own plot takes blocks, and not between rounds
    const q = G.game; if (!q || q.done || q.kind !== 'speedbuild' || q.gap > 0 || q.round === undefined) return false; const [px, pz] = q.map.plots[1], S = q.map.size;
    return x >= px && x < px + S && z >= pz && z < pz + S && y >= 41 && y < 41 + q.map.tall;
  },
  round(i) { // speed builder: both plots are cleared and a new model goes up
    const q = G.game, [[mx, mz], [px, pz]] = q.map.plots, S = q.map.size, s = i + 3, o = S - s >> 1, clear = [], model = [];
    const pal = [...COLORS].sort(() => Math.random() - .5).slice(0, i + 2), a = 1 + Math.random() * 2 | 0, b = Math.random() * 3 | 0;
    for (let x = 0; x < S; x++) for (let z = 0; z < S; z++) for (let y = 0; y < q.map.tall; y++) clear.push([mx + x, 41 + y, mz + z, 0], [px + x, 41 + y, pz + z, 0]);
    q.want = new Map();
    for (let x = 0; x < s; x++) for (let z = 0; z < s; z++) {
      const h = i === 0 ? 1 : i === 1 ? 1 + (Math.random() < .4) : Math.random() < .15 ? 0 : 1 + (Math.random() < .45) + (Math.random() < .25);
      for (let y = 0; y < h; y++) { const id = ID[pal[(x * a + z * b + y) % pal.length] + '_wool']; q.want.set(`${x + o},${y},${z + o}`, id); model.push([mx + x + o, 41 + y, mz + z + o, mk(id)]); }
    }
    Game.edit(clear); Game.edit(model); q.round = i; q.left = q.map.rounds[i]; q.gap = 0;
    G.hot = Object.assign(Array(8).fill(null), q.map.hot.map(s => ({ ...s }))); UI.toast(`${T('gm_round')} ${i + 1}/${q.map.rounds.length}`, 'goal'); Sfx.play('goal'); this.hud();
  },
  built(q) { // speed builder: your plot matches the model block for block
    const [px, pz] = q.map.plots[1], S = q.map.size;
    for (let x = 0; x < S; x++) for (let z = 0; z < S; z++) for (let y = 0; y < q.map.tall; y++) if ((G.w.get(px + x, 41 + y, pz + z) & 255) !== (q.want.get(`${x},${y},${z}`) || 0)) return false;
    return true;
  },
  tyOpen(i) { const ty = G.game.ty, p = G.game.map.ty.pads[i]; return !ty.bought.has(i) && (p.need || []).every(n => ty.bought.has(n)); },
  tyStart() { // a tycoon starts, or goes on from where it was left
    const q = G.game, d = q.map.ty, run = this.prog[q.id]?.run; q.spots = new Map(); q.t = run?.t || 0;
    q.ty = { money: run?.money || 0, bank: run?.bank || 0, bought: new Set(), inc: 0, mult: 1, regrow: d.regrow, grow: d.grow, pool: [...d.pool], warned: -1, cols: [], under: d.pads.map(p => [0, 1, 2, 3].map(k => [p.at[0] + (k & 1), 40, p.at[1] + (k >> 1), G.w.get(p.at[0] + (k & 1), 40, p.at[1] + (k >> 1))])) };
    for (const [x, y, z, t] of d.spots) q.spots.set(pkey(x, y, z), { c: [x, y, z], type: t, at: 0 });
    if (d.tool) G.hot[0] = { k: d.tool };
    for (const i of run?.bought || []) this.tyApply(i);
    this.tyPads(); this.hud(); UI.toast(T(d.hint));
  },
  tyApply(i) { // what a pad gives, when bought or when a saved tycoon comes back
    const q = G.game, ty = q.ty, p = q.map.ty.pads[i]; ty.bought.add(i);
    if (p.cells) Game.edit(p.cells.map(([x, y, z, k]) => [x, y, z, mk(ID[k])]));
    for (const [x, y, z, t] of p.spots || []) { q.spots.set(pkey(x, y, z), { c: [x, y, z], type: t, at: q.t }); Game.edit([[x, y, z, mk(ID[t])]]); }
    ty.pool.push(...p.ores || []); ty.inc += p.inc || 0; if (p.mult) ty.mult = p.mult; if (p.regrow) ty.regrow = p.regrow; if (p.grow) ty.grow *= p.grow; if (p.tool) G.hot[0] = { k: p.tool };
    for (const [t, x, y, z] of p.mobs || []) G.w.mobs.push(Object.assign(newMob(t, x, y, z, Math.random() * 360), { kept: true, bot: 1 })); // bot: hits do no harm
  },
  tyBuy(i) {
    const q = G.game, ty = q.ty, p = q.map.ty.pads[i]; ty.money -= p.cost; this.tyApply(i); this.tyPads();
    Sfx.play('goal'); UI.toast(`${T('gm_bought')}: ${T('ty_' + p.n)}`, 'goal'); if (p.goal) return this.end(true); this.tySave(); this.hud();
  },
  tyPads() { // open pads are green when you can pay, red when not; the rest show the floor
    const q = G.game, ty = q.ty, out = [];
    q.map.ty.pads.forEach((p, i) => { const k = this.tyOpen(i) ? (ty.money >= p.cost ? 'green_wool' : 'red_wool') : ''; if (ty.cols[i] === k) return; ty.cols[i] = k; for (const [x, y, z, c] of ty.under[i]) out.push([x, y, z, k ? mk(ID[k]) : c]); });
    if (out.length) Game.edit(out);
  },
  tyGrow() { // mined blocks grow back from the pool, crops ripen
    const q = G.game, ty = q.ty, p = G.p, out = [];
    for (const s of q.spots.values()) {
      const [x, y, z] = s.c, c = G.w.get(x, y, z);
      if (s.type === 'ore') { if (c === 0 && q.t >= s.at && !(Math.floor(p.x) === x && Math.floor(p.z) === z && Math.abs(p.y - y) < 2)) out.push([x, y, z, mk(ID[ty.pool[Math.random() * ty.pool.length | 0]])]); }
      else if (c === 0) { s.at = q.t; out.push([x, y, z, mk(ID[s.type])]); }
      else { const st = Math.min(3, Math.floor((q.t - s.at) * 3 / (ty.grow * TY_GROW[s.type]))); if ((c & 255) === ID[s.type] && meta(c) < st) out.push([x, y, z, mk(ID[s.type], st)]); }
    }
    if (out.length) Game.edit(out);
  },
  harvest(h) { // tycoon: a block in the pit or a ripe crop turns into coins
    const q = G.game, ty = q.ty, s = ty && h && q.spots.get(pkey(h.x, h.y, h.z)), b = s && blk(h.c); if (!b || !b.id || s.type !== 'ore' && meta(h.c) < 3) return;
    ty.money += (TY_VAL[b.key] || 1) * ty.mult; Game.bitsAt(h.x, h.y, h.z, b, 8); Sfx.hit(b.snd || 'dirt', 'break'); G.p.swing = 1;
    if (s.type === 'ore') { Game.edit([[h.x, h.y, h.z, 0]]); s.at = q.t + ty.regrow; } else { Game.edit([[h.x, h.y, h.z, mk(b.id)]]); s.at = q.t; }
    this.hud();
  },
  tySave() { const q = G.game, ty = q.ty; if (!ty || q.done) return; this.prog[q.id] = { ...this.prog[q.id], run: { money: ty.money, bank: ty.bank, bought: [...ty.bought], t: q.t } }; this.keep(); },
  dig(h) { // spleef: the shovel takes snow in one hit; speed builder: a block on your own plot goes in one hit
    const q = G.game, b = h && blk(h.c); if (q?.kind === 'tycoon' && !q.done) return this.harvest(h); if (!q || q.done || !b || (q.kind === 'spleef' ? b.id !== ID.snow : !this.buildable(h.x, h.y, h.z))) return;
    Game.edit([[h.x, h.y, h.z, 0]]); Game.bitsAt(h.x, h.y, h.z, b, 8); Sfx.hit(b.snd || 'dirt', 'break'); G.p.swing = 1;
  },
  take(x, y, z) { // tnt run: the block goes a moment after someone steps on it
    const q = G.game, k = pack(x, y, z); if (!q.gone.has(k) && G.w.get(x, y, z) === mk(ID.tnt)) q.gone.set(k, q.n + 15);
  },
  step(e) { // the block right under the middle goes; standing on an edge, the ones holding you up go
    const y = Math.floor(e.y - 0.05), x = Math.floor(e.x), z = Math.floor(e.z);
    if (G.w.get(x, y, z) === mk(ID.tnt)) return this.take(x, y, z); for (const c of this.under(e)) this.take(...c);
  },
  under(e, r = 0.3) { const out = []; for (const dx of [-r, r]) for (const dz of [-r, r]) out.push([Math.floor(e.x + dx), Math.floor(e.y - 0.05), Math.floor(e.z + dz)]); return out; },
  tick() {
    const q = G.game, p = G.p, w = G.w; if (!q || G.loading) return;
    G.time = q.map.time; G.sky = { on: false, t: 9999 }; G.rain = 0; p.food = 20; if (q.done) return;
    for (const m of w.mobs) if (m.npc) { m.pause = 1e9; if (Math.hypot(p.x - m.x, p.z - m.z) < 8) m.yaw = Math.atan2(p.x - m.x, -(p.z - m.z)) / RAD; } // villagers with a role stay put and watch you
    if (q.wait > 0) { // countdown: nothing counts yet
      const s = Math.ceil(q.wait); q.wait -= STEP; if (q.boat) q.boat.v = 0;
      if (Math.ceil(q.wait) !== s) { if (q.wait <= 0) { UI.toast(T('gm_go'), 'goal'); Sfx.play('goal'); } else Sfx.play('click'); this.hud(); } return;
    }
    q.n++; q.t += STEP; if (q.n % 6 === 0) this.hud();
    const under = p.ground ? w.block(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z)) : null;
    if (q.kind === 'parkour') {
      if (p.y < q.map.floor || under?.id === ID.magma) return this.fail();
      if (under?.id === ID.checkpoint) { const c = [Math.floor(p.x), Math.floor(p.y - .1), Math.floor(p.z)], k = c.join(); if (k !== q.cpKey) { q.cpKey = k; q.cp = [c[0] + .5, c[1] + 1, c[2] + .5]; q.cps++; UI.toast(T('gm_checkpoint'), 'goal'); Sfx.play('goal'); } }
      if (under?.id === ID.finish) this.end(true);
    }
    else if (q.kind === 'dropper') { if (p.wet) return this.end(true); if ((p.ground && p.y < q.map.spawn[1] - 1.5) || p.y < q.map.floor) this.fail(); }
    else if (q.kind === 'boatrace') {
      if (!p.boat) p.boat = q.boat; const [gx, gz] = q.map.gates[q.gate];
      if (Math.hypot(p.x - gx, p.z - gz) < 5) { if (q.gate === 0) { q.lap++; if (q.lap >= q.map.laps) return this.end(true); if (q.lap > 0) { UI.toast(`${T('gm_lap')} ${q.lap + 1}/${q.map.laps}`, 'goal'); Sfx.play('goal'); } } q.gate = (q.gate + 1) % q.map.gates.length; }
    }
    else if (q.kind === 'escape') { for (const z of q.map.puzzles) if (!z.done && this.solved(z)) this.unlock(z); if (under?.id === ID.finish) this.end(true); }
    else if (q.kind === 'herd') {
      const lure = Game.item()?.key === 'wheat', [x0, z0, x1, z1] = q.map.pen;
      for (const m of w.mobs) if (m.type === 'sheep' && !m.penned) {
        if (m.x > x0 + .3 && m.x < x1 - .3 && m.z > z0 + .3 && m.z < z1 - .3) { m.penned = true; m.pause = 1e9; q.penned++; Game.hearts(m); Sfx.play('goal'); UI.toast(`${T('gm_sheep_in')} (${q.penned}/${q.map.sheep.length})`, 'goal'); this.hud(); if (q.penned === q.map.sheep.length) return this.end(true); continue; }
        const d = Math.hypot(p.x - m.x, p.z - m.z); m.bot = 1; if (lure && d < 10 && d > 1.6) { m.yaw = Math.atan2(p.x - m.x, -(p.z - m.z)) / RAD; m.pause = 0; m.bot = 1.8; } // sheep follow wheat
      }
      for (const m of w.mobs) if (m.penned) m.pause = 1e9;
    }
    else if (q.kind === 'defense') {
      const foes = w.mobs.filter(m => m.foe && !m.dying); q.foes = foes.length;
      if (q.fight && !foes.length) { q.fight = false; if (q.wave >= q.map.waves.length) return this.end(true); p.hp = Math.min(20, p.hp + 8); UI.toast(T('gm_wave_clear'), 'goal'); Sfx.play('goal'); this.hud(); }
    }
    else if (q.kind === 'tntrun' || q.kind === 'spleef') { // the last one standing wins
      const bots = w.mobs.filter(m => m.bot && !m.dying);
      for (const m of bots) {
        m.pause = 0; m.run = 1e9;
        if (q.kind === 'tntrun') {
          if (m.vy === 0) this.step(m);
          m.chase = true; if (q.n % 3 === 0) { const y = Math.floor(m.y - .05), ok = a => [.7, 1.5, 2.4].every(s => { const x = Math.floor(m.x + Math.sin(a * RAD) * s), z = Math.floor(m.z - Math.cos(a * RAD) * s); return w.get(x, y, z) === mk(ID.tnt) && !q.gone.has(pack(x, y, z)); }); const a = [0, 45, -45, 90, -90, 135, -135, 180].map(d => m.yaw + d).find(ok); if (a !== undefined) m.yaw = a; } /* rivals look for floor that is still there */ if (Math.random() < .02) m.yaw += (Math.random() - .5) * 120; }
        else if (--m.dig <= 0) {
          m.dig = 70 + Math.random() * 90 | 0; const far = Math.hypot(p.x - m.x, p.z - m.z); m.yaw = Math.atan2(p.x - m.x, -(p.z - m.z)) / RAD + (Math.random() - .5) * 60;
          if (far < 6 && p.ground) { const x = Math.floor(p.x) + (Math.random() < .3 ? 0 : Math.round(Math.random() * 2 - 1)), z = Math.floor(p.z) + (Math.random() < .3 ? 0 : Math.round(Math.random() * 2 - 1)), y = Math.floor(p.y - .1), c = w.get(x, y, z);
            if (c === mk(ID.snow) && !this.under(m).some(u => u[0] === x && u[2] === z)) { Game.edit([[x, y, z, 0]]); Game.bitsAt(x, y, z, blk(c), 8); Sfx.hit('snow', 'break'); } }
        }
        if (m.y < q.map.floor || isWet(Math.max(0, w.get(Math.floor(m.x), Math.floor(m.y + .1), Math.floor(m.z))))) { Game.vanish(m); q.out++; UI.toast(`${T('gm_rival_out')} (${q.out}/${q.map.bots.length})`, 'goal'); if (q.out === q.map.bots.length) return this.end(true); }
      }
      if (q.kind === 'tntrun' && p.ground) this.step(p);
      for (const [k, t] of q.gone) if (t <= q.n) { q.gone.delete(k); const [x, y, z] = unpack(k); if (w.get(x, y, z) === mk(ID.tnt)) { Game.edit([[x, y, z, 0]]); if (Math.random() < .5) Game.bitsAt(x, y, z, blk(mk(ID.tnt)), 4); } }
      if (p.y < q.map.floor || p.wet) this.end(false);
    }
    else if (q.kind === 'tycoon') {
      if (!q.ty) return this.tyStart();
      const ty = q.ty, d = q.map.ty, fx = Math.floor(p.x), fz = Math.floor(p.z), on = ([x, z]) => p.ground && fx >= x && fx <= x + 1 && fz >= z && fz <= z + 1;
      ty.bank += ty.inc * STEP; if (p.y < q.map.floor) return this.fail();
      if (on(d.collector) && ty.bank >= 1) { const n = Math.floor(ty.bank); ty.bank -= n; ty.money += n; UI.toast(`${T('gm_collected')}: +${n}`, 'goal'); Sfx.play('craft'); this.hud(); }
      const i = d.pads.findIndex((pd, i) => this.tyOpen(i) && on(pd.at));
      if (i < 0) ty.warned = -1; else if (ty.money >= d.pads[i].cost) { this.tyBuy(i); if (q.done) return; } else if (ty.warned !== i) { ty.warned = i; UI.toast(T('gm_poor'), 'bad'); Sfx.play('no'); }
      if (q.n % 10 === 0) this.tyGrow();
      if (q.n % 30 === 0) this.tyPads();
      if (q.n % 60 === 0) for (const k of ty.bought) { const f = d.pads[k].fx; if (f) Game.bitsAt(f[0], f[1], f[2], blk(mk(ID[f[3]])), 5); }
      if (q.n % 120 === 0) this.tySave();
    }
    else if (q.kind === 'speedbuild') {
      if (p.y < q.map.floor) return this.fail();
      if (q.round === undefined) return this.round(0);
      if (q.gap > 0) { if ((q.gap -= STEP) <= 0) this.round(q.round + 1); return; }
      if ((q.left -= STEP) <= 0) { q.left = 0; return this.end(false); }
      if (q.n % 10 === 0 && this.built(q)) { if (q.round + 1 >= q.map.rounds.length) return this.end(true); q.gap = 1.5; UI.toast(T('gm_built'), 'goal'); Sfx.play('goal'); this.hud(); }
    }
  },
  stars(q, win) {
    if (q.kind === 'tntrun' || q.kind === 'spleef') return q.out;
    if (!win) return 0; if (q.kind === 'defense') return G.p.hp >= 14 ? 3 : G.p.hp >= 7 ? 2 : 1; if (q.kind === 'dropper') return q.fails === 0 ? 3 : q.fails <= 3 ? 2 : 1;
    return q.t <= q.map.par * 1.3 ? 3 : q.t <= q.map.par * 1.8 ? 2 : 1;
  },
  end(win) {
    const q = G.game; if (q.done) return; q.done = true; const stars = this.stars(q, win), old = this.prog[q.id] || {}, time = Math.round(q.t * 10) / 10;
    const rec = { stars: Math.max(old.stars || 0, stars), best: old.best ?? null }; if (stars && (q.kind === 'tntrun' || q.kind === 'spleef' ? time > (old.best || 0) : old.best == null || time < old.best)) rec.best = time;
    this.prog[q.id] = rec; this.keep(); Sfx.play(win ? 'goal' : 'dead'); this.hud();
    setTimeout(() => { if (G.game !== q) return; Game.free(); UI.gameResult(q, win, stars, time, rec); }, 700);
  },
  clock(t) { const m = Math.floor(t / 60), s = (t % 60).toFixed(1); return m ? `${m}:${s.padStart(4, '0')}` : `${s} s`; },
  hud() {
    const q = G.game; if (!q) return; const bits = [`${T('gm_time')}: ${this.clock(q.t)}`]; if (q.wait > 0) bits.unshift(`${T('gm_ready')} ${Math.ceil(q.wait)}`);
    if (q.kind === 'parkour') bits.push(`${T('gm_checkpoints')}: ${q.cps}/${q.map.cps}`, `${T('gm_falls')}: ${q.fails}`);
    if (q.kind === 'dropper') bits.push(`${T('gm_falls')}: ${q.fails}`);
    if (q.kind === 'boatrace') bits.push(`${T('gm_lap')}: ${Math.max(1, Math.min(q.map.laps, q.lap + 1))}/${q.map.laps}`);
    if (q.map.bots) bits.push(`${T('gm_rivals')}: ${q.map.bots.length - q.out}`);
    if (q.kind === 'escape') bits.push(`${T('gm_doors')}: ${q.opened}/${q.map.puzzles.length}`);
    if (q.kind === 'herd') bits.push(`${T('gm_penned')}: ${q.penned}/${q.map.sheep.length}`);
    if (q.kind === 'tycoon' && q.ty) {
      const ty = q.ty, p = G.p; bits.push(`${T('gm_money')}: ${Math.floor(ty.money)}`, `${T('gm_income')}: ${ty.inc}/s`, `${T('gm_bank')}: ${Math.floor(ty.bank)}`);
      const pads = q.map.ty.pads, i = pads.findIndex((pd, i) => this.tyOpen(i) && Math.hypot(p.x - pd.at[0] - 1, p.z - pd.at[1] - 1) < 3.5); if (i >= 0) bits.push(`${T('ty_' + pads[i].n)}: ${pads[i].cost}`);
    }
    if (q.kind === 'speedbuild') bits.push(`${T('gm_round')}: ${(q.round ?? 0) + 1}/${q.map.rounds.length}`, `${T('gm_left')}: ${Math.ceil(q.left ?? q.map.rounds[0])} s`);
    if (q.kind === 'treasure') bits.push(`${T('gm_treasures')}: ${q.found.size}/${q.map.treasure.length}`);
    if (q.kind === 'defense') bits.push(`${T('gm_wave')}: ${q.wave}/${q.map.waves.length}`, q.fight ? `${T('gm_foes')}: ${q.foes}` : T('gm_talk_guard'));
    $('#gh-info').textContent = bits.join('   ');
  },
  leave() { G.game = null; $('#gamehud').hidden = true; }
};

'use strict';
// Minigames: small maps built in code and played without saving. Each kind has its own rules in Mini.tick.
const GAMES = [
  { id: 'parkour1', kind: 'parkour', level: 1 }, { id: 'parkour2', kind: 'parkour', level: 2 }, { id: 'parkour3', kind: 'parkour', level: 3 },
  { id: 'dropper1', kind: 'dropper', level: 1 }, { id: 'dropper2', kind: 'dropper', level: 2 }, { id: 'dropper3', kind: 'dropper', level: 3 },
  { id: 'tntrun', kind: 'tntrun' }, { id: 'boatrace', kind: 'boatrace' }, { id: 'spleef', kind: 'spleef' }
];
const GAME = Object.fromEntries(GAMES.map(g => [g.id, g]));

function gameMap(id) { // { cells: [[x, y, z, cell]], spawn, yaw, floor, time, ... }
  const g = GAME[id] || GAMES[0], cells = [], put = (x, y, z, k, m = 0) => cells.push([x, y, z, mk(ID[k], m)]);
  const map = { parkour: parkourMap, dropper: dropperMap, tntrun: tntMap, boatrace: raceMap, spleef: spleefMap }[g.kind](g.level, put, rng(7100 + GAMES.indexOf(g)));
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
  return { spawn: [C + .5, 51, C + .5], yaw: Math.PI, floor: 47, time: 85, dig: 'snow', bots };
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

const Mini = {
  prog: (() => { try { return JSON.parse(localStorage.getItem('wynox-games')) || {}; } catch { return {}; } })(),
  keep() { try { localStorage.setItem('wynox-games', JSON.stringify(this.prog)); } catch { } },
  open(g) { const i = GAMES.indexOf(g), prev = GAMES[i - 1]; return !g.level || g.level === 1 || !!this.prog[prev.id]?.stars; },
  play(id) {
    const g = GAME[id]; if (!g) return;
    const m = { id: 'game-' + id, name: T('game_' + id), seed: 7, mode: 'survival', type: 'game', game: id, played: Date.now(), hot: g.kind === 'spleef' ? [{ k: 'diamond_shovel', n: 1 }] : [] };
    Game.enter(m, new Map()); const map = G.w.map;
    G.game = { ...g, map, t: 0, fails: 0, out: 0, n: 0, cp: map.spawn, cps: 0, done: false, gone: new Map(), wait: ['tntrun', 'spleef', 'boatrace'].includes(g.kind) ? 3 : 0, gate: 0, lap: -1 };
    G.p.yaw = map.yaw; G.time = map.time;
    if (map.boat) { const b = newBoat(...map.boat, map.yaw); G.boats.push(b); G.p.boat = b; G.game.boat = b; }
    for (const [x, y, z] of map.bots || []) G.w.mobs.push(Object.assign(newMob('villager', x, y, z, Math.random() * 360), { bot: 2.2, job: Math.random() * VILLAGER_JOBS.length | 0, run: 1e9, kept: true, dig: 90 + Math.random() * 90 | 0 }));
    $('#gamehud').hidden = false; $('#gh-name').textContent = T('game_' + id); this.hud();
  },
  fail() { // back to the last checkpoint
    const q = G.game, p = G.p; if (!q || q.done) return; q.fails++;
    Object.assign(p, newPlayer(...q.cp), { yaw: q.map.yaw }); Game.wash = 0.45; Sfx.play('poof'); this.hud();
  },
  dig(h) { // spleef: the shovel takes snow in one hit
    const q = G.game, b = h && blk(h.c); if (!q || q.done || q.kind !== 'spleef' || !b || b.id !== ID.snow) return;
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
    else { // tnt run and spleef: the last one standing wins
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
  },
  stars(q, win) {
    if (q.kind === 'tntrun' || q.kind === 'spleef') return q.out;
    if (!win) return 0; if (q.kind === 'dropper') return q.fails === 0 ? 3 : q.fails <= 3 ? 2 : 1;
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
    $('#gh-info').textContent = bits.join('   ');
  },
  leave() { G.game = null; $('#gamehud').hidden = true; }
};

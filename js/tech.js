'use strict';
// Mods are picked when a world is made. Their blocks always exist, so ids never move; a world only uses the ones it switched on.
const MODS = [{ id: 'tech', icon: 'grinder' }, { id: 'econ', icon: 'sell_box' }];
const modOn = it => !it?.mod || !!G.meta?.mods?.includes(it.mod);
const hasMod = m => !!G.meta?.mods?.includes(m);
const MACHINE = { generator: { cap: 800 }, grinder: { cap: 400, use: 4, speed: 10 }, efurnace: { cap: 400, use: 3, speed: 20 }, charger: { cap: 400, use: 20 }, mill: { cap: 400, use: 4, speed: 12 }, press: { cap: 400, use: 5, speed: 10 },
  assembler: { cap: 600, use: 8, speed: 8 }, arm: { cap: 100, use: 2 }, sorter: { cap: 0 } };
const POWER_CAP = { cable: 0, gen: 400, store: 20000, big: 200000, use: 400 };
const UPGRADE_SLOT = { grinder: 1, efurnace: 1, mill: 1, press: 1, assembler: 10 }, OUT_SLOT = { grinder: 2, efurnace: 2, mill: 2, press: 2, assembler: 9 };
// Tech levels only matter when both mods are on in survival; elsewhere everything is open
const LEVELS = [null, null, { money: 400, rp: 15 }, { money: 1500, rp: 50 }, { money: 5000, rp: 120 }];
const gated = () => hasMod('tech') && hasMod('econ') && G.meta.mode === 'survival';
const techOk = it => !it?.lvl || !gated() || G.econ.lvl >= it.lvl;
const DRILL_MAX = 400;
// The items shown on each page of a mod guide (the words live in i18n.js)
const GUIDE_ITEMS = {
  tech: [[], ['copper_ore', 'tin_ore', 'bauxite_ore', 'lithium_ore'], ['copper_ingot', 'tin_ingot', 'aluminium_ingot', 'bronze_ingot', 'steel_ingot'], ['bronze_pickaxe', 'steel_pickaxe', 'steel_sword', 'drill'],
    ['cable', 'coal_generator', 'solar_panel', 'wind_turbine', 'battery', 'big_battery'], ['grinder', 'electric_furnace', 'wire_mill', 'press', 'charger'], ['conveyor', 'pipe', 'extractor', 'sorter'],
    ['assembler', 'robot_arm', 'counter', 'processor'], ['speed_module'], ['copper_wire', 'circuit', 'motor', 'steel_plate'], []],
  econ: [[], ['sell_box'], ['copper_ore', 'copper_ingot', 'circuit', 'motor'], ['market'], [], [], []]
};

const Tech = {
  n: 0,
  tick() {
    if (!G.live || G.loading || G.title || G.game) return; this.n++;
    if (hasMod('tech')) { this.belts(); if (this.n % 10 === 0) { this.power(); this.pipes(); this.counters(); } }
    if (hasMod('econ')) Econ.tick();
  },
  cell(k) { const [x, y, z] = unpack(k); return [x, y, z, G.w.get(x, y, z)]; },
  // ---------- Power: every group of touching cables, generators, batteries and machines shares one tank ----------
  power() {
    const w = G.w, seen = new Set();
    for (const k of [...w.tech]) {
      const [, , , c] = this.cell(k); if (c < 0) continue; const b = blk(c); if (!b.power && !b.belt && !b.pull && !b.counter) { w.tech.delete(k); continue; }
      if (!b.power || seen.has(k)) continue;
      const net = [], todo = [k]; seen.add(k);
      while (todo.length && net.length < 4000) {
        const q = todo.pop(); net.push(q); const [x, y, z] = unpack(q);
        for (const d of DIRS) { const nk = pack(x + d[0], y + d[1], z + d[2]); if (seen.has(nk)) continue; const nc = w.get(x + d[0], y + d[1], z + d[2]); if (nc > 0 && blk(nc).power) { seen.add(nk); todo.push(nk); } }
      }
      this.run(net);
    }
  },
  state(x, y, z, c) { const b = blk(c); if (b.box) return Game.boxAt(x, y, z, c); const k = pkey(x, y, z); if (!G.power.has(k)) G.power.set(k, { e: 0 }); return G.power.get(k); },
  sky(x, y, z) { for (let h = y + 1; h < CH; h++) { const c = G.w.get(x, h, z); if (c > 0 && OPAQUE[c & 255]) return false; } return true; },
  run(net) {
    const w = G.w, day = Math.sin(G.time * RAD) > 0.08 && G.rain < .5, nodes = [], get = q => Math.max(0, w.get(...q));
    for (const k of net) {
      const [x, y, z, c] = this.cell(k), b = blk(c), cap = b.machine ? MACHINE[b.machine].cap : POWER_CAP[b.power]; if (!cap) continue;
      const st = this.state(x, y, z, c); st.e = Math.min(cap, st.e || 0); nodes.push({ x, y, z, b, st, cap });
      if (b.key === 'solar_panel' && day && this.sky(x, y, z)) st.e = Math.min(cap, st.e + 3);
      if (b.key === 'wind_turbine') st.e = Math.min(cap, st.e + Math.max(0, Math.min(4, (y - 40) / 10)));
      if (b.machine === 'generator') { // burns fuel into power while there is room for it
        if (!(st.burn > 0) && st.e < cap - 10) { const f = st.s[1]; if (f && FUEL[f.k]) { st.burn = st.max = FUEL[f.k] * 300; if (!--f.n) st.s[1] = null; } }
        if (st.burn > 0) { st.burn -= 10; st.e = Math.min(cap, st.e + 8); }
      }
    }
    let pool = 0, room = 0; for (const o of nodes) { pool += o.st.e; room += o.cap; }
    for (const o of nodes) { // machines take what they need for this step, a signal switches a machine off
      const { b, st } = o, M = MACHINE[b.machine]; if (!M?.use) continue;
      if (Game.charged(get, [o.x, o.y, o.z])) { st.off = true; continue; } st.off = false;
      if (pool < M.use) continue;
      const up = UPGRADE_SLOT[b.machine], mods = up !== undefined && st.s[up]?.k === 'speed_module' ? Math.min(4, st.s[up].n || 1) : 0, use = M.use * (1 + mods * 1.5), speed = M.speed * (1 + mods); // each speed module: faster, hungrier
      if (pool < use) continue;
      if (b.machine === 'arm') { if (this.move(o.x, o.y, o.z, meta(G.w.get(o.x, o.y, o.z)) & 3)) pool -= use; continue; }
      if (b.machine === 'assembler') { if (this.assemble(st, speed)) pool -= use; continue; }
      if (b.machine === 'charger') { const t = st.s[0]; if (t && ITEM[t.k]?.tool === 'drill' && (t.e || 0) < DRILL_MAX) { pool -= M.use; t.e = Math.min(DRILL_MAX, (t.e || 0) + M.use); } continue; }
      const i = st.s[0], r = i && this.recipe(b.machine, i.k), o2 = st.s[2];
      if (!r || (o2 && (o2.k !== r[0] || o2.n + r[1] > maxOf(r[0])))) { st.cook = 0; continue; }
      pool -= use; st.cook = (st.cook || 0) + speed;
      if (st.cook >= 100) { st.cook = 0; if (o2) o2.n += r[1]; else st.s[2] = { k: r[0], n: r[1] }; if (!--i.n) st.s[0] = null; }
    }
    for (const o of nodes) o.st.e = room ? pool * o.cap / room : 0;
  },
  recipe(m, k) { if (m === 'efurnace') return SMELT[k] && [SMELT[k], 1]; return { grinder: GRIND, mill: MILL, press: PRESS }[m]?.[k]; },
  // the assembler makes its chosen recipe from the nine slots it holds, returns true when it worked this step
  assemble(st, speed) {
    const R = st.r && RECIPES.find(r => r.out === st.r), o = st.s[9]; if (!R || !techOk(ITEM[R.out]) || (o && (o.k !== R.out || o.n + R.n > maxOf(R.out)))) { st.cook = 0; return false; }
    const have = k => st.s.slice(0, 9).reduce((a, s) => a + (s?.k === k ? s.n || 1 : 0), 0); if (!R.need.every(([k, n]) => have(k) >= n)) { st.cook = 0; return false; }
    st.cook = (st.cook || 0) + speed; if (st.cook < 100) return true; st.cook = 0;
    for (let [k, n] of R.need) for (let i = 0; i < 9 && n; i++) { const s = st.s[i]; if (s?.k !== k) continue; const t = Math.min(n, s.n); s.n -= t; n -= t; if (!s.n) st.s[i] = null; }
    if (o) o.n += R.n; else st.s[9] = { k: R.out, n: R.n }; return true;
  },
  // a robot arm lifts one item from the box behind it into the box in front
  move(x, y, z, f) {
    const [fx, , fz] = SIDES[f], b = [x - fx, y, z - fz], t = [x + fx, y, z + fz], w = G.w, bc = w.get(...b), tc = w.get(...t); if (bc <= 0 || tc <= 0 || !blk(bc).box || !blk(tc).box) return false;
    const sb = Game.boxAt(...b, bc), i = this.source(sb, blk(bc)); if (i < 0) return false; const s = sb.s[i];
    if (this.insert(...t, s.k, 1) !== 0) return false; if (!--s.n) sb.s[i] = null; return true;
  },
  // a fill counter sends a signal while a box next to it is full
  counters() {
    const w = G.w;
    for (const k of w.tech) {
      const [x, y, z, c] = this.cell(k); if (c <= 0 || !blk(c).counter) continue;
      const on = DIRS.some(d => { const q = [x + d[0], y + d[1], z + d[2]], qc = w.get(...q); return qc > 0 && blk(qc).box && this.full(Game.boxAt(...q, qc), blk(qc)); });
      if (on !== !!(meta(c) & 1)) { Game.edit([[x, y, z, mk(blk(c).id, on ? 1 : 0)]]); Game.signals([[x, y, z]]); }
    }
  },
  full(box, b) { if (box.t === 'chest') return box.s.every(s => s && (s.n || 1) >= maxOf(s.k)) || box.s.every(Boolean); const s = box.s[OUT_SLOT[b.machine] ?? 2]; return !!s && s.n >= maxOf(s.k); },
  // ---------- Conveyor belts carry whoever stands on them, and push items into the box at their end ----------
  belts() {
    const w = G.w, p = G.p, dirAt = (x, y, z) => { const c = w.get(Math.floor(x), Math.floor(y), Math.floor(z)); return c > 0 && blk(c).belt ? SIDES[meta(c) & 3] : null; };
    const carry = (e, r, h) => { const d = dirAt(e.x, e.y - 0.05, e.z); if (!d) return; const nx = e.x + d[0] * .07, nz = e.z + d[2] * .07; if (!w.hits(nx, e.y, nz, r, h)) { e.x = nx; e.z = nz; } };
    if (p.ground && !p.boat) carry(p, .3, 1.6);
    for (const m of w.mobs) if (!FLY[m.type] && !m.dying) carry(m, ...(SIZE[m.type] || [.22, .7]));
    G.drops = G.drops.filter(dr => {
      const d = dirAt(dr.x, dr.y - 0.05, dr.z); if (!d) return true;
      const fx = Math.floor(dr.x + d[0] * .55), fy = Math.floor(dr.y - 0.05), fz = Math.floor(dr.z + d[2] * .55), fc = w.get(fx, fy, fz);
      if (fc > 0 && blk(fc).box && (fx !== Math.floor(dr.x) || fz !== Math.floor(dr.z))) { dr.n = this.insert(fx, fy, fz, dr.k, dr.n); return dr.n > 0; }
      if (!w.hits(dr.x + d[0] * .06, dr.y, dr.z + d[2] * .06, .12, .25)) { dr.x += d[0] * .06; dr.z += d[2] * .06; }
      return true;
    });
  },
  // puts items into a chest or machine, returns how many did not fit
  insert(x, y, z, k, n) {
    const c = G.w.get(x, y, z), b = blk(c); if (c <= 0 || !b.box) return n; return this.fit(Game.boxAt(x, y, z, c), k, n);
  },
  fit(box, k, n, x = null) { // which slot of a box an item goes in; x is the stack it came from, so wear and pages travel with it
    if (box.t === 'chest') return Inv.put(k, n, [box.s], x); const m = box.m;
    if (k === 'speed_module' && UPGRADE_SLOT[m] !== undefined) { const u = UPGRADE_SLOT[m], s = box.s[u]; if (s && s.k !== k) return n; const t = Math.min(n, 4 - (s ? s.n : 0)); if (t <= 0) return n; box.s[u] = { k, n: (s ? s.n : 0) + t }; return n - t; }
    if (m === 'assembler') { const R = box.r && RECIPES.find(r => r.out === box.r); if (!R || !R.need.some(([q]) => q === k)) return n; const ins = box.s.slice(0, 9), left = Inv.put(k, n, [ins]); ins.forEach((s, i) => { box.s[i] = s; }); return left; }
    const i = m === 'generator' ? (FUEL[k] ? 1 : -1) : ['grinder', 'mill', 'press', 'efurnace'].includes(m) ? (this.recipe(m, k) ? 0 : -1) : m ? -1 : box.t === 'furnace' ? (SMELT[k] ? 0 : FUEL[k] ? 1 : -1) : -1;
    if (i < 0) return n; const s = box.s[i]; if (s && s.k !== k) return n; const t = Math.min(n, maxOf(k) - (s ? s.n : 0)); if (t <= 0) return n;
    box.s[i] = { k, n: (s ? s.n : 0) + t }; return n - t;
  },
  // ---------- Pipes: an extractor pulls one item at a time out of the box it touches and sends it to another box on the same pipes ----------
  pipes() {
    const w = G.w;
    for (const k of w.tech) {
      const [x, y, z, c] = this.cell(k); if (c <= 0 || !blk(c).pull) continue;
      let src = null; for (const d of DIRS) { const q = [x + d[0], y + d[1], z + d[2]], qc = w.get(...q); if (qc > 0 && blk(qc).box && blk(qc).machine !== 'sorter') { src = q; break; } } if (!src) continue;
      const sc = w.get(...src), sb = Game.boxAt(...src, sc), si = this.source(sb, blk(sc)); if (si < 0) continue; const item = sb.s[si];
      const seen = new Set([pkey(x, y, z)]), todo = [[x, y, z, false]], found = [];
      while (todo.length && seen.size < 600) {
        const q = todo.pop();
        for (const d of DIRS) {
          const r = [q[0] + d[0], q[1] + d[1], q[2] + d[2]], rk = pkey(...r); if (seen.has(rk)) continue; seen.add(rk); const rc = w.get(...r); if (rc <= 0) continue; const rb = blk(rc);
          if (rb.machine === 'sorter') { const f = Game.boxAt(...r, rc).s[0]; if (f?.k === item.k) todo.push([...r, true]); } // only its own item gets through
          else if (rb.shape === 'pipe') todo.push([...r, q[3]]); else if (rb.box && rk !== pkey(...src)) found.push([r, q[3]]);
        }
      }
      const sorted = found.filter(f => f[1]), targets = (sorted.length ? sorted : found).map(f => f[0]); // a matching sorter wins over the plain pipes
      if (!targets.length) continue; const st = this.state(x, y, z, c); st.rr = (st.rr || 0) + 1;
      for (let j = 0; j < targets.length; j++) { const t = targets[(st.rr + j) % targets.length]; if (this.insert(...t, item.k, 1) === 0) { if (!--item.n) sb.s[si] = null; break; } }
    }
  },
  source(box, b) { if (b.machine) { const o = OUT_SLOT[b.machine]; return o !== undefined && box.s[o] ? o : -1; } if (b.box === 'furnace') return box.s[2] ? 2 : -1; return box.s.findIndex(Boolean); },
  // ---------- Electric drill ----------
  drill() { const s = G.hot[G.slot]; return s && ITEM[s.k]?.tool === 'drill' && ((s.e || 0) > 0 || G.meta.mode === 'creative') ? s : null; },
  used() { const s = this.drill(); if (!s || G.meta.mode === 'creative') return; s.e = Math.max(0, (s.e || 0) - 1); if (!s.e) UI.toast(T('drill_empty'), 'bad'); }
};

// ---------- Economy: a world balance, a sell box that is emptied every minute, prices that fall when one thing floods the market ----------
const Econ = {
  base: { dirt: .05, cobblestone: .1, stone: .2, sand: .1, gravel: .1, snow: .1, clay: .5, mud: .1, ice: .3, basalt: .3, ash: .1, obsidian: 5, magma: 1, leaf: .05, dry_grass: .1, tall_grass: .05,
    log: 1, spruce_log: 1, acacia_log: 1, cherry_log: 1.2, crystal_log: 2, bamboo: .3, cactus: .5, crystal: 6, coal: 2, iron_ore: 4, gold_ore: 8, diamond: 40, red_dust: 2, flint: 1,
    wheat: 1, wheat_seeds: .2, carrot: 1.2, apple: 1.5, egg: 1, raw_fish: 2, raw_meat: 2.5, white_wool: 2, red_wool: 2.2, blue_wool: 2.2, green_wool: 2.2, purple_wool: 2.2, yellow_wool: 2.2,
    mushroom: 1, flower_yellow: .5, flower_blue: .5, flower_purple: .5, kelp: .3, seagrass: .2, coral_red: 1, coral_yellow: 1, coral_purple: 1, lily_pad: .5, pink_petals: .3, dead_bush: .1, fallen_leaves: .1,
    copper_ore: 3, tin_ore: 3.5, bauxite_ore: 4, lithium: 10, potato: .8, tomato: 1, corn: 1, pumpkin: 2, berries: .6, honeycomb: 3, feather: .5, string: .6, leather: 1.5, raw_chicken: 2, raw_mutton: 2.5, raw_rabbit: 2, raw_venison: 3, raw_duck: 2, raw_crab: 2.5 },
  values() {
    if (this.v) return this.v; const v = { ...this.base }, fixed = new Set(Object.keys(v));
    const undo = r => r.n > 1 && r.need.length === 1 && RECIPES.some(q => q.out === r.need[0][0] && q.need.some(([k]) => k === r.out)); // 1 block back to 9 ingots adds no value
    const recs = RECIPES.filter(r => !fixed.has(r.out) && !undo(r));
    for (let pass = 0; pass < 10; pass++) {
      for (const r of recs) { let c = 0; for (const [k, n] of r.need) { if (!(v[k] > 0)) { c = -1; break; } c += v[k] * n; } if (c > 0) v[r.out] = Math.max(v[r.out] || 0, c / r.n * 1.15 + .05); }
      for (const [a, b] of Object.entries(SMELT)) if (v[a] > 0 && !fixed.has(b)) v[b] = Math.max(v[b] || 0, v[a] * 1.3 + .2);
      for (const [a, [b, n]] of [GRIND, MILL, PRESS].flatMap(Object.entries)) if (v[a] > 0 && !fixed.has(b)) v[b] = Math.max(v[b] || 0, v[a] / n * 1.1);
    }
    for (const k of Object.keys(v)) if (!ITEM[k] || ITEM[k].spawn) delete v[k];
    return this.v = v;
  },
  value(k) { return this.values()[k] || 0; },
  price(k) { const v = this.value(k), s = G.econ.sold[k] || 0, cap = Math.max(16, 400 / Math.max(v, .5)); return v * Math.max(.3, 1 - s / cap * .7); },
  load(o) {
    const e = { sold: {}, deals: [], log: [], clock: 0, next: 60, lvl: 1, rp: 0 }; if (!o || typeof o !== 'object') return e;
    e.lvl = Math.min(4, Math.max(1, o.lvl | 0)); e.rp = Math.min(1e6, Math.max(0, +o.rp || 0));
    for (const [k, n] of Object.entries(o.sold || {})) if (ITEM[k] && n > 0) e.sold[k] = Math.min(1e5, +n);
    e.deals = (Array.isArray(o.deals) ? o.deals : []).filter(d => d && ITEM[d.k] && d.n > 0 && d.pay > 0).slice(0, 3).map(d => ({ k: d.k, n: d.n | 0, pay: +d.pay, end: +d.end || 0 }));
    e.log = (Array.isArray(o.log) ? o.log : []).filter(l => l && typeof l.t === 'string').slice(-14).map(l => ({ t: l.t.slice(0, 60), x: +l.x || 0 }));
    e.clock = +o.clock || 0; e.next = +o.next || e.clock + 60; return e;
  },
  tick() {
    const e = G.econ, on = G.meta.mode === 'survival'; if (Tech.n % 30 === 0) this.hud(); if (!on) return;
    e.clock += STEP; if (e.clock < e.next) return; e.next = e.clock + 60; // the buyer comes once a minute
    this.collect(); for (const k in e.sold) { e.sold[k] *= .85; if (e.sold[k] < .5) delete e.sold[k]; } this.deals();
  },
  collect() {
    let money = 0, count = 0;
    for (const b of G.boxes.values()) if (b.sell) for (let i = 0; i < b.s.length; i++) { const s = b.s[i]; if (!s || !this.value(s.k)) continue; const n = s.n || 1; money += this.sell(s.k, n); count += n; b.s[i] = null; }
    if (count) this.earn(money, `${T('ec_box_sale')} (${count})`);
  },
  sell(k, n) { let sum = 0; for (let i = 0; i < n; i++) { sum += this.price(k); G.econ.sold[k] = (G.econ.sold[k] || 0) + 1; } return sum; }, // each one sold pushes the price down a little
  earn(x, why) { x = Math.round(x * 10) / 10; if (x <= 0) return; G.money = Math.round((G.money + x) * 10) / 10; this.note(why, x); UI.toast(`+${this.fmt(x)} · ${why}`, 'goal'); Sfx.play('pop'); this.hud(); },
  spend(x, why) { if (G.money + 1e-6 < x) { UI.toast(T('ec_poor'), 'bad'); Sfx.play('no'); return false; } G.money = Math.round((G.money - x) * 10) / 10; this.note(why, -x); this.hud(); return true; },
  note(t, x) { const l = G.econ.log; l.push({ t, x }); if (l.length > 14) l.shift(); },
  fmt(x) { return (Math.round(x * 10) / 10).toLocaleString(Lang.cur, { maximumFractionDigits: 1 }); },
  hud() { const el = $('#money'), on = hasMod('econ') && G.meta.mode === 'survival' && !G.game; el.hidden = !on; if (on) el.textContent = this.fmt(G.money); },
  // ---------- Orders: three at a time, each asks for a pile of one thing before a deadline and pays extra ----------
  deals() {
    const e = G.econ; e.deals = e.deals.filter(d => d.end > e.clock);
    const made = new Set([...RECIPES.map(r => r.out), ...Object.values(SMELT), ...Object.values(GRIND).map(g => g[0])]);
    const pool = Object.keys(this.values()).filter(k => made.has(k) && modOn(ITEM[k]) && techOk(ITEM[k]) && this.value(k) >= .8 && this.value(k) <= 80 && !e.deals.some(d => d.k === k));
    while (e.deals.length < 3 && pool.length) {
      const k = pool.splice(Math.random() * pool.length | 0, 1)[0], v = this.value(k), n = Math.max(4, Math.min(256, Math.round((120 + Math.random() * 280) / v)));
      e.deals.push({ k, n, pay: Math.round(v * n * 1.7), end: e.clock + 900 });
    }
  },
  deliver(i) {
    const d = G.econ.deals[i]; if (!d || Inv.count(d.k) < d.n) { UI.toast(T('ec_missing'), 'bad'); Sfx.play('no'); return; }
    Inv.take(d.k, d.n); G.econ.deals.splice(i, 1); const rp = Math.max(1, Math.round(d.pay / 50)); G.econ.rp += rp; this.earn(d.pay, `${T('ec_order_done')} (+${rp} ${T('ec_rp')})`); this.deals();
  },
  research(lvl, useRp) { // unlock the next tech level with money or research points
    const e = G.econ, L = LEVELS[lvl]; if (!L || e.lvl !== lvl - 1) return;
    if (useRp) { if (e.rp < L.rp) { UI.toast(T('ec_poor_rp'), 'bad'); Sfx.play('no'); return; } e.rp -= L.rp; this.note(T('lvl_' + lvl), 0); }
    else if (!this.spend(L.money, T('lvl_' + lvl))) return;
    e.lvl = lvl; UI.toast(T('ec_researched') + ': ' + T('lvl_' + lvl), 'goal'); Sfx.play('goal');
  },
  // ---------- The market terminal ----------
  BUY: ['wheat_seeds', 'carrot', 'sand', 'glass', 'coal', 'iron_ingot', 'gold_ingot', 'red_dust', 'diamond', 'bread', 'golden_apple', 'white_wool', 'copper_ingot', 'tin_ingot', 'aluminium_ingot', 'lithium', 'copper_wire', 'circuit', 'motor'],
  cost(k) { return Math.max(1, Math.round(this.value(k) * 2.5)); },
  buy(k, n) { if (!this.spend(this.cost(k) * n, T('ec_bought') + ' ' + itemName(ITEM[k].name))) return; const left = Inv.add(k, n); if (left) Game.throwItem(k, left); Sfx.play('pop'); },
  sellNow(k, all) { const n = all ? Inv.count(k) : 1; if (!n) return; Inv.take(k, n); this.earn(this.sell(k, n) * .9, `${T('ec_sold')} ${n} ${itemName(ITEM[k].name)}`); }
};

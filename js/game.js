'use strict';
// Game rules, controls, streaming and the frame loop.
const STEP = 1 / 60, EYE = 1.4, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const pkey = (x, y, z) => x + ',' + y + ',' + z;
const RT = 6, torchBase = (p, m) => m < 4 ? [p[0] + SIDES[m][0], p[1], p[2] + SIDES[m][2]] : [p[0], p[1] - 1, p[2]]; // one circuit tick in frames; the block a torch hangs on
let G = {}; // the world being played (or the one behind the title screen, when !G.live)

const newPlayer = (x, y, z) => ({ x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: false, fly: false, hp: 20, food: 20, air: 10, peak: y, walk: 0, swing: 0, lift: 0, hunger: 0, regen: 0, sting: 0, foot: 0, boat: null, lvl: 0, xp: 0 });

const newDrop = (k, n, x, y, z) => ({ k, n, x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, age: 0, wait: 14 });
const newBoat = (x, y, z, yaw) => ({ x, y, z, px: x, py: y, pz: z, yaw, v: 0, vy: 0, wet: false });
const newBox = (t, b) => ({ t, s: Array(t === 'chest' ? 24 : b?.machine === 'assembler' ? 11 : 3).fill(null), burn: 0, max: 0, cook: 0, ...(b?.machine ? { m: b.machine, e: 0 } : {}), ...(b?.key === 'sell_box' ? { sell: true } : {}) });

const Game = {
  keys: new Set(), move: [0, 0], cam: 0, debug: false, clock: 0, acc: 0, last: 0, fps: 60, down: { hit: false, use: false }, touchy: false, models: {}, view: { eye: [0, 40, 0] },

  // ---------- Session ----------
  session(meta, edits) {
    if (G.w) for (const c of G.w.chunks.values()) GL.free(c.mesh);
    for (const s of G.signs?.values() || []) if (s.mesh) GL.free(s.mesh);
    const w = new World(meta.seed, meta.type, meta.type === 'game' ? meta.game : meta.biome); w.mods = meta.mods || []; if (edits) w.edits = edits;
    G = { meta, w, p: null, hot: Array(8).fill(null), pack: Array(16).fill(null), armor: Array(4).fill(null), slot: 0, time: 60, signs: new Map(), ach: new Set(), placed: 0, boxes: new Map(), drops: [], arrows: [], stats: { kills: 0, foods: [] }, boats: [], bob: null, sky: { on: false, t: 9000 }, rain: 0, falling: [], buttons: [], plate: null, undo: [], urgent: new Set(), bits: [], pend: new Map(), live: false, money: 0, econ: Econ.load(), power: new Map() };
    w.onDirty = (x, y, z) => this.dirty(x, y, z);
    return w;
  },
  dirty(x, y, z) {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = G.w.chunk(cx + dx, cz + dz); if (!c) continue; c.dirty = true;
      if (G.now && (!dx || (dx < 0 ? lx === 0 : lx === 15)) && (!dz || (dz < 0 ? lz === 0 : lz === 15))) G.urgent.add(c);
    }
  },
  edit(list) { G.now = true; G.w.set(list); G.now = false; }, // player edits show up on the very next frame

  async create(name, seed, mode, type, biome, mods = []) {
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, seed, mode, type, mods, played: Date.now() }; if (type === 'biome') m.biome = biome;
    if (mode === 'creative') m.hot = ['stone', 'grass', 'dirt', 'cobblestone', 'wood', 'log', 'glass', 'red_wool'].map(k => ({ k }));
    this.enter(m, new Map());
  },
  async enter(m, edits) {
    if (this.entering) return; this.entering = true; UI.show('loading'); this.grab(true);
    try { edits ||= await Store.edits(m.id); } catch { UI.toast(T('save_failed'), 'bad'); this.entering = false; return UI.show('worlds'); }
    const w = this.session(m, edits), fix = l => cleanStacks(l, l.length);
    if (m.player) { G.p = Object.assign(newPlayer(...m.player.at), m.player.v); G.time = m.time; G.slot = m.slot; G.placed = m.placed; m.ach.forEach(a => G.ach.add(a)); if (m.stats) G.stats = { kills: +m.stats.kills || 0, foods: (m.stats.foods || []).filter(k => ITEM[k]) }; for (const [k, t] of m.signs) G.signs.set(k, { t }); G.spawn = m.spawn;
      for (const [k, b] of m.boxes || []) G.boxes.set(k, { ...b, s: cleanStacks(b.s, b.s?.length || 3) }); G.drops = (m.drops || []).filter(d => ITEM[d[0]]).map(([k, n, x, y, z, data]) => Object.assign(newDrop(k, n, x, y, z), data ? { data } : {})); G.boats = (m.boats || []).map(b => newBoat(...b));
      w.gone = new Set(m.gone || []); for (const [t, x, y, z, baby, job] of m.mobs || []) w.keep(Object.assign(newMob(t, x, y, z, Math.random() * 360), { kept: true, baby, job })); if (m.rain) { G.sky = { on: m.rain[0], t: m.rain[1] }; G.rain = m.rain[0] ? 1 : 0; }
      G.money = +m.money || 0; G.econ = Econ.load(m.econ); G.power = new Map((m.power || []).map(([k, e]) => [k, { e: +e || 0 }])); }
    else { G.spawn = w.findSpawn(); G.p = newPlayer(...G.spawn); G.guides = true; }
    if (m.hot) G.hot = Object.assign(G.hot, fix(m.hot)); if (m.pack) G.pack = Object.assign(G.pack, fix(m.pack)); if (m.armor) G.armor = Object.assign(G.armor, fix(m.armor));
    if (G.guides) for (const id of m.mods || []) if (ITEM['guide_' + id]) Inv.add('guide_' + id, 1, [G.pack]); // a new modded world starts with each mod's guide
    G.p.peak = G.p.y; G.loading = true; G.live = true; this.cam = 0; this.saveT = this.clock; this.entering = false; $('#log').textContent = ''; UI.log(T('chat_welcome')); document.body.classList.add('playing'); Econ.hud();
  },
  async save() {
    if (!G.live || G.loading || G.game) return true; const p = G.p, keys = [...G.w.unsaved], w = G.w; w.unsaved.clear();
    Object.assign(G.meta, { played: Date.now(), time: G.time, slot: G.slot, placed: G.placed, ach: [...G.ach], spawn: G.spawn, hot: G.hot, pack: G.pack, armor: G.armor, signs: [...G.signs].map(([k, s]) => [k, s.t]),
      boxes: [...G.boxes], drops: G.drops.map(d => [d.k, d.n, d.x, d.y, d.z, ...(d.data ? [d.data] : [])]), boats: G.boats.map(b => [b.x, b.y, b.z, b.yaw]), gone: [...w.gone], rain: [G.sky.on, G.sky.t], money: G.money, econ: G.econ, power: [...G.power].map(([k, s]) => [k, Math.round(s.e)]),
      mobs: [...w.mobs.filter(m => m.kept), ...[...w.herd.values()].flat()].map(m => [m.type, m.x, m.y, m.z, m.baby || 0, m.job | 0]),
      stats: G.stats, player: { at: G.dead ? [...G.spawn] : [p.x, p.y, p.z], v: { yaw: p.yaw, pitch: p.pitch, hp: G.dead ? 20 : p.hp, food: p.food, air: p.air, fly: p.fly, lvl: p.lvl | 0, xp: p.xp || 0 } } });
    try { await Store.save(G.meta, w.edits, keys); return true; } catch { keys.forEach(k => w.unsaved.add(k)); UI.toast(T('save_failed'), 'bad'); return false; }
  },
  async quit() { const g = G.game; await this.save(); this.toTitle(); if (g) UI.show('games'); },
  toTitle() {
    $('#gamehud').hidden = true; const w = this.session({ seed: 20, type: 'perlin', mode: 'creative' }); G.p = newPlayer(...w.findSpawn()); G.title = true;
    Sfx.rain(0); UI.show('title'); $('#splash').textContent = SPLASHES[Math.random() * SPLASHES.length | 0]; $('#log').textContent = '';
  },

  // ---------- Focus: playing, or something on top ----------
  busy() { return !G.live || G.loading || UI.cur || !$('#chat').hidden; },
  grab(quiet) {
    $('#grab').hidden = true; if (this.touchy) return;
    const cv = $('#view'), fail = () => { if (!quiet && G.live && !UI.cur) $('#grab').hidden = false; };
    try { const r = cv.requestPointerLock({ unadjustedMovement: false }); if (r && r.catch) r.catch(fail); } catch { fail(); }
  },
  free() { this.keys.clear(); this.down.hit = this.down.use = false; G.breaking = null; if (document.pointerLockElement) { this.letting = true; document.exitPointerLock(); } $('#grab').hidden = true; },
  pause() { if (!G.live || G.loading || UI.cur === 'pause') return; this.free(); UI.dropHeld(); this.closeChat(true); UI.show('pause'); this.save(); },
  resume() { UI.dropHeld(); UI.show(null); this.grab(); },
  openChat(t = '') { this.free(); $('#chat').hidden = false; document.body.classList.add('chatting'); const i = $('#chatin'); i.placeholder = T('chat_hint'); i.value = t; i.focus(); },
  closeChat(stay) { if ($('#chat').hidden) return; $('#chat').hidden = true; $('#chatin').blur(); document.body.classList.remove('chatting'); if (!stay) this.grab(); },
  openSign(x, y, z) { this.free(); this.signAt = [x, y, z]; $('#signtext').value = G.signs.get(pkey(x, y, z))?.t || ''; UI.show('sign'); $('#signtext').focus(); },
  closeSign() {
    const k = pkey(...this.signAt), old = G.signs.get(k), t = $('#signtext').value.split('\n').slice(0, 4).map(l => l.slice(0, 15)).join('\n').trimEnd(); if (old?.mesh) GL.free(old.mesh);
    if (t) G.signs.set(k, { t }); else G.signs.delete(k); this.resume();
  },
  select(i) { if (G.slot !== i) { G.slot = i; Sfx.play('click'); G.breaking = null; } },

  // ---------- Acting on blocks ----------
  dir() { const p = G.p, c = Math.cos(p.pitch); return [Math.sin(p.yaw) * c, -Math.sin(p.pitch), -Math.cos(p.yaw) * c]; },
  aim() { const p = G.p; return G.w.ray([p.x, p.y + EYE - (p.crouch || 0) * 0.2, p.z], this.dir(), 5); },
  item() { const s = G.hot[G.slot]; return s ? ITEM[s.k] : null; },
  achieve(a) { if (G.ach.has(a) || !G.live) return; G.ach.add(a); UI.toast(T(`ach_${a}_name`), 'goal'); Sfx.play('goal'); },
  bitsAt(x, y, z, b, n = 14) {
    const d = Tex.data[b.tex[0]];
    for (let i = 0; i < n; i++) { let q = (Math.random() * 256 | 0) * 4, k = 0; while (d[q + 3] < 90 && k++ < 40) q = (Math.random() * 256 | 0) * 4; G.bits.push({ x: x + Math.random(), y: y + Math.random(), z: z + Math.random(), vx: (Math.random() - .5) * .07, vy: Math.random() * .08, vz: (Math.random() - .5) * .07, c: [d[q], d[q + 1], d[q + 2]], l: 25 + Math.random() * 25, s: .05 + Math.random() * .06 }); }
    if (G.bits.length > 400) G.bits.splice(0, G.bits.length - 400);
  },
  breakBlock(h) {
    const { x, y, z, c } = h, b = blk(c), w = G.w; if (b.id === ID.bedrock) return; Tech.used(); const held = this.item(); if (held?.dur && b.hard > 0) this.wear(held.tool || held.key === 'shears' ? 1 : 2);
    const out = [[x, y, z, b.waterlogged ? ID.water : 0]];
    if (b.id === ID.door_bottom && w.block(x, y + 1, z).id === ID.door_top) out.push([x, y + 1, z, 0]);
    if (b.id === ID.door_top && w.block(x, y - 1, z).id === ID.door_bottom) out.push([x, y - 1, z, 0]);
    if (b.id === ID.kelp) for (let k = y + 1; w.block(x, k, z).id === ID.kelp; k++) out.push([x, k, z, ID.water]);
    if (b.id === ID.bamboo) for (let k = y + 1; w.block(x, k, z).id === ID.bamboo; k++) out.push([x, k, z, 0]);
    if (b.shape === 'piston' || b.id === ID.piston_head) { const d = DIRS[meta(c) & 7], s = b.id === ID.piston_head ? -1 : 1, q = [x + d[0] * s, y + d[1] * s, z + d[2] * s], o = Math.max(0, w.get(...q));
      if (b.id === ID.piston_head && blk(o).shape === 'piston') out.push([...q, mk(o & 255, meta(o) & 7)]); else if (b.shape === 'piston' && meta(c) & 8 && (o & 255) === ID.piston_head) out.push([...q, 0]); }
    const a = w.block(x, y + 1, z); // things that need the block below them
    const loose = b.full && ((a.plant && !a.waterlogged) || ['carpet', 'plate', 'wire'].includes(a.shape)) ? w.get(x, y + 1, z) : 0; if (loose) out.push([x, y + 1, z, 0]);
    this.edit(out); Sfx.hit(b.snd, 'break'); this.bitsAt(x, y, z, b);
    if (b.shape === 'sign') { const s = G.signs.get(pkey(x, y, z)); if (s?.mesh) GL.free(s.mesh); G.signs.delete(pkey(x, y, z)); }
    this.changed(out.map(q => q.slice(0, 3)));
    if (b.box) { for (const s of this.boxAt(x, y, z, c).s) if (s) this.spill(s.k, s.n || 1, x, y, z); G.boxes.delete(pkey(x, y, z)); if (b.id === ID.grave) G.meta.grave = null; }
    if (G.meta.mode === 'survival') {
      if (this.able(b)) { const L = G.hot[G.slot]?.en?.fort || 0; for (const [k, n] of dropsOf(c)) this.spill(k, L && /_ore$/.test(b.key) && k !== b.key ? n * (1 + Math.max(0, Math.floor(Math.random() * (L + 2)) - 1)) : n, x, y, z); this.xp(ORE_XP[b.key] || 0); if (b.stages && meta(c) >= 3) this.achieve('harvest'); } else this.warn('tool_weak');
      if (loose) for (const [k, n] of dropsOf(loose)) this.spill(k, n, x, y + 1, z);
      if (b.id === ID.bamboo && out.length > 1) this.spill('bamboo', out.length - 1, x, y + 1, z);
    }
    this.achieve('first_break'); if (b.id === ID.diamond_ore && this.able(b)) this.achieve('diamond_miner');
  },
  able(b) { const i = this.item(); if (i?.tool === 'drill') return !!Tech.drill() && b.hard < Infinity; return !b.level || (i?.tool === b.tool && i.tier >= b.level); },
  hardness(b) { const i = this.item(), L = G.hot[G.slot]?.en?.eff || 0, fast = L && (i.tool === b.tool || i.tool === 'drill') ? 1 / (1 + .45 * L) : 1; if (i?.tool === 'drill' && Tech.drill()) return b.hard * .08 * fast; return fast * b.hard * (i?.tool && i.tool === b.tool ? [1, .5, .36, .26, .17][i.tier] : 1) * (this.able(b) ? 1 : 2); },
  warn(k) { if (this.clock < (this.warned || 0)) return; this.warned = this.clock + 4; UI.toast(T(k)); Sfx.play('no'); },
  facing() { return [2, 3, 0, 1][Math.round(G.p.yaw / (Math.PI / 2)) & 3]; },
  poseOf(b, h) { // meta for a freshly placed block
    const wall = h.n[1] ? -1 : SIDES.findIndex(s => s[0] === -h.n[0] && s[2] === -h.n[2]), f = this.facing();
    if (b.shape === 'stair' || b.shape === 'lever' || b.shape === 'chair' || b.shape === 'door' || b.shape === 'repeater' || b.shape === 'belt' || b.shape === 'arm') return f;
    if (b.shape === 'piston') { const d = this.dir(), k = [0, 1, 2].reduce((a, i) => Math.abs(d[i]) > Math.abs(d[a]) ? i : a, 0); return k * 2 + (d[k] > 0 ? 1 : 0); } // faces the player
    if (b.shape === 'torch') return wall >= 0 ? wall : 4;
    if (b.box) return (f + 2) & 3;
    if (b.axis) return h.n[0] ? 1 : h.n[2] ? 2 : 0;
    if (b.shape === 'ladder' || b.shape === 'button' || b.shape === 'trapdoor') return wall >= 0 ? wall : f;
    if (b.shape === 'sign') return wall >= 0 ? wall : 4 + (f + 2) % 4;
    return 0;
  },
  interact(h) {
    const { x, y, z, c } = h, b = blk(c), m = meta(c);
    if (b.id === ID.grave) return this.openGrave(x, y, z, c);
    if (b.id === ID.bed) return this.sleep(x, y, z);
    if (b.id === ID.enchant_table) { this.free(); UI.openEnchant(); return true; }
    if (b.shape === 'trapdoor') this.edit([[x, y, z, mk(b.id, m ^ 4)]]);
    else if (b.shape === 'lever') { this.edit([[x, y, z, mk(b.id, m ^ 4)]]); this.signals([[x, y, z]]); }
    else if (b.shape === 'button') { if (!(m & 4)) { this.edit([[x, y, z, mk(b.id, m | 4)]]); this.signals([[x, y, z]]); G.buttons.push([this.clock + 1, x, y, z]); } }
    else if (b.id === ID.berry_bush && m >= 3) { this.edit([[x, y, z, mk(b.id, 1)]]); this.spill('berries', 2 + (Math.random() * 2 | 0), x, y, z); Sfx.hit('plant', 'break'); return true; } // pick the berries, the bush stays
    else if (b.id === ID.beehive_full) { this.edit([[x, y, z, mk(ID.beehive, m)]]); this.spill('honeycomb', 3, x, y, z); Sfx.hit('wood', 'break'); this.achieve('beekeeper'); return true; }
    else if (b.id === ID.cake) { const p = G.p; if (G.meta.mode !== 'survival' || p.food >= 20) return false; p.food = Math.min(20, p.food + 3); this.edit([[x, y, z, m + 1 >= 6 ? 0 : mk(b.id, m + 1)]]); Sfx.play('eat'); this.achieve('sweet_tooth'); return true; }
    else if (b.id === ID.market) { if (G.meta.mode === 'survival' && hasMod('econ')) { this.free(); UI.openMarket(); } }
    else if (b.box) { this.free(); UI.openInventory(this.boxAt(x, y, z, c), b.machine ? b.key : b.box); }
    else if (b.shape === 'sign') this.openSign(x, y, z);
    else if (b.shape === 'repeater') this.edit([[x, y, z, mk(b.id, (m & 3) | ((m >> 2) + 1 & 3) << 2)]]);
    else if (b.id === ID.note_block) { const n = ((m & 31) + 1) % 25; this.edit([[x, y, z, mk(b.id, n | (m & 32))]]); Sfx.note(n); }
    else if (b.shape === 'door') { const y0 = b.id === ID.door_top ? y - 1 : y, n = (m + 4) % 8; this.edit([[x, y0, z, ID.door_bottom], [x, y0 + 1, z, ID.door_top]].filter(q => G.w.block(q[0], q[1], q[2]).id === q[3]).map(q => [q[0], q[1], q[2], mk(q[3], n)])); }
    else return false;
    Sfx.hit('wood', 'step'); Sfx.play('click'); return true;
  },
  place(h) {
    const it = this.item(), w = G.w, p = G.p; if (!it || !it.block || G.game && G.game.kind !== 'speedbuild') return;
    const b = BLOCKS[it.block], swap = blk(h.c).soft; let x = h.x, y = h.y, z = h.z; if (!swap) { x += h.n[0]; y += h.n[1]; z += h.n[2]; if (!h.n[0] && !h.n[1] && !h.n[2]) return; }
    if (b.shape === 'lily_pad') { while (isWater(Math.max(0, w.get(x, y, z)))) y++; if (w.get(x, y, z) !== 0 || !isWater(w.get(x, y - 1, z))) return; }
    const cur = w.get(x, y, z); if (G.game && !Mini.buildable(x, y, z)) return; if (cur < 0 || y < 1 || y >= CH - 1 || !(cur === 0 || isWater(cur) || (swap && blk(cur).soft))) return;
    if (b.waterlogged && !isWater(cur)) return; if (b.stages && !(b.bush ? [ID.grass, ID.dirt, ID.farmland, ID.farmland_wet].includes(w.get(x, y - 1, z) & 255) : isSoil(w.get(x, y - 1, z)))) return this.warn('need_soil');
    const m = this.poseOf(b, swap ? { n: [0, 1, 0] } : h), cells = b.shape === 'door' ? [[x, y, z, mk(ID.door_bottom, m)], [x, y + 1, z, mk(ID.door_top, m)]] : [[x, y, z, mk(b.id, m)]];
    if (b.shape === 'door' && !blk(Math.max(0, w.get(x, y + 1, z))).walk) return;
    if (!b.walk && w.hits(p.x, p.y, p.z, 0.3, 1.6, cells)) return;
    this.edit(cells); if (b.box) G.boxes.set(pkey(x, y, z), newBox(b.box, b)); p.swing = 1; Sfx.hit(b.snd, 'place'); G.placed++; Inv.useOne(); this.achieve('first_place'); if (G.placed >= 100) this.achieve('builder_100');
    this.changed(cells.map(c => c.slice(0, 3))); if (b.shape === 'sign') this.openSign(x, y, z);
  },
  use(first) { // place / interact
    const h = this.aim(), it = this.item(); G.p.swing = 1;
    if (it?.key === 'selection_wand' && G.meta.mode === 'creative') { if (h && first) { G.sel1 = [h.x, h.y, h.z]; UI.toast(`${T('pos1_set')}: ${G.sel1.join(' ')}`); } return; }
    if (first && it?.key === 'fishing_rod') return this.cast();
    if (first && it?.key === 'map') return this.makeMap();
    if (first && it?.map && !(h && blk(h.c).box && !G.p.sneak)) { this.free(); return UI.openMap(G.hot[G.slot]); }
    if (first && (it?.book || it?.guide) && !(h && blk(h.c).box && !G.p.sneak)) { this.free(); return UI.openBook(G.hot[G.slot]); }
    if (first && this.useOn(this.aimEntity(h), it)) return;
    if (first && h && G.game && Mini.use(h, it)) return;
    if (first && h && !(G.p.sneak && it?.block != null) && this.interact(h)) return; // sneaking places against chests, doors and levers
    if (it?.bow) { if (first && !G.game) this.drawBow(); return; }
    if (first && it?.armor) return this.equip();
    if (first && it && this.useTool(it, h)) return;
    if (first && it?.food && (!h || !it.block)) return this.eat();
    if (h) this.place(h);
  },
  hit(first) { // break, or eat with food in hand
    const h = this.aim(), it = this.item(); if (first) G.p.swing = 1;
    if (it?.key === 'selection_wand' && G.meta.mode === 'creative') { if (h && first) { G.sel2 = [h.x, h.y, h.z]; UI.toast(`${T('pos2_set')}: ${G.sel2.join(' ')}`); } return; }
    const t = first && this.aimEntity(h); if (t && !G.game && G.boats.includes(t)) { G.boats.splice(G.boats.indexOf(t), 1); Sfx.hit('wood', 'break'); if (G.meta.mode === 'survival') this.spill('boat', 1, t.x - .5, t.y, t.z - .5); return; }
    if (t && G.w.mobs.includes(t)) return this.strike(t);
    if (G.game) return Mini.dig(h); // minigames only let you dig what the game allows
    if (first && G.meta.mode === 'survival' && it?.food && this.eat()) return;
    if (h && G.meta.mode === 'creative') this.breakBlock(h);
  },
  eat() { const it = this.item(), p = G.p; if (!it?.food || G.meta.mode !== 'survival' || p.food >= 20) return false; p.food = Math.min(20, p.food + it.food); if (it.heal) p.hp = Math.min(20, p.hp + it.heal); this.ate(it.key); Inv.useOne(); if (it.left) this.hand(it.left); Sfx.play('eat'); return true; },
  pick() {
    const h = this.aim(), k = h && ITEM_OF[blk(h.c).id]; if (!k) return;
    let i = G.hot.findIndex(s => s && s.k === k); if (i >= 0) return this.select(i);
    if (G.meta.mode === 'creative') G.hot[G.slot] = { k }; else { i = G.pack.findIndex(s => s && s.k === k); if (i < 0) return; [G.pack[i], G.hot[G.slot]] = [G.hot[G.slot], G.pack[i]]; } Sfx.play('click');
  },

  // ---------- Gravity and signals ----------
  changed(cells) { this.gravity(cells); this.signals(cells); },
  gravity(cells) {
    const w = G.w, gone = new Map(), open = (x, y, z) => { const c = w.get(x, y, z); return gone.has(pkey(x, y, z)) || c === 0 || (c > 0 && (isWater(c) || blk(c).plant)); };
    for (const [x, y, z] of cells) for (const s of [y, y + 1]) {
      if (!w.block(x, s, z).falls || !open(x, s - 1, z)) continue;
      for (let k = s; w.block(x, k, z).falls && !gone.has(pkey(x, k, z)); k++) { gone.set(pkey(x, k, z), [x, k, z, 0]); G.falling.push({ x, y: k, z, py: k, id: w.block(x, k, z).id, vy: 0 }); }
    }
    if (gone.size) this.edit([...gone.values()]);
  },
  fall() {
    const w = G.w; if (!G.falling.length) return;
    G.falling = G.falling.filter(f => {
      f.py = f.y; f.vy = Math.max(-0.45, f.vy - 0.02); f.y += f.vy; const y = Math.floor(f.y + 0.001), c = w.get(f.x, y, f.z);
      if (y <= 0) return false; if (c === 0 || (c > 0 && (isWater(c) || blk(c).plant))) return true;
      if (c < 0) return true;
      const t = w.get(f.x, y + 1, f.z);
      if (t === 0 || isWater(t) || blk(t).plant) { this.edit([[f.x, y + 1, f.z, f.id]]); Sfx.hit('sand', 'place'); } else if (G.meta.mode === 'survival') this.spill(ITEM_OF[f.id], 1, f.x, y + 1, f.z);
      return false;
    });
  },
  signals(cells) { // recomputes every wire network touching these cells, then doors, trapdoors and lamps next to them
    const w = G.w, out = new Map(), get = p => out.has(pkey(...p)) ? out.get(pkey(...p))[3] : Math.max(0, w.get(...p)), near = p => DIRS.map(d => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]), put = (p, v) => out.set(pkey(...p), [...p, v]);
    const wire = p => blk(get(p)).shape === 'wire', feed = (q, p) => this.src(get, q, p) || (blk(get(q)).full && this.strong(get, q));
    const seeds = new Map(); for (const p of cells) for (const q of [p, ...near(p)]) seeds.set(pkey(...q), q);
    if (![...seeds.values()].some(p => wired(blk(get(p))))) return;
    const seen = new Set(), check = new Map(seeds);
    for (const s of seeds.values()) {
      if (seen.has(pkey(...s)) || !wire(s)) continue; const net = [], stack = [s]; seen.add(pkey(...s));
      while (stack.length && net.length < 2048) { const p = stack.pop(); net.push(p); for (const q of near(p)) if (!seen.has(pkey(...q)) && wire(q)) { seen.add(pkey(...q)); stack.push(q); } }
      const on = net.some(p => near(p).some(q => feed(q, p))); for (const p of net) { const v = mk(ID.signal_wire, on ? 1 : 0); if (get(p) !== v) put(p, v); for (const q of near(p)) check.set(pkey(...q), q); }
    }
    const power = p => near(p).some(q => this.src(get, q, p) || (wire(q) && meta(get(q)) & 1)), done = new Set(), lit = [];
    for (const p of [...check.values()]) if (blk(get(p)).full) for (const q of near(p)) check.set(pkey(...q), q); // reach through blocks to torches and repeaters
    for (const p of check.values()) {
      const c = get(p), b = blk(c), m = meta(c);
      const pair = [[ID.lamp_off, ID.lamp_on], [ID.crystal_lamp, ID.crystal_lamp_on]].find(q => q.includes(b.id));
      if (pair) { const v = pair[power(p) ? 1 : 0]; if (v !== b.id) put(p, v); }
      else if (b.id === ID.signal_torch || b.id === ID.signal_torch_off) this.later(p, RT);
      else if (b.id === ID.repeater || b.id === ID.repeater_on) this.later(p, RT * ((m >> 2 & 3) + 1));
      else if (b.shape === 'piston') this.later(p, 2);
      else if (b.id === ID.note_block || b.id === ID.tnt) this.later(p, 1);
      else if (b.shape === 'trapdoor') { const near4 = near(p).some(q => wired(blk(get(q))) && blk(get(q)).shape !== 'trapdoor'); if (near4 && power(p) !== !!(m & 4)) put(p, mk(b.id, m ^ 4)); }
      else if (b.shape === 'door') {
        const lo = b.id === ID.door_top ? [p[0], p[1] - 1, p[2]] : p, hi = [lo[0], lo[1] + 1, lo[2]]; if (done.has(pkey(...lo)) || blk(get(lo)).id !== ID.door_bottom) continue; done.add(pkey(...lo));
        if (![...near(lo), ...near(hi)].some(q => wired(blk(get(q))) && blk(get(q)).shape !== 'door')) continue; // hand-operated
        const on = power(lo) || power(hi), dm = meta(get(lo)); if (on !== dm >= 4) { put(lo, mk(ID.door_bottom, (dm + 4) % 8)); if (blk(get(hi)).id === ID.door_top) put(hi, mk(ID.door_top, (dm + 4) % 8)); }
      }
    }
    if (out.size) this.edit([...out.values()]);
  },
  // ---------- Circuits: sources, delayed parts and pistons ----------
  src(get, q, to) { // does the cell at q send power into the cell at to? (wires are handled as networks)
    const c = get(q), b = blk(c), m = meta(c), same = a => a[0] === to[0] && a[1] === to[1] && a[2] === to[2];
    if (b.shape === 'lever' || b.shape === 'button') return !!(m & 4);
    if (b.shape === 'plate') return !!(m & 1);
    if (b.id === ID.signal_block) return true;
    if (b.id === ID.counter) return !!(m & 1);
    if (b.id === ID.signal_torch) return !same(torchBase(q, m));
    if (b.id === ID.repeater_on) return same([q[0] + SIDES[m & 3][0], q[1], q[2] + SIDES[m & 3][2]]);
    return false;
  },
  strong(get, q) { return DIRS.some(d => this.src(get, [q[0] + d[0], q[1] + d[1], q[2] + d[2]], q)); }, // a block a source points into
  charged(get, q, skip) { // q gets power from a neighbour other than skip
    return DIRS.some(d => { const r = [q[0] + d[0], q[1] + d[1], q[2] + d[2]]; if (skip && r[0] === skip[0] && r[1] === skip[1] && r[2] === skip[2]) return false; const c = get(r); return this.src(get, r, q) || (blk(c).shape === 'wire' && meta(c) & 1); });
  },
  later(p, t) { const k = pkey(...p); if (!G.pend.has(k)) G.pend.set(k, [this.n + t, p]); },
  update(p) { // a delayed part looks at its inputs again
    const w = G.w, c = w.get(...p); if (c <= 0) return; const b = blk(c), m = meta(c), get = q => Math.max(0, w.get(...q));
    const fed = q => this.src(get, q, p) || (blk(get(q)).shape === 'wire' && meta(get(q)) & 1) || (blk(get(q)).full && this.charged(get, q, p));
    const block = () => DIRS.some(d => { const q = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; return blk(get(q)).full && this.charged(get, q, p); });
    let v = c, out = [];
    if (b.id === ID.signal_torch || b.id === ID.signal_torch_off) { const base = torchBase(p, m); v = mk(fed(base) ? ID.signal_torch_off : ID.signal_torch, m); out = DIRS.map(d => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]); }
    else if (b.id === ID.repeater || b.id === ID.repeater_on) { const [sx, , sz] = SIDES[m & 3]; v = mk(fed([p[0] - sx, p[1], p[2] - sz]) ? ID.repeater_on : ID.repeater, m); out = [[p[0] + sx, p[1], p[2] + sz]]; }
    else if (b.id === ID.note_block) { const on = this.charged(get, p) || block(); if (on && !(m & 32)) { Sfx.note(m & 31); G.bits.push({ x: p[0] + .5, y: p[1] + 1.1, z: p[2] + .5, vx: 0, vy: .03, vz: 0, up: -.0005, c: [[80, 200, 120], [240, 80, 160], [90, 150, 250]][m % 3], l: 30, s: .15 }); } v = mk(b.id, (m & 31) | (on ? 32 : 0)); }
    else if (b.id === ID.tnt) { if (this.charged(get, p) || block()) this.ignite(...p); return; }
    else if (b.shape === 'piston') return this.piston(p, c, this.charged(get, p) || block());
    if (v !== c) { this.edit([[...p, v]]); this.signals([p, ...out]); }
  },
  movable(v) { const b = blk(v); return !(b.id === ID.bedrock || b.id === ID.obsidian || b.box || b.shape === 'door' || b.shape === 'sign' || b.id === ID.piston_head || b.id === ID.tnt_lit || (b.shape === 'piston' && meta(v) & 8)); },
  piston(p, c, on) {
    const w = G.w, m = meta(c), d = DIRS[m & 7], sticky = (c & 255) === ID.sticky_piston, at = k => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], free = v => v === 0 || isWater(v) || blk(v).soft || blk(v).plant;
    if (on && !(m & 8)) { // push up to 12 blocks one step forward
      const line = []; let k = 1;
      for (; k <= 13; k++) { const q = at(k), v = w.get(...q); if (v < 0 || q[1] < 1 || q[1] >= CH - 1) return; if (free(v)) break; if (!this.movable(v)) return; line.push([q, v]); }
      if (k > 13) return; const end = at(k), ev = w.get(...end);
      if (ev > 0 && !isWater(ev) && G.meta.mode === 'survival') for (const [i, n] of dropsOf(ev)) this.spill(i, n, ...end);
      const cells = []; for (let i = line.length - 1; i >= 0; i--) { const [q, v] = line[i]; cells.push([q[0] + d[0], q[1] + d[1], q[2] + d[2], v]); }
      cells.push([...at(1), mk(ID.piston_head, (m & 7) | (sticky ? 8 : 0))], [...p, mk(c & 255, m | 8)]);
      const P = G.p; if (cells.some(([x, y, z]) => Math.abs(P.x - x - .5) < .8 && Math.abs(P.z - z - .5) < .8 && P.y < y + 1 && P.y + 1.8 > y)) { P.x += d[0]; P.y += d[1]; P.z += d[2]; }
      this.edit(cells); this.changed(cells.map(q => q.slice(0, 3)).concat(line.map(q => q[0]))); Sfx.play('piston');
    } else if (!on && m & 8) { // pull the head back, a sticky one brings the block in front along
      const h = at(1), f = at(2), v = w.get(...f), cells = [[...p, mk(c & 255, m & 7)]];
      if ((w.get(...h) & 255) === ID.piston_head) cells.push([...h, sticky && v > 0 && !free(v) && this.movable(v) ? v : 0]);
      if (sticky && v > 0 && !free(v) && this.movable(v)) cells.push([...f, 0]);
      this.edit(cells); this.changed(cells.map(q => q.slice(0, 3))); Sfx.play('piston');
    }
  },
  machines() {
    const w = G.w, p = G.p;
    for (const [k, [t, q]] of G.pend) if (this.n >= t) { G.pend.delete(k); this.update(q); }
    G.buttons = G.buttons.filter(([t, x, y, z]) => { if (this.clock < t) return true; const c = w.get(x, y, z); if (c > 0 && blk(c).shape === 'button') { this.edit([[x, y, z, mk(c & 255, meta(c) & 3)]]); this.signals([[x, y, z]]); } return false; });
    const f = [Math.floor(p.x), Math.floor(p.y + 0.05), Math.floor(p.z)], on = w.block(...f).shape === 'plate' ? f : null, old = G.plate;
    if (String(on) === String(old)) return; G.plate = on;
    for (const [q, m] of [[old, 0], [on, 1]]) if (q && w.block(...q).shape === 'plate') { this.edit([[...q, mk(ID.pressure_plate, m)]]); this.signals([q]); Sfx.play('click'); }
  },

  // ---------- Items on the ground ----------
  spill(k, n, x, y, z) { // pops out of a block
    if (!k) return; const a = Math.random() * 6.28, d = newDrop(k, n, x + .5, y + .35, z + .5); Object.assign(d, { vx: Math.cos(a) * .03, vz: Math.sin(a) * .03, vy: .09, wait: 14 }); G.drops.push(d); if (G.drops.length > 256) G.drops.shift();
  },
  throwItem(k, n) { const p = G.p, v = this.dir(), d = newDrop(k, n, p.x + v[0] * .4, p.y + EYE - .3, p.z + v[2] * .4); Object.assign(d, { vx: v[0] * .14, vy: v[1] * .14 + .05, vz: v[2] * .14, wait: 70 }); G.drops.push(d); },
  wear(n = 1) { // the tool in hand wears down, and breaks when it is used up
    const s = G.hot[G.slot], it = s && ITEM[s.k]; if (!it?.dur || !n || G.meta.mode !== 'survival' || G.game) return; const u = s.en?.unb || 0; if (u && Math.random() < u / (u + 1)) return; s.d = (s.d || 0) + n; if (s.d < it.dur) return;
    G.hot[G.slot] = null; UI.toast(T('tool_broke').replace('{t}', itemName(it.name)), 'bad'); Sfx.play('snap'); this.hearts({ x: G.p.x + this.dir()[0], y: G.p.y + EYE - 1, z: G.p.z + this.dir()[2] }, [150, 140, 130]);
  },
  pickBook(d) { const bag = [G.hot, G.pack].find(b => b.includes(null)); if (!bag) return d.n; bag[bag.indexOf(null)] = { k: d.k, n: 1, ...d.data }; return 0; }, // a written book keeps its pages
  toss(all) { const s = G.hot[G.slot]; if (!s) return; const n = all && s.n ? s.n : 1; this.throwItem(s.k, n); const b = stackExtra(s); if (Object.keys(b).length) G.drops[G.drops.length - 1].data = b; G.p.swing = 1; if (G.meta.mode === 'survival' && n === 1) Inv.useOne(); else G.hot[G.slot] = null; Sfx.play('pop'); },
  hand(k) { if (G.meta.mode === 'survival' && Inv.add(k, 1)) this.throwItem(k, 1); }, // into the bag, or at the feet when it is full
  stepDrops() {
    const w = G.w, p = G.p, L = G.drops;
    G.drops = L.filter(d => {
      d.px = d.x; d.py = d.y; d.pz = d.z; const c = w.get(Math.floor(d.x), Math.floor(d.y + .1), Math.floor(d.z)); if (c < 0) return true; d.age++;
      const tx = p.x - d.x, ty = p.y + .7 - d.y, tz = p.z - d.z, far = Math.hypot(tx, ty, tz);
      if ((d.home || d.age > d.wait) && far < (d.home ? 40 : 2.2) && Inv.room(d.k)) {
        if (far < .75) { const left = d.data ? this.pickBook(d) : Inv.add(d.k, d.n); if (left < d.n) { Sfx.play('pop'); if (d.k === 'iron_ingot') this.achieve('iron_age'); } d.n = left; return left > 0; }
        const s = (d.home ? .2 : .1) / far; d.x += tx * s; d.y += ty * s; d.z += tz * s; return true;
      }
      const hit = (x, y, z) => w.hits(x, y, z, .12, .24); if (hit(d.x, d.y, d.z)) { d.y += .06; return true; }
      d.vy = isWet(c) ? Math.min(.025, d.vy + .004) : Math.max(-.5, d.vy - .009); let g = .985;
      if (hit(d.x, d.y + d.vy, d.z)) { if (d.vy < 0) g = .75; d.vy = 0; } else d.y += d.vy;
      if (!hit(d.x + d.vx, d.y, d.z)) d.x += d.vx; else d.vx = 0; if (!hit(d.x, d.y, d.z + d.vz)) d.z += d.vz; else d.vz = 0; d.vx *= g; d.vz *= g;
      return d.age < 18000 && d.y > -5;
    });
    if (this.n % 20 === 0) for (const a of G.drops) for (const b of G.drops) if (a !== b && a.k === b.k && a.n && b.n && a.n + b.n <= maxOf(a.k) && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < .9) { a.n += b.n; b.n = 0; }
    if (this.n % 20 === 0) G.drops = G.drops.filter(d => d.n > 0);
  },

  // ---------- Chests and furnaces ----------
  boxAt(x, y, z, c) { // a chest without contents is one the world was generated with
    const k = pkey(x, y, z), t = blk(c).box; let b = G.boxes.get(k); if (b && b.t === t) return b;
    G.boxes.set(k, b = newBox(t, blk(c))); if (t !== 'chest') return b;
    const loot = LOOT[meta(c) >> 2] || [], r = rng(G.w.seed ^ Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791));
    for (const [i, lo, hi, chance] of loot) if (r() < chance) { let s = r() * 24 | 0; while (b.s[s]) s = (s + 1) % 24; b.s[s] = { k: i, n: lo + (r() * (hi - lo + 1) | 0) }; } if (loot.length) this.achieve('treasure'); return b;
  },
  stepBoxes() {
    if (this.n % 10) return;
    for (const [k, b] of G.boxes) {
      if (b.t !== 'furnace') continue; const [i, f, o] = b.s, out = i && SMELT[i.k], can = out && (!o || (o.k === out && o.n < maxOf(out)));
      if (b.burn <= 0 && can && f && FUEL[f.k]) { b.burn = b.max = FUEL[f.k] * 300; if (!--f.n) b.s[1] = null; }
      if (b.burn > 0) { b.burn -= 10; if (can) { b.cook += 10; if (b.cook >= 300) { b.cook = 0; this.xp(SMELT_XP[out] || .1); if (o) o.n++; else b.s[2] = { k: out, n: 1 }; if (!--i.n) b.s[0] = null; } } } if (!can || b.burn <= 0) b.cook = Math.max(0, can ? b.cook - 10 : 0);
      const [x, y, z] = k.split(',').map(Number), c = G.w.get(x, y, z), want = b.burn > 0 ? ID.furnace_on : ID.furnace; if (c > 0 && blk(c).box === 'furnace' && (c & 255) !== want) this.edit([[x, y, z, mk(want, meta(c))]]);
    }
  },

  // ---------- Tools, animals and boats ----------
  aimEntity(h) { // the animal or boat in front of the block being looked at
    const p = G.p, o = [p.x, p.y + EYE - (p.crouch || 0) * 0.2, p.z], d = this.dir(); let best = null, near = Math.min(4.5, h && !blk(h.c).walk ? h.t : 9); // grass and flowers do not hide animals
    const test = (e, r, H) => { let a = 0, b = near; for (const [i, lo, hi] of [[0, e.x - r, e.x + r], [1, e.y, e.y + H], [2, e.z - r, e.z + r]]) { if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo || o[i] > hi) return; continue; } const t0 = (lo - o[i]) / d[i], t1 = (hi - o[i]) / d[i]; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a <= b) { near = a; best = e; } };
    for (const m of G.w.mobs) if (!m.dying) { const [r, H] = reach(m); test(m, r, H); } for (const b of G.boats) if (b !== p.boat) test(b, .8, .55); return best;
  },
  hearts(m, c = [240, 70, 120]) { for (let i = 0; i < 7; i++) G.bits.push({ x: m.x + Math.random() - .5, y: m.y + .7 + Math.random() * .5, z: m.z + Math.random() - .5, vx: 0, vy: .012, vz: 0, c, l: 40 + Math.random() * 20, s: .08, up: -.0001 }); },
  useOn(e, it) {
    if (!e) return false; const p = G.p, done = () => { p.swing = 1; return true; };
    if (G.game && G.w.mobs.includes(e)) { Mini.talk(e); return done(); }
    if (G.boats.includes(e)) { if (p.boat) return false; p.boat = e; this.achieve('sailor'); return done(); }
    if (e.type === 'villager' && !e.dying) { this.trade(e, it); return done(); }
    if (it && FEED[e.type] === it.key && !(e.baby > 0) && !(e.rest > 0) && !(e.love > 0)) { G.w.tend(e); e.love = 1800; Inv.useOne(); this.hearts(e); Sfx.play('eat'); return done(); }
    if (it && e.baby > 0 && FEED[e.type] === it.key) { e.baby = Math.max(1, e.baby - 2400); Inv.useOne(); this.hearts(e, [150, 220, 90]); Sfx.play('eat'); return done(); }
    if (it?.key === 'shears' && e.type === 'sheep' && !(e.shorn > 0) && !(e.baby > 0)) { e.shorn = 10800; this.spill('white_wool', 1 + (Math.random() * 3 | 0), e.x - .5, e.y + .6, e.z - .5); Sfx.hit('cloth', 'break'); this.wear(1); return done(); }
    if (it?.key === 'bucket' && (e.type === 'cow' || e.type === 'goat') && !(e.baby > 0)) { this.swap('milk_bucket'); Sfx.play('splash'); return done(); }
    return false;
  },
  swap(k) { if (G.meta.mode === 'creative') { G.hot[G.slot] = { k }; return; } const s = G.hot[G.slot]; if (s.n === 1) G.hot[G.slot] = { k, n: 1 }; else { s.n--; this.hand(k); } },
  useTool(it, h) {
    const w = G.w, p = G.p, free = c => c === 0 || (c > 0 && (isWater(c) || blk(c).soft));
    if (it.tool === 'hoe') {
      if (!h || h.n[1] < 0 || ![ID.grass, ID.dirt, ID.dry_grass, ID.crystal_grass].includes(h.c & 255)) return false; const up = w.get(h.x, h.y + 1, h.z); if (up && !blk(up).soft) return false;
      this.edit([[h.x, h.y, h.z, this.damp(h.x, h.y, h.z) ? ID.farmland_wet : ID.farmland], ...(up ? [[h.x, h.y + 1, h.z, 0]] : [])]); if (up && G.meta.mode === 'survival') for (const [k, n] of dropsOf(up)) this.spill(k, n, h.x, h.y + 1, h.z); Sfx.hit('dirt', 'dig'); this.wear(1); return true;
    }
    if (it.key === 'bucket' || it.key === 'boat') {
      const q = w.ray([p.x, p.y + EYE, p.z], this.dir(), 5, true); if (!q || !isWater(q.c)) return it.key === 'bucket';
      if (it.key === 'boat') { G.boats.push(newBoat(q.x + .5, q.y + .7, q.z + .5, p.yaw)); Inv.useOne(); Sfx.play('splash'); return true; }
      if (q.c === ID.water) { this.edit([[q.x, q.y, q.z, 0]]); this.swap('water_bucket'); Sfx.play('splash'); } return true;
    }
    if (it.spawn) { // spawn egg: the animal appears on the face looked at, fish in the water looked at
      const q = it.spawn === 'fish' || it.spawn === 'turtle' ? w.ray([p.x, p.y + EYE, p.z], this.dir(), 5, true) : h; if (!q) return true;
      const s = isWater(q.c) || blk(q.c).soft, x = q.x + (s ? 0 : q.n[0]), y = q.y + (s ? 0 : q.n[1]), z = q.z + (s ? 0 : q.n[2]), home = w.chunk(x >> 4, z >> 4);
      if (!home || w.mobs.length >= 200 || (it.spawn === 'fish' && !isWet(Math.max(0, w.get(x, y, z))))) return true;
      const m = Object.assign(newMob(it.spawn, x + .5, y + (it.spawn === 'fish' ? .3 : 0), z + .5, (p.yaw / RAD + 180) % 360), { home }); w.tend(m); w.mobs.push(m);
      p.swing = 1; this.hearts(m, [250, 250, 250]); Sfx.play('pop'); if (G.meta.mode === 'survival') Inv.useOne(); return true;
    }
    if (it.key === 'flint_and_steel') {
      if (!h) return true; p.swing = 1; Sfx.play('strike'); this.wear(1);
      if ((h.c & 255) === ID.tnt) { this.ignite(h.x, h.y, h.z); return true; }
      const q = [h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]];
      if (q[1] > 0 && q[1] < CH - 1 && w.get(...q) === 0) this.edit([[...q, ID.fire]]);
      return true;
    }
    if (it.key === 'water_bucket') { if (!h) return true; const s = blk(h.c).soft, c = [h.x + (s ? 0 : h.n[0]), h.y + (s ? 0 : h.n[1]), h.z + (s ? 0 : h.n[2])]; if (c[1] > 0 && c[1] < CH - 1 && free(w.get(...c))) { this.edit([[...c, ID.water]]); if (G.meta.mode === 'survival') this.swap('bucket'); Sfx.play('splash'); } return true; }
    return false;
  },
  stepBoats() {
    const w = G.w;
    for (const b of G.boats) {
      b.px = b.x; b.py = b.y; b.pz = b.z; const X = Math.floor(b.x), Z = Math.floor(b.z); if (w.get(X, 1, Z) < 0) continue;
      let top = null; for (let y = Math.floor(b.y + 1.2); y >= Math.floor(b.y - .4); y--) if (isWet(Math.max(0, w.get(X, y, Z)))) { top = y + .74; break; }
      b.wet = top !== null; if (b.wet) { b.vy = 0; b.y += (top - b.y) * .16; } else { b.vy = Math.max(-.5, b.vy - .009); if (w.hits(b.x, b.y + b.vy, b.z, .6, .4)) b.vy = 0; else b.y += b.vy; }
      if (Math.abs(b.v) < .0005) { b.v = 0; continue; } const dx = Math.sin(b.yaw) * b.v, dz = -Math.cos(b.yaw) * b.v; let bump = 0;
      if (!w.hits(b.x + dx, b.y + .2, b.z, .6, .4)) b.x += dx; else bump = 1; if (!w.hits(b.x, b.y + .2, b.z + dz, .6, .4)) b.z += dz; else bump = 1; b.v *= bump ? .8 : b.wet ? .985 : .86;
      if (b.wet && Math.abs(b.v) > .08 && this.n % 5 === 0) G.bits.push({ x: b.x - dx * 5 + Math.random() - .5, y: b.y + .25, z: b.z - dz * 5 + Math.random() - .5, vx: 0, vy: .04, vz: 0, c: [210, 232, 255], l: 18, s: .07 });
    }
  },

  // ---------- Fishing ----------
  cast() {
    const p = G.p, v = this.dir(), b = G.bob; p.swing = 1;
    if (b) {
      G.bob = null; Sfx.play('reel'); this.wear(1); if (!(b.bite > 0)) return;
      const q = Math.random(), k = q < .68 ? 'raw_fish' : q < .78 ? 'kelp' : q < .84 ? 'lily_pad' : q < .9 ? 'stick' : q < .96 ? 'iron_ore' : q < .99 ? 'gold_ingot' : 'diamond', d = newDrop(k, 1, b.x, b.y + .2, b.z); d.home = true; G.drops.push(d); Sfx.play('splash'); this.achieve('angler'); this.xp(1 + Math.floor(Math.random() * 3)); return;
    }
    G.bob = { x: p.x + v[0] * .5, y: p.y + EYE + v[1] * .5, z: p.z + v[2] * .5, vx: v[0] * .26, vy: v[1] * .26 + .07, vz: v[2] * .26, wait: 240 + Math.random() * 540, bite: 0, slot: G.slot }; Sfx.play('reel');
  },
  stepBob() {
    const b = G.bob, w = G.w, p = G.p; if (!b) return; b.px = b.x; b.py = b.y; b.pz = b.z;
    if (this.item()?.key !== 'fishing_rod' || G.slot !== b.slot || Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) > 26) { G.bob = null; return; }
    const X = Math.floor(b.x), Z = Math.floor(b.z), c = w.get(X, Math.floor(b.y), Z); if (c < 0) return;
    if (isWet(c)) {
      let y = Math.floor(b.y); while (y < CH - 1 && isWet(Math.max(0, w.get(X, y + 1, Z)))) y++; b.vx *= .9; b.vz *= .9; b.vy = 0; b.y += (y + .84 - (b.bite > 0 ? .28 : 0) - b.y) * .2; if (!b.in) { b.in = true; Sfx.play('splash'); }
      if (b.bite > 0) { if (--b.bite <= 0) b.wait = 200 + Math.random() * 400; }
      else if ((b.wait -= G.rain > .5 ? 1.5 : 1) <= 0) { b.bite = 55; Sfx.play('bite'); for (let i = 0; i < 10; i++) G.bits.push({ x: b.x + Math.random() * .4 - .2, y: b.y + .1, z: b.z + Math.random() * .4 - .2, vx: (Math.random() - .5) * .04, vy: .05 + Math.random() * .04, vz: (Math.random() - .5) * .04, c: [214, 234, 255], l: 25, s: .06 }); }
    } else { b.vy -= .008; if (w.hits(b.x, b.y + b.vy, b.z, .05, .1)) { b.vy = 0; b.vx = b.vz = 0; } else b.y += b.vy; }
    if (!w.hits(b.x + b.vx, b.y, b.z + b.vz, .05, .1)) { b.x += b.vx; b.z += b.vz; }
  },

  // ---------- Fire and explosives ----------
  ignite(x, y, z, t) { this.edit([[x, y, z, ID.tnt_lit]]); if (t) G.w.fuse.set(pack(x, y, z), t); Sfx.play('fuse'); },
  stepFire() {
    const w = G.w, p = G.p;
    for (const [k, t] of w.fuse) { if (w.get(...unpack(k)) < 0) continue; if (t > 1) w.fuse.set(k, t - 1); else { w.fuse.delete(k); this.explode(...unpack(k)); } }
    if (this.n % 12 || !w.fires.size) return;
    const out = new Map(), lit = [], rain = this.wx === 'rain' && G.rain > .5; let near = false;
    for (const [k, age] of w.fires) {
      const [x, y, z] = unpack(k), c = w.get(x, y, z); if (c < 0) continue;
      if ((c & 255) !== ID.fire) { w.fires.delete(k); continue; }
      let fuel = false;
      for (const [dx, dy, dz] of DIRS) { // catches what burns around it: it turns to fire or is gone
        const X = x + dx, Y = y + dy, Z = z + dz, n = w.get(X, Y, Z); if (n <= 0 || !FLAME[n & 255]) continue; fuel = true;
        if (Math.random() < (dy > 0 ? .16 : .08)) { if ((n & 255) === ID.tnt) lit.push([X, Y, Z]); else if (!out.has(pkey(X, Y, Z))) out.set(pkey(X, Y, Z), [X, Y, Z, Math.random() < .6 ? ID.fire : 0]); }
      }
      if ((rain && Math.random() < .15) || age > (fuel ? 24 : 8) + Math.random() * 8 || (!fuel && !OPAQUE[Math.max(0, w.get(x, y - 1, z)) & 255])) out.set(k, [x, y, z, 0]);
      else w.fires.set(k, age + 1);
      if (Math.random() < .3) G.bits.push({ x: x + .3 + Math.random() * .4, y: y + .6, z: z + .3 + Math.random() * .4, vx: 0, vy: .02, vz: 0, up: -.0005, c: [70, 66, 72], l: 40, s: .08 });
      near ||= Math.hypot(x - p.x, y - p.y, z - p.z) < 10;
    }
    if (out.size) { this.edit([...out.values()]); this.changed([...out.values()].map(q => q.slice(0, 3))); }
    for (const q of lit) this.ignite(...q);
    if (near && Math.random() < .4) Sfx.play('crackle');
  },
  explode(x, y, z, R = 3.2) {
    const w = G.w, p = G.p, out = [[x, y, z, 0]], lit = [], wet = DIRS.some(([a, b, c]) => isWater(Math.max(0, w.get(x + a, y + b, z + c)))); // under water only creatures are hurt
    if (!wet) for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) {
      if ((!dx && !dy && !dz) || Math.hypot(dx, dy, dz) > R + Math.random() * .8 - .4) continue;
      const X = x + dx, Y = y + dy, Z = z + dz, c = w.get(X, Y, Z), b = blk(c), k = pkey(X, Y, Z);
      if (c <= 0 || isWater(c) || b.id === ID.bedrock || b.id === ID.obsidian) continue;
      if (b.id === ID.tnt) { lit.push([X, Y, Z]); continue; }
      if (b.id === ID.tnt_lit) { w.fuse.set(pack(X, Y, Z), Math.min(w.fuse.get(pack(X, Y, Z)) || 80, 10 + Math.random() * 20 | 0)); continue; }
      out.push([X, Y, Z, b.waterlogged ? ID.water : 0]);
      if (b.box) { for (const s of this.boxAt(X, Y, Z, c).s) if (s) this.spill(s.k, s.n || 1, X, Y, Z); G.boxes.delete(k); }
      if (b.shape === 'sign') { const s = G.signs.get(k); if (s?.mesh) GL.free(s.mesh); G.signs.delete(k); }
      if (G.meta.mode === 'survival' && Math.random() < .3) for (const [i, n] of dropsOf(c)) this.spill(i, n, X, Y, Z);
    }
    this.edit(out); this.changed(out.map(q => q.slice(0, 3)));
    for (const q of lit) this.ignite(...q, 10 + Math.random() * 20 | 0);
    const d = Math.hypot(p.x - x - .5, p.y + .9 - y - .5, p.z - z - .5);
    if (d < R * 2) { const k = 1 - d / (R * 2), s = k * .6 / Math.max(d, .5); this.hurt(Math.round(k * 18)); p.vx += (p.x - x - .5) * s; p.vz += (p.z - z - .5) * s; p.vy = Math.max(p.vy, .1 + k * .25); p.ground = false; }
    for (const m of [...w.mobs]) { const d = Math.hypot(m.x - x - .5, m.y - y, m.z - z - .5); if (d < R * 1.6) this.hurtMob(m, Math.round((1 - d / (R * 1.6)) * 24) + 1, x + .5, z + .5, .5); }
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.28, u = Math.random() * 2 - 1, v = .05 + Math.random() * .22, q = Math.sqrt(1 - u * u), fire = Math.random() < .45;
      G.bits.push({ x: x + .5, y: y + .5, z: z + .5, vx: Math.cos(a) * q * v, vy: u * v + .05, vz: Math.sin(a) * q * v, up: fire ? .004 : -.001, c: fire ? [255, 150 + Math.random() * 90 | 0, 50] : [86, 84, 92], l: 25 + Math.random() * 35, s: .12 + Math.random() * .22 });
    }
    if (G.bits.length > 400) G.bits.splice(0, G.bits.length - 400);
    Sfx.play('boom');
  },

  trade(e, it) { // a villager swaps its wanted item for what it gives; without the item it just tells its offer
    const [job, , want, n, give, k] = VILLAGER_JOBS[e.job | 0] || VILLAGER_JOBS[0], s = G.hot[G.slot], p = G.p; e.yaw = Math.atan2(p.x - e.x, -(p.z - e.z)) / RAD; e.pause = 60;
    if (it?.key !== want || (G.meta.mode === 'survival' && (s.n || 1) < n)) { UI.toast(`${T('job_' + job)}: ${n} ${itemName(ITEM[want].name)} → ${k} ${itemName(ITEM[give].name)}`); Sfx.play('hmm'); return; }
    if (G.meta.mode === 'survival') { s.n -= n; if (s.n <= 0) G.hot[G.slot] = null; }
    this.spill(give, k, e.x - .5, e.y + .6, e.z - .5); this.hearts(e, [90, 220, 110]); Sfx.play('craft'); G.w.tend(e);
  },

  // ---------- Combat ----------
  strike(m) { // the player hits an animal or a monster
    const it = this.item(), p = G.p; if (m.dying || this.clock < (this.hitAt || 0)) return; this.hitAt = this.clock + 0.35; p.swing = 1;
    this.hurtMob(m, m.bot || m.npc ? 0 : G.meta.mode === 'creative' ? 99 : (it?.dmg ?? (it?.tool === 'axe' ? it.tier + 1 : it?.tool ? 2 : 1)) + Math.ceil((G.hot[G.slot]?.en?.sharp || 0) * 1.25), p.x, p.z, .22); if (it?.dur && !m.bot && !m.npc) this.wear(it.dmg ? 1 : 2);
  },
  hurtMob(m, dmg, fx, fz, push) { // red flash, knockback, blood bits; animals run, bees get angry
    if (m.dying) return; const d = Math.hypot(m.x - fx, m.z - fz) || 1;
    m.hp = (m.hp ?? MOB_HP[m.type] ?? 6) - dmg; m.hit = 12; m.kx = (m.x - fx) / d * push; m.kz = (m.z - fz) / d * push; if (Math.abs(m.vy || 0) < .02) m.vy = .07; /* a small hop only from the ground, so quick hits do not juggle it out of reach */
    for (let i = 0; i < 8; i++) G.bits.push({ x: m.x + Math.random() * .4 - .2, y: m.y + .4 + Math.random() * .4, z: m.z + Math.random() * .4 - .2, vx: (Math.random() - .5) * .07, vy: .05, vz: (Math.random() - .5) * .07, c: [200, 30, 40], l: 22, s: .08 });
    Sfx.play('smack');
    if (m.hp <= 0) return this.kill(m);
    if (m.type === 'bee') m.angry = 900;
    else if (!(m.type in HOSTILE)) { m.run = 80; m.pause = 0; m.yaw = Math.atan2(m.x - fx, -(m.z - fz)) / RAD; }
  },
  kill(m, quiet) { // quiet: it just goes away, leaving nothing; otherwise it falls over first
    const w = G.w; if (!w.mobs.includes(m) || m.dying) return; if (m.src) w.gone.add(m.src);
    if (quiet) return this.vanish(m);
    m.dying = 20; m.hit = 20; m.chase = false; Sfx.play('hurt');
    const L = G.hot[G.slot]?.en?.loot || 0; if (G.meta.mode === 'survival' && !(m.baby > 0)) for (const [k, a, b] of MOB_DROPS[m.type] || []) { const n = a + Math.floor(Math.random() * (b + L - a + 1)); if (n) this.spill(k, n, m.x - .5, m.y + .2, m.z - .5); }
    if (m.type in HOSTILE && !m.bot) { G.stats.kills++; this.achieve('first_kill'); if (G.stats.kills >= 25) this.achieve('monster_hunter'); this.xp(5); } else if (!m.npc && !m.bot && !(m.baby > 0)) this.xp(1 + Math.floor(Math.random() * 3));
  },
  vanish(m) {
    const w = G.w, i = w.mobs.indexOf(m); if (i < 0) return; w.mobs.splice(i, 1);
    for (let k = 0; k < 14; k++) G.bits.push({ x: m.x + Math.random() * .6 - .3, y: m.y + Math.random() * .8, z: m.z + Math.random() * .6 - .3, vx: (Math.random() - .5) * .04, vy: .02 + Math.random() * .03, vz: (Math.random() - .5) * .04, up: -.0008, c: [150, 146, 156], l: 30 + Math.random() * 20, s: .1 });
    Sfx.play('poof');
  },
  hunt(m) { // monsters (and angry bees) chase the player in survival
    const p = G.p, dx = p.x - m.x, dz = p.z - m.z, dy = p.y - m.y, far = Math.hypot(dx, dz);
    if (G.meta.mode !== 'survival' || (Settings.v.peaceful && !G.game) || far > 24 || Math.abs(dy) > 8) { m.chase = false; m.fuse = 0; return false; }
    if (!m.chase && m.type === 'shade') Sfx.play('growl');
    m.chase = true; m.yaw = Math.atan2(dx, -dz) / RAD; m.pause = 0;
    if (m.type === 'ember') { // swells up next to the player, then explodes
      if (far < 2.2 && Math.abs(dy) < 2) { if (!m.fuse) Sfx.play('fuse'); m.fuse = (m.fuse || 0) + 1; G.bits.push({ x: m.x, y: m.y + .8, z: m.z, vx: (Math.random() - .5) * .05, vy: .05, vz: (Math.random() - .5) * .05, c: [255, 230, 120], l: 15, s: .08 }); if (m.fuse > 36) { this.kill(m, true); this.explode(Math.floor(m.x), Math.floor(m.y), Math.floor(m.z), 2.4); } }
      else m.fuse = Math.max(0, (m.fuse || 0) - 1);
      return true;
    }
    if (far < 1.4 && Math.abs(dy) < 1.6 && !(m.cd > 0)) { m.cd = 30; this.hurt(m.type in HOSTILE ? HOSTILE[m.type] : 1); const k = .3 / (far || 1); p.vx += dx * k; p.vz += dz * k; p.vy = Math.max(p.vy, .1); }
    return true;
  },
  spawnFoes() { // monsters come out in the dark: at night, in caves, and in volcanic land by day too
    if (G.game) return; const w = G.w, p = G.p, night = Math.sin(G.time * RAD) < -.05, foes = w.mobs.filter(m => m.type in HOSTILE && !m.kept && !m.dying);
    if (Settings.v.peaceful) { for (const m of foes) this.kill(m, true); return; } // peaceful: wild monsters leave and no new ones come
    for (const m of foes) { const far = Math.hypot(m.x - p.x, m.z - p.z); if (far > 56 || (!night && m.type !== 'ember' && this.lightAt(m.x, m.y + 1, m.z)[0] > .9 && Math.random() < .25)) this.kill(m, true); }
    if (foes.length >= 10) return;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28, r = 14 + Math.random() * 20, x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r), home = w.chunk(x >> 4, z >> 4); if (!home) continue;
      let y = Math.floor(p.y) + (Math.random() * 24 | 0) - 12; for (let k = 0; k < 16 && y > 1 && !(w.get(x, y, z) === 0 && blk(Math.max(0, w.get(x, y - 1, z))).full); k++) y--;
      if (y < 2 || y >= CH - 2 || w.get(x, y, z) !== 0 || w.get(x, y + 1, z) !== 0 || !blk(Math.max(0, w.get(x, y - 1, z))).full) continue;
      const [sky, lamp] = this.lightAt(x, y, z), hot = w.column(x, z).biome === 'volcanic'; if (lamp > .45 || (sky > .3 && !night && !hot)) continue;
      const type = hot && Math.random() < .6 ? 'ember' : Math.random() < .12 ? 'ember' : Math.random() < .55 ? 'shade' : 'spider';
      w.mobs.push(Object.assign(newMob(type, x + .5, y, z + .5, Math.random() * 360), { home })); return;
    }
  },

  // ---------- Weather, crops and animals ----------
  damp(x, y, z) { if (G.rain > .5 && this.wx === 'rain') return true; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (const d of [0, 1]) if (isWet(Math.max(0, G.w.get(x + a, y + d, z + b)))) return true; return false; },
  nature() {
    const w = G.w, p = G.p, S = G.sky; if (--S.t <= 0) { S.on = !S.on; S.t = S.on ? 3600 + Math.random() * 7200 : 14400 + Math.random() * 21600; } G.rain = clamp(G.rain + (S.on ? .004 : -.004), 0, 1);
    if (this.n % 30 === 0) {
      const b = w.column(Math.floor(p.x), Math.floor(p.z)).biome; this.wx = ['desert', 'canyon', 'savanna', 'volcanic'].includes(b) ? null : ['snow', 'taiga', 'mountain', 'glacier'].includes(b) ? 'snow' : 'rain';
      Sfx.rain(this.wx === 'rain' ? G.rain * (this.lightAt(p.x, p.y + 1.2, p.z)[0] > .7 ? 1 : .35) : 0);
      const bees = w.mobs.filter(m => m.type === 'bee'), grow = []; for (const k of w.crops) {
        const [x, y, z] = unpack(k), c = w.get(x, y, z), cb = blk(c); if (c < 0 || !(cb.stages || cb.hive)) { w.crops.delete(k); continue; }
        const beeNear = bees.some(b => Math.abs(b.x - x) < 10 && Math.abs(b.z - z) < 10);
        if (cb.hive) { if ((c & 255) === ID.beehive && Math.random() < (beeNear ? .08 : .01)) grow.push([x, y, z, mk(ID.beehive_full, meta(c))]); continue; } // bees fill it with honey
        if (cb.bush) { if (meta(c) < 3 && Math.random() < .04) grow.push([x, y, z, mk(c & 255, meta(c) + 1)]); continue; } // wild bushes need no farmland
        if (Math.random() < (beeNear ? .05 : .02)) { const s = w.get(x, y - 1, z), wet = isSoil(s) && this.damp(x, y - 1, z), id = wet ? ID.farmland_wet : ID.farmland; if (isSoil(s) && (s & 255) !== id) grow.push([x, y - 1, z, id]); if (meta(c) < 3 && Math.random() < (wet ? .7 : .25)) grow.push([x, y, z, mk(c & 255, meta(c) + 1)]); }
      } if (grow.length) w.set(grow, false);
    }
    if (G.meta.mode === 'survival' && this.n % 40 === 0) this.spawnFoes();
    const held = this.item()?.key;
    for (const m of [...w.mobs]) {
      for (const k of ['love', 'rest', 'shorn', 'baby', 'cd', 'angry', 'hit']) if (m[k] > 0) m[k]--;
      if (m.dying > 0) { if (--m.dying === 0) this.vanish(m); continue; }
      if ((m.type in HOSTILE || m.angry > 0) && this.hunt(m)) continue;
      if (m.type === 'chicken' && !(m.baby > 0) && Math.random() < 1 / 16000) { this.spill('egg', 1, m.x - .5, m.y, m.z - .5); Sfx.play('pop'); }
      if (m.type === 'villager' && this.n % 10 === 0) { // villagers run from monsters
        const o = w.mobs.find(q => q.type in HOSTILE && !q.dying && Math.hypot(q.x - m.x, q.z - m.z) < 7); if (o) { m.yaw = Math.atan2(m.x - o.x, -(m.z - o.z)) / RAD; m.run = 40; m.pause = 0; continue; }
      }
      const mate = m.love > 0 && w.mobs.find(o => o !== m && o.type === m.type && o.love > 0 && Math.hypot(o.x - m.x, o.y - m.y, o.z - m.z) < 9), dx = (mate || p).x - m.x, dz = (mate || p).z - m.z, far = Math.hypot(dx, dz);
      if (mate && far < 1.5) { m.love = mate.love = 0; m.rest = mate.rest = 7200; if (w.mobs.filter(o => o.kept && o.type === m.type).length < 24) { const b = Object.assign(newMob(m.type, m.x, m.y + .05, m.z, m.yaw), { kept: true, baby: 14400, home: m.home }); w.mobs.push(b); this.hearts(b); this.achieve('breeder'); Sfx.play('goal'); this.xp(1 + Math.floor(Math.random() * 4)); } }
      else if (mate || (held && FEED[m.type] === held && far < 8 && Math.abs(p.y - m.y) < 4)) { m.yaw = Math.atan2(dx, -dz) / RAD; m.pause = far < (mate ? 1 : 1.9) ? 2 : 0; }
      else if (m.type === 'fox' && !m.kept && far < 6 && Math.abs(p.y - m.y) < 4) { m.yaw = Math.atan2(-dx, dz) / RAD; m.run = 40; m.pause = 0; }
      else if (m.type === 'fox' && this.n % 20 === 0) {
        const c = w.mobs.find(o => o.type === 'chicken' && !o.kept && Math.hypot(o.x - m.x, o.z - m.z) < 8 && Math.abs(o.y - m.y) < 2);
        if (c && Math.hypot(c.x - m.x, c.z - m.z) < .9) { w.mobs.splice(w.mobs.indexOf(c), 1); if (c.src) w.gone.add(c.src); this.bitsAt(c.x - .5, c.y, c.z - .5, { tex: ['white_wool'] }, 8); }
        else if (c) { m.yaw = Math.atan2(c.x - m.x, -(c.z - m.z)) / RAD; m.run = 20; m.pause = 0; }
      }
    }
  },
  drawRain(o, e) { // drops are fixed to the world and wrap around the camera
    const kind = this.wx, a = G.rain; if (!kind || a < .05 || e.wet) return; const R = 13, snow = kind === 'snow', N = (snow ? 420 : 520) * a | 0, E = e.eye, fall = this.clock * (snow ? 2.2 : 17), wrap = (v, s) => ((v % s) + s) % s, day = this.lit([1, 0], e), c = snow ? [244, 248, 255] : [150, 182, 232];
    this.drops0 ||= Array.from({ length: 520 }, () => [Math.random() * 26, Math.random() * 22, Math.random() * 26]);
    for (let i = 0; i < N; i++) {
      const q = this.drops0[i], x = wrap(q[0] + (snow ? Math.sin(this.clock * .8 + i) * .5 : 0) - E[0], R * 2) - R, z = wrap(q[2] - E[2], R * 2) - R, y = wrap(q[1] - fall - E[1], 22) - 8; if (x * x + z * z < 1 || this.lightAt(x + E[0], y + E[1], z + E[2])[0] < 1) continue;
      if (snow) o.add(x, y, z, x + .06, y + .06, z + .06, c, null, day); else o.add(x, y, z, x + .016, y + .5, z + .016, c, null, day);
    }
  },
  drawLine(o, rel, alpha, e, hand) { // bobber and fishing line
    const b = G.bob, p = G.p, B = rel(mix(b.px ?? b.x, b.x, alpha), mix(b.py ?? b.y, b.y, alpha), mix(b.pz ?? b.z, b.z, alpha)), l = this.lit(this.lightAt(b.x, b.y + .6, b.z), e), s = Math.sin(p.yaw), c = Math.cos(p.yaw), sp = Math.sin(p.pitch), cp = Math.cos(p.pitch), k = .75 * Math.tan(Settings.v.fov * RAD / 2), X = k * 1.2 * Math.min(1, GL.cv.width / GL.cv.height / 1.2), Y = -k * .33; // the rod tip as seen on screen
    o.add(B[0] - .06, B[1] - .06, B[2] - .06, B[0] + .06, B[1] + .02, B[2] + .06, [246, 246, 250], null, l); o.add(B[0] - .06, B[1] + .02, B[2] - .06, B[0] + .06, B[1] + .09, B[2] + .06, [226, 60, 66], null, l);
    const A = hand ? rel(p.x + s * .9 + c * .3, p.y + 1.5, p.z - c * .9 + s * .3) : [s * cp * .75 + c * X + s * sp * Y, -sp * .75 + cp * Y, -c * cp * .75 + s * X - c * sp * Y]; let P = A;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10, Q = [0, 1, 2].map(k => mix(A[k], B[k] + (k === 1 ? .09 : 0), t) - (k === 1 ? Math.sin(t * Math.PI) * .12 : 0)), d = Q.map((v, k) => v - P[k]), h = Math.hypot(d[0], d[2]) || 1e-3, L = Math.hypot(...d) || 1e-3, w = .0025 + .006 * t, u = [d[2] / h * w, 0, -d[0] / h * w], v = [-d[0] * d[1] / h / L * w, h / L * w, -d[2] * d[1] / h / L * w];
      o.add(-1, -1, 0, 1, 1, 1, [232, 232, 240], new Float32Array([...u, 0, ...v, 0, ...d, 0, ...P, 1]), l); P = Q;
    }
  },

  // ---------- Player ----------
  hurt(n, raw) { const p = G.p; if (G.meta.mode !== 'survival' || n <= 0) return; if (G.game && G.game.kind !== 'defense') { if (G.game.kind === 'parkour' || G.game.kind === 'dropper') Mini.fail(); return; } if (G.game?.done || G.dead) return; if (!raw && !G.game) { n = this.armorHit(n); if (n <= 0) return; } p.hp -= n; this.wash = 0.45; Sfx.play('hurt'); if (p.hp <= 0) { if (G.game) { p.hp = 0; Mini.end(false); } else this.die(); } },
  die() { // your things go into a grave where you fell and your levels are lost, unless the keepInventory rule is on
    const p = G.p, keep = !!G.meta.rules?.keepInventory, items = [...G.hot, ...G.pack, ...G.armor], lost = keep ? 0 : p.lvl | 0; let at = null;
    if (!keep && items.some(Boolean)) { at = this.grave(items); if (!at) for (const s of items) if (s) this.spill(s.k, s.n || 1, p.x - .5, p.y, p.z - .5); G.hot.fill(null); G.pack.fill(null); G.armor.fill(null); }
    if (!keep) { p.lvl = 0; p.xp = 0; } p.hp = 0; if (this.night) this.night.died = true;
    G.dead = { at, keep, lost, pos: [p.x, p.y, p.z].map(Math.floor) }; this.free(); Sfx.play('dead'); UI.dead(G.dead);
  },
  grave(items) { // a stone holding everything you carried, put in the nearest free space -> [x, y, z] or null
    const w = G.w, p = G.p, x = Math.floor(p.x), z = Math.floor(p.z), free = y => { const c = w.get(x, y, z); if (c < 0) return false; const b = blk(c); return !b.id || b.walk || b.plant || isWet(c) || b.id === ID.fire; };
    let y = clamp(Math.floor(p.y + .2), 1, CH - 2); for (let k = 0; k < 32 && !free(y); k++) y++; if (!free(y)) return null;
    this.edit([[x, y, z, mk(ID.grave, 0)]]); this.changed([[x, y, z]]);
    const box = newBox('chest', BLOCKS[ID.grave]); items.forEach((s, i) => { box.s[i] = s; }); G.boxes.set(pkey(x, y, z), box); G.meta.grave = [x, y, z]; return [x, y, z];
  },
  openGrave(x, y, z, c) { // everything goes back where it was, or wherever there is room
    const box = this.boxAt(x, y, z, c);
    box.s.forEach((s, i) => { const bag = i < 8 ? G.hot : i < 24 ? G.pack : G.armor, j = i < 8 ? i : i < 24 ? i - 8 : i - 24; if (s && j < bag.length && !bag[j]) { bag[j] = s; box.s[i] = null; } });
    box.s.forEach((s, i) => { if (!s) return; const left = Inv.put(s.k, s.n || 1, Inv.bags(), s); if (left) s.n = left; else box.s[i] = null; });
    Sfx.play('pop'); if (box.s.some(Boolean)) { UI.toast(T('grave_full'), 'bad'); return true; }
    G.boxes.delete(pkey(x, y, z)); this.edit([[x, y, z, 0]]); this.changed([[x, y, z]]); this.bitsAt(x, y, z, BLOCKS[ID.grave]); if (G.meta.grave && G.meta.grave.join() === [x, y, z].join()) G.meta.grave = null;
    UI.toast(T('grave_back'), 'goal'); this.achieve('gravedigger'); return true;
  },
  armorHit(n) { // armor takes some of the blow and wears a little for it -> the damage that gets through, in whole hearts
    let pts = 0, prot = 0; G.armor.forEach((s, i) => {
      if (!s) return; const it = ITEM[s.k], u = s.en?.unb || 0; pts += it.armor; prot += s.en?.prot || 0; if (u && Math.random() < u / (u + 1)) return;
      s.d = (s.d || 0) + Math.max(1, Math.floor(n / 4)); if (s.d >= it.dur) { G.armor[i] = null; UI.toast(T('tool_broke').replace('{t}', itemName(it.name)), 'bad'); Sfx.play('snap'); }
    });
    const v = n * (1 - Math.min(20, pts) * .04) * (1 - Math.min(12, prot) * .04); return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0);
  },
  equip() { // right click with a piece of armor puts it on, swapping what was there
    const s = G.hot[G.slot], i = ITEM[s.k].part; [G.armor[i], G.hot[G.slot]] = [s, G.armor[i]]; Sfx.play('equip'); G.p.swing = 1; if (G.armor.every(Boolean)) this.achieve('suit_up'); return true;
  },
  sleep(x, y, z) { // a bed keeps your respawn point; at night or in a storm you sleep until morning
    if (G.game) return false; const night = Math.sin(G.time * RAD) < -.05 || G.sky.on && G.rain > .5; G.meta.bed = [x, y, z];
    if (!night) { UI.toast(T('bed_set') + ' · ' + T('bed_day')); return true; }
    if (G.meta.mode === 'survival' && G.w.mobs.some(m => m.type in HOSTILE && !m.dying && !m.bot && Math.hypot(m.x - x - .5, m.y - y, m.z - z - .5) < 8)) { UI.toast(T('bed_monsters'), 'bad'); return true; }
    const e = $('#sleep'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); Sfx.play('hmm');
    setTimeout(() => { if (!G.live) return; G.time = 4; G.sky = { on: false, t: 9000 }; G.rain = 0; UI.toast(T('bed_morning'), 'goal'); this.achieve('sweet_dreams'); }, 1300);
    return true;
  },
  revive() { G.dead = null; this.respawn(true); this.resume(); },
  xp(n) { // experience: levels are spent at the enchanting table
    const p = G.p; if (!n || G.meta.mode !== 'survival' || G.game || G.dead) return; p.xp = (p.xp || 0) + n; p.lvl |= 0; let up = false;
    while (p.xp >= xpNeed(p.lvl)) { p.xp -= xpNeed(p.lvl); p.lvl++; up = true; }
    Sfx.play(up ? 'level' : 'orb'); if (p.lvl >= 10) this.achieve('level_10'); if (p.lvl >= 30) this.achieve('level_30');
  },
  ate(k) { const f = G.stats.foods; if (!f.includes(k)) f.push(k); if (f.length >= 10) this.achieve('chef'); },
  crafted(k) { const a = { bow: 'bowyer', diamond_pickaxe: 'diamond_tools', steel_pickaxe: 'steel_tools' }[k]; if (a && ACHIEVEMENTS.includes(a)) this.achieve(a); },
  makeMap() { // an empty map becomes one of the land around you
    const p = G.p, s = { k: 'filled_map', n: 1, mp: [Math.round(p.x), Math.round(p.z)] };
    if (G.meta.mode === 'survival') { Inv.useOne(); if (!G.hot[G.slot]) G.hot[G.slot] = s; else if (Inv.put('filled_map', 1, Inv.bags(), s)) { this.throwItem('filled_map', 1); G.drops[G.drops.length - 1].data = { mp: s.mp }; } } else G.hot[G.slot] = s;
    Sfx.play('craft'); this.achieve('cartographer'); UI.openMap(s); this.free();
  },
  drawBow() { if (G.meta.mode === 'survival' && !Inv.count('arrow')) return this.warn('no_arrows'); G.p.draw = this.clock; },
  stepBow() { // the arrow flies when the button is let go; a longer pull shoots harder
    const p = G.p; if (p.draw == null) return; if (!this.item()?.bow || this.busy()) { p.draw = null; return; } if (this.down.use) return;
    const f = Math.min(1, (this.clock - p.draw) / .9); p.draw = null; if (f < .15) return;
    const d = this.dir(), v = f * 1.05, en = G.hot[G.slot].en || {};
    if (G.meta.mode === 'survival') { Inv.take('arrow', 1); this.wear(1); }
    G.arrows.push({ x: p.x + d[0] * .3, y: p.y + EYE - .15 + d[1] * .3, z: p.z + d[2] * .3, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, dmg: Math.round((2 + f * 7) * (1 + .25 * (en.power || 0))), age: 0, ox: p.x, oz: p.z, pick: G.meta.mode === 'survival' });
    Sfx.play('bow'); p.swing = 1;
  },
  stepArrows() {
    const w = G.w, p = G.p, L = G.arrows;
    for (let i = L.length - 1; i >= 0; i--) {
      const a = L[i]; a.px = a.x; a.py = a.y; a.pz = a.z; a.age++;
      if (a.stuck) { if (a.age > 3600) L.splice(i, 1); else if (a.pick && Math.hypot(p.x - a.x, p.y + .8 - a.y, p.z - a.z) < 1.4 && Inv.room('arrow')) { Inv.add('arrow', 1); Sfx.play('pop'); L.splice(i, 1); } continue; }
      if (a.age > 900) { L.splice(i, 1); continue; }
      a.yaw = Math.atan2(a.vx, a.vz); a.pit = Math.atan2(a.vy, Math.hypot(a.vx, a.vz)); let gone = false;
      for (let k = 0; k < 4 && !gone; k++) {
        a.x += a.vx / 4; a.y += a.vy / 4; a.z += a.vz / 4;
        if (w.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)) < 0) { L.splice(i, 1); gone = true; break; }
        if (w.hits(a.x, a.y - .03, a.z, .03, .06)) { a.x -= a.vx / 8; a.y -= a.vy / 8; a.z -= a.vz / 8; a.stuck = true; a.age = 0; Sfx.play('thud'); gone = true; break; }
        for (const m of w.mobs) {
          if (m.dying) continue; const [r, h] = reach(m); if (Math.abs(a.x - m.x) > r || Math.abs(a.z - m.z) > r || a.y < m.y || a.y > m.y + h) continue;
          this.hurtMob(m, m.npc || m.bot ? 0 : a.dmg, a.x - a.vx * 4, a.z - a.vz * 4, .18); this.achieve('archer'); if (Math.hypot(a.ox - m.x, a.oz - m.z) >= 24) this.achieve('sniper');
          L.splice(i, 1); gone = true; break;
        }
      }
      if (gone) continue; const drag = isWet(Math.max(0, w.get(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)))) ? .9 : .9967;
      a.vx *= drag; a.vz *= drag; a.vy = a.vy * drag - .0056;
    }
  },
  explore() { // achievements for reaching structures and surviving the night; one check every few seconds
    if (G.meta.mode !== 'survival' || G.game || this.n % 120) return; const p = G.p, night = Math.sin(G.time * RAD) < -.05;
    if (night) this.night ||= { died: false }; else if (this.night) { if (!this.night.died) this.achieve('first_night'); this.night = null; }
    if (G.money >= 1000) this.achieve('rich'); if (G.armor.every(Boolean)) this.achieve('suit_up');
    const kinds = ['village', 'fort', 'pyramid', 'pagoda', 'ship'], k = kinds[(this.n / 120) % kinds.length | 0];
    if (!G.ach.has('visit_' + k)) { const f = G.w.locate(k, Math.floor(p.x), Math.floor(p.z), 2); if (f && Math.hypot(f[0] - p.x, f[2] - p.z) < 40) { this.achieve('visit_' + k); if (kinds.every(q => G.ach.has('visit_' + q))) this.achieve('globetrotter'); } }
  },
  respawn(quiet) { let [x, y, z] = G.spawn; const p = G.p, bed = G.meta.bed, c = bed ? G.w.get(...bed) : -1;
    if (bed && (c < 0 || blk(c).id === ID.bed)) [x, y, z] = [bed[0] + .5, bed[1] + .6, bed[2] + .5]; else if (bed) { G.meta.bed = null; UI.toast(T('bed_missing'), 'bad'); } Object.assign(p, newPlayer(x, y, z), { yaw: p.yaw, lvl: p.lvl, xp: p.xp }); this.unstick(); if (!quiet) { UI.toast(T('you_died'), 'bad'); Sfx.play('dead'); } },
  unstick() { const p = G.p; for (let i = 0; i < CH && G.w.chunk(p.x >> 4, p.z >> 4) && G.w.hits(p.x, p.y, p.z); i++) p.y = Math.floor(p.y) + 1; p.py = p.peak = p.y; },
  stepPlayer() {
    const p = G.p, w = G.w, k = this.keys, busy = this.busy(), key = c => !busy && k.has(c); p.px = p.x; p.py = p.y; p.pz = p.z;
    if (!w.chunk(Math.floor(p.x) >> 4, Math.floor(p.z) >> 4)) return; if (p.boat) return this.ride(key);
    let f = key('KeyW') - key('KeyS') || key('ArrowUp') - key('ArrowDown'), s = key('KeyD') - key('KeyA') || key('ArrowRight') - key('ArrowLeft'); if (!busy && (this.move[0] || this.move[1])) { s = this.move[0]; f = -this.move[1]; }
    const l = Math.max(1, Math.hypot(f, s)); f /= l; s /= l;
    const up = key('Space'), down = key('ShiftLeft') || key('ShiftRight'), sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    p.sneak = down && !p.fly && !p.wet; if (f <= 0 || p.sneak || (G.meta.mode === 'survival' && p.food <= 6)) p.sprint = false; else if (key('ControlLeft') || key('ControlRight')) p.sprint = true;
    p.crouch = mix(p.crouch || 0, p.sneak ? 1 : 0, 0.3); p.dash = mix(p.dash || 0, p.sprint && Math.hypot(p.vx, p.vz) > 0.05 ? 1 : 0, 0.15);
    const speed = p.fly ? (p.sprint ? 0.4 : 0.2) : 0.075 * (p.sneak ? 0.3 : p.sprint ? 1.35 : 1) * (G.game?.kind === 'dropper' && !p.ground ? 2 : 1), ice = [ID.ice, ID.packed_ice].includes(w.block(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z)).id), grip = p.fly ? 0.14 : p.ground ? (ice ? 0.05 : 0.32) : 0.16;
    p.vx += ((sin * f + cos * s) * speed - p.vx) * grip; p.vz += ((-cos * f + sin * s) * speed - p.vz) * grip;
    const cell = dy => Math.max(0, w.get(Math.floor(p.x), Math.floor(p.y + dy), Math.floor(p.z))), head = isWet(cell(EYE)), wet = head || isWet(cell(0.1)), climb = [0.1, 1].some(d => blk(cell(d)).shape === 'ladder');
    if (wet && !p.wet && p.vy < -0.12) Sfx.play('splash'); p.wet = wet;
    if (wet) this.achieve('first_swim'); if (p.y <= 4 && G.meta.type !== 'flat') this.achieve('deep_diver'); if (p.y >= 70) this.achieve('sky_high');
    if (p.fly) p.vy += (((up ? 0.2 : 0) - (down ? 0.2 : 0)) - p.vy) * 0.2;
    else {
      if (wet && up) p.vy = Math.min(0.085, p.vy + 0.012); else if (up && p.ground) { p.vy = 0.145; p.ground = false; }
      p.vy = wet ? Math.max(-0.07, p.vy - 0.0035) : Math.max(G.game?.kind === 'dropper' ? -0.6 : -0.9, p.vy - 0.008);
      if (climb) { p.vy = up || f > 0 ? 0.07 : down ? -0.07 : 0; p.peak = p.y; }
      if (wet && up && !isWet(cell(0.9)) && w.hits(p.x + p.vx * 4, p.y, p.z + p.vz * 4)) p.vy = 0.12; // climb out of the water
    }
    const was = p.ground; p.ground = false;
    if (w.hits(p.x, p.y + p.vy, p.z)) {
      if (p.vy < 0) {
        p.ground = true; const steps = Math.ceil(-p.vy / 0.01); for (let i = 0; i < steps && !w.hits(p.x, p.y - 0.01, p.z); i++) p.y -= 0.01;
        const d = p.peak - p.y; if (!wet && !p.fly && d > 3) this.hurt(Math.floor(d - 2.5), true); else if (!was && d > 1) Sfx.hit(w.block(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z)).snd || 'dirt', 'step'); if (p.fly) p.fly = false;
      } p.vy = 0;
    } else p.y += p.vy;
    p.peak = p.ground || wet || p.fly ? p.y : Math.max(p.peak, p.y);
    for (const [dx, dz] of [[p.vx, 0], [0, p.vz]]) {
      if (!dx && !dz) continue;
      if (p.sneak && p.ground && !w.hits(p.x + dx, p.y - 0.1, p.z + dz)) { if (dx) p.vx = 0; else p.vz = 0; continue; } // sneaking keeps you on the edge
      if (!w.hits(p.x + dx, p.y, p.z + dz)) { p.x += dx; p.z += dz; continue; }
      if (p.ground && !w.hits(p.x, p.y + 0.55, p.z) && !w.hits(p.x + dx, p.y + 0.55, p.z + dz)) { const y = p.y; p.x += dx; p.z += dz; p.y += 0.55; for (let i = 0; i < 60 && !w.hits(p.x, p.y - 0.01, p.z); i++) p.y -= 0.01; p.lift += p.y - y; p.py += p.y - y; }
      else if (dx) p.vx = 0; else p.vz = 0;
    }
    p.lift *= 0.78; const v = Math.hypot(p.x - p.px, p.z - p.pz);
    if (p.ground && v > 0.01) { p.walk += v * 3.1; p.foot += v; if (p.foot > 1.9) { p.foot = 0; Sfx.hit(w.block(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z)).snd || 'dirt', 'step'); } } else if (p.ground) p.walk = 0;
    p.bob = mix(p.bob || 0, p.ground ? Math.min(1, v / 0.07) : 0, 0.15);
    this.vitals(head);
  },
  vitals(head) {
    const p = G.p, w = G.w;
    if (G.meta.mode === 'survival' && !G.game) {
      if ((p.hunger += p.sprint ? 3 : 1) > 2700) { p.hunger = 0; p.food = Math.max(0, p.food - 1); }
      if (p.regen++ > 240) { p.regen = 0; if (p.food <= 0) this.hurt(1, true); else if (p.food >= 18) p.hp = Math.min(20, p.hp + 1); }
      if (head) { p.air = Math.max(0, p.air - STEP); if (!p.air && p.sting-- <= 0) { p.sting = 60; this.hurt(1, true); } } else p.air = Math.min(10, p.air + 0.1);
      if (p.thorn > 0) p.thorn--; else for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let y = 0; y < 2; y++) { const X = Math.floor(p.x) + x, Z = Math.floor(p.z) + z; if (!(p.thorn > 0) && w.block(X, Math.floor(p.y) + y, Z).harm && Math.abs(p.x - X - 0.5) < 0.79 && Math.abs(p.z - Z - 0.5) < 0.79) { p.thorn = 42; this.hurt(1); } }
    }
  },
  ride(key) {
    const p = G.p, b = p.boat; let f = key('KeyW') - key('KeyS') || key('ArrowUp') - key('ArrowDown'), s = key('KeyD') - key('KeyA') || key('ArrowRight') - key('ArrowLeft'); if (!this.busy() && (this.move[0] || this.move[1])) { s = this.move[0]; f = -this.move[1]; }
    const turn = s * 0.03; b.yaw += turn; p.yaw += turn; b.v = clamp(b.v + f * (b.wet ? 0.006 : 0.002), b.wet ? -0.07 : -0.02, b.wet ? 0.19 : 0.03);
    if (!G.game && (key('Space') || key('ShiftLeft') || key('ShiftRight'))) { p.boat = null; p.y = b.y + 0.7; p.vy = 0.1; p.peak = p.y; this.keys.delete('Space'); return; }
    p.x = b.x; p.z = b.z; p.y = b.y - 0.45; p.vx = p.vy = p.vz = 0; p.peak = p.y; p.walk = p.bob = 0; p.ground = p.wet = false; this.vitals(false);
  },
  breakStep() { // holding the break button
    const p = G.p, hold = this.down.hit && !this.busy(), it = this.item();
    if (!hold || G.meta.mode !== 'survival' || it?.food || G.game) { G.breaking = null; return; }
    const h = this.aim(), b = h && blk(h.c); if (!h || b.id === ID.bedrock) { G.breaking = null; return; }
    if (!G.breaking || G.breaking.x !== h.x || G.breaking.y !== h.y || G.breaking.z !== h.z) G.breaking = { ...h, t: 0, beat: 0 };
    const q = G.breaking; q.t += STEP * 1000 / this.hardness(b); if (q.beat-- <= 0) { q.beat = 15; p.swing = 1; Sfx.hit(b.snd, 'dig'); this.bitsAt(h.x, h.y, h.z, b, 2); }
    if (q.t >= 1) { this.breakBlock(h); G.breaking = null; }
  },
  tick() {
    const p = G.p; this.clock += STEP; this.n = (this.n || 0) + 1;
    if (G.title) { G.time = 62 + Math.sin(this.clock * 0.03) * 30; } else { G.time = (G.time + 0.4 * STEP) % 360; this.stepBoats(); this.stepPlayer(); this.breakStep(); this.machines(); this.stepDrops(); this.stepBow(); this.stepArrows(); this.explore(); this.stepBob(); this.stepBoxes(); this.nature(); this.stepFire(); Mini.tick(); Tech.tick(); }
    if (p.swing > 0) p.swing = Math.max(0, p.swing - 0.07);
    if (this.repeat && !this.busy() && this.clock > this.repeat) { this.repeat = this.clock + 0.22; if (this.down.use) this.use(false); else if (this.down.hit) this.hit(false); }
    this.fall(); for (const m of G.w.mobs) if (Math.hypot(m.x - p.x, m.z - p.z) < Settings.v.dist * 16) stepMob(G.w, m);
    if (this.n % 15 === 0) G.w.flowTick();
    G.bits = G.bits.filter(b => { b.vy -= b.up || 0.005; b.x += b.vx; b.z += b.vz; const c = G.w.get(Math.floor(b.x), Math.floor(b.y + b.vy), Math.floor(b.z)); if (c > 0 && blk(c).full) { b.vy = 0; b.vx *= .7; b.vz *= .7; } else b.y += b.vy; return --b.l > 0; });
    const s = Math.sin(G.time * RAD); Sfx.dark = s < 0; if (s < -0.2) G.night = true; else if (s > 0.2 && G.night) { G.night = false; this.achieve('first_day_cycle'); }
    if (G.live && this.clock - this.saveT > 60) { this.saveT = this.clock; this.save(); }
  },

  // ---------- Streaming ----------
  stream(budget) {
    const w = G.w, R = Settings.v.dist, px = Math.floor(this.view.eye[0]) >> 4, pz = Math.floor(this.view.eye[2]) >> 4, t0 = performance.now();
    for (const c of G.urgent) if (w.chunks.has(ckey(c.cx, c.cz))) GL.meshChunk(w, c); G.urgent.clear();
    if (this.ringR !== R) { this.ringR = R; this.ring = []; for (let z = -R - 1; z <= R + 1; z++) for (let x = -R - 1; x <= R + 1; x++) if (Math.hypot(x, z) <= R + 1.5) this.ring.push([x, z, Math.hypot(x, z)]); this.ring.sort((a, b) => a[2] - b[2]); }
    const dropFar = () => { for (const c of [...w.chunks.values()]) if (Math.max(Math.abs(c.cx - px), Math.abs(c.cz - pz)) > R + 4) { GL.free(c.mesh); w.drop(c); } };
    const jump = this.streamAt && Math.max(Math.abs(this.streamAt[0] - px), Math.abs(this.streamAt[1] - pz)) > 2; this.streamAt = [px, pz];
    if (jump) dropFar(); // after a teleport the old area goes first, so its animals do not crowd out the new ones
    let todo = 0, near = 0;
    for (const [x, z, d] of this.ring) {
      const late = performance.now() - t0 > budget; let c = w.chunk(px + x, pz + z);
      if (!c) { if (late) { todo++; if (d <= 2.5) near++; continue; } c = w.generate(px + x, pz + z); }
      if (d <= R + 0.1 && c.dirty) { if (late) { todo++; if (d <= 2.5) near++; continue; } for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!w.chunk(px + x + i, pz + z + j)) w.generate(px + x + i, pz + z + j); GL.meshChunk(w, c); }
    }
    if (this.n % 60 === 0) dropFar();
    if (G.loading) { $('#loadbar i').style.width = Math.max(4, 100 - near * 4) + '%'; if (!near) { G.loading = false; if (UI.cur === 'loading') { UI.show(null); if (!document.pointerLockElement && !this.touchy) $('#grab').hidden = false; } this.unstick(); this.save(); } }
    this.todo = todo;
  },

  // ---------- Drawing ----------
  env(eye, yaw, pitch, fov) {
    const cv = GL.cv, a = cv.width / cv.height, t = G.time * RAD, sy = Math.sin(t), k = smooth(-0.18, 0.3, sy), far = Settings.v.dist * 16, tall = Math.tan(fov * RAD / 2), rot = M4.mul(M4.ry(-yaw), M4.rx(-pitch)), inv = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) inv[c * 4 + r] = rot[r * 4 + c];
    const c = G.w.get(...eye.map(Math.floor)), wet = c > 0 && isWet(c) && (blk(c).waterlogged || eye[1] % 1 < 0.86 || isWet(Math.max(0, G.w.get(Math.floor(eye[0]), Math.floor(eye[1]) + 1, Math.floor(eye[2])))));
    const v = wet ? 0 : (G.rain || 0) * .85, grey = mix3([.03, .034, .06], [.5, .55, .62], k), veil = c => mix3(c, grey, v); const fog = wet ? mix3([.01, .03, .09], [.08, .24, .5], k) : mix3([.03, .035, .09], [.66, .83, .98], k).map((c, i) => mix(c, grey[i], v)), proj = M4.persp(fov * RAD, a, 0.05, 700);
    return { eye, wrap: eye, proj, vp: M4.mul(proj, inv), rot, lens: [tall * a, tall], fog, zen: wet ? fog : veil(mix3([.008, .01, .04], [.25, .5, .92], k)), veil: v, glow: wet ? fog : [1, .56, .32], sun: [0, sy, Math.cos(t)], dusk: Math.exp(-(((sy - 0.05) * 3.6) ** 2)) * 0.9 * (1 - v),
      day: mix3([.13, .16, .32], [1.02, .99, .93], k).map((c, i) => c * (1 - v * [.36, .32, .24][i])), star: (1 - k) * (1 - v), range: wet ? [1, 15] : [far * 0.72, far - 4], far: wet ? 24 : far, t: this.clock % 3600, wet, k };
  },
  lightAt(x, y, z) { const c = G.w.chunk(Math.floor(x) >> 4, Math.floor(z) >> 4); if (!c || !c.light) return [1, 0]; const i = at(Math.floor(x) & 15, Math.max(0, Math.floor(y)), Math.floor(z) & 15); if (i >= c.light.length) return [1, 0]; return [(c.light[i] >> 4) / 15, (c.light[i] & 15) / 15]; },
  lit([s, b], e) { s = mix(s, s / (4 - 3 * s), .55); b = mix(b, b / (4 - 3 * b), .5); return [0, 1, 2].map(i => Math.max(e.day[i] * s, [1.08, .86, .6][i] * b) + [.05, .045, .075][i]); },
  modelOf(k) { // hand-held version of an item
    if (this.models[k]) return this.models[k]; const it = ITEM[k];
    if (!it.flat) return this.models[k] = { m: GL.itemMesh(it.block) };
    const d = Tex.data[it.icon], o = new Boxes(2048), on = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && d[(y * 16 + x) * 4 + 3] > 60;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) { const i = (y * 16 + x) * 4; o.add(x / 16 - .5, .5 - (y + 1) / 16, -.035, (x + 1) / 16 - .5, .5 - y / 16, .035, [d[i], d[i + 1], d[i + 2]], null, [1.05, 1.05, 1.05], 255, on(x + 1, y) | on(x - 1, y) << 1 | on(x, y - 1) << 2 | on(x, y + 1) << 3); }
    const m = GL.flat(); GL.fill(m, o.bytes(), o.n); return this.models[k] = { m, flat: true };
  },
  drawItem(k, mat, e, l) { const q = this.modelOf(k); if (q.flat) GL.colored(q.m, mat, e, this.lit(l, e)); else GL.model(q.m, mat, e, l[0], l[1], undefined, ITEM[k].key.startsWith('stained') ? 0.02 : 0.5); },
  signMesh(s) { // rasterises the pixel font and turns each run of dots into a thin box
    const c = document.createElement('canvas'); c.width = 180; c.height = 48; const g = c.getContext('2d', { willReadFrequently: true }), L = s.t.split('\n'), o = new Boxes(1024); g.font = '10px "Wynox Pixel"'; g.fillStyle = '#000';
    L.forEach((t, i) => g.fillText(t, Math.round((180 - g.measureText(t).width) / 2), Math.round(24 - L.length * 6 + i * 12 + 9)));
    const d = g.getImageData(0, 0, 180, 48).data, w = Math.max(60, ...L.map(t => g.measureText(t).width + 6)), k = Math.min(1 / w, 0.46 / (L.length * 12));
    for (let y = 0; y < 48; y++) for (let x = 0; x < 180; x++) { let n = 0; while (x + n < 180 && d[(y * 180 + x + n) * 4 + 3] > 127) n++; if (n) { o.add((x - 90) * k, (24 - y - 1) * k, 0, (x + n - 90) * k, (24 - y) * k, .004, [30, 20, 34], null, [1, 1, 1], 255, 0b101111); x += n; } }
    s.mesh = GL.flat(); GL.fill(s.mesh, o.bytes(), o.n);
  },
  clouds(e) {
    const C = 14, drift = this.clock * 0.6, x = e.eye[0] + drift, cx = Math.floor(x / C), cz = Math.floor(e.eye[2] / C), key = cx + ',' + cz; this.cloudN ||= new Noise(77); this.cloudM ||= GL.flat();
    if (this.cloudK !== key) {
      this.cloudK = key; const o = this.cloudB ||= new Boxes(8192), N = 22, on = (i, j) => this.cloudN.n3((cx + i) * .17, 3.5, (cz + j) * .17) + .4 * this.cloudN.n3((cx + i) * .4, 9.5, (cz + j) * .4) > .17; o.n = 0;
      for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) if (on(i, j)) o.add(i * C, 0, j * C, (i + 1) * C, 4, (j + 1) * C, [250, 250, 255], null, [1, 1, 1], 190, on(i + 1, j) | on(i - 1, j) << 1 | on(i, j + 1) << 4 | on(i, j - 1) << 5);
      GL.fill(this.cloudM, o.bytes(), o.n, GL.gl.DYNAMIC_DRAW);
    }
    if (this.cloudM.n) GL.colored(this.cloudM, M4.move(cx * C - x, 84 - e.eye[1], cz * C - e.eye[2]), e, mix3([.12, .13, .24], [1, 1, 1], e.k).map((v, i) => v * mix(1, [1.05, .8, .72][i], e.dusk) * (1 - e.veil * .45)), { blend: true, far: 300 });
  },
  render(alpha) {
    const p = G.p, S = Settings.v, cv = GL.cv, dpr = Math.min(2, devicePixelRatio || 1) * S.res, W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ip = [mix(p.px, p.x, alpha), mix(p.py, p.y, alpha) - p.lift, mix(p.pz, p.z, alpha)]; let eye = [ip[0], ip[1] + EYE - (p.crouch || 0) * 0.2, ip[2]], yaw = p.yaw, pitch = p.pitch;
    if (G.title) { const a = this.clock * 0.035 + 2.2, r = 26; eye = [p.x + Math.sin(a) * r, 46, p.z + Math.cos(a) * r]; yaw = -a; pitch = 0.36; }
    else if (this.cam) { const d = this.dir(), s = this.cam === 1 ? -1 : 1; let t = 4; for (let i = 1; i <= 40; i++) { const c = G.w.get(...eye.map((v, k) => Math.floor(v + d[k] * s * i * .1))); if (c > 0 && !blk(c).walk) { t = i * .1 - .3; break; } } t = Math.max(0.1, t); eye = eye.map((v, k) => v + d[k] * s * t); if (s > 0) { yaw += Math.PI; pitch = -pitch; } }
    else if (p.bob) { const b = p.walk; eye[1] += Math.abs(Math.sin(b)) * 0.05 * p.bob; eye[0] += Math.cos(yaw) * Math.sin(b) * 0.03 * p.bob; eye[2] += Math.sin(yaw) * Math.sin(b) * 0.03 * p.bob; }
    this.view.eye = eye; const e = this.env(eye, yaw, pitch, G.title ? 60 : S.fov + (p.dash || 0) * 8), rel = (x, y, z) => [x - eye[0], y - eye[1], z - eye[2]];
    GL.begin(e); const list = GL.visible(G.w, e); GL.solids(list, e);
    const o = this.dyn ||= new Boxes(16384); this.dynM ||= GL.flat(); o.n = 0; const sk = this.hideB ||= new SkinBoxes(16384); this.hideM ||= GL.terrain(); sk.n = 0;
    for (const m of G.w.mobs) { const x = mix(m.px, m.x, alpha), y = mix(m.py, m.y, alpha), z = mix(m.pz, m.z, alpha), r = rel(x, y, z); if (Math.hypot(r[0], r[2]) < Math.min(64, e.far)) { if (m.type === 'firefly' && Math.sin(G.time * RAD) > .1) continue; const l = this.lightAt(x, y + .5, z); drawMob(sk, m, ...r, GLOW[m.type] ? [l[0], 1] : l); } }
    for (const b of G.boats) { const r = rel(mix(b.px, b.x, alpha), mix(b.py, b.y, alpha), mix(b.pz, b.z, alpha)); if (Math.hypot(...r) < Math.min(80, e.far)) drawMob(sk, { type: 'boat', walk: 0, yaw: b.yaw / RAD }, ...r, this.lightAt(b.x, b.y + 1, b.z)); }
    for (const b of G.bits) { const r = rel(b.x, b.y, b.z); o.add(r[0], r[1], r[2], r[0] + b.s, r[1] + b.s, r[2] + b.s, b.c, null, this.lit(this.lightAt(b.x, b.y, b.z), e)); }
    let hand; if (this.cam && !G.title) hand = drawPlayer(sk, SKINS[S.skin], ...rel(...ip), p.yaw, p.pitch, p.walk, p.swing, this.lightAt(p.x, p.y + 1, p.z), !!p.boat, G.meta.mode === 'survival' ? G.armor.map(s => s && ITEM[s.k].mat) : null);
    GL.skinned(this.hideM, sk, e); if (G.bob) this.drawLine(o, rel, alpha, e, hand); if (G.live) this.drawRain(o, e);
    const aim = G.live && !this.busy() ? this.aim() : null, box = (q, g, w, c) => { const a = rel(q[0] - g, q[1] - g, q[2] - g), b = rel(q[3] + g, q[4] + g, q[5] + g); for (const [i, j, k] of [[0, 1, 2], [1, 0, 2], [2, 0, 1]]) for (const u of [a, b]) for (const v of [a, b]) { const lo = [0, 0, 0], hi = [0, 0, 0]; lo[i] = a[i]; hi[i] = b[i]; lo[j] = u[j] - w; hi[j] = u[j] + w; lo[k] = v[k] - w; hi[k] = v[k] + w; o.add(...lo, ...hi, c, null, [1.4, 1.4, 1.4]); } };
    if (aim) { const s = shapeBoxes(blk(aim.c), meta(aim.c), G.w.near(aim.x, aim.y, aim.z)), P = [aim.x, aim.y, aim.z]; box([0, 1, 2, 3, 4, 5].map(i => P[i % 3] + (i < 3 ? Math.min : Math.max)(...s.map(q => q[i]))), .003, .007, [18, 12, 34]); }
    if (G.sel1 && G.sel2 && this.item()?.key === 'selection_wand') { const a = G.sel1, b = G.sel2; box([...[0, 1, 2].map(i => Math.min(a[i], b[i])), ...[0, 1, 2].map(i => Math.max(a[i], b[i]) + 1)], .02, .025, [255, 210, 70]); }
    if (o.n) { GL.fill(this.dynM, o.bytes(), o.n, GL.gl.DYNAMIC_DRAW); GL.colored(this.dynM, M4.move(0, 0, 0), e); }
    for (const d of G.drops) {
      const r = rel(mix(d.px, d.x, alpha), mix(d.py, d.y, alpha), mix(d.pz, d.z, alpha)); if (Math.hypot(...r) > 40) continue; const flat = ITEM[d.k].flat, spin = d.age * .03, up = .2 + Math.sin(d.age * .06) * .05, l = this.lightAt(d.x, d.y + .4, d.z);
      for (let i = 0; i < Math.min(3, Math.ceil(d.n / 8)); i++) this.drawItem(d.k, M4.chain(M4.move(r[0], r[1] + up + i * .05, r[2]), M4.ry(spin), M4.move(i * .06, 0, i * .07, flat ? .42 : .27)), e, l);
    }
    for (const a of G.arrows) {
      const r = rel(mix(a.px ?? a.x, a.x, alpha), mix(a.py ?? a.y, a.y, alpha), mix(a.pz ?? a.z, a.z, alpha)); if (Math.hypot(...r) > 48) continue;
      for (const t of [0, Math.PI / 2]) this.drawItem('arrow', M4.chain(M4.move(...r), M4.ry((a.yaw || 0) - Math.PI / 2), M4.rz(a.pit || 0), M4.rx(t), M4.rz(-Math.PI / 4), M4.move(0, 0, 0, .55)), e, this.lightAt(a.x, a.y, a.z)); // two crossed planes, so it shows from every side
    }
    for (const f of G.falling) GL.model(this.modelOf(ITEM_OF[f.id]).m, M4.move(...rel(f.x + .5, mix(f.py, f.y, alpha) + .5, f.z + .5)), e, ...this.lightAt(f.x, f.y + 1, f.z));
    for (const [k, s] of G.signs) {
      const [x, y, z] = k.split(',').map(Number); if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > 24) continue; const c = G.w.get(x, y, z); if (c < 0 || blk(c).shape !== 'sign') continue; if (!s.mesh) this.signMesh(s);
      const m = meta(c), f = m < 4 ? (m + 2) % 4 : m - 4, n = SIDES[f], off = m < 4 ? -0.415 : 0.045; GL.colored(s.mesh, M4.mul(M4.move(...rel(x + .5 + n[0] * off, y + (m < 4 ? .55 : .7), z + .5 + n[2] * off)), M4.ry([0, -Math.PI / 2, Math.PI, Math.PI / 2][f])), e, this.lit(this.lightAt(x, y, z), e));
    }
    if (hand && this.item()) this.drawItem(G.hot[G.slot].k, M4.chain(hand, M4.move(0, -11, -4.5), M4.ry(this.item().flat ? Math.PI / 2 : .6), M4.move(0, 0, 0, this.item().flat ? 12 : 6)), e, this.lightAt(p.x, p.y + 1, p.z));
    if (S.clouds && !e.wet) this.clouds(e);
    if (G.breaking) { const q = G.breaking, m = this.crack ||= [0, 1, 2, 3, 4].map(i => { const r = new Out(64), b = { shape: 'cube', emit: 1, tex: Array(3).fill('crack' + i) }, t = GL.terrain(); Mesher.boxes(r, b, FULL, -.5, -.5, -.5, 255, 0, () => false); GL.fill(t, r.b.subarray(0, r.n * 20), r.n); return t; }); GL.model(m[Math.min(4, q.t * 5 | 0)], M4.move(...rel(q.x + .5, q.y + .5, q.z + .5), 1.004), e, 1, 0, undefined, 0.02); }
    GL.clears(list, e); GL.ink(e);
    if (UI.cur === 'skins') this.drawSkin(e); else if (G.live && !this.cam && !G.loading) this.drawHand(e, alpha);
    this.wash = Math.max(0, (this.wash || 0) - 0.015); $('#wash').style.opacity = this.wash;
    this.stats = { chunks: list.length, e };
  },
  overlay(e) { GL.gl.depthMask(true); GL.gl.clear(GL.gl.DEPTH_BUFFER_BIT); return { ...e, vp: M4.persp(60 * RAD, GL.cv.width / GL.cv.height, 0.05, 20), range: [90, 99], eye: [0, 0, 0] }; },
  drawSkin(e) { const h = { ...this.overlay(e), day: [1.02, 1, .97] }, o = this.skinB ||= new SkinBoxes(2048), m = this.skinM ||= GL.terrain(); o.n = 0; drawPlayer(o, SKINS[Settings.v.skin], 0, -.85, -2.9, Math.PI + Math.sin(this.clock * .8) * .7 + .3, 0, this.clock * 5, 0, [1, 0]); GL.skinned(m, o, h); },
  drawHand(e) {
    const p = G.p, h = this.overlay(e), l = this.lightAt(p.x, p.y + 1.2, p.z), s = Math.sin(p.swing * Math.PI), q = Math.sin(p.swing * p.swing * Math.PI), it = this.item(), bx = Math.sin(p.walk) * .022 * (p.bob || 0), by = -Math.abs(Math.cos(p.walk)) * .02 * (p.bob || 0), wide = Math.min(1, GL.cv.width / GL.cv.height / 1.2);
    const base = M4.chain(M4.move((.62 - s * .3) * wide + bx, -.5 + by + q * .16, -1.05 - s * .22), M4.rx(-s * .7), M4.ry(s * .35));
    if (!it) { const k = SKINS[Settings.v.skin].tex, o = this.armB ||= new SkinBoxes(64), m = this.armM ||= GL.terrain(), t = M4.chain(base, M4.move(.08, -.12, .1), M4.ry(-.35), M4.rx(-1.15), M4.rz(.12)); o.n = 0; o.box(-.1, -.2, -.1, .1, .5, .1, k.skin, t, l, k.skin, 20); o.box(-.115, -.7, -.115, .115, .12, .115, k.sleeve, t, l, k.sleeve, 20); GL.skinned(m, o, h); }
    else if (it.flat) this.drawItem(it.key, M4.chain(base, M4.move(-.02, .1, .05), M4.ry(-1.05), M4.rz(it.tool || it.dmg || it.key === 'fishing_rod' ? .12 : 0), M4.move(0, 0, 0, .62)), h, l);
    else this.drawItem(it.key, M4.chain(base, M4.ry(.75), M4.move(0, 0, 0, .4)), h, l);
  },

  // ---------- Loop ----------
  frame(now) {
    requestAnimationFrame(t => this.frame(t)); const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now; if (dt) this.fps = mix(this.fps, 1 / dt, 0.05); if (this.dead || !G.w) return;
    const still = G.live && (G.loading || (UI.cur && UI.cur !== 'inventory' && UI.cur !== 'sign'));
    if (!still) { this.acc += dt; while (this.acc >= STEP) { this.tick(); this.acc -= STEP; } }
    this.stream(G.loading ? 28 : 7); this.render(still ? 1 : this.acc / STEP);
    if (G.live) { UI.hud(); if (this.debug) this.info(); }
  },
  info() {
    const p = G.p, a = this.aim(), c = G.w.column(Math.floor(p.x), Math.floor(p.z)), l = this.lightAt(p.x, p.y + 1, p.z), t = (G.time / 15 + 6) % 24;
    $('#debug').textContent = [`Wynox  ${Math.round(this.fps)} FPS`, `X ${p.x.toFixed(1)}  Y ${p.y.toFixed(1)}  Z ${p.z.toFixed(1)}`, `Biome: ${c.biome}`, `Chunks: ${this.stats.chunks} / ${G.w.chunks.size}  Queue: ${this.todo}`, `Light: ${Math.round(l[0] * 15)} / ${Math.round(l[1] * 15)}`, `Time: ${String(t | 0).padStart(2, 0)}:${String(t % 1 * 60 | 0).padStart(2, 0)}`, `Seed: ${G.w.seed}`, `Animals: ${G.w.mobs.length}`, a ? `Block: ${blk(a.c).key} ${a.x} ${a.y} ${a.z}` : 'Block: -'].join('\n');
  },
  applySettings() { const v = Settings.v; Sfx.sound = v.sound; Sfx.music = v.music; Sfx.volume(); },

  // ---------- Input ----------
  bind() {
    const cv = $('#view'), look = (dx, dy, k = 1) => { const p = G.p, s = 0.0024 * Settings.v.look * k; p.yaw = (p.yaw + dx * s) % (Math.PI * 2); p.pitch = clamp(p.pitch + dy * s, -1.55, 1.55); };
    const press = (brk, on) => { this.down[brk ? 'hit' : 'use'] = on; if (on) { this.repeat = this.clock + (brk ? 0.25 : 0.28); brk ? this.hit(true) : this.use(true); } };
    addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (!$('#chat').hidden) { if (e.code === 'Escape') { e.preventDefault(); this.closeChat(); } return; }
      if (!G.live || G.loading) { if (e.code === 'Escape' && !G.loading && ['worlds', 'settings', 'help', 'skins', 'create', 'confirm', 'options', 'games'].includes(UI.cur)) UI.show(['create', 'confirm', 'options'].includes(UI.cur) ? 'worlds' : 'title'); return; }
      if (UI.cur) {
        if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); if (UI.cur === 'dead') this.revive(); else if (UI.cur === 'sign') this.closeSign(); else if (UI.cur === 'gresult') this.quit(); else if (UI.cur === 'settings' || UI.cur === 'achievements') { Settings.save(); UI.show('pause'); } else this.resume(); }
        else if (e.code === 'KeyE' && UI.cur === 'inventory' && e.target.id !== 'i-find') this.resume(); return;
      }
      if (e.metaKey || e.altKey || (e.ctrlKey && !/^(Key[WASDQ]|Arrow|Space|Control|Shift)/.test(e.code))) return;
      if (e.code === 'KeyW' && !e.repeat) { if (performance.now() - (this.lastW || 0) < 300) G.p.sprint = true; this.lastW = performance.now(); }
      if (/^(Key|Arrow|Space|Tab|Slash|F[235]$)/.test(e.code) || e.key === '/') e.preventDefault(); if (e.repeat) return; this.keys.add(e.code);
      if (/^Digit[1-8]$/.test(e.code) && !e.shiftKey) this.select(+e.code[5] - 1);
      else if (e.key === '/') this.openChat('/'); else if (e.code === 'KeyT') this.openChat();
      else if (e.code === 'KeyE') { this.free(); Sfx.play('click'); UI.openInventory(); }
      else if (e.code === 'KeyF') this.toggleFly(); else if (e.code === 'KeyR') this.eat(); else if (e.code === 'KeyQ') this.toss(e.ctrlKey); else if (e.code === 'Escape') this.pause();
      else if (e.code === 'F5') { this.cam = (this.cam + 1) % 3; } else if (e.code === 'F3') { this.debug = !this.debug; $('#debug').hidden = !this.debug; } else if (e.code === 'F2') this.shot();
    });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.down.hit = this.down.use = false; });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { $('#grab').hidden = true; if (UI.cur && UI.cur !== 'loading') { this.letting = true; document.exitPointerLock(); } } else if (this.letting) this.letting = false; else if (G.live && !UI.cur && $('#chat').hidden) this.pause(); });
    document.addEventListener('mousemove', e => { if (document.pointerLockElement === cv && !this.busy() && Math.abs(e.movementX) < 500 && Math.abs(e.movementY) < 500) look(e.movementX, e.movementY); });
    cv.addEventListener('mousedown', e => { if (this.busy() || this.fromTouch) return; e.preventDefault(); if (!document.pointerLockElement) return this.grab(); if (e.button === 1) return this.pick(); press((e.button === 0) === Settings.v.swap, true); });
    addEventListener('mouseup', e => { if (e.button !== 1) press((e.button === 0) === Settings.v.swap, false); });
    addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('wheel', e => { e.preventDefault(); if (!this.busy() && e.deltaY) this.select((G.slot + Math.sign(e.deltaY) + 8) % 8); }, { passive: false });
    addEventListener('pointerdown', e => { Sfx.unlock(); if (e.pointerType === 'touch') { this.touchy = this.fromTouch = true; document.body.classList.add('touch'); $('#grab').hidden = true; } else this.fromTouch = false; }, true);
    for (const ev of ['pointerup', 'keydown']) addEventListener(ev, () => { Sfx.unlock(); setTimeout(() => Sfx.startMusic(), 300); }, true);

    // Touch: drag looks, tap places, long press breaks
    let t = null; cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || t || this.busy()) return; t = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, at: performance.now(), hold: setTimeout(() => { if (t && t.moved < 12) { t.brk = true; press(true, true); } }, 280) }; });
    addEventListener('pointermove', e => { if (!t || e.pointerId !== t.id) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; t.moved += Math.hypot(dx, dy); if (!this.busy()) look(dx, dy, 2.2); });
    const lift = e => { if (!t || e.pointerId !== t.id) return; clearTimeout(t.hold); if (t.brk) press(true, false); else if (e.type === 'pointerup' && t.moved < 12 && !this.busy()) { press(false, true); press(false, false); } t = null; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    const joy = $('#joy'), knob = joy.firstElementChild; let j = null; const stick = e => { const r = joy.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; this.move = Math.hypot(x, y) < 0.15 ? [0, 0] : [x, y]; knob.style.transform = `translate(${x * 44}px,${y * 44}px)`; };
    joy.addEventListener('pointerdown', e => { j = e.pointerId; joy.setPointerCapture(j); stick(e); }); joy.addEventListener('pointermove', e => { if (e.pointerId === j) stick(e); }); for (const n of ['pointerup', 'pointercancel']) joy.addEventListener(n, () => { j = null; this.move = [0, 0]; knob.style.transform = ''; });
    for (const [id, c] of [['#b-jump', 'Space'], ['#b-down', 'ShiftLeft']]) { const b = $(id); b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); this.keys.add(c); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => this.keys.delete(c)); }
    $('#b-fly').onclick = () => this.toggleFly(); $('#b-inv').onclick = () => { this.free(); UI.openInventory(); }; $('#b-pause').onclick = () => this.pause(); $('#b-chat').onclick = () => this.openChat();
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.live) { if (UI.cur) this.save(); else this.pause(); } }); addEventListener('pagehide', () => this.save());
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; this.save(); this.free(); UI.show('lost'); });
  },
  toggleFly() { if (G.meta.mode !== 'creative') return; G.p.fly = !G.p.fly; G.p.vy = G.p.fly && G.p.ground ? 0.15 : 0; G.p.ground = false; },
  shot() { this.render(1); GL.cv.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `wynox-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); UI.toast(T('screenshot_saved')); }); },

  async start() {
    Settings.load(); Lang.init(Settings.v.lang); this.applySettings(); Intro.run(() => { if (!UI.cur && !G.live) UI.show('title'); });
    if (!GL.gl) { await Tex.load(); if (!GL.init($('#view'))) { UI.show('nogl'); return; } }
    await document.fonts.load('20px "Wynox Pixel"').catch(() => { }); UI.pips(); UI.logo(); UI.bind(); this.bind(); this.toTitle(); UI.fromLink(); addEventListener('hashchange', () => { if (!G.live) UI.fromLink(); }); requestAnimationFrame(t => { this.last = t; this.frame(t); });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => { });
  }
};

// ---------- Chat commands ----------
const Commands = {
  say(t) { if (!t.startsWith('/')) return UI.log(`${SKINS[Settings.v.skin].name}: ${t}`); UI.log('> ' + t); const [c, ...a] = t.slice(1).split(/\s+/), f = this.list[this.alias[c.toLowerCase()] || c.toLowerCase()]; const r = Object.hasOwn(this.list, this.alias[c.toLowerCase()] || c.toLowerCase()) ? f.apply(this, a) : `Unknown command: /${c} (/help)`; if (r) UI.log(...[].concat(r)); },
  alias: { gm: 'gamemode', where: 'pos' },
  find(t) { t = (t || '').toLowerCase(); const slug = i => i.name.toLowerCase().replace(/ /g, '_'); const hit = ITEMS.filter(modOn).find(i => slug(i) === t || i.key === t || i.code === t || i.code === t + ':0'); if (hit) return hit; const l = ITEMS.filter(i => modOn(i) && slug(i).startsWith(t)); return t && l.length === 1 ? l[0] : null; },
  mode(m) { G.meta.mode = m; G.breaking = null; if (m === 'survival') { G.p.fly = false; G.p.peak = G.p.y; for (const b of [G.hot, G.pack]) for (const s of b) if (s && !s.n) s.n = 1; } return 'Game mode: ' + m; },
  feet: () => [Math.floor(G.p.x), Math.floor(G.p.y + 0.05), Math.floor(G.p.z)],
  tp(x, y, z) { Object.assign(G.p, { x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, peak: y, boat: null }); },
  cells() { const a = G.sel1, b = G.sel2; if (!a || !b) return 'Select an area first (/pos1, /pos2 or Selection Wand)'; const lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i])); if (hi.reduce((s, v, i) => s * (v - lo[i] + 1), 1) > 262144) return 'Selection is too big (max 262144 blocks)'; const o = []; for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (let x = lo[0]; x <= hi[0]; x++) o.push([x, y, z]); return o; },
  apply(list, verb) { if (list.some(([x, , z]) => !G.w.chunk(x >> 4, z >> 4))) return 'Area is not loaded, move closer.'; const l = list.filter(([x, y, z, v]) => y > 0 && y < CH && G.w.get(x, y, z) !== v), old = l.map(([x, y, z]) => [x, y, z, G.w.get(x, y, z)]); if (l.length) { G.w.set(l); G.undo.push(old); G.undo.splice(0, G.undo.length - 10); } return `${verb} ${l.length} blocks`; },
  edit(f) { if (G.meta.mode !== 'creative') return 'World edit commands need creative mode.'; return f(); },
  area(f) { return this.edit(() => { const c = this.cells(); return typeof c === 'string' ? c : f(c); }); },
  cell(name) { if (name === 'air') return 0; const i = this.find(name); return i && i.block ? i.block : -1; },
  list: {
    locate(k) {
      const kinds = STRUCTURE_ROLLS.map(q => q[1]); if (!kinds.includes(k)) return 'Usage: /locate <' + kinds.join('|') + '>';
      const f = G.w.locate(k, Math.floor(G.p.x), Math.floor(G.p.z)); if (!f) return `No ${k} found nearby`;
      return `Nearest ${k}: X ${f[0]}  Y ${f[1]}  Z ${f[2]} (${Math.round(Math.hypot(f[0] - G.p.x, f[2] - G.p.z))} blocks away) - /tp ${f[0]} ${f[1] + 2} ${f[2]}`;
    },
    help: () => ['/tp x y z, /locate <structure>, /time <0-360>, /day, /night, /weather <rain|clear>, /spawn, /setspawn, /seed, /pos', '/gamemode <c|s> (/gmc, /gms), /fly, /heal, /feed, /kill, /gamerule keepInventory <true|false>', '/give <item> [count], /items [filter], /clear', 'Edit (creative): /pos1 /pos2 /desel /fill <block> /replace <a> <b> /copy /paste /undo'],
    tp(...a) { const v = a.map(Number); if (v.length !== 3 || !v.every(Number.isFinite) || Math.abs(v[0]) > 1e6 || Math.abs(v[2]) > 1e6) return 'Usage: /tp x y z'; v[1] = clamp(v[1], 1, 200); this.tp(...v); return `Teleported to ${v.join(' ')}`; },
    time(t) { t = parseFloat(t); if (!Number.isFinite(t)) return 'Usage: /time <0-360>'; G.time = (t % 360 + 360) % 360; return `Time ${G.time}`; }, day() { G.time = 60; return 'Time set to day'; }, night() { G.time = 250; return 'Time set to night'; },
    weather(w) { if (w !== 'rain' && w !== 'clear') return 'Usage: /weather <rain|clear>'; G.sky = { on: w === 'rain', t: 9000 }; return 'Weather: ' + w; },
    spawn() { this.tp(...G.spawn); return 'Teleported to spawn'; }, setspawn() { G.spawn = [G.p.x, G.p.y, G.p.z]; return 'Spawn set'; }, seed: () => `Seed: ${G.w.seed}`, pos: () => `X ${G.p.x.toFixed(1)}  Y ${G.p.y.toFixed(1)}  Z ${G.p.z.toFixed(1)}`,
    gamemode(m) { const k = { c: 'creative', 1: 'creative', creative: 'creative', s: 'survival', 0: 'survival', survival: 'survival' }; if (m && !Object.hasOwn(k, m)) return 'Usage: /gamemode <c|s>'; return this.mode(m ? k[m] : G.meta.mode === 'creative' ? 'survival' : 'creative'); }, gmc() { return this.mode('creative'); }, gms() { return this.mode('survival'); },
    fly() { if (G.meta.mode !== 'creative') return 'Flying needs creative mode'; Game.toggleFly(); return `Flying: ${G.p.fly ? 'on' : 'off'}`; }, heal() { Object.assign(G.p, { hp: 20, food: 20, air: 10 }); return 'Healed'; }, feed() { G.p.food = 20; return 'Fed'; }, kill() { if (G.meta.mode === 'survival' && !G.game) Game.hurt(1e9); else Game.respawn(); },
    gamerule(k, v) { const n = { keepinventory: 'keepInventory' }[String(k).toLowerCase()], use = 'Usage: /gamerule keepInventory <true|false>'; if (!n) return use; G.meta.rules ||= {}; if (v === undefined) return `${n} = ${!!G.meta.rules[n]}`; if (v !== 'true' && v !== 'false') return use; G.meta.rules[n] = v === 'true'; return `${n} = ${v}`; },
    give(n, c = '1') { const i = this.find(n), q = clamp(parseInt(c, 10) || 0, 0, 1536); if (!i) return `Unknown item: ${n || '?'} (/items to list names)`; if (!q) return 'Usage: /give <item> [count]'; const left = Inv.add(i.key, q); if (left) for (let n = left; n > 0; n -= maxOf(i.key)) Game.throwItem(i.key, Math.min(n, maxOf(i.key))); return `Gave ${q} x ${itemName(i.name)}`; },
    items(f = '') { const n = ITEMS.map(i => i.name.toLowerCase().replace(/ /g, '_')).filter(k => k.includes(f.toLowerCase())).sort(); if (!n.length) return 'No items found'; const o = []; for (let i = 0; i < n.length; i += 10) o.push(n.slice(i, i + 10).join(', ')); return o; }, clear() { G.hot.fill(null); G.pack.fill(null); return 'Inventory cleared'; },
    pos1() { return this.edit(() => { G.sel1 = this.feet(); return `Pos1: ${G.sel1.join(' ')}`; }); }, pos2() { return this.edit(() => { G.sel2 = this.feet(); return `Pos2: ${G.sel2.join(' ')}`; }); }, desel() { G.sel1 = G.sel2 = null; return 'Selection cleared'; },
    fill(n) { return this.area(c => { const v = this.cell(n || G.hot[G.slot]?.k || ''); return v < 0 ? 'Usage: /fill <block> (or hold a block)' : this.apply(c.map(p => [...p, v]), 'Filled'); }); },
    replace(a, b) { return this.area(c => { const x = this.cell(a || ''), y = this.cell(b || ''); return x < 0 || y < 0 ? 'Usage: /replace <from> <to>' : this.apply(c.filter(p => (G.w.get(...p) & 255) === x).map(p => [...p, y]), 'Replaced'); }); },
    copy() { return this.area(c => { const f = this.feet(); G.clip = c.map(p => [p[0] - f[0], p[1] - f[1], p[2] - f[2], Math.max(0, G.w.get(...p))]); return `Copied ${c.length} blocks`; }); },
    paste() { return this.edit(() => { if (!G.clip) return 'Clipboard is empty (use /copy first)'; const f = this.feet(); return this.apply(G.clip.map(q => [q[0] + f[0], q[1] + f[1], q[2] + f[2], q[3]]), 'Pasted'); }); },
    undo() { return this.edit(() => { const o = G.undo.pop(); if (!o) return 'Nothing to undo'; G.w.set(o); return `Undone ${o.length} blocks`; }); }
  }
};

addEventListener('load', () => Game.start());

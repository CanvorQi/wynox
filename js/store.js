'use strict';
// Saves live in IndexedDB. A world is its seed plus the cells that differ from what the seed generates.
const Store = {
  db: null,
  open() {
    return this.ready ||= new Promise((ok, no) => {
      const r = indexedDB.open('wynox', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('worlds', { keyPath: 'id' }); r.result.createObjectStore('chunks'); };
      r.onsuccess = () => { this.db = r.result; this.db.onversionchange = () => this.db.close(); ok(this.db); }; r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    });
  },
  async run(stores, mode, f) {
    const db = await this.open();
    return new Promise((ok, no) => { const t = db.transaction(stores, mode); let out; t.oncomplete = () => ok(out && 'result' in out ? out.result : out); t.onerror = t.onabort = () => no(t.error); out = f(t); });
  },
  async list() { const l = await this.run('worlds', 'readonly', t => t.objectStore('worlds').getAll()); return l.sort((a, b) => b.played - a.played); },
  range: id => IDBKeyRange.bound(id + '/', id + '/\uffff'),
  async edits(id) { // -> Map(chunk key -> Map(cell index -> cell))
    const out = new Map();
    await this.run('chunks', 'readonly', t => { t.objectStore('chunks').openCursor(this.range(id)).onsuccess = e => { const c = e.target.result; if (!c) return; const m = new Map(), { i, v } = c.value; for (let k = 0; k < i.length; k++) m.set(i[k], v[k]); out.set(c.key.slice(id.length + 1), m); c.continue(); }; });
    return out;
  },
  save(meta, edits, keys) {
    return this.run(['worlds', 'chunks'], 'readwrite', t => {
      t.objectStore('worlds').put(meta); const s = t.objectStore('chunks');
      for (const k of keys) { const m = edits.get(k); if (m) s.put({ i: Uint16Array.from(m.keys()), v: Uint16Array.from(m.values()) }, meta.id + '/' + k); }
    });
  },
  // ---------- Backup files ----------
  async dump(meta) {
    const chunks = {}, b64 = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
    for (const [k, m] of await this.edits(meta.id)) chunks[k] = [b64(Uint16Array.from(m.keys())), b64(Uint16Array.from(m.values()))];
    return JSON.stringify({ wynox: 1, meta, chunks });
  },
  async restore(text) { // the file may come from anyone, so every field is checked
    const f = JSON.parse(text), m = f.meta; if (f.wynox !== 1 || !m || typeof m !== 'object' || !f.chunks) throw new Error('not a Wynox world');
    const num = (v, d = 0, a = -1e7, b = 1e7) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d, arr = v => Array.isArray(v) ? v : [], pos = v => arr(v).length === 3 ? v.map(q => num(q)) : null, key = k => /^-?\d{1,7},-?\d{1,7},\d{1,3}$/.test(k) || /^-?\d{1,7},\d{1,3},-?\d{1,7}$/.test(k);
    const at = pos(m.player?.at), v = m.player?.v || {}, out = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(m.name || 'World').slice(0, 24), seed: num(m.seed, 0, -2147483648, 2147483647) | 0, mode: m.mode === 'creative' ? 'creative' : 'survival', mods: arr(m.mods).filter(k => MOD_IDS.includes(k)), money: num(m.money, 0, 0, 1e9), econ: Econ.load(m.econ), power: arr(m.power).filter(q => key(q?.[0])).slice(0, 4096).map(q => [q[0], num(q[1], 0, 0, 20000)]), type: WORLD_TYPES.includes(m.type) ? m.type : 'perlin', ...(m.type === 'biome' ? { biome: SOLO_BIOMES.includes(m.biome) ? m.biome : 'plains' } : {}), played: Date.now(),
      time: num(m.time, 60, 0, 360), slot: num(m.slot, 0, 0, 7) | 0, placed: num(m.placed, 0, 0) | 0, ach: arr(m.ach).filter(a => ACHIEVEMENTS.includes(a)), spawn: pos(m.spawn) || at, hot: cleanStacks(m.hot, 8), pack: cleanStacks(m.pack, 16), armor: cleanStacks(m.armor, 4).map((s, i) => s && ITEM[s.k].part === i ? s : null), bed: pos(m.bed),
      signs: arr(m.signs).filter(s => key(s?.[0]) && typeof s[1] === 'string').map(([k, t]) => [k, t.split('\n').slice(0, 4).map(l => l.slice(0, 15)).join('\n')]),
      boxes: arr(m.boxes).filter(b => key(b?.[0]) && ['chest', 'furnace', 'machine'].includes(b[1]?.t)).map(([k, b]) => [k, { t: b.t, s: cleanStacks(b.s, b.t === 'chest' ? (arr(b.s).length > 24 ? 28 : 24) : b.m === 'assembler' ? 11 : 3), burn: num(b.burn, 0, 0), max: num(b.max, 0, 0), cook: num(b.cook, 0, 0), ...(b.t === 'machine' && Object.hasOwn(MACHINE, b.m) ? { m: b.m, e: num(b.e, 0, 0, 800), ...(ITEM[b.r] && RECIPES.some(r => r.out === b.r) ? { r: b.r } : {}) } : {}), ...(b.sell ? { sell: true } : {}) }]),
      drops: arr(m.drops).filter(d => ITEM[d?.[0]]).slice(0, 256).map(d => [d[0], num(d[1], 1, 1, 64) | 0, num(d[2]), num(d[3]), num(d[4]), ...(d[5] ? [stackExtra({ k: d[0], ...d[5] })] : [])]), boats: arr(m.boats).slice(0, 64).map(b => [0, 1, 2, 3].map(i => num(b?.[i]))),
      mobs: arr(m.mobs).filter(q => Object.hasOwn(SPEED, q?.[0])).slice(0, 512).map(q => [q[0], num(q[1]), num(q[2]), num(q[3]), num(q[4], 0, 0), num(q[5], 0, 0, 9) | 0]), gone: arr(m.gone).filter(key), rain: [!!m.rain?.[0], num(m.rain?.[1], 9000, 0)], rules: { keepInventory: !!m.rules?.keepInventory }, grave: pos(m.grave),
      stats: { kills: num(m.stats?.kills, 0, 0, 1e7) | 0, foods: arr(m.stats?.foods).filter(k => ITEM[k]?.food).slice(0, 200) }
    };
    if (at) out.player = { at, v: { yaw: num(v.yaw), pitch: num(v.pitch, 0, -1.55, 1.55), hp: num(v.hp, 20, 1, 20), food: num(v.food, 20, 0, 20), air: num(v.air, 10, 0, 10), fly: !!v.fly && out.mode === 'creative', lvl: num(v.lvl, 0, 0, 1e4) | 0, xp: num(v.xp, 0, 0, 1e5) } };
    const edits = new Map(), read = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return new Uint16Array(b.buffer, 0, b.length >> 1); };
    for (const [k, c] of Object.entries(f.chunks)) { if (!/^-?\d{1,7},-?\d{1,7}$/.test(k)) continue; const i = read(c[0]), v = read(c[1]), e = new Map(); for (let n = 0; n < Math.min(i.length, v.length); n++) if (i[n] < CW * CW * CH && (v[n] & 255) < BLOCKS.length) e.set(i[n], v[n]); edits.set(k, e); }
    await this.save(out, edits, edits.keys()); return out;
  },
  remove(id) { return this.run(['worlds', 'chunks'], 'readwrite', t => { t.objectStore('worlds').delete(id); t.objectStore('chunks').delete(this.range(id)); }); }
};

// a written book keeps its title and pages, trimmed to sane sizes
const bookOf = s => !ITEM[s.k]?.book ? {} : { ...(typeof s.ti === 'string' && s.ti ? { ti: s.ti.slice(0, 24) } : {}), ...(Array.isArray(s.t) && s.t.some(p => p) ? { t: s.t.slice(0, 30).map(p => String(p ?? '').slice(0, 500)) } : {}) };
// what a single stack carries besides its kind and count: wear, drill charge, book pages
const stackExtra = s => ({ ...(s.e > 0 ? { e: Math.min(400, +s.e) } : {}), ...(s.d > 0 && ITEM[s.k]?.dur ? { d: Math.min(ITEM[s.k].dur - 1, s.d | 0) } : {}), ...bookOf(s), ...enchOf(s), ...(ITEM[s.k]?.map && Array.isArray(s.mp) && s.mp.every(Number.isFinite) ? { mp: [s.mp[0] | 0, s.mp[1] | 0] } : {}) });
const enchOf = s => { if (!s.en || typeof s.en !== 'object') return {}; const e = Object.fromEntries(Object.entries(s.en).filter(([k, l]) => ENCH_KEYS.includes(k) && l >= 1).map(([k, l]) => [k, Math.min(3, l | 0)])); return Object.keys(e).length ? { en: e } : {}; };
const cleanStacks = (l, size) => Array.from({ length: size }, (_, i) => { const s = Array.isArray(l) ? l[i] : null; if (!s || !Object.hasOwn(ITEM, s.k)) return null; const e = stackExtra(s); return s.n === undefined ? { k: s.k, ...e } : { k: s.k, n: Math.min(64, Math.max(1, s.n | 0)), ...e }; });

const Settings = {
  v: { lang: null, fov: 75, dist: matchMedia('(pointer:coarse)').matches ? 4 : 7, sound: 0.6, music: 0.35, clouds: true, swap: false, look: 1, res: 1, shader: 0, skin: 0, peaceful: false },
  load() { try { Object.assign(this.v, JSON.parse(localStorage.getItem('wynox.settings') || '{}')); } catch { /* storage blocked or damaged */ } },
  save() { try { localStorage.setItem('wynox.settings', JSON.stringify(this.v)); } catch { /* storage blocked */ } }
};

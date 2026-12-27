'use strict';
// Infinite chunked world: noise, biomes, caves, structures, water and collision.

const CW = 16, CH = 128, WATER_Y = 24, GROUND = 16; // GROUND lifts the terrain so there is room to mine
const at = (x, y, z) => y << 8 | z << 4 | x;
const ckey = (cx, cz) => cx + ',' + cz;

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hashSeed(s) { // numeric seeds stay as they are, words are hashed
  s = String(s).trim();
  if (/^-?\d+$/.test(s)) return Number(s) % 2147483647 | 0;
  let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h & 0x7fffffff;
}

class Noise {
  constructor(seed) {
    const r = rng(seed), p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    this.p = new Uint8Array(512).map((_, i) => p[i & 255]);
  }
  n3(x, y, z) {
    const p = this.p, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const a = p[X & 255] + (Y & 255), b = p[X + 1 & 255] + (Y & 255), k = Z & 255;
    const aa = p[a & 255] + k, ab = p[a + 1 & 255] + k, ba = p[b & 255] + k, bb = p[b + 1 & 255] + k;
    const g = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
    const l = (t, a, b) => a + t * (b - a);
    return l(w, l(v, l(u, g(p[aa], x, y, z), g(p[ba], x - 1, y, z)), l(u, g(p[ab], x, y - 1, z), g(p[bb], x - 1, y - 1, z))),
      l(v, l(u, g(p[aa + 1], x, y, z - 1), g(p[ba + 1], x - 1, y, z - 1)), l(u, g(p[ab + 1], x, y - 1, z - 1), g(p[bb + 1], x - 1, y - 1, z - 1))));
  }
  fbm(x, z, scale, oct, layer) { // 0..1
    let s = 0, a = 1, m = 0, f = 1 / scale;
    for (let i = 0; i < oct; i++) { s += a * this.n3(x * f, layer, z * f); m += a; a *= 0.5; f *= 2; }
    return Math.min(1, Math.max(0, s / m + 0.5));
  }
}

// biome -> [tree, tree chance, [ground plant, chance]...]
const DECOR = {
  plains: ['oak', 0.005, ['tall_grass', 0.3], ['flower_yellow', 0.03], ['flower_blue', 0.02]],
  forest: ['oak', 0.05, ['tall_grass', 0.25], ['mushroom', 0.01], ['flower_purple', 0.01]],
  swamp: ['oak', 0.03, ['tall_grass', 0.3], ['mushroom', 0.06]],
  savanna: ['acacia', 0.008, ['tall_grass', 0.2], ['dead_bush', 0.01]],
  taiga: ['spruce', 0.045, ['tall_grass', 0.15], ['mushroom', 0.02]],
  snow: ['spruce', 0.01],
  crystal: ['crystal', 0.035, ['mushroom', 0.04], ['crystal', 0.012], ['flower_purple', 0.03]],
  cherry: ['cherry', 0.035, ['pink_petals', 0.2], ['tall_grass', 0.15], ['flower_purple', 0.02], ['flower_yellow', 0.02]],
  desert: [null, 0, ['cactus', 0.006], ['dead_bush', 0.01]],
  canyon: [null, 0, ['dead_bush', 0.02], ['cactus', 0.003]]
};
const LAND_MOBS = {
  plains: ['chicken', 'sheep', 'cow', 'rabbit'], forest: ['chicken', 'deer', 'rabbit'], savanna: ['chicken', 'cow'], taiga: ['chicken', 'deer', 'rabbit', 'sheep'],
  cherry: ['rabbit', 'sheep'], snow: ['rabbit'], mountain: ['sheep'], swamp: ['frog', 'duck'], beach: ['crab'], desert: ['rabbit']
};
const SURFACE = {
  beach: ['sand', 'sand'], desert: ['sand', 'sandstone'], mountain: ['stone', 'stone'], snow: ['snow', 'dirt'], savanna: ['dry_grass', 'dirt'],
  swamp: ['grass', 'clay'], crystal: ['crystal_grass', 'dirt'], canyon: ['orange_clay', 'red_clay']
};
const STRATA = ['orange_clay', 'red_clay', 'orange_clay', 'white_clay', 'orange_clay'].map(k => ID[k]);

function pickBiome(h, m, c) {
  if (h < 0.45) return 'beach';
  if (h < 0.75) {
    if (m < 0.38) return h >= 0.62 ? 'canyon' : 'desert';
    if (c > 0.68) return 'crystal';
    if (m < 0.45) return 'savanna';
    if (m < 0.6) return c < 0.32 ? 'cherry' : 'plains';
    return m >= 0.68 && h < 0.6 ? 'swamp' : 'forest';
  }
  return m < 0.5 ? 'mountain' : m < 0.6 ? 'taiga' : 'snow';
}

// ---------- Structure templates: [dx, dy, dz, cell] ----------
const STRUCTURES = (() => {
  const I = ID, each = (r, f) => { for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) f(x, z, Math.abs(x) === r || Math.abs(z) === r); };
  const house = [], mine = [], dungeon = [], temple = [], tower = [], well = [];
  each(2, (x, z, e) => {
    house.push([x, 0, z, I.cobblestone], [x, 4, z, I.wood_slab]);
    for (const y of [1, 2, 3]) {
      if (!e) house.push([x, y, z, 0]);
      else if (z === -2 && x === 0) house.push([x, y, z, y === 1 ? mk(I.door_bottom, 2) : y === 2 ? mk(I.door_top, 2) : I.wood]);
      else house.push([x, y, z, y === 2 && (z === 2 || Math.abs(x) === 2) && x * z === 0 ? I.glass : Math.abs(x) === 2 && Math.abs(z) === 2 ? I.log : I.wood]);
    }
    dungeon.push([x, 0, z, I.cobblestone], [x, 3, z, I.cobblestone], [x, 1, z, e ? I.cobblestone : 0], [x, 2, z, e ? I.cobblestone : 0]);
  });
  const chest = (side, kind) => mk(I.chest, side | kind << 2);
  house.push([1, 1, 0, chest(1, 1)], [1, 1, 1, I.table], [0, 1, 1, mk(I.chair, 1)], [-1, 1, 1, I.bookshelf], [-1, 3, -1, mk(I.torch, 1)]);
  dungeon.push([0, 1, 0, I.light_block], [1, 1, 1, chest(1, 3)]);
  for (let x = 0; x < 8; x++) for (const z of [0, 1]) { mine.push([x, 0, z, I.cobblestone], [x, 1, z, 0], [x, 2, z, 0]); if (x % 3 === 0) mine.push([x, 3, z, mk(I.log, 2)]); }
  mine.push([0, 1, 0, mk(I.torch, 4)], [6, 1, 1, mk(I.torch, 4)], [7, 1, 0, chest(1, 2)]);
  each(3, (x, z, e) => { temple.push([x, -1, z, I.sandstone], [x, 0, z, I.sandstone], [x, 4, z, I.sandstone]); for (const y of [1, 2, 3]) temple.push([x, y, z, e ? I.sandstone : 0]); });
  for (const [r, y] of [[2, 5], [1, 6], [0, 7]]) each(r, (x, z) => temple.push([x, y, z, I.sandstone]));
  temple.push([0, 1, -3, 0], [0, 2, -3, 0]);
  for (const x of [-2, 2]) for (const z of [-2, 2]) temple.push([x, 1, z, mk(I.torch, 4)]);
  each(2, (x, z, e) => { temple.push([x, -3, z, I.sandstone]); for (const y of [-2, -1]) temple.push([x, y, z, e ? I.sandstone : 0]); });
  temple.push([0, 0, 0, I.orange_clay], [1, -2, 1, I.lantern], [-1, -2, 1, I.gold_ore], [-1, -2, -1, I.diamond_ore], [1, -2, -1, chest(1, 4)]);
  each(2, (x, z, e) => { tower.push([x, 0, z, I.cobblestone], [x, 10, z, I.cobblestone]); if (e) tower.push([x, 11, z, I.fence]); });
  each(1, (x, z, e) => {
    for (let y = 1; y < 10; y++) if (e) tower.push([x, y, z, (y >> 1) % 2 ? I.red_clay : I.white_clay]);
    if (e) tower.push([x, 11, z, I.glass], [x, 12, z, I.glass]);
    tower.push([x, 13, z, I.red_clay]);
  });
  for (let y = 1; y <= 10; y++) tower.push([0, y, 0, mk(I.ladder, 0)]);
  tower.push([2, 1, 0, chest(3, 5)]);
  tower.push([0, 1, -1, 0], [0, 2, -1, 0], [0, 11, -1, 0], [0, 12, 0, I.light_block]);
  each(1, (x, z, e) => {
    well.push([x, -3, z, I.cobblestone], [x, 1, z, e ? I.cobblestone : 0], [x, 4, z, I.wood_slab]);
    for (const y of [-2, -1, 0]) well.push([x, y, z, e ? I.cobblestone : I.water]);
    for (const y of [2, 3]) well.push([x, y, z, x && z ? I.fence : 0]);
  });
  return { house, mine, dungeon, temple, tower, well };
})();

function treeCells(kind, r) { // -> [log id, leaf id, height, [x, y, z, cell]...]
  const L = [], h = kind === 'spruce' ? 6 + (r() * 3 | 0) : kind === 'oak' || kind === 'cherry' ? 4 + (r() * 3 | 0) : 4 + (r() * 2 | 0);
  const put = (R, y, keep) => { for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) if (keep(x, z, Math.abs(x) === R && Math.abs(z) === R)) L.push([x, y, z]); };
  if (kind === 'spruce') {
    L.push([0, h, 0]);
    for (let y = 2; y < h; y++) { const R = h - y <= 2 || (h - y) % 2 === 1 ? 1 : 2; put(R, y, (x, z, c) => (x || z) && !(c && R === 2)); }
  } else if (kind === 'acacia') { put(2, h - 1, (x, z, c) => !c); put(1, h, () => true); }
  else if (kind === 'crystal') {
    for (let y = h - 2; y < h + 2; y++) put(2, y, (x, z) => x * x + z * z + (y - h) * (y - h) <= 5 && (x || z || y >= h));
    if (r() < 0.5) L.push([0, h + 2, 0, ID.crystal]);
  } else for (let y = h - 2; y < h + 2; y++) put(y < h ? 2 : 1, y, (x, z, c) => !(c && (y === h - 2 || y === h + 1 || r() > 0.5)) && (x || z || y >= h));
  const n = kind === 'oak' ? '' : kind + '_';
  return { log: ID[n + 'log'], leaf: ID[n + 'leaf'], h, leaves: L };
}

class World {
  constructor(seed, type) {
    this.seed = seed; this.type = type; this.noise = new Noise(seed); this.chunks = new Map();
    this.edits = new Map(); // chunk key -> Map(cell index -> cell): everything that differs from generation
    this.unsaved = new Set(); this.flow = new Set(); this.mobs = []; this.onDirty = () => { };
    this.crops = new Set(); // growing plants in loaded chunks
    this.herd = new Map(); this.gone = new Set(); // tended animals waiting in unloaded chunks, and the wild ones they came from
  }
  chunk(cx, cz) { return this.chunks.get(ckey(cx, cz)); }
  get(x, y, z) { // -1 when the chunk is not loaded
    if (y < 0) return ID.bedrock; if (y >= CH) return 0;
    const c = this.last && this.last.cx === x >> 4 && this.last.cz === z >> 4 ? this.last : this.chunks.get(ckey(x >> 4, z >> 4));
    if (!c) return -1;
    this.last = c;
    return c.b[at(x & 15, y, z & 15)];
  }
  block(x, y, z) { const c = this.get(x, y, z); return c < 0 ? BLOCKS[ID.bedrock] : BLOCKS[c & 255]; }
  near(x, y, z) { return s => Math.max(0, this.get(x + SIDES[s][0], y, z + SIDES[s][2])); }

  // changes: iterable of [x, y, z, cell]
  set(changes, wake = true) {
    for (const [x, y, z, v] of changes) {
      const c = this.chunk(x >> 4, z >> 4); if (!c || y < 0 || y >= CH) continue;
      const i = at(x & 15, y, z & 15); if (c.b[i] === v) continue;
      c.b[i] = v; if (v && y > c.top) c.top = y;
      const k = ckey(c.cx, c.cz); let e = this.edits.get(k); if (!e) this.edits.set(k, e = new Map());
      e.set(i, v); this.unsaved.add(k); this.onDirty(x, y, z);
      if (blk(v).stages) this.crops.add(pack(x, y, z));
      if (wake) {
        if (v === ID.water) this.flow.add(pack(x, y, z));
        for (const [dx, dy, dz] of DIRS) if (isWet(Math.max(0, this.get(x + dx, y + dy, z + dz)))) this.flow.add(pack(x + dx, y + dy, z + dz)); // wakes neighbouring water
      }
    }
  }

  column(x, z) { // terrain height and biome without generating the chunk
    if (this.type === 'flat') return { h: 4, biome: 'plains' };
    const N = this.noise, hv = N.fbm(x, z, 60, 4, 0.5), m = N.fbm(x + 54321, z + 12345, 120, 4, 7.5), c = N.fbm(x + 9876, z + 4321, 160, 2, 13.5);
    const biome = pickBiome(hv, m, c);
    return { h: GROUND + (hv * 20 | 0) + (biome === 'canyon' ? (hv - 0.62) * 50 | 0 : 0), biome };
  }
  cave(x, y, z, top) {
    if (top < WATER_Y && y > top - 4) return false; // keep a roof under lakes
    const N = this.noise, a = x / 22, b = y / 12, c = z / 22;
    if (Math.abs(N.n3(a, b, c)) < 0.08 && Math.abs(N.n3(a + 97.3, b + 31.7, c + 11.1)) < 0.08) return true;
    return (N.n3(x / 18, y / 18, z / 18) + 0.5 * N.n3(x / 9, y / 9, z / 9)) / 1.5 > 0.35;
  }

  generate(cx, cz) {
    const b = new Uint16Array(CW * CW * CH), r = rng(this.seed ^ Math.imul(cx, 374761393) ^ Math.imul(cz, 668265263)), flat = this.type === 'flat';
    const X = cx * 16, Z = cz * 16, H = new Uint8Array(256), bio = [], trees = [], mobs = [], c = { cx, cz, b, top: 0, mesh: null, dirty: true };
    const add = (x, y, z, v) => { if (y < CH && !b[at(x, y, z)]) b[at(x, y, z)] = v; };
    const mob = (type, x, y, z) => mobs.push(Object.assign(newMob(type, X + x + 0.5, y, Z + z + 0.5, r() * 360), { src: `${cx},${cz},${mobs.length}` }));
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      const { h, biome } = this.column(X + x, Z + z), i = z << 4 | x; H[i] = h; bio[i] = biome;
      const s = SURFACE[biome] || ['grass', 'dirt'], under = ID[s[1]]; let top = ID[s[0]];
      if (biome === 'swamp' && r() < 0.35) top = ID.mud;
      if (h < WATER_Y && top === ID.grass) top = ID.dirt;
      for (let y = 0; y <= h; y++) {
        let v = y === 0 ? ID.bedrock : y === h ? top : y > h - 3 ? under : ID.stone;
        if (biome === 'canyon' && y && y < h && y > h - 8) v = STRATA[y % 5];
        if (v === ID.stone && !flat) {
          if (this.cave(X + x, y, Z + z, h)) continue;
          const q = r();
          if (y <= 6 && q < 0.004) v = ID.diamond_ore; else if (y <= 10 && q < 0.012) v = ID.gold_ore; else if (y <= 20 && q < 0.026) v = ID.iron_ore; else if (q < 0.04) v = ID.coal_ore; else if (q > 0.994) v = ID.gravel;
        }
        b[at(x, y, z)] = v;
      }
      if (!flat) {
        for (let y = h + 1; y <= WATER_Y; y++) b[at(x, y, z)] = ID.water;
        const depth = WATER_Y - h;
        if (depth >= 2) {
          const q = r(), p = q < 0.06 && depth >= 3 ? ['kelp', 1 + (r() * (depth - 1) | 0)] : q < 0.25 ? ['seagrass', 1] : q < 0.29 ? [['coral_red', 'coral_yellow', 'coral_purple'][r() * 3 | 0], 1] : null;
          if (p) for (let k = 1; k <= p[1]; k++) b[at(x, h + k, z)] = ID[p[0]];
        }
        if (depth >= 1 && depth <= 3 && r() < 0.03) b[at(x, WATER_Y + 1, z)] = ID.lily_pad;
        if (depth >= 3 && r() < 0.0025) mob('fish', x, h + 1.2 + r() * (depth - 2), z);
        else if (depth >= 1 && depth <= 4 && r() < 0.002) mob('duck', x, WATER_Y + 0.9, z);
      }
      const dry = flat || h >= WATER_Y, d = DECOR[biome];
      if (dry && d) {
        if (d[0] && !flat && x > 1 && x < 14 && z > 1 && z < 14 && r() < d[1]) trees.push([x, h + 1, z, d[0]]);
        else for (const [k, p] of d.slice(2)) if (r() < p * (flat ? 0.3 : 1)) { const n = k === 'cactus' ? 1 + (r() * 3 | 0) : 1; for (let y = 1; y <= n; y++) add(x, h + y, z, ID[k]); break; }
      }
      if (dry && LAND_MOBS[biome] && r() < (flat ? 0.001 : 0.004)) mob(LAND_MOBS[biome][r() * LAND_MOBS[biome].length | 0], x, h + 1, z);
    }
    if (!flat) this.structure(b, r, H, bio);
    for (const [x, y, z, kind] of trees) {
      if (!OPAQUE[b[at(x, y - 1, z)] & 255]) continue; // the ground was replaced by a structure
      const t = treeCells(kind, r);
      for (let i = 0; i < t.h; i++) b[at(x, y + i, z)] = t.log;
      for (const [dx, dy, dz, v] of t.leaves) add(x + dx, y + dy, z + dz, v || t.leaf);
    }
    const e = this.edits.get(ckey(cx, cz)); if (e) for (const [i, v] of e) { b[i] = v; if (blk(v).stages) this.crops.add(pack(X + (i & 15), i >> 8, Z + (i >> 4 & 15))); }
    for (let i = b.length - 1; i >= 0; i--) if (b[i]) { c.top = i >> 8; break; }
    this.chunks.set(ckey(cx, cz), c);
    for (const m of mobs) if (this.mobs.length < 80 && !this.gone.has(m.src) && blk(b[at(Math.floor(m.x) & 15, Math.floor(m.y), Math.floor(m.z) & 15)]).walk) { m.home = c; this.mobs.push(m); }
    const back = this.herd.get(ckey(cx, cz)); if (back) { this.herd.delete(ckey(cx, cz)); for (const m of back) { m.home = c; this.mobs.push(m); } }
    return c;
  }
  structure(b, r, H, bio) {
    const roll = r();
    const stamp = (t, x, y, z) => { for (const [dx, dy, dz, v] of t) if (y + dy > 0) b[at(x + dx, y + dy, z + dz)] = v; };
    const onGround = (t, biomes, R, slope) => {
      const spots = [];
      for (let x = R; x < 16 - R; x++) for (let z = R; z < 16 - R; z++) if (biomes.includes(bio[z << 4 | x])) spots.push([x, z]);
      if (!spots.length) return;
      const [x, z] = spots[r() * spots.length | 0]; let lo = 255, hi = 0;
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const h = H[z + j << 4 | x + i]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (lo < WATER_Y || hi - lo > slope) return;
      const y = H[z << 4 | x];
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = H[z + j << 4 | x + i] + 1; k < y; k++) b[at(x + i, k, z + j)] = ID.cobblestone;
      stamp(t, x, y, z);
    };
    if (roll < 0.008) onGround(STRUCTURES.house, ['plains', 'forest', 'cherry'], 2, 2);
    else if (roll < 0.016) stamp(STRUCTURES.mine, r() * 9 | 0, 4 + (r() * 10 | 0), 1 + (r() * 13 | 0));
    else if (roll < 0.022) stamp(STRUCTURES.dungeon, 2 + (r() * 12 | 0), 3 + (r() * 10 | 0), 2 + (r() * 12 | 0));
    else if (roll < 0.036) onGround(STRUCTURES.temple, ['desert'], 3, 3);
    else if (roll < 0.05) onGround(STRUCTURES.tower, ['beach', 'plains', 'savanna'], 2, 1);
    else if (roll < 0.06) onGround(STRUCTURES.well, ['plains', 'savanna'], 1, 2);
  }
  drop(c) { this.chunks.delete(ckey(c.cx, c.cz)); if (this.last === c) this.last = null; 
    this.mobs = this.mobs.filter(m => {
      if (m.home !== c) return true; if (!m.kept) return false;
      const k = ckey(Math.floor(m.x) >> 4, Math.floor(m.z) >> 4), o = this.chunks.get(k); if (o) { m.home = o; return true; }
      this.keep(m); return false;
    });
  }
  keep(m) { const k = ckey(Math.floor(m.x) >> 4, Math.floor(m.z) >> 4); if (!this.herd.has(k)) this.herd.set(k, []); this.herd.get(k).push(m); }
  tend(m) { m.kept = true; if (m.src) { this.gone.add(m.src); m.src = null; } } // a fed animal is saved with the world

  findSpawn() {
    if (this.type === 'flat') return [0.5, 5, 0.5];
    for (let r = 0; r < 600; r += 6) for (let a = 0; a < 6.28; a += r ? 6 / r : 7) {
      const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), c = this.column(x, z);
      if (c.h >= WATER_Y + 1 && c.biome !== 'canyon' && c.biome !== 'desert') {
        const k = this.chunk(x >> 4, z >> 4) || this.generate(x >> 4, z >> 4);
        const i = at(x & 15, 0, z & 15); // step aside from trees and roofs
        if ([1, 2, 3, 4, 5, 6, 7].every(d => blk(k.b[i + (c.h + d << 8)]).walk) && OPAQUE[k.b[i + (c.h << 8)] & 255]) return [x + 0.5, c.h + 1, z + 0.5];
      }
    }
    return [0.5, this.column(0, 0).h + 12, 0.5];
  }

  // ---------- Collision: box centred on x/z with feet at y ----------
  hits(x, y, z, r = 0.3, h = 1.6, extra = null) {
    const x0 = x - r, x1 = x + r, z0 = z - r, z1 = z + r, y1 = y + h;
    for (let bx = Math.floor(x0); bx <= Math.floor(x1); bx++) for (let bz = Math.floor(z0); bz <= Math.floor(z1); bz++) for (let by = Math.floor(y) - 1; by <= Math.floor(y1); by++) {
      let c = this.get(bx, by, bz);
      if (extra) for (const e of extra) if (e[0] === bx && e[1] === by && e[2] === bz) c = e[3];
      if (c === 0) continue;
      const boxes = c < 0 ? FULL : blk(c).full ? FULL : solidBoxes(blk(c), meta(c), this.near(bx, by, bz));
      for (const q of boxes) if (x0 < bx + q[3] && x1 > bx + q[0] && y < by + q[4] && y1 > by + q[1] && z0 < bz + q[5] && z1 > bz + q[2]) return true;
    }
    return false;
  }

  // Walks the grid, then tests the real boxes of each cell on the way
  ray(o, d, max = 5, wet = false) {
    let [x, y, z] = o.map(Math.floor), n = [0, 0, 0];
    const s = d.map(Math.sign), t = d.map((k, i) => k ? ((k > 0 ? Math.floor(o[i]) + 1 : Math.floor(o[i])) - o[i]) / k : Infinity), dt = d.map(k => k ? Math.abs(1 / k) : Infinity);
    for (let i = 0; i < 64; i++) {
      const c = this.get(x, y, z);
      if (c > 0 && (wet || !isWater(c))) {
        let best = null;
        for (const q of shapeBoxes(blk(c), meta(c), this.near(x, y, z))) {
          let a = -Infinity, b = Infinity, f = n;
          for (let k = 0; k < 3; k++) {
            const p = [x, y, z][k], lo = p + q[k] - o[k], hi = p + q[k + 3] - o[k];
            if (!d[k]) { if (lo > 0 || hi < 0) a = Infinity; continue; }
            const t0 = Math.min(lo / d[k], hi / d[k]), t1 = Math.max(lo / d[k], hi / d[k]);
            if (t0 > a) { a = t0; f = [0, 0, 0]; f[k] = -s[k]; }
            b = Math.min(b, t1);
          }
          if (a <= b && b >= 0 && a <= max && (!best || a < best.t)) best = { t: Math.max(0, a), n: f };
        }
        if (best) return { x, y, z, c, n: best.n, t: best.t };
      }
      const k = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : (t[1] < t[2] ? 1 : 2);
      if (t[k] > max) return null;
      if (k === 0) x += s[0]; else if (k === 1) y += s[1]; else z += s[2];
      n = [0, 0, 0]; n[k] = -s[k]; t[k] += dt[k];
    }
    return null;
  }

  // ---------- Water: cellular flow that looks for the nearest drop ----------
  flowTick() {
    if (!this.flow.size) return;
    const get = (x, y, z) => { const c = this.get(x, y, z); return c < 0 ? ID.bedrock : c; }, cache = new Map(), batch = [], out = [];
    for (const k of this.flow) { batch.push(k); if (batch.length >= 4096) break; }
    for (const k of batch) this.flow.delete(k);
    const soft = c => c === 0 || (blk(c).plant && !blk(c).waterlogged), source = c => c === ID.water || !!blk(c).waterlogged, pass = c => soft(c) || (isWater(c) && !source(c));
    const dirs = (x, y, z) => { // horizontal directions this cell flows to, as a bit mask
      const key = pack(x, y, z); if (cache.has(key)) return cache.get(key);
      let best = 99, all = 0, mask = 0;
      for (let s = 0; s < 4; s++) {
        const sx = x + SIDES[s][0], sz = z + SIDES[s][2]; if (!pass(get(sx, y, sz))) continue;
        all |= 1 << s; let front = [[sx, sz]], dist = 99; const seen = new Set([key, pack(sx, y, sz)]);
        for (let depth = 0; depth < 4 && front.length && dist === 99; depth++) {
          const next = [];
          for (const [a, b] of front) {
            if (pass(get(a, y - 1, b))) { dist = depth; break; }
            for (const [ex, , ez] of SIDES) { const q = pack(a + ex, y, b + ez); if (!seen.has(q) && pass(get(a + ex, y, b + ez))) { seen.add(q); next.push([a + ex, b + ez]); } }
          }
          front = next;
        }
        if (dist < best) { best = dist; mask = 0; } if (dist === best && dist < 99) mask |= 1 << s;
      }
      const m = best === 99 ? all : mask; cache.set(key, m); return m;
    };
    const want = (x, y, z) => {
      if (isWet(get(x, y + 1, z))) return mk(ID.water, 8);
      let sources = 0, best = 0;
      for (let s = 0; s < 4; s++) {
        const nx = x + SIDES[s][0], nz = z + SIDES[s][2], c = get(nx, y, nz); if (!isWet(c)) continue;
        if (source(c)) sources++;
        if (pass(get(nx, y - 1, nz)) || !(dirs(nx, y, nz) >> (s + 2 & 3) & 1)) continue;
        best = Math.max(best, waterLevel(c) - 1);
      }
      if (sources >= 2 && !pass(get(x, y - 1, z))) return ID.water;
      return best > 0 ? mk(ID.water, best) : 0;
    };
    const wake = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    for (const k of batch) {
      const [x, y, z] = unpack(k); if (y <= 0 || y >= CH) continue;
      const cur = this.get(x, y, z); if (cur < 0) continue;
      if (source(cur)) { for (const [a, b, c] of wake) if (pass(get(x + a, y + b, z + c))) this.flow.add(pack(x + a, y + b, z + c)); continue; }
      if (!isWater(cur) && !soft(cur)) continue;
      const v = want(x, y, z);
      if (!v && !isWater(cur)) continue;
      if (v !== cur) out.push([x, y, z, v]);
      else for (const [a, b, c] of wake) if (soft(get(x + a, y + b, z + c))) this.flow.add(pack(x + a, y + b, z + c));
    }
    this.set(out, false);
    for (const [x, y, z] of out) { this.flow.add(pack(x, y, z)); for (const [a, b, c] of DIRS) this.flow.add(pack(x + a, y + b, z + c)); }
  }
}
const pack = (x, y, z) => ((x + 1048576) * 2097152 + (z + 1048576)) * 128 + y;
const unpack = k => { const y = k % 128; k = (k - y) / 128; const z = k % 2097152; return [(k - z) / 2097152 - 1048576, y, z - 1048576]; };
const newMob = (type, x, y, z, yaw) => ({ type, x, y, z, yaw, px: x, py: y, pz: z, vy: 0, walk: 0 });

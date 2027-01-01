'use strict';
// 16x16 textures: the base art comes from assets.js, everything else is painted here in code.

const Tex = {
  data: {},   // name -> Uint8ClampedArray(16*16*4)
  layer: {},  // name -> layer in the GPU texture array
  names: [],

  async load() {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    await Promise.all(Object.entries(PNG).map(async ([n, b]) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
      g.clearRect(0, 0, 16, 16); g.drawImage(i, 0, 0); this.data[n] = g.getImageData(0, 0, 16, 16).data;
    }));
    this.paint();
    Hide.paint();
    const used = new Set(['water', 'crack0', 'crack1', 'crack2', 'crack3', 'crack4']);
    for (const b of BLOCKS) for (const t of [...(b.tex || []), ...(b.stages || []), ...(b.front ? [b.front] : [])]) used.add(t);
    this.names = [...used]; this.names.forEach((n, i) => { if (!this.data[n]) throw new Error('Missing texture ' + n); this.layer[n] = i; });
  },

  make(f) { // f(x, y) -> [r, g, b, a?] or null for a clear pixel
    const o = new Uint8ClampedArray(1024);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f(x, y); if (c) o.set([c[0], c[1], c[2], c[3] ?? 255], (y * 16 + x) * 4); }
    return o;
  },
  px(n, x, y) { const d = this.data[n], i = (y * 16 + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; },
  avg(n) { const s = [0, 0, 0]; let k = 0; const d = this.data[n]; for (let i = 0; i < 1024; i += 4) if (d[i + 3]) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; k++; } return s.map(v => v / (k || 1)); },
  tint(n, rgb, fill = null) { return this.make((x, y) => { const c = this.px(n, x, y); return fill !== null && c[3] < 40 ? [...rgb, fill] : [c[0] * rgb[0] / 255, c[1] * rgb[1] / 255, c[2] * rgb[2] / 255, c[3]]; }); },
  recolor(n, rgb) { const a = this.avg(n), l = a[0] + a[1] + a[2]; return this.make((x, y) => { const c = this.px(n, x, y), k = (c[0] + c[1] + c[2]) / l; return [...rgb.map(v => v * k), c[3]]; }); },
  dots(list, base) { const m = new Map(); for (const [pts, col] of list) for (const [x, y] of pts) m.set(y * 16 + x, col); return this.make((x, y) => m.get(y * 16 + x) || (base ? base(x, y) : null)); },

  // Repaints the plain base textures with real structure while keeping their colours
  polish() {
    const D = this.data, H = (x, y, s = 0) => { let h = Math.imul((x & 15) + s * 31 + 1, 374761393) ^ Math.imul((y & 15) + s * 17 + 7, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
    const V = (x, y, p, s) => { const n = 16 / p, X = Math.floor(x / p), Y = Math.floor(y / p), f = t => t * t * (3 - 2 * t), u = f(x / p - X), v = f(y / p - Y), g = (i, j) => H((X + i) % n, (Y + j) % n, s), l = (a, b, t) => a + (b - a) * t; return l(l(g(0, 0), g(1, 0), u), l(g(0, 1), g(1, 1), u), v); }; // tiles every 16
    const pick = (v, l) => l[Math.min(l.length - 1, Math.max(0, v * l.length | 0))];
    const cells = (n, s) => { // tiling cells: id, distance to the edge, offset from the middle
      const r = rng(s), P = []; for (let t = 0; P.length < n && t < 4000; t++) { const q = [r() * 16, r() * 16], gap = 13 / Math.sqrt(n) * (1 - t / 5000); if (P.every(o => Math.hypot(wrap(o[0] - q[0]), wrap(o[1] - q[1])) > gap)) P.push(q); }
      return (x, y) => { let a = 99, b = 99, id = 0, dx = 0, dy = 0; P.forEach((q, i) => { const X = wrap(x + .5 - q[0]), Y = wrap(y + .5 - q[1]), d = Math.hypot(X, Y); if (d < a) { b = a; a = d; id = i; dx = X; dy = Y; } else if (d < b) b = d; }); return { id, edge: b - a, dx, dy }; };
    }, wrap = v => ((v + 24) % 16 + 16) % 16 - 8;
    const base = Object.fromEntries(Object.keys(D).map(n => [n, this.avg(n)])), put = (n, f, c = base[n]) => { D[n] = this.make((x, y) => { const k = f(x, y); return Array.isArray(k) ? k : tone(c, k); }); };

    const crack = new Set([[2, 3], [3, 3], [4, 4], [5, 4], [10, 9], [11, 9], [12, 10], [13, 10], [13, 11], [5, 12], [6, 12], [7, 11], [12, 2], [13, 3], [1, 8], [2, 9]].map(([x, y]) => y * 16 + x));
    put('stone', (x, y) => crack.has(y * 16 + x) ? .74 : crack.has(((y - 1) & 15) * 16 + x) ? 1.12 : pick(V(x, y, 4, 1) * .65 + H(x, y, 2) * .35, [.88, .94, 1, 1.04, 1.07]));
    for (const n of ['coal_ore', 'iron_ore', 'gold_ore', 'diamond_ore']) { // keep the original gems, set them into the new stone with a lit top and a shaded foot
      const src = D[n].slice(), gem = (x, y) => { const i = ((y & 15) * 16 + (x & 15)) * 4, c = [src[i], src[i + 1], src[i + 2]]; return Math.max(...c) - Math.min(...c) > 26 || c[0] < base.stone[0] * .62 ? c : null; };
      D[n] = this.make((x, y) => { const c = gem(x, y); if (c) return tone(c, !gem(x, y - 1) ? 1.22 : !gem(x, y + 1) ? .74 : 1); return gem(x, y - 1) || gem(x - 1, y) ? tone(base.stone, .72) : this.px('stone', x, y); });
    }
    const cob = cells(9, 4); put('cobblestone', (x, y) => { const c = cob(x, y); return c.edge < 1 ? .52 : (.92 + H(c.id, 3) * .2) * (c.dx + c.dy < -1.6 ? 1.14 : c.dx + c.dy > 2 ? .82 : 1) * (.97 + H(x, y, 3) * .06); });
    const peb = cells(24, 9); put('gravel', (x, y) => { const c = peb(x, y); return c.edge < .7 ? .6 : (.82 + H(c.id, 5) * .38) * (c.dy < -.6 ? 1.12 : 1); });
    const rock = cells(7, 21); put('bedrock', (x, y) => { const c = rock(x, y); return c.edge < .9 ? .5 : (.8 + H(c.id, 8) * .9) * (c.dx + c.dy < -1.5 ? 1.25 : 1) * (.9 + H(x, y, 6) * .2); });
    const stone = (x, y) => H(x, y, 9) > .955; put('dirt', (x, y) => stone(x, y) ? 1.3 : stone(x, y - 1) ? .7 : pick(V(x, y, 4, 5) * .55 + H(x, y, 7) * .45, [.76, .87, .95, 1, 1.06]));
    put('sand', (x, y) => { const w = Math.sin((y + V(x, y, 8, 3) * 5) * Math.PI / 4); return (w > .75 ? 1.12 : w < -.8 ? .92 : 1) * (H(x, y, 4) > .93 ? .86 : 1); });
    put('snow', (x, y) => H(x, y, 6) > .95 ? [255, 255, 255] : pick(V(x, y, 8, 8) * .7 + H(x, y, 2) * .3, [.93, .97, 1, 1.02]));
    const blades = (x, y) => { const h = H(x, y >> 1, 3), k = V(x, y, 8, 2) * .14 + .92; return h > .8 ? k * 1.14 : h < .2 ? k * .82 : k; }; put('grass', blades);
    put('water', (x, y) => Math.abs(V(x, y, 4, 12) - .5) < .06 ? 1.22 : .95 + V(x, y, 8, 5) * .1);
    const lf = cells(19, 13); put('leaf', (x, y) => { const c = lf(x, y); return c.edge < .75 ? .58 : (.92 + H(c.id, 2) * .2) * (c.dx + c.dy < -.9 ? 1.2 : c.dx + c.dy > 1.2 ? .8 : 1); });
    put('log', (x, y) => { const c = (x + (H(1, y >> 2, 6) * 2 | 0)) % 5; return c === 0 ? (H(x, y, 3) > .82 ? .84 : .62) : c === 1 ? 1.12 : H(x, y >> 1, 8) < .3 ? .88 : 1; });
    put('wood', (x, y) => { const r = y >> 2; return (y & 3) === 3 ? .66 : x === [5, 12, 2, 9][r] ? .74 : [.98, 1.04, .95, 1.02][r] * ((y & 3) === 0 ? 1.07 : 1) * (H(x >> 2, y, 4) < .32 ? .9 : 1) * (Math.abs(x - [5, 12, 2, 9][r]) === 1 && (y & 3) === 1 ? .8 : 1); });
    for (const c of COLORS) put(c + '_wool', (x, y) => { const d = x & 3, t = (y + (d < 2 ? d : 3 - d)) & 3; return (t === 0 ? .82 : t === 1 ? 1.1 : 1) * (d === 0 ? .93 : 1) * (.97 + H(x, y, 5) * .06); }); // knitted
    put('light_block', (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), lit = x + y < 15; if (d > 7) return lit ? [236, 239, 246] : [150, 156, 172]; if (d > 5) return (x === 2 || x === 13) && (y === 2 || y === 13) ? [120, 126, 146] : [200, 205, 216]; if (d > 4) return lit ? [70, 84, 150] : [126, 146, 232]; const k = Math.min(1, Math.hypot(x - 7.5, y - 7.5) / 6); return [mix(232, 84, k), mix(242, 134, k), 255]; });
    const side = (n, top) => D[n] = this.make((x, y) => { const e = 3 + (H(x, 2, 14) * 4 | 0) - (H(x, 5, 3) > .7 ? 1 : 0); return y < e ? tone(this.px(top, x, y), y === 0 ? 1.05 : y === e - 1 ? .72 : .9) : y === e ? tone(this.px('dirt', x, y), .68) : this.px('dirt', x, y); });
    side('grass_dirt', 'grass'); return { H, V, cells, put, side, pick };
  },

  paint() {
    const { H, V, cells, put, side, pick } = this.polish();
    const D = this.data, dark = (c, k = 0.6) => c.map(v => v * k), wood = this.avg('wood'), line = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const rect = (x0, y0, w, h) => { const o = []; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) o.push([x, y]); return o; };

    // Colour variants
    for (const [n, base, rgb] of [['lamp_off', 'light_block', [90, 80, 70]], ['seagrass', 'grass_leaf', [70, 190, 140]], ['mud', 'dirt', [110, 95, 105]], ['clay', 'stone', [175, 182, 210]],
      ['spruce_log', 'log', [115, 90, 80]], ['spruce_leaf', 'leaf', [80, 125, 110]], ['acacia_log', 'log', [190, 140, 120]], ['acacia_leaf', 'leaf', [175, 185, 90]], ['crystal', 'light_block', [190, 120, 255]],
      ['crystal_grass', 'snow', [150, 115, 225]], ['crystal_log', 'log', [150, 135, 200]], ['crystal_lamp', 'light_block', [90, 70, 130]], ['crystal_lamp_on', 'light_block', [205, 150, 255]], ['cherry_log', 'log', [140, 95, 110]]]) D[n] = this.tint(base, rgb);
    // Leaves that must not stay green, and clays, keep only the brightness pattern
    for (const [n, base, rgb] of [['dry_grass', 'grass', [200, 175, 80]], ['crystal_leaf', 'leaf', [168, 112, 232]], ['cherry_leaf', 'leaf', [246, 160, 200]], ['acacia_leaf', 'leaf', [132, 158, 48]],
      ['orange_clay', 'stone', [204, 118, 62]], ['red_clay', 'stone', [168, 66, 52]], ['white_clay', 'stone', [222, 204, 186]], ['clay', 'stone', [142, 150, 176]], ['mud', 'dirt', [92, 72, 66]]]) D[n] = this.recolor(base, rgb);
    COLORS.forEach((c, i) => D['stained_glass_' + c] = this.tint('glass', [[220, 60, 50], [60, 90, 220], [70, 180, 70], [150, 70, 200], [235, 210, 60], [235, 235, 235]][i], 115));
    D.crystal_grass = this.recolor('grass', [150, 116, 222]); side('dry_grass_side', 'dry_grass'); side('crystal_grass_side', 'crystal_grass');
    const baked = s => (x, y) => { const b = Math.sin((y + V(x, y, 8, s) * 3) * Math.PI / 4); return (b > .7 ? 1.09 : b < -.7 ? .86 : 1) * (H(x, y, s) > .94 ? .76 : .97 + H(x, y, s + 1) * .06); };
    put('orange_clay', baked(3), [204, 118, 62]); put('red_clay', baked(5), [168, 66, 52]); put('white_clay', baked(7), [222, 204, 186]);
    put('clay', (x, y) => pick(V(x, y, 4, 4) * .8 + H(x, y, 1) * .2, [.9, .96, 1, 1.05]), [142, 150, 176]);
    put('mud', (x, y) => { const v = V(x, y, 4, 9); return v > .78 ? 1.12 : v < .26 ? .8 : .95 + H(x, y, 3) * .1; }, [92, 72, 66]);
    const gem = cells(8, 5); put('crystal', (x, y) => { const c = gem(x, y); return c.edge < .8 ? 1.5 : (.72 + H(c.id, 4) * .55) * (c.dx - c.dy > 1 ? 1.12 : 1); }, [168, 96, 238]);
    for (const n of ['', 'spruce_', 'acacia_', 'crystal_', 'cherry_']) {
      const bark = this.avg(n + 'log'), core = n ? wood.map((v, i) => v * 0.55 + bark[i] * 0.6) : wood;
      D[n + 'log_end'] = this.make((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (d > 7) return this.px(n + 'log', x, y); const r = Math.hypot(x - 7.2, y - 7.8) + H(x, y, 3) * .5; return d > 6 ? dark(core, .72) : r < 1.2 ? dark(core, .6) : (r / 1.35 | 0) % 2 ? dark(core, .84) : (x - y === 5 && r > 3) ? dark(core, .78) : core; });
    }

    // Volcanic, bamboo, autumn and glacier blocks
    D.basalt = this.make((x, y) => tone([66, 64, 74], (x % 4 === 0 ? .78 : x % 4 === 1 ? 1.1 : 1) * (.9 + H(x, y >> 1, 11) * .2)));
    const bt = cells(6, 31); D.basalt_top = this.make((x, y) => { const c = bt(x, y); return tone([78, 76, 86], c.edge < .8 ? .6 : .9 + H(c.id, 12) * .25); });
    D.ash = this.make((x, y) => tone([122, 118, 120], pick(V(x, y, 4, 13) * .6 + H(x, y, 14) * .4, [.8, .9, 1, 1.06, 1.14])));
    const ob = cells(8, 37); D.obsidian = this.make((x, y) => { const c = ob(x, y); return H(x, y, 15) > .96 ? [132, 92, 200] : tone([34, 22, 54], c.edge < .7 ? .7 : (.9 + H(c.id, 16) * .4) * (c.dx + c.dy < -1.5 ? 1.2 : 1)); });
    const mg = cells(7, 41); D.magma = this.make((x, y) => { const c = mg(x, y); return c.edge < .7 ? [255, 196, 70] : c.edge < 1.3 ? [236, 110, 30] : tone([96, 34, 24], .85 + H(c.id, 17) * .35); });
    D.bamboo = this.make((x, y) => y % 6 === 0 ? [74, 122, 40] : tone([118, 176, 64], x % 4 === 1 ? 1.14 : x % 4 === 3 ? .84 : 1));
    D.bamboo_planks = this.make((x, y) => (y & 7) === 7 ? [138, 116, 52] : tone([206, 184, 96], x % 4 === 0 ? .82 : (.96 + H(x, y >> 2, 18) * .08)));
    D.autumn_leaf = this.recolor('leaf', [226, 126, 40]); D.red_autumn_leaf = this.recolor('leaf', [192, 52, 40]);
    D.fallen_leaves = this.make((x, y) => { const q = H(x >> 1, y >> 1, 19); return q > .72 ? [[230, 130, 40], [196, 56, 40], [236, 196, 70]][(q * 100 | 0) % 3] : null; });
    const ice = cells(5, 43); D.packed_ice = this.make((x, y) => { const c = ice(x, y); return tone([150, 188, 236], c.edge < .6 ? 1.18 : .92 + H(c.id, 20) * .14); });
    D.ice = this.make((x, y) => tone([182, 214, 250], (x + y) % 11 === 0 || (x - y + 16) % 13 === 0 ? 1.25 : .96 + H(x, y, 21) * .06));
    // Red ore circuits
    D.red_ore = this.make((x, y) => { const g = H(x >> 1, y >> 1, 24) > .8; return g ? tone([230, 40, 40], H(x, y, 25) > .5 ? 1.2 : .9) : this.px('stone', x, y); });
    { // Tech mod blocks
    const rim = (x, y) => x === 0 || y === 0 || x === 15 || y === 15, plate = (c, k = 1) => (x, y) => tone(c, (rim(x, y) ? .68 : x === 1 || y === 1 ? 1.14 : .94 + H(x, y, 31) * .1) * k);
    for (const [n, c, s] of [['copper_ore', [222, 126, 74], 92], ['tin_ore', [210, 214, 224], 93], ['bauxite_ore', [196, 110, 80], 94], ['lithium_ore', [246, 130, 214], 95]]) D[n] = this.make((x, y) => { const h = H(x >> 1, y >> 1, s); return h > .78 ? tone(c, .78 + H(x, y, s + 9) * .4) : h > .72 ? tone(this.px('stone', x, y), .7) : this.px('stone', x, y); });
    for (const [n, c] of [['copper_block', [214, 122, 76]], ['bronze_block', [198, 142, 70]], ['steel_block', [150, 160, 176]]]) D[n] = this.make(plate(c));
    D.steel_beam = this.make((x, y) => tone([140, 150, 166], x < 3 || x > 12 ? .78 : x === 3 || x === 12 ? 1.15 : .95 + (y % 4 === 0) * .08));
    D.steel_beam_end = this.make((x, y) => (y < 3 || y > 12 || (x > 5 && x < 10)) ? tone([150, 160, 176], rim(x, y) ? .7 : 1) : [60, 64, 74]);
    for (const [c, k] of [['gray', [128, 130, 136]], ['white', [222, 224, 226]], ['yellow', [232, 190, 60]], ['blue', [60, 96, 180]]]) D['concrete_' + c] = this.make((x, y) => tone(k, .95 + H(x, y, 41) * .08));
    D.industrial_glass = this.make((x, y) => rim(x, y) || x === 8 || y === 8 ? [120, 128, 142] : this.px('glass', x, y));
    D.panel_lamp = this.make((x, y) => rim(x, y) ? [150, 156, 168] : x % 5 === 0 || y % 5 === 0 ? [220, 232, 240] : [255, 252, 236]);
    D.cable = this.make((x, y) => tone([214, 122, 76], (x + y) % 4 === 0 ? .7 : 1));
    D.machine_top = this.make((x, y) => (x === 2 || x === 13) && (y === 2 || y === 13) ? [210, 214, 224] : plate([122, 130, 146])(x, y));
    const mside = (f, c = [110, 118, 134]) => this.make((x, y) => f(x, y) || plate(c)(x, y)), ring = (x, y, a, b) => { const d = Math.hypot(x - 7.5, y - 7.5); return d >= a && d < b; };
    D.generator_side = mside((x, y) => y > 3 && y < 12 && x > 2 && x < 13 && y % 2 === 0 ? [50, 52, 60] : null); D.generator_front = mside((x, y) => x > 3 && x < 12 && y > 7 && y < 13 ? (y > 10 ? [240, 140, 50] : [40, 36, 44]) : null);
    D.grinder_side = mside((x, y) => y === 7 || y === 8 ? [230, 190, 60] : null); D.grinder_front = mside((x, y) => ring(x, y, 3, 5.5) ? ((Math.atan2(y - 7.5, x - 7.5) * 4 / Math.PI + 8 | 0) % 2 ? [190, 196, 206] : [80, 86, 96]) : ring(x, y, 0, 3) ? [50, 54, 60] : null);
    D.efurnace_side = mside((x, y) => x === 7 || x === 8 ? [214, 122, 76] : null); D.efurnace_front = mside((x, y) => x > 3 && x < 12 && y > 3 && y < 12 ? (rim(x - 3, y - 3) ? [60, 60, 70] : [250, 150 + y * 6, 60]) : null);
    const bolt = [[9, 2], [8, 3], [8, 4], [7, 5], [7, 6], [6, 7], [7, 7], [8, 7], [9, 7], [8, 8], [8, 9], [7, 10], [7, 11], [6, 12]];
    D.charger_side = mside((x, y) => y === 7 || y === 8 ? [90, 200, 240] : null); D.charger_front = mside((x, y) => bolt.some(([a, b]) => a === x && b === y) ? [250, 220, 70] : null, [70, 78, 96]);
    D.solar_top = this.make((x, y) => rim(x, y) ? [170, 176, 188] : x % 5 === 0 || y % 5 === 0 ? [120, 140, 180] : [30 + y * 2, 52 + y * 2, 110 + y * 3]);
    D.turbine_side = mside((x, y) => { const a = Math.atan2(y - 7.5, x - 7.5), d = Math.hypot(x - 7.5, y - 7.5); return d < 6.5 && (a * 3 / Math.PI + 6 | 0) % 2 === 0 && d > 1.2 ? [236, 238, 242] : d <= 1.2 ? [60, 64, 74] : null; });
    D.battery_side = mside((x, y) => x > 4 && x < 11 && y > 2 && y < 14 ? (rim(x - 4, y - 2) ? [40, 42, 50] : y > 6 ? [80, 220, 110] : [40, 60, 48]) : null, [70, 74, 86]);
    D.battery_top = mside((x, y) => (ring(x - 3.5, y, 0, 1.8) ? [220, 70, 60] : ring(x + 3.5, y, 0, 1.8) ? [60, 60, 70] : null), [70, 74, 86]);
    D.belt_top = this.make((x, y) => y % 4 === 0 ? [92, 92, 100] : [44, 44, 50]); D.belt_side = this.make(plate([120, 126, 140]));
    D.pipe = this.make((x, y) => tone([198, 142, 70], y === 0 || y === 15 ? .7 : y < 4 ? 1.15 : 1)); D.extractor = this.make((x, y) => tone([230, 120, 40], (x + y) % 5 === 0 ? .8 : 1));
    D.mill_side = mside((x, y) => x === 4 || x === 11 ? [214, 122, 76] : null); D.mill_front = mside((x, y) => ring(x, y, 2, 6) ? (ring(x, y, 3, 4) || ring(x, y, 5, 6) ? [226, 128, 78] : [60, 64, 74]) : null);
    D.press_side = mside((x, y) => y === 3 || y === 12 ? [60, 64, 74] : null); D.press_front = mside((x, y) => x > 2 && x < 13 && (y === 3 || y === 4) ? [170, 176, 190] : x > 6 && x < 9 && y > 4 && y < 9 ? [120, 126, 140] : x > 2 && x < 13 && y === 12 ? [80, 84, 96] : null);
    D.assembler_side = mside((x, y) => (x === 7 || x === 8) && y > 2 && y < 13 ? [250, 206, 74] : null, [96, 104, 124]); D.assembler_front = mside((x, y) => x > 2 && x < 13 && y > 2 && y < 13 ? ((x - 3) % 4 === 3 || (y - 3) % 4 === 3 ? [40, 44, 54] : [70, 150, 110]) : null, [96, 104, 124]);
    D.arm_side = this.make((x, y) => tone([246, 160, 40], y % 4 === 0 ? .78 : 1)); D.arm_top = this.make(plate([90, 96, 110]));
    D.sorter = this.make((x, y) => tone([150, 90, 210], (x + y) % 5 === 0 ? .8 : 1));
    D.counter_side = mside((x, y) => x > 3 && x < 12 && y > 4 && y < 11 ? (x > 4 && x < 11 && y > 5 && y < 10 ? ((x + y) % 3 ? [70, 230, 110] : [30, 60, 40]) : [30, 34, 40]) : null); D.counter_top = mside((x, y) => ring(x, y, 0, 2.5) ? [220, 70, 60] : null);
    D.big_battery_side = mside((x, y) => x > 2 && x < 13 && y > 1 && y < 15 ? (rim(x - 2, y - 1) ? [40, 42, 50] : y > 4 ? [80, 200, 240] : [40, 60, 70]) : null, [60, 64, 78]);
    D.sell_box_side = this.make((x, y) => { const c = this.px('wood', x, y); return ring(x, y, 0, 3.2) ? (ring(x, y, 2.2, 3.2) ? [200, 150, 40] : [250, 206, 74]) : rim(x, y) || x === y || x === 15 - y ? tone(c, .62) : c; });
    D.sell_box_top = this.make((x, y) => { const c = this.px('wood', x, y); return rim(x, y) || y % 5 === 0 ? tone(c, .62) : c; });
    D.market_side = mside((x, y) => y === 3 || y === 12 ? [250, 206, 74] : null); D.market_front = mside((x, y) => x > 1 && x < 14 && y > 1 && y < 11 ? (Math.abs(y - (9 - Math.round(x * .45 + Math.sin(x) * 1.2))) < 1 ? [90, 240, 120] : [20, 40, 36]) : y === 13 && x > 3 && x < 12 ? [250, 206, 74] : null);
    }
    D.checkpoint = this.make((x, y) => { const e = x === 0 || y === 0 || x === 15 || y === 15, f = x >= 5 && x <= 6 && y >= 3 && y <= 12 || x >= 7 && x <= 11 && y >= 3 && y <= 6; return e ? [30, 120, 110] : f ? [250, 250, 235] : [60, 215 + (x + y) % 3 * 10, 190]; });
    D.locked_door = this.make((x, y) => { const hole = (x === 7 || x === 8) && y >= 6 && y <= 7 || x >= 6 && x <= 9 && y === 8 || (x === 7 || x === 8) && y >= 9 && y <= 11; if (hole) return [20, 18, 24]; const rim = x === 0 || y === 0 || x === 15 || y === 15, rivet = (x === 2 || x === 13) && (y === 2 || y === 13); return rivet ? [230, 200, 90] : tone(rim ? [110, 108, 120] : [170, 168, 180], 1 - (y % 5 === 0) * .12); });
    D.finish = this.make((x, y) => x === 0 || y === 0 || x === 15 || y === 15 ? [240, 190, 60] : (x >> 2 ^ y >> 2) & 1 ? [30, 28, 40] : [245, 245, 250]);
    D.signal_block = this.make((x, y) => tone([200, 30, 30], x % 5 === 0 || y % 5 === 0 ? .7 : (H(x, y, 26) > .85 ? 1.25 : 1)));
    D.signal_torch = this.make((x, y) => y < 3 ? [255, 90, 70] : y < 5 ? [210, 30, 30] : y % 4 ? [130, 88, 52] : [104, 68, 40]);
    D.signal_torch_off = this.make((x, y) => y < 5 ? [90, 30, 30] : y % 4 ? [130, 88, 52] : [104, 68, 40]);
    for (const [n, c] of [['repeater', [120, 30, 30]], ['repeater_on', [255, 70, 60]]]) D[n] = this.make((x, y) => (x === 7 || x === 8) && y > 1 && y < 14 ? c : tone(this.px('stone', x, y), 1.08));
    D.piston_side = this.make((x, y) => y < 4 ? tone(this.px('wood', x, y), 1) : tone(this.px('cobblestone', x, y), (x === 7 || x === 8) && y > 5 ? .8 : 1));
    D.sticky_side = this.make((x, y) => y < 4 ? (H(x, y, 27) > .4 ? [110, 190, 80] : [80, 150, 60]) : this.px('piston_side', x, y));
    D.piston_top = this.make((x, y) => Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) < 3 ? [190, 194, 206] : this.px('wood', x, y));
    D.note_block = this.make((x, y) => [[6, 4], [6, 5], [6, 6], [6, 7], [6, 8], [7, 4], [8, 4], [9, 4], [9, 5], [9, 6], [9, 7], [9, 8], [5, 9], [6, 9], [8, 9], [9, 9]].some(([a, b]) => a === x && b === y) ? [40, 30, 30] : tone(this.px('wood', x, y), .82));

    // Fire and explosives
    D.tnt_side = this.make((x, y) => y > 4 && y < 11 ? (y === 5 || y === 10 ? [200, 196, 186] : (x > 2 && x < 13 && (x % 4 !== 2) && y > 6 && y < 9) ? [40, 34, 40] : [236, 232, 222]) : tone([204, 52, 42], x % 4 === 3 ? .7 : 1));
    D.tnt_top = this.make((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 1.6 ? [60, 56, 60] : d < 2.6 ? [170, 160, 150] : tone([204, 52, 42], d > 6.5 ? .72 : 1); });
    D.tnt_bottom = this.make((x, y) => tone([180, 44, 38], .9 + H(x, y, 22) * .1));
    D.tnt_lit = this.make((x, y) => tone(this.px('tnt_side', x, y), 1.45));
    D.fire = this.make((x, y) => { const up = 15 - y, h = 5 + H(x, 1, 23) * 10, k = up / h; return up > h ? null : k > .7 ? [214, 70, 24] : k > .35 ? [255, 160, 40] : [255, 236, 150]; });

    // Blocks
    D.ladder = this.make((x, y) => [2, 3, 12, 13].includes(x) ? (x === 2 || x === 12 ? wood : dark(wood)) : x > 3 && x < 12 && y % 4 >= 2 ? (y % 4 === 2 ? wood : dark(wood)) : null);
    D.trapdoor = this.make((x, y) => x < 2 || y < 2 || x > 13 || y > 13 ? dark(wood) : ((x > 3 && x < 7) || (x > 8 && x < 12)) && ((y > 3 && y < 7) || (y > 8 && y < 12)) ? null : this.px('wood', x, y));
    D.signal_wire = this.make((x, y) => { const v = 150 + (x * 7 + y * 13) % 5 * 10; return [v, v * 0.94, v]; });
    D.sandstone = this.make((x, y) => { const s = this.avg('sand'); return y === 0 || y === 11 ? tone(s, 1.1) : y === 3 || y === 15 ? dark(s, .74) : y === 4 ? tone(s, 1.08) : y > 11 ? tone(s, .9 + H(x >> 1, y, 2) * .12) : y > 4 && y < 10 && (x + (y >> 1) * 3) % 8 === 0 ? dark(s, .84) : tone(s, .95 + H(x >> 1, y, 4) * .1); });
    D.kelp = this.make((x, y) => { const s = 7 + (y >> 2) % 2, q = y % 4; return x === s || x === s + 1 ? [60, 110, 40] : (q === 1 || q === 2) && x >= s - 4 && x < s ? [90, 150, 55] : (q === 3 || q === 0) && x >= s + 2 && x < s + 6 ? [90, 150, 55] : null; });
    const cap = []; for (let y = 5; y < 9; y++) cap.push(...rect(8 - (y - 3), y, (y - 3) * 2, 1));
    D.mushroom = this.dots([[rect(7, 9, 2, 7), [225, 215, 200]], [cap, [200, 45, 60]], [[[7, 5], [8, 5], [6, 6], [5, 7]], [232, 88, 96]], [[[4, 8], [5, 8], [7, 8], [8, 8], [10, 8], [11, 8]], [150, 28, 48]], [[[9, 6], [6, 7], [10, 7]], [250, 244, 238]], [[[8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [8, 15]], [190, 178, 164]]]);
    for (const [n, c] of [['yellow', [245, 210, 50]], ['blue', [80, 130, 240]], ['purple', [170, 90, 230]]])
      D['flower_' + n] = this.dots([[[...rect(7, 7, 1, 9), [5, 11], [6, 10], [9, 12], [8, 13], [6, 12]], [60, 140, 50]], [[[7, 2], [6, 3], [7, 3], [8, 3], [5, 4], [6, 4], [8, 4], [9, 4], [6, 5], [7, 5], [8, 5], [7, 6]], c], [[[7, 4]], n === 'yellow' ? [200, 120, 40] : [250, 230, 120]]]);
    for (const [n, c] of [['red', [220, 70, 90]], ['yellow', [235, 200, 70]], ['purple', [160, 80, 220]]])
      D['coral_' + n] = this.dots([[[...rect(7, 6, 2, 10), ...line(5, i => [6 - i, 9 - i]), ...line(5, i => [9 + i, 10 - i]), ...line(5, i => [5 - (i >> 1), 12 - i]), ...line(5, i => [10 + (i >> 1), 13 - i])], c], [[[2, 5], [13, 6], [3, 8], [12, 9], [7, 5], [8, 5]], c.map(v => v * 1.25)]]);
    D.dead_bush = this.dots([[[...rect(7, 10, 1, 6), ...line(6, i => [6 - i, 10 - i]), ...line(6, i => [8 + i, 10 - i]), ...line(6, i => [4 - (i >> 1), 12 - i]), ...line(6, i => [10 + (i >> 1), 12 - i])], [120, 85, 50]]]);
    D.cactus = this.dots([[[[1, 2], [5, 6], [10, 3], [14, 9], [6, 12], [1, 13], [10, 14]], [235, 230, 190]]], (x, y) => tone([80, 150, 60], [.62, .95, 1.16, 1][x & 3] * (.95 + H(x, y, 2) * .1)));
    D.lily_pad = this.make((x, y) => Math.hypot(x - 7.5, y - 7.5) > 7.2 || (x >= 8 && Math.abs(y - 7.5) < 1.2) ? null : (y === 8 && x < 8) || (x === 7 - (7 - y >> 1) && y < 8) ? [42, 90, 36] : [70, 150, 60]);
    D.pink_petals = this.dots([[[[2, 2], [6, 4], [11, 2], [13, 7], [4, 9], [9, 10], [2, 13], [12, 13], [7, 14]].flatMap(([x, y]) => [[x, y], [x + 1, y], [x, (y + 1) % 16]]), [250, 170, 200]], [[[3, 3], [7, 5], [12, 3], [14, 8], [5, 10], [10, 11], [3, 14], [13, 14]], [230, 130, 175]]]);
    D.lantern = this.make((x, y) => x > 5 && x < 10 && y > 5 && y < 10 ? [255, 250, 220] : x > 2 && x < 13 && y > 2 && y < 13 ? [255, 190, 90] : [50, 45, 60]);
    D.torch = this.make((x, y) => y < 3 ? [255, 226, 120] : y < 5 ? [255, 150, 50] : y % 4 ? [130, 88, 52] : [104, 68, 40]);
    const spines = [[150, 50, 50], [60, 80, 160], [60, 130, 70], [140, 100, 170], [200, 170, 70]];
    D.bookshelf = this.make((x, y) => { const r = y > 1 && y < 7 ? 2 : y > 8 && y < 14 ? 9 : 0; if (!r || !x || x > 14) return this.px('wood', x, y); const k = x + r * 3; return k % 3 === 2 ? [58, 38, 24] : spines[(k / 3 | 0) % 5].map(v => v * (y === r ? 1.15 : k % 3 ? 0.85 : 1)); });
    for (let s = 0; s < 5; s++) { // break stages: cracks grow from the middle
      const r = rng(7), set = new Set();
      for (let b = 0; b < 7; b++) { let x = 8, y = 8, a = b / 7 * 6.28; for (let i = 0; i < 2 + s * 2.2; i++) { set.add((y & 15) * 16 + (x & 15)); a += (r() - 0.5) * 1.3; x = Math.round(x + Math.cos(a)); y = Math.round(y + Math.sin(a)); } for (let i = 2 + s * 2.2 | 0; i < 12; i++) r(); }
      D['crack' + s] = this.make((x, y) => set.has(y * 16 + x) ? [12, 8, 20, 170] : null);
    }

    // Furnace, chest, metal blocks and fields
    const inner = (x, y, m) => x >= m && y >= m && x < 16 - m && y < 16 - m, stone = (x, y, k = 1) => tone(this.px('cobblestone', x, y), k), W2 = this.avg('wood');
    D.furnace_side = this.make((x, y) => inner(x, y, 1) ? stone(x, y) : stone(x, y, x + y < 15 ? 1.12 : .66));
    D.furnace_top = this.make((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return !inner(x, y, 1) ? stone(x, y, .7) : d < 3 ? [44, 40, 50] : d < 4.2 ? [92, 90, 102] : stone(x, y); });
    for (const lit of [0, 1]) D[lit ? 'furnace_lit' : 'furnace_front'] = this.make((x, y) => {
      const arch = x > 2 && x < 13 && y > 7 && y < 14 && !(y === 8 && (x === 3 || x === 12)), slot = x > 4 && x < 11 && (y === 3 || y === 5);
      if (slot) return lit ? [255, 190, 90] : [40, 36, 46]; if (!arch) return y === 14 && x > 2 && x < 13 ? [150, 150, 160] : this.px('furnace_side', x, y);
      const f = 14 - y - (H(x, 3, 5) * 4 | 0); return lit && f < 3 ? f < 1 ? [255, 238, 150] : f < 2 ? [255, 176, 60] : [232, 92, 40] : y > 12 ? [64, 52, 56] : [30, 26, 36];
    });
    const plank = (x, y, k) => tone(this.px('wood', x, y), k * .82), rim = (x, y) => x === 1 || x === 14 || y === 2 || y === 15;
    D.chest_side = this.make((x, y) => rim(x, y) || x < 1 || x > 14 || y < 2 ? dark(W2, .48) : y === 7 ? dark(W2, .34) : plank(x, y, y < 7 ? 1.08 : 1));
    D.chest_front = this.make((x, y) => x > 6 && x < 9 && y > 5 && y < 10 ? (y === 8 ? [70, 74, 92] : x === 7 ? [226, 230, 240] : [164, 170, 188]) : this.px('chest_side', x, y));
    D.chest_top = this.make((x, y) => x < 2 || y < 2 || x > 13 || y > 13 ? dark(W2, .48) : plank(x, y, 1.08));
    for (const [n, c] of [['iron', [214, 218, 228]], ['gold', [248, 204, 72]], ['diamond', [104, 224, 222]]]) D[n + '_block'] = this.make((x, y) => { const d = Math.min(x, y, 15 - x, 15 - y); return tone(c, d === 0 ? (x + y < 15 ? 1.16 : .68) : d === 1 ? (x + y < 15 ? .9 : 1.08) : (x + y) % 9 < 2 ? 1.16 : d === 2 && (x === y || x === 15 - y) ? .7 : 1); });
    for (const [n, k] of [['farmland', .82], ['farmland_wet', .5]]) D[n] = this.make((x, y) => tone(this.px('dirt', x, y), k * [1.12, 1, .72, .9][y & 3]));
    for (let s = 0; s < 4; s++) {
      const stem = [[92, 176, 62], [104, 180, 60], [150, 176, 62], [214, 176, 72]][s], top = [4, 7, 10, 12][s];
      D['wheat' + s] = this.make((x, y) => { const c = x >> 1, lean = H(c, 2, 9) > .5 ? 1 : 0, h = top - (H(c, 1, 4) * 3 | 0), up = 15 - y; if (s === 3) { const q = x & 3, H4 = top - (H(x >> 2, 1, 4) * 4 | 0), e = up - H4 + 6; if (up > H4 + 1 || q === 3) return null; if (e < 0) return q === 1 ? tone(stem, .72 + up * .03) : null; if (e > 6) return q === 1 ? [250, 226, 140] : null; return q === 1 ? [214, 160, 58] : (e + (q >> 1)) % 2 ? [250, 214, 108] : null; } if (up > h) return null; return (x & 1) === (up > h / 2 ? lean : 0) ? tone(stem, .8 + up * .03) : null; });
      D['carrot' + s] = this.make((x, y) => { const up = 15 - y, h = [3, 5, 7, 8][s], c = x % 5; if (s === 3 && up < 2 && (c === 2 || c === 1)) return [238, 132, 44]; return up <= h && (c === 2 || (up > 1 && (c === 1 || c === 3) && (up + c) % 2 && up > h - 5)) ? tone([70, 164, 58], .75 + up * .06) : null; });
    }

    // Item icons
    D.door = this.make((x, y) => x < 4 || x > 11 ? null : this.px(y < 8 ? 'door_top' : 'door_bottom', (x - 4) * 2, y * 2 % 16));
    D.wire_icon = this.make((x, y) => (Math.abs(x - 7.5) < 1.5 && y > 1 && y < 14) || (Math.abs(y - 7.5) < 1.5 && x > 1 && x < 14) ? this.px('signal_wire', x, y) : null);
    const shaft = (n, x0 = 2, y0 = 13) => [[line(n, i => [x0 + i, y0 - i]), [150, 100, 58]], [line(n, i => [x0 + 1 + i, y0 - i]), [104, 66, 38]]];
    const outline = d => { const src = d.slice(), solid = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && src[(y * 16 + x) * 4 + 3]; return this.make((x, y) => solid(x, y) ? Array.from(src.slice((y * 16 + x) * 4, (y * 16 + x) * 4 + 4)) : solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1) ? [48, 28, 26] : null); };
    const tool = (...l) => outline(this.dots(l)), hi = [214, 166, 104], lo = [168, 118, 70];
    D.stick = tool(...shaft(9, 3, 12));
    D.wood_pickaxe = tool(...shaft(10), [[[5, 2], [6, 2], [7, 2], [8, 2], [9, 3], [10, 3], [11, 4], [12, 5], [12, 6], [13, 7], [13, 8], [13, 9], [13, 10]], hi], [[[6, 3], [7, 3], [8, 3], [9, 4], [10, 4], [10, 5], [11, 5], [11, 6], [12, 7], [12, 8], [12, 9]], lo]);
    D.wood_axe = tool(...shaft(11), [[...rect(7, 2, 4, 1), ...rect(6, 3, 6, 1), ...rect(5, 4, 6, 1)], hi], [[...rect(5, 5, 6, 1), ...rect(6, 6, 4, 1), [6, 7], [7, 7]], lo]);
    D.wood_shovel = tool(...shaft(9), [[...rect(11, 1, 3, 1), ...rect(10, 2, 4, 1), ...rect(9, 3, 4, 1)], hi], [[...rect(9, 4, 5, 1), ...rect(9, 5, 4, 1), [13, 3], [10, 6], [11, 6]], lo]);
    D.wood_sword = tool([[[2, 13], [3, 12], [4, 11]], [104, 66, 38]], [line(9, i => [6 + i, 9 - i]), hi], [line(8, i => [6 + i, 10 - i]), lo], [line(8, i => [5 + i, 9 - i]), [234, 194, 136]], [[[3, 8], [4, 9], [5, 10], [6, 11], [7, 12]], [120, 76, 44]]);
    D.wood_hoe = tool(...shaft(11), [[...rect(6, 2, 7, 1)], hi], [[...rect(5, 3, 7, 1), [5, 4], [6, 4]], lo]);
    // The same four tools in better materials: only the head changes colour
    for (const [n, a, b] of [['stone', [176, 176, 186], [122, 122, 134]], ['iron', [236, 239, 246], [168, 176, 194]], ['diamond', [140, 242, 236], [52, 170, 188]], ['bronze', [226, 164, 92], [150, 98, 48]], ['steel', [206, 214, 226], [116, 126, 144]]]) for (const t of ['pickaxe', 'axe', 'shovel', 'hoe', 'sword'])
      D[n + '_' + t] = this.make((x, y) => { const c = this.px('wood_' + t, x, y), is = k => c[3] && c[0] === k[0] && c[1] === k[1] && c[2] === k[2]; return !c[3] ? null : is(hi) ? a : is(lo) ? b : c; });
    const art = (ox, oy, rows, pal) => outline(this.make((x, y) => pal[rows[y - oy]?.[x - ox]] || null));
    D.coal = art(4, 4, ['..kkkk..', '.kkgkkk.', 'kkggkkkk', 'kkkkkkgk', 'kkkkkggk', '.kkkkkk.', '..kkkk..'], { k: [58, 56, 70], g: [112, 110, 130] });
    for (const [n, c] of [['iron', [218, 222, 232]], ['gold', [250, 206, 74]], ['copper', [226, 128, 78]], ['tin', [198, 204, 214]], ['aluminium', [206, 222, 242]], ['bronze', [206, 146, 72]], ['steel', [146, 156, 174]]]) D[n + '_ingot'] = art(2, 5, ['....aaaaaaa', '...abbbbbbc', '..aaaaaaacc', '..bbbbbbbcc', '.bbbbbbbbc.', '.ddddddddd.'], { a: tone(c, 1.3), b: c, c: tone(c, .72), d: tone(c, .6) });
    D.diamond = art(4, 4, ['..aaaa..', '.awbbba.', 'awwbbbbc', 'cbbbbbcc', '.cbbbcc.', '..cbcc..', '...cc...'], { w: [240, 255, 255], a: [176, 248, 244], b: [104, 226, 224], c: [48, 160, 180] });
    D.wheat_seeds = art(4, 5, ['a..b..a.', 'b.a...b.', '...b.a..', '.a...b.a', '.b.a...b', '...b....'], { a: [168, 206, 88], b: [112, 146, 50] });
    D.wheat = art(3, 2, ['......yo.y', '.....yoyyo', '....yoyoy.', '...yoyoyo.', '...sogoy..', '..sgsoy...', '.gsgs.....', 'gsgs......', 'sg.g......', 'g.........'], { y: [250, 214, 110], o: [212, 160, 58], s: [186, 160, 74], g: [140, 124, 54] });
    D.bread = art(2, 5, ['...aaaaaaa..', '.aabaabaaba.', 'aabaabaabaac', 'abbbbbbbbbcc', 'cbbbbbbbbcc.', '.cccccccc...'], { a: [226, 164, 84], b: [190, 124, 54], c: [140, 86, 38] });
    D.carrot = art(3, 2, ['......g.g.', '.......gg.', '....oogg.g', '...oaoog..', '...aaoo...', '..oaoo....', '..aoc.....', '.aoc......', '.oc.......', 'c.........'], { g: [84, 176, 66], o: [240, 136, 44], a: [255, 178, 90], c: [196, 92, 24] });
    const fish = c => art(1, 4, ['....bbbbb...b', '..bbaaaabb.bb', '.bkaaaaaaabb.', 'baaawwwaaab..', '.bawwwwaabbb.', '..bbbbbb...bb', '....bb......b'], { a: c, b: tone(c, .7), w: tone(c, 1.35), k: [24, 22, 34] });
    D.raw_fish = fish([112, 154, 186]); D.cooked_fish = fish([206, 138, 74]);
    D.egg = art(5, 3, ['..ww..', '.wwee.', 'wweeee', 'weeeee', 'eeeees', 'eeeess', '.eess.'], { w: [255, 252, 244], e: [240, 224, 200], s: [206, 184, 156] });
    D.fried_egg = art(2, 4, ['...www.....', '.wwwwwww...', 'wwwyyywwww.', 'wwyoyyywwww', '.wwyyyywww.', '..swyywwws.', '....ssss...'], { w: [252, 250, 244], y: [250, 196, 54], o: [255, 232, 140], s: [214, 206, 196] });
    D.golden_apple = this.make((x, y) => { const c = this.px('apple', x, y); return !c[3] ? null : c[0] > c[1] * 1.6 ? [Math.min(255, 110 + c[0] * .8), 70 + c[0] * .66, 40] : c; });
    const pail = f => art(3, 3, ['.h......h.', 'h.hhhhhh.h', 'aaaaaaaaab', f ? 'affffffffb' : 'akkkkkkkkb', '.acccccbb.', '.acccccbb.', '.acccccbb.', '..accccb..', '..bbbbbb..'], { h: [150, 156, 172], a: [240, 243, 248], c: [206, 211, 222], b: [138, 146, 164], k: [70, 72, 88], f });
    D.bucket = pail(null); D.water_bucket = pail([86, 142, 240]); D.milk_bucket = pail([250, 248, 240]);
    D.shears = art(2, 2, ['.a........a', '.aa......aa', '..aa....aa.', '...ab..ba..', '....abba...', '.....kb....', '....r..r...', '..rrr..rrr.', '.r..r..r..r', '.r..r..r..r', '..rr....rr.'], { a: [234, 238, 246], b: [164, 172, 190], k: [80, 84, 100], r: [206, 66, 74] });
    D.fishing_rod = tool(...shaft(11, 1, 13), [[[12, 3], [13, 3], [13, 4], [13, 5], [13, 6], [13, 7], [13, 8], [13, 9]], [226, 228, 238]], [[[13, 10], [12, 11], [13, 11]], [226, 72, 72]], [[[13, 12]], [250, 250, 250]]);
    D.boat = art(1, 5, ['a............a', 'aa..........ac', 'bbaaaaaaaaaabc', '.bbbbbbbbbbbc.', '.cbbcbbbcbbcc.', '..cccccccccc..'], { a: [222, 172, 106], b: [178, 126, 70], c: [122, 80, 44] });
    for (const [n, c] of [['copper', [226, 128, 78]], ['tin', [198, 204, 214]], ['iron', [206, 196, 186]], ['gold', [250, 206, 74]], ['aluminium', [206, 222, 242]]]) D[n + '_dust'] = art(3, 6, ['....aa....', '...abba...', '..abbbba..', '.abbbbbba.', 'abbbbbbbbc', '.cccccccc.'], { a: tone(c, 1.2), b: c, c: tone(c, .7) });
    D.lithium = art(4, 4, ['..aaaa..', '.awbbba.', 'awwbbbbc', 'cbbbbbcc', '.cbbbcc.', '..cbcc..', '...cc...'], { w: [255, 236, 250], a: [252, 170, 232], b: [240, 110, 208], c: [170, 60, 150] });
    D.copper_wire = art(4, 4, ['..aaaa..', '.a....a.', 'a..bb..a', 'a.b..b.a', 'a.b..b.a', 'a..bb..a', '.a....a.', '..aaaa..'], { a: [226, 128, 78], b: [170, 90, 50] });
    D.circuit = art(3, 4, ['gggggggggg', 'gyggyggyyg', 'gyyyygggyg', 'ggggyggggg', 'gbbgyyyygg', 'gbbggggygg', 'ggggyyyygg', 'gggggggggg'], { g: [40, 130, 70], y: [230, 170, 70], b: [30, 30, 36] });
    D.motor = art(4, 4, ['..cccc..', '.cbbbbc.', 'cbbaabbc', 'cbaddabc', 'cbaddabc', 'cbbaabbc', '.cbbbbc.', '..cccc..'], { a: [226, 128, 78], b: [120, 128, 146], c: [70, 76, 90], d: [200, 206, 216] });
    for (const [n, c] of [['copper', [226, 128, 78]], ['steel', [160, 170, 188]], ['aluminium', [210, 224, 240]]]) D[n + '_plate'] = art(3, 3, ['aaaaaaaaab', 'accccccccb', 'acbbbbbbcb', 'acbbbbbbcb', 'acbbbbbbcb', 'acbbbbbbcb', 'accccccccb', 'abbbbbbbbb'].map(r => r.slice(0, 10)), { a: tone(c, 1.25), b: tone(c, .7), c });
    D.flour = art(3, 3, ['...aa.....', '..abba....', '.abbbba...', 'accccccd..', 'acbbbbcd..', 'acbbbbcd..', 'acbbbbcd..', '.dddddd...'], { a: [250, 250, 244], b: [236, 232, 218], c: [214, 190, 140], d: [160, 130, 90] });
    D.processor = art(3, 3, ['.a.a.a.a..', 'bbbbbbbbb.', 'bcccccccb.', 'bcdddddcb.', 'bcdeeedcb.', 'bcdddddcb.', 'bcccccccb.', 'bbbbbbbbb.', '.a.a.a.a..'], { a: [230, 190, 90], b: [40, 44, 52], c: [70, 76, 90], d: [110, 120, 140], e: [120, 220, 250] });
    D.speed_module = art(3, 3, ['aaaaaaaaa.', 'abbbbbbba.', 'ab.c.c.ba.', 'ab..c.cba.', 'ab.c.c.ba.', 'abbbbbbba.', 'aaaaaaaaa.', '.d.d.d.d..'], { a: [60, 64, 80], b: [90, 200, 110], c: [250, 240, 120], d: [230, 190, 90] });
    D.paper = art(3, 2, ['aaaaaaaa..', 'abbbbbba..', 'abccccba..', 'abbbbbba..', 'abccccba..', 'abbbbbba..', 'abcccbba..', 'abbbbbba..', 'abbbbbba..', 'aaaaaaaa..'], { a: [200, 196, 180], b: [250, 248, 238], c: [170, 170, 180] });
    const cover = (c, d, mark) => art(3, 2, ['.aaaaaaaa.', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', 'abbbbbbbcw', '.aaaaaaaaw'].map((r, y) => mark[y] ? [...r].map((ch, x) => mark[y][x] === '#' ? 'm' : ch).join('') : r), { a: tone(c, .6), b: c, c: tone(c, .8), w: [246, 240, 222], m: d });
    D.book = cover([150, 86, 50], [230, 200, 120], [, , '..####', , '..###', , '..####']);
    D.guide_tech = cover([60, 100, 170], [230, 234, 240], [, '...##', '..#..#', '.#.##.#', '..#..#', '...##']);
    D.guide_econ = cover([50, 130, 80], [250, 210, 80], [, '...###', '..#.#.#', '..###', '....#.#', '..###', '....#']);
    D.drill = art(3, 3, ['.......aa.', '......abba', '.....abbba', '..cccbbba.', '.cdddcba..', 'cdddddc...', 'cdddddc...', '.cdddc....', '..ccc.....'], { a: [230, 234, 240], b: [150, 156, 170], c: [150, 110, 20], d: [246, 200, 60] });
    D.key = art(3, 3, ['.aaa......', 'a...a.....', 'a...a.....', 'a...a.....', '.aaab.....', '.....b....', '......b...', '.....b.b..', '......b.b.', '.......b..'], { a: [245, 205, 80], b: [205, 150, 45] });
    D.flint = art(4, 3, ['...aa...', '..abba..', '.abbbba.', 'abbcbbba', 'abcbbbbc', '.bbbbbc.', '..cbcc..', '...cc...'], { a: [150, 150, 164], b: [70, 68, 82], c: [40, 38, 50] });
    D.flint_and_steel = art(2, 2, ['..sss......', '.s...s.....', 's.....s....', 's.....s....', 's.....s....', '.s...saa...', '..sssabba..', '.....abbba.', '.....bbcbb.', '......bcc..'], { s: [214, 218, 230], a: [150, 150, 164], b: [70, 68, 82], c: [40, 38, 50] });
    D.red_dust = art(3, 4, ['..a...a...', '.aba.aba..', '..a..bab..', '...a.aba.a', '..aba.a.ab', '...a...aba', '.a.....a..'], { a: [200, 30, 30], b: [255, 90, 80] });
    const meat = c => art(3, 3, ['...aaaa...', '..abbbba..', '.abbwbbba.', 'abbbbbbbbc', 'abbbbbbbcc', '.cbbbbbcc.', '..cccccw..', '.......ww.', '........ww'], { a: tone(c, 1.2), b: c, c: tone(c, .7), w: [240, 232, 220] });
    D.raw_meat = meat([214, 84, 84]); D.cooked_meat = meat([156, 92, 50]);
    // Food
    const leg = c => art(3, 3, ['....aaa...', '...abbba..', '..abbbbba.', '..abbbbbc.', '...bbbbcc.', '...cbbcc..', '....cww...', '.....ww...', '....w..w..'], { a: tone(c, 1.2), b: c, c: tone(c, .7), w: [240, 232, 220] });
    D.raw_chicken = leg([236, 170, 150]); D.cooked_chicken = leg([200, 130, 60]); D.raw_duck = leg([220, 140, 130]); D.cooked_duck = leg([178, 104, 48]);
    D.raw_mutton = meat([226, 110, 110]); D.cooked_mutton = meat([150, 84, 48]); D.raw_rabbit = meat([230, 150, 140]); D.cooked_rabbit = meat([180, 110, 60]); D.raw_venison = meat([176, 56, 60]); D.cooked_venison = meat([120, 70, 40]);
    const claw = c => art(3, 3, ['.a......a.', 'aa......aa', '.a.bbbb.a.', '..bbbbbb..', '.bbwbbwbb.', '.bbbbbbbb.', '..cbbbbc..', '.c.c..c.c.'], { a: tone(c, .85), b: c, c: tone(c, .7), w: [30, 30, 30] });
    D.raw_crab = claw([228, 110, 80]); D.cooked_crab = claw([238, 86, 50]);
    const spud = (c, d) => art(3, 4, ['...aaaa...', '..abbbba..', '.abbdbbba.', 'abbbbbbdbc', 'abdbbbbbcc', '.cbbbbbcc.', '..cccccc..'], { a: tone(c, 1.15), b: c, c: tone(c, .72), d });
    D.potato = spud([196, 160, 96], [150, 116, 60]); D.baked_potato = spud([214, 160, 72], [250, 230, 150]);
    D.tomato = art(3, 3, ['....gg....', '..g.gg.g..', '..aggga...', '.abbbbbba.', 'abwbbbbbbc', 'abbbbbbbbc', 'abbbbbbbbc', '.cbbbbbbc.', '..cccccc..'], { g: [70, 150, 60], a: [250, 110, 90], b: [220, 50, 40], c: [150, 30, 30], w: [255, 190, 180] });
    const cob = c => art(3, 2, ['....gg....', '...gabg...', '..gabcbg..', '..gbcbag..', '..gabcbg..', '..gbcbag..', '..gabcbg..', '...gbag...', '...g..g...', '..g....g..'], { g: [90, 160, 60], a: tone(c, 1.15), b: c, c: tone(c, .8) });
    D.corn = cob([246, 206, 70]); D.grilled_corn = cob([214, 150, 50]);
    D.pumpkin_seeds = art(4, 5, ['.a...a..', 'aab.aab.', '.b...b..', '...a...a', '..aab.aa', '...b...b'], { a: [240, 226, 180], b: [190, 170, 120] });
    D.berries = art(3, 4, ['....g.....', '...g.g....', '..aa.aa...', '.abbaabb..', '.bbcbbbc..', '..cc.aa...', '....abba..', '....bbbc..', '.....cc...'], { g: [70, 140, 60], a: [236, 80, 90], b: [190, 30, 50], c: [120, 20, 40] });
    const bowl = f => art(2, 4, ['...ffff.....', '.ffgfffgf...', 'afffffgffa..', 'aaaaaaaaaaa.', 'abbbbbbbbba.', '.abbbbbbba..', '..abbbbba...', '...ccccc....'], { a: [150, 100, 56], b: [190, 136, 80], c: [110, 72, 40], f, g: tone(f, 1.3) });
    D.bowl = art(2, 5, ['a.........a.', 'abbbbbbbbba.', '.abbbbbbba..', '..abbbbba...', '...ccccc....'], { a: [150, 100, 56], b: [190, 136, 80], c: [110, 72, 40] });
    D.mushroom_stew = bowl([180, 130, 90]); D.fish_soup = bowl([220, 200, 150]); D.meat_stew = bowl([160, 80, 40]); D.salad = bowl([110, 190, 80]); D.honey_bowl = bowl([250, 190, 50]);
    D.honeycomb = art(3, 3, ['..aaaa....', '.abbbba...', 'abcbbcba..', 'abbbbbbaa.', '.abcbbcbba', '..abbbbbba', '...abcbba.', '....aaaa..'], { a: [200, 140, 30], b: [250, 200, 60], c: [255, 236, 140] });
    D.cookie = art(3, 3, ['...aaaa...', '.aabbbbaa.', '.abcbbbba.', 'abbbbcbbba', 'abbbbbbbba', 'abcbbbbcba', '.abbbbbba.', '.aabbbbaa.', '...aaaa...'], { a: [170, 110, 50], b: [214, 160, 90], c: [80, 46, 24] });
    D.pumpkin_pie = art(2, 4, ['...aaaaaa...', '.aabbbbbbaa.', 'abbbcbbcbbba', 'abbbbbbbbbba', '.cccccccccc.', '..cccccccc..'], { a: [230, 180, 100], b: [230, 130, 40], c: [200, 150, 80] });
    D.cake_icon = art(2, 3, ['..w.w.w.w...', '..r.r.r.r...', 'aaaaaaaaaaa.', 'abbbbbbbbba.', 'accccccccca.', 'abbbbbbbbba.', 'accccccccca.', 'aaaaaaaaaaa.'], { a: [240, 236, 228], b: [250, 250, 246], c: [200, 80, 90], w: [250, 220, 90], r: [240, 60, 60] });
    D.string = art(3, 3, ['.....ww...', '....w..w..', '...w....w.', '..w.....w.', '.w.....w..', 'w.....w...', 'w....w....', '.w..w.....', '..ww......'], { w: [236, 236, 242] });
    D.feather = art(5, 2, ['......aa', '.....abb', '....abba', '...abbba', '...abba.', '..abbba.', '..abba..', '.abba...', '.aba....', 'abb.....', 'ab......', 's.......'], { a: [196, 198, 210], b: [252, 252, 254], s: [150, 130, 110] });
    D.bow = art(2, 2, ['.....wwwwws', '...ww....s.', '..w.....s..', '.w.....s...', '.d....s....', 'd....s.....', 'd...s......', 'w..s.......', 'w.s........', 'ws.........', 's..........'], { w: [150, 98, 50], d: [96, 60, 32], s: [230, 230, 236] });
    D.arrow = art(2, 2, ['.........aa', '........aaa', '.......saa.', '......s....', '.....s.....', '....s......', '...s.......', 'f.s........', 'fsf........', 'sff........', '.f.........'], { a: [200, 204, 214], s: [150, 104, 60], f: [246, 246, 250] });
    const paper = (x, y) => x < 2 || x > 13 || y < 2 || y > 13 ? null : x === 2 || x === 13 || y === 2 || y === 13 ? [170, 146, 100] : null;
    D.map = outline(this.make((x, y) => paper(x, y) || (x > 2 && x < 13 && y > 2 && y < 13 ? tone([232, 220, 180], .96 + H(x, y, 71) * .08) : null)));
    D.filled_map = outline(this.make((x, y) => { const e = paper(x, y); if (e || x < 2 || x > 13 || y < 2 || y > 13) return e; if ((x === 9 || x === 10) && (y === 6 || y === 7) || (x === 8 || x === 11) && (y === 5 || y === 8)) return [210, 40, 40]; const l = Math.sin(x * .7) + Math.cos(y * .6) + H(x, y, 72) * .6; return l > .9 ? [112, 164, 80] : l > .3 ? [214, 200, 150] : [82, 132, 206]; }));
    D.enchant_top = this.make((x, y) => { const r = x > 3 && x < 12 && y > 4 && y < 11; return r ? (x === 7 || x === 8 ? [150, 100, 60] : [240, 230, 200]) : (x + y) % 5 === 0 && (x < 2 || y < 2 || x > 13 || y > 13) ? [250, 206, 74] : tone([160, 34, 44], .9 + H(x, y, 73) * .15); });
    D.enchant_side = this.make((x, y) => y < 4 ? (y === 3 ? [110, 20, 30] : tone([160, 34, 44], .9 + H(x, y, 74) * .15)) : (H(x, y, 75) > .93 ? [180, 120, 255] : tone([40, 26, 62], .85 + H(x, y, 76) * .25)));
    D.grave_side = this.make((x, y) => { const c = this.px('stone', x, y); return (x === 7 || x === 8) && y > 2 && y < 13 || (y === 6 || y === 7) && x > 4 && x < 11 ? tone(c, .45) : y < 2 ? tone(c, 1.12) : c; });
    D.grave_top = this.make((x, y) => { const c = this.px('stone', x, y); return H(x, y, 77) > .8 ? [86, 120, 60] : tone(c, 1.05); });
    D.leather = art(4, 4, ['.aaaaaa.', 'abbbbbba', 'abbcbbba', 'abbbbcba', 'abcbbbba', 'abbbbbba', '.abbbba.', '..aaaa..'], { a: [110, 62, 32], b: [160, 98, 54], c: [130, 78, 42] });
    const PIECE = [['.aaaaaa.', 'abbbbbba', 'abaaaaba', 'ab....ba', 'ab....ba', 'aa....aa'], ['aa....aa', 'abb..bba', 'abbbbbba', '.abbbba.', '.abcbba.', '.abbbba.', '.abbbba.', '.aaaaaa.'], ['aaaaaaaa', 'abbbbbba', 'abb..bba', 'abb..bba', 'abb..bba', 'abb..bba', 'aaa..aaa'], ['.aa..aa.', '.ab..ba.', '.ab..ba.', 'aab..baa', 'abb..bba', 'aaa..aaa']];
    for (const [mat, c] of [['leather', [160, 98, 54]], ['iron', [214, 216, 222]], ['bronze', [210, 140, 66]], ['steel', [128, 140, 156]], ['diamond', [96, 226, 226]]])
      ARMOR_PARTS.forEach(([part], i) => { D[mat + '_' + part] = art(4, [5, 4, 4, 5][i], PIECE[i], { a: c.map(v => v * .62), b: c, c: c.map(v => Math.min(255, v * 1.25)) }); });
    D.bed_top = this.make((x, y) => y < 5 ? tone([244, 244, 240], .95 + H(x, y, 81) * .06 - (y === 4 ? .15 : 0)) : tone([196, 44, 56], .9 + H(x, y, 82) * .1 - (y === 5 ? .2 : 0) - ((x + y) % 6 === 0 ? .06 : 0)));
    D.bed_side = this.make((x, y) => y < 11 ? tone([196, 44, 56], .88 + H(x, y, 83) * .1 - (y === 10 ? .2 : 0)) : tone(this.px('wood', x, y), x < 3 || x > 12 ? .8 : .55));
    D.bed_icon = art(2, 5, ['ww..........', 'wwrrrrrrrrrr', 'wwrrrrrrrrrr', 'bbbbbbbbbbbb', 'bb........bb', 'bb........bb'], { w: [244, 244, 240], r: [196, 44, 56], b: [150, 98, 50] });
    D.cake_top = this.make((x, y) => tone([250, 248, 240], .95 + H(x, y, 61) * .08 - ((x + y * 3) % 7 === 0 ? .12 : 0)));
    D.cake_side = this.make((x, y) => y < 3 ? tone([250, 248, 240], 1) : y === 3 || y === 5 ? [230, 80, 96] : y >= 14 ? [170, 110, 60] : tone([214, 160, 100], .95 + H(x, y, 62) * .1));
    D.cake_bottom = this.make((x, y) => tone([170, 110, 60], .95 + H(x, y, 63) * .1));
    D.pumpkin_side = this.make((x, y) => tone([232, 130, 30], (x % 4 === 0 ? .78 : 1) * (.95 + H(x, y, 64) * .08)));
    D.pumpkin_top = this.make((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 1.6 ? [110, 140, 50] : tone([232, 130, 30], (Math.atan2(y - 7.5, x - 7.5) * 8 / Math.PI + 16 | 0) % 2 ? .82 : 1); });
    const hive = drip => this.make((x, y) => { const w = this.px('wood', x, y); if (drip && ((x === 4 && y < 9) || (x === 11 && y < 6) || (y === 12 && x > 5 && x < 10))) return [250, 190, 40]; return y === 12 && x > 5 && x < 10 ? [40, 30, 20] : y % 4 === 3 ? tone(w, .72) : w; });
    D.beehive_side = hive(false); D.beehive_full_side = hive(true); D.beehive_top = this.make((x, y) => tone(this.px('wood', x, y), x === 0 || y === 0 || x === 15 || y === 15 ? .7 : 1.05));
    for (let s = 0; s < 4; s++) {
      const up = y => 15 - y, leafy = (x, y, h, seed) => { const u = up(y), c = x % 4; return u <= h && (c === 1 || (u > 1 && (c === 0 || c === 2) && (H(x, y, seed) > .45))) ? tone([74, 160, 60], .72 + u * .04) : null; };
      D['potato' + s] = this.make((x, y) => s === 3 && up(y) < 2 && x % 5 < 3 ? [196, 160, 96] : leafy(x, y, [3, 5, 6, 7][s], 71));
      D['tomato' + s] = this.make((x, y) => { const l = leafy(x, y, [3, 6, 9, 11][s], 72); if (s >= 2 && l && H(x >> 1, y >> 1, 73) > (s === 3 ? .72 : .86)) return s === 3 ? [224, 50, 40] : [120, 190, 70]; return l || (x % 8 === 3 && up(y) <= [3, 6, 9, 11][s] ? [120, 100, 60] : null); });
      D['corn' + s] = this.make((x, y) => { const u = up(y), h = [4, 8, 12, 15][s], c = x % 6; if (u > h) return null; if (c === 2) return tone([110, 170, 60], .8 + u * .02); if (s === 3 && (c === 3 || c === 1) && u > 6 && u < 11) return [246, 206, 70]; return (c === 1 || c === 3) && (u + x) % 4 === 0 ? [90, 160, 60] : null; });
      D['pumpkin' + s] = this.make((x, y) => { const u = up(y); if (s === 3 && x > 4 && x < 12 && u < 6) return tone([232, 130, 30], x % 3 ? 1 : .8); return u < [2, 3, 4, 3][s] + (x % 3) && (x + u) % 2 ? [80, 150, 60] : null; });
      D['berry' + s] = this.make((x, y) => { const u = up(y), d = Math.hypot(x - 7.5, u - 5); if (d > [3, 5, 6.5, 7][s]) return null; if (s === 3 && H(x, y, 74) > .78) return [210, 40, 60]; return H(x, y, 75) > .2 ? tone([56, 120, 50], .8 + H(x, y, 76) * .3) : null; });
    }
    EGGS.forEach(([t, , a, b], i) => D['spawn_' + t] = outline(this.make((x, y) => { const u = (x - 7.5) / 4.6, v = (y - 8.6) / (y < 8.6 ? 6.4 : 5.2); if (u * u + v * v > 1) return null; return H(x >> 1, y >> 1, 40 + i) > .72 ? b : tone(a, u + v < -.9 ? 1.2 : u + v > .9 ? .8 : 1); })));
    D.selection_wand = tool([line(9, i => [3 + i, 12 - i]), [250, 205, 80]], [line(9, i => [4 + i, 12 - i]), [190, 138, 40]], [[[12, 2], [11, 3], [12, 3], [13, 3], [12, 4]], [180, 150, 255]], [[[12, 3]], [240, 235, 255]]);
  },

  upload(gl, names, data) {
    const t = gl.createTexture(), n = names.length, all = new Uint8Array(1024 * n);
    names.forEach((k, i) => { // clear pixels take the average colour so mipmaps do not get dark edges
      const d = data[k], a = data === this.data ? this.avg(k) : [90, 80, 80], o = i * 1024; all.set(d, o);
      for (let p = 0; p < 1024; p += 4) if (!d[p + 3]) { all[o + p] = a[0]; all[o + p + 1] = a[1]; all[o + p + 2] = a[2]; }
    });
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGBA8, 16, 16, n);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 16, 16, n, gl.RGBA, gl.UNSIGNED_BYTE, all);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    return t;
  },

  // ---------- Inventory icons: flat art, or the block's own boxes drawn in isometric view ----------
  icons: {},
  canvasOf(n) { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.data[n]), 16, 16), 0, 0); return c; },
  icon(key) {
    if (this.icons[key]) return this.icons[key];
    const it = ITEM[key], c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 48; g.imageSmoothingEnabled = false;
    if (it.flat) g.drawImage(this.canvasOf(it.icon), 0, 0, 48, 48);
    else {
      const b = BLOCKS[it.block], m = itemMeta(b), boxes = shapeBoxes(b, m, itemNear(b)).slice().sort((p, q) => (p[0] + p[1] + p[2]) - (q[0] + q[1] + q[2]));
      const src = b.tex.map(n => { const l = this.canvasOf(n), d = [1, 0.8, 0.6].map(k => { const t = document.createElement('canvas'); t.width = t.height = 16; const h = t.getContext('2d'); h.drawImage(l, 0, 0); h.globalCompositeOperation = 'source-atop'; h.fillStyle = `rgba(10,6,30,${1 - k})`; h.fillRect(0, 0, 16, 16); return t; }); return d; });
      const S = 22, P = (x, y, z) => [24 + (x - z) * S, 13 + (x + z) * S / 2 - (y - 1) * S * 1.1]; // viewed from +x +y +z
      const face = (im, o, u, v, sx, sy, sw, sh) => { g.setTransform((u[0] - o[0]) / sw, (u[1] - o[1]) / sw, (v[0] - o[0]) / sh, (v[1] - o[1]) / sh, o[0], o[1]); g.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh); };
      for (const [x0, y0, z0, x1, y1, z1] of boxes) {
        const w = (a, b) => Math.max(1, (b - a) * 16), fit = b.shape === 'torch' || b.shape === 'lantern', q = (a, b) => fit ? [0, 16] : [Math.min(15, Math.max(0, a * 16)), w(a, b)];
        const [ux, uw] = q(x0, x1), [zx, zw] = q(z0, z1), [vy, vh] = q(1 - y1, 1 - y0), [rz, rw] = q(1 - z1, 1 - z0);
        face(src[1][0], P(x0, y1, z0), P(x1, y1, z0), P(x0, y1, z1), ux, zx, uw, zw);
        face(b.front ? this.canvasOf(b.front) : src[0][1], P(x0, y1, z1), P(x1, y1, z1), P(x0, y0, z1), ux, vy, uw, vh);
        face(src[0][2], P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z1), rz, vy, rw, vh);
      }
    }
    return this.icons[key] = c.toDataURL();
  }
};
// Darker shades lean towards violet, lighter ones towards white
function tone(c, k) { return k < 1 ? [c[0] * k, c[1] * k, c[2] * k + (1 - k) * 14, c[3]] : [c[0] + (255 - c[0]) * (k - 1), c[1] + (255 - c[1]) * (k - 1), c[2] + (255 - c[2]) * (k - 1), c[3]]; }
// How a block is posed when it is an item rather than part of the world
const itemMeta = b => b.shape === 'torch' || b.shape === 'sign' ? 4 : b.shape === 'stair' ? 1 : b.shape === 'chair' ? 1 : 0;
const itemNear = b => s => b.shape === 'fence' && (s & 1) ? ID.fence : 0;

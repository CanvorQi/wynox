'use strict';
// Puki Games studio intro, drawn pixel by pixel on a tiny canvas that is scaled up without smoothing.
const Intro = {
  WORD: [ // P u k i as [x, y, w, h] pixel bars, 16 rows tall
    [0, [[0, 0, 3, 16], [3, 0, 6, 3], [8, 1, 3, 2], [9, 2, 3, 5], [8, 6, 3, 2], [3, 6, 6, 3]]],
    [15, [[0, 5, 3, 9], [8, 5, 3, 11], [1, 12, 3, 3], [3, 13, 5, 3], [7, 12, 2, 3]]],
    [29, [[0, 0, 3, 16], [3, 9, 2, 3], [5, 8, 2, 3], [6, 6, 3, 3], [8, 5, 3, 2], [5, 11, 3, 2], [6, 12, 3, 2], [7, 13, 3, 3], [8, 14, 3, 2]]],
    [43, [[0, 0, 3, 3], [0, 5, 3, 11]]]
  ],
  LETTERS: {
    G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'], A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.']
  },
  run(done) {
    const el = document.getElementById('intro'), cv = el.querySelector('canvas'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const PAL = { p: '#f0417d', c: '#f58070', o: '#f3ac70' }, INK = '#0d0a12', CREAM = '#fff3e8', FW = 62, FH = PUKI.flame.length, r = rng(11);
    const FPS = 24, END = calm ? 1.6 : 4.7, OUT = 0.75, bits = []; let W, H, S, ox, oy, bg, order, shown = -1, t0 = performance.now(), over = 0, cues = calm ? [] : [[0.35, 'ignite'], [1.5, 'burst'], [1.98, 'stamp'], [2.11, 'stamp'], [2.24, 'stamp'], [2.37, 'stamp'], ...[0, 1, 2, 3, 4].map(i => [2.7 + i * 0.09, 'blip'])];
    const size = () => {
      S = Math.max(2, Math.floor(Math.min(innerWidth / 92, innerHeight / 122))); W = cv.width = Math.ceil(innerWidth / S); H = cv.height = Math.ceil(innerHeight / S);
      cv.style.width = W * S + 'px'; cv.style.height = H * S + 'px'; ox = Math.round((W - FW) / 2); oy = Math.round((H - FH - 33) / 2);
      bg = document.createElement('canvas'); bg.width = W; bg.height = H; const b = bg.getContext('2d'), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // ordered dither
      b.fillStyle = CREAM; b.fillRect(0, 0, W, H); b.fillStyle = '#ffe1d3';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((Math.hypot(x - W / 2, y - H / 2) / Math.hypot(W, H) * 2 - 0.5) * 1.5 > (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16) b.fillRect(x, y, 1, 1);
      order = []; for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) order.push([x, y, (x + y) / (W + H) * 0.75 + r() * 0.25]);
      shown = -1;
    };
    const rows = (list, X, Y, ok, color, shift) => list.forEach((row, y) => { const s = shift ? shift(y) : 0; for (let x = 0; x < row.length; x++) { const c = row[x]; if (c !== '.' && ok(x, y)) { g.fillStyle = color ? color(x, y, c) : PAL[c]; g.fillRect(X + x + s, Y + y, 1, 1); } } });
    const puff = (x, y, n, cols, up) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, v = 8 + r() * 26; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - up, l: 0.3 + r() * 0.5, c: cols[r() * cols.length | 0], g: up ? 60 : 0 }); } };
    const draw = (t, dt) => {
      const lit = calm || t >= 1.5, jolt = !calm && t > 1.5 && t < 1.8 ? [[2, -1], [-2, 1], [1, 1], [-1, 0]][(t * FPS | 0) % 4] : [0, 0];
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = INK; g.fillRect(0, 0, W, H);
      const cx = W / 2, cy = oy + FH * 0.45;
      if (lit) { // the burst opens in chunky blocks
        const R = calm ? 1e9 : (1 - (1 - Math.min(1, (t - 1.5) / 0.42)) ** 2) * Math.hypot(W, H);
        if (R > Math.hypot(W, H) * 0.98) g.drawImage(bg, 0, 0);
        else for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const d = Math.hypot(x + 2 - cx, y + 2 - cy); if (d < R) { g.fillStyle = d > R - 9 ? '#f3ac70' : d > R - 18 ? '#ffffff' : CREAM; g.fillRect(x, y, 4, 4); } }
      }
      g.translate(...jolt);
      if (lit) { // rays shoot out ring by ring
        const R = calm ? 99 : 14 + (t - 1.5) * 95; rows(PUKI.rays, ox, oy, (x, y) => Math.hypot(x - 30, y - 31) < R, (x, y, c) => !calm && Math.hypot(x - 30, y - 31) > R - 5 ? '#ffffff' : PAL[c]);
      }
      const k = calm ? 1 : Math.max(0, Math.min(1, (t - 0.35) / 1.1)), edge = FH - k * (FH + 6); // the flame climbs from its tip
      const jag = x => ((x * 7919 + (t * 12 | 0) * 31) % 7) - 3, sway = !calm && t > 1.9 ? y => Math.round(Math.sin(t * 4 + y * 0.09) * Math.max(0, 1 - y / FH) * 1.4) : null, sweep = (t - 3.3) * 90;
      rows(PUKI.flame, ox, oy, (x, y) => k === 1 || y > edge + jag(x), (x, y, c) => k < 1 && y < edge + jag(x) + 3 ? '#fff7d0' : k < 1 && y < edge + jag(x) + 6 ? '#ffd36b' : !calm && Math.abs(x + y - sweep) < 3 ? '#ffd9e4' : PAL[c], sway);
      if (!calm && k > 0 && k < 1) for (let i = 0; i < 2; i++) bits.push({ x: ox + 18 + r() * 24, y: oy + Math.max(4, edge) + 4, vx: (r() - 0.5) * 14, vy: -18 - r() * 26, l: 0.4 + r() * 0.5, c: r() < 0.5 ? '#ffd36b' : '#f0417d', g: 0 });
      const wx = Math.round((W - 46) / 2), wy = oy + FH + 5;
      this.WORD.forEach(([x, bars], i) => { // letters drop and squash
        const q = calm ? 1 : (t - 1.86 - i * 0.13) / 0.13; if (q <= 0) return;
        const drop = q < 1 ? -Math.round((1 - q * q) * 34) : 0, squash = q >= 1 && q < 1.7 && !calm ? 2 : 0;
        if (q >= 1 && !this['hit' + i] && !calm) { this['hit' + i] = true; puff(wx + x + 5, wy + 16, 9, ['#e85085', '#f3ac70', '#ffc7b0'], 12); }
        g.fillStyle = '#ffc9bd'; for (const [a, b, w, h] of bars) if (q >= 1) g.fillRect(wx + x + a + 1, wy + b + 1 + squash, w, h);
        g.fillStyle = '#e63a78'; for (const [a, b, w, h] of bars) g.fillRect(wx + x + a - (squash >> 1), wy + b + drop + squash, w + squash, h);
      });
      'GAMES'.split('').forEach((c, i) => {
        const q = calm ? 1 : (t - 2.7 - i * 0.09) * 12; if (q <= 0) return;
        rows(this.LETTERS[c], Math.round((W - 45) / 2) + i * 10, wy + 21 + (q < 1 ? 2 : q < 2 ? -1 : 0), () => true, () => q < 2 ? '#ff7da8' : '#b3154a');
      });
      for (let i = bits.length; i--;) { const b = bits[i]; b.l -= dt; if (b.l <= 0) { bits.splice(i, 1); continue; } b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle = b.c; g.fillRect(b.x | 0, b.y | 0, 1, 1); }
      if (!calm && t > 3) for (const [x, y, p] of [[-6, 12, 0], [66, 20, 0.7], [58, 58, 1.3], [2, 54, 0.4]]) { const q = (t + p) % 1.6; if (q < 0.4) { const s = q < 0.12 || q > 0.28 ? 1 : 2; g.fillStyle = '#f3ac70'; g.fillRect(ox + x - s, oy + y, s * 2 + 1, 1); g.fillRect(ox + x, oy + y - s, 1, s * 2 + 1); } }
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (over) { const q = (t - over) / OUT; for (const [x, y, d] of order) { const e = q * 1.25 - d; if (e > 0.2) g.clearRect(x, y, 8, 8); else if (e > 0) { g.fillStyle = e > 0.1 ? '#7c5cdc' : '#f0417d'; g.fillRect(x, y, 8, 8); } } }
    };
    const end = () => { if (over) return; over = Math.max(0.001, (performance.now() - t0) / 1000); cues = []; el.style.pointerEvents = 'none'; removeEventListener('keydown', end); done(); };
    const tick = now => {
      const t = (now - t0) / 1000;
      if (over && t > over + OUT) { removeEventListener('resize', size); return el.remove(); }
      requestAnimationFrame(tick);
      while (cues.length && t >= cues[0][0]) Sfx.play(cues.shift()[1]);
      const f = t * FPS | 0; if (f !== shown) { draw(t, shown < 0 ? 0 : Math.min(0.1, (f - shown) / FPS)); shown = f; }
      if (t > END) end();
    };
    size(); addEventListener('resize', size); Sfx.init(); t0 = performance.now(); requestAnimationFrame(tick);
    setTimeout(() => { el.onclick = end; addEventListener('keydown', end); }, 400);
  }
};

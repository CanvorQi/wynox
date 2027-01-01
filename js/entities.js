'use strict';
// Animals, boats and the player model. Models are lists of boxes in pixels (1/16 block), facing -z.

// ---------- Hides: 16x16 textures painted in code, one box pixel is one texel ----------
const Hide = {
  names: [], data: {}, jobs: [],
  add(kind, rgb, marks = []) { this.jobs.push([kind, rgb, marks]); this.names.push(this.names.length); return this.names.length - 1; },
  rnd(x, y, s) { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(s + 1, 1442695041); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; },
  kinds: {
    fur: (x, y, r) => (0.86 + 0.22 * r(x, y + (x * 5) % 3 >> 1)) * (1.05 - y * 0.012),
    wool: (x, y, r) => [[1, 1.05, 1.03, .88], [1.04, 1.08, 1, .85], [1, 1.02, .94, .82], [.88, .85, .83, .8]][y & 3][x + (y >> 2 & 1) * 2 & 3] * (0.97 + 0.06 * r(x, y)),
    feather: (x, y, r) => (y % 3 === 2 || (y % 3 === 1 && (x + (y / 3 | 0) * 2) % 4 === 3) ? 0.8 : y % 3 ? 1 : 1.08) * (0.95 + 0.1 * r(x, y)),
    skin: (x, y, r) => 0.96 + 0.07 * r(x, y),
    scale: (x, y, r) => ((x + y) % 4 === 0 || (x - y + 16) % 4 === 0 ? 0.8 : 1.06) * (0.96 + 0.08 * r(x, y)),
    shell: (x, y, r) => r(x, y) > 0.88 ? 1.28 : (0.88 + 0.16 * r(x >> 1, y >> 1)) * (y === 0 ? 1.15 : 1),
    blotch: (x, y, r) => r(x + 1 >> 1, y + 1 >> 1) < 0.3 ? 0.7 : 0.96 + 0.1 * r(x, y),
    hair: (x, y, r) => 0.8 + 0.34 * r(x, y >> 2),
    cloth: (x, y, r) => ((x + y) & 1 ? 1.02 : 0.95) * (r(x >> 1, 9) < 0.22 ? 0.9 : 1) * (0.98 + 0.05 * r(x, y)),
    metal: (x, y, r) => 1 + 0.16 * Math.cos(x * 0.8 + 0.6) - (y % 6 === 5 ? 0.2 : 0) + 0.04 * r(x, y),
    plank: (x, y, r) => ((y & 3) === 3 ? 0.66 : (y & 3) === 0 ? 1.08 : 1) * (r(x >> 2, y) < 0.3 ? 0.88 : 1),
    plain: () => 1
  },
  paint() {
    this.jobs.forEach(([kind, rgb, marks], i) => {
      const r = (x, y) => this.rnd(x, y, i), f = this.kinds[kind];
      this.data[i] = Tex.make((x, y) => { let c = rgb, k = f(x, y, r); for (const m of marks) if (typeof m === 'function') { const q = m(x, y, r); if (q) c = q; } else if (x >= m[0] && y >= m[1] && x < m[0] + m[2] && y < m[1] + m[3]) { c = m[4]; k = m[5] ? k : 1; } return tone(c, k); });
    });
  }
};

const MODELS = (() => {
  const H = (...a) => Hide.add(...a), WH = [240, 238, 232], BK = [24, 20, 28], PK = [236, 152, 152], both = (x, ...r) => [[-x, ...r], [x, ...r]];
  const eye = H('plain', BK, [[0, 0, 1, 1, [70, 62, 84]]]), eyes = (y, a, w = WH) => [[a, y, 1, 1, w], [a + 1, y, 1, 1, BK]], pair = (y, a, W, w) => [...eyes(y, a, w), [W - 1 - a, y, 1, 1, w || WH], [W - 2 - a, y, 1, 1, BK]];
  const bird = H('skin', [242, 166, 46], [[0, 2, 16, 1, [206, 120, 30]]]), hoof = c => H('fur', c, [[0, 7, 16, 9, [58, 46, 44], 1]]);
  // Cow
  const brown = [118, 76, 50], patch = (x, y, r) => { const v = Math.sin(x * .9 + 1.3) + Math.sin(y * 1.1 + x * .35) + Math.cos(x * .4 - y * .7); return v > .95 ? WH : null; };
  const cow = H('fur', brown, [patch]), cowHead = H('fur', brown), cowFace = H('fur', brown, [[3, 0, 2, 5, WH, 1], ...pair(3, 0, 8)]), muzzle = H('skin', PK, [[1, 1, 1, 1, [150, 76, 84]], [4, 1, 1, 1, [150, 76, 84]]]), cowLeg = hoof(brown), horn = H('skin', [226, 216, 190]);
  // Sheep
  const wool = H('wool', [244, 242, 236]), shorn = H('skin', [232, 200, 184]), grey = [92, 82, 80], sheepHead = H('fur', grey), sheepFace = H('fur', grey, [...pair(2, 0, 6), [2, 4, 2, 2, [196, 130, 130]]]), sheepLeg = H('fur', grey, [[0, 0, 16, 3, [236, 232, 224], 1], [0, 7, 16, 2, [46, 38, 40], 1]]);
  // Chicken
  const hen = H('feather', [206, 146, 82]), belly = H('feather', [244, 226, 186]), henFace = H('feather', [214, 156, 92], [[0, 3, 4, 2, [240, 214, 168], 1]]), comb = H('skin', [220, 44, 48]), wing = H('feather', [172, 112, 62]), tail = H('feather', [96, 62, 40]);
  // Deer
  const tan = [172, 112, 66], fawn = (x, y, r) => y < 5 && r(x, y) > .87 ? [238, 214, 176] : null, deer = H('fur', tan, [fawn]), deerIn = H('fur', [226, 198, 158]), deerHead = H('fur', tan), deerFace = H('fur', tan, [[1, 2, 2, 2, [226, 198, 158], 1]]), deerLeg = H('fur', [150, 98, 60], [[0, 12, 16, 2, [54, 42, 42], 1]]), antler = H('hair', [132, 98, 66]), nose = H('plain', [40, 32, 38]);
  // Small animals
  const rab = [168, 144, 116], rabbit = H('fur', rab), rabFace = H('fur', rab, [[1, 2, 2, 2, [226, 212, 194], 1]]), ear = H('fur', rab), earIn = H('fur', rab, [[0, 1, 1, 3, [230, 164, 160]]]), puff = H('wool', [246, 244, 240]), rabFoot = H('fur', [142, 120, 98]), pink = H('plain', PK);
  const frog = H('blotch', [98, 168, 66]), frogIn = H('skin', [222, 218, 146]), frogLeg = H('blotch', [72, 134, 50]), frogFace = H('blotch', [98, 168, 66], [[1, 1, 4, 1, [54, 92, 40]]]), bulge = H('plain', [240, 220, 96], [[1, 0, 1, 1, BK]]);
  const duck = H('feather', [152, 132, 106]), duckHead = H('feather', [32, 126, 74]), ring = H('skin', WH), rump = H('feather', [72, 64, 62]), bill = H('skin', [244, 194, 54], [[0, 0, 1, 1, [170, 120, 30]]]);
  const crab = H('shell', [214, 72, 44]), claw = H('shell', [226, 92, 54]), crabLeg = H('skin', [182, 54, 34]), stalk = H('plain', BK, [[0, 1, 16, 9, [206, 70, 44]]]);
  const fish = H('scale', [244, 146, 44], [(x, y) => (x === 2 || x === 5) && y < 4 ? WH : null]), fin = H('hair', [226, 104, 30]);
  const plank = H('plank', [186, 134, 78]), dark = H('plank', [138, 92, 50]);
  // Panda, fox, penguin, magma lizard
  const PB = [30, 28, 32], panda = H('fur', WH), pandaB = H('fur', PB), pandaFace = H('fur', WH, [[1, 2, 3, 3, PB], [5, 2, 3, 3, PB], [2, 3, 1, 1, WH], [6, 3, 1, 1, WH], [4, 5, 1, 1, BK]]);
  const foxO = H('fur', [226, 122, 46]), foxW = H('fur', [246, 240, 230]), foxFace = H('fur', [226, 122, 46], [[1, 1, 1, 1, BK], [4, 1, 1, 1, BK], [0, 3, 6, 2, [246, 240, 230], 1]]), foxLeg = H('fur', [50, 40, 40]), foxTail = H('fur', [226, 122, 46], [[0, 11, 16, 5, [246, 240, 230], 1]]);
  const peng = H('feather', [34, 34, 44]), pengBelly = H('feather', [34, 34, 44], [[1, 1, 4, 9, [240, 238, 232], 1]]), pengFace = H('feather', [34, 34, 44], [[1, 2, 1, 1, WH], [3, 2, 1, 1, WH], [1, 3, 3, 2, [240, 238, 232], 1]]), orange = H('skin', [244, 150, 40]);
  const glowSpot = (x, y, r) => r(x, y) > .78 ? [255, 160, 50] : null, liz = H('blotch', [70, 30, 24], [glowSpot]), lizFace = H('blotch', [70, 30, 24], [[0, 0, 1, 1, [255, 220, 90]], [3, 0, 1, 1, [255, 220, 90]]]);
  // Butterfly, firefly, goat, bee, turtle
  const bWing = H('plain', [240, 140, 40], [(x, y) => x % 5 === 0 || y % 5 === 0 ? [30, 26, 34] : null, (x, y) => (x + y) % 7 === 3 ? WH : null]), bBody = H('plain', [40, 34, 40]);
  const fly = H('plain', [230, 250, 110]), flyWing = H('plain', [180, 190, 200]);
  const goat = H('hair', [226, 220, 204]), goatFace = H('hair', [226, 220, 204], [[0, 2, 1, 1, [200, 150, 60]], [4, 2, 1, 1, [200, 150, 60]], [1, 4, 3, 2, [196, 160, 150], 1]]), goatHorn = H('skin', [120, 104, 86]), goatLeg = H('hair', [196, 188, 170], [[0, 6, 16, 2, [70, 60, 56], 1]]);
  const bee = H('plain', [240, 196, 50], [(x, y) => (x & 3) < 2 ? [40, 30, 30] : null]), beeFace = H('plain', [40, 30, 30], [[0, 0, 1, 1, WH], [2, 0, 1, 1, WH]]), beeWing = H('plain', [220, 236, 250]);
  // Hostile: shade, spider, ember
  const shadeB = H('cloth', [44, 34, 64]), shadeFace = H('cloth', [44, 34, 64], [[1, 3, 2, 1, [190, 130, 255]], [5, 3, 2, 1, [190, 130, 255]], [2, 6, 4, 1, [24, 18, 36]]]);
  const spiderB = H('hair', [52, 40, 40]), spiderFace = H('hair', [52, 40, 40], [[1, 1, 1, 1, [230, 40, 40]], [4, 1, 1, 1, [230, 40, 40]], [2, 2, 1, 1, [230, 40, 40]], [3, 2, 1, 1, [230, 40, 40]]]), spiderLeg = H('hair', [40, 30, 30]);
  const ember = H('blotch', [230, 100, 30], [(x, y, r) => r(x, y) > .75 ? [255, 222, 90] : null]), emberFace = H('blotch', [230, 100, 30], [[2, 3, 2, 2, [60, 20, 10]], [6, 3, 2, 2, [60, 20, 10]], [3, 7, 4, 1, [60, 20, 10]]]);
  // Villager: built like the player, shirt colour and hair by job
  const vSkin = H('skin', [214, 164, 124]), vPants = H('cloth', [58, 62, 96], [[0, 13, 16, 3, [46, 36, 32]]]), HAIR = [[86, 56, 32], [34, 28, 26], [150, 96, 44], [214, 180, 96], [62, 40, 30], [120, 70, 40]];
  const villager = (c, i = 0) => {
    const hair = HAIR[i % HAIR.length], shirt = H('cloth', c, [[0, 14, 16, 2, c.map(v => v * .75)]]), arm = H('cloth', c, [[0, 11, 16, 5, [214, 164, 124]]]), head = H('skin', [214, 164, 124], [[0, 0, 16, 5, hair]]), cap = H('hair', hair);
    const face = H('skin', [214, 164, 124], [[0, 0, 8, 2, hair], [0, 2, 1, 1, hair], [7, 2, 1, 1, hair], [1, 4, 2, 1, WH], [2, 4, 1, 1, [60, 90, 150]], [5, 4, 2, 1, WH], [5, 4, 1, 1, [60, 90, 150]], [3, 6, 2, 1, [160, 96, 80]]]);
    return [[0, 18, 0, 8, 12, 4, shirt], [0, 28, 0, 8, 8, 8, head, , face], [0, 32.5, 0, 8.6, 1, 8.6, cap], [0, 29, 4.1, 8.6, 6, .6, cap], [-6, 24, 0, 4, 12, 4, arm, 'b'], [6, 24, 0, 4, 12, 4, arm, 'a'], [-2, 12, 0, 4, 12, 4, vPants, 'a'], [2, 12, 0, 4, 12, 4, vPants, 'b']];
  };
  const shell = H('shell', [76, 140, 70], [(x, y) => (x % 4 === 0 || y % 4 === 0) ? [50, 96, 46] : null]), tSkin = H('skin', [156, 196, 110]), tFace = H('skin', [156, 196, 110], [[0, 1, 1, 1, BK], [2, 1, 1, 1, BK]]);
  // [x, y, z, w, h, d, texture, motion, face]: y is the centre, or the hip for legs
  const m = {
    chicken: [[0, 6, 0, 6, 6, 7, hen], [0, 4.5, -.5, 6.2, 3, 5, belly], [0, 10.5, -3.5, 4, 5, 4, hen, , henFace], [0, 14, -3.5, 1, 2, 3, comb], [0, 11, -6.2, 2, 1.2, 2, bird], [0, 9.5, -5.8, 1, 1.5, 1, comb], ...both(2.05, 11.5, -4.5, .6, 1, 1, eye), [0, 9, 4, 4, 4, 2, wing], [0, 11.5, 4.5, 3, 2, 1.5, tail],
      [-3.4, 6.5, 0, 1, 4, 5, wing, 'sa'], [3.4, 6.5, 0, 1, 4, 5, wing, 'sb'], [-1.5, 3, 0, 1, 3, 1, bird, 'a'], [1.5, 3, 0, 1, 3, 1, bird, 'b']],
    cow: [[0, 14, 0, 10, 10, 16, cow], [0, 8.6, 4.5, 4, 1.4, 4, pink], [0, 19, -10, 8, 8, 6, cowHead, , cowFace], [0, 17, -13.5, 6, 3, 1.2, muzzle, , muzzle], ...both(4.5, 23.5, -10, 1, 2, 1, horn), ...both(4.8, 21, -9, 2, 1, 2, cowHead), [0, 15, 8.4, 1, 7, 1, cowHead],
      [-3, 10, -5, 4, 10, 4, cowLeg, 'a'], [3, 10, -5, 4, 10, 4, cowLeg, 'b'], [-3, 10, 5, 4, 10, 4, cowLeg, 'b'], [3, 10, 5, 4, 10, 4, cowLeg, 'a']],
    sheep: [[0, 13, 0, 10, 9, 14, wool], [0, 17, -9, 6, 6, 5, sheepHead, , sheepFace], [0, 20.5, -8.5, 6.4, 2, 5, wool], ...both(3.6, 18.5, -8.5, 1.6, 1, 2, sheepHead), [-3, 9, -4.5, 3, 9, 3, sheepLeg, 'a'], [3, 9, -4.5, 3, 9, 3, sheepLeg, 'b'], [-3, 9, 4.5, 3, 9, 3, sheepLeg, 'b'], [3, 9, 4.5, 3, 9, 3, sheepLeg, 'a']],
    deer: [[0, 18, 0, 8, 8, 14, deer], [0, 15.5, 0, 8.2, 3.2, 12, deerIn], [0, 24, -6, 3, 7, 3, deerHead], [0, 28, -8, 4, 4, 6, deerHead, , deerFace], [0, 27.5, -11.2, 2, 2, .6, nose], ...both(2.05, 29, -8.5, .4, 1, 1, eye), ...both(2.8, 30, -6, 2, 1, 1.2, deerHead), [0, 21, 7.5, 2, 3, 1, puff], ...both(1.5, 32, -7, 1, 4, 1, antler), ...both(2.5, 33, -7, 3, 1, 1, antler), ...both(3.6, 34.4, -7, 1, 2.2, 1, antler),
      [-2.5, 14, -5, 2, 14, 2, deerLeg, 'a'], [2.5, 14, -5, 2, 14, 2, deerLeg, 'b'], [-2.5, 14, 5, 2, 14, 2, deerLeg, 'b'], [2.5, 14, 5, 2, 14, 2, deerLeg, 'a']],
    rabbit: [[0, 3.5, .5, 4, 4, 6, rabbit], [0, 6, -3, 4, 4, 4, rabbit, , rabFace], ...both(1, 10, -2.5, 1, 4, 1, ear, 0, earIn), ...both(2.05, 6.6, -3.8, .3, 1, 1, eye), [0, 5.2, -5.1, 1, 1, .4, pink], [0, 4.5, 4, 2, 2, 2, puff], ...both(1.5, 1, 1.5, 1.2, 2, 3, rabFoot)],
    frog: [[0, 2.5, 0, 6, 3, 6, frog, , frogFace], [0, 1.6, 0, 5, 1.4, 6.2, frogIn], ...both(2, 4.5, -2, 2, 2, 2, frog, 0, bulge), ...both(3.5, 1, 1.5, 2, 2, 4, frogLeg), ...both(2, 1, -2.5, 1, 2, 1, frogLeg)],
    duck: [[0, 4.5, 0, 6, 5, 8, duck], [0, 6, 4.5, 4, 2, 2, rump], [0, 9, -4, 4, 4, 4, duckHead], [0, 7, -4, 4.2, 1, 4.2, ring], [0, 8.5, -7, 2, 1, 2, bill], ...both(2.05, 9.8, -4.8, .4, 1, 1, eye), ...both(3.2, 5, .5, .8, 3, 5, rump), [-1.5, 2, 0, 1, 2, 1, bird, 'a'], [1.5, 2, 0, 1, 2, 1, bird, 'b']],
    crab: [[0, 3, 0, 8, 3, 6, crab], ...both(1.5, 5.5, -2.5, 1, 2, 1, stalk), ...both(5, 3.5, -3.5, 2, 2, 3, claw), ...both(5.4, 3.5, -5.6, .8, 2, 1.4, claw), [-4, 2.5, -1.5, 3, 1, 1, crabLeg, 'sa'], [4, 2.5, -1.5, 3, 1, 1, crabLeg, 'sb'], [-4, 2.5, .5, 3, 1, 1, crabLeg, 'sb'], [4, 2.5, .5, 3, 1, 1, crabLeg, 'sa'], [-4, 2.5, 2.5, 3, 1, 1, crabLeg, 'sa'], [4, 2.5, 2.5, 3, 1, 1, crabLeg, 'sb']],
    fish: [[0, 0, 0, 2, 4, 6, fish], [0, 2.5, 0, 1, 1, 3, fin], [0, .8, -2, 2.4, 1, 1, eye], [0, 0, 3, 1, 3, 3, fin, 't']],
    panda: [[0, 11, 0, 12, 10, 16, panda], [0, 13, 0, 12.2, 3, 8, pandaB], [0, 14, -10, 9, 8, 6, panda, , pandaFace], [0, 11.5, -13.3, 4, 3, 1, panda], ...both(3.5, 19, -9.5, 2.4, 2.4, 1.4, pandaB),
      [-3.5, 7, -5, 4, 7, 4, pandaB, 'a'], [3.5, 7, -5, 4, 7, 4, pandaB, 'b'], [-3.5, 7, 5, 4, 7, 4, pandaB, 'b'], [3.5, 7, 5, 4, 7, 4, pandaB, 'a']],
    fox: [[0, 6, 0, 6, 5, 10, foxO], [0, 5, -1, 6.2, 2, 6, foxW], [0, 8, -6.5, 6, 5, 5, foxO, , foxFace], [0, 6.5, -9.8, 3, 2, 2, foxW], ...both(2, 11.5, -6, 2, 2, 1, foxLeg), [0, 7, 5, 4, 4, 8, foxTail, 't'],
      [-1.5, 4, -3.5, 2, 4, 2, foxLeg, 'a'], [1.5, 4, -3.5, 2, 4, 2, foxLeg, 'b'], [-1.5, 4, 3.5, 2, 4, 2, foxLeg, 'b'], [1.5, 4, 3.5, 2, 4, 2, foxLeg, 'a']],
    penguin: [[0, 7, 0, 6, 10, 5, peng, , pengBelly], [0, 14.5, -.5, 5, 5, 4.5, peng, , pengFace], [0, 13.8, -3.4, 1.6, 1, 2, orange], [-3.4, 9, 0, 1, 6, 3, peng, 'sa'], [3.4, 9, 0, 1, 6, 3, peng, 'sb'],
      [-1.4, 2, -.5, 2, 2, 3, orange, 'a'], [1.4, 2, -.5, 2, 2, 3, orange, 'b']],
    lizard: [[0, 2, 0, 4, 2.5, 9, liz], [0, 2.5, -5.5, 3.5, 2.5, 3, liz, , lizFace], [0, 2, 4, 2, 1.5, 6, liz, 't'], [-2.6, 1.2, -2.5, 2, 1, 1.2, liz, 'sa'], [2.6, 1.2, -2.5, 2, 1, 1.2, liz, 'sb'], [-2.6, 1.2, 2.5, 2, 1, 1.2, liz, 'sb'], [2.6, 1.2, 2.5, 2, 1, 1.2, liz, 'sa']],
    butterfly: [[0, 0, 0, .8, .8, 4, bBody], [-2, .3, 0, 3.4, .3, 4, bWing, 'sa'], [2, .3, 0, 3.4, .3, 4, bWing, 'sb']],
    firefly: [[0, 0, 0, 1, 1, 2, fly], [-.8, .7, 0, 1.4, .2, 1.4, flyWing, 'sa'], [.8, .7, 0, 1.4, .2, 1.4, flyWing, 'sb']],
    goat: [[0, 12, 0, 8, 8, 13, goat], [0, 17, -8, 5, 6, 6, goat, , goatFace], ...both(1.6, 21.5, -7, 1, 4, 1, goatHorn), [0, 13, -10.2, 1.5, 3, 1.5, goat], [0, 15, 6.8, 2, 2, 1, goat],
      [-2.5, 8, -4, 2.5, 8, 2.5, goatLeg, 'a'], [2.5, 8, -4, 2.5, 8, 2.5, goatLeg, 'b'], [-2.5, 8, 4, 2.5, 8, 2.5, goatLeg, 'b'], [2.5, 8, 4, 2.5, 8, 2.5, goatLeg, 'a']],
    bee: [[0, 0, 0, 3, 3, 4, bee], [0, 0, -2.3, 2.6, 2.6, 1, beeFace, , beeFace], [0, 0, 2.5, .6, .6, 1, beeFace], [-1.5, 1.8, .3, 2.4, .2, 2, beeWing, 'sa'], [1.5, 1.8, .3, 2.4, .2, 2, beeWing, 'sb']],
    turtle: [[0, 2.6, 0, 9, 3, 10, shell], [0, 1.2, 0, 8, 1.4, 9, tSkin], [0, 2, -6, 3, 2.5, 3, tSkin, , tFace], [-5, 1, -3, 3, 1, 2, tSkin, 'sa'], [5, 1, -3, 3, 1, 2, tSkin, 'sb'], [-4.5, 1, 3.5, 2, 1, 2, tSkin, 'sb'], [4.5, 1, 3.5, 2, 1, 2, tSkin, 'sa']],
    shade: [[0, 19, 0, 8, 12, 4, shadeB], [0, 29, 0, 8, 8, 8, shadeB, , shadeFace], [-6, 24.5, 0, 3, 12, 3, shadeB, 'a'], [6, 24.5, 0, 3, 12, 3, shadeB, 'b'], [-2, 13, 0, 3.6, 13, 3.6, shadeB, 'b'], [2, 13, 0, 3.6, 13, 3.6, shadeB, 'a']],
    spider: [[0, 5, 3, 9, 6, 9, spiderB], [0, 5.5, -4, 6, 5, 5, spiderB, , spiderFace], ...[-2.5, -.5, 1.5, 3.5].flatMap((z, i) => [[-6.5, 4.5, z, 8, 1, 1, spiderLeg, i & 1 ? 'sa' : 'sb'], [6.5, 4.5, z, 8, 1, 1, spiderLeg, i & 1 ? 'sb' : 'sa']])],
    ember: [[0, 5, 0, 10, 10, 10, ember, , emberFace], [0, 10.5, 0, 6, 1.5, 6, ember]],
    boat: [[0, 1.5, 0, 16, 3, 26, dark], ...both(8.5, 5, 0, 2, 7, 28, plank), [0, 5, -13, 15, 7, 2, plank], [0, 5, 13, 15, 7, 2, plank], [0, 5, 6, 15, 1.5, 4, dark]]
  };
  m.villager = villager(VILLAGER_JOBS[0][1]); m.villager.jobs = VILLAGER_JOBS.map((j, i) => villager(j[1], i));
  m.sheep.shorn = m.sheep.map(b => b[6] === wool ? [b[0], b[1], b[2], b[3] - 2, b[4] - 1.5, b[5] - 1.5, shorn] : b);
  return m;
})();
const SPEED = { chicken: .02, cow: .015, sheep: .015, deer: .035, rabbit: .04, frog: .035, duck: .018, crab: .015, fish: .03,
  panda: .012, fox: .04, penguin: .016, lizard: .025, butterfly: .025, firefly: .012, goat: .022, bee: .03, turtle: .008, villager: .018, shade: .045, spider: .06, ember: .05 };
const HOPS = { rabbit: 1, frog: 1, ember: 1 }, SIZE = { cow: [.4, 1.3], deer: [.35, 1.5], sheep: [.35, 1.2], panda: [.45, 1.2], goat: [.35, 1.3], penguin: [.25, 1], turtle: [.35, .45], butterfly: [.12, .2], firefly: [.08, .15], bee: [.12, .25], villager: [.3, 1.9], shade: [.3, 1.9], spider: [.55, .65], ember: [.35, .7] };
const FLY = { butterfly: 1, firefly: 1, bee: 1 }, GLOW = { lizard: 1, firefly: 1, ember: 1 }; // fliers hover over the ground, glowing ones light themselves

const MOB_HP = { chicken: 4, rabbit: 3, frog: 3, duck: 4, crab: 6, fish: 3, butterfly: 1, firefly: 1, bee: 3, lizard: 6, fox: 8, penguin: 6, turtle: 12, sheep: 8, cow: 10, deer: 10, goat: 10, panda: 20, villager: 20, shade: 20, spider: 16, ember: 10 };
const HOSTILE = { shade: 3, spider: 2, ember: 0 }; // melee damage; the ember blows up instead

function stepMob(w, m) {
  m.px = m.x; m.py = m.y; m.pz = m.z; if (m.dying > 0) return;
  const cell = w.get(Math.floor(m.x), Math.floor(m.y + 0.1), Math.floor(m.z)); if (cell < 0) return;
  const wet = isWet(cell), turn = () => { if (Math.random() < 0.02) m.yaw += (Math.random() - 0.5) * 180; }, a = (m.yaw + (m.type === 'crab' ? 90 : 0)) * Math.PI / 180, k = SPEED[m.type] * (m.run > 0 ? 2 : 1) * (m.bot || 1) * (m.type === 'turtle' && wet ? 3 : m.type === 'penguin' && [ID.ice, ID.packed_ice].includes(w.block(Math.floor(m.x), Math.floor(m.y - .1), Math.floor(m.z)).id) ? 2.5 : 1), dx = Math.sin(a) * k, dz = -Math.cos(a) * k;
  if (m.run > 0) m.run--;
  if (m.type === 'fish' && wet) {
    turn(); if (Math.random() < 0.02) m.vy = (Math.random() - 0.5) * 0.02; m.walk += 0.3;
    if (isWet(Math.max(0, w.get(Math.floor(m.x + dx * 8), Math.floor(m.y + m.vy + 0.2), Math.floor(m.z + dz * 8))))) { m.x += dx; m.y += m.vy; m.z += dz; } else { m.yaw += 150 + Math.random() * 60; m.vy = 0; }
    return;
  }
  const [r, h] = SIZE[m.type] || [.22, .7], hit = (x, y, z) => w.hits(x, y, z, r, h), float = wet && m.type !== 'fish';
  if (hit(m.x, m.y, m.z)) { m.y += 0.1; return; } // a block was placed on it
  if (Math.abs(m.kx || 0) + Math.abs(m.kz || 0) > .005) { if (!hit(m.x + m.kx, m.y, m.z + m.kz)) { m.x += m.kx; m.z += m.kz; } m.kx *= .7; m.kz *= .7; } // knockback
  if (FLY[m.type]) { // keeps one to three blocks over the ground or water
    turn(); m.walk += 1.3; let g = 0; for (; g < 6; g++) { const c = w.get(Math.floor(m.x), Math.floor(m.y) - g - 1, Math.floor(m.z)); if (c < 0 || !blk(c).walk || isWet(c)) break; }
    m.vy = Math.max(-.02, Math.min(.02, (m.vy || 0) + (g < 1 ? .003 : g > 2 ? -.002 : (Math.random() - .5) * .003)));
    if (!hit(m.x + dx, m.y + m.vy, m.z + dz)) { m.x += dx; m.y += m.vy; m.z += dz; } else { m.yaw += 120 + Math.random() * 120; m.vy = .01; }
    return;
  }
  m.vy = float ? Math.min(0.03, m.vy + 0.006) : Math.max(-0.3, m.vy - 0.005);
  let ground = false;
  if (hit(m.x, m.y + m.vy, m.z)) { if (m.vy < 0) { ground = true; for (let i = 0; i < 30 && !hit(m.x, m.y - 0.01, m.z); i++) m.y -= 0.01; } m.vy = 0; } else m.y += m.vy;
  const hop = HOPS[m.type];
  if (ground && hop) { turn(); m.walk = 0; if (!m.pause && Math.random() < 0.04) m.vy = 0.1; if (m.pause > 0) m.pause--; }
  else if (m.type !== 'fish' && (ground || float || (hop && m.vy))) {
    if (!hop) turn();
    m.pause = m.pause > 0 ? m.pause - 1 : !hop && Math.random() < 0.004 ? 60 + Math.random() * 160 | 0 : 0; if (m.pause) { m.walk = 0; return; }
    for (const [x, z] of [[dx, 0], [0, dz]]) {
      const edge = !m.chase && ground && ![1, 2, 3].some(d => { const c = w.get(Math.floor(m.x + x * 12), Math.floor(m.y) - d, Math.floor(m.z + z * 12)); return c < 0 || !blk(c).walk || isWet(c); });
      if (edge) m.yaw += 180;
      else if (!hit(m.x + x, m.y, m.z + z)) { m.x += x; m.z += z; }
      else if (!hit(m.x + x, m.y + 0.55, m.z + z)) { m.x += x; m.z += z; m.y += 0.55; }
      else if (m.type === 'spider') m.vy = 0.08; // climbs walls
      else if (ground && Math.random() < (m.type === 'goat' || m.chase ? 1 : 0.3) && !hit(m.x + x, m.y + 1.05, m.z + z)) { m.vy = 0.135; }
      else m.yaw += 90 + Math.random() * 180;
    }
    m.walk += 0.25;
    if (m.type === 'goat' && ground && Math.random() < 0.006) m.vy = 0.19; // goats leap now and then
  }
}

const REACH = new Map();
function reach(m) { // [half width, height] of the box you can hit, measured from the model, in blocks
  const model = MODELS[m.type]; let box = REACH.get(model);
  if (!box) {
    let r = 0, top = 0; for (const [px, py, pz, w, h, d, , mo] of model) { r = Math.max(r, Math.abs(px) + w / 2, Math.abs(pz) + d / 2); top = Math.max(top, mo === 'a' || mo === 'b' ? py : py + h / 2); }
    box = [Math.max(.3, r / 16 * .85 + .1), Math.max(.4, top / 16 + .1)]; REACH.set(model, box);
  }
  const k = m.baby > 0 ? 16 / 29 : 1; return [Math.max(.3, box[0] * k), Math.max(.4, box[1] * k)];
}
function drawMob(o, m, x, y, z, light) { // x, y, z relative to the camera, light is [sky, block]
  const sw = Math.sin(m.walk) * 0.6, model = MODELS[m.type].jobs?.[m.job | 0] || MODELS[m.type]; o.red = m.hit > 0; // hurt animals flash red
  let base = M4.mul(M4.move(x, y, z, m.baby > 0 ? 1 / 29 : 1 / 16), M4.ry(-m.yaw * Math.PI / 180)); if (m.dying > 0) base = M4.mul(base, M4.rz((1 - m.dying / 20) * Math.PI / 2)); // dead animals tip over
  for (const [px, py, pz, w, h, d, tex, mo, face = tex] of m.shorn > 0 && model.shorn || model) {
    let t = base, y0 = py - h / 2;
    if (mo === 'a' || mo === 'b') { t = M4.chain(base, M4.move(px, py, pz), M4.rx(mo === 'a' ? sw : -sw)); o.box(-w / 2, -h, -d / 2, w / 2, 0, d / 2, tex, t, light); continue; }
    if (mo === 't') { t = M4.chain(base, M4.move(0, 0, pz - d / 2), M4.ry(sw * 0.8)); o.box(-w / 2, y0, 0, w / 2, y0 + h, d, tex, t, light); continue; }
    if (mo) { t = M4.chain(base, M4.move(px, py, pz), M4.rz((mo === 'sa' ? sw : -sw) * 0.5)); o.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2, tex, t, light); continue; }
    o.box(px - w / 2, y0, pz - d / 2, px + w / 2, y0 + h, pz + d / 2, tex, t, light, face);
  }
  o.red = false;
}

// ---------- Player characters: colours plus a few extra head boxes ----------
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
const SKINS = [
  { name: 'Wyna', skin: 0xf6c9a4, hair: 0xf0417d, eye: 0x4a2c7a, top: 0x7c5cdc, sleeve: 0x9d82f0, legs: 0x2b2440, shoe: 0xe9e4ff, long: 1, extra: [[-4.4, 8, -4.4, 4.4, 8.7, 4.4, 0xf0417d], [-5, 4, -1, -4.2, 6, 1, 0xf3ac70], [4.2, 4, -1, 5, 6, 1, 0xf3ac70]] },
  { name: 'Explorer', skin: 0xd99b6c, hair: 0x5a3820, eye: 0x2c4a2a, top: 0xb08a54, sleeve: 0xc7a26b, legs: 0x6b5638, shoe: 0x3d2a1c, extra: [[-6, 7.4, -6, 6, 8.2, 6, 0x8a6a3c], [-4.3, 8, -4.3, 4.3, 10.5, 4.3, 0x9c7a48]] },
  { name: 'Farmer', skin: 0xf0bf95, hair: 0xc98a3a, eye: 0x2f5fa0, top: 0xc8453c, sleeve: 0xc8453c, legs: 0x3f64a8, shoe: 0x4a3424, bib: 0x3f64a8, extra: [[-6.5, 7.2, -6.5, 6.5, 7.9, 6.5, 0xe8c766], [-4, 7.9, -4, 4, 10, 4, 0xf0d37a]] },
  { name: 'Knight', cut: 'metal', skin: 0xe8b48c, hair: 0xa8b0c0, eye: 0x203050, top: 0xb4bccb, sleeve: 0x8f98aa, legs: 0x767f92, shoe: 0x4d5464, extra: [[-4.5, 5.6, -4.6, 4.5, 8.6, 4.5, 0xb4bccb], [-4.6, 0, -4.6, -2.6, 6, 4.5, 0xa0a8b8], [2.6, 0, -4.6, 4.6, 6, 4.5, 0xa0a8b8], [-0.7, 8.6, -3, 0.7, 11.4, 4, 0xd8344a]] },
  { name: 'Ninja', skin: 0xe6b893, hair: 0x23202e, eye: 0x111111, top: 0x2c2838, sleeve: 0x23202e, legs: 0x23202e, shoe: 0x16141c, long: 1, extra: [[-4.3, 0, -4.4, 4.3, 3, 4.3, 0x2c2838], [-4.4, 5.6, -4.5, 4.4, 7, 4.4, 0xc8344a], [1.5, 1, 4.2, 3, 6, 5.2, 0xc8344a]] },
  { name: 'Pirate', skin: 0xdba274, hair: 0x2a1c16, eye: 0x2a1c16, top: 0xefe6d6, sleeve: 0xefe6d6, legs: 0x4a2f52, shoe: 0x2a1c16, bib: 0x9c2f3c, extra: [[-4.4, 6, -4.4, 4.4, 8.7, 4.4, 0xc23a3a], [0.6, 3, -4.5, 3.4, 5.2, -4, 0x1a1418], [-4.4, 6.2, -4.45, 4.4, 6.9, -4.3, 0x1a1418]] },
  { name: 'Scientist', skin: 0xf3c7a8, hair: 0x8a5a34, eye: 0x2d7a5a, top: 0xf2f4f8, sleeve: 0xf2f4f8, legs: 0x5a6478, shoe: 0x2f3440, bib: 0x58b0c8, extra: [[-3.6, 3, -4.6, -0.7, 5.2, -4.1, 0x9fe0ee], [0.7, 3, -4.6, 3.6, 5.2, -4.1, 0x9fe0ee], [-0.7, 4, -4.5, 0.7, 4.6, -4.1, 0x3a3f4c]] },
  { name: 'Wizard', skin: 0xefc3a0, hair: 0xe8e8f0, eye: 0x3a5ad0, top: 0x3c3a9c, sleeve: 0x4a48b8, legs: 0x2f2d7c, shoe: 0x8a6a3c, extra: [[-6, 7.3, -6, 6, 8.1, 6, 0x34328c], [-4, 8, -4, 4, 10.5, 4, 0x3c3a9c], [-2.8, 10.5, -2.5, 2.4, 13, 2.8, 0x4a48b8], [-1.4, 13, -1, 1, 15.2, 1.6, 0x5a58cc], [-4.1, 8.1, -4.1, 4.1, 9, 4.1, 0xf0c850], [-3, -4, -5, 3, 1.8, -4, 0xe8e8f0]] }
];
for (const s of SKINS) { // cloth, hair and a painted face for every character
  const c = k => hex(s[k]), low = (k, f) => c(k).map(v => v * f), cut = s.cut || 'cloth', seen = {}, W = [250, 250, 252], blush = [Math.min(255, c('skin')[0] + 6), c('skin')[1] * .8, c('skin')[2] * .8];
  s.tex = {
    skin: Hide.add('skin', c('skin')), hair: Hide.add('hair', c('hair')), sleeve: Hide.add(cut, c('sleeve'), [[0, 6, 16, 1, low('sleeve', .72)]]), legs: Hide.add(cut, c('legs'), [[0, 4, 16, 1, low('legs', .8)]]), shoe: Hide.add('skin', c('shoe'), [[0, 2, 16, 1, low('shoe', .6)]]), belt: Hide.add('cloth', low('legs', .7)), buckle: Hide.add('cloth', low('legs', .7), [[3, 0, 2, 2, [246, 206, 96]]]),
    face: Hide.add('skin', c('skin'), [[1, 3, 1, 2, W], [6, 3, 1, 2, W], [2, 3, 1, 2, c('eye')], [5, 3, 1, 2, c('eye')], [1, 2, 2, 1, low('hair', .75)], [5, 2, 2, 1, low('hair', .75)], [3, 5, 2, 1, low('skin', .84)], [1, 5, 1, 1, blush], [6, 5, 1, 1, blush], [3, 6, 2, 1, low('skin', .56)]]),
    top: Hide.add(cut, c('top')), chest: Hide.add(cut, c('top'), [[2, 0, 4, 1, low('top', .66)], [3, 1, 2, 1, low('top', .66)], [3, 2, 1, 14, low('top', .82)], [5, 3, 2, 2, low('top', .74)], [4, 4, 1, 1, [246, 214, 120]], [4, 7, 1, 1, [246, 214, 120]]]), bib: s.bib && Hide.add('cloth', c('bib'), [[0, 0, 1, 1, [246, 214, 120]], [4, 0, 1, 1, [246, 214, 120]]])
  };
  for (const q of s.extra) q[6] = seen[q[6]] ??= Hide.add(cut, hex(q[6]));
}
const ARMOR_HIDE = Object.fromEntries([['leather', [150, 92, 52]], ['iron', [208, 210, 216]], ['bronze', [206, 136, 64]], ['steel', [122, 134, 150]], ['diamond', [92, 222, 222]]].map(([k, c]) => [k, Hide.add('skin', c, [[0, 0, 16, 1, c.map(v => v * .7)], [0, 15, 16, 1, c.map(v => v * .7)], [0, 0, 1, 16, c.map(v => v * .8)]])]));
function drawPlayer(o, s, x, y, z, yaw, pitch, walk, swing, light, sit = false, armor = null) {
  const base = M4.mul(M4.move(x, y, z, 0.05), M4.ry(-yaw)), sw = Math.sin(walk) * 0.75, X = s.tex, B = (m, x0, y0, z0, x1, y1, z1, t, f) => o.box(x0, y0, z0, x1, y1, z1, t, m, light, f); let hand;
  const head = M4.chain(base, M4.move(0, 24, 0), M4.rx(-pitch));
  const A = armor?.map(k => k && ARMOR_HIDE[k]) || []; // helmet, chestplate, leggings, boots
  if (A[0]) { B(head, -4.6, 6.4, -4.6, 4.6, 8.7, 4.6, A[0]); B(head, -4.6, 1.5, .3, 4.6, 6.4, 4.6, A[0]); for (const e of [-1, 1]) B(head, e < 0 ? -4.6 : 3.9, 1.5, -4.6, e < 0 ? -3.9 : 4.6, 6.4, .3, A[0]); }
  if (A[1]) B(base, -4.5, 12.6, -2.5, 4.5, 24.4, 2.5, A[1]); if (A[2]) B(base, -4.4, 11.4, -2.4, 4.4, 13.7, 2.4, A[2]);
  B(head, -4, 0, -4, 4, 8, 4, X.skin, X.face); B(head, -4.2, 6.1, -4.2, 4.2, 8.2, 4.2, X.hair); B(head, -4.2, s.long ? -1 : 2.5, 0, 4.2, 6.1, 4.3, X.hair); B(head, -4.25, 4, -4.25, -3, 6.1, 0, X.hair); B(head, 3, 4, -4.25, 4.25, 6.1, 0, X.hair);
  for (const q of s.extra) B(head, ...q);
  B(base, -4, 12, -2, 4, 24, 2, X.top, X.chest); B(base, -4.1, 12, -2.1, 4.1, 13.4, 2.1, X.belt, X.buckle); if (s.bib) B(base, -2.4, 13.4, -2.15, 2.4, 20.5, -2, X.bib);
  for (const e of [-1, 1]) {
    const l = M4.chain(base, M4.move(e * 2, 12, 0), M4.rx(sit ? 1.45 : -sw * e)); B(l, -1.95, -9, -2, 1.95, 0, 2, X.legs); B(l, -2.05, -12, -2.2, 2.05, -9, 2.05, X.shoe); if (A[2]) B(l, -2.35, -8.2, -2.35, 2.35, .3, 2.35, A[2]); if (A[3]) B(l, -2.4, -12.3, -2.5, 2.4, -8.6, 2.4, A[3]);
    const a = M4.chain(base, M4.move(e * 5.6, 23.5, 0), M4.rx(sit ? .7 : e > 0 ? sw - Math.sin(swing * 3.14) * -1.4 : -sw), M4.rz(e * 0.05)); B(a, -1.5, -7, -2, 1.5, .5, 2, X.sleeve); if (A[1]) B(a, -1.95, -4, -2.45, 1.95, .95, 2.45, A[1]); B(a, -1.4, -11.5, -1.9, 1.4, -7, 1.9, X.skin); if (e > 0) hand = a;
  }
  return hand;
}

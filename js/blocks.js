'use strict';
// Block and item tables, shapes and recipes.
// A cell is one number: block id in the low byte, meta (facing / state) in the high byte.

const SIDES = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]]; // side index used by every meta value
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; // face index used by the mesher
const COLORS = ['red', 'blue', 'green', 'purple', 'yellow', 'white'];
const cap = s => s[0].toUpperCase() + s.slice(1);

const BLOCKS = [{ id: 0, key: 'air', shape: 'air', walk: true }], ID = { air: 0 }, ITEMS = [], ITEM = {};

// Order matters: ids are stored in saves, so only ever append.
function block(key, name, code, o = {}) {
  const b = { id: BLOCKS.length, key, name, shape: 'cube', hard: 400, snd: 'stone', emit: 0, ...o };
  b.tex = o.tex || [key, key, key]; // side, top, bottom
  if (typeof b.tex === 'string') b.tex = [b.tex, b.tex, b.tex];
  if (b.stages) b.tex = b.stages.slice(0, 1).concat(b.stages[0], b.stages[0]);
  b.plant = b.shape === 'plant';
  b.full = b.shape === 'cube';
  b.water = b.shape === 'water';
  b.wet = b.water || !!b.waterlogged;
  b.opaque = b.full && !b.clear && !b.stained;
  b.walk = b.plant || b.water || ['air', 'ladder', 'sign', 'lever', 'button', 'plate', 'wire', 'carpet', 'lily_pad', 'torch'].includes(b.shape);
  BLOCKS.push(b); ID[key] = b.id;
  if (code) item(b.item || key, name, code, { block: b.id, flat: b.flat ?? (b.plant || ['ladder', 'pane', 'wire', 'door', 'lily_pad'].includes(b.shape)), icon: b.icon || b.tex[0], food: b.food });
  return b;
}
function item(key, name, code, o) { const i = { key, name, code, ...o }; ITEMS.push(i); ITEM[key] = i; }

{
  const pick = { tool: 'pickaxe' }, axe = { tool: 'axe', snd: 'wood' }, dig = { tool: 'shovel', snd: 'dirt' };
  const leaf = { hard: 150, snd: 'plant', leaf: true }, glass = { hard: 150, snd: 'glass', clear: true }, plant = { shape: 'plant', hard: 50, snd: 'plant' };
  block('stone', 'Stone', '1:0', { ...pick, hard: 750, level: 1 });
  block('grass', 'Grass', '2:0', { ...dig, hard: 300, tex: ['grass_dirt', 'grass', 'dirt'] });
  block('dirt', 'Dirt', '3:0', { ...dig, hard: 300 });
  block('cobblestone', 'Cobblestone', '4:0', { ...pick, hard: 700, level: 1 });
  block('wood', 'Wood Plank', '5:0', { ...axe, hard: 500 });
  block('sand', 'Sand', '12:0', { ...dig, snd: 'sand', hard: 250, falls: true });
  block('gravel', 'Gravel', '13:0', { ...dig, snd: 'sand', hard: 300, falls: true });
  block('gold_ore', 'Gold Ore', '14:0', { ...pick, hard: 900, level: 3 });
  block('iron_ore', 'Iron Ore', '15:0', { ...pick, hard: 900, level: 2 });
  block('coal_ore', 'Coal Ore', '16:0', { ...pick, hard: 750, level: 1 });
  block('diamond_ore', 'Diamond Ore', '56:0', { ...pick, hard: 1100, level: 3 });
  block('light_block', 'Light Block', '89:0', { snd: 'glass', emit: 15 });
  block('log', 'Oak Log', '17:0', { ...axe, hard: 600, tex: ['log', 'log_end', 'log_end'], axis: true });
  block('leaf', 'Leaf', '18:0', leaf);
  block('glass', 'Glass', '20:0', glass);
  block('door_bottom', 'Door', '64:0', { ...axe, shape: 'door', item: 'door', icon: 'door' });
  block('door_top', 'Door', null, { ...axe, shape: 'door' });
  block('tall_grass', 'Tall Grass', '31:1', { ...plant, hard: 100, tex: 'grass_leaf', soft: true });
  COLORS.forEach((c, i) => block(c + '_wool', cap(c) + ' Wool', '35:' + i, { snd: 'cloth' }));
  [['wood', 'Wood', axe], ['stone', 'Stone', pick], ['cobblestone', 'Cobble', pick], ['glass', 'Glass', { snd: 'glass' }]].forEach(([k, n, o], i) => {
    block(k + '_slab', n + ' Slab', '44:' + i, { ...o, shape: 'slab', tex: k });
    block(k + '_stair', n + ' Stair', '53:' + i, { ...o, shape: 'stair', tex: k });
  });
  block('bedrock', 'Bedrock', '7:0', { hard: Infinity });
  block('snow', 'Snow', '78:0', { ...dig, snd: 'sand', hard: 150 });
  block('water', 'Water', '999:0', { shape: 'water', snd: 'water', flat: true });
  block('apple', 'Apple', '100:0', { ...plant, hard: 100, food: 6 });
  item('stick', 'Stick', '101:0', { flat: true, icon: 'stick' });
  item('wood_pickaxe', 'Wood Pickaxe', '102:0', { flat: true, icon: 'wood_pickaxe', tool: 'pickaxe', tier: 1, max: 1 });
  item('wood_axe', 'Wood Axe', '103:0', { flat: true, icon: 'wood_axe', tool: 'axe', tier: 1, max: 1 });
  item('wood_shovel', 'Wood Shovel', '104:0', { flat: true, icon: 'wood_shovel', tool: 'shovel', tier: 1, max: 1 });
  item('wood_sword', 'Wood Sword', '105:0', { flat: true, icon: 'wood_sword', max: 1 });
  item('wood_hoe', 'Wood Hoe', '106:0', { flat: true, icon: 'wood_hoe', tool: 'hoe', tier: 1, max: 1 });
  block('fence', 'Fence', '85:0', { ...axe, shape: 'fence', hard: 500, tex: 'wood' });
  block('ladder', 'Ladder', '65:0', { ...axe, shape: 'ladder', hard: 200 });
  block('trapdoor', 'Trapdoor', '96:0', { ...axe, shape: 'trapdoor' });
  block('sign', 'Sign', '63:0', { ...axe, shape: 'sign', hard: 300, tex: 'wood' });
  block('glass_pane', 'Glass Pane', '160:0', { snd: 'glass', shape: 'pane', hard: 150, tex: 'glass' });
  COLORS.forEach((c, i) => block('stained_glass_' + c, cap(c) + ' Stained Glass', '95:' + i, { hard: 150, snd: 'glass', stained: true }));
  block('lever', 'Lever', '69:0', { ...pick, shape: 'lever', hard: 200, tex: 'cobblestone' });
  block('button', 'Button', '77:0', { ...pick, shape: 'button', hard: 200, tex: 'stone' });
  block('pressure_plate', 'Pressure Plate', '70:0', { ...pick, shape: 'plate', hard: 250, tex: 'stone' });
  block('signal_wire', 'Signal Wire', '55:0', { shape: 'wire', hard: 50, icon: 'wire_icon' });
  block('lamp_off', 'Signal Lamp', '123:0', { ...pick, hard: 300 });
  block('lamp_on', 'Signal Lamp', null, { ...pick, hard: 300, tex: 'light_block', emit: 15 });
  item('selection_wand', 'Selection Wand', '107:0', { flat: true, icon: 'selection_wand' });
  block('seagrass', 'Seagrass', '200:0', { ...plant, waterlogged: true });
  block('kelp', 'Kelp', '201:0', { ...plant, waterlogged: true });
  block('mud', 'Mud', '202:0', { ...dig, hard: 300 });
  block('clay', 'Clay', '203:0', { ...dig, hard: 350 });
  block('spruce_log', 'Spruce Log', '204:0', { ...axe, hard: 600, tex: ['spruce_log', 'spruce_log_end', 'spruce_log_end'], axis: true });
  block('spruce_leaf', 'Spruce Leaf', '205:0', leaf);
  block('acacia_log', 'Acacia Log', '206:0', { ...axe, hard: 600, tex: ['acacia_log', 'acacia_log_end', 'acacia_log_end'], axis: true });
  block('acacia_leaf', 'Acacia Leaf', '207:0', leaf);
  block('sandstone', 'Sandstone', '208:0', { ...pick, hard: 650 });
  block('crystal', 'Crystal', '209:0', { ...pick, hard: 500, snd: 'glass', emit: 12 });
  block('crystal_grass', 'Crystal Grass', '210:0', { ...dig, hard: 300, tex: ['crystal_grass_side', 'crystal_grass', 'dirt'] });
  block('crystal_log', 'Crystal Log', '211:0', { ...axe, hard: 600, tex: ['crystal_log', 'crystal_log_end', 'crystal_log_end'], axis: true });
  block('crystal_leaf', 'Crystal Leaf', '212:0', leaf);
  block('dry_grass', 'Dry Grass', '213:0', { ...dig, hard: 300, tex: ['dry_grass_side', 'dry_grass', 'dirt'] });
  block('mushroom', 'Mushroom', '214:0', plant);
  block('flower_yellow', 'Yellow Flower', '215:0', plant);
  block('flower_blue', 'Blue Flower', '216:0', plant);
  block('flower_purple', 'Purple Flower', '217:0', plant);
  block('cactus', 'Cactus', '218:0', { shape: 'cactus', hard: 200, snd: 'cloth', harm: true });
  block('dead_bush', 'Dead Bush', '219:0', { ...plant, soft: true });
  block('lily_pad', 'Lily Pad', '220:0', { shape: 'lily_pad', hard: 50, snd: 'plant' });
  block('coral_red', 'Red Coral', '221:0', { ...plant, waterlogged: true });
  block('coral_yellow', 'Yellow Coral', '222:0', { ...plant, waterlogged: true });
  block('coral_purple', 'Purple Coral', '223:0', { ...plant, waterlogged: true });
  block('lantern', 'Lantern', '224:0', { ...pick, shape: 'lantern', hard: 300, snd: 'glass', emit: 14 });
  block('torch', 'Torch', '225:0', { shape: 'torch', hard: 50, snd: 'wood', emit: 13 });
  block('crystal_lamp', 'Crystal Lamp', '226:0', { ...pick, hard: 300, snd: 'glass' });
  block('crystal_lamp_on', 'Crystal Lamp', null, { ...pick, hard: 300, snd: 'glass', emit: 15 });
  block('cherry_log', 'Cherry Log', '227:0', { ...axe, hard: 600, tex: ['cherry_log', 'cherry_log_end', 'cherry_log_end'], axis: true });
  block('cherry_leaf', 'Cherry Leaf', '228:0', leaf);
  block('pink_petals', 'Pink Petals', '229:0', { shape: 'carpet', hard: 50, snd: 'plant', flat: true });
  block('orange_clay', 'Orange Clay', '230:0', { ...pick, hard: 600 });
  block('red_clay', 'Red Clay', '231:0', { ...pick, hard: 600 });
  block('white_clay', 'White Clay', '232:0', { ...pick, hard: 600 });
  block('table', 'Table', '233:0', { ...axe, shape: 'table', hard: 500, tex: 'wood' });
  block('chair', 'Chair', '234:0', { ...axe, shape: 'chair', hard: 500, tex: 'wood' });
  block('bookshelf', 'Bookshelf', '235:0', { ...axe, hard: 450, tex: ['bookshelf', 'wood', 'wood'] });
  COLORS.forEach((c, i) => block('carpet_' + c, cap(c) + ' Carpet', '236:' + i, { shape: 'carpet', hard: 100, snd: 'cloth', tex: c + '_wool' }));

  // Progress
  block('furnace', 'Furnace', '61:0', { ...pick, hard: 700, tex: ['furnace_side', 'furnace_top', 'furnace_top'], front: 'furnace_front', box: 'furnace' });
  block('furnace_on', 'Furnace', null, { ...pick, hard: 700, tex: ['furnace_side', 'furnace_top', 'furnace_top'], front: 'furnace_lit', box: 'furnace', emit: 13, dull: true });
  block('chest', 'Chest', '54:0', { ...axe, shape: 'chest', hard: 500, tex: ['chest_side', 'chest_top', 'chest_top'], front: 'chest_front', box: 'chest' });
  block('iron_block', 'Iron Block', '42:0', { ...pick, hard: 1000, level: 2 });
  block('gold_block', 'Gold Block', '41:0', { ...pick, hard: 1000, level: 3 });
  block('diamond_block', 'Diamond Block', '57:0', { ...pick, hard: 1200, level: 3 });
  // Farming
  block('farmland', 'Farmland', null, { ...dig, hard: 300, tex: ['dirt', 'farmland', 'dirt'] });
  block('farmland_wet', 'Farmland', null, { ...dig, hard: 300, tex: ['dirt', 'farmland_wet', 'dirt'] });
  block('wheat_crop', 'Wheat Seeds', '295:0', { ...plant, stages: ['wheat0', 'wheat1', 'wheat2', 'wheat3'], item: 'wheat_seeds', icon: 'wheat_seeds' });
  block('carrot_crop', 'Carrot', '391:0', { ...plant, stages: ['carrot0', 'carrot1', 'carrot2', 'carrot3'], item: 'carrot', icon: 'carrot', food: 4 });

  const flat = (key, name, code, o) => item(key, name, code, { flat: true, icon: key, ...o });
  [['stone', 'Stone'], ['iron', 'Iron'], ['diamond', 'Diamond']].forEach(([k, n], i) => ['pickaxe', 'axe', 'shovel', 'hoe'].forEach((t, j) => flat(k + '_' + t, n + ' ' + cap(t), (270 + i * 4 + j) + ':0', { tool: t, tier: i + 2, max: 1 })));
  flat('coal', 'Coal', '263:0'); flat('iron_ingot', 'Iron Ingot', '265:0'); flat('gold_ingot', 'Gold Ingot', '266:0'); flat('diamond', 'Diamond', '264:0');
  flat('wheat', 'Wheat', '296:0'); flat('bread', 'Bread', '297:0', { food: 8 }); flat('egg', 'Egg', '344:0', { food: 2 }); flat('fried_egg', 'Fried Egg', '345:0', { food: 7 });
  flat('raw_fish', 'Raw Fish', '349:0', { food: 3 }); flat('cooked_fish', 'Cooked Fish', '350:0', { food: 9 }); flat('golden_apple', 'Golden Apple', '322:0', { food: 20, heal: 20 });
  flat('bucket', 'Bucket', '325:0', { max: 16 }); flat('water_bucket', 'Water Bucket', '326:0', { max: 1 }); flat('milk_bucket', 'Milk Bucket', '335:0', { max: 1, food: 6, left: 'bucket' });
  flat('shears', 'Shears', '359:0', { max: 1 }); flat('fishing_rod', 'Fishing Rod', '346:0', { max: 1 }); flat('boat', 'Boat', '333:0', { max: 1 });
}

const DROPS = { [ID.door_top]: ID.door_bottom, [ID.lamp_on]: ID.lamp_off, [ID.crystal_lamp_on]: ID.crystal_lamp, [ID.furnace_on]: ID.furnace, [ID.farmland]: ID.dirt, [ID.farmland_wet]: ID.dirt };
const ITEM_OF = {}; // block id -> item key
for (const i of ITEMS) if (i.block) ITEM_OF[i.block] = i.key;
for (const k in DROPS) ITEM_OF[k] = ITEM_OF[DROPS[k]];

const blk = cell => BLOCKS[cell & 255], meta = cell => cell >> 8, mk = (id, m = 0) => id | m << 8;
const isWater = c => (c & 255) === ID.water, isWet = c => BLOCKS[c & 255].wet;
// Water meta: 0 = source, 1..7 = flowing level, 8 = falling
const waterLevel = c => isWater(c) ? (meta(c) === 0 || meta(c) === 8 ? 8 : meta(c)) : isWet(c) ? 8 : 0;

const maxOf = k => ITEM[k].max || 64;
const isSoil = c => (c & 255) === ID.farmland || (c & 255) === ID.farmland_wet;

// What a cell leaves behind when it is broken in survival: [item, count]...
function dropsOf(c) {
  const b = blk(c), m = meta(c), ripe = b.stages && m >= 3, r = (a, z) => a + Math.floor(Math.random() * (z - a + 1));
  switch (b.id) {
    case ID.stone: return [['cobblestone', 1]];
    case ID.coal_ore: return [['coal', 1]];
    case ID.diamond_ore: return [['diamond', 1]];
    case ID.wheat_crop: return ripe ? [['wheat', r(1, 2)], ['wheat_seeds', r(1, 3)]] : [['wheat_seeds', 1]];
    case ID.carrot_crop: return [['carrot', ripe ? r(2, 4) : 1]];
    case ID.tall_grass: return Math.random() < 0.3 ? [['tall_grass', 1], ['wheat_seeds', 1]] : [['tall_grass', 1]];
    case ID.leaf: return Math.random() < 0.1 ? [['leaf', 1], ['apple', 1]] : [['leaf', 1]];
  }
  return ITEM_OF[b.id] ? [[ITEM_OF[b.id], 1]] : [];
}

// Fast lookups for the mesher and the light pass
const OPAQUE = new Uint8Array(256), EMIT = new Uint8Array(256), DIM = new Uint8Array(256);
for (const b of BLOCKS) { OPAQUE[b.id] = b.opaque ? 1 : 0; EMIT[b.id] = b.emit || 0; DIM[b.id] = b.leaf ? 2 : b.wet ? 2 : b.opaque ? 99 : 0; }

// ---------- Shapes: boxes are [x0,y0,z0,x1,y1,z1] in block units ----------
const FULL = [[0, 0, 0, 1, 1, 1]];
const mid = (w, y0, h = w) => [0.5 - w / 2, y0, 0.5 - h / 2, 0.5 + w / 2, 1, 0.5 + h / 2];
function panel(side, t, y0 = 0, y1 = 1, i = 0) {
  return [[i, y0, 1 - t, 1 - i, y1, 1], [0, y0, i, t, y1, 1 - i], [i, y0, 0, 1 - i, y1, t], [1 - t, y0, i, 1, y1, 1 - i]][side];
}
function arm(side, hw, y0, y1, s) {
  const a = 0.5 - hw, b = 0.5 + hw;
  return [[a, y0, 0.5 + s, b, y1, 1], [0, y0, a, 0.5 - s, y1, b], [a, y0, 0, b, y1, 0.5 - s], [0.5 + s, y0, a, 1, y1, b]][side];
}
const legs = (d, top) => [-1, 1].flatMap(x => [-1, 1].map(z => [0.5 + x * d - 0.0625, 0, 0.5 + z * d - 0.0625, 0.5 + x * d + 0.0625, top, 0.5 + z * d + 0.0625]));
const WIRED = new Set(['wire', 'lever', 'button', 'plate', 'door', 'trapdoor']);
const wired = b => WIRED.has(b.shape) || b.id === ID.lamp_off || b.id === ID.lamp_on || b.id === ID.crystal_lamp || b.id === ID.crystal_lamp_on;

// near(side) returns the neighbouring cell on that side
function shapeBoxes(b, m, near) {
  const link = ok => [0, 1, 2, 3].filter(s => ok(blk(near(s))));
  switch (b.shape) {
    case 'slab': return [[0, 0, 0, 1, 0.5, 1]];
    case 'stair': return [[0, 0, 0, 1, 0.5, 1], [[0, 0.5, 0.5, 1, 1, 1], [0, 0.5, 0, 0.5, 1, 1], [0, 0.5, 0, 1, 1, 0.5], [0.5, 0.5, 0, 1, 1, 1]][m & 3]];
    case 'door': return [panel(m >= 4 ? (m + 1) & 3 : m & 3, 0.1875)];
    case 'fence': {
      const o = [[0.375, 0, 0.375, 0.625, 1, 0.625]];
      for (const s of link(n => n.shape === 'fence' || n.full)) o.push(arm(s, 0.0625, 0.4, 0.55, 0.125), arm(s, 0.0625, 0.75, 0.9, 0.125));
      return o;
    }
    case 'pane': {
      let s = link(n => n.shape === 'pane' || n.full); if (!s.length) s = [1, 3];
      return [mid(0.125, 0), ...s.map(k => arm(k, 0.0625, 0, 1, 0.0625))];
    }
    case 'ladder': return [panel(m & 3, 0.0625)];
    case 'trapdoor': return m & 4 ? [panel(m & 3, 0.1875)] : [[0, 0, 0, 1, 0.1875, 1]];
    case 'sign': {
      if (m < 4) return [panel(m, 0.08, 0.25, 0.85)];
      return [[0.45, 0, 0.45, 0.55, 0.45, 0.55], m & 1 ? [0.46, 0.45, 0, 0.54, 0.95, 1] : [0, 0.45, 0.46, 1, 0.95, 0.54]];
    }
    case 'lever': {
      const [sx, , sz] = SIDES[m & 3], off = m & 4 ? 0.15 : -0.15, o = [sx ? [0.25, 0, 0.31, 0.75, 0.12, 0.69] : [0.31, 0, 0.25, 0.69, 0.12, 0.75]];
      for (const [k, y0, y1] of [[off * 0.4, 0.12, 0.38], [off, 0.38, 0.62]]) { const x = 0.5 + sx * k, z = 0.5 + sz * k; o.push([x - 0.05, y0, z - 0.05, x + 0.05, y1, z + 0.05]); }
      return o;
    }
    case 'button': return [panel(m & 3, m & 4 ? 0.0625 : 0.125, 0.375, 0.625, 0.3125)];
    case 'plate': return [[0.0625, 0, 0.0625, 0.9375, m & 1 ? 0.03125 : 0.0625, 0.9375]];
    case 'wire': {
      let s = link(wired); if (!s.length) s = [0, 1, 2, 3];
      return [[0.375, 0, 0.375, 0.625, 0.0625, 0.625], ...s.map(k => arm(k, 0.125, 0, 0.0625, 0.125))];
    }
    case 'carpet': return [[0, 0, 0, 1, 0.0625, 1]];
    case 'lily_pad': return [[0, -0.13, 0, 1, -0.11, 1]]; // rests on the lowered water surface
    case 'chest': return [[0.0625, 0, 0.0625, 0.9375, 0.875, 0.9375]];
    case 'cactus': return [[0.0625, 0, 0.0625, 0.9375, 1, 0.9375]];
    case 'lantern': return [[0.3125, 0, 0.3125, 0.6875, 0.4375, 0.6875], [0.4375, 0.4375, 0.4375, 0.5625, 0.5625, 0.5625]];
    case 'torch': return m < 4 ? [panel(m, 0.125, 0.2, 0.8, 0.4375)] : [[0.4375, 0, 0.4375, 0.5625, 0.625, 0.5625]];
    case 'table': return [[0, 0.875, 0, 1, 1, 1], ...legs(0.4375, 0.875)];
    case 'chair': return [[0.125, 0.4375, 0.125, 0.875, 0.5625, 0.875], ...legs(0.3125, 0.4375), panel(m & 3, 0.125, 0.5625, 1, 0.125)];
    case 'plant': return [[0.15, 0, 0.15, 0.85, 0.85, 0.85]];
  }
  return FULL;
}
function solidBoxes(b, m, near) {
  if (b.walk) return [];
  if (b.shape === 'fence') return [[0.375, 0, 0.375, 0.625, 1.5, 0.625], ...[0, 1, 2, 3].filter(s => { const n = blk(near(s)); return n.shape === 'fence' || n.full; }).map(s => arm(s, 0.125, 0, 1.5, 0.125))];
  return shapeBoxes(b, m, near);
}

// ---------- Recipes: [result, count, [ingredient, count]...] ----------
const RECIPES = [
  ['wood', 4, ['log', 1]], ['wood', 4, ['spruce_log', 1]], ['wood', 4, ['acacia_log', 1]], ['wood', 4, ['crystal_log', 1]], ['wood', 4, ['cherry_log', 1]],
  ['stick', 4, ['wood', 1]], ['wood_pickaxe', 1, ['wood', 3], ['stick', 1]], ['wood_axe', 1, ['wood', 3], ['stick', 1]], ['wood_shovel', 1, ['wood', 1], ['stick', 1]],
  ['wood_sword', 1, ['wood', 2], ['stick', 1]], ['wood_hoe', 1, ['wood', 2], ['stick', 1]],
  ['coal', 1, ['coal_ore', 1]], ['diamond', 1, ['diamond_ore', 1]], ['torch', 4, ['stick', 1], ['coal', 1]], ['lantern', 1, ['torch', 1], ['iron_ingot', 1]], ['crystal_lamp', 1, ['crystal', 1], ['signal_wire', 2]],
  ['furnace', 1, ['cobblestone', 8]], ['chest', 1, ['wood', 8]],
  ...[['stone', 'cobblestone'], ['iron', 'iron_ingot'], ['diamond', 'diamond']].flatMap(([k, m]) => [[k + '_pickaxe', 1, [m, 3], ['stick', 2]], [k + '_axe', 1, [m, 3], ['stick', 2]], [k + '_shovel', 1, [m, 1], ['stick', 2]], [k + '_hoe', 1, [m, 2], ['stick', 2]]]),
  ['bucket', 1, ['iron_ingot', 3]], ['shears', 1, ['iron_ingot', 2]], ['fishing_rod', 1, ['stick', 3], ['white_wool', 1]], ['boat', 1, ['wood', 5]], ['bread', 1, ['wheat', 3]], ['golden_apple', 1, ['apple', 1], ['gold_ingot', 4]],
  ...['iron', 'gold'].flatMap(k => [[k + '_block', 1, [k + '_ingot', 9]], [k + '_ingot', 9, [k + '_block', 1]]]), ['diamond_block', 1, ['diamond', 9]], ['diamond', 9, ['diamond_block', 1]],
  ['door', 1, ['wood', 6]], ['fence', 3, ['wood', 4], ['stick', 2]], ['ladder', 3, ['stick', 7]], ['trapdoor', 2, ['wood', 6]], ['sign', 3, ['wood', 6], ['stick', 1]],
  ['wood_slab', 6, ['wood', 3]], ['wood_stair', 4, ['wood', 6]], ['stone_slab', 6, ['stone', 3]], ['stone_stair', 4, ['stone', 6]],
  ['cobblestone_slab', 6, ['cobblestone', 3]], ['cobblestone_stair', 4, ['cobblestone', 6]], ['cobblestone', 1, ['stone', 1]],
  ['table', 1, ['wood', 3], ['stick', 2]], ['chair', 1, ['wood', 2], ['stick', 2]], ['bookshelf', 1, ['wood', 6]],
  ['sandstone', 1, ['sand', 4]], ['glass', 2, ['sand', 2], ['coal', 1]], ['glass_pane', 16, ['glass', 6]],
  ['lever', 1, ['stick', 1], ['cobblestone', 1]], ['button', 1, ['stone', 1]], ['pressure_plate', 1, ['stone', 2]], ['signal_wire', 8, ['iron_ingot', 1]], ['lamp_off', 1, ['glass', 1], ['coal', 2]],
  ['yellow_wool', 1, ['flower_yellow', 2]], ['blue_wool', 1, ['flower_blue', 2]], ['purple_wool', 1, ['flower_purple', 2]], ['red_wool', 1, ['mushroom', 2]], ['green_wool', 1, ['cactus', 1]], ['white_wool', 1, ['tall_grass', 4]],
  ...COLORS.map(c => ['carpet_' + c, 3, [c + '_wool', 2]]), ...COLORS.map(c => ['stained_glass_' + c, 8, ['glass', 8], [c + '_wool', 1]])
].map(([out, n, ...need]) => ({ out, n, need }));

// Furnace: what turns into what, and how many items one piece of fuel cooks
const SMELT = { iron_ore: 'iron_ingot', gold_ore: 'gold_ingot', sand: 'glass', cobblestone: 'stone', raw_fish: 'cooked_fish', egg: 'fried_egg', clay: 'white_clay', log: 'coal', spruce_log: 'coal', acacia_log: 'coal', cherry_log: 'coal' };
const FUEL = { coal: 8, coal_ore: 8, crystal: 16, wood: 1, log: 2, spruce_log: 2, acacia_log: 2, cherry_log: 2, crystal_log: 2, stick: 0.5 };

// Chests found in the world: [item, min, max, chance], picked by the structure number kept in the chest's meta
const LOOT = [[],
  [['bread', 1, 3, .7], ['wheat_seeds', 2, 6, .8], ['carrot', 1, 3, .5], ['apple', 1, 4, .6], ['stick', 2, 8, .5], ['fishing_rod', 1, 1, .2]],
  [['coal', 3, 10, .9], ['iron_ore', 2, 6, .7], ['torch', 4, 12, .8], ['stone_pickaxe', 1, 1, .4], ['gold_ore', 1, 3, .25], ['bread', 1, 2, .4]],
  [['iron_ingot', 2, 6, .8], ['gold_ingot', 1, 4, .5], ['diamond', 1, 2, .3], ['carrot', 1, 4, .4], ['bucket', 1, 1, .35], ['signal_wire', 4, 12, .5]],
  [['gold_ingot', 2, 7, .9], ['diamond', 1, 3, .5], ['golden_apple', 1, 1, .4], ['crystal_lamp', 1, 2, .4], ['iron_ingot', 1, 5, .6]],
  [['boat', 1, 1, .5], ['raw_fish', 1, 4, .7], ['fishing_rod', 1, 1, .5], ['lantern', 1, 2, .5], ['iron_ingot', 1, 3, .5]]
];
const FEED = { cow: 'wheat', sheep: 'wheat', chicken: 'wheat_seeds', duck: 'wheat_seeds', rabbit: 'carrot', deer: 'apple' };

const ACHIEVEMENTS = ['iron_age', 'harvest', 'breeder', 'angler', 'sailor', 'treasure', 'first_break', 'first_place', 'builder_100', 'diamond_miner', 'deep_diver', 'sky_high', 'first_day_cycle', 'first_swim'];

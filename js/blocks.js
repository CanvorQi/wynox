'use strict';
// Block and item tables, shapes and recipes.
// A cell is one number: block id in the low byte, meta (facing / state) in the high byte.

const SIDES = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]]; // side index used by every meta value
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; // face index used by the mesher
const COLORS = ['red', 'blue', 'green', 'purple', 'yellow', 'white'];
const cap = s => s[0].toUpperCase() + s.slice(1);

const BLOCKS = [{ id: 0, key: 'air', shape: 'air', walk: true }], ID = { air: 0 }, ITEMS = [], ITEM = {};
// Spawn eggs: [animal, name, shell colour, spot colour]
const EGGS = [['chicken', 'Chicken', [236, 230, 220], [200, 60, 50]], ['cow', 'Cow', [110, 76, 52], [236, 232, 224]], ['sheep', 'Sheep', [240, 238, 232], [240, 180, 180]], ['deer', 'Deer', [172, 112, 66], [238, 214, 176]],
  ['rabbit', 'Rabbit', [168, 144, 116], [110, 88, 66]], ['frog', 'Frog', [98, 168, 66], [222, 218, 146]], ['duck', 'Duck', [32, 126, 74], [244, 194, 54]], ['crab', 'Crab', [214, 72, 44], [40, 30, 36]],
  ['fish', 'Fish', [244, 146, 44], [240, 238, 232]], ['panda', 'Panda', [240, 238, 232], [30, 28, 32]], ['fox', 'Fox', [226, 122, 46], [246, 240, 230]], ['penguin', 'Penguin', [34, 34, 44], [240, 238, 232]],
  ['lizard', 'Magma Lizard', [70, 30, 24], [255, 150, 40]], ['butterfly', 'Butterfly', [240, 140, 40], [30, 26, 34]], ['firefly', 'Firefly', [50, 44, 40], [230, 250, 110]], ['goat', 'Goat', [226, 220, 204], [120, 104, 86]],
  ['bee', 'Bee', [240, 196, 50], [40, 30, 30]], ['turtle', 'Turtle', [76, 140, 70], [156, 196, 110]],
  ['villager', 'Villager', [150, 110, 60], [200, 150, 110]], ['shade', 'Shade', [44, 34, 64], [180, 120, 255]], ['spider', 'Spider', [52, 40, 40], [220, 40, 40]], ['ember', 'Ember', [230, 100, 30], [255, 226, 100]]];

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
  b.walk = b.plant || b.water || ['air', 'ladder', 'sign', 'lever', 'button', 'plate', 'wire', 'carpet', 'lily_pad', 'torch', 'cable'].includes(b.shape);
  BLOCKS.push(b); ID[key] = b.id;
  if (code) item(b.item || key, name, code, { block: b.id, flat: b.flat ?? (b.plant || ['ladder', 'pane', 'wire', 'door', 'lily_pad'].includes(b.shape)), icon: b.icon || b.tex[0], food: b.food });
  return b;
}
const RED_KEYS = ['lever', 'button', 'pressure_plate', 'signal_wire', 'lamp_off', 'signal_block', 'signal_torch', 'repeater', 'piston', 'sticky_piston', 'note_block', 'tnt', 'red_dust'];
const ARMOR_PARTS = [['helmet', 'Helmet', 5], ['chestplate', 'Chestplate', 8], ['leggings', 'Leggings', 7], ['boots', 'Boots', 4]]; // key, name, material needed
const ARMOR_MATS = [['leather', 'Leather', 'leather', [1, 3, 2, 1], 5], ['iron', 'Iron', 'iron_ingot', [2, 6, 5, 2], 15], ['bronze', 'Bronze', 'bronze_ingot', [2, 5, 4, 2], 12], ['steel', 'Steel', 'steel_ingot', [3, 7, 6, 3], 28], ['diamond', 'Diamond', 'diamond', [3, 8, 6, 3], 33]]; // key, name, material, defence per piece, wear
const GEAR_KEYS = ['key', 'selection_wand', 'bucket', 'water_bucket', 'shears', 'fishing_rod', 'boat', 'flint_and_steel', 'bow', 'arrow', 'map', 'filled_map'];
const DECOR_SHAPES = ['carpet', 'table', 'chair', 'lantern', 'torch', 'sign', 'pane'];
const WILD = /ore$|log$|leaf$|^(grass|dirt|sand|gravel|stone|snow|water|mud|clay|bedrock|basalt|ash|obsidian|magma|ice|packed_ice|crystal_grass|dry_grass|crystal)$/;
const MOD_IDS = ['tech', 'econ'];
const TABS = [['all', 'grass'], ['build', 'cobblestone'], ['decor', 'lantern'], ['nature', 'flower_yellow'], ['red', 'red_dust'], ['gear', 'iron_pickaxe'], ['food', 'bread'], ['stuff', 'iron_ingot'], ['eggs', 'spawn_cow'], ['tech', 'grinder'], ['econ', 'sell_box']];
function tabOf(i) { // which creative tab an item is listed under
  const b = i.block != null && BLOCKS[i.block]; if (i.mod) return i.mod;
  if (i.spawn) return 'eggs'; if (RED_KEYS.includes(i.key)) return 'red'; if (i.tool || i.dmg || i.armor || GEAR_KEYS.includes(i.key)) return 'gear'; if (i.food) return 'food'; if (!b) return 'stuff';
  if (['plant', 'cactus', 'lily_pad', 'bamboo'].includes(b.shape) || WILD.test(i.key) || ['fallen_leaves', 'pink_petals'].includes(i.key)) return 'nature';
  if (DECOR_SHAPES.includes(b.shape) || /wool|stained|_clay$|lamp|light_block|bookshelf|furnace|chest|enchant|^bed$/.test(i.key)) return 'decor';
  return 'build';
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
  item('wood_sword', 'Wood Sword', '105:0', { flat: true, icon: 'wood_sword', max: 1, dmg: 4 });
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

  // Volcanic, bamboo, autumn and glacier biomes
  block('basalt', 'Basalt', '240:0', { ...pick, hard: 800, level: 1, tex: ['basalt', 'basalt_top', 'basalt_top'], axis: true });
  block('ash', 'Ash', '241:0', { ...dig, snd: 'sand', hard: 200, falls: true });
  block('obsidian', 'Obsidian', '49:0', { ...pick, hard: 2500, level: 3 });
  block('magma', 'Magma', '242:0', { ...pick, hard: 500, emit: 10 });
  block('bamboo', 'Bamboo', '243:0', { shape: 'bamboo', hard: 100, snd: 'plant', tool: 'axe' });
  block('bamboo_planks', 'Bamboo Planks', '244:0', { ...axe, hard: 450 });
  block('autumn_leaf', 'Autumn Leaf', '245:0', leaf);
  block('red_autumn_leaf', 'Red Autumn Leaf', '246:0', leaf);
  block('fallen_leaves', 'Fallen Leaves', '247:0', { shape: 'carpet', hard: 50, snd: 'plant', flat: true });
  block('packed_ice', 'Packed Ice', '174:0', { ...pick, hard: 500, snd: 'glass' });
  block('ice', 'Ice', '79:0', { ...pick, hard: 300, snd: 'glass' });
  // Fire and explosives
  block('tnt', 'TNT', '46:0', { hard: 50, snd: 'plant', tex: ['tnt_side', 'tnt_top', 'tnt_bottom'] });
  block('tnt_lit', 'TNT', null, { hard: 50, snd: 'plant', tex: ['tnt_lit', 'tnt_top', 'tnt_bottom'], emit: 12 });
  block('fire', 'Fire', null, { ...plant, hard: 0, snd: 'plant', emit: 15, harm: true, soft: true });
  flat('flint', 'Flint', '318:0'); flat('key', 'Key', '1004:0', { max: 1 });
  [['copper', 'Copper'], ['tin', 'Tin'], ['aluminium', 'Aluminium'], ['bronze', 'Bronze'], ['steel', 'Steel']].forEach(([k, n], i) => flat(k + '_ingot', n + ' Ingot', (1140 + i) + ':0'));
  [['copper', 'Copper'], ['tin', 'Tin'], ['iron', 'Iron'], ['gold', 'Gold'], ['aluminium', 'Aluminium']].forEach(([k, n], i) => flat(k + '_dust', n + ' Dust', (1150 + i) + ':0'));
  flat('lithium', 'Lithium Crystal', '1160:0'); flat('copper_wire', 'Copper Wire', '1161:0'); flat('circuit', 'Circuit Board', '1162:0'); flat('motor', 'Motor', '1163:0');
  [['bronze', 'Bronze', 3, 5.5], ['steel', 'Steel', 4, 6.5]].forEach(([k, n, tier, dmg], i) => { ['pickaxe', 'axe', 'shovel'].forEach((t, j) => flat(k + '_' + t, n + ' ' + cap(t), (1170 + i * 4 + j) + ':0', { tool: t, tier, max: 1 })); flat(k + '_sword', n + ' Sword', (1173 + i * 4) + ':0', { dmg, max: 1 }); });
  [['copper', 'Copper'], ['steel', 'Steel'], ['aluminium', 'Aluminium']].forEach(([k, n], i) => flat(k + '_plate', n + ' Plate', (1181 + i) + ':0'));
  flat('flour', 'Flour', '1184:0'); flat('processor', 'Processor', '1185:0'); flat('speed_module', 'Speed Module', '1186:0', { max: 16 });
  flat('paper', 'Paper', '1190:0'); flat('book', 'Book', '1191:0', { max: 1, book: true });
  flat('guide_tech', 'Tech Mod Guide', '1192:0', { max: 1, guide: 'tech' }); flat('guide_econ', 'Economy Mod Guide', '1193:0', { max: 1, guide: 'econ' });
  flat('drill', 'Electric Drill', '1180:0', { tool: 'drill', tier: 4, max: 1 }); flat('flint_and_steel', 'Flint and Steel', '259:0', { max: 1 });
  EGGS.forEach(([t, n], i) => flat('spawn_' + t, n + ' Spawn Egg', '383:' + i, { spawn: t }));
  [['stone', 'Stone'], ['iron', 'Iron'], ['diamond', 'Diamond']].forEach(([k, n], i) => flat(k + '_sword', n + ' Sword', '268:' + (i + 1), { max: 1, dmg: 5 + i }));
  flat('raw_meat', 'Raw Meat', '363:0', { food: 3 }); flat('cooked_meat', 'Cooked Meat', '364:0', { food: 8 });
  [['chicken', 'Chicken', 2, 6], ['mutton', 'Mutton', 2, 7], ['rabbit', 'Rabbit', 2, 5], ['venison', 'Venison', 3, 8], ['duck', 'Duck', 2, 6], ['crab', 'Crab Meat', 2, 6]].forEach(([k, n, a, b], i) => { flat('raw_' + k, 'Raw ' + n, (1210 + i * 2) + ':0', { food: a }); flat('cooked_' + k, 'Cooked ' + n, (1211 + i * 2) + ':0', { food: b }); });
  flat('baked_potato', 'Baked Potato', '1222:0', { food: 6 }); flat('grilled_corn', 'Grilled Corn', '1223:0', { food: 6 }); flat('bowl', 'Bowl', '1224:0');
  for (const [k, n, food, i] of [['mushroom_stew', 'Mushroom Stew', 7, 0], ['fish_soup', 'Fish Soup', 10, 1], ['meat_stew', 'Meat Stew', 12, 2], ['salad', 'Salad', 8, 3], ['honey_bowl', 'Bowl of Honey', 6, 4]]) flat(k, n, (1225 + i) + ':0', { food, left: 'bowl', max: 16, ...(k === 'honey_bowl' ? { heal: 4 } : {}) });
  flat('honeycomb', 'Honeycomb', '1230:0'); flat('cookie', 'Cookie', '1231:0', { food: 2 }); flat('pumpkin_pie', 'Pumpkin Pie', '1232:0', { food: 8 });
  // Archery, maps and enchanting
  flat('string', 'String', '1240:0'); flat('feather', 'Feather', '1241:0'); flat('bow', 'Bow', '1242:0', { max: 1, bow: true }); flat('arrow', 'Arrow', '1243:0');
  flat('map', 'Empty Map', '1244:0'); flat('filled_map', 'Map', '1245:0', { max: 1, map: true });
  // Armor: four pieces in five materials
  flat('leather', 'Leather', '1247:0');
  ARMOR_MATS.forEach(([mat, name, , pts, mult], m) => ARMOR_PARTS.forEach(([part, pname], i) => flat(mat + '_' + part, name + ' ' + pname, (1250 + m * 4 + i) + ':0', { max: 1, armor: pts[i], part: i, mat, dur: mult * [11, 16, 15, 13][i] })));
  // Red ore circuits
  block('red_ore', 'Red Ore', '73:0', { ...pick, hard: 900, level: 2 });
  flat('red_dust', 'Red Dust', '331:0');
  block('signal_block', 'Signal Block', '152:0', { ...pick, hard: 500, emit: 4 });
  block('signal_torch', 'Signal Torch', '76:0', { shape: 'torch', hard: 50, snd: 'wood', emit: 7 });
  block('signal_torch_off', 'Signal Torch', null, { shape: 'torch', hard: 50, snd: 'wood' });
  block('repeater', 'Repeater', '356:0', { ...pick, shape: 'repeater', hard: 50, tex: ['stone', 'repeater', 'stone'] });
  block('repeater_on', 'Repeater', null, { ...pick, shape: 'repeater', hard: 50, tex: ['stone', 'repeater_on', 'stone'] });
  block('piston', 'Piston', '33:0', { ...pick, shape: 'piston', hard: 500, tex: 'piston_side' });
  block('sticky_piston', 'Sticky Piston', '29:0', { ...pick, shape: 'piston', hard: 500, tex: 'sticky_side' });
  block('piston_head', 'Piston', null, { ...pick, shape: 'piston_head', hard: 500, tex: 'piston_top' });
  block('note_block', 'Note Block', '25:0', { ...axe, hard: 400 });
  block('checkpoint', 'Checkpoint', '1001:0', { hard: Infinity, snd: 'glass', emit: 10 });
  block('finish', 'Finish', '1002:0', { hard: Infinity, snd: 'glass', emit: 12 });
  block('locked_door', 'Locked Door', '1003:0', { hard: Infinity, snd: 'glass' });
  // Food: crops, a wild berry bush, pumpkins, beehives and cake
  const crop = (k, n, code, item, food) => block(k + '_crop', n, code, { ...plant, stages: [0, 1, 2, 3].map(s => k + s), item, icon: item, food });
  crop('potato', 'Potato', '1200:0', 'potato', 1); crop('tomato', 'Tomato', '1201:0', 'tomato', 3); crop('corn', 'Corn', '1202:0', 'corn', 2); crop('pumpkin', 'Pumpkin Seeds', '1203:0', 'pumpkin_seeds');
  block('berry_bush', 'Berries', '1204:0', { ...plant, stages: [0, 1, 2, 3].map(s => 'berry' + s), bush: true, item: 'berries', icon: 'berries', food: 2 });
  block('pumpkin', 'Pumpkin', '1205:0', { ...axe, hard: 300, snd: 'plant', tex: ['pumpkin_side', 'pumpkin_top', 'pumpkin_top'] });
  block('beehive', 'Beehive', '1206:0', { ...axe, hard: 300, hive: true, tex: ['beehive_side', 'beehive_top', 'beehive_top'] });
  block('beehive_full', 'Beehive', null, { ...axe, hard: 300, hive: true, tex: ['beehive_full_side', 'beehive_top', 'beehive_top'] });
  block('cake', 'Cake', '1207:0', { hard: 100, snd: 'cloth', shape: 'cake', flat: true, icon: 'cake_icon', tex: ['cake_side', 'cake_top', 'cake_bottom'] });
  // Tech mod
  const steel = { ...pick, hard: 700, snd: 'glass' }, machine = (m, p) => ({ ...steel, box: 'machine', machine: m, power: p, tex: [m + '_side', 'machine_top', 'machine_top'], front: m + '_front' });
  block('copper_ore', 'Copper Ore', '1100:0', { ...pick, hard: 800, level: 2 }); block('tin_ore', 'Tin Ore', '1101:0', { ...pick, hard: 800, level: 2 });
  block('bauxite_ore', 'Bauxite Ore', '1102:0', { ...pick, hard: 850, level: 2 }); block('lithium_ore', 'Lithium Ore', '1103:0', { ...pick, hard: 950, level: 3, emit: 6 });
  block('copper_block', 'Copper Block', '1104:0', { ...pick, hard: 900, level: 2 }); block('bronze_block', 'Bronze Block', '1105:0', { ...pick, hard: 900, level: 2 }); block('steel_block', 'Steel Block', '1106:0', { ...pick, hard: 1200, level: 2 });
  block('steel_beam', 'Steel Beam', '1107:0', { ...pick, hard: 1000, tex: ['steel_beam', 'steel_beam_end', 'steel_beam_end'], axis: true });
  for (const [c, n, i] of [['gray', 'Gray', 0], ['white', 'White', 1], ['yellow', 'Yellow', 2], ['blue', 'Blue', 3]]) block('concrete_' + c, n + ' Concrete', (1108 + i) + ':0', { ...pick, hard: 700 });
  block('industrial_glass', 'Industrial Glass', '1112:0', { ...glass, hard: 600 }); block('panel_lamp', 'Panel Lamp', '1113:0', { ...pick, hard: 300, snd: 'glass', emit: 15 });
  block('cable', 'Copper Cable', '1114:0', { shape: 'cable', hard: 100, snd: 'cloth', power: 'cable', tex: 'cable' });
  block('coal_generator', 'Coal Generator', '1115:0', machine('generator', 'gen'));
  block('solar_panel', 'Solar Panel', '1116:0', { ...steel, shape: 'panel', power: 'gen', tex: ['machine_top', 'solar_top', 'machine_top'] });
  block('wind_turbine', 'Wind Turbine', '1117:0', { ...steel, power: 'gen', tex: ['turbine_side', 'machine_top', 'machine_top'] });
  block('battery', 'Battery', '1118:0', { ...steel, power: 'store', tex: ['battery_side', 'battery_top', 'battery_top'] });
  block('grinder', 'Grinder', '1119:0', machine('grinder', 'use')); block('electric_furnace', 'Electric Furnace', '1120:0', machine('efurnace', 'use')); block('charger', 'Charging Station', '1121:0', machine('charger', 'use'));
  block('conveyor', 'Conveyor Belt', '1122:0', { ...steel, hard: 300, shape: 'belt', belt: true, tex: ['belt_side', 'belt_top', 'machine_top'] });
  block('pipe', 'Item Pipe', '1123:0', { ...steel, hard: 200, shape: 'pipe', tex: 'pipe' }); block('extractor', 'Extractor Pipe', '1124:0', { ...steel, hard: 200, shape: 'pipe', pull: true, tex: 'extractor' });
  // Economy mod
  block('sell_box', 'Sell Box', '1130:0', { ...axe, hard: 500, box: 'chest', tex: ['sell_box_side', 'sell_box_top', 'sell_box_top'] });
  // Tech mod, automation
  block('wire_mill', 'Wire Mill', '1125:0', machine('mill', 'use')); block('press', 'Metal Press', '1126:0', machine('press', 'use')); block('assembler', 'Assembler', '1127:0', machine('assembler', 'use'));
  block('robot_arm', 'Robot Arm', '1128:0', { ...steel, hard: 300, shape: 'arm', power: 'use', machine: 'arm', tex: ['arm_side', 'arm_top', 'machine_top'] });
  block('sorter', 'Sorter Pipe', '1129:0', { ...steel, hard: 200, shape: 'pipe', box: 'machine', machine: 'sorter', tex: 'sorter' });
  block('counter', 'Fill Counter', '1132:0', { ...steel, counter: true, tex: ['counter_side', 'counter_top', 'machine_top'] });
  block('big_battery', 'Large Battery', '1133:0', { ...steel, power: 'big', tex: ['big_battery_side', 'battery_top', 'battery_top'] });
  block('market', 'Market Terminal', '1131:0', { ...steel, tex: ['market_side', 'machine_top', 'machine_top'], front: 'market_front' });
  block('enchant_table', 'Enchanting Table', '1246:0', { ...pick, hard: 1500, level: 2, emit: 7, tex: ['enchant_side', 'enchant_top', 'obsidian'] });
  block('bed', 'Bed', '1248:0', { ...axe, hard: 200, snd: 'cloth', shape: 'bed', flat: true, icon: 'bed_icon', tex: ['bed_side', 'bed_top', 'wood'] });
  block('grave', 'Grave', null, { hard: 200, box: 'chest', tex: ['grave_side', 'grave_top', 'grave_top'] });
}

const DROPS = { [ID.door_top]: ID.door_bottom, [ID.lamp_on]: ID.lamp_off, [ID.crystal_lamp_on]: ID.crystal_lamp, [ID.furnace_on]: ID.furnace, [ID.farmland]: ID.dirt, [ID.farmland_wet]: ID.dirt, [ID.tnt_lit]: ID.tnt, [ID.signal_torch_off]: ID.signal_torch, [ID.repeater_on]: ID.repeater };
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
    case ID.potato_crop: return [['potato', ripe ? r(2, 4) : 1]];
    case ID.tomato_crop: return [['tomato', ripe ? r(2, 3) : 1]];
    case ID.corn_crop: return [['corn', ripe ? r(1, 3) : 1]];
    case ID.pumpkin_crop: return ripe ? [['pumpkin', 1], ['pumpkin_seeds', r(1, 2)]] : [['pumpkin_seeds', 1]];
    case ID.berry_bush: return [['berries', ripe ? r(2, 4) : 1]];
    case ID.beehive_full: return [['beehive', 1], ['honeycomb', 2]];
    case ID.cake: return m ? [] : [['cake', 1]];
    case ID.tall_grass: { const q = Math.random(); return q < 0.25 ? [['tall_grass', 1], ['wheat_seeds', 1]] : q < 0.31 ? [['tall_grass', 1], [['potato', 'tomato', 'corn'][r(0, 2)], 1]] : [['tall_grass', 1]]; } // sometimes a wild potato, tomato or corn
    case ID.leaf: return Math.random() < 0.1 ? [['leaf', 1], ['apple', 1]] : [['leaf', 1]];
    case ID.red_ore: return [['red_dust', r(4, 5)]];
    case ID.piston_head: return [];
    case ID.lithium_ore: return [['lithium', 1 + (Math.random() < .5)]];
    case ID.gravel: return Math.random() < 0.15 ? [['flint', 1]] : [['gravel', 1]];
  }
  return ITEM_OF[b.id] ? [[ITEM_OF[b.id], 1]] : [];
}

// Fast lookups for the mesher and the light pass
const OPAQUE = new Uint8Array(256), EMIT = new Uint8Array(256), DIM = new Uint8Array(256);
for (const b of BLOCKS) { OPAQUE[b.id] = b.opaque ? 1 : 0; EMIT[b.id] = b.emit || 0; DIM[b.id] = b.leaf ? 2 : b.wet ? 2 : b.opaque ? 99 : 0; }
// What fire can catch: wood, leaves, plants, wool and explosives
const FLAME = new Uint8Array(256);
for (const b of BLOCKS) FLAME[b.id] = b.leaf || (b.plant && !b.waterlogged && b.key !== 'fire') || /(^|_)(log|wool)$|^carpet_|^wood(_slab|_stair)?$/.test(b.key)
  || ['tnt', 'bamboo', 'bamboo_planks', 'fallen_leaves', 'pink_petals', 'bookshelf', 'table', 'chair', 'fence', 'ladder', 'trapdoor'].includes(b.key) ? 1 : 0;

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
const WIRED = new Set(['wire', 'lever', 'button', 'plate', 'door', 'trapdoor', 'repeater', 'piston']);
const WIRED_IDS = new Set(['counter', 'lamp_off', 'lamp_on', 'crystal_lamp', 'crystal_lamp_on', 'signal_block', 'signal_torch', 'signal_torch_off', 'note_block', 'tnt'].map(k => ID[k]));
const wired = b => WIRED.has(b.shape) || WIRED_IDS.has(b.id);
// a box that runs from a to b along direction d (the rest of the cell is inset by s)
const along = (d, a, b, s = 0) => { const lo = [s, s, s], hi = [1 - s, 1 - s, 1 - s]; for (let k = 0; k < 3; k++) if (d[k]) { lo[k] = d[k] > 0 ? a : 1 - b; hi[k] = d[k] > 0 ? b : 1 - a; } return [...lo, ...hi]; };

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
    case 'cable': { let s = link(n => !!n.power); if (!s.length) s = [1, 3]; return [[0.375, 0, 0.375, 0.625, 0.1875, 0.625], ...s.map(k => arm(k, 0.09, 0, 0.15, 0.125))]; }
    case 'pipe': return [[0.3125, 0, 0.3125, 0.6875, 0.375, 0.6875], ...link(n => n.shape === 'pipe' || !!n.box).map(k => arm(k, 0.125, 0.0625, 0.3125, 0.1875))];
    case 'panel': return [[0, 0, 0, 1, 0.25, 1]];
    case 'bed': return [[0, 0, 0, 1, 0.5625, 1]];
    case 'cake': return [[0.0625, 0, 0.0625, 0.9375 - (m % 6) * 0.145, 0.5, 0.9375]]; // a slice goes each time it is eaten
    case 'arm': { const f = m & 3; return [[0.15, 0, 0.15, 0.85, 0.25, 0.85], [0.4, 0.25, 0.4, 0.6, 0.75, 0.6], arm(f, 0.07, 0.62, 0.74, 0.1), arm(f, 0.13, 0.42, 0.62, 0.36)]; } // base, pole, boom and the claw over the box in front
    case 'belt': { const [sx, , sz] = SIDES[m & 3], rail = sx ? [[0, 0.125, 0, 1, 0.1875, 0.0625], [0, 0.125, 0.9375, 1, 0.1875, 1]] : [[0, 0.125, 0, 0.0625, 0.1875, 1], [0.9375, 0.125, 0, 1, 0.1875, 1]], c = 0.5 + 0.3 * (sx || sz), tip = sx ? [c - .06, 0.125, 0.4, c + .06, 0.16, 0.6] : [0.4, 0.125, c - .06, 0.6, 0.16, c + .06]; return [[0, 0, 0, 1, 0.125, 1], ...rail, tip]; } // rails along the way it runs, a bump at the front
    case 'lily_pad': return [[0, -0.13, 0, 1, -0.11, 1]]; // rests on the lowered water surface
    case 'chest': return [[0.0625, 0, 0.0625, 0.9375, 0.875, 0.9375]];
    case 'cactus': return [[0.0625, 0, 0.0625, 0.9375, 1, 0.9375]];
    case 'lantern': return [[0.3125, 0, 0.3125, 0.6875, 0.4375, 0.6875], [0.4375, 0.4375, 0.4375, 0.5625, 0.5625, 0.5625]];
    case 'torch': return m < 4 ? [panel(m, 0.125, 0.2, 0.8, 0.4375)] : [[0.4375, 0, 0.4375, 0.5625, 0.625, 0.5625]];
    case 'table': return [[0, 0.875, 0, 1, 1, 1], ...legs(0.4375, 0.875)];
    case 'chair': return [[0.125, 0.4375, 0.125, 0.875, 0.5625, 0.875], ...legs(0.3125, 0.4375), panel(m & 3, 0.125, 0.5625, 1, 0.125)];
    case 'plant': return [[0.15, 0, 0.15, 0.85, 0.85, 0.85]];
    case 'bamboo': return [[0.375, 0, 0.375, 0.625, 1, 0.625]];
    case 'repeater': { const [sx, , sz] = SIDES[m & 3], t = (k, h) => [0.4375 + sx * k, 0.125, 0.4375 + sz * k, 0.5625 + sx * k, h, 0.5625 + sz * k]; return [[0, 0, 0, 1, 0.125, 1], t(0.3, 0.4375), t(-0.3 + (m >> 2 & 3) * 0.1, 0.3125)]; } // tall pin points out, short pin shows the delay
    case 'piston': { const d = DIRS[m & 7]; return m & 8 ? [along(d, 0, 0.75)] : [along(d, 0, 0.75, 0.03), along(d, 0.75, 1)]; }
    case 'piston_head': { const d = DIRS[m & 7]; return [along(d, 0.75, 1), along(d, 0, 0.75, 0.375)]; }
  }
  return FULL;
}
function solidBoxes(b, m, near) {
  if (b.walk) return [];
  if (b.shape === 'belt') return [[0, 0, 0, 1, 0.125, 1]]; // rails and the arrow bump do not snag what it carries
  if (b.shape === 'fence') return [[0.375, 0, 0.375, 0.625, 1.5, 0.625], ...[0, 1, 2, 3].filter(s => { const n = blk(near(s)); return n.shape === 'fence' || n.full; }).map(s => arm(s, 0.125, 0, 1.5, 0.125))];
  return shapeBoxes(b, m, near);
}

// ---------- Recipes: [result, count, [ingredient, count]...] ----------
const RECIPES = [
  ['wood', 4, ['log', 1]], ['wood', 4, ['spruce_log', 1]], ['wood', 4, ['acacia_log', 1]], ['wood', 4, ['crystal_log', 1]], ['wood', 4, ['cherry_log', 1]], ['bamboo_planks', 1, ['bamboo', 4]], ['stick', 2, ['bamboo', 2]],
  ['stick', 4, ['wood', 1]], ['wood_pickaxe', 1, ['wood', 3], ['stick', 1]], ['wood_axe', 1, ['wood', 3], ['stick', 1]], ['wood_shovel', 1, ['wood', 1], ['stick', 1]],
  ['wood_sword', 1, ['wood', 2], ['stick', 1]], ['wood_hoe', 1, ['wood', 2], ['stick', 1]],
  ['coal', 1, ['coal_ore', 1]], ['diamond', 1, ['diamond_ore', 1]], ['torch', 4, ['stick', 1], ['coal', 1]], ['lantern', 1, ['torch', 1], ['iron_ingot', 1]], ['crystal_lamp', 1, ['crystal', 1], ['signal_wire', 2]],
  ['furnace', 1, ['cobblestone', 8]], ['chest', 1, ['wood', 8]],
  ['signal_wire', 2, ['red_dust', 1]], ['signal_block', 1, ['red_dust', 9]], ['red_dust', 9, ['signal_block', 1]], ['signal_torch', 1, ['stick', 1], ['red_dust', 1]],
  ['repeater', 1, ['signal_torch', 2], ['red_dust', 1], ['stone', 3]], ['piston', 1, ['wood', 3], ['cobblestone', 4], ['iron_ingot', 1], ['red_dust', 1]], ['sticky_piston', 1, ['piston', 1], ['clay', 1]], ['note_block', 1, ['wood', 8], ['red_dust', 1]],
  ['flint_and_steel', 1, ['flint', 1], ['iron_ingot', 1]], ['stone_sword', 1, ['cobblestone', 2], ['stick', 1]], ['iron_sword', 1, ['iron_ingot', 2], ['stick', 1]], ['diamond_sword', 1, ['diamond', 2], ['stick', 1]], ['tnt', 1, ['sand', 4], ['coal', 4], ['flint', 1]], ['packed_ice', 1, ['ice', 4]],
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
  ...COLORS.map(c => ['carpet_' + c, 3, [c + '_wool', 2]]), ...COLORS.map(c => ['stained_glass_' + c, 8, ['glass', 8], [c + '_wool', 1]]),
  // Tech mod
  ['bronze_ingot', 4, ['copper_ingot', 3], ['tin_ingot', 1]], ['copper_wire', 3, ['copper_ingot', 1]], ['cable', 6, ['copper_wire', 3], ['white_wool', 1]], ['circuit', 1, ['copper_wire', 2], ['red_dust', 2], ['aluminium_ingot', 1]],
  ['motor', 1, ['steel_ingot', 2], ['copper_wire', 4]], ['battery', 1, ['lithium', 4], ['steel_ingot', 2], ['circuit', 1]], ['coal_generator', 1, ['furnace', 1], ['motor', 1], ['copper_ingot', 4]],
  ['solar_panel', 1, ['glass', 3], ['circuit', 1], ['aluminium_ingot', 2]], ['wind_turbine', 1, ['motor', 1], ['aluminium_ingot', 4], ['steel_ingot', 2]], ['grinder', 1, ['motor', 1], ['steel_ingot', 4], ['flint', 2]],
  ['electric_furnace', 1, ['furnace', 1], ['circuit', 1], ['copper_wire', 4]], ['charger', 1, ['circuit', 1], ['lithium', 2], ['steel_ingot', 2]], ['conveyor', 6, ['motor', 1], ['bronze_ingot', 3], ['white_wool', 3]],
  ['pipe', 8, ['bronze_ingot', 3], ['glass', 2]], ['extractor', 1, ['pipe', 1], ['circuit', 1]], ['drill', 1, ['motor', 1], ['steel_ingot', 3], ['diamond', 1], ['lithium', 2], ['circuit', 1]],
  ...['bronze', 'steel'].flatMap(m => [[m + '_pickaxe', 1, [m + '_ingot', 3], ['stick', 2]], [m + '_axe', 1, [m + '_ingot', 3], ['stick', 2]], [m + '_shovel', 1, [m + '_ingot', 1], ['stick', 2]], [m + '_sword', 1, [m + '_ingot', 2], ['stick', 1]], [m + '_block', 1, [m + '_ingot', 9]], [m + '_ingot', 9, [m + '_block', 1]]]),
  ['copper_block', 1, ['copper_ingot', 9]], ['copper_ingot', 9, ['copper_block', 1]], ['steel_beam', 4, ['steel_ingot', 3]], ['concrete_gray', 8, ['sand', 4], ['gravel', 4]],
  ['concrete_white', 8, ['concrete_gray', 8], ['white_wool', 1]], ['concrete_yellow', 8, ['concrete_gray', 8], ['flower_yellow', 1]], ['concrete_blue', 8, ['concrete_gray', 8], ['flower_blue', 1]],
  ['industrial_glass', 4, ['glass', 4], ['steel_ingot', 1]], ['panel_lamp', 2, ['industrial_glass', 1], ['lithium', 1], ['copper_wire', 1]],
  // Economy mod
  ['wire_mill', 1, ['motor', 1], ['steel_ingot', 4], ['copper_ingot', 2]], ['press', 1, ['motor', 1], ['steel_ingot', 5], ['iron_block', 1]],
  ['processor', 1, ['circuit', 2], ['gold_ingot', 1], ['lithium', 1], ['steel_plate', 1]], ['assembler', 1, ['steel_plate', 4], ['circuit', 2], ['motor', 1]],
  ['robot_arm', 1, ['steel_plate', 2], ['motor', 1], ['circuit', 1]], ['sorter', 2, ['pipe', 2], ['circuit', 1]], ['counter', 1, ['circuit', 1], ['red_dust', 2], ['copper_plate', 2]],
  ['speed_module', 1, ['processor', 1], ['red_dust', 4], ['copper_plate', 2]], ['big_battery', 1, ['battery', 4], ['processor', 1], ['steel_plate', 4]],
  ['guide_tech', 1, ['book', 1], ['copper_ingot', 1]], ['guide_econ', 1, ['book', 1], ['gold_ingot', 1]],
  ['sell_box', 1, ['chest', 1], ['gold_ingot', 1]], ['market', 1, ['iron_ingot', 4], ['glass', 1], ['red_dust', 2]],
  // Food
  ['bowl', 4, ['wood', 3]], ['pumpkin_seeds', 4, ['pumpkin', 1]], ['mushroom_stew', 1, ['bowl', 1], ['mushroom', 2]], ['fish_soup', 1, ['bowl', 1], ['cooked_fish', 1], ['potato', 1], ['carrot', 1]],
  ['meat_stew', 1, ['bowl', 1], ['cooked_meat', 1], ['potato', 1], ['carrot', 1]], ['meat_stew', 1, ['bowl', 1], ['cooked_mutton', 1], ['potato', 1], ['carrot', 1]], ['meat_stew', 1, ['bowl', 1], ['cooked_venison', 1], ['potato', 1], ['carrot', 1]],
  ['salad', 1, ['bowl', 1], ['tomato', 1], ['carrot', 1], ['corn', 1]], ['honey_bowl', 1, ['bowl', 1], ['honeycomb', 2]], ['cookie', 8, ['wheat', 2], ['honeycomb', 1]],
  ['pumpkin_pie', 1, ['pumpkin', 1], ['egg', 1], ['honeycomb', 1]], ['cake', 1, ['wheat', 3], ['egg', 2], ['honeycomb', 2], ['berries', 2]], ['beehive', 1, ['wood', 6], ['flower_yellow', 3]],
  ['paper', 3, ['bamboo', 3]], ['paper', 2, ['wheat', 3]], ['book', 1, ['paper', 3], ['white_wool', 1]],
  ['string', 4, ['white_wool', 1]], ['bow', 1, ['stick', 3], ['string', 3]], ['arrow', 4, ['flint', 1], ['stick', 1], ['feather', 1]], ['map', 1, ['paper', 8], ['coal', 1]], ['bed', 1, ['white_wool', 3], ['wood', 3]],
  ...ARMOR_MATS.flatMap(([mat, , fix]) => ARMOR_PARTS.map(([part, , n]) => [mat + '_' + part, 1, [fix, n]])), ['enchant_table', 1, ['book', 1], ['diamond', 2], ['obsidian', 4]]
].map(([out, n, ...need]) => ({ out, n, need }));

// Grinder: one ore gives two dusts
const MILL = { copper_ingot: ['copper_wire', 4] }, PRESS = { copper_ingot: ['copper_plate', 1], steel_ingot: ['steel_plate', 1], aluminium_ingot: ['aluminium_plate', 1] };
const GRIND = { wheat: ['flour', 1], copper_ore: ['copper_dust', 2], tin_ore: ['tin_dust', 2], iron_ore: ['iron_dust', 2], gold_ore: ['gold_dust', 2], bauxite_ore: ['aluminium_dust', 2], cobblestone: ['gravel', 1], gravel: ['sand', 1], crystal: ['lithium', 1] };

// Which mod each item belongs to: without that mod a world never shows, makes or sells it
for (const [mod, keys] of [['tech', ['copper_ore', 'tin_ore', 'bauxite_ore', 'lithium_ore', 'copper_block', 'bronze_block', 'steel_block', 'steel_beam', 'concrete_gray', 'concrete_white', 'concrete_yellow', 'concrete_blue', 'industrial_glass', 'panel_lamp', 'cable', 'coal_generator', 'solar_panel', 'wind_turbine', 'battery', 'grinder', 'electric_furnace', 'charger', 'conveyor', 'pipe', 'extractor',
  'copper_ingot', 'tin_ingot', 'aluminium_ingot', 'bronze_ingot', 'steel_ingot', 'copper_dust', 'tin_dust', 'iron_dust', 'gold_dust', 'aluminium_dust', 'lithium', 'copper_wire', 'circuit', 'motor', 'bronze_pickaxe', 'bronze_axe', 'bronze_shovel', 'bronze_sword', 'steel_pickaxe', 'steel_axe', 'steel_shovel', 'steel_sword', 'drill',
  'wire_mill', 'press', 'assembler', 'robot_arm', 'sorter', 'counter', 'big_battery', 'copper_plate', 'steel_plate', 'aluminium_plate', 'flour', 'processor', 'speed_module', 'guide_tech']], ['econ', ['sell_box', 'market', 'guide_econ']]]) for (const k of keys) ITEM[k].mod = mod;
// Tool wear: how many uses before it breaks, and what repairs it
for (const [mat, dur, fix] of [['wood', 60, 'wood'], ['stone', 132, 'cobblestone'], ['iron', 250, 'iron_ingot'], ['bronze', 320, 'bronze_ingot'], ['diamond', 1560, 'diamond'], ['steel', 1100, 'steel_ingot']])
  for (const t of ['pickaxe', 'axe', 'shovel', 'hoe', 'sword']) if (ITEM[mat + '_' + t]) Object.assign(ITEM[mat + '_' + t], { dur, fix });
Object.assign(ITEM.shears, { dur: 238, fix: 'iron_ingot' }); Object.assign(ITEM.fishing_rod, { dur: 64, fix: 'stick' }); Object.assign(ITEM.flint_and_steel, { dur: 64, fix: 'flint' }); Object.assign(ITEM.bow, { dur: 384, fix: 'string' }); for (const [mat, , fix] of ARMOR_MATS) for (const [part] of ARMOR_PARTS) ITEM[mat + '_' + part].fix = fix;
for (const mat of ['bronze', 'steel']) for (const [part] of ARMOR_PARTS) ITEM[mat + '_' + part].mod = 'tech';
// Experience and enchanting
const xpNeed = L => L < 15 ? 2 * L + 7 : L < 30 ? 5 * L - 38 : 9 * L - 158; // points from level L to the next
const ORE_XP = { coal_ore: 1, red_ore: 2, diamond_ore: 5 }, SMELT_XP = { iron_ingot: .7, gold_ingot: 1, steel_ingot: 1, copper_ingot: .5, tin_ingot: .5, aluminium_ingot: .7, glass: .1 };
const ENCH_KEYS = ['eff', 'unb', 'fort', 'sharp', 'loot', 'power', 'prot'], ROMAN = ['', 'I', 'II', 'III'];
const enchPool = it => !it ? [] : it.armor ? ['prot', 'unb'] : it.bow ? ['power', 'unb'] : it.tool === 'sword' || it.dmg ? ['sharp', 'loot', 'unb'] : ['pickaxe', 'axe', 'shovel', 'drill'].includes(it.tool) ? ['eff', 'fort', 'unb'] : it.dur ? ['unb'] : [];
// Tech levels: with the Economy mod on in survival, these are bought at the market terminal
for (const [lvl, keys] of [[2, ['solar_panel', 'wind_turbine', 'battery', 'electric_furnace', 'charger', 'drill', 'panel_lamp', 'circuit', 'extractor']], [3, ['assembler', 'robot_arm', 'sorter', 'counter', 'processor']], [4, ['speed_module', 'big_battery']]]) for (const k of keys) ITEM[k].lvl = lvl;

// Furnace: what turns into what, and how many items one piece of fuel cooks
const SMELT = { potato: 'baked_potato', corn: 'grilled_corn', raw_chicken: 'cooked_chicken', raw_mutton: 'cooked_mutton', raw_rabbit: 'cooked_rabbit', raw_venison: 'cooked_venison', raw_duck: 'cooked_duck', raw_crab: 'cooked_crab', flour: 'bread', copper_ore: 'copper_ingot', tin_ore: 'tin_ingot', bauxite_ore: 'aluminium_ingot', copper_dust: 'copper_ingot', tin_dust: 'tin_ingot', iron_dust: 'iron_ingot', gold_dust: 'gold_ingot', aluminium_dust: 'aluminium_ingot', iron_ingot: 'steel_ingot', raw_meat: 'cooked_meat', iron_ore: 'iron_ingot', gold_ore: 'gold_ingot', sand: 'glass', cobblestone: 'stone', raw_fish: 'cooked_fish', egg: 'fried_egg', clay: 'white_clay', log: 'coal', spruce_log: 'coal', acacia_log: 'coal', cherry_log: 'coal' };
const FUEL = { bamboo: 0.25, bamboo_planks: 1, coal: 8, coal_ore: 8, crystal: 16, wood: 1, log: 2, spruce_log: 2, acacia_log: 2, cherry_log: 2, crystal_log: 2, stick: 0.5 };

// Chests found in the world: [item, min, max, chance], picked by the structure number kept in the chest's meta
const LOOT = [[],
  [['bread', 1, 3, .7], ['wheat_seeds', 2, 6, .8], ['carrot', 1, 3, .5], ['apple', 1, 4, .6], ['stick', 2, 8, .5], ['fishing_rod', 1, 1, .2], ['potato', 1, 4, .5], ['tomato', 1, 3, .4], ['pumpkin_seeds', 1, 3, .3], ['bowl', 1, 2, .3]],
  [['coal', 3, 10, .9], ['iron_ore', 2, 6, .7], ['torch', 4, 12, .8], ['stone_pickaxe', 1, 1, .4], ['gold_ore', 1, 3, .25], ['bread', 1, 2, .4]],
  [['iron_ingot', 2, 6, .8], ['gold_ingot', 1, 4, .5], ['diamond', 1, 2, .3], ['carrot', 1, 4, .4], ['bucket', 1, 1, .35], ['signal_wire', 4, 12, .5]],
  [['gold_ingot', 2, 7, .9], ['diamond', 1, 3, .5], ['golden_apple', 1, 1, .4], ['crystal_lamp', 1, 2, .4], ['iron_ingot', 1, 5, .6]],
  [['boat', 1, 1, .5], ['raw_fish', 1, 4, .7], ['fishing_rod', 1, 1, .5], ['lantern', 1, 2, .5], ['iron_ingot', 1, 3, .5]],
  [['diamond', 1, 3, .6], ['gold_ingot', 3, 8, .8], ['obsidian', 2, 6, .6], ['flint_and_steel', 1, 1, .5], ['tnt', 1, 3, .5], ['golden_apple', 1, 1, .3]], // 6 volcano fortress
  [['gold_ingot', 2, 6, .8], ['diamond', 1, 2, .35], ['iron_ingot', 2, 5, .6], ['raw_fish', 2, 5, .6], ['boat', 1, 1, .3], ['golden_apple', 1, 1, .2]], // 7 shipwreck
  [['bamboo', 4, 12, .8], ['diamond', 1, 2, .4], ['gold_ingot', 1, 4, .6], ['red_dust', 4, 10, .6], ['sticky_piston', 1, 1, .3]], // 8 bamboo temple
  [['diamond', 2, 5, .8], ['gold_block', 1, 2, .5], ['golden_apple', 1, 2, .5], ['red_dust', 6, 16, .7], ['iron_sword', 1, 1, .4]] // 9 pyramid treasure
];
// Villager jobs: [name key, robe colour, wanted item, count, given item, count]; gold is what they pay and ask for
const VILLAGER_JOBS = [['farmer', [150, 110, 60], 'wheat', 10, 'gold_ingot', 1], ['fisher', [60, 120, 170], 'raw_fish', 6, 'gold_ingot', 1], ['butcher', [236, 232, 220], 'raw_meat', 6, 'gold_ingot', 1],
  ['smith', [70, 70, 80], 'gold_ingot', 5, 'diamond', 1], ['cleric', [150, 60, 160], 'gold_ingot', 2, 'golden_apple', 1], ['engineer', [190, 50, 50], 'gold_ingot', 1, 'red_dust', 8]];
// What an animal leaves when it dies: [item, min, max]
const MOB_DROPS = { chicken: [['raw_chicken', 1, 1], ['feather', 0, 2]], cow: [['raw_meat', 1, 3], ['leather', 0, 2]], sheep: [['raw_mutton', 1, 2], ['white_wool', 1, 1]], deer: [['raw_venison', 1, 3]], goat: [['raw_meat', 1, 2]], rabbit: [['raw_rabbit', 0, 1]],
  duck: [['raw_duck', 1, 1]], crab: [['raw_crab', 0, 1]], fish: [['raw_fish', 1, 1]], penguin: [['raw_fish', 0, 1]], panda: [['bamboo', 1, 3]], turtle: [['seagrass', 1, 2]], lizard: [['coal', 0, 1]],
  shade: [['coal', 0, 2], ['iron_ingot', 0, 1]], spider: [['string', 0, 2], ['white_wool', 0, 1], ['flint', 0, 1]], ember: [['coal', 1, 2], ['flint', 0, 1]] };
const FEED = { cow: 'wheat', sheep: 'wheat', chicken: 'wheat_seeds', duck: 'wheat_seeds', rabbit: 'carrot', deer: 'apple', panda: 'bamboo', fox: 'egg', penguin: 'raw_fish', lizard: 'coal', goat: 'wheat', turtle: 'seagrass', bee: 'flower_yellow' };

const ACHIEVEMENTS = ['iron_age', 'harvest', 'breeder', 'angler', 'sailor', 'treasure', 'first_break', 'first_place', 'builder_100', 'diamond_miner', 'deep_diver', 'sky_high', 'first_day_cycle', 'first_swim',
  'first_night', 'first_kill', 'monster_hunter', 'bowyer', 'archer', 'sniper', 'enchanter', 'level_10', 'level_30', 'cartographer', 'visit_village', 'visit_fort', 'visit_pyramid', 'visit_pagoda', 'visit_ship', 'globetrotter',
  'chef', 'beekeeper', 'sweet_tooth', 'diamond_tools', 'steel_tools', 'gravedigger', 'rich', 'suit_up', 'sweet_dreams'];

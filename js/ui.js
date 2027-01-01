'use strict';
// Menus, HUD, inventory and chat. Game state lives in game.js (G), this file only shows and edits it.
const $ = s => document.querySelector(s);
const SPLASHES = ['100% Handmade!', 'Apples Are Real!', 'Try Flying!', 'Stacks of 64!', 'Fall Damage Included!', 'Chickens Are Innocent!', 'Beware of Dungeons!', 'Pick Your Seed!', 'Cozy Mode On!', 'Collect Achievements!', 'Press F to Fly!', 'Press R to Eat!', 'Try /gamemode!', 'Structures Are Hidden!', 'The Light Block Glows!', 'Not Real, But Cozy!', 'Block by Block!', 'Now in Your Browser!'];

const UI = {
  cur: null, held: null, make: { mode: 'survival', type: 'perlin', biome: 'plains', mods: [] }, seen: {},

  show(id) {
    this.cur = id;
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
    document.body.classList.toggle('playing', !!G.live);
    if (id === 'games') this.games(); if (id === 'pause') $('#p-restart').hidden = !G.game;
    if (id === 'worlds') this.worlds(); if (id === 'settings') this.settings(); if (id === 'achievements') this.achievements(); if (id === 'skins') $('#k-name').textContent = SKINS[Settings.v.skin].name;
    if (id !== 'inventory') { $('#held').hidden = true; this.box = null; }
  },
  toast(text, cls = '') { const d = document.createElement('div'); d.className = cls; d.textContent = text; $('#toasts').append(d); while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove(); d.onanimationend = () => d.remove(); },
  log(...lines) { for (const l of lines) { const d = document.createElement('div'); d.textContent = l; $('#log').append(d); } while ($('#log').children.length > 14) $('#log').firstChild.remove(); },

  // ---------- Slots ----------
  slot(s, tag = 'button') { const e = document.createElement(tag); e.className = 'slot'; if (tag === 'button') e.type = 'button'; this.fillSlot(e, s); return e; },
  fillSlot(e, s) {
    const key = s ? s.k + '|' + (s.n || '') + '|' + Math.round(s.e || 0) : ''; if (e.dataset.key === key) return; e.dataset.key = key; e.textContent = '';
    if (!s) return e.removeAttribute('aria-label');
    const i = new Image(); i.src = Tex.icon(s.k); i.alt = ''; i.draggable = false; e.append(i); e.setAttribute('aria-label', itemName(ITEM[s.k].name));
    if (s.n > 1) { const b = document.createElement('b'); b.textContent = s.n; e.append(b); }
    if (ITEM[s.k].tool === 'drill' && s.e !== undefined) { const u = document.createElement('u'); u.style.width = s.e / DRILL_MAX * 80 + '%'; e.append(u); } // charge left
  },

  // ---------- HUD ----------
  pips() {
    const draw = (rows, pal) => { const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const g = c.getContext('2d'); rows.forEach((r, y) => [...r].forEach((k, x) => { if (pal[k]) { g.fillStyle = pal[k]; g.fillRect(x, y, 1, 1); } })); return `url(${c.toDataURL()})`; };
    const heart = ['.kk...kk..', 'kabk.kaak.', 'kbaakaaak.', 'kaaaaaack.', 'kaaaaaack.', '.kaaaack..', '..kaack...', '...kck....', '....k.....'], apple = ['.....kk...', '...kkgk...', '..kakkakk.', '.kabaaaack', '.kbaaaaack', '.kaaaaaack', '.kaaaaacck', '..kaaacck.', '...kkkkk..'];
    const half = r => r.map(l => [...l].map((c, x) => x > 4 && 'abc'.includes(c) ? 'x' : c).join('')), none = r => r.map(l => l.replace(/[abcg]/g, 'x')), bubble = ['..kkkkk...', '.kaaaaak..', 'kabbaaaak.', 'kabaaaaak.', 'kaaaaaaak.', 'kaaaaaaak.', 'kaaaaaaak.', '.kaaaaak..', '..kkkkk...'];
    const K = { k: '#120f28', x: '#3a3560' }, H = { ...K, a: '#f0416d', b: '#ffc4d4', c: '#b8244e' }, F = { ...K, a: '#e2483c', b: '#ffb09c', c: '#a82c2c', g: '#6cc04a' };
    this.pip = { hearts: [none(heart), half(heart), heart].map(r => draw(r, H)), foods: [none(apple), half(apple), apple].map(r => draw(r, F)), air: [null, null, draw(bubble, { k: '#2a4a8a', a: '#8ac4ff99', b: '#fff' })] };
    for (const id of ['hearts', 'foods', 'air']) for (let i = 0; i < 10; i++) $('#' + id).append(document.createElement('i'));
    for (let i = 0; i < 8; i++) { const e = this.slot(null, 'div'); e.onpointerdown = ev => { ev.stopPropagation(); Game.select(i); }; $('#hotbar').append(e); }
  },
  bar(id, v) { const s = id + Math.ceil(v); if (this.seen[id] === s) return; this.seen[id] = s; [...$('#' + id).children].forEach((e, i) => { const k = Math.max(0, Math.min(2, Math.ceil(v) - i * 2)); e.style.backgroundImage = this.pip[id][k] || 'none'; }); },
  hud() {
    const p = G.p, s = G.meta.mode === 'survival'; $('#bars').hidden = !s;
    if (s) { this.bar('hearts', p.hp); this.bar('foods', p.food); this.bar('air', p.air < 10 ? p.air * 2 : 0); }
    [...$('#hotbar').children].forEach((e, i) => { this.fillSlot(e, G.hot[i]); e.classList.toggle('on', i === G.slot); });
    const h = G.hot[G.slot], k = G.slot + (h ? h.k : '') + Lang.cur;
    if (this.seen.item !== k) { this.seen.item = k; const e = $('#itemname'); e.textContent = h ? h.ti || itemName(ITEM[h.k].name) : ''; e.classList.add('on'); clearTimeout(this.nameT); this.nameT = setTimeout(() => e.classList.remove('on'), 1400); }
    if (this.box && this.cur === 'inventory') this.boxHud();
    const b = G.breaking, r = $('#ring'); r.hidden = !b; if (b) r.firstChild.style.width = Math.min(100, b.t * 100) + '%';
    $('#b-fly').hidden = $('#b-down').hidden = s; if (!s) $('#b-down').hidden = !p.fly;
  },

  // ---------- Inventory ----------
  openInventory(box = null, kind = '') {
    const c = G.meta.mode === 'creative'; this.show('inventory'); this.creative = c; this.box = box; this.boxEls = [];
    $('#i-title').textContent = box ? itemName(ITEM[kind].name) : T(c ? 'creative_inventory' : 'survival_inventory'); $('#i-find').hidden = $('#i-body').hidden = !!box; this.openBox(box); $('#i-find').placeholder = T('search'); $('#i-find').value = ''; $('#i-tip').textContent = '';
    $('#i-tabs').hidden = !c || !!box; if (c) this.tabs();
    $('#i-grid').hidden = !c; $('#i-craft').hidden = c; $('#i-pack').hidden = c; this.find(''); $('#i-body').scrollTop = 0;
    for (const [id, list] of [['#i-pack', G.pack], ['#i-hot', G.hot]]) { $(id).textContent = ''; list.forEach((s, i) => { const e = this.slot(s); this.wire(e, list, i); $(id).append(e); }); }
    this.refresh();
  },
  openBox(box) {
    const e = $('#i-box'); e.hidden = !box; e.textContent = ''; if (!box) return; const add = (i, out, label) => { const s = this.slot(box.s[i]); this.wire(s, box.s, i, out, label); this.boxEls.push([s, box.s, i]); return s; }, bar = id => { const b = document.createElement('div'), i = document.createElement('i'); b.className = id; b.append(i); return b; };
    e.className = box.t; if (box.t === 'chest') return box.s.forEach((_, i) => e.append(add(i)));
    if (box.t === 'machine') { // a slot or two, a progress bar, and the energy it holds
      e.className = 'furnace machine'; const m = box.m;
      if (m === 'sorter') return e.append(add(0, false, 'filter_slot'));
      if (m === 'generator') { const left = document.createElement('div'); left.append(bar('flame'), add(1, false, 'fuel_slot')); e.append(left); }
      else if (m === 'charger') e.append(add(0, false, 'tool_slot'), bar('arrow'));
      else if (m === 'assembler') { // pick a recipe, fill nine slots, take the result
        const col = document.createElement('div'), sel = document.createElement('select'), grid = document.createElement('div'); grid.className = 'agrid'; sel.className = 'apick';
        sel.append(new Option(T('recipe_pick'), '')); for (const r of RECIPES) if (modOn(ITEM[r.out]) && techOk(ITEM[r.out]) && ![...sel.options].some(o => o.value === r.out)) sel.append(new Option(`${itemName(ITEM[r.out].name)} (${r.need.map(([k, n]) => n + ' ' + itemName(ITEM[k].name)).join(', ')})`, r.out));
        sel.value = box.r || ''; sel.onchange = () => { box.r = sel.value || null; box.cook = 0; Sfx.play('click'); }; for (let i = 0; i < 9; i++) grid.append(add(i, false, 'input_slot'));
        col.append(sel, grid); e.append(col, bar('arrow'), add(9, true, 'result_slot'), add(10, false, 'upgrade_slot'));
      }
      else e.append(add(0, false, 'input_slot'), bar('arrow'), add(2, true, 'result_slot'), add(1, false, 'upgrade_slot'));
      const en = bar('energy'); en.title = T('energy'); e.append(en); return;
    }
    const left = document.createElement('div'); left.append(add(0, false, 'smelt_slot'), bar('flame'), add(1, false, 'fuel_slot')); e.append(left, bar('arrow'), add(2, true, 'result_slot'));
  },
  boxHud() { const b = this.box; for (const [e, l, i] of this.boxEls) this.fillSlot(e, l[i]);
    if (b.t === 'machine') { const M = MACHINE[b.m], t = b.s[0]; if (!M.cap) return; $('#i-box .energy i').style.height = Math.min(100, (b.e || 0) / M.cap * 100) + '%'; const a = $('#i-box .arrow i'), f = $('#i-box .flame i');
      if (a) a.style.width = (b.m === 'charger' ? (t?.e || 0) / DRILL_MAX * 100 : b.cook || 0) + '%'; if (f) f.style.height = (b.max ? Math.max(0, b.burn) / b.max * 100 : 0) + '%'; return; }
    if (b.t !== 'furnace') return; $('#i-box .flame i').style.height = (b.max ? Math.max(0, b.burn) / b.max * 100 : 0) + '%'; $('#i-box .arrow i').style.width = b.cook / 3 + '%'; },
  tabs() {
    const bar = $('#i-tabs'); bar.textContent = ''; this.tab = this.tab || 'all';
    for (const [t, icon] of TABS) { if (MOD_IDS.includes(t) && !hasMod(t)) continue;
      const b = document.createElement('button'), img = new Image(); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === this.tab); img.src = Tex.icon(icon); img.alt = '';
      b.append(img, T('tab_' + t)); b.onclick = () => { this.tab = t; Sfx.play('click'); this.tabs(); this.find($('#i-find').value); $('#i-body').scrollTop = 0; }; bar.append(b);
    }
  },
  find(q) {
    q = q.trim().toLocaleLowerCase(Lang.cur); const ok = i => !q || itemName(i.name).toLocaleLowerCase(Lang.cur).includes(q) || i.key.includes(q);
    if (this.creative) { $('#i-grid').textContent = ''; for (const i of ITEMS) if (ok(i) && modOn(i) && (q || this.tab === 'all' || tabOf(i) === this.tab)) { const e = this.slot({ k: i.key }); e.onclick = ev => { if (ev.shiftKey) { const f = G.hot.indexOf(null); G.hot[f < 0 ? G.slot : f] = { k: i.key }; } else this.held = this.held ? null : { k: i.key }; Sfx.play('click'); this.refresh(ev); }; this.tip(e, () => ({ k: i.key })); $('#i-grid').append(e); } return; }
    const box = $('#i-craft'); box.textContent = '';
    for (const r of RECIPES) if (ok(ITEM[r.out]) && modOn(ITEM[r.out]) && techOk(ITEM[r.out])) {
      const e = document.createElement('button'); e.type = 'button'; e.recipe = r; e.append(this.slot({ k: r.out, n: r.n }, 'div')); const n = document.createElement('span'); n.textContent = itemName(ITEM[r.out].name); e.append(n);
      for (const [k, c] of r.need) { const m = document.createElement('em'), i = new Image(); i.src = Tex.icon(k); i.alt = itemName(ITEM[k].name); i.title = i.alt; m.append(i, '×' + c); e.append(m); }
      this.tip(e, () => null, () => T('needs') + ': ' + r.need.map(([k, c]) => c + ' ' + itemName(ITEM[k].name)).join(', '));
      e.onclick = ev => { if (!Inv.craft(r)) return Sfx.play('no'); Sfx.play('craft'); this.refresh(ev); }; box.append(e);
    }
    this.refresh();
  },
  games() {
    const box = $('#g-list'); box.textContent = '';
    for (const g of GAMES) {
      const b = document.createElement('button'), rec = Mini.prog[g.id] || {}, open = Mini.open(g), img = new Image(), name = document.createElement('b'), st = document.createElement('i'), sub = document.createElement('span');
      b.type = 'button'; b.className = 'gcard'; b.disabled = !open; img.src = `assets/covers/${g.id}.webp`; img.alt = ''; name.textContent = T('game_' + g.id);
      st.textContent = '★'.repeat(rec.stars || 0) + '☆'.repeat(3 - (rec.stars || 0)); sub.textContent = !open ? T('gm_locked') : T('gdesc_' + g.kind) + (rec.best != null ? ` · ${T('gm_best')}: ${Mini.clock(rec.best)}` : '');
      b.append(img, name, st, sub); b.onclick = () => Mini.play(g.id); box.append(b);
    }
  },
  gameResult(q, win, stars, time, rec) {
    this.show('gresult'); $('#r-title').textContent = T(win ? 'gm_win' : 'gm_lose'); $('#r-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const lines = [`${T('gm_time')}: ${Mini.clock(time)}`]; if (q.kind === 'parkour' || q.kind === 'dropper') lines.push(`${T('gm_falls')}: ${q.fails}`); if (q.kind === 'defense') lines.push(`${T('gm_wave')}: ${q.wave}/${q.map.waves.length}`); if (q.map.bots) lines.push(`${T('gm_outlasted')}: ${q.out}/${q.map.bots.length}`);
    if (rec.best != null) lines.push(`${T('gm_best')}: ${Mini.clock(rec.best)}`); $('#r-info').textContent = lines.join('  ·  ');
    const next = GAMES[GAMES.indexOf(GAME[q.id]) + 1]; this.nextGame = next && next.kind === q.kind && Mini.open(next) ? next.id : null; $('#r-next').hidden = !this.nextGame; $('#r-again').focus();
  },
  tip(e, s, text) { const f = () => { const v = s(); $('#i-tip').textContent = text ? text() : v ? itemName(ITEM[v.k].name) : ''; }; e.addEventListener('pointerenter', f); e.addEventListener('focus', f); },
  wire(e, list, i, out = false, label = '') { // left: pick up, drop or merge. right: half or one. shift: send to the other bag
    this.tip(e, () => list[i], label && (() => list[i] ? itemName(ITEM[list[i].k].name) : T(label))); const boxed = this.box && list === this.box.s;
    const act = (right, shift, ev) => {
      const s = list[i], h = this.held;
      if (shift && s) {
        if (this.box) { const left = boxed ? Inv.add(s.k, s.n) : this.store(s); list[i] = left ? { k: s.k, n: left } : this.creative && !boxed ? s : null; }
        else { list[i] = null; if (!this.creative) { const other = list === G.hot ? G.pack : G.hot, left = Inv.add(s.k, s.n, [other]); if (left) list[i] = { k: s.k, n: left }; } }
      }
      else if (out) { if (!s) return; if (!h) { this.held = s; list[i] = null; } else if (!this.creative && h.k === s.k && h.n + s.n <= maxOf(s.k)) { h.n += s.n; list[i] = null; } else return; if (s.k === 'iron_ingot') Game.achieve('iron_age'); }
      else if (this.creative && right && h) { // a copy goes down, the held stack stays in hand
        if (!s) list[i] = boxed ? { k: h.k, n: 1 } : { k: h.k }; else if (boxed && s.k === h.k && s.n < maxOf(s.k)) s.n++; else return;
      }
      else if (this.creative) { list[i] = h && (boxed ? { k: h.k, n: h.n || maxOf(h.k) } : { k: h.k }); this.held = s; }
      else if (right) {
        if (!h && s) { const n = Math.ceil(s.n / 2); this.held = { k: s.k, n }; s.n -= n; if (!s.n) list[i] = null; }
        else if (h && (!s || (s.k === h.k && s.n < maxOf(s.k)))) { list[i] = { k: h.k, n: (s ? s.n : 0) + 1 }; if (!--h.n) this.held = null; }
      } else if (h && s && h.k === s.k) { const n = Math.max(0, Math.min(h.n, maxOf(s.k) - s.n)); s.n += n; h.n -= n; if (!h.n) this.held = null; }
      else { list[i] = h; this.held = s; }
      Sfx.play('click'); this.refresh(ev);
    };
    e.onclick = ev => act(false, ev.shiftKey, ev); e.oncontextmenu = ev => { ev.preventDefault(); act(true, false, ev); };
  },
  store(s) { // shift-click into the open chest or furnace, returns what is left
    const b = this.box, n = s.n || maxOf(s.k), i = SMELT[s.k] ? 0 : 1; if (b.t === 'chest' || b.t === 'machine') return Tech.fit(b, s.k, n); if (!SMELT[s.k] && !FUEL[s.k]) return n;
    const q = b.s[i]; if (q && q.k !== s.k) return n; const t = Math.min(n, maxOf(s.k) - (q ? q.n : 0)); if (t <= 0) return n; b.s[i] = { k: s.k, n: (q ? q.n : 0) + t }; return n - t;
  },
  refresh(ev) {
    if (this.cur !== 'inventory') return;
    [...$('#i-hot').children].forEach((e, i) => this.fillSlot(e, G.hot[i])); [...$('#i-pack').children].forEach((e, i) => this.fillSlot(e, G.pack[i]));
    if (this.box) this.boxHud(); if (!this.creative) for (const e of $('#i-craft').children) e.classList.toggle('no', !Inv.can(e.recipe));
    const h = $('#held'); h.hidden = !this.held; h.textContent = ''; if (this.held) h.append(this.slot(this.held, 'div')); if (ev && ev.clientX) this.drag(ev);
  },
  drag(e) { const h = $('#held'); h.style.left = e.clientX + 'px'; h.style.top = e.clientY + 'px'; },
  dropHeld() { if (this.held && G.meta.mode === 'survival') { const left = Inv.add(this.held.k, this.held.n); if (left) Game.throwItem(this.held.k, left); } this.held = null; $('#held').hidden = true; },

  // ---------- Menus ----------
  async worlds() {
    const ul = $('#worldlist'); let list = []; try { list = await Store.list(); } catch { this.toast(T('save_failed'), 'bad'); }
    ul.textContent = ''; $('#noworlds').hidden = list.length > 0; ul.hidden = !list.length;
    for (const m of list) {
      const li = document.createElement('li'), a = document.createElement('button'), n = document.createElement('strong'), s = document.createElement('small'), d = document.createElement('button');
      n.textContent = m.name; s.textContent = `${T('mode_' + m.mode).split(':')[1].trim()} · ${new Date(m.played).toLocaleDateString(Lang.cur)}`; a.append(n, s); d.textContent = T('options');
      a.onclick = () => { Sfx.play('click'); Game.enter(m); }; d.onclick = () => { this.victim = m; $('#o-name').textContent = m.name; $('#o-link').value = this.link(m); this.show('options'); }; li.append(a, d); ul.append(li);
    }
  },
  // The link carries only the seed, so a friend starts the same untouched world
  link: m => location.href.split('#')[0] + '#' + new URLSearchParams({ seed: m.seed, type: m.type, mode: m.mode, name: m.name, ...(m.biome ? { biome: m.biome } : {}), ...(m.mods?.length ? { mods: m.mods.join('.') } : {}) }),
  fromLink() {
    const q = new URLSearchParams(location.hash.slice(1)), seed = q.get('seed'); if (!seed) return; history.replaceState(null, '', location.href.split('#')[0]);
    this.make.type = WORLD_TYPES.includes(q.get('type')) ? q.get('type') : 'perlin'; this.make.biome = SOLO_BIOMES.includes(q.get('biome')) ? q.get('biome') : 'plains'; this.make.mode = q.get('mode') === 'creative' ? 'creative' : 'survival'; this.make.mods = (q.get('mods') || '').split('.').filter(k => MOD_IDS.includes(k)); $('#c-name').value = (q.get('name') || T('default_world')).slice(0, 24); $('#c-seed').value = seed.slice(0, 24); this.createLabels(); this.show('create'); this.toast(T('link_opened'));
  },
  async copyLink() { const i = $('#o-link'); try { await navigator.clipboard.writeText(i.value); } catch { i.select(); if (!document.execCommand('copy')) return; } this.toast(T('link_copied')); },
  async backup() {
    try { const t = await Store.dump(this.victim), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = this.victim.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/ +/g, '-') + '.wynox.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); this.toast(T('backup_saved')); } catch { this.toast(T('save_failed'), 'bad'); }
  },
  async load(file) { if (!file) return; try { const m = await Store.restore(await file.text()); this.toast(m.name + ': ' + T('backup_loaded')); } catch { this.toast(T('backup_bad'), 'bad'); } if (this.cur === 'worlds') this.worlds(); },
  settings() {
    const v = Settings.v, S = [['music', x => Math.round(x * 100) + '%'], ['sound', x => Math.round(x * 100) + '%'], ['fov', x => x + '°'], ['dist', x => x], ['look', x => (+x).toFixed(1)], ['res', x => Math.round(x * 100) + '%']];
    for (const [k, f] of S) { const e = $('#s-' + k); e.value = v[k]; e.nextElementSibling.textContent = f(v[k]); e.oninput = () => { v[k] = +e.value; e.nextElementSibling.textContent = f(v[k]); Game.applySettings(); }; }
    $('#s-peace').textContent = T('difficulty') + ': ' + T(v.peaceful ? 'peaceful' : 'normal');
    $('#s-swap').textContent = T('mouse') + ': ' + T(v.swap ? 'mouse_swap' : 'mouse_classic'); $('#s-clouds').textContent = T('clouds') + ': ' + T(v.clouds ? 'on' : 'off'); $('#s-shader').textContent = T('shader') + ': ' + T(SHADERS[v.shader] || SHADERS[0]); $('#s-lang').textContent = T('language') + ': ' + Lang.list.find(l => l[0] === Lang.cur)[1];
  },
  achievements() { const u = $('#achlist'); u.textContent = ''; for (const a of ACHIEVEMENTS) { const l = document.createElement('li'), s = document.createElement('strong'); s.textContent = T(`ach_${a}_name`); l.append(s, T(`ach_${a}_desc`)); if (G.ach.has(a)) l.className = 'got'; u.append(l); } },
  createLabels() { $('#c-mode').textContent = T('mode_' + this.make.mode); $('#c-type').textContent = T('type_' + this.make.type); $('#c-biome').hidden = this.make.type !== 'biome'; $('#c-biome').textContent = T('biome_label') + ' ' + T('bio_' + this.make.biome); $('#c-seed').placeholder = T('random_seed');
    const box = $('#c-mods'); box.textContent = ''; for (const { id, icon } of MODS) { const b = document.createElement('button'), i = new Image(), on = this.make.mods.includes(id); b.type = 'button'; i.src = Tex.icon(icon); i.alt = ''; b.append(i, T('mod_' + id) + ': ' + T(on ? 'on' : 'off')); b.title = T('mod_' + id + '_desc'); b.className = on ? 'on' : ''; b.onclick = () => { Sfx.play('click'); this.make.mods = on ? this.make.mods.filter(m => m !== id) : [...this.make.mods, id]; this.createLabels(); }; box.append(b); }
  },
  // ---------- Books: a guide explains its mod page by page, a plain book is yours to write in ----------
  openBook(s) { this.show('book'); this.bk = { s, page: 0 }; this.bookPage(); },
  bookPage() {
    const { s } = this.bk, it = ITEM[s.k], g = it.guide, pages = g ? T('guide_' + g) : (s.t ||= ['']), n = pages.length, i = this.bk.page = Math.max(0, Math.min(this.bk.page, n - 1));
    $('#bk-title').hidden = !!g; $('#bk-text').hidden = !!g; $('#bk-read').hidden = !g; $('#bk-add').hidden = !!g || n >= 30; $('#bk-head').textContent = g ? itemName(it.name) : s.ti || T('book_untitled');
    $('#bk-num').textContent = `${i + 1} / ${n}`; $('#bk-prev').disabled = !i; $('#bk-next').disabled = i >= n - 1;
    if (!g) { $('#bk-title').value = s.ti || ''; $('#bk-title').placeholder = T('book_title'); $('#bk-text').value = pages[i]; $('#bk-text').placeholder = T('book_write'); return; }
    const [h, p] = pages[i], r = $('#bk-read'); r.textContent = ''; const H = document.createElement('h3'), P = document.createElement('p'); H.textContent = h; P.textContent = p; r.append(H, P);
    for (const k of GUIDE_ITEMS[g][i] || []) { // each item on the page with how it is made
      const row = document.createElement('div'), b = document.createElement('b'), how = this.howMade(k); row.className = 'bk-item'; row.append(this.slot({ k }, 'div')); b.textContent = itemName(ITEM[k].name); row.append(b); if (how) { const sm = document.createElement('small'); sm.textContent = how; row.append(sm); } r.append(row);
    }
  },
  howMade(k) {
    const name = q => itemName(ITEM[q].name), r = RECIPES.find(q => q.out === k); if (r) return (r.n > 1 ? r.n + '× ← ' : '← ') + r.need.map(([q, n]) => n + ' ' + name(q)).join(' + ');
    for (const [t, m] of [[SMELT, 'efurnace'], [GRIND, 'grinder'], [MILL, 'mill'], [PRESS, 'press']]) for (const [a, b] of Object.entries(t)) if ((Array.isArray(b) ? b[0] : b) === k) return '← ' + name(a) + ' (' + T('via_' + m) + ')';
    const lo = { copper_ore: 60, tin_ore: 48, bauxite_ore: 36, lithium_ore: 16 }[k]; return lo ? T('found_below').replace('{n}', lo) : '';
  },
  // ---------- Market terminal (Economy mod) ----------
  openMarket() { this.show('market'); this.mtab ||= 'sell'; this.market(); },
  market() {
    const e = G.econ, list = $('#m-list'); $('#m-money').textContent = Econ.fmt(G.money); $('#m-rp').textContent = hasMod('tech') ? `${T('ec_rp')}: ${Math.floor(e.rp)} · ${T('lvl_' + e.lvl)}` : ''; $('#m-tabs [data-tab=research]').hidden = !hasMod('tech'); $('#m-next').textContent = T('ec_next') + ' ' + Math.ceil(e.next - e.clock) + 's';
    for (const b of document.querySelectorAll('#m-tabs button')) { b.setAttribute('aria-selected', b.dataset.tab === this.mtab); b.textContent = T('ec_tab_' + b.dataset.tab); }
    list.textContent = ''; const row = (k, n, text, buttons) => {
      const li = document.createElement('li'), s = document.createElement('span'); li.append(this.slot(k ? { k, n } : null, 'div')); s.textContent = text; li.append(s);
      for (const [label, f, off] of buttons) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.disabled = !!off; b.onclick = () => { Sfx.play('click'); f(); this.market(); }; li.append(b); } list.append(li);
    };
    const name = k => itemName(ITEM[k].name), money = x => Econ.fmt(x) + ' ◈';
    if (this.mtab === 'sell') { const have = [...new Set([...G.hot, ...G.pack].filter(Boolean).map(s => s.k))].filter(k => Econ.value(k)); if (!have.length) row(null, 0, T('ec_nothing'), []);
      for (const k of have) row(k, Inv.count(k), `${name(k)} · ${money(Econ.price(k) * .9)}`, [[T('ec_sell1'), () => Econ.sellNow(k, false)], [T('ec_sellall'), () => Econ.sellNow(k, true)]]); }
    if (this.mtab === 'buy') for (const k of Econ.BUY.filter(k => modOn(ITEM[k]) && techOk(ITEM[k]) && Econ.value(k))) row(k, 1, `${name(k)} · ${money(Econ.cost(k))}`, [['×1', () => Econ.buy(k, 1), G.money < Econ.cost(k)], ['×8', () => Econ.buy(k, 8), G.money < Econ.cost(k) * 8]]);
    if (this.mtab === 'orders') { if (!e.deals.length) Econ.deals(); for (const [i, d] of e.deals.entries()) row(d.k, d.n, `${d.n} ${name(d.k)} → ${money(d.pay)} · ${T('ec_left')} ${Math.max(0, Math.ceil((d.end - e.clock) / 60))} ${T('ec_min')} · ${T('ec_have')} ${Inv.count(d.k)}`, [[T('ec_deliver'), () => Econ.deliver(i), Inv.count(d.k) < d.n]]); }
    if (this.mtab === 'research') for (let l = 2; l <= 4; l++) { const L = LEVELS[l], done = e.lvl >= l, next = e.lvl === l - 1; row(null, 0, `${done ? '✔ ' : ''}${T('lvl_' + l)}: ${T('lvl_' + l + '_desc')}`, done ? [] : [[money(L.money), () => Econ.research(l, false), !next || G.money < L.money], [L.rp + ' ' + T('ec_rp'), () => Econ.research(l, true), !next || e.rp < L.rp]]); }
    if (this.mtab === 'ledger') { if (!e.log.length) row(null, 0, T('ec_nothing'), []); for (const l of [...e.log].reverse()) row(null, 0, `${l.x > 0 ? '+' : ''}${Econ.fmt(l.x)} ◈ · ${l.t}`, []); }
  },

  logo() { // the title is a slice of the world: grass on top, dirt, then stone with a few ores
    const L = {
      W: ['##.....##', '##.....##', '##..#..##', '##.###.##', '##.###.##', '#########', '.###.###.', '.##...##.'], Y: ['##....##', '##....##', '.##..##.', '.######.', '..####..', '...##...', '...##...', '...##...'],
      N: ['##....##', '###...##', '####..##', '##.##.##', '##..####', '##...###', '##....##', '##....##'], O: ['.######.', '########', '##....##', '##....##', '##....##', '##....##', '########', '.######.'], X: ['##....##', '###..###', '.######.', '..####..', '..####..', '.######.', '###..###', '##....##']
    };
    const c = $('#logo'), g = c.getContext('2d'), cells = [], ore = rng(5), M = 6, D = 8; let X = M; c.width = 45 * 16 + M * 2; c.height = 8 * 16 + M * 2 + D;
    for (const k of 'WYNOX') { L[k].forEach((r, y) => [...r].forEach((v, x) => { if (v !== '#') return; const top = !y || L[k][y - 1][x] !== '#', q = ore(); cells.push([X + x * 16, M + y * 16, y < 4 ? (top ? 'grass_dirt' : 'dirt') : q < .08 ? 'gold_ore' : q < .16 ? 'diamond_ore' : q < .22 ? 'coal_ore' : 'stone', top]); })); X += (L[k][0].length + 1) * 16; }
    g.fillStyle = '#1a1030'; for (const [x, y] of cells) g.fillRect(x - M, y - M, 16 + M * 2, 16 + M * 2 + D);
    for (const [x, y, t] of cells) { g.drawImage(Tex.canvasOf(t), x, y + D); g.fillStyle = '#0c0620a0'; g.fillRect(x, y + D, 16, 16); }
    for (const [x, y, t, top] of cells) { g.drawImage(Tex.canvasOf(t), x, y); if (top) { g.fillStyle = '#ffffff50'; g.fillRect(x, y, 16, 2); } }
    const p = $('#puki').getContext('2d'); for (const l of [PUKI.rays, PUKI.flame]) l.forEach((r, y) => [...r].forEach((v, x) => { if (v !== '.') { p.fillStyle = { p: '#f0417d', c: '#f58070', o: '#f3ac70' }[v]; p.fillRect(x, y, 1, 1); } }));
  },

  bind() {
    const on = (s, f) => $(s).addEventListener('click', f), v = Settings.v, resave = () => { Settings.save(); this.settings(); Game.applySettings(); };
    document.addEventListener('click', e => { if (e.target.closest('.screen button') && !e.target.closest('#inventory')) Sfx.play('click'); });
    for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { Settings.save(); this.back = this.cur; this.show(b.dataset.go); };
    on('#s-back', () => { Settings.save(); this.show(G.live ? 'pause' : 'title'); });
    on('#s-peace', () => { v.peaceful = !v.peaceful; resave(); }); on('#s-swap', () => { v.swap = !v.swap; resave(); }); on('#s-clouds', () => { v.clouds = !v.clouds; resave(); }); on('#s-shader', () => { v.shader = ((v.shader | 0) + 1) % SHADERS.length; resave(); });
    on('#s-lang', () => { const i = Lang.list.findIndex(l => l[0] === Lang.cur); v.lang = Lang.list[(i + 1) % Lang.list.length][0]; Lang.set(v.lang); resave(); });
    on('#t-play', () => this.show('worlds')); on('#t-games', () => this.show('games'));
    on('#p-restart', () => Mini.play(G.game.id)); on('#r-again', () => Mini.play(G.game.id)); on('#r-next', () => Mini.play(this.nextGame)); on('#r-menu', () => Game.quit());
    on('#w-new', () => { $('#c-name').value = T('default_world'); $('#c-seed').value = ''; this.createLabels(); this.show('create'); $('#c-name').select(); });
    on('#c-back', () => this.show('worlds')); on('#c-mode', () => { this.make.mode = this.make.mode === 'survival' ? 'creative' : 'survival'; this.createLabels(); }); on('#c-type', () => { this.make.type = WORLD_TYPES[(WORLD_TYPES.indexOf(this.make.type) + 1) % WORLD_TYPES.length]; this.createLabels(); });
    on('#c-biome', () => { this.make.biome = SOLO_BIOMES[(SOLO_BIOMES.indexOf(this.make.biome) + 1) % SOLO_BIOMES.length]; this.createLabels(); });
    $('#create form').onsubmit = e => { e.preventDefault(); const s = $('#c-seed').value.trim(); Game.create($('#c-name').value.trim() || T('default_world'), s ? hashSeed(s) : Math.random() * 2147483647 | 0, this.make.mode, this.make.type, this.make.biome, [...this.make.mods]); };
    $('#bk-prev').onclick = () => { this.bk.page--; Sfx.play('click'); this.bookPage(); }; $('#bk-next').onclick = () => { this.bk.page++; Sfx.play('click'); this.bookPage(); };
    $('#bk-add').onclick = () => { const t = this.bk.s.t; t.splice(this.bk.page + 1, 0, ''); this.bk.page++; Sfx.play('click'); this.bookPage(); $('#bk-text').focus(); };
    $('#bk-text').oninput = () => { this.bk.s.t[this.bk.page] = $('#bk-text').value; }; $('#bk-title').oninput = () => { this.bk.s.ti = $('#bk-title').value.trim(); this.seen.item = null; }; on('#bk-close', () => Game.resume());
    for (const b of document.querySelectorAll('#m-tabs button')) b.onclick = () => { this.mtab = b.dataset.tab; Sfx.play('click'); this.market(); }; on('#m-close', () => Game.resume());
    on('#o-copy', () => this.copyLink()); on('#o-save', () => this.backup()); on('#o-back', () => this.show('worlds')); on('#o-del', () => { $('#delname').textContent = this.victim.name; this.show('confirm'); $('#d-no').focus(); }); $('#o-link').onfocus = e => e.target.select();
    on('#w-load', () => $('#w-file').click()); $('#w-file').onchange = e => { this.load(e.target.files[0]); e.target.value = ''; };
    on('#d-no', () => this.show('worlds')); on('#d-yes', async () => { try { await Store.remove(this.victim.id); } catch { this.toast(T('save_failed'), 'bad'); } this.show('worlds'); });
    const skin = d => { v.skin = (v.skin + d + SKINS.length) % SKINS.length; Settings.save(); $('#k-name').textContent = SKINS[v.skin].name; }; on('#k-prev', () => skin(-1)); on('#k-next', () => skin(1));
    on('#p-go', () => Game.resume()); on('#p-quit', () => Game.quit()); on('#i-close', () => Game.resume()); on('#l-reload', () => location.reload()); on('#grab', () => Game.grab());
    $('#i-find').oninput = e => this.find(e.target.value);
    $('#inventory').addEventListener('contextmenu', e => { if (e.target.id !== 'inventory' || !this.held) return; e.preventDefault(); if (this.creative) return; Game.throwItem(this.held.k, 1); if (!--this.held.n) this.held = null; Sfx.play('pop'); this.refresh(e); }); // right click outside throws one
    $('#inventory').addEventListener('pointermove', e => this.drag(e)); $('#inventory').addEventListener('click', e => { if (e.target.id === 'inventory' && this.held) { if (!this.creative) Game.throwItem(this.held.k, this.held.n); this.held = null; Sfx.play('pop'); this.refresh(); } }); // clicking outside throws the stack on the ground
    $('#sign form').onsubmit = e => { e.preventDefault(); Game.closeSign(); };
    $('#chat').onsubmit = e => { e.preventDefault(); const i = $('#chatin'), t = i.value.trim(); Game.closeChat(); if (t) Commands.say(t); };
  }
};

// ---------- Item bags ----------
const Inv = {
  bags: () => [G.hot, G.pack],
  add(k, n = 1, bags = this.bags()) { // returns what did not fit
    if (G.meta.mode === 'creative') { if (!G.hot.some(s => s && s.k === k)) { const i = G.hot.indexOf(null); if (i >= 0) G.hot[i] = { k }; } return 0; }
    return this.put(k, n, bags);
  },
  put(k, n, bags) {
    const M = maxOf(k); for (const b of bags) for (const s of b) if (n && s && s.k === k && s.n < M) { const t = Math.min(M - s.n, n); s.n += t; n -= t; }
    for (const b of bags) for (let i = 0; i < b.length && n; i++) if (!b[i]) { const t = Math.min(M, n); b[i] = { k, n: t }; n -= t; }
    return n;
  },
  room(k) { return G.meta.mode === 'creative' || this.bags().flat().some(s => !s || (s.k === k && s.n < maxOf(k))); },
  count(k) { return this.bags().flat().reduce((s, i) => s + (i && i.k === k ? i.n || 1 : 0), 0); },
  take(k, n) { for (const b of this.bags()) for (let i = 0; i < b.length && n; i++) { const s = b[i]; if (s && s.k === k) { const t = Math.min(s.n, n); s.n -= t; n -= t; if (!s.n) b[i] = null; } } },
  can(r) { return r.need.every(([k, n]) => this.count(k) >= n); },
  craft(r) {
    if (!this.can(r)) return false;
    const room = this.bags().flat().some(s => !s || (s.k === r.out && s.n + r.n <= maxOf(r.out))) || r.need.some(([k, n]) => this.bags().flat().some(s => s && s.k === k && s.n <= n)); if (!room) return false;
    for (const [k, n] of r.need) this.take(k, n); const left = this.add(r.out, r.n); if (left) Game.throwItem(r.out, left); return true;
  },
  useOne() { const s = G.hot[G.slot]; if (s && G.meta.mode === 'survival' && !--s.n) G.hot[G.slot] = null; }
};

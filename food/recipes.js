// Food tab: the Recipes tab and cooking. Tap a recipe: its page (ingredients, method). "Cook it" asks
// Single meal (eat it all now, logged to the day) or Batch cook (weigh, divide into portions or a tub).
// The rest: Same rules as the old calorie tracker
// (cooks.ts, cook-actions.ts, cook-panel.tsx, recipe-batches.ts):
// - The recipe holds each ingredient's last amount; cooking starts from those and any change is
//   saved back as the new last amount. A row at 0 is left out of this pot.
// - An ingredient that is another recipe (wrap filling in wraps) comes out of a batch of it in the
//   freezer, oldest first; it can't take more than that batch has left.
// - Batch totals: if ANY ingredient doesn't know a value, the batch total for that value is unknown.
// - Cooked weight = pot with food − empty pot (empty pot optional).
// - Split suggestions: 2–24 portions, keeping only ones of at least 150 g and at most 400 kcal each,
//   plus whatever she split it into last time (outlined). Ones that fit her portion band
//   (by dish type: base = kcal, protein = protein, full meal = both) are marked.
// - Saving: a new batch code (prefix-001, -002...), the batch row, one row per ingredient with its
//   numbers copied in. "Keep as a tub" saves it by grams with no portions. "Eat it all now" logs the
//   whole thing to the day and doesn't go in the freezer.
(function () {
  const app = window.foodApp;
  if (!app) return;
  const { esc, fmt } = app;
  const FOOD_COLS = 'id,display_name,icon,category,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,fibre_per_100g';
  const PER = ['kcal_per_100g', 'protein_per_100g', 'carbs_per_100g', 'fat_per_100g', 'fibre_per_100g'];
  const TOT = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'];
  const signedIn = () => window.homeDB && homeDB.signedIn();
  const body = document.querySelector('#view-food .fd-body');
  const pane = document.createElement('div');
  pane.className = 'fd-pane'; pane.id = 'p-recipes'; pane.style.display = 'none';
  pane.innerHTML = `<div class="fd-recipes">
    <section class="glass fd-card"><div class="cardhead"><div class="fd-h">Recipes</div><button class="addpill" id="rcNew"><svg><use href="#i-plus"/></svg>New recipe</button></div><div class="fd-scroll" id="rcList"><div class="fd-empty">Sign in to see your recipes</div></div></section>
    <section class="glass fd-card" id="rcCook"><div class="fd-empty" style="margin:auto;text-align:center">Pick a recipe</div></section></div>`;
  body.appendChild(pane);
  const list = pane.querySelector('#rcList'), cookBox = pane.querySelector('#rcCook');

  let recipes = [], lastCook = {}, settings = null, overrides = {}, loaded = false, current = null;

  async function load() {
    if (!signedIn()) return;
    try {
      const [r, c, s, uf] = await Promise.all([
        homeDB.get('recipes?select=id,name,icon,accent_color,code_prefix,dish_type,method&archived=eq.false&order=name.asc'),
        homeDB.get('cooks?select=recipe_id,cooked_at,portions_made,yield_mode&order=cooked_at.desc,created_at.desc'),
        homeDB.get('settings?select=base_kcal_min,base_kcal_max,protein_g_min,protein_g_max&limit=1'),
        homeDB.get('user_foods?select=food_id,display_name,icon'),
      ]);
      recipes = r; lastCook = {}; c.forEach(x => { if (!lastCook[x.recipe_id]) lastCook[x.recipe_id] = x; });
      settings = s[0] || {}; overrides = {}; uf.forEach(x => { overrides[x.food_id] = x; });
      loaded = true; drawList();
    } catch (e) { list.innerHTML = '<div class="fd-empty">Couldn’t load your recipes</div>'; }
  }

  function drawList() {
    list.innerHTML = recipes.length ? recipes.map(r => {
      return `<button class="fd-row${current && current.r.id === r.id ? ' sel' : ''}" data-id="${r.id}"><span class="fd-ico">${esc(r.icon)}</span><span class="fd-txt"><b>${esc(r.name)}</b></span></button>`;
    }).join('') : '<div class="fd-empty">No recipes yet</div>';
  }

  list.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) openCook(recipes.find(r => r.id === b.dataset.id)); });

  // ---------- cooking ----------
  async function openCook(r) {
    if (!r) return;
    cookBox.innerHTML = '<div class="fd-empty" style="margin:auto">Loading…</div>';
    try {
      const rows = await homeDB.get(`recipe_ingredients?select=id,food_id,source_recipe_id,last_grams,group_name,group_color,sort_order,foods(${FOOD_COLS}),source:recipes!recipe_ingredients_source_recipe_id_fkey(name,icon)&recipe_id=eq.${r.id}&order=sort_order.asc`);
      if (!window.foodFreezer.ready()) await window.foodFreezer.reload();
      const lc = lastCook[r.id];
      current = { r, rows: rows.map(x => ({ ...x, grams: +x.last_grams || 0, start: +x.last_grams || 0 })), tub: {},
        withPot: '', pot: '', inPot: false, mode: null, stage: 'view',
        portions: null, lastPortions: lc && lc.portions_made ? lc.portions_made : null };
      drawList(); drawView();
    } catch (e) { cookBox.innerHTML = `<div class="fd-empty" style="margin:auto">Couldn’t open this recipe</div>`; }
  }

  const batchesOf = recipeId => window.foodFreezer.lines().filter(l => l.c.recipe_id === recipeId);
  function batchFor(row) { const b = batchesOf(row.source_recipe_id); return b.find(l => l.c.id === current.tub[row.source_recipe_id]) || b[0] || null; }
  const nameOf = row => (row.food_id && overrides[row.food_id] && overrides[row.food_id].display_name) || (row.foods && row.foods.display_name) || (row.source && row.source.name) || 'Ingredient';
  const iconOf = row => (row.food_id && overrides[row.food_id] && overrides[row.food_id].icon) || (row.foods && row.foods.icon) || (row.source && row.source.icon) || '🍽️';

  // the lines that go in this pot, with their per-100 g numbers
  function potLines() {
    const out = [], trouble = [];
    current.rows.forEach((row, i) => {
      if (!(row.grams > 0)) return;
      if (row.source_recipe_id) {
        const b = batchFor(row), nm = (row.source && row.source.name) || 'a batch';
        if (!b) { trouble.push(`No ${nm} in the freezer.`); return; }
        if (row.grams > b.remainingG + 0.5) trouble.push(`${nm} has only ${Math.round(b.remainingG)} g left, and this wants ${Math.round(row.grams)} g.`);
        const w = b.total, per = t => t === null ? null : +t / w * 100;
        out.push({ i, foodId: null, sourceCookId: b.c.id, name: b.name, icon: b.icon, grams: row.grams, group_name: row.group_name, group_color: row.group_color,
          per100: [per(b.c.total_kcal), per(b.c.total_protein_g), per(b.c.total_carbs_g), per(b.c.total_fat_g), per(b.c.total_fibre_g)] });
      } else if (row.foods) {
        out.push({ i, foodId: row.food_id, sourceCookId: null, name: nameOf(row), icon: iconOf(row), grams: row.grams, group_name: row.group_name, group_color: row.group_color,
          per100: PER.map(k => row.foods[k] === null ? null : +row.foods[k]) });
      }
    });
    return { lines: out, trouble };
  }
  function totalsOf(lines) {
    return TOT.map((_, k) => lines.some(l => l.per100[k] === null) ? null : lines.reduce((s, l) => s + l.per100[k] * l.grams / 100, 0));
  }
  const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return n > 0 ? n : null; };
  // the cooked food's weight: typed straight in, or (weighed in the pot) food and pot minus the empty pot
  function cookedWeight() {
    const w = num(current.withPot); if (w === null) return null;
    if (!current.inPot) return w;
    const p = num(current.pot); if (p === null) return null;
    return w - p > 0 ? w - p : null;
  }
  function candidates(weight, totals) {
    const all = Array.from({ length: 23 }, (_, i) => i + 2);
    const kept = all.filter(n => weight / n >= 150 && (totals[0] === null || totals[0] / n <= 400));
    const lp = current.lastPortions;
    if (lp && !kept.includes(lp)) return [...kept, lp].sort((a, b) => a - b);
    return kept.length ? kept : all;
  }
  function inBand(n, totals) {
    const b = { kmin: settings.base_kcal_min ?? 180, kmax: settings.base_kcal_max ?? 320, pmin: settings.protein_g_min ?? 25, pmax: settings.protein_g_max ?? 50 };
    const k = totals[0] === null ? null : totals[0] / n, p = totals[1] === null ? null : totals[1] / n;
    const kOk = k !== null && k >= b.kmin && k <= b.kmax, pOk = p !== null && p >= b.pmin && p <= b.pmax;
    return { base: kOk, protein: pOk, mixed: kOk && pOk }[current.r.dish_type] || false;
  }

  // ---------- the recipe page: what goes in and the method, then "Cook it" ----------
  const KIND = { base: 'Base', protein: 'Protein', mixed: 'Full meal', other: 'Recipe' };
  // Method laid out to scan: short lines without a full stop are headings, "1. …" lines are numbered steps,
  // blank lines start a new block, anything else is a plain note. The text itself is stored as typed.
  function methodHtml(r) {
    if (!r.method || !r.method.trim()) return '<div class="fd-empty">No method written yet. Tap Edit recipe to add one.</div>';
    const out = r.method.trim().split(/\n/).map(raw => {
      const t = raw.trim();
      if (!t) return '';
      const st = t.match(/^(\d+)[.)]\s+(.*)$/);
      if (st) return `<li class="mt-step"><span class="mt-n">${st[1]}</span><span class="mt-t">${esc(st[2])}</span></li>`;
      if (t.length <= 48 && !/[.!?:]$/.test(t)) return `<li class="mt-head">${esc(t)}</li>`;
      return `<li class="mt-note">${esc(t)}</li>`;
    }).join('');
    return `<ol class="fd-method mt">${out}</ol>`;
  }
  function drawView() {
    const r = current.r, used = current.rows.filter(x => x.grams > 0), spare = current.rows.filter(x => !(x.grams > 0));
    const line = row => `<div class="fd-ing${row.grams > 0 ? '' : ' zero'}"><span class="fd-ico">${esc(iconOf(row))}</span><span class="fd-txt"><b>${esc(nameOf(row))}</b>${row.source_recipe_id ? '<span>a batch from the freezer</span>' : ''}</span><span class="rc-amt">${row.grams > 0 ? fmt(row.grams) + ' g' : ''}</span></div>`;
    cookBox.innerHTML = `<div class="fd-rhead"><span class="fd-ico">${esc(r.icon)}</span><h2><small class="rc-kicker">${KIND[r.dish_type] || 'Recipe'}</small>${esc(r.name)}</h2><button class="fd-btn" id="ckEdit">Edit recipe</button><button class="fd-btn go rc-cookit" id="ckCookIt">Cook it</button></div>
      <div class="fd-cols">
        <div class="fd-scroll"><div class="fd-sec">Ingredients${used.length ? ' <small class="rc-sub">amounts from last time</small>' : ''}</div>
          ${current.rows.length ? used.map(line).join('') + (spare.length ? `<div class="fd-sec">Sometimes</div>${spare.map(line).join('')}` : '') : '<div class="fd-empty">No ingredients yet. Tap Edit recipe to add them.</div>'}</div>
        <div class="fd-scroll"><div class="fd-sec">Method</div>${methodHtml(r)}</div>
      </div>`;
  }
  function chooseCook() {
    const day = app.dayWord();
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(current.r.icon)}</span><h3>Cook ${esc(current.r.name)}<small>How are you making it?</small></h3></div>
      <div class="rc-choice">
        <button data-how="whole"><b>Single meal</b><span>Cook it and eat it now. It goes on ${esc(day)}’s food.</span></button>
        <button data-how="portions"><b>Batch cook</b><span>Weigh the pot and divide it into portions for the freezer.</span></button>
      </div>`);
    app.sheet.querySelector('.rc-choice').addEventListener('click', e => {
      const b = e.target.closest('[data-how]'); if (!b || !current) return;
      app.closeSheet(); current.mode = b.dataset.how; current.stage = 'cook'; drawCook();
    });
  }

  function drawCook() {
    const r = current.r, single = current.mode === 'whole';
    cookBox.innerHTML = `<div class="fd-rhead"><button class="rc-back" id="ckBack" aria-label="Back to the recipe">‹</button><span class="fd-ico">${esc(r.icon)}</span><h2><small class="rc-kicker">${single ? 'Single meal' : 'Batch cook'}</small>${esc(r.name)}</h2><button class="fd-btn go" id="ckGo">${single ? 'Log it' : 'Save batch'}</button></div>
      <div class="fd-cols">
        <div class="fd-scroll" id="ckLeft">
          <div class="fd-sec">What went in</div>
          ${current.rows.map((row, i) => {
            const b = row.source_recipe_id ? batchesOf(row.source_recipe_id) : null;
            const pick = b && b.length > 1 ? `<select class="ck-batch" data-i="${i}">${b.map(l => `<option value="${l.c.id}"${batchFor(row) === l ? ' selected' : ''}>${esc(l.c.code)} · ${fmt(l.remainingG)} g left</option>`).join('')}</select>` : '';
            const sub = row.source_recipe_id ? (b && b.length ? (b.length === 1 ? `from ${esc(b[0].c.code)} · ${fmt(b[0].remainingG)} g left` : '') : 'none in the freezer') : '';
            return `<div class="fd-ing${row.grams > 0 ? '' : ' zero'}"><span class="fd-ico">${esc(iconOf(row))}</span><span class="fd-txt"><b>${esc(nameOf(row))}</b>${sub ? `<span>${sub}</span>` : ''}${pick}</span><input class="fd-in" data-i="${i}" inputmode="decimal" value="${row.grams ? +row.grams.toFixed(1) : 0}"><span class="g">g</span></div>`;
          }).join('')}
          <div class="fd-sec">In the pot</div><div class="fd-cooktot" id="ckTot"></div>
          <div class="fd-err" id="ckTrouble"></div>
          ${single ? '<div class="rc-note">The whole pot goes on your food for the day. Change the amounts above if you made a different amount.</div>' : `<div class="fd-sec">What came out</div>
          <div class="fd-chips" id="ckMode">${[['portions', 'Divide into portions'], ['bulk', 'Keep as a tub']].map(([m, t]) => `<button class="fd-chip${current.mode === m ? ' on' : ''}" data-m="${m}">${t}</button>`).join('')}</div>`}
          <div id="ckWeigh">
            <div class="fd-sec">How much did it make?</div>
            <div class="ck-weigh" id="ckWeighBox">${weighHtml()}</div>
            <div class="ck-net" id="ckNet"></div>
            <div id="ckSplitWrap"><div class="fd-sec">Divide into <small class="rc-sub">grams and kcal per portion</small></div><div class="fd-split" id="ckSplit"></div></div>
          </div>
          <div class="fd-err" id="ckErr"></div>
        </div>
        <div class="fd-scroll"><div class="fd-sec">Method</div>${methodHtml(r)}</div>
      </div>`;
    paintCook();
  }

  function weighHtml() {
    return `<label class="ck-w"><span>${current.inPot ? 'Food and pot together' : 'Cooked food'}</span><input class="fd-in" id="ckWith" inputmode="decimal" placeholder="0" value="${esc(current.withPot)}"><em>g</em></label>
      ${current.inPot ? `<label class="ck-w"><span>Empty pot</span><input class="fd-in" id="ckPot" inputmode="decimal" placeholder="0" value="${esc(current.pot)}"><em>g</em></label>` : ''}
      <button class="ck-potsw${current.inPot ? ' on' : ''}" id="ckInPot"><i></i>I weighed it in the pot</button>`;
  }
  const NAMES = ['kcal', 'Protein', 'Carbs', 'Fat', 'Fibre'];
  function paintCook() {
    const { lines, trouble } = potLines(), totals = totalsOf(lines), raw = lines.reduce((s, l) => s + l.grams, 0);
    // an unknown value: show what is known with a "+", and say which ingredient doesn't have it
    const known = NAMES.map((_, k) => lines.reduce((s, l) => s + (l.per100[k] === null ? 0 : l.per100[k] * l.grams / 100), 0));
    cookBox.querySelector('#ckTot').innerHTML = NAMES.map((t, k) =>
      `<div><b>${k ? fmt(known[k]) : fmt(known[k])}${totals[k] === null ? '+' : ''}${k ? '<small> g</small>' : ''}</b><span>${t}</span></div>`).join('');
    const gaps = NAMES.map((t, k) => ({ t: k ? t.toLowerCase() : 'calories', who: lines.filter(l => l.per100[k] === null).map(l => l.name) })).filter(g => g.who.length);
    cookBox.querySelector('#ckTrouble').innerHTML = [...trouble.map(esc), ...gaps.map(g => `<span class="ck-gap">No ${g.t} number for ${esc(g.who.join(', '))}, so the ${g.t} here is at least this much.</span>`)].join(' ');
    const mode = current.mode, weight = cookedWeight();
    cookBox.querySelector('#ckWeigh').style.display = mode === 'whole' ? 'none' : '';
    cookBox.querySelector('#ckSplitWrap').style.display = mode === 'portions' ? '' : 'none';
    const net = cookBox.querySelector('#ckNet');
    const w = num(current.withPot), p = num(current.pot);
    net.textContent = current.inPot && w !== null && p !== null && w <= p ? 'The empty pot can’t weigh more than the pot with food in it.'
      : current.inPot && w !== null && p === null ? 'Now weigh the empty pot.'
      : weight === null ? (raw ? `${fmt(raw)} g of ingredients went in` : '') : `${current.inPot ? `The food weighs ${fmt(weight)} g · ` : ''}${fmt(raw)} g of ingredients went in`;
    if (mode === 'portions' && weight !== null) {
      const list = candidates(weight, totals);
      if (current.portions === null || !list.includes(current.portions)) current.portions = list.includes(current.lastPortions) ? current.lastPortions : null;
      cookBox.querySelector('#ckSplit').innerHTML = list.map(n => {
        const kc = known[0] / n;
        return `<button class="${n === current.lastPortions ? 'last ' : ''}${n === current.portions ? 'on ' : ''}${inBand(n, totals) ? 'band' : ''}" data-n="${n}"><b>${n} <small>portions</small></b><span>${fmt(weight / n)} g · ${fmt(kc)}${totals[0] === null ? '+' : ''} kcal</span>${n === current.lastPortions ? '<em>last time</em>' : ''}</button>`;
      }).join('');
    } else cookBox.querySelector('#ckSplit').innerHTML = mode === 'portions' ? '<div class="fd-empty">Type how much it made to see the portions</div>' : '';
    const ready = lines.length > 0 && !trouble.length && (mode === 'whole' || (weight !== null && (mode === 'bulk' || current.portions)));
    cookBox.querySelector('#ckGo').disabled = !ready;
  }

  // the recipe editor draws in this same box; these only act while cooking
  cookBox.addEventListener('input', e => {
    if (!current || current.stage !== 'cook') return;
    const t = e.target;
    if (t.matches('.fd-ing .fd-in')) { t.value = t.value.replace(',', '.').replace(/[^0-9.]/g, ''); current.rows[+t.dataset.i].grams = parseFloat(t.value) || 0; t.closest('.fd-ing').classList.toggle('zero', !(parseFloat(t.value) > 0)); }
    if (t.id === 'ckWith') current.withPot = t.value.replace(/[^0-9.,]/g, '');
    if (t.id === 'ckPot') current.pot = t.value.replace(/[^0-9.,]/g, '');
    paintCook();
  });
  cookBox.addEventListener('change', e => { if (current && e.target.matches('.ck-batch')) { current.tub[current.rows[+e.target.dataset.i].source_recipe_id] = e.target.value; paintCook(); } });
  cookBox.addEventListener('click', e => {
    if (!current) return;
    if (e.target.closest('#ckCookIt')) return chooseCook();
    if (e.target.closest('#ckBack')) { current.stage = 'view'; current.mode = null; current.withPot = ''; current.pot = ''; current.inPot = false; current.portions = null; return drawView(); }
    if (e.target.closest('#ckInPot')) { current.inPot = !current.inPot; cookBox.querySelector('#ckWeighBox').innerHTML = weighHtml(); paintCook(); cookBox.querySelector(current.inPot ? '#ckWith' : '#ckWith').focus(); return; }
    const m = e.target.closest('[data-m]'); if (m) { current.mode = m.dataset.m; cookBox.querySelectorAll('#ckMode .fd-chip').forEach(x => x.classList.toggle('on', x === m)); paintCook(); return; }
    const n = e.target.closest('#ckSplit [data-n]'); if (n) { current.portions = +n.dataset.n; paintCook(); return; }
    if (e.target.closest('#ckGo')) save();
    if (e.target.closest('#ckEdit') && window.foodRecipeEdit) window.foodRecipeEdit.open(current.r);
  });

  async function save() {
    const go = cookBox.querySelector('#ckGo'), err = cookBox.querySelector('#ckErr');
    const { lines, trouble } = potLines(); if (!lines.length || trouble.length) return;
    const totals = totalsOf(lines), r = current.r, mode = current.mode, weight = cookedWeight(), day = app.dayKey();
    go.disabled = true; err.textContent = '';
    let cookId = null;
    try {
      const taken = (await homeDB.get(`cooks?select=code&code=like.${encodeURIComponent(r.code_prefix)}-*`)).map(x => x.code);
      const nextCode = () => { let hi = 0; taken.forEach(c => { const m = /^(.+)-(\d+)$/.exec(c); if (m && m[1] === r.code_prefix) hi = Math.max(hi, +m[2]); }); return `${r.code_prefix}-${String(hi + 1).padStart(3, '0')}`; };
      const row = { owner_id: homeDB.userId(), recipe_id: r.id, cooked_at: day,
        yield_mode: mode === 'portions' ? 'weighed' : mode, total_weight_g: mode === 'whole' ? null : weight, portions_made: mode === 'portions' ? current.portions : null,
        total_kcal: totals[0], total_protein_g: totals[1], total_carbs_g: totals[2], total_fat_g: totals[3], total_fibre_g: totals[4], status: mode === 'whole' ? 'depleted' : 'active' };
      for (let a = 0; a < 3 && !cookId; a++) {
        const code = nextCode();
        try { cookId = (await homeDB.insert('cooks', { ...row, code }))[0].id; }
        catch (x) { if (a === 2 || !/duplicate|unique/i.test(x.message)) throw x; taken.push(code); }
      }
      await homeDB.insert('cook_ingredients', lines.map((l, k) => ({ cook_id: cookId, food_id: l.foodId, source_cook_id: l.sourceCookId, food_display_name: l.name, food_icon: l.icon,
        grams: Math.round(l.grams * 10) / 10, kcal_per_100g: l.per100[0], protein_per_100g: l.per100[1], carbs_per_100g: l.per100[2], fat_per_100g: l.per100[3], fibre_per_100g: l.per100[4],
        group_name: l.group_name, group_color: l.group_color, sort_order: k })));
      if (mode === 'whole') await homeDB.insert('log_entries', { id: crypto.randomUUID(), owner_id: homeDB.userId(), log_date: day, logged_at: new Date().toISOString(),
        source_type: 'cook', cook_id: cookId, display_name: r.name, icon: r.icon, grams: null, unit_name: null, unit_amount: null,
        kcal: totals[0], protein_g: totals[1], carbs_g: totals[2], fat_g: totals[3], fibre_g: totals[4], is_estimate: false, note: null });
    } catch (x) {
      if (cookId) { try { await homeDB.del(`cooks?id=eq.${cookId}`); } catch (y) { /* nothing more to undo */ } }
      err.textContent = navigator.onLine ? x.message : 'No connection. Nothing was saved.'; go.disabled = false; return;
    }
    // the amounts used become the recipe's new last amounts
    const changed = current.rows.filter(x => Math.abs(x.grams - x.start) > 0.05);
    await Promise.all(changed.map(x => homeDB.patch(`recipe_ingredients?id=eq.${x.id}`, { last_grams: Math.round(x.grams * 10) / 10 }).catch(() => {})));
    current = null; await load();
    cookBox.innerHTML = '<div class="fd-empty" style="margin:auto">Pick a recipe</div>';
    await window.foodFreezer.reload(); app.reloadDay(); app.showPane('today');
  }

  pane.querySelector('#rcNew').addEventListener('click', () => { if (!signedIn()) return homeDB.signInSheet(load); if (window.foodRecipeEdit) window.foodRecipeEdit.create(); });
  // for the recipe editor (recipe-edit.js): the list, reloading, and going back to cooking a recipe
  window.foodRecipes = {
    list: () => recipes, overrides: () => overrides, box: cookBox, FOOD_COLS,
    reload: load, cook: r => openCook(r), select: id => { current = null; list.querySelectorAll('.fd-row').forEach(x => x.classList.toggle('sel', x.dataset.id === id)); },
    clear: () => { current = null; drawList(); cookBox.innerHTML = '<div class="fd-empty" style="margin:auto;text-align:center">Pick a recipe</div>'; },
  };

  // "+ Cook" on the Freezer card opens this tab
  const cookBtn = document.querySelector('#view-food .v4-frz .addpill');
  if (cookBtn) cookBtn.addEventListener('click', () => { if (!signedIn()) return homeDB.signInSheet(load); app.showPane('recipes'); });
  addEventListener('foodpane', e => { if (e.detail === 'recipes' && !loaded) load(); });
  if (window.homeDB) homeDB.onChange(on => { if (on) load(); });
  addEventListener('foodsettings', () => { if (loaded) load(); });
})();

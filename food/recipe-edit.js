// Food → Recipes: making and editing a recipe. Same rules as the old calorie tracker
// (recipe-actions.ts, recipes.ts):
// - New recipe: a name, an icon and the kind of dish. It gets a batch-code prefix from its name
//   (Bolognese → BO, Chicken rice → CR; CR2 if CR is taken).
// - Name, icon and kind of dish save as soon as they change; the method saves when you leave the box.
// - Ingredients are every ingredient ever used in the recipe, each with its last amount. A row at
//   0 g is kept (on the list, not used this time), shown greyed. Removing is for a mistake: two taps.
// - An ingredient is a food, or a batch of another recipe (wrap filling in the wraps). A recipe
//   can't be made out of itself, and the same thing can't be on the list twice.
// - Adding a food also puts it in the Pantry (not on Quick add): a food you cook with is a food you have.
// - Reorder with the arrows. Changing the list never touches a batch already cooked.
// - Delete is for a recipe made by mistake: refused once it has been cooked, or while another
//   recipe uses it as an ingredient (it says which).
(function () {
  const app = window.foodApp, R = window.foodRecipes;
  if (!app || !R || !window.homeDB) return;
  const { esc, fmt } = app;
  const box = R.box;
  const ICONS = ['🍲', '🥘', '🍛', '🍚', '🍜', '🍝', '🥗', '🍳', '🥣', '🫕', '🌮', '🥙', '🧆', '🥟', '🍖', '🐟', '🥧', '🍞', '🥞', '🌯', '🫙', '🥤', '🫘', '🍽️'];
  const KINDS = [['base', 'Base'], ['protein', 'Protein'], ['mixed', 'Full meal'], ['other', 'Other']];
  const KIND_HINT = { base: 'Rice, pasta, potatoes… marked by calories when you split it.', protein: 'Chicken, mince, fish… marked by protein when you split it.',
    mixed: 'A whole meal: marked when both calories and protein fit.', other: 'Nothing is marked when you split it.' };
  const failMsg = x => navigator.onLine ? (x && x.message) || 'Couldn’t save that' : 'No connection. Nothing was saved.';
  const oneEmoji = v => { const t = String(v).trim(); if (!t) return ''; try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)][0].segment; } catch (e) { return [...t][0]; } };

  let ed = null;   // { r, rows, armedDel, armedRow, iconsOpen }

  // ---------- batch-code prefix (old app's derivePrefix) ----------
  function prefixFor(name, taken) {
    const used = new Set(taken.map(p => String(p).toUpperCase()));
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean), first = (w, n) => [...w].slice(0, n).join('');
    const base = (words.length >= 2 ? first(words[0], 1) + first(words[1], 1) : first(words[0] || '', 2)).toUpperCase() || 'RC';
    if (!used.has(base)) return base;
    for (let n = 2; n < 100; n++) if (!used.has(base + n)) return base + n;
    return base;
  }

  // ---------- new recipe ----------
  function create() {
    let icon = ICONS[0], kind = 'mixed';
    app.openSheet(`<div class="fd-shead"><span class="fd-ico" id="nrIco">${icon}</span><h3>New recipe<small>Name it now; ingredients and method come next.</small></h3></div>
      <input class="fd-in" id="nrName" placeholder="Recipe name" autocomplete="off">
      <div class="fd-sec">Icon</div><div class="re-icons" id="nrIcons">${ICONS.map(i => `<button data-ic="${i}" class="${i === icon ? 'on' : ''}">${i}</button>`).join('')}</div>
      <div class="fd-sec">Kind of dish</div><div class="fd-chips" id="nrKind">${KINDS.map(([k, t]) => `<button class="fd-chip${k === kind ? ' on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
      <div class="re-hint" id="nrHint">${KIND_HINT[kind]}</div>
      <div class="fd-err" id="nrErr"></div>
      <div class="fd-arow"><button class="fd-btn" id="nrCancel">Cancel</button><span class="fd-sp"></span><button class="fd-btn go" id="nrGo" disabled>Create</button></div>`);
    const S = app.sheet, name = S.querySelector('#nrName'), go = S.querySelector('#nrGo');
    name.addEventListener('input', () => { go.disabled = !name.value.trim(); });
    name.addEventListener('keydown', e => { if (e.key === 'Enter' && !go.disabled) go.click(); });
    S.querySelector('#nrIcons').addEventListener('click', e => { const b = e.target.closest('[data-ic]'); if (!b) return; icon = b.dataset.ic;
      S.querySelectorAll('#nrIcons button').forEach(x => x.classList.toggle('on', x === b)); S.querySelector('#nrIco').textContent = icon; });
    S.querySelector('#nrKind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k;
      S.querySelectorAll('#nrKind .fd-chip').forEach(x => x.classList.toggle('on', x === b)); S.querySelector('#nrHint').textContent = KIND_HINT[kind]; });
    S.querySelector('#nrCancel').addEventListener('click', app.closeSheet);
    go.addEventListener('click', async () => {
      const nm = name.value.trim(); if (!nm) return;
      go.disabled = true; S.querySelector('#nrErr').textContent = '';
      try {
        const taken = (await homeDB.get('recipes?select=code_prefix')).map(x => x.code_prefix);
        const [r] = await homeDB.insert('recipes', { owner_id: homeDB.userId(), name: nm, icon, dish_type: kind, code_prefix: prefixFor(nm, taken), method: null, archived: false });
        app.closeSheet(); await R.reload(); open(R.list().find(x => x.id === r.id) || r);
      } catch (x) { S.querySelector('#nrErr').textContent = failMsg(x); go.disabled = false; }
    });
    setTimeout(() => name.focus(), 250);
  }

  // ---------- the editor ----------
  async function open(r) {
    if (!r) return;
    ed = { r: { ...r }, rows: null, armedDel: false, armedRow: null, iconsOpen: false };
    R.select(r.id);
    box.innerHTML = '<div class="fd-empty" style="margin:auto">Loading…</div>';
    try { await loadRows(); draw(); }
    catch (e) { box.innerHTML = '<div class="fd-empty" style="margin:auto">Couldn’t open this recipe</div>'; }
  }
  async function loadRows() {
    ed.rows = await homeDB.get(`recipe_ingredients?select=id,food_id,source_recipe_id,last_grams,sort_order,foods(${R.FOOD_COLS}),source:recipes!recipe_ingredients_source_recipe_id_fkey(name,icon)&recipe_id=eq.${ed.r.id}&order=sort_order.asc`);
  }
  const ov = () => R.overrides();
  const nameOf = row => (row.food_id && ov()[row.food_id] && ov()[row.food_id].display_name) || (row.foods && row.foods.display_name) || (row.source && row.source.name) || 'Ingredient';
  const iconOf = row => (row.food_id && ov()[row.food_id] && ov()[row.food_id].icon) || (row.foods && row.foods.icon) || (row.source && row.source.icon) || '🍽️';

  function draw() {
    const r = ed.r;
    box.innerHTML = `<div class="fd-rhead re-head">
        <button class="fd-ico re-iconbtn" id="reIcon" aria-label="Change icon">${esc(r.icon)}</button>
        <input class="fd-in re-name" id="reName" value="${esc(r.name)}" autocomplete="off" aria-label="Recipe name">
        <span class="re-msg" id="reMsg"></span>
        <button class="fd-btn del" id="reDel">${ed.armedDel ? 'Tap again to delete' : 'Delete'}</button>
        <button class="fd-btn go" id="reDone">Done</button></div>
      <div class="re-iconbox" id="reIcons"${ed.iconsOpen ? '' : ' hidden'}><div class="re-icons">${ICONS.map(i => `<button data-ic="${i}" class="${i === r.icon ? 'on' : ''}">${i}</button>`).join('')}</div>
        <input class="fd-in" id="reIconType" placeholder="Or type any emoji" autocomplete="off"></div>
      <div class="re-kind"><div class="fd-chips" id="reKind">${KINDS.map(([k, t]) => `<button class="fd-chip${k === r.dish_type ? ' on' : ''}" data-k="${k}">${t}</button>`).join('')}</div><span class="re-hint">${KIND_HINT[r.dish_type] || ''}</span></div>
      <div class="fd-err" id="reErr"></div>
      <div class="fd-cols re-cols">
        <div class="re-left">
          <div class="fd-sec">Ingredients</div>
          <div class="fd-scroll" id="reRows">${rowsHtml()}</div>
          <div class="re-add"><input class="fd-in" id="reSearch" placeholder="Add an ingredient: search foods or recipes" autocomplete="off"><div class="re-results" id="reResults"></div></div>
        </div>
        <div class="re-right"><div class="fd-sec">Method</div>
          <textarea class="fd-in re-method" id="reMethod" placeholder="Write the steps here. It saves when you tap outside the box.">${esc(r.method || '')}</textarea></div>
      </div>`;
  }
  function rowsHtml() {
    if (!ed.rows.length) return '<div class="fd-empty">No ingredients yet. Search below to add the first one.</div>';
    return ed.rows.map((row, i) => `<div class="fd-ing re-ing${+row.last_grams > 0 ? '' : ' zero'}">
      <span class="fd-ico">${esc(iconOf(row))}</span>
      <span class="fd-txt"><b>${esc(nameOf(row))}</b>${row.source_recipe_id ? '<span>a batch from the freezer</span>' : +row.last_grams > 0 ? '' : '<span>not used last time</span>'}</span>
      <input class="fd-in" data-i="${i}" inputmode="decimal" value="${+row.last_grams ? +(+row.last_grams).toFixed(1) : 0}" aria-label="Grams of ${esc(nameOf(row))}"><span class="g">g</span>
      <span class="re-move"><button data-up="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button data-down="${i}" aria-label="Move down"${i < ed.rows.length - 1 ? '' : ' disabled'}>↓</button></span>
      <button class="re-x${ed.armedRow === row.id ? ' armed' : ''}" data-x="${i}" aria-label="Remove">${ed.armedRow === row.id ? 'Remove' : '✕'}</button></div>`).join('');
  }
  const redrawRows = () => { box.querySelector('#reRows').innerHTML = rowsHtml(); };
  function flash(t) { const m = box.querySelector('#reMsg'); if (!m) return; m.textContent = t; clearTimeout(flash.t); flash.t = setTimeout(() => { m.textContent = ''; }, 1800); }
  function fail(x) { const e = box.querySelector('#reErr'); if (e) e.textContent = failMsg(x); }

  // what's typed in the name and method boxes but not saved yet (an empty name is never saved)
  function typed() {
    const out = {}, n = box.querySelector('#reName'), m = box.querySelector('#reMethod');
    if (n && n.value.trim() && n.value.trim() !== ed.r.name) out.name = n.value.trim();
    if (m) { const v = m.value.replace(/\s+$/, ''); if (v !== (ed.r.method || '')) out.method = v || null; }
    return out;
  }
  // every save also takes whatever is typed, so tapping an icon, a kind or Done never loses text
  async function saveRecipe(body = {}) {
    const cur = ed, all = { ...typed(), ...body };
    if (!Object.keys(all).length) return true;
    box.querySelector('#reErr').textContent = '';
    try {
      await homeDB.patch(`recipes?id=eq.${cur.r.id}`, all); Object.assign(cur.r, all); flash('Saved');
      await R.reload(); if (ed === cur) R.select(cur.r.id);
      return true;
    } catch (x) { fail(x); return false; }
  }

  // ---------- clicks ----------
  box.addEventListener('click', async e => {
    if (!ed || !box.querySelector('.re-head')) return;
    const t = e.target;
    if (t.closest('#reIcon')) { ed.iconsOpen = !ed.iconsOpen; box.querySelector('#reIcons').hidden = !ed.iconsOpen; return; }
    const ic = t.closest('#reIcons [data-ic]');
    if (ic) { ed.iconsOpen = false; await saveRecipe({ icon: ic.dataset.ic }); draw(); return; }
    const k = t.closest('#reKind [data-k]');
    if (k && k.dataset.k !== ed.r.dish_type) { await saveRecipe({ dish_type: k.dataset.k }); draw(); return; }
    if (t.closest('#reDone')) { if (!(await saveRecipe())) return; const r = R.list().find(x => x.id === ed.r.id) || ed.r; ed = null; R.cook(r); return; }
    if (t.closest('#reDel')) return del();
    const up = t.closest('[data-up]'), down = t.closest('[data-down]');
    if (up || down) return move(+(up || down).dataset[up ? 'up' : 'down'], up ? -1 : 1);
    const x = t.closest('[data-x]');
    if (x) return remove(+x.dataset.x);
    const add = t.closest('#reResults [data-add]');
    if (add) return addIngredient(add.dataset.kind, add.dataset.add);
  });

  // name: saves when you leave the box or press Return (never empty)
  box.addEventListener('keydown', e => { if (e.target.id === 'reName' && e.key === 'Enter') e.target.blur(); });
  box.addEventListener('focusout', e => {
    if (!ed) return;
    const t = e.target;
    if (t.id === 'reName' && !t.value.trim()) { t.value = ed.r.name; return; }
    if (t.id === 'reName' || t.id === 'reMethod') saveRecipe();
  });
  // amounts save when the box changes; typed emoji becomes the icon
  box.addEventListener('change', async e => {
    if (!ed) return;
    const t = e.target;
    if (t.matches('.re-ing .fd-in')) {
      const row = ed.rows[+t.dataset.i], g = Math.max(0, parseFloat(t.value) || 0);
      if (Math.abs(g - (+row.last_grams || 0)) < 0.05) return;
      try { await homeDB.patch(`recipe_ingredients?id=eq.${row.id}`, { last_grams: Math.round(g * 10) / 10 }); row.last_grams = Math.round(g * 10) / 10; flash('Saved'); redrawRows(); }
      catch (x) { fail(x); t.value = +row.last_grams || 0; }
    }
    if (t.id === 'reIconType') { const v = oneEmoji(t.value); if (v) { ed.iconsOpen = false; await saveRecipe({ icon: v }); draw(); } }
  });
  box.addEventListener('input', e => {
    if (!ed) return;
    if (e.target.matches('.re-ing .fd-in')) { e.target.value = e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''); e.target.closest('.re-ing').classList.toggle('zero', !(parseFloat(e.target.value) > 0)); }
    if (e.target.id === 'reSearch') search(e.target.value);
  });

  // ---------- reorder, remove ----------
  async function move(i, d) {
    const j = i + d; if (j < 0 || j >= ed.rows.length) return;
    const rows = ed.rows.slice(); [rows[i], rows[j]] = [rows[j], rows[i]];
    const before = ed.rows; ed.rows = rows; redrawRows();
    try {
      await Promise.all(rows.map((row, k) => row.sort_order === k ? null : homeDB.patch(`recipe_ingredients?id=eq.${row.id}`, { sort_order: k }).then(() => { row.sort_order = k; })));
    } catch (x) { ed.rows = before; redrawRows(); fail(x); }
  }
  async function remove(i) {
    const row = ed.rows[i];
    if (ed.armedRow !== row.id) { ed.armedRow = row.id; redrawRows(); setTimeout(() => { if (ed && ed.armedRow === row.id) { ed.armedRow = null; redrawRows(); } }, 3000); return; }
    ed.armedRow = null;
    try { await homeDB.del(`recipe_ingredients?id=eq.${row.id}`); ed.rows.splice(i, 1); redrawRows(); flash('Removed'); }
    catch (x) { fail(x); redrawRows(); }
  }

  // ---------- add an ingredient: a food or a batch of another recipe ----------
  let sReq = 0, sTimer = null;
  function search(q) {
    clearTimeout(sTimer); const res = box.querySelector('#reResults');
    q = q.trim();
    if (q.length < 2) { res.innerHTML = ''; return; }
    sTimer = setTimeout(async () => {
      const id = ++sReq, low = q.toLowerCase();
      const have = new Set(ed.rows.map(r => r.food_id || 'r:' + r.source_recipe_id));
      const recs = R.list().filter(r => r.id !== ed.r.id && r.name.toLowerCase().includes(low));
      let foods = [];
      try { foods = await homeDB.rpc('search_foods', { query: q, max_results: 20, include_archive: false }); } catch (e) { /* recipes still show */ }
      if (id !== sReq || !ed) return;
      const line = (kind, key, icon, name, sub, inList) => `<button class="fd-row re-res" ${inList ? 'disabled' : `data-kind="${kind}" data-add="${esc(key)}"`}><span class="fd-ico">${esc(icon)}</span><span class="fd-txt"><b>${esc(name)}</b><span>${inList ? 'already on the list' : sub}</span></span><span class="re-plus">${inList ? '' : '+'}</span></button>`;
      res.innerHTML = recs.map(r => line('recipe', r.id, r.icon, r.name, 'a batch of this recipe, from the freezer', have.has('r:' + r.id))).join('') +
        foods.map(f => line('food', f.id, (ov()[f.id] && ov()[f.id].icon) || f.icon || '🍽️', (ov()[f.id] && ov()[f.id].display_name) || f.display_name,
          f.kcal_per_100g === null || f.kcal_per_100g === undefined ? '? kcal / 100 g' : `${fmt(f.kcal_per_100g)} kcal / 100 g`, have.has(f.id))).join('') ||
        '<div class="fd-empty">Nothing found. Make it as your own food in the Pantry first.</div>';
    }, 220);
  }
  async function addIngredient(kind, key) {
    if (kind === 'recipe' && key === ed.r.id) return fail({ message: 'A recipe can’t be made out of itself.' });
    const order = ed.rows.reduce((m, r) => Math.max(m, r.sort_order ?? 0), -1) + 1;
    const row = { recipe_id: ed.r.id, food_id: kind === 'food' ? key : null, source_recipe_id: kind === 'recipe' ? key : null, last_grams: 0, sort_order: order };
    try {
      await homeDB.insert('recipe_ingredients', row);
      if (kind === 'food') homeDB.upsert('user_foods', { user_id: homeDB.userId(), food_id: key }, 'user_id,food_id').catch(() => {});   // into the Pantry
    } catch (x) { return fail(/duplicate|unique/i.test(x.message) ? { message: 'That’s already on this recipe’s list.' } : x); }
    await loadRows();
    const s = box.querySelector('#reSearch'); s.value = ''; box.querySelector('#reResults').innerHTML = '';
    redrawRows(); flash('Added');
    const inp = box.querySelector(`.re-ing .fd-in[data-i="${ed.rows.length - 1}"]`);
    if (inp) { inp.scrollIntoView({ block: 'nearest' }); inp.focus(); inp.select(); }
  }

  // ---------- delete the recipe ----------
  async function del() {
    if (!ed.armedDel) { ed.armedDel = true; box.querySelector('#reDel').textContent = 'Tap again to delete'; setTimeout(() => { if (ed && ed.armedDel) { ed.armedDel = false; const b = box.querySelector('#reDel'); if (b) b.textContent = 'Delete'; } }, 3000); return; }
    ed.armedDel = false; box.querySelector('#reDel').textContent = 'Delete';
    try {
      const users = await homeDB.get(`recipe_ingredients?select=recipe_id&source_recipe_id=eq.${ed.r.id}`);
      const names = [...new Set(users.map(u => (R.list().find(r => r.id === u.recipe_id) || {}).name).filter(Boolean))];
      if (names.length) return fail({ message: `${names.join(' and ')} ${names.length === 1 ? 'uses' : 'use'} this as an ingredient, so it can’t be deleted.` });
      await homeDB.del(`recipes?id=eq.${ed.r.id}`);
    } catch (x) {
      return fail(x.code === '23503' || /foreign key/i.test(x.message) ? { message: 'This recipe has been cooked at least once, so it can’t be deleted.' } : x);
    }
    ed = null; await R.reload(); R.clear();
  }

  window.foodRecipeEdit = { open, create };
})();

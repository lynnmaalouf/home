// Food tab: Quick add. Same rules as the old calorie tracker:
// - Tiles: Lynn's pinned foods, most-eaten first (counted over everything she ever logged).
// - Search: her pantry first (pinned foods, anything she's eaten, foods she made), searched right here.
//   Under it, "Search all foods" asks the database's search_foods across the whole USDA list (archive too).
// - Amount: opens on the unit she used last time for that food (see units.js); grams are what's stored.
// - Saving copies that food's numbers per 100 g, scaled to the grams, into the log row, so a later
//   edit to the food never changes a day already eaten. Unknown values stay unknown (null), never 0.
// - Rough entry: kcal is the one number it needs; name and the other numbers can be left empty
//   (an empty number is saved as unknown, an empty name as "Rough entry"). Saved as an estimate (shown with ~).
// Signed out (while designing), the sample tiles stay and tapping asks to sign in.
(function () {
  const app = window.foodApp, U = window.foodUnits;
  if (!app || !U) return;
  const { esc, fmt } = app;
  const FOOD_COLS = 'id,display_name,icon,category,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,fibre_per_100g,owner_id';
  const NUTS = [['kcal', 'kcal_per_100g', 'kcal', ''], ['protein_g', 'protein_per_100g', 'Protein', 'g'], ['carbs_g', 'carbs_per_100g', 'Carbs', 'g'],
    ['fat_g', 'fat_per_100g', 'Fat', 'g'], ['fibre_g', 'fibre_per_100g', 'Fibre', 'g']];
  let overrides = {}, pinned = [], pantry = [], lastUse = {}, loaded = false;   // lastUse[food_id] = {unit_name|null, unit_amount, grams}

  const nameOf = f => (overrides[f.id] && overrides[f.id].display_name && overrides[f.id].display_name.trim()) || f.display_name;
  const iconOf = f => (overrides[f.id] && overrides[f.id].icon && overrides[f.id].icon.trim()) || f.icon || '🍽️';
  const signedIn = () => window.homeDB && homeDB.signedIn();
  const dayWord = () => app.dayWord();

  async function load() {
    if (!signedIn()) return;
    try {
      const [uf, history] = await Promise.all([
        homeDB.get('user_foods?select=food_id,display_name,icon,is_pinned'),
        homeDB.get('log_entries?select=food_id,unit_name,unit_amount,grams&source_type=eq.food&food_id=not.is.null&order=logged_at.desc&limit=2000'),
      ]);
      overrides = {}; uf.forEach(r => { overrides[r.food_id] = r; });
      const count = {}; lastUse = {};
      history.forEach(r => { count[r.food_id] = (count[r.food_id] || 0) + 1; if (!(r.food_id in lastUse)) lastUse[r.food_id] = r; });
      const ids = uf.filter(r => r.is_pinned).map(r => r.food_id);
      const foods = ids.length ? await homeDB.get(`foods?select=${FOOD_COLS}&id=in.(${ids.join(',')})`) : [];
      pinned = foods.sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0) || nameOf(a).localeCompare(nameOf(b)));
      // pantry = pinned + renamed + ever eaten + her own foods
      const have = new Set(foods.map(f => f.id));
      const more = [...new Set([...uf.map(r => r.food_id), ...Object.keys(count)])].filter(x => !have.has(x));
      const [extra, own] = await Promise.all([
        more.length ? homeDB.get(`foods?select=${FOOD_COLS}&id=in.(${more.join(',')})`) : [],
        homeDB.get(`foods?select=${FOOD_COLS}&owner_id=eq.${homeDB.userId()}&archived=eq.false`),
      ]);
      const all = new Map(); [...foods, ...extra, ...own].forEach(f => all.set(f.id, f));
      pantry = [...all.values()].sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0) || nameOf(a).localeCompare(nameOf(b)));
      loaded = true;
      drawTiles();
    } catch (e) { /* keep what's showing; next open tries again */ }
  }

  function drawTiles(list) {
    const box = document.getElementById('qaTiles');
    if (!box || !loaded) return;
    const items = list || pinned;   // every pinned food; the card scrolls
    box.classList.toggle('qa-results', !!list);
    const more = list && search.value.trim() && !box._wide ? `<button class="qa-more" id="qaMore">Search all foods</button>` : '';
    box.innerHTML = (items.length ? items.map(f => list
      ? `<button class="qa-row" data-id="${f.id}"><span class="e">${esc(iconOf(f))}</span><b>${esc(nameOf(f))}</b><small>${fmt(f.kcal_per_100g)} kcal / 100 g</small></button>`
      : `<button class="fd-tile" data-id="${f.id}"><i>${esc(iconOf(f))}</i><b>${esc(nameOf(f))}</b></button>`).join('')
      : `<div class="fd-empty">${list ? (box._wide ? 'Nothing found' : 'Not in your pantry') : 'Pin foods to see them here'}</div>`) + more;
    box._foods = new Map(items.map(f => [f.id, f]));
  }

  // ----- search -----
  let req = 0;
  const search = document.getElementById('qaSearch');
  search.addEventListener('focus', () => { if (!signedIn()) { search.blur(); homeDB.signInSheet(load); } });
  search.addEventListener('input', () => {
    const q = search.value.trim(); ++req;
    const box = document.getElementById('qaTiles'); box._wide = false;
    if (!q) { drawTiles(); return; }
    const words = q.toLowerCase().split(/\s+/);
    drawTiles(pantry.filter(f => { const n = nameOf(f).toLowerCase(); return words.every(w => n.includes(w)); }).slice(0, 40));
  });
  // the whole database, only when she asks
  async function searchAll() {
    const q = search.value.trim(), id = ++req, box = document.getElementById('qaTiles');
    if (!q) return;
    box._wide = true; box.innerHTML = '<div class="fd-empty">Searching all foods…</div>';
    try {
      const rows = await homeDB.rpc('search_foods', { query: q, max_results: 40, include_archive: true });
      if (id === req) drawTiles(rows);
    } catch (e) { if (id === req) box.innerHTML = '<div class="fd-empty">Search isn’t working right now</div>'; }
  }
  search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchAll(); } });

  document.getElementById('qaTiles').addEventListener('click', e => {
    if (e.target.closest('#qaMore')) return searchAll();
    const b = e.target.closest('[data-id], .fd-tile'); if (!b) return;
    if (!signedIn()) return homeDB.signInSheet(load);
    const f = e.currentTarget._foods && e.currentTarget._foods.get(b.dataset.id);
    if (f) amountSheet(f);
  });

  // ----- amount -----
  // entry = an Eaten row being changed (opens on its amount; Save rewrites it, Delete removes it)
  async function amountSheet(food, entry) {
    const last = entry || lastUse[food.id];
    let units = [], unit = null;
    try {
      const own = await homeDB.get(`food_units?select=id,unit_name,grams,is_default,owner_id&food_id=eq.${food.id}`);
      const r = U.resolveUnits([...own.map(u => ({ ...u, grams: +u.grams })), ...U.builtInUnits(food.category, food.display_name)]);
      units = r.units; unit = U.openingUnit(units, r.defaultUnit, last ? last.unit_name : undefined);
    } catch (e) { units = []; unit = null; }
    let amount = unit ? (last && last.unit_name === unit.unit_name && +last.unit_amount > 0 ? +last.unit_amount : 1)
                      : (last && last.unit_name === null && +last.grams > 0 ? +last.grams : 100);

    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(iconOf(food))}</span><h3>${esc(nameOf(food))}<small>${fmt(food.kcal_per_100g)} kcal per 100 g</small></h3></div>
      <div class="fd-chips" id="amUnits"></div>
      <div class="fd-amt"><button class="fd-chip" data-s="-1">−</button><input class="fd-in" id="amIn" inputmode="decimal"><span id="amU"></span><button class="fd-chip" data-s="1">+</button></div>
      <div class="fd-preview" id="amPrev"></div>
      <div class="fd-err" id="amErr"></div>${entry ? window.foodEaten.buttons() : `<button class="fd-go" id="amGo" style="width:100%">Add to ${dayWord()}</button>`}`);
    const S = app.sheet, inp = S.querySelector('#amIn');
    const grams = () => { const n = parseFloat(String(inp.value).replace(',', '.')); return n > 0 ? (unit ? n * unit.grams : n) : null; };
    function paint() {
      S.querySelector('#amUnits').innerHTML = [...units, null].map(u => `<button class="fd-chip${u === unit ? ' on' : ''}" data-u="${u ? esc(u.unit_name) : ''}">${u ? esc(u.unit_name) + (u.unit_name === 'ml' ? '' : `<small>${fmt(u.grams)} g</small>`) : 'grams'}</button>`).join('');
      S.querySelector('#amU').textContent = unit ? '' : 'g';
      const g = grams();
      S.querySelector('#amPrev').innerHTML = NUTS.map(([, per, label, u]) => {
        const v = food[per]; const val = g === null ? '–' : v === null ? '?' : u ? (Math.round(v * g / 10) / 10) : fmt(v * g / 100);
        return `<div><b>${val}${u && g !== null && v !== null ? '<small> g</small>' : ''}</b><span>${label}${unit && g !== null && label === 'kcal' ? ` · ${fmt(g)} g` : ''}</span></div>`;
      }).join('');
      S.querySelector('#amGo').disabled = g === null;
    }
    inp.value = String(amount);
    S.querySelector('#amUnits').addEventListener('click', e => {
      const b = e.target.closest('[data-u]'); if (!b) return;
      const next = b.dataset.u ? units.find(u => u.unit_name === b.dataset.u) : null;
      if (next === unit) return; unit = next; inp.value = unit ? '1' : '100'; paint();
    });
    inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); paint(); });
    S.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
      const cur = parseFloat(inp.value) || 0, step = unit ? 1 : 10, d = +b.dataset.s;
      const next = d > 0 ? Math.floor(cur / step) * step + step : Math.ceil(cur / step) * step - step;
      if (next >= (unit ? 1 : 10)) { inp.value = String(next); paint(); }
    }));
    S.querySelector('#amGo').addEventListener('click', async () => {
      const g = grams(); if (g === null) return;
      const go = S.querySelector('#amGo'), err = S.querySelector('#amErr'); go.disabled = true; err.textContent = '';
      const scaled = per => food[per] === null || food[per] === undefined ? null : +food[per] * g / 100;
      if (entry) {
        const nums = { grams: Math.round(g * 10) / 10, unit_name: unit ? unit.unit_name : null, unit_amount: unit ? parseFloat(inp.value) : null,
          kcal: scaled('kcal_per_100g'), protein_g: scaled('protein_per_100g'), carbs_g: scaled('carbs_per_100g'), fat_g: scaled('fat_per_100g'), fibre_g: scaled('fibre_per_100g') };
        return window.foodEaten.save(entry, nums, go, err);
      }
      const row = { id: crypto.randomUUID(), owner_id: homeDB.userId(), log_date: app.dayKey(), logged_at: new Date().toISOString(),
        source_type: 'food', food_id: food.id, display_name: nameOf(food), icon: iconOf(food), grams: Math.round(g * 10) / 10,
        unit_name: unit ? unit.unit_name : null, unit_amount: unit ? parseFloat(inp.value) : null,
        kcal: scaled('kcal_per_100g'), protein_g: scaled('protein_per_100g'), carbs_g: scaled('carbs_per_100g'), fat_g: scaled('fat_per_100g'), fibre_g: scaled('fibre_per_100g'),
        is_estimate: false, note: null };
      try {
        await homeDB.insert('log_entries', row);
        lastUse[food.id] = row; app.closeSheet(); search.value = ''; drawTiles(); app.reloadDay();
      } catch (x) { err.textContent = navigator.onLine ? x.message : 'No connection. Nothing was saved.'; go.disabled = false; }
    });
    if (entry) window.foodEaten.wireDelete(entry);
    paint(); setTimeout(() => inp.select(), 250);
  }
  window.foodQuick = { amountSheet, FOOD_COLS, reload: () => load() };

  // ----- rough entry -----
  document.getElementById('qaRough').addEventListener('click', () => {
    if (!signedIn()) return homeDB.signInSheet(load);
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">🍽️</span><h3>Rough entry</h3></div>
      <input class="fd-in" id="rgName" placeholder="What was it?" autocomplete="off">
      <div class="fd-five">${NUTS.map(([k, , label]) => `<label>${label}<input class="fd-in" data-k="${k}" inputmode="decimal"></label>`).join('')}</div>
      <div class="fd-err" id="rgErr"></div><button class="fd-go" id="rgGo" style="width:100%">Add to ${dayWord()}</button>`);
    const S = app.sheet, go = S.querySelector('#rgGo'), name = S.querySelector('#rgName');
    const val = k => { const v = S.querySelector(`[data-k="${k}"]`).value.replace(',', '.').trim(); const n = parseFloat(v); return v === '' || !(n >= 0) ? null : n; };
    const check = () => { go.disabled = val('kcal') === null; };   // kcal is all it needs; a blank name saves as "Rough entry"
    S.addEventListener('input', e => { if (e.target.dataset.k) e.target.value = e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''); check(); });
    go.addEventListener('click', async () => {
      go.disabled = true; const err = S.querySelector('#rgErr'); err.textContent = '';
      const row = { id: crypto.randomUUID(), owner_id: homeDB.userId(), log_date: app.dayKey(), logged_at: new Date().toISOString(),
        source_type: 'freeform', food_id: null, display_name: name.value.trim() || 'Rough entry', icon: '🍽️', grams: null, unit_name: null, unit_amount: null,
        kcal: val('kcal'), protein_g: val('protein_g'), carbs_g: val('carbs_g'), fat_g: val('fat_g'), fibre_g: val('fibre_g'), is_estimate: true, note: null };
      try { await homeDB.insert('log_entries', row); app.closeSheet(); app.reloadDay(); }
      catch (x) { err.textContent = navigator.onLine ? x.message : 'No connection. Nothing was saved.'; go.disabled = false; }
    });
    check(); setTimeout(() => S.querySelector('[data-k="kcal"]').focus(), 250);
  });

  // "Describe a meal" needs an AI helper running online (the key can't live in the page): later.
  document.getElementById('qaDescribe').disabled = true;
  document.getElementById('qaDescribe').title = 'Coming later';

  if (window.homeDB) homeDB.onChange(on => { if (on) load(); });
  const prevShow = window.showFood;
  window.showFood = function () { prevShow(); if (!loaded) load(); };
})();

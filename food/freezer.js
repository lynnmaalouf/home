// Food tab: the Freezer card. Same rules as the old calorie tracker (stock.ts, stock-actions.ts,
// log-actions.ts addCookPortionEntry, cook-actions.ts setRemainingGrams):
// - Shows active batches that were weighed (portions) or bulk (tubs, by grams), oldest first.
// - What's left is never stored: it's the cooked weight minus grams eaten (log entries) minus the
//   one correction row (cook_adjustments) minus grams used in other cooks (cook_ingredients).
// - A batch with less than 1/8 of a portion left (or under 1 g for a tub) counts as finished and hides.
// - Eat logs a share of the batch's own totals: grams / cooked weight × the batch totals.
//   Portion entries are stored with unit "portion" and the number of portions.
// - − / + set what's left in whole portions by rewriting the single correction row; they never
//   touch calories and can't go above what's possible given what was eaten.
// - Age turns amber from 30 days.
(function () {
  const app = window.foodApp;
  if (!app) return;
  const { esc, fmt } = app;
  const box = document.getElementById('frz');
  const head = box.closest('.v4-frz').querySelector('.fd-h small');
  const COLS = 'id,recipe_id,code,name,cooked_at,yield_mode,total_weight_g,portions_made,total_kcal,total_protein_g,total_carbs_g,total_fat_g,total_fibre_g,recipes(name,icon,accent_color)';
  let lines = [], loaded = false;
  const signedIn = () => window.homeDB && homeDB.signedIn();
  const dayWord = () => app.dayWord();

  const quarters = q => { const w = Math.floor(q / 4), f = ['', '¼', '½', '¾'][q % 4]; return w === 0 && !f ? '0' : w === 0 ? f : `${w}${f}`; };
  const formatPortions = p => quarters(Math.round(p * 4));
  const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
  const ageText = d => d < 14 ? `${d} d` : `${Math.round(d / 7)} wk`;
  const sum = (rows, key, val) => rows.reduce((m, r) => { m[r[key]] = (m[r[key]] || 0) + (+r[val] || 0); return m; }, {});

  function line(c, eaten, adjusted, taken, today) {
    const total = c.total_weight_g === null ? null : +c.total_weight_g;
    const pw = total !== null && c.portions_made > 0 ? total / c.portions_made : 0;
    const remainingG = total === null ? 0 : Math.max(0, total - (eaten[c.id] || 0) - (adjusted[c.id] || 0) - (taken[c.id] || 0));
    const share = t => t === null || !(c.portions_made >= 1) ? null : +t / c.portions_made;
    return { c, bulk: c.yield_mode === 'bulk', total, pw, remainingG, eatenG: eaten[c.id] || 0, takenG: taken[c.id] || 0,
      remainingPortions: pw > 0 ? remainingG / pw : 0, kcalPP: share(c.total_kcal), proteinPP: share(c.total_protein_g),
      age: days(String(c.cooked_at).slice(0, 10), today), name: (c.name && c.name.trim()) || c.recipes.name, icon: c.recipes.icon || '🍲' };
  }
  const finished = l => l.total === null || (l.bulk ? l.remainingG < 1 : l.remainingPortions < 0.125);

  async function load() {
    if (!signedIn()) return;
    try {
      const cooks = (await homeDB.get(`cooks?select=${COLS}&status=eq.active&yield_mode=in.(weighed,bulk)&order=cooked_at.asc,created_at.asc,id.asc`)).filter(c => c.recipes);
      const ids = cooks.map(c => c.id).join(',');
      const [eaten, adj, taken] = ids ? await Promise.all([
        homeDB.get(`log_entries?select=cook_id,grams&cook_id=in.(${ids})`),
        homeDB.get(`cook_adjustments?select=cook_id,grams&cook_id=in.(${ids})`),
        homeDB.get(`cook_ingredients?select=source_cook_id,grams&source_cook_id=in.(${ids})`),
      ]) : [[], [], []];
      const today = app.todayKey();
      lines = cooks.map(c => line(c, sum(eaten, 'cook_id', 'grams'), sum(adj, 'cook_id', 'grams'), sum(taken, 'source_cook_id', 'grams'), today)).filter(l => !finished(l));
      loaded = true; box.dataset.live = '1'; render();
    } catch (e) { /* keep what's showing */ }
  }

  function render() {
    if (!loaded) return;
    const portions = lines.filter(l => !l.bulk).reduce((s, l) => s + Math.round(l.remainingPortions * 4) / 4, 0);
    head.textContent = lines.length ? `${lines.length} batch${lines.length === 1 ? '' : 'es'}${portions ? ` · ${formatPortions(portions)} portions` : ''}` : '';
    box.innerHTML = lines.length ? lines.map((l, i) => {
      const old = l.age >= 30 ? ' old' : '';
      if (l.bulk) {
        const per100 = l.c.total_kcal === null || !l.total ? null : +l.c.total_kcal / l.total * 100;
        return `<div class="v4-b tub" data-i="${i}"><div class="v4-bh"><span class="e">${esc(l.icon)}</span><b>${esc(l.name)}</b></div>
          <div class="v4-bs">${per100 === null ? '? kcal' : fmt(per100) + ' kcal'} / 100 g · <span class="a${old}">${ageText(l.age)}</span></div><div class="v4-pips"></div>
          <div class="v4-bf"><span>${fmt(l.remainingG)} g left</span><button class="eat">Eat</button></div></div>`;
      }
      // up to 10 portions: one block each. Bigger batches: one smooth bar, so 20 still fits on one line.
      const made = l.c.portions_made || 0;
      const pips = made > 10
        ? `<b class="v4-pbar" style="width:${Math.max(0, Math.min(100, l.remainingPortions / made * 100))}%"></b>`
        : Array.from({ length: made }, (_, k) => `<i class="${k < Math.floor(l.remainingPortions + 1e-6) ? 'on' : ''}"></i>`).join('');
      return `<div class="v4-b" data-i="${i}"><div class="v4-bh"><span class="e">${esc(l.icon)}</span><b>${esc(l.name)}</b></div>
        <div class="v4-bs">${l.kcalPP === null ? '?' : fmt(l.kcalPP)} kcal · ${l.proteinPP === null ? '?' : fmt(l.proteinPP)} g · <span class="a${old}">${ageText(l.age)}</span></div><div class="v4-pips${made > 10 ? ' big' : ''}">${pips}</div>
        <div class="v4-bf"><button data-s="-1">−</button><span>${formatPortions(l.remainingPortions)}/${l.c.portions_made}</span><button data-s="1">+</button><button class="eat">Eat</button></div></div>`;
    }).join('') : '<div class="fd-empty">Nothing in the freezer yet. Cook a batch to see it here.</div>';
  }

  // − / +: whole portions, written as the one correction row (old app: setRemainingGrams)
  // + goes to the next whole portion above what's left, − to the next whole one below
  // (4½ → + → 5, 4½ → − → 4). + can't go past what's really there (total − eaten − used);
  // reaching that removes the correction altogether.
  async function step(l, d) {
    if (!(l.pw > 0) || l.total === null) return;
    const r = l.remainingPortions, most = (l.total - l.eatenG - l.takenG) / l.pw;
    let next = d > 0 ? Math.floor(r + 1e-6) + 1 : Math.ceil(r - 1e-6) - 1;
    next = Math.max(0, Math.min(most, next));
    if (Math.abs(next - r) < 1e-6) return;
    const gap = Math.max(0, (l.total - l.eatenG - l.takenG) - next * l.pw);
    try {
      await homeDB.del(`cook_adjustments?cook_id=eq.${l.c.id}`);
      if (gap >= 0.05) await homeDB.insert('cook_adjustments', { cook_id: l.c.id, grams: Math.round(gap * 10) / 10, reason: 'reconcile' });
      await load();
    } catch (e) { /* stays as it was */ }
  }

  // Eat: 1 / ½ / ¼ / 1½ portions, or grams. Tubs: grams only.
  function eatSheet(l) {
    const total = { kcal: l.c.total_kcal, protein_g: l.c.total_protein_g, carbs_g: l.c.total_carbs_g, fat_g: l.c.total_fat_g, fibre_g: l.c.total_fibre_g };
    const CH = l.bulk ? [] : [[1, '1 portion'], [0.5, '½'], [0.25, '¼'], [1.5, '1½']];
    let portions = l.bulk ? null : 1;
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(l.icon)}</span><h3>${esc(l.name)}<small>${l.bulk ? `${fmt(l.remainingG)} g left` : `${l.kcalPP === null ? '?' : fmt(l.kcalPP)} kcal · ${fmt(l.pw)} g a portion`}</small></h3></div>
      <div class="fd-chips" id="ezCh"></div>
      <div class="fd-amt" id="ezG" style="display:none"><input class="fd-in" id="ezIn" inputmode="decimal" placeholder="0"><span>g</span></div>
      <div class="fd-preview" id="ezPrev"></div>
      <div class="fd-err" id="ezErr"></div><button class="fd-go" id="ezGo" style="width:100%">Add to ${dayWord()}</button>`);
    const S = app.sheet, inp = S.querySelector('#ezIn');
    const grams = () => portions !== null ? portions * l.pw : (parseFloat(inp.value) > 0 ? parseFloat(inp.value) : null);
    function paint() {
      S.querySelector('#ezCh').innerHTML = CH.map(([v, t]) => `<button class="fd-chip${portions === v ? ' on' : ''}" data-p="${v}">${t}</button>`).join('') +
        (CH.length ? `<button class="fd-chip${portions === null ? ' on' : ''}" data-p="">grams</button>` : '');
      S.querySelector('#ezG').style.display = portions === null ? '' : 'none';
      const g = grams(), share = g === null || !l.total ? null : g / l.total;
      const left = g === null ? null : l.remainingG - g;
      S.querySelector('#ezPrev').innerHTML = [['kcal', 'kcal', ''], ['protein_g', 'Protein', 'g'], ['carbs_g', 'Carbs', 'g'], ['fat_g', 'Fat', 'g'], ['fibre_g', 'Fibre', 'g']].map(([k, lab, u]) => {
        const v = share === null ? '–' : total[k] === null ? '?' : u ? Math.round(+total[k] * share * 10) / 10 : fmt(+total[k] * share);
        return `<div><b>${v}${u && share !== null && total[k] !== null ? '<small> g</small>' : ''}</b><span>${lab}</span></div>`;
      }).join('');
      const err = S.querySelector('#ezErr');
      const over = left !== null && left < -0.5;
      err.textContent = over ? `Only ${l.bulk ? fmt(l.remainingG) + ' g' : formatPortions(l.remainingPortions) + ' left'}${l.bulk ? ' left' : ''}` : left === null ? '' : `Left after: ${l.bulk ? fmt(Math.max(0, left)) + ' g' : formatPortions(Math.max(0, left) / l.pw) + ' portions'}`;
      err.style.color = over ? '' : 'var(--ink-3)';
      S.querySelector('#ezGo').disabled = g === null || over;
    }
    S.querySelector('#ezCh').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; portions = b.dataset.p === '' ? null : +b.dataset.p; paint(); if (portions === null) inp.focus(); });
    inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); paint(); });
    S.querySelector('#ezGo').addEventListener('click', async () => {
      const g = grams(); if (g === null || !l.total) return;
      const go = S.querySelector('#ezGo'); go.disabled = true;
      const share = g / l.total, scaled = t => t === null ? null : +t * share;
      const row = { id: crypto.randomUUID(), owner_id: homeDB.userId(), log_date: app.dayKey(), logged_at: new Date().toISOString(),
        source_type: 'cook', cook_id: l.c.id, food_id: null, display_name: l.name, icon: l.icon, grams: Math.round(g * 10) / 10,
        unit_name: portions === null ? null : 'portion', unit_amount: portions,
        kcal: scaled(total.kcal), protein_g: scaled(total.protein_g), carbs_g: scaled(total.carbs_g), fat_g: scaled(total.fat_g), fibre_g: scaled(total.fibre_g),
        is_estimate: false, note: null };
      try { await homeDB.insert('log_entries', row); app.closeSheet(); app.reloadDay(); load(); }
      catch (x) { S.querySelector('#ezErr').textContent = navigator.onLine ? x.message : 'No connection. Nothing was saved.'; go.disabled = false; }
    });
    paint();
  }

  box.addEventListener('click', e => {
    const tile = e.target.closest('.v4-b'); if (!tile) return;
    if (!signedIn()) { if (e.target.closest('button')) homeDB.signInSheet(load); return; }
    const l = lines[+tile.dataset.i]; if (!l) return;
    const s = e.target.closest('[data-s]');
    if (s) return step(l, +s.dataset.s);
    if (e.target.closest('.eat')) eatSheet(l);
  });

  if (window.homeDB) homeDB.onChange(on => { if (on) load(); });
  const prevShow = window.showFood;
  window.showFood = function () { prevShow(); load(); };
  window.foodFreezer = { reload: load, lines: () => lines, ready: () => loaded };
})();

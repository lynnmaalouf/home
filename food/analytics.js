// Food → Analytics (30 Dec 2026). One page, four cards, all on screen at once:
//   left:  Weight trend (since the 17 Dec fresh start) · Calories day by day (last 4 weeks)
//   right: Protein & fibre (week by week, last 4 weeks) · 30 plants a week (this week so far + the 3 before)
// Colours speak like everywhere else: blue under the range, teal in it, amber over. Workout days
// (ticked on the Day page) count against their own range. Today is left out of the food cards:
// it isn't finished yet. Weight rules match the Today card: an average needs 3 readings in 7 days,
// gaps stay gaps. Real data starts at the fresh start; older rows stay in the database, ignored here.
// No streaks, no scores, no "good/bad" words, no emojis.
(function () {
  const app = window.foodApp;
  if (!app || !window.homeDB) return;
  const { fmt, esc } = app;
  const FRESH_START = '2026-12-17';
  const DAYS = 28;
  const DAY = 86400000;
  const dayNum = iso => Math.round(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') / DAY);
  const isoNum = n => new Date(n * DAY).toISOString().slice(0, 10);
  const kg1 = k => (Math.round(k * 10) / 10).toFixed(1);
  const short = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const isMonday = n => new Date(n * DAY).getUTCDay() === 1;
  const mondayOf = n => n - ((new Date(n * DAY).getUTCDay() + 6) % 7);

  // ----- the page (replaces the "Coming later" placeholder) -----
  const old = document.getElementById('p-analytics'); if (old) old.remove();
  const pane = document.createElement('div');
  pane.className = 'fd-pane an-pane'; pane.id = 'p-analytics'; pane.style.display = 'none';
  pane.innerHTML = `
    <section class="glass fd-card an-card an-weight">
      <div class="cardhead"><div class="fd-h">Weight trend<small id="anFrom"></small></div>
        <div class="an-head"><div class="an-big" id="anBig"></div><div class="an-sub" id="anSub"></div></div></div>
      <div class="an-chart" id="anChart"><svg class="an-svg" id="anSvg"></svg></div>
    </section>
    <section class="glass fd-card an-card an-cal">
      <div class="cardhead"><div class="fd-h">Calories<small>last 4 weeks</small></div>
        <div class="an-head"><div class="an-big" id="anKcal"></div><div class="an-sub">a day on average</div></div></div>
      <div class="an-days" id="anDays"></div>
      <div class="an-dlabs" id="anDlabs"></div>
    </section>
    <section class="glass fd-card an-card an-pf">
      <div class="cardhead"><div class="fd-h">Protein &amp; fibre<small>a day, last 4 weeks</small></div></div>
      <div class="an-pfrows" id="anPF"></div>
    </section>
    <section class="glass fd-card an-card an-plants">
      <div class="cardhead"><div class="fd-h">30 plants a week<small id="anPWeek"></small></div>
        <div class="an-head"><div class="an-big" id="anPCount"></div><div class="an-sub">plants this week</div></div></div>
      <div class="an-pbig" id="anBlocks"></div>
      <div class="an-groups" id="anGroups"></div>
      <div class="an-pprev" id="anPPrev"></div>
    </section>
    <div class="an-msg" id="anMsg"></div>`;
  document.querySelector('#view-food .fd-body').appendChild(pane);
  const $ = id => pane.querySelector('#' + id);

  let data = null, loading = false, failed = false;

  function isWorkout(n) {
    try { const st = JSON.parse(localStorage.getItem('home-panel-v1') || '{}'); return !!(st.workouts && st.workouts[isoNum(n)]); } catch (e) { return false; }
  }
  // a day's range for one number (kcal, protein_g, fibre_g), workout or rest
  function range(n, key) {
    const s = data.settings, w = isWorkout(n) ? '_workout' : '';
    const min = s[`target_${key}${w}_min`], max = s[`target_${key}${w}_max`];
    return { min: min == null ? null : +min, max: max == null ? null : +max };
  }
  const status = (v, r) => r.max == null ? '' : v > r.max ? 'over' : v >= (r.min ?? 0) ? 'in' : 'under';

  async function load() {
    if (loading) return; loading = true; failed = false;
    try {
      const todayN = dayNum(app.todayKey());
      const wFrom = homeDB.isReal() ? FRESH_START : isoNum(todayN - 380);
      const fFrom = isoNum(todayN - DAYS);
      const [settings, weighs, logs] = await Promise.all([
        homeDB.get('settings?select=*&limit=1').then(r => r[0] || {}),
        homeDB.get(`weigh_ins?select=log_date,kg&log_date=gte.${wFrom}&order=log_date.asc`),
        (async () => { const out = []; for (let off = 0; ; off += 1000) {
          const page = await homeDB.get(`log_entries?select=log_date,display_name,food_id,cook_id,kcal,protein_g,fibre_g&log_date=gte.${fFrom}&order=log_date.asc&limit=1000&offset=${off}`);
          out.push(...page); if (page.length < 1000) return out; } })(),
      ]);
      const plants = await loadPlants(logs);
      data = { settings, todayN, weighs: weighs.map(r => ({ d: r.log_date, kg: +r.kg })), logs: logs.filter(r => dayNum(r.log_date) < todayN), allLogs: logs, plants };
    } catch (e) { failed = true; }
    loading = false; draw();
  }

  let playNext = false;
  function draw() {
    if (pane.style.display === 'none') return;
    pane.classList.remove('an-anim');
    if (playNext && data) { playNext = false; void pane.offsetWidth; pane.classList.add('an-anim'); }
    $('anMsg').textContent = failed ? 'Could not load your data' : '';
    if (!data) return;
    drawWeight(); drawCalories(); drawPF(); drawPlants();
  }

  // ===== 1. Weight trend =====
  function drawWeight() {
    const svg = $('anSvg'); svg.innerHTML = '';
    const ws = data.weighs;
    if (!ws.length) { $('anBig').innerHTML = '–<span>kg</span>'; $('anSub').textContent = 'No weigh-ins yet'; $('anFrom').textContent = ''; return; }
    const by = new Map(ws.map(r => [dayNum(r.d), r.kg]));
    const startN = dayNum(ws[0].d), endN = data.todayN, pts = [];
    for (let d = startN; d <= endN; d++) {
      const win = []; for (let w = d - 6; w <= d; w++) if (by.has(w)) win.push(by.get(w));
      pts.push({ n: d, kg: by.has(d) ? by.get(d) : null, avg: win.length >= 3 ? win.reduce((a, b) => a + b, 0) / win.length : null });
    }
    $('anFrom').textContent = 'since ' + short(isoNum(startN));
    const avgs = pts.filter(p => p.avg !== null);
    if (avgs.length) {
      const first = avgs[0], last = avgs[avgs.length - 1], diff = last.avg - first.avg;
      $('anBig').innerHTML = `${kg1(last.avg)}<span>kg</span>`;
      $('anSub').textContent = avgs.length > 1 && Math.abs(diff) >= 0.05 ? `${diff < 0 ? '−' : '+'}${kg1(Math.abs(diff))} kg since ${short(isoNum(first.n))}` : '7-day average';
    } else { $('anBig').innerHTML = `${kg1(ws[ws.length - 1].kg)}<span>kg</span>`; $('anSub').textContent = 'Average after 3 weigh-ins'; }

    const box = $('anChart'), W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const L = 40, R = 10, T = 8, B = 24;
    const vals = pts.flatMap(p => [p.kg, p.avg]).filter(v => v !== null);
    let lo = Math.floor((Math.min(...vals) - 0.2) * 2) / 2, hi = Math.ceil((Math.max(...vals) + 0.2) * 2) / 2;
    if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
    const span = Math.max(endN - startN, 1);
    const X = n => L + (n - startN) / span * (W - L - R);
    const Y = k => T + (hi - k) / (hi - lo) * (H - T - B);
    let s = '';
    const step = (hi - lo) / 0.5 > 4 ? 1 : 0.5;
    for (let k = Math.ceil(lo / step) * step; k <= hi + 1e-9; k += step)
      s += `<line class="an-grid" x1="${L}" x2="${W - R}" y1="${Y(k).toFixed(1)}" y2="${Y(k).toFixed(1)}"/><text class="an-ylab" x="${L - 8}" y="${(Y(k) + 4).toFixed(1)}">${kg1(k)}</text>`;
    const mondays = []; for (let n = startN; n <= endN; n++) if (isMonday(n)) mondays.push(n);
    const every = Math.ceil(mondays.length / 6);
    mondays.forEach((n, i) => { if (i % every === 0 && X(n) > L + 18 && X(n) < W - R - 18) s += `<text class="an-xlab" x="${X(n).toFixed(1)}" y="${H - 4}">${short(isoNum(n))}</text>`; });
    s += pts.map(p => p.kg === null ? '' : `<circle class="an-dot" cx="${X(p.n).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="3"/>`).join('');
    const runs = []; let run = [];
    pts.forEach(p => { if (p.avg === null) { if (run.length) runs.push(run); run = []; } else run.push([X(p.n), Y(p.avg)]); });
    if (run.length) runs.push(run);
    runs.forEach(r => { s += r.length === 1 ? `<circle class="an-end" cx="${r[0][0]}" cy="${r[0][1]}" r="3"/>` : `<path class="an-line" d="${smooth(r)}"/>`; });
    const lr = runs[runs.length - 1]; if (lr) { const [x, y] = lr[lr.length - 1]; s += `<circle class="an-end" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`; }
    svg.innerHTML = s;
  }

  // ===== 2. Calories day by day: 28 bars, each with its own faint range strip =====
  function totals(key) {
    const m = new Map();
    data.logs.forEach(r => { if (r[key] == null) return; const n = dayNum(r.log_date); m.set(n, (m.get(n) || 0) + +r[key]); });
    return m;
  }
  function drawCalories() {
    const kc = totals('kcal'), endN = data.todayN - 1, startN = endN - DAYS + 1;
    const days = []; for (let n = startN; n <= endN; n++) days.push({ n, v: kc.get(n) ?? null, r: range(n, 'kcal') });
    const logged = days.filter(d => d.v !== null);
    const avg = logged.length ? logged.reduce((a, d) => a + d.v, 0) / logged.length : null;
    $('anKcal').textContent = avg === null ? '–' : fmt(Math.round(avg));
    // the chart starts a little below the lowest day, so the differences between days show
    const vals = [...logged.map(d => d.v), ...days.flatMap(d => [d.r.min, d.r.max]).filter(v => v != null)];
    const hi = Math.max(1, ...vals) * 1.08, lo = vals.length ? Math.min(...vals) * 0.6 : 0;
    const pc = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100));
    $('anDays').innerHTML = days.map((d, k) => {
      const st = d.v === null ? 'none' : status(d.v, d.r) || 'under';
      return `<div class="an-day ${st}" title="${short(isoNum(d.n))}${d.v !== null ? ' · ' + fmt(Math.round(d.v)) + ' kcal' : ''}">
        ${d.r.max != null ? `<span class="an-band" style="bottom:${pc(d.r.min ?? lo)}%;height:${pc(d.r.max) - pc(d.r.min ?? lo)}%"></span>` : ''}
        ${d.v !== null ? `<i style="height:${Math.max(3, pc(d.v))}%;--d:${(0.15 + k * 0.025).toFixed(3)}s"></i>` : '<u></u>'}</div>`;
    }).join('') + (avg === null ? '' : `<div class="an-avg" style="bottom:${pc(avg)}%"><span>avg</span></div>`)
      + `<div class="an-rtag" style="bottom:${pc((days[days.length - 1].r.max ?? hi))}%">range</div>`;
    $('anDlabs').innerHTML = days.map(d => `<span>${isMonday(d.n) ? short(isoNum(d.n)) : ''}</span>`).join('');
  }

  // ===== 3. Protein & fibre: one glowing line per number, a dot per logged day, over that day's range =====
  // The line changes colour along the way: blue on days under the range, teal in it, amber over.
  // The soft teal strip is the range (higher on workout days). Days with nothing logged have no dot.
  const COL = { under: '#3d8bff', in: '#2fd5b0', over: '#ffc46b' };
  function zoneChart(svg, pts, id) {
    const box = svg.parentNode, W = box.clientWidth, H = box.clientHeight;
    svg.innerHTML = ''; if (!W || !H) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const L = 8, R = 10, T = 12, B = 22;
    const has = pts.filter(p => p.v !== null);
    const vals = [...has.map(p => p.v), ...pts.flatMap(p => [p.r.min, p.r.max]).filter(v => v != null)];
    if (!vals.length) return;
    let hi = Math.max(...vals) * 1.12, lo = Math.min(...vals) * 0.7;
    const startN = pts[0].n, endN = pts[pts.length - 1].n;
    const X = n => L + (n - startN) / Math.max(1, endN - startN) * (W - L - R);
    const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const off = n => ((X(n) - L) / (W - L - R) * 100).toFixed(2) + '%';
    let s = `<defs>
      <linearGradient id="${id}-g" gradientUnits="userSpaceOnUse" x1="${L}" x2="${W - R}" y1="0" y2="0">${has.map(p => `<stop offset="${off(p.n)}" stop-color="${COL[p.st]}"/>`).join('')}</linearGradient>
      <linearGradient id="${id}-f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="${id}-m"><rect x="0" y="0" width="${W}" height="${H}" fill="url(#${id}-f)"/></mask>
      <filter id="${id}-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
    // the range strip, following each day's range
    const rp = pts.filter(p => p.r.max != null);
    if (rp.length) {
      const top = rp.map((p, k) => `${k ? 'L' : 'M'}${X(p.n).toFixed(1)} ${Y(p.r.max).toFixed(1)}`).join(' ');
      const bot = [...rp].reverse().map(p => `L${X(p.n).toFixed(1)} ${Y(p.r.min ?? lo).toFixed(1)}`).join(' ');
      s += `<path class="an-rband" d="${top} ${bot} Z"/>`;
      const last = rp[rp.length - 1];
      s += `<text class="an-rlab" x="${W - R}" y="${(Y(last.r.max) - 6).toFixed(1)}">range</text>`;
    }
    pts.forEach(p => { if (isMonday(p.n)) s += `<text class="an-xlab" x="${X(p.n).toFixed(1)}" y="${H - 4}">${short(isoNum(p.n))}</text>`; });
    if (has.length > 1) {
      const xy = has.map(p => [X(p.n), Y(p.v)]), d = smooth(xy);
      s += `<path class="an-area" d="${d} L${xy[xy.length - 1][0].toFixed(1)} ${H - B} L${xy[0][0].toFixed(1)} ${H - B} Z" fill="url(#${id}-g)" mask="url(#${id}-m)"/>`;
      s += `<path class="an-zglow an-draw" pathLength="1" d="${d}" stroke="url(#${id}-g)" filter="url(#${id}-glow)"/>`;
      s += `<path class="an-zline an-draw" pathLength="1" d="${d}" stroke="url(#${id}-g)"/>`;
    }
    s += has.map((p, k) => `<circle class="an-pt" style="--d:${(0.35 + k / has.length * 0.8).toFixed(2)}s" cx="${X(p.n).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${k === has.length - 1 ? 5 : 3.2}" fill="${COL[p.st]}"/>`).join('');
    svg.innerHTML = s;
  }
  function drawPF() {
    const wrap = $('anPF');
    if (!wrap.children.length) wrap.innerHTML = [['protein_g', 'Protein'], ['fibre_g', 'Fibre']].map(([key, name]) => `<div class="an-pfrow" data-k="${key}">
        <div class="an-pfhead"><span class="an-pfname">${name}</span><b></b><em></em></div>
        <div class="an-zbox"><svg class="an-svg"></svg></div></div>`).join('');
    const endN = data.todayN - 1, startN = endN - DAYS + 1;
    wrap.querySelectorAll('.an-pfrow').forEach(row => {
      const key = row.dataset.k, t = totals(key), kc = totals('kcal'), pts = [];
      for (let n = startN; n <= endN; n++) {
        const logged = kc.has(n) || t.has(n), v = logged ? (t.get(n) || 0) : null, r = range(n, key);
        pts.push({ n, v, r, st: v === null ? null : status(v, r) || 'under' });
      }
      const has = pts.filter(p => p.v !== null), r = range(endN, key);
      const avg = has.length ? has.reduce((a, p) => a + p.v, 0) / has.length : null;
      const ast = avg === null ? '' : status(avg, { min: has.reduce((a, p) => a + (p.r.min ?? 0), 0) / has.length, max: r.max == null ? null : has.reduce((a, p) => a + (p.r.max ?? 0), 0) / has.length }) || 'under';
      row.querySelector('b').innerHTML = `${avg === null ? '–' : fmt(Math.round(avg))}<small> g</small>`;
      row.querySelector('b').className = ast;
      row.querySelector('em').textContent = r.max != null ? `${r.min != null ? fmt(r.min) + '–' : 'up to '}${fmt(r.max)} g a day` : '';
      zoneChart(row.querySelector('svg'), pts, 'an-' + key);
    });
  }

  // ===== 4. 30 plants a week =====
  // A plant = a food on the Fruit, Vegetables, Beans & pulses, Nuts & seeds, Grains & pasta or Herbs & spices shelf.
  // Each different plant counts once a week (Mon–Sun), however often it's eaten; herbs & spices count ¼ each
  // (the usual 30-plants rule). Plants inside a batch or recipe meal count too: its cook's ingredients
  // (0 g ones skipped), going into batches used inside other batches; a cook with no saved ingredients
  // falls back to the recipe's last amounts. This week includes today.
  const PLANT_SHELVES = new Set(['Fruit', 'Vegetables', 'Beans & pulses', 'Nuts & seeds', 'Grains & pasta', 'Herbs & spices']);
  const inList = ids => `in.(${[...ids].map(encodeURIComponent).join(',')})`;
  async function loadPlants(logs) {
    // which foods were eaten on which day (food_id → name), directly or inside cooks
    const eaten = new Map();     // dayNum → Map(food_id → name)
    const add = (n, id, name) => { if (!id) return; if (!eaten.has(n)) eaten.set(n, new Map()); if (!eaten.get(n).has(id)) eaten.get(n).set(id, name || ''); };
    const cookDays = new Map();  // cook_id → Set(dayNum)
    logs.forEach(r => { const n = dayNum(r.log_date);
      if (r.cook_id) { if (!cookDays.has(r.cook_id)) cookDays.set(r.cook_id, new Set()); cookDays.get(r.cook_id).add(n); }
      else add(n, r.food_id, r.display_name); });
    let todo = [...cookDays.keys()], seen = new Set();
    for (let depth = 0; todo.length && depth < 3; depth++) {
      todo.forEach(id => seen.add(id));
      const [ings, cooks] = await Promise.all([
        homeDB.get(`cook_ingredients?select=cook_id,food_id,source_cook_id,food_display_name,grams&cook_id=${inList(todo)}`),
        homeDB.get(`cooks?select=id,recipe_id&id=${inList(todo)}`)]);
      const withIngs = new Set(ings.map(i => i.cook_id));
      const bare = cooks.filter(c => !withIngs.has(c.id) && c.recipe_id);
      const recIngs = bare.length ? await homeDB.get(`recipe_ingredients?select=recipe_id,food_id,last_grams&recipe_id=${inList(new Set(bare.map(c => c.recipe_id)))}`) : [];
      const next = [];
      ings.forEach(i => { if (!(+i.grams > 0)) return; const days = cookDays.get(i.cook_id) || new Set();
        if (i.food_id) days.forEach(n => add(n, i.food_id, i.food_display_name));
        if (i.source_cook_id) { if (!cookDays.has(i.source_cook_id)) cookDays.set(i.source_cook_id, new Set()); days.forEach(n => cookDays.get(i.source_cook_id).add(n)); if (!seen.has(i.source_cook_id)) next.push(i.source_cook_id); } });
      bare.forEach(c => recIngs.filter(i => i.recipe_id === c.recipe_id && +i.last_grams > 0 && i.food_id).forEach(i => (cookDays.get(c.id) || []).forEach(n => add(n, i.food_id, ''))));
      todo = [...new Set(next)];
    }
    const ids = new Set(); eaten.forEach(m => m.forEach((_, id) => ids.add(id)));
    const foods = ids.size ? await homeDB.get(`foods?select=id,display_name,category&id=${inList(ids)}`) : [];
    const info = new Map(foods.map(f => [f.id, { name: f.display_name, shelf: window.foodUnits ? foodUnits.groupFor(f.category) : 'Other' }]));
    return { eaten, info };
  }
  function plantWeek(monday) {
    const got = new Map();       // food_id → { name, shelf }
    for (let d = monday; d < monday + 7; d++) (data.plants.eaten.get(d) || new Map()).forEach((name, id) => {
      const f = data.plants.info.get(id); if (!f || !PLANT_SHELVES.has(f.shelf) || got.has(id)) return;
      got.set(id, { name: (name || f.name || '').trim(), shelf: f.shelf });
    });
    const list = [...got.values()];
    // the same plant logged under two foods ("Onion", "Red onion") still counts twice: they're different foods
    const count = list.reduce((a, p) => a + (p.shelf === 'Herbs & spices' ? 0.25 : 1), 0);
    return { list, count };
  }
  const SHELF_COL = { 'Fruit': '#ff7d93', 'Vegetables': '#5fe08e', 'Beans & pulses': '#ffa45c', 'Nuts & seeds': '#c4a0ff', 'Grains & pasta': '#ffd966', 'Herbs & spices': '#45d9d0' };
  const SHELF_WORD = { 'Fruit': 'Fruit', 'Vegetables': 'Veg', 'Beans & pulses': 'Beans', 'Nuts & seeds': 'Nuts & seeds', 'Grains & pasta': 'Grains', 'Herbs & spices': 'Herbs' };
  const plantNum = c => { const w = Math.floor(c), q = Math.round((c - w) * 4); return (w || !q ? String(w) : '') + ['', '¼', '½', '¾'][q]; };
  // every group gets a tile, empty ones too (so it's easy to see what's missing). Tapping one swaps the tiles
  // for that group's plants, with a back button, so the plants get the whole space (nothing cut off on a short screen).
  let openShelf = null, plantGroups = [];
  function drawGroups() {
    const open = plantGroups.find(g => g.sh === openShelf);
    $('anGroups').innerHTML = open
      ? `<div class="an-gopen" style="--c:${SHELF_COL[open.sh]}">
          <button class="an-gback" aria-label="Back to all groups"><span class="an-gbchev" aria-hidden="true"></span><span class="an-gname">${open.sh}</span><b>${plantNum(open.c)}</b></button>
          <div class="an-gin">${open.l.length ? [...open.l].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<span class="an-chip">${esc(p.name)}</span>`).join('') : '<span class="an-none">None yet this week</span>'}</div></div>`
      : `<div class="an-gtiles">${plantGroups.map(g => `<button class="an-gtile${g.c ? '' : ' zero'}" data-sh="${esc(g.sh)}" style="--c:${SHELF_COL[g.sh]}">
          <span class="an-gname">${g.sh}</span><b>${plantNum(g.c)}</b></button>`).join('')}</div>`;
  }
  pane.querySelector('#anGroups').addEventListener('click', e => {
    const t = e.target.closest('.an-gtile'), back = e.target.closest('.an-gback');
    if (t) { openShelf = t.dataset.sh; drawGroups(); } else if (back) { openShelf = null; drawGroups(); }
  });
  function drawPlants() {
    const thisMon = mondayOf(data.todayN), wk = plantWeek(thisMon);
    $('anPWeek').textContent = 'since Monday ' + short(isoNum(thisMon));
    $('anPCount').innerHTML = `${plantNum(wk.count)}<span>of 30</span>`;
    const order = [...PLANT_SHELVES];
    const by = order.map(sh => { const l = wk.list.filter(p => p.shelf === sh); return { sh, l, c: l.reduce((a, p) => a + (sh === 'Herbs & spices' ? 0.25 : 1), 0) }; }).filter(g => g.c > 0);
    $('anBlocks').innerHTML = `<div class="an-ptrack">${by.map((g, k) => `<i style="width:${Math.min(100, g.c / 30 * 100)}%;--c:${SHELF_COL[g.sh]};--d:${(0.2 + k * 0.12).toFixed(2)}s"></i>`).join('')}</div>
      <div class="an-pticks"><span style="left:${10 / 30 * 100}%">10</span><span style="left:${20 / 30 * 100}%">20</span><span style="left:100%">30</span></div>`;
    plantGroups = order.map(sh => by.find(x => x.sh === sh) || { sh, l: [], c: 0 });
    drawGroups();
    const prev = [3, 2, 1].map(k => ({ mon: thisMon - 7 * k, c: plantWeek(thisMon - 7 * k).count }));
    $('anPPrev').innerHTML = `<span class="an-pl">Weeks before</span>` + prev.map(w => `<span class="an-pw"><b>${plantNum(w.c)}</b><small>${short(isoNum(w.mon))}</small><span class="an-pbar"><i style="width:${Math.min(100, w.c / 30 * 100)}%;--d:${(0.4 + w.mon % 3 * 0.1).toFixed(2)}s"></i></span></span>`).join('');
  }

  // gentle curve through the points, so the weight line reads as a trend, not a zigzag
  function smooth(p) {
    let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
    }
    return d;
  }

  const reload = () => { data = null; if (pane.style.display !== 'none') load(); };
  addEventListener('foodpane', e => { if (e.detail === 'analytics') { playNext = true; if (!data && !loading) load(); else draw(); } });
  ['foodlog', 'foodsettings'].forEach(ev => addEventListener(ev, reload));
  if (homeDB.onChange) homeDB.onChange(reload);
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(draw, 120); }).observe(pane);
})();

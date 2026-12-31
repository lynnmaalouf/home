// Food → Days: look back at any day, and fix it.
// - The page is one big month calendar. Each logged day gets a small bar sized by its kcal, coloured the same way
//   as Today (blue under, teal in the band, amber over). A day with nothing logged is blank.
//   Rule from the old app: nothing counts, adds up or runs across days. No streaks.
// - Tap a day: it opens in a window over the blurred page (close with ✕, a tap outside, or Esc). Its totals against that day's targets (workout targets on a day
//   ticked as a workout), and what was eaten. Tap a meal to change it or delete it (same windows
//   as Eaten on Today). "Add food" switches the whole app to that day and opens Today, where
//   Quick add, the freezer and Rough entry all log onto that day.
// - Every meal ever logged shows, including the old app's ones before the fresh start.
// - Day starts at 4am like everywhere else; future days can't be opened.
(function () {
  const app = window.foodApp;
  if (!app || !window.homeDB) return;
  const { esc, fmt, amount } = app;
  const NUTS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'];
  const MAC = [['protein_g', 'Protein'], ['carbs_g', 'Carbs'], ['fat_g', 'Fat'], ['fibre_g', 'Fibre']];
  const pad = n => String(n).padStart(2, '0');
  const keyOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

  // ----- the pane: one big calendar; a day opens in a window over the blurred page -----
  const pane = document.createElement('div');
  pane.className = 'fd-pane'; pane.id = 'p-days'; pane.style.display = 'none';
  pane.innerHTML = `<section class="glass fd-card dy-cal"><div class="cardhead"><div class="fd-h" id="dyMonth"></div>
      <div class="dy-nav"><button class="dy-arrow" id="dyPrev" aria-label="Previous month">‹</button><button class="dy-arrow" id="dyNext" aria-label="Next month">›</button></div></div>
      <div class="dy-wk">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="dy-grid" id="dyGrid"></div></section>`;
  document.querySelector('#view-food .fd-body').appendChild(pane);
  const grid = pane.querySelector('#dyGrid');
  const scrim = document.createElement('div'); scrim.className = 'dy-scrim';
  const dayCard = document.createElement('div'); dayCard.className = 'dy-win'; dayCard.setAttribute('role', 'dialog');
  document.body.append(scrim, dayCard);
  const isOpen = () => dayCard.classList.contains('open');
  function openWin() { scrim.classList.add('on'); dayCard.classList.add('open'); }
  function closeWin() { scrim.classList.remove('on'); dayCard.classList.remove('open'); }
  scrim.addEventListener('click', closeWin);
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen() && !document.querySelector('.fd-sheet.open')) closeWin(); });

  // one clean bar per number, the same language as Today: a faint strip marks the range,
  // the fill is what was eaten (blue under, teal in the range, amber over)
  function bar(v, b, floor, label, unit, big) {
    const has = b.max !== null, min = b.min ?? 0, max = b.max ?? 0, end = has ? max * 1.3 : Math.max(v * 1.3, 1);
    const pct = x => Math.max(0, Math.min(100, x / end * 100));
    const st = status(v, b, floor) || 'under';
    return `<div class="dy-b ${st}${big ? ' big' : ''}">
      <div class="dy-btop"><span class="dy-bn">${label}</span><b>${fmt(v)}${floor ? '+' : ''}<small> ${unit}</small></b>
        <em>${has ? `${b.min !== null ? fmt(min) + '–' : 'up to '}${fmt(max)} ${unit}` : ''}</em></div>
      <div class="dy-btrack">${has ? `<div class="dy-bband" style="left:${pct(min)}%;width:${pct(max) - pct(min)}%"></div>` : ''}<div class="dy-bfill" style="width:${v > 0 ? Math.max(2, pct(v)) : 0}%"></div></div>
    </div>`;
  }

  // ----- state -----
  let month = null;          // 'YYYY-MM' shown in the calendar
  let sel = null;            // 'YYYY-MM-DD' on the right
  let rows = [];             // log_entries of the shown month
  let rowsFor = null, settings = null, req = 0, failed = false;

  const today = () => app.todayKey();
  function isWorkout(k) {
    try { const st = JSON.parse(localStorage.getItem('home-panel-v1') || '{}'); return !!(st.workouts && st.workouts[k]); } catch (e) { return false; }
  }
  const band = (n, k) => {
    const set = isWorkout(k) ? '_workout' : '';
    const s = settings || {};
    return { min: s[`target_${n}${set}_min`] ?? null, max: s[`target_${n}${set}_max`] ?? null };
  };
  function totals(list) {
    const t = {}; NUTS.forEach(n => { t[n] = { v: 0, unknown: 0 }; list.forEach(e => { if (e[n] === null) t[n].unknown++; else t[n].v += +e[n]; }); });
    return t;
  }
  // same colour rule as Today: in the band = teal, past the top = amber, otherwise under.
  // A total with an unknown in it is a floor: never called in-band, but can still be over.
  function status(v, b, floor) {
    if (b.max === null) return '';
    const st = v > b.max ? 'over' : v >= (b.min ?? 0) ? 'in' : 'under';
    return floor && st === 'in' ? 'under' : st;
  }

  // ----- loading: the whole shown month, in pages -----
  async function load() {
    const id = ++req, m = month;
    const [y, mo] = m.split('-').map(Number), last = new Date(y, mo, 0).getDate();
    try {
      if (!settings) settings = (await homeDB.get('settings?select=*&limit=1'))[0] || {};
      const out = [];
      for (let off = 0; ; off += 1000) {
        const page = await homeDB.get(`log_entries?select=*&log_date=gte.${m}-01&log_date=lte.${m}-${pad(last)}&order=log_date.asc,logged_at.asc,id.asc&limit=1000&offset=${off}`);
        out.push(...page);
        if (page.length < 1000) break;
      }
      if (id !== req) return;
      rows = out; rowsFor = m; failed = false;
    } catch (e) { if (id !== req) return; failed = true; }
    drawGrid(); if (isOpen()) drawDay();
  }

  // ----- calendar -----
  // each logged day: its kcal and a bar coloured like Today. No food icons (Lynn: clutter).
  function drawGrid() {
    const [y, mo] = month.split('-').map(Number);
    pane.querySelector('#dyMonth').textContent = new Date(y, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const t = today();
    pane.querySelector('#dyNext').disabled = month >= t.slice(0, 7);
    const days = new Date(y, mo, 0).getDate(), lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
    grid.style.gridTemplateRows = `repeat(${Math.ceil((lead + days) / 7)},minmax(0,1fr))`;
    const byDay = {}; if (rowsFor === month) rows.forEach(r => { (byDay[r.log_date] = byDay[r.log_date] || []).push(r); });
    let html = '<span class="dy-blank"></span>'.repeat(lead);
    for (let d = 1; d <= days; d++) {
      const k = keyOf(y, mo, d), list = byDay[k], future = k > t;
      let mark = '';
      if (list) {
        const tot = totals(list).kcal, b = band('kcal', k);
        const end = b.max !== null ? b.max * 1.3 : Math.max(tot.v, 1);
        const st = status(tot.v, b, tot.unknown > 0);
        mark = `<span class="dy-k">${fmt(tot.v)}${tot.unknown ? '+' : ''}<small> kcal</small></span><span class="dy-bar"><i class="${st}" style="width:${Math.max(6, Math.min(100, tot.v / end * 100))}%"></i></span>`;
      }
      html += `<button class="dy-cell${k === t ? ' today' : ''}${list ? ' has' : ''}" data-k="${k}"${future ? ' disabled' : ''}><span class="dy-n">${d}</span>${mark}</button>`;
    }
    grid.innerHTML = html;
    if (failed) grid.insertAdjacentHTML('beforeend', '<div class="fd-err dy-fail">Couldn’t load this month. Check the connection.</div>');
  }

  // ----- the chosen day, in a window -----
  function drawDay() {
    if (!sel) return;
    const list = rowsFor === sel.slice(0, 7) ? rows.filter(r => r.log_date === sel) : [];
    const d = new Date(sel + 'T12:00:00'), t = today();
    const title = sel === t ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'long' });
    const sub = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: sel.slice(0, 4) === t.slice(0, 4) ? undefined : 'numeric' });
    const tot = totals(list), kb = band('kcal', sel);
    dayCard.innerHTML = `<div class="dy-whead"><div class="fd-h">${esc(title)} <small>${esc(sub)}</small>${isWorkout(sel) ? ' <span class="v2-tag">Workout day</span>' : ''}</div>
        <button class="addpill" id="dyAdd"><svg><use href="#i-plus"/></svg>Add food</button><button class="dy-x" id="dyClose" aria-label="Close">✕</button></div>
      ${list.length ? `<div class="dy-hero">${bar(tot.kcal.v, kb, tot.kcal.unknown > 0, 'Calories', 'kcal', true)}<div class="dy-macs">${MAC.map(([n, l]) => bar(tot[n].v, band(n, sel), tot[n].unknown > 0, l, 'g')).join('')}</div></div>` : ''}
      <div class="dy-mealhead">Eaten <small>${list.length || ''}</small></div>
      <div class="fd-scroll dy-list" id="dyList">${list.length ? list.map(e => {
        const amt = app.amountText(e);
        return `<button class="fd-row" data-id="${esc(e.id)}"><span class="fd-ico">${esc(e.icon) || '🍽️'}</span><span class="fd-txt"><b>${esc(e.display_name)}</b><span>${esc(amt)}</span></span><span class="fd-num">${e.is_estimate ? '<span class="fd-tilde">~</span>' : ''}${e.kcal === null ? '–' : fmt(e.kcal)}</span></button>`;
      }).join('') : `<div class="fd-empty">${failed ? 'Couldn’t load this day' : 'Nothing logged this day'}</div>`}</div>`;
    dayCard.querySelector('#dyAdd').addEventListener('click', () => {
      closeWin();
      if (window.homeGoTo) window.homeGoTo(sel);
      app.showPane('today');
    });
    dayCard.querySelector('#dyClose').addEventListener('click', closeWin);
  }

  dayCard.addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const entry = rows.find(r => r.id === b.dataset.id);
    if (entry && window.foodEaten && window.foodEaten.open) window.foodEaten.open(entry);
  });
  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
    sel = b.dataset.k; drawDay(); openWin();
  });
  const shift = n => {
    const [y, mo] = month.split('-').map(Number), d = new Date(y, mo - 1 + n, 1);
    const m = keyOf(d.getFullYear(), d.getMonth() + 1, 1).slice(0, 7);
    if (m > today().slice(0, 7)) return;
    month = m; rows = []; rowsFor = null; drawGrid(); load();
  };
  pane.querySelector('#dyPrev').addEventListener('click', () => shift(-1));
  pane.querySelector('#dyNext').addEventListener('click', () => shift(1));

  // open on the day the top bar shows; reload after any meal is added, changed or deleted
  addEventListener('foodpane', e => {
    if (e.detail !== 'days') return;
    if (!month) month = app.dayKey().slice(0, 7);
    drawGrid(); load();
  });
  addEventListener('foodlog', () => { if (month && pane.style.display !== 'none') load(); else rowsFor = null; });
  addEventListener('foodpane', e => { if (e.detail !== 'days') closeWin(); });
  addEventListener('foodsettings', () => { settings = null; });
  homeDB.onChange(() => { settings = null; rows = []; rowsFor = null; if (month && pane.style.display !== 'none') load(); });
})();

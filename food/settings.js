// Food → Settings: daily targets, batch portion ranges, download everything, sign out.
// - Daily targets: a range for kcal, protein, carbs, fat, fibre; one set for rest days and one for
//   workout days (a day ticked as a workout on the Day page uses the workout set). A blank end is
//   unknown, not zero; a range can't be upside down. Same columns as the old app (settings.target_*).
// - Batch portions: when cooking, splits that give a portion in these ranges get marked
//   (settings.base_kcal_* and protein_g_*; these can't be blank).
// - Download everything: one zip of spreadsheet files (CSV) with every day, food, recipe, cook and
//   weigh-in, like the old app's export, so the data is never trapped in the app.
// - Sign out: two taps. Signed out, the app shows sample data again.
(function () {
  const app = window.foodApp;
  if (!app || !window.homeDB) return;
  const { esc } = app;
  const NUTS = [['kcal', 'Calories', 'kcal'], ['protein_g', 'Protein', 'g'], ['carbs_g', 'Carbs', 'g'], ['fat_g', 'Fat', 'g'], ['fibre_g', 'Fibre', 'g']];
  const PORTION = [['base_kcal', 'Calories', 'kcal'], ['protein_g', 'Protein', 'g']];
  const failMsg = x => navigator.onLine ? (x && x.message) || 'Couldn’t save that' : 'No connection. Nothing was saved.';

  const pane = document.createElement('div');
  pane.className = 'fd-pane'; pane.id = 'p-settings'; pane.style.display = 'none';
  pane.innerHTML = `<div class="fd-settings">
    <section class="glass fd-card" id="stTargets"></section>
    <div class="st-col">
      <section class="glass fd-card" id="stPortion"></section>
      <section class="glass fd-card" id="stData"></section>
    </div></div>`;
  document.querySelector('#view-food .fd-body').appendChild(pane);
  const $ = s => pane.querySelector(s);

  let row = null, day = 'rest', draft = {}, pdraft = {};

  async function load() {
    try {
      row = (await homeDB.get('settings?select=*&limit=1'))[0] || {};
      seed(); drawTargets(); drawPortion();
    } catch (e) { $('#stTargets').innerHTML = '<div class="fd-empty">Couldn’t load your settings</div>'; }
    drawData(); drawAcct();
  }
  const box = v => v === null || v === undefined ? '' : String(v);
  function seed() {
    draft = {};
    ['', '_workout'].forEach(inf => NUTS.forEach(([n]) => ['min', 'max'].forEach(e => { draft[`target_${n}${inf}_${e}`] = box(row[`target_${n}${inf}_${e}`]); })));
    pdraft = {}; PORTION.forEach(([n]) => ['min', 'max'].forEach(e => { pdraft[`${n}_${e}`] = box(row[`${n}_${e}`]); }));
  }
  // Cancel puts one card's boxes back to what's saved; the other card keeps its edits
  const undoTargets = () => { const p = pdraft; seed(); pdraft = p; };
  const undoPortion = () => { const t = draft; seed(); draft = t; };
  const num = v => { v = String(v).trim(); if (v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  const changed = (d, keys) => keys.some(k => num(d[k]) !== (row[k] ?? null));

  // ----- daily targets -----
  function drawTargets() {
    const inf = day === 'workout' ? '_workout' : '';
    const keys = Object.keys(draft);
    $('#stTargets').innerHTML = `<div class="cardhead"><div class="fd-h">Daily targets</div>
        <div class="fd-seg st-seg"><button data-d="rest" class="${day === 'rest' ? 'on' : ''}">Rest day</button><button data-d="workout" class="${day === 'workout' ? 'on' : ''}">Workout day</button></div></div>
      <p class="st-hint">${day === 'workout' ? 'Used on days you tick a workout on the Day page.' : 'Used on every day without a workout.'} Leave a box empty if you don’t want that end.</p>
      <div class="st-rows">${NUTS.map(([n, label, unit]) => `<div class="st-row"><span class="st-name">${label}</span>
        <input class="fd-in st-in" inputmode="decimal" data-k="target_${n}${inf}_min" value="${esc(draft[`target_${n}${inf}_min`])}" placeholder="–" aria-label="${label} lowest">
        <span class="st-dash">to</span>
        <input class="fd-in st-in" inputmode="decimal" data-k="target_${n}${inf}_max" value="${esc(draft[`target_${n}${inf}_max`])}" placeholder="–" aria-label="${label} highest">
        <span class="st-unit">${unit}</span></div>`).join('')}</div>
      <div class="st-foot"><span class="fd-err" id="stTErr"></span><span class="st-ok" id="stTOk"></span><button class="fd-btn" id="stTCancel"${changed(draft, keys) ? '' : ' hidden'}>Cancel</button><button class="fd-btn go" id="stTSave"${changed(draft, keys) ? '' : ' disabled'}>Save</button></div>`;
  }
  $('#stTargets').addEventListener('click', e => {
    const d = e.target.closest('[data-d]'); if (d) { day = d.dataset.d; drawTargets(); return; }
    if (e.target.closest('#stTSave')) saveTargets();
    if (e.target.closest('#stTCancel')) { undoTargets(); drawTargets(); }
  });
  $('#stTargets').addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    e.target.value = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
    draft[k] = e.target.value;
    $('#stTErr').textContent = ''; $('#stTOk').textContent = '';
    const c = changed(draft, Object.keys(draft)); $('#stTSave').disabled = !c; $('#stTCancel').hidden = !c;
  });

  // checks every box of both day types; shows the first problem (switching to that day type)
  function check(d, sets, days) {
    for (const [inf, word] of days) for (const [n, label] of sets) {
      const lo = num(d[`${n}${inf}_min`]), hi = num(d[`${n}${inf}_max`]);
      if (Number.isNaN(lo) || Number.isNaN(hi)) return { inf, msg: `${label}${word}: numbers only.` };
      if (lo !== null && hi !== null && lo > hi) return { inf, msg: `${label}${word}: the first number is bigger than the second.` };
    }
    return null;
  }
  async function saveTargets() {
    const bad = check(draft, NUTS.map(([n, l]) => ['target_' + n, l]), [['', ' on rest days'], ['_workout', ' on workout days']]);
    if (bad) { day = bad.inf ? 'workout' : 'rest'; drawTargets(); $('#stTErr').textContent = bad.msg; return; }
    const body = {}; Object.keys(draft).forEach(k => { body[k] = num(draft[k]); });
    await write(body, $('#stTSave'), $('#stTErr'), () => { drawTargets(); $('#stTOk').textContent = 'Saved'; });
  }

  // ----- batch portions -----
  function drawPortion() {
    $('#stPortion').innerHTML = `<div class="cardhead"><div class="fd-h">Batch portions</div></div>
      <p class="st-hint">When you cook, splits that give a portion in this range are marked.</p>
      <div class="st-rows">${PORTION.map(([n, label, unit]) => `<div class="st-row"><span class="st-name">${label}</span>
        <input class="fd-in st-in" inputmode="decimal" data-k="${n}_min" value="${esc(pdraft[`${n}_min`])}" aria-label="${label} lowest">
        <span class="st-dash">to</span>
        <input class="fd-in st-in" inputmode="decimal" data-k="${n}_max" value="${esc(pdraft[`${n}_max`])}" aria-label="${label} highest">
        <span class="st-unit">${unit}</span></div>`).join('')}</div>
      <div class="st-foot"><span class="fd-err" id="stPErr"></span><span class="st-ok" id="stPOk"></span><button class="fd-btn" id="stPCancel"${changed(pdraft, Object.keys(pdraft)) ? '' : ' hidden'}>Cancel</button><button class="fd-btn go" id="stPSave"${changed(pdraft, Object.keys(pdraft)) ? '' : ' disabled'}>Save</button></div>`;
  }
  $('#stPortion').addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    e.target.value = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
    pdraft[k] = e.target.value;
    $('#stPErr').textContent = ''; $('#stPOk').textContent = '';
    const c = changed(pdraft, Object.keys(pdraft)); $('#stPSave').disabled = !c; $('#stPCancel').hidden = !c;
  });
  $('#stPortion').addEventListener('click', async e => {
    if (e.target.closest('#stPCancel')) { undoPortion(); drawPortion(); return; }
    if (!e.target.closest('#stPSave')) return;
    if (Object.values(pdraft).some(v => num(v) === null)) { $('#stPErr').textContent = 'Fill in all four boxes.'; return; }
    const bad = check(pdraft, PORTION, [['', '']]);
    if (bad) { $('#stPErr').textContent = bad.msg; return; }
    const body = {}; Object.keys(pdraft).forEach(k => { body[k] = num(pdraft[k]); });
    await write(body, $('#stPSave'), $('#stPErr'), () => { drawPortion(); $('#stPOk').textContent = 'Saved'; });
  });

  async function write(body, btn, err, done) {
    btn.disabled = true; err.textContent = '';
    try {
      await homeDB.patch(`settings?user_id=eq.${homeDB.userId()}`, body);
      Object.assign(row, body); const t = draft, p = pdraft; seed();
      if ('base_kcal_min' in body) draft = t; else pdraft = p;
      done();
      dispatchEvent(new CustomEvent('foodsettings'));   // Today, Days and Cook pick up the new numbers
    } catch (x) { err.textContent = failMsg(x); btn.disabled = false; }
  }

  // ----- download everything -----
  function drawData() {
    $('#stData').innerHTML = `<div class="cardhead"><div class="fd-h">Data and account</div></div>
      <button class="st-door" id="stDl"><span><b>Download everything</b><small>A zip of every day, food, recipe, cook and weigh-in, as spreadsheets</small></span><span class="st-go">›</span></button>
      <div class="fd-err" id="stDErr"></div><div id="stAcct"></div>`;
  }
  $('#stData').addEventListener('click', async e => {
    const b = e.target.closest('#stDl'); if (!b || b.disabled) return;
    const title = b.querySelector('b'); b.disabled = true; title.textContent = 'Getting it ready…'; $('#stDErr').textContent = '';
    try {
      const files = await gather();
      const blob = zip(files.map(f => ({ name: f.name, data: new TextEncoder().encode(f.csv) })));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `food-${app.todayKey()}.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      title.textContent = 'Downloaded';
      setTimeout(() => { title.textContent = 'Download everything'; b.disabled = false; }, 2500);
    } catch (x) {
      $('#stDErr').textContent = navigator.onLine ? 'Couldn’t get everything. Try again.' : 'No connection. Try again when you’re online.';
      title.textContent = 'Download everything'; b.disabled = false;
    }
  });

  // every row of a table, a page at a time (the order makes paging safe)
  async function all(path, order) {
    const out = [];
    for (let off = 0; ; off += 1000) {
      const page = await homeDB.get(`${path}${path.includes('?') ? '&' : '?'}order=${order}&limit=1000&offset=${off}`);
      out.push(...page);
      if (page.length < 1000) return out;
    }
  }
  async function gather() {
    const me = homeDB.userId();
    const [logs, foods, mine, units, recipes, ings, cooks, cookIngs, adj, weights, settings] = await Promise.all([
      all('log_entries?select=*', 'log_date.asc,logged_at.asc,id.asc'),
      all(`foods?select=*&owner_id=eq.${me}`, 'id.asc'),
      all('user_foods?select=*', 'id.asc'),
      all(`food_units?select=*&owner_id=eq.${me}`, 'id.asc'),
      all('recipes?select=*', 'id.asc'),
      all('recipe_ingredients?select=*', 'id.asc'),
      all('cooks?select=*', 'cooked_at.asc,id.asc'),
      all('cook_ingredients?select=*', 'id.asc'),
      all('cook_adjustments?select=*', 'id.asc'),
      all('weigh_ins?select=*', 'log_date.asc'),
      homeDB.get('settings?select=*'),
    ]);
    // one row per day: what was logged, and how many entries had an unknown value
    const days = {};
    logs.forEach(e => {
      const d = days[e.log_date] = days[e.log_date] || { date: e.log_date, entries: 0, kcal: 0, kcal_unknown: 0, protein_g: 0, protein_g_unknown: 0, carbs_g: 0, carbs_g_unknown: 0, fat_g: 0, fat_g_unknown: 0, fibre_g: 0, fibre_g_unknown: 0 };
      d.entries++;
      ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'].forEach(n => {
        if (e[n] === null) d[n + '_unknown']++; else d[n] = Math.round((d[n] + +e[n]) * 10) / 10;
      });
    });
    return [
      ['log_entries.csv', logs], ['daily_totals.csv', Object.values(days)], ['my_foods.csv', foods], ['pantry_choices.csv', mine],
      ['my_units.csv', units], ['recipes.csv', recipes], ['recipe_ingredients.csv', ings], ['cooks.csv', cooks],
      ['cook_ingredients.csv', cookIngs], ['cook_adjustments.csv', adj], ['weigh_ins.csv', weights], ['settings.csv', settings],
    ].map(([name, rows]) => ({ name, csv: csv(rows) }));
  }
  function csv(rows) {
    const cols = []; rows.forEach(r => Object.keys(r).forEach(k => { if (!cols.includes(k)) cols.push(k); }));
    const cell = v => { if (v === null || v === undefined) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  }
  // a plain zip (files stored, not squeezed): small enough to write here, no library needed
  const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const parts = [], central = []; let offset = 0;
    files.forEach(f => {
      const name = new TextEncoder().encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, size, 4], [22, size, 4], [26, name.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      parts.push(h, name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, size, 4], [24, size, 4],
        [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
        .forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      central.push(c, name);
      offset += 30 + name.length + size;
    });
    const csize = central.reduce((s, p) => s + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, csize, 4], [16, offset, 4], [20, 0, 2]]
      .forEach(([o, v, n]) => n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true));
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  // ----- account -----
  function drawAcct() {
    const real = homeDB.isReal();
    $('#stAcct').innerHTML = `<div class="st-acct"><span>${real ? 'Signed in on this iPad.' : 'You’re looking at sample data. Nothing here is saved.'}</span>
        <button class="fd-btn ${real ? 'del' : 'go'}" id="stSign">${real ? 'Sign out' : 'Sign in'}</button></div>`;
  }
  let armed = null;
  $('#stData').addEventListener('click', e => {
    const b = e.target.closest('#stSign'); if (!b) return;
    if (!homeDB.isReal()) { homeDB.signInSheet(); return; }
    if (!armed) { b.textContent = 'Tap again to sign out'; armed = setTimeout(() => { armed = null; b.textContent = 'Sign out'; }, 3000); return; }
    clearTimeout(armed); armed = null; homeDB.signOut();
  });

  addEventListener('foodpane', e => { if (e.detail === 'settings') load(); });
  homeDB.onChange(() => { row = null; if (pane.style.display !== 'none') load(); else drawAcct(); });
})();

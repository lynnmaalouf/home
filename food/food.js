// Food tab (smart-home app). The approved Today layout; cards are connected to the
// calorie-tracker database one at a time. Connected so far: Weight, Today, Eaten (read only).
// Signed out, everything shows the design's sample numbers.
(function () {
  const view = document.getElementById('view-food');
  if (!view) return;
  view.innerHTML = `<div class="fd">
  <div class="fd-sub"><div class="fd-seg glass" id="fdSeg"><button data-p="today" class="on">Today</button><button data-p="recipes">Recipes</button><button data-p="pantry">Pantry</button><button data-p="days">Days</button><button data-p="analytics">Analytics</button><button data-p="settings">Settings</button></div><button class="fd-signin" id="fdSignIn">Sign in</button></div>
  <div class="fd-body">
        <div class="fd-pane" id="p-today">
          <div class="v4">
            <!-- TODAY: ring + one bar per macro, each bar shows its range -->
            <section class="glass v4-hero">
              <div class="v3-hhead">
                <div class="fd-h"><span id="tdTitle">Today</span> <span class="v2-tag" id="tdWork">Workout day</span></div>
              </div>
              <div class="v4-body">
                <div class="v4-ringcol">
                  <div class="v3-kcal">
                    <div class="gauge huge" data-v="1240" data-min="1600" data-max="1800" data-ico=""></div>
                    <div class="v5-kin"><span class="lab">Eaten</span><b id="tdKcal">1,240</b><span class="unit">kcal</span></div>
                  </div>
                  <div class="v5-togo"><span class="rng" id="tdRange"><i></i>1,600–1,800</span></div>
                </div>
                <div class="v4-bars">
                  <div class="v4-bar" data-k="protein_g" data-v="98" data-min="90" data-max="120"><div class="v4-btop"><span class="v4-name">Protein</span><b>98<small> g</small></b><span class="v4-st"></span></div><div class="v4-track"></div></div>
                  <div class="v4-bar" data-k="carbs_g" data-v="121" data-min="150" data-max="200"><div class="v4-btop"><span class="v4-name">Carbs</span><b>121<small> g</small></b><span class="v4-st"></span></div><div class="v4-track"></div></div>
                  <div class="v4-bar" data-k="fat_g" data-v="71" data-min="45" data-max="65"><div class="v4-btop"><span class="v4-name">Fat</span><b>71<small> g</small></b><span class="v4-st"></span></div><div class="v4-track"></div></div>
                  <div class="v4-bar" data-k="fibre_g" data-v="17" data-min="25" data-max="35"><div class="v4-btop"><span class="v4-name">Fibre</span><b>17<small> g</small></b><span class="v4-st"></span></div><div class="v4-track"></div></div>
                </div>
              </div>
            </section>

            <!-- QUICK ADD: top right, next to Today -->
            <section class="glass fd-card v4-add">
              <div class="cardhead"><div class="fd-h">Quick add</div></div>
              <input class="fd-search" id="qaSearch" placeholder="Search foods" autocomplete="off">
              <div class="fd-scroll">
                <div class="v4-qa" id="qaTiles">
                  <button class="fd-tile"><i>🥚</i><b>Boiled egg</b></button>
                  <button class="fd-tile"><i>🍞</i><b>Arabic bread</b></button>
                  <button class="fd-tile"><i>🫒</i><b>Labneh</b></button>
                  <button class="fd-tile"><i>🥒</i><b>Cucumber</b></button>
                  <button class="fd-tile"><i>🍌</i><b>Banana</b></button>
                  <button class="fd-tile"><i>🥛</i><b>Greek yoghurt</b></button>
                  <button class="fd-tile"><i>🧀</i><b>Halloumi</b></button>
                  <button class="fd-tile"><i>🥜</i><b>Peanut butter</b></button>
                  <button class="fd-tile"><i>☕</i><b>Oat milk</b></button>
                  <button class="fd-tile"><i>🍎</i><b>Apple</b></button>
                  <button class="fd-tile"><i>🥑</i><b>Avocado</b></button>
                  <button class="fd-tile"><i>🍫</i><b>Dark chocolate</b></button>
                </div>
              </div>
              <div class="fd-doors"><button class="fd-pill" id="qaDescribe">Describe a meal</button><button class="fd-pill" id="qaRough">Rough entry</button></div>
            </section>

            <!-- EATEN -->
            <section class="glass fd-card v3-log v4-log">
              <div class="cardhead"><div class="fd-h">Eaten <small id="ltCount">5</small></div></div>
              <div class="fd-scroll" id="ltList">
                <button class="fd-row"><span class="fd-ico">🥚</span><span class="fd-txt"><b>Boiled egg</b><span>3 eggs · 150 g</span></span><span class="fd-num">233</span></button>
                <button class="fd-row"><span class="fd-ico">🍞</span><span class="fd-txt"><b>Arabic bread</b><span>½ loaf · 40 g</span></span><span class="fd-num">110</span></button>
                <button class="fd-row"><span class="fd-ico">🍛</span><span class="fd-txt"><b>Chicken &amp; rice</b><span>1 portion · 410 g</span></span><span class="fd-num">540</span></button>
                <button class="fd-row"><span class="fd-ico">🫒</span><span class="fd-txt"><b>Labneh</b><span>2 tbsp · 60 g</span></span><span class="fd-num">94</span></button>
                <button class="fd-row"><span class="fd-ico">🥗</span><span class="fd-txt"><b>Fattoush, out</b><span>rough</span></span><span class="fd-num"><span class="fd-tilde">~</span>263</span></button>
              </div>
            </section>

            <!-- FREEZER: wide, small tiles, many visible -->
            <section class="glass fd-card v4-frz">
              <div class="cardhead"><div class="fd-h">Freezer <small>11 batches · 41 portions</small></div><button class="addpill"><svg><use href="#i-plus"/></svg>Cook</button></div>
              <div class="fd-scroll"><div class="v4-tiles" id="frz"></div></div>
            </section>

            <!-- WEIGHT: bottom right -->
            <section class="glass fd-card v4-weight">
              <div class="cardhead"><div class="fd-h">Weight</div><button class="addpill" id="wLog"><svg><use href="#i-plus"/></svg>Log</button></div>
              <div class="v2-wrow"><div class="v2-wbig" id="wBig">–<span>kg</span></div><div class="v2-wsub" id="wSub">&nbsp;</div></div>
              <svg class="v2-spark"><g class="dots"></g><path class="line" d=""></path></svg>
              <div class="v2-wfoot"><span id="wFrom">4 weeks</span><span>today</span></div>
            </section>
          </div>
        </div>
  </div>
</div>`;

  let drawn = false;
  function draw() {
    // gauges: a 270° ring that fills toward the top of the range.
    // Colour says only where the number stands: plain under, green in range, amber past it.
    document.querySelectorAll('.gauge').forEach(g => {
      const v = +g.dataset.v, min = +g.dataset.min, max = +g.dataset.max;
      const big = g.classList.contains('big'), r = 42, sw = big ? 7 : 8, C = 2 * Math.PI * r, arc = C * 0.75;
      const frac = Math.min(1, v / max);
      const col = v > max ? 'var(--amber)' : v >= min ? 'var(--teal)' : 'var(--ink)';
      g.innerHTML = `<svg viewBox="0 0 100 100"><g transform="rotate(135 50 50)">
        <circle cx="50" cy="50" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${arc} ${C}"/>
        <circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${arc * frac} ${C}"/>
      </g></svg><div class="ico"><span>${g.dataset.ico}</span></div>`;
    });
    drawWeight();
    // macro bars: track runs to 1.3 × the top of the range; dashed strip = the range
    // colour rule from the old app: plain under, green in the band, amber over;
    // a day with an unknown value in it ("floor") is never called in-band, only over.
    document.querySelectorAll('.v4-bar').forEach(el => {
      const v = +el.dataset.v, has = el.dataset.max !== '' && el.dataset.max !== undefined;
      const min = has ? +el.dataset.min : 0, max = has ? +el.dataset.max : 0, floor = el.dataset.floor === '1';
      const end = has ? max * 1.3 : Math.max(v * 1.3, 1);
      let st = !has ? '' : v > max ? 'over' : v >= min ? 'in' : '';
      if (floor && st === 'in') st = '';
      const pct = x => Math.min(100, x / end * 100) + '%';
      el.querySelector('.v4-track').innerHTML =
        (has ? `<div class="band" style="left:${pct(min)};width:calc(${pct(max)} - ${pct(min)})"></div>` : '') + `<div class="fill ${st}" style="width:${pct(v)}"></div>`;
      const s = el.querySelector('.v4-st'); s.className = 'v4-st ' + st;
      s.textContent = has ? `${min}–${max} g` : '';
    });
    // freezer: a lot of batches, small tiles
    const frz = [
      ['🍛','Chicken & rice',540,46,'5 wk',3.5,6,1],['🍝','Bolognese',390,38,'12 d',5,6],['🥘','Mjaddara',330,14,'6 d',4,5],
      ['🍲','Lentil soup',210,31,'9 wk',2,6,2],['🌯','Chicken wraps',420,35,'4 d',6,8],['🍛','Butter chicken',480,41,'2 wk',3,4],
      ['🥣','Overnight oats',310,18,'2 d',4,5],['🐟','Salmon & greens',360,34,'1 wk',2,4],['🥗','Quinoa bowl',380,16,'3 d',5,6],
      ['🍗','Shish tawouk',290,40,'1 wk',4,6],['🫙','Wrap filling',185,22,'3 d',0,0],
    ];
    const box = document.getElementById('frz');
    if (box && !box.dataset.live) box.innerHTML = frz.map(([e,n,k,p,a,left,of,old]) => {
      const tub = !of;
      const pips = tub ? '' : Array.from({length: of}, (_, i) => `<i class="${i < Math.floor(left) ? 'on' : ''}"></i>`).join('');
      const lt = tub ? '640 g left' : `${String(left).replace('.5','½')}/${of}`;
      return `<div class="v4-b${tub ? ' tub' : ''}"><div class="v4-bh"><span class="e">${e}</span><b>${n}</b></div>
        <div class="v4-bs">${tub ? k + ' kcal / 100 g' : `${k} kcal · ${p} g`} · <span class="a${old === 2 ? ' old' : ''}">${a}</span></div><div class="v4-pips">${pips}</div>
        <div class="v4-bf">${tub ? '' : '<button>−</button>'}<span>${lt}</span>${tub ? '' : '<button>+</button>'}<button class="eat">Eat</button></div></div>`;
    }).join('');
    // the calorie ring: a gradient arc (the blue → cyan → teal that worked on the cards),
    // fine ticks around the track, the target range marked as a bright strip just outside it,
    // and a glowing dot where today stands. Under = gradient, in range = teal, over = amber.
    document.querySelectorAll('.gauge.huge').forEach(g => {
      const v = +g.dataset.v, has = g.dataset.max !== '', min = has ? +g.dataset.min : 0, max = has ? +g.dataset.max : 0;
      const top = has ? max * 1.18 : Math.max(v * 1.2, 2000), S = 260, c = S / 2, r = 104, sweep = 270, start = 135;
      const ang = x => start + Math.min(1, x / top) * sweep;
      const pt = (a, rad) => [c + rad * Math.cos(a * Math.PI / 180), c + rad * Math.sin(a * Math.PI / 180)];
      const arc = (a0, a1, rad) => { const [x0, y0] = pt(a0, rad), [x1, y1] = pt(a1, rad);
        return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rad} ${rad} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
      let st = !has ? 'under' : v > max ? 'over' : v >= min ? 'in' : 'under';
      if (g.dataset.floor === '1' && st === 'in') st = 'under';
      const stroke = st === 'over' ? 'var(--amber)' : st === 'in' ? 'var(--teal)' : 'url(#kg)';
      const glow = st === 'over' ? '#ffc46b' : st === 'in' ? '#2fd5b0' : '#3fd0e8';
      let ticks = '';
      for (let i = 0; i <= 54; i++) { const a = start + i / 54 * sweep, [x0, y0] = pt(a, r - 17), [x1, y1] = pt(a, r - (i % 9 ? 21 : 25));
        ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`; }
      const [dx, dy] = pt(ang(v), r);
      g.innerHTML = `<svg viewBox="0 0 ${S} ${S}">
        <defs>
          <linearGradient id="kg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3d8bff"/><stop offset=".55" stop-color="#3fd0e8"/><stop offset="1" stop-color="#2fd5b0"/></linearGradient>
          <filter id="kglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
        </defs>
        <g stroke="rgba(255,255,255,.16)" stroke-width="1.4" stroke-linecap="round">${ticks}</g>
        <path d="${arc(start, start + sweep, r)}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="14" stroke-linecap="round"/>
        ${has ? `<path d="${arc(ang(min), ang(max), r + 15)}" fill="none" stroke="rgba(47,213,176,.55)" stroke-width="4" stroke-linecap="round"/>` : ''}
        <path d="${arc(start, ang(v), r)}" fill="none" stroke="${stroke}" stroke-width="22" stroke-linecap="round" opacity=".35" filter="url(#kglow)"/>
        <path d="${arc(start, ang(v), r)}" fill="none" stroke="${stroke}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="${dx}" cy="${dy}" r="11" fill="${glow}" opacity=".45" filter="url(#kglow)"/>
        <circle cx="${dx}" cy="${dy}" r="5.5" fill="#fff"/>
      </svg>`;
    });
  }

  // ===== TODAY + EATEN (real data: settings targets, log_entries for the day) =====
  // The day is the one shown on the top bar (Day and Food share it; it flips at 4am).
  // Targets: the workout set on a day ticked as a workout on the Day page, the rest set otherwise.
  // A value nobody knows is unknown, never zero: it's left out of the sum and the total is a floor.
  // Signed out (while designing), the sample numbers stay.
  const NUTS = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'];
  const dayKey = () => window.homeViewKey || isoOf(new Date(Date.now() - 4 * 3600000));
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('en-GB');
  const FR = { 0.25: '¼', 0.5: '½', 0.75: '¾', 0.33: '⅓', 0.67: '⅔' };
  const amount = x => { const w = Math.floor(x), f = Math.round((x - w) * 100) / 100; return FR[f] ? (w ? w : '') + FR[f] : String(+(+x).toFixed(2)); };
  // "2 glasses", "3 eggs", "1½ squares", "250 ml", "2 tbsp": measures never take an s; s/sh/ch/x take "es"
  const NO_PLURAL = ['g', 'kg', 'mg', 'ml', 'l', 'tsp', 'tbsp', 'oz', 'fl oz', 'lb', 'medium', 'small', 'large'];
  const unitLabel = (amt, name) => { const n = +amt; if (!(n > 1) || NO_PLURAL.includes(name.toLowerCase())) return `${amount(n)} ${name}`;
    return `${amount(n)} ${name}${/(s|sh|ch|x|z)$/i.test(name) ? 'es' : 's'}`; };
  const amountText = e => e.is_estimate ? 'rough' : [e.unit_name && e.unit_amount ? unitLabel(e.unit_amount, e.unit_name) : '', e.grams !== null ? `${fmt(e.grams)} g` : ''].filter(Boolean).join(' · ');
  // which day: "today", "yesterday", a weekday within the last week, else the date ("Wed 2 Dec")
  const todayKeyNow = () => isoOf(new Date(Date.now() - 4 * 3600000));
  function dayWord(k) {
    const t = todayKeyNow(), back = Math.round((Date.parse(t + 'T12:00:00Z') - Date.parse(k + 'T12:00:00Z')) / 86400000), d = new Date(k + 'T12:00:00');
    if (back <= 0) return 'today';
    if (back === 1) return 'yesterday';
    if (back < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' });
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  const dayTitle = k => { const w = dayWord(k); return w[0].toUpperCase() + w.slice(1); };
  let settings = null, entries = null, entriesFor = null;

  function isWorkout(k) {
    try { const st = JSON.parse(localStorage.getItem('home-panel-v1') || '{}'); return !!(st.workouts && st.workouts[k]); } catch (e) { return false; }
  }

  async function loadDay() {
    if (!window.homeDB || !homeDB.signedIn()) return;
    const k = dayKey();
    try {
      if (!settings) settings = (await homeDB.get('settings?select=*&limit=1'))[0] || {};
      const rows = await homeDB.get(`log_entries?select=*&log_date=eq.${k}&order=logged_at.asc`);
      if (k !== dayKey()) return;   // the day changed while this was loading
      entries = rows; entriesFor = k;
      renderDay();
    } catch (e) { /* stays as it was; next open tries again */ }
  }

  function renderDay() {
    if (!entries || !settings) return;
    const k = entriesFor, today = isoOf(new Date(Date.now() - 4 * 3600000));
    const set = isWorkout(k) ? '_workout' : '';
    const band = n => ({ min: settings[`target_${n}${set}_min`] ?? null, max: settings[`target_${n}${set}_max`] ?? null });
    const tot = {}; NUTS.forEach(n => { tot[n] = { v: 0, unknown: 0 }; entries.forEach(e => { if (e[n] === null) tot[n].unknown++; else tot[n].v += +e[n]; }); });
    document.getElementById('tdTitle').textContent = dayTitle(k);
    document.getElementById('tdWork').style.display = set ? '' : 'none';
    const kb = band('kcal'), g = view.querySelector('.gauge.huge');
    g.dataset.v = tot.kcal.v; g.dataset.min = kb.min ?? 0; g.dataset.max = kb.max ?? ''; g.dataset.floor = tot.kcal.unknown ? '1' : '';
    document.getElementById('tdKcal').textContent = fmt(tot.kcal.v) + (tot.kcal.unknown ? '+' : '');
    const rng = document.getElementById('tdRange');
    rng.style.visibility = kb.max === null ? 'hidden' : '';
    rng.innerHTML = `<i></i>${kb.min !== null ? fmt(kb.min) + '–' : 'up to '}${kb.max !== null ? fmt(kb.max) : ''}`;
    view.querySelectorAll('.v4-bar').forEach(el => {
      const n = el.dataset.k, b = band(n);
      el.dataset.v = tot[n].v; el.dataset.min = b.min ?? 0; el.dataset.max = b.max ?? ''; el.dataset.floor = tot[n].unknown ? '1' : '';
      el.querySelector('b').innerHTML = `${fmt(tot[n].v)}${tot[n].unknown ? '+' : ''}<small> g</small>`;
    });
    // eaten list: what was logged that day, oldest first
    document.getElementById('ltCount').textContent = entries.length || '';
    document.getElementById('ltList').innerHTML = entries.length ? entries.map((e, i) => {
      const amt = amountText(e);
      return `<button class="fd-row" data-i="${i}"><span class="fd-ico">${esc(e.icon) || '🍽️'}</span><span class="fd-txt"><b>${esc(e.display_name)}</b><span>${esc(amt)}</span></span><span class="fd-num">${e.is_estimate ? '<span class="fd-tilde">~</span>' : ''}${e.kcal === null ? '–' : fmt(e.kcal)}</span></button>`;
    }).join('') : '<div class="fd-empty">Nothing logged yet</div>';
    draw();
  }
  addEventListener('homeday', () => { if (drawn) loadDay(); });
  addEventListener('storage', e => { if (e.key === 'home-panel-v1' && entries) renderDay(); });

  // ===== WEIGHT (real data: weigh_ins, one reading per day) =====
  // Same rules as the old app: the headline is the 7-day average, not this morning
  // (one morning is mostly water); it needs 3 readings in the 7 days or there is no average;
  // days without a reading are gaps, never filled in; the chart starts on the first day
  // there is something to draw, up to 4 weeks back.
  const DAY = 86400000;
  const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayNum = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / DAY);
  const isoNum = n => new Date(n * DAY).toISOString().slice(0, 10);
  const todayISO = () => isoOf(new Date());   // the device's own date, as in the old app
  const kg1 = k => (Math.round(k * 10) / 10).toFixed(1);
  const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  let weighIns = null, weightErr = null;   // null = not loaded yet
  // Fresh start (Lynn, 17 Dec 2026): older weigh-ins stay in the database but the card ignores them.
  const FRESH_START = '2026-12-17';

  function trendPoints(rows, endISO, days) {
    const by = new Map(rows.map(r => [dayNum(r.log_date), +r.kg]));
    const end = dayNum(endISO), out = [];
    for (let d = end - days + 1; d <= end; d++) {
      const win = []; for (let w = d - 6; w <= d; w++) if (by.has(w)) win.push(by.get(w));
      out.push({ date: isoNum(d), kg: by.has(d) ? by.get(d) : null, trend: win.length >= 3 ? win.reduce((a, b) => a + b, 0) / win.length : null });
    }
    const first = out.findIndex(p => p.kg !== null || p.trend !== null);
    return first === -1 ? [] : out.slice(first);
  }

  async function loadWeight() {
    if (!window.homeDB || !homeDB.signedIn()) { weighIns = null; drawWeight(); return; }
    const back = isoNum(dayNum(todayISO()) - 380);
    const from = homeDB.isReal() && FRESH_START > back ? FRESH_START : back;
    try { weighIns = (await homeDB.get(`weigh_ins?select=log_date,kg&log_date=gte.${from}&order=log_date.asc`)).map(r => ({ log_date: r.log_date, kg: +r.kg })); weightErr = null; }
    catch (e) { weightErr = e.message; }
    drawWeight();
  }

  function drawWeight() {
    const big = document.getElementById('wBig'), sub = document.getElementById('wSub'), sp = view.querySelector('.v2-spark');
    if (!big || !sp) return;
    const W = sp.clientWidth, H = sp.clientHeight;
    sp.setAttribute('viewBox', `0 0 ${W || 1} ${H || 1}`);
    const dots = sp.querySelector('.dots'), line = sp.querySelector('.line');
    dots.innerHTML = ''; line.setAttribute('d', '');
    const signedIn = window.homeDB && homeDB.signedIn();
    if (!signedIn) { big.innerHTML = '–<span>kg</span>'; sub.textContent = 'Sign in to see your weigh-ins'; return; }
    if (weightErr) { sub.textContent = 'Could not load your weigh-ins'; return; }
    if (!weighIns) { sub.innerHTML = '&nbsp;'; return; }
    const today = todayISO();
    const pts = trendPoints(weighIns, today, 28);
    const last = weighIns.length ? weighIns[weighIns.length - 1] : null;
    const thisMorning = last && last.log_date === today ? last : null;
    const latestTrend = [...pts].reverse().find(p => p.trend !== null);
    if (latestTrend) {
      big.innerHTML = `${kg1(latestTrend.trend)}<span>kg</span>`;
      sub.textContent = '7-day average' + (thisMorning ? ` · ${kg1(thisMorning.kg)} this morning` : '');
    } else if (last) {
      big.innerHTML = `${kg1(last.kg)}<span>kg</span>`;
      sub.textContent = thisMorning ? 'This morning' : `Last weighed ${shortDate(last.log_date)}`;
    } else { big.innerHTML = '–<span>kg</span>'; sub.textContent = 'No weigh-ins yet'; }
    document.getElementById('wFrom').textContent = pts.length > 1 && pts.length < 28 ? shortDate(pts[0].date) : '4 weeks';
    if (!pts.length || !W || !H) return;
    const vals = pts.flatMap(p => [p.kg, p.trend]).filter(v => v !== null);
    const lo0 = Math.min(...vals), hi0 = Math.max(...vals), span = Math.max(hi0 - lo0, 1), mid = (lo0 + hi0) / 2;
    const lo = mid - span / 2, hi = mid + span / 2;
    const X = i => pts.length === 1 ? W / 2 : 4 + i / (pts.length - 1) * (W - 8);
    const Y = k => H - 6 - (k - lo) / (hi - lo) * (H - 12);
    dots.innerHTML = pts.map((p, i) => p.kg === null ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="2.6"/>`).join('');
    // the average line breaks wherever there is no average
    let d = '', pen = false;
    pts.forEach((p, i) => { if (p.trend === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.trend).toFixed(1)} `; pen = true; });
    line.setAttribute('d', d.trim());
  }

  // ----- sheets: sign in, and log today's weight -----
  const scrim = document.createElement('div'); scrim.className = 'fd-scrim';
  const sheet = document.createElement('div'); sheet.className = 'fd-sheet';
  document.body.append(scrim, sheet);
  const closeSheet = () => { sheet.classList.remove('open'); scrim.classList.remove('on'); };
  scrim.addEventListener('click', closeSheet);
  const openSheet = html => { sheet.innerHTML = html; scrim.classList.add('on'); sheet.classList.add('open'); };

  function logSheet() {
    if (!homeDB.signedIn()) return homeDB.signInSheet(() => loadWeight().then(logSheet));
    const today = todayISO();
    const prev = weighIns && weighIns.length ? weighIns[weighIns.length - 1] : null;
    openSheet(`<div class="fd-shead"><h3>Today's weight<small>${prev ? (prev.log_date === today ? 'Already logged today: saving replaces it' : `Last: ${kg1(prev.kg)} kg on ${shortDate(prev.log_date)}`) : 'First weigh-in'}</small></h3></div>
      <div class="fd-amt"><button class="fd-chip" data-s="-1">−</button><input class="fd-in" inputmode="decimal" value="${prev ? kg1(prev.kg) : ''}" placeholder="0.0"><span>kg</span><button class="fd-chip" data-s="1">+</button></div>
      <div class="fd-err"></div><button class="fd-go" style="width:100%">Save</button>`);
    const inp = sheet.querySelector('.fd-in'), go = sheet.querySelector('.fd-go'), err = sheet.querySelector('.fd-err');
    const parse = () => { const n = parseFloat(inp.value.replace(',', '.')); return n > 2 && n < 500 ? Math.round(n * 10) / 10 : null; };
    const check = () => { go.disabled = parse() === null; };
    inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); check(); });
    sheet.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { const n = parse() ?? (prev ? +prev.kg : 60); inp.value = kg1(n + b.dataset.s * 0.1); check(); }));
    go.addEventListener('click', async () => {
      const kg = parse(); if (kg === null) return;
      go.disabled = true; err.textContent = '';
      try {
        await homeDB.upsert('weigh_ins', { user_id: homeDB.userId(), log_date: today, kg }, 'user_id,log_date');
        weighIns = (weighIns || []).filter(r => r.log_date !== today).concat({ log_date: today, kg }).sort((a, b) => a.log_date.localeCompare(b.log_date));
        closeSheet(); drawWeight();
      } catch (x) { err.textContent = navigator.onLine ? x.message : 'No connection. Nothing was saved.'; go.disabled = false; }
    });
    check(); setTimeout(() => inp.select(), 250);
  }

  document.getElementById('wLog').addEventListener('click', logSheet);
  view.querySelector('.v4-weight').addEventListener('click', e => { if (!e.target.closest('button') && !homeDB.signedIn()) homeDB.signInSheet(loadWeight); });
  if (window.homeDB) homeDB.onChange(on => { settings = null; if (drawn) { loadWeight(); loadDay(); } });
  addEventListener('foodsettings', () => { settings = null; if (drawn) loadDay(); });

  // the other sub-tabs are not built yet
  // sub-tabs: a pane per tab; tabs without a pane yet stay on Today
  // Analytics: just the name for now
  { const a = document.createElement('div'); a.className = 'fd-pane card glass'; a.id = 'p-analytics'; a.style.display = 'none';
    a.innerHTML = '<div class="fd-soon"><b>Analytics</b>Coming later</div>'; view.querySelector('.fd-body').appendChild(a); }
  view.querySelectorAll('#fdSeg button').forEach(b => b.addEventListener('click', () => showPane(b.dataset.p)));
  function showPane(p) {
    if (!view.querySelector('#p-' + p)) return;
    view.querySelectorAll('#fdSeg button').forEach(x => x.classList.toggle('on', x.dataset.p === p));
    view.querySelectorAll('.fd-pane').forEach(x => { x.style.display = x.id === 'p-' + p ? '' : 'none'; });
    if (p === 'today') { draw(); }
    dispatchEvent(new CustomEvent('foodpane', { detail: p }));
  }

  // Fits whatever space it gets, like the Day page: sizes in food.css follow the Food area's own size.
  // A phone gets its own layout later.

  // called by the main tab switcher each time Food is opened (it must be visible to measure the weight chart)
  // while on sample data, one quiet way to switch to the real thing
  const signBtn = document.getElementById('fdSignIn');
  const showSign = () => { signBtn.style.display = window.homeDB && !homeDB.isReal() ? '' : 'none'; };
  signBtn.addEventListener('click', () => homeDB.signInSheet());
  if (window.homeDB) homeDB.onChange(showSign);
  showSign();

  // shared with quickadd.js (the Quick add card's search, amount and rough-entry windows)
  window.foodApp = { showPane, openSheet, closeSheet, sheet, dayKey, todayKey: () => isoOf(new Date(Date.now() - 4 * 3600000)), reloadDay: () => { loadDay(); dispatchEvent(new CustomEvent('foodlog')); }, entries: () => entries, esc, fmt, amount, amountText, dayWord: k => dayWord(k || dayKey()) };

  window.showFood = function () { if (!drawn) { draw(); drawn = true; loadWeight(); } loadDay(); };
  let rt; new ResizeObserver(() => { if (!drawn) return; clearTimeout(rt); rt = setTimeout(draw, 120); }).observe(view);
})();

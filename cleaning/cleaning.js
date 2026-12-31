// Cleaning tab (smart-home app). Design: design/cleaning-mockup/index.html; rules: docs/cleaning-list.md.
//
// The real room and job list is personal, so it is NOT in this page (the page is public on the web).
// It lives in the signed-in account: 'home-config-v1'.cleaning = { start, groups, columns, rooms }.
// Signed out, a made-up sample home shows instead.
// What has been done is saved in localStorage 'home-clean-v1' = { done: {jobId: time}, prev: {jobId: time},
// picks: {day, ids} } and synced through home_state like the rest (shared/sync.js).
//
// Rules: due windows, not due days. Week jobs open on the Sunday that starts their week; month jobs open
// on the Sunday before the 1st of their month (months follow the calendar). Next due counts from when
// it was actually done. Tap any time. Never red, no streaks: overdue just stays "due".
(function () {
  const view = document.getElementById('view-cleaning');
  if (!view) return;
  const DAY = 864e5;

  /* ---------- the list ---------- */
  const SAMPLE = {
    sample: true,
    groups: [['Living spaces', ['living', 'kitchen', 'balcony']], ['Bedrooms', ['bedroom', 'office']], ['Bathrooms', ['bath', 'wc']], ['Everything else', ['house']]],
    columns: [[0, 3], [1, 2]],
    rooms: [
      {id: 'living', name: 'Living room', icon: 'sofa', jobs: [
        {id: 'living-vac', name: 'Vacuum the floor', n: 1, u: 'w', ago: 8}, {id: 'living-dust', name: 'Dust surfaces', n: 1, u: 'w', ago: 3},
        {id: 'living-tv', name: 'Dust the TV', n: 2, u: 'w', ago: 5}, {id: 'living-sofa', name: 'Vacuum the sofa', n: 1, u: 'm', ago: 38, note: 'And under the cushions'},
        {id: 'living-win', name: 'Clean the windows', n: 2, u: 'm', ago: 30}]},
      {id: 'kitchen', name: 'Kitchen', icon: 'kitchen', jobs: [
        {id: 'kitchen-basic', name: 'Basic clean', n: 1, u: 'w', ago: 4, bundle: 'Floor, sink, counters, dishes', quick: 'Kitchen'},
        {id: 'kitchen-bin', name: 'Empty and wash the bin', n: 2, u: 'w', ago: 15}, {id: 'kitchen-fridge', name: 'Clean inside the fridge', n: 1, u: 'm', ago: 33},
        {id: 'kitchen-oven', name: 'Clean the oven', n: 1, u: 'm', ago: 12}]},
      {id: 'balcony', name: 'Balcony', icon: 'balcony', jobs: [
        {id: 'balcony-floor', name: 'Wash the floor', n: 2, u: 'w', ago: 13}, {id: 'balcony-glass', name: 'Clean the glass door', n: 1, u: 'm', ago: 20}]},
      {id: 'bedroom', name: 'Bedroom', icon: 'bed', jobs: [
        {id: 'bedroom-floor', name: 'Vacuum the floor', n: 1, u: 'w', ago: 2}, {id: 'bedroom-sheets', name: 'Change the bed sheets', n: 2, u: 'w', ago: 11},
        {id: 'bedroom-mattress', name: 'Rotate the mattress', n: 3, u: 'm', ago: 40, note: 'Check the label first. If needed, turn it head to foot, not over.'}]},
      {id: 'office', name: 'Office', icon: 'bed', jobs: [
        {id: 'office-dust', name: 'Dust the desk and shelves', n: 2, u: 'w', ago: 6}, {id: 'office-floor', name: 'Vacuum the floor', n: 1, u: 'm', ago: 20}]},
      {id: 'bath', name: 'Bathroom', icon: 'bath', jobs: [
        {id: 'bath-deep', name: 'Deep clean', n: 1, u: 'w', ago: 9, bundle: 'Toilet, sink, shower, mirror, floor', quick: 'Bathroom'},
        {id: 'bath-mat', name: 'Wash the bath mat', n: 1, u: 'm', ago: 34}]},
      {id: 'wc', name: 'Toilet', icon: 'bath', jobs: [
        {id: 'wc-clean', name: 'Clean', n: 1, u: 'w', ago: 5, bundle: 'Toilet, sink, mirror, floor', quick: 'Toilet'}]},
      {id: 'house', name: 'Whole house', icon: 'house', jobs: [
        {id: 'house-door', name: 'Clean the entrance', n: 2, u: 'w', ago: 9}, {id: 'house-switch', name: 'Wipe door handles and switches', n: 1, u: 'm', ago: 20},
        {id: 'house-ac', name: 'Clean AC filters', n: 3, u: 'm', ago: 40}, {id: 'house-curtains', name: 'Wash curtains', n: 12, u: 'm', ago: 120}]},
    ],
  };
  const CFG = (() => {
    try { const c = (JSON.parse(localStorage.getItem('home-config-v1')) || {}).cleaning; if (c && Array.isArray(c.rooms) && c.rooms.length) return c; } catch (e) {}
    return SAMPLE;
  })();
  const ROOMS = CFG.rooms;
  ROOMS.forEach(r => r.jobs.forEach(x => { x.room = r; }));

  /* ---------- saved state ---------- */
  const KEY = 'home-clean-v1';
  let st = {};
  try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  st.done ||= {}; st.prev ||= {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  /* ---------- dates (the day flips at 4am, like the rest of the app) ---------- */
  const dayOf = t => { const d = new Date(t - 4 * 3600000); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const todayKey = () => { const d = dayOf(Date.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  let TODAY = dayOf(Date.now());
  // sample jobs carry "ago" (days); real jobs count from the account's start date until first ticked
  const startDay = CFG.start ? (() => { const [y, m, d] = CFG.start.split('-').map(Number); return new Date(y, m - 1, d); })() : null;
  function last(x) {
    if (st.done[x.id]) return dayOf(st.done[x.id]);
    if (CFG.sample) return new Date(TODAY - (x.ago || 0) * DAY);
    return startDay || TODAY;
  }
  const everDone = x => !!st.done[x.id] || CFG.sample;
  const sun = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - x.getDay()); return x; };
  function win(x) {
    const l = last(x);
    if (x.u === 'w') { const s = sun(l); s.setDate(s.getDate() + 7 * x.n); const e = new Date(s); e.setDate(e.getDate() + 7); return {s, e, label: 'this week'}; }
    // done in the days a month opens early (from the Sunday before its 1st) counts for that coming month
    const nm = new Date(l.getFullYear(), l.getMonth() + 1, 1), credit = l >= sun(nm) ? 1 : 0;
    const first = new Date(l.getFullYear(), l.getMonth() + credit + x.n, 1);
    return {s: sun(first), e: new Date(first.getFullYear(), first.getMonth() + 1, 1), label: 'this month'};
  }
  const isDue = x => !x.paused && TODAY >= win(x).s;
  const fresh = x => { const l = last(x), {e} = win(x); return Math.max(0, Math.min(1, 1 - (TODAY - l) / (e - l))); };
  const rgb = f => f > .55 ? '47 213 176' : f > .3 ? '63 208 232' : '255 196 107';
  const ago = x => {
    if (!everDone(x)) return 'not yet';
    const d = Math.round((TODAY - last(x)) / DAY);
    return d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago`;
  };
  const freq = x => x.u === 'w' ? (x.n === 1 ? 'Every week' : `Every ${x.n} weeks`) : x.n === 1 ? 'Every month' : x.n === 12 ? 'Once a year' : `Every ${x.n} months`;
  const live = () => ROOMS.flatMap(r => r.jobs).filter(x => !x.paused);
  const byId = id => live().find(x => x.id === id);
  const roomFresh = r => { const js = r.jobs.filter(x => !x.paused); return js.length ? js.reduce((a, x) => a + fresh(x), 0) / js.length : 1; };
  const rank = (a, b) => (b.bundle ? 1 : 0) - (a.bundle ? 1 : 0) || fresh(a) - fresh(b);
  const title = x => x.bundle && x.quick ? `${x.quick} ${x.name.toLowerCase()}` : x.name;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const doneToday = x => !!st.done[x.id] && dayOf(st.done[x.id]).getTime() === TODAY.getTime();
  function markDone(list) {
    const t = Date.now();
    list.forEach(x => { if (!doneToday(x)) { if (st.done[x.id]) st.prev[x.id] = st.done[x.id]; else delete st.prev[x.id]; } st.done[x.id] = t; });
    save();
  }
  function undo(x) { // a second tap on something done today puts it back
    if (st.prev[x.id]) st.done[x.id] = st.prev[x.id]; else delete st.done[x.id];
    delete st.prev[x.id]; save();
  }

  /* ---------- drawing ---------- */
  const ICON = {
    house: '<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
    kitchen: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11"/>',
    balcony: '<path d="M3 12h18M5 12v8M9 12v8M13 12v8M17 12v8M3 20h18M8 12V5h8v7"/>',
    sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM5 17v2M19 17v2"/>',
    bed: '<path d="M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3h-8v1M7 11a1.5 1.5 0 1 0 0-.01"/>',
    bath: '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>',
    box: '<path d="M3 8l9-4 9 4-9 4zM3 8v8l9 4 9-4V8M12 12v8"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  };
  const ico = k => `<svg viewBox="0 0 24 24">${ICON[k] || ICON.house}</svg>`;
  const CK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  const ringSvg = (f, r, w) => { const C = 2 * Math.PI * r, s = (r + w) * 2; return `<svg class="r" viewBox="0 0 ${s} ${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" stroke="rgba(255,255,255,.1)" stroke-width="${w}"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" stroke="rgb(${rgb(f)})" stroke-width="${w}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - f)}"/></svg>`; };

  view.innerHTML = `<div class="cl">
    <div class="cl-left">
      <section class="cl-hero" id="clHero" aria-label="Today's cleaning"></section>
      <section class="glass cl-quick" aria-label="Just cleaned">
        <div class="cl-qhead"><span class="cl-qt">Just cleaned</span><span class="cl-qs">One tap, basic clean only</span></div>
        <div class="cl-qgrid" id="clQuick"></div>
      </section>
    </div>
    <section class="glass cl-home" aria-label="Rooms">
      <div class="cl-mhead"><div class="cl-mt">Rooms</div><div class="cl-ms">Bars empty as a room gets dirtier. Tap a room to see its jobs.</div></div>
      <div class="cl-rooms" id="clRooms"></div>
    </section>
  </div>`;
  const scrim = document.createElement('div'); scrim.className = 'cl-scrim';
  const sheetEl = document.createElement('aside'); sheetEl.className = 'cl-sheet glass'; sheetEl.setAttribute('role', 'dialog'); sheetEl.setAttribute('aria-label', 'Cleaning details');
  document.body.append(scrim, sheetEl);
  const $ = id => document.getElementById(id);

  // today's picks stay the same all day (max 3, basic cleans first, then the dirtiest)
  function picks() {
    const k = todayKey();
    if (!st.picks || st.picks.day !== k) { st.picks = {day: k, ids: live().filter(isDue).sort(rank).slice(0, 3).map(x => x.id)}; save(); }
    return st.picks.ids;
  }
  function drawHero() {
    const P = picks(), due = live().filter(isDue).sort(rank);
    const today = P.map(byId).filter(x => x && isDue(x));
    const rest = due.filter(x => !P.includes(x.id));
    const wk = rest.filter(x => x.u === 'w').length, mo = rest.filter(x => x.u === 'm').length;
    const body = today.length
      ? `<div class="cl-picks">${today.map(x => `<button class="cl-pick press" data-id="${x.id}"><span class="cl-check">${CK}</span><span class="cl-txt"><div class="cl-pname">${esc(title(x))}</div><div class="cl-pmeta">${esc(x.bundle || x.room.name)}</div></span><span class="cl-pico">${ico(x.room.icon)}</span></button>`).join('')}</div>`
      : `<div class="cl-fin"><div class="cl-orb">${CK}</div><b>You're done</b><span>That's enough cleaning for today.</span>${rest.length ? '<button class="cl-more press" id="clMore">Do one more</button>' : ''}</div>`;
    $('clHero').innerHTML = `<div class="cl-eyebrow">Today</div><div class="cl-htitle">${today.length ? ['', 'One thing', 'Two things', 'Three things'][today.length] || today.length + ' things' : 'All set'}</div>${body}
      <div class="cl-hfoot"><button class="cl-hpill press" data-list="w">Later this week <b>${wk}</b></button><button class="cl-hpill press" data-list="m">This month <b>${mo}</b></button></div>`;
  }
  const quickJobs = () => live().filter(x => x.quick);
  function drawQuick() {
    const Q = quickJobs(), baths = Q.filter(x => x.room.icon === 'bath');
    $('clQuick').innerHTML = Q.map(x => `<button class="cl-qb press" data-q="${x.id}"><span class="cl-qdisc">${ringSvg(fresh(x), 35, 3.5)}<span class="ico">${ico(x.room.icon)}</span><svg class="ok" viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span class="cl-qname">${esc(x.quick)}</span><span class="cl-qago">${ago(x)}</span></button>`).join('')
      + (baths.length > 1 ? `<button class="cl-qall press" id="clAllBaths">${ico('spark')}All bathrooms done</button>` : '');
  }
  function columns() {
    const G = CFG.groups || [['Rooms', ROOMS.map(r => r.id)]];
    const cols = CFG.columns || [G.map((_, i) => i).filter(i => i % 2 === 0), G.map((_, i) => i).filter(i => i % 2 === 1)];
    return cols.map(c => c.map(i => G[i]).filter(Boolean));
  }
  function drawRooms(first) {
    const rd = id => ROOMS.find(r => r.id === id);
    const row = r => { const f = roomFresh(r), due = r.jobs.filter(isDue); return `<button class="cl-lrow press" data-r="${r.id}" style="--c:${rgb(f)}"><span class="cl-chip">${ico(r.icon)}</span><span class="cl-txt"><div class="cl-lname">${esc(r.name)}</div><div class="cl-lstat${due.length ? ' d' : ''}">${due.length ? due.length + ' due' : 'Fresh'}</div></span><span class="cl-lbar"><i style="width:${first ? 0 : f * 100}%" data-w="${f * 100}"></i></span><svg class="cl-chev" viewBox="0 0 14 14"><path d="M5 2l5 5-5 5"/></svg></button>`; };
    $('clRooms').innerHTML = columns().map(gs => `<div class="cl-rcol">${gs.map(([g, ids]) => `<div class="cl-ghead">${esc(g)}</div>${ids.map(rd).filter(Boolean).map(row).join('')}`).join('')}</div>`).join('');
    if (first) requestAnimationFrame(() => requestAnimationFrame(() => view.querySelectorAll('.cl-lbar i').forEach(e => { e.style.width = e.dataset.w + '%'; })));
  }

  /* ---------- side sheet ---------- */
  let sheet = null;
  const segs = f => { const n = Math.max(1, Math.round(f * 5)); return `<span class="cl-seg">${[0, 1, 2, 3, 4].map(i => `<i style="${i < n ? `background:rgb(${rgb(f)})` : ''}"></i>`).join('')}</span>`; };
  const jobRow = (x, showRoom) => {
    const dueTxt = isDue(x) ? ` · <em>Due${TODAY < win(x).e ? ' ' + win(x).label : ''}</em>` : '';
    const meta = x.paused ? esc(x.paused) : `${showRoom ? esc(x.room.name) + ' · ' : ''}${freq(x)} · ${everDone(x) ? 'Done ' + ago(x) : 'Not done yet'}${dueTxt}`;
    return `<button class="cl-job${x.paused ? ' paused' : ''}${!x.paused && doneToday(x) ? ' ticked' : ''}" data-id="${x.id}" ${x.paused ? 'disabled' : ''}><span class="cl-check">${CK}</span><span class="cl-txt"><div class="cl-jname">${esc(showRoom ? title(x) : x.name)}</div><div class="cl-jmeta">${meta}</div>${x.bundle ? `<div class="cl-jnote">${esc(x.bundle)}</div>` : ''}${x.note ? `<div class="cl-jnote">${esc(x.note)}</div>` : ''}</span>${x.paused ? '' : segs(fresh(x))}</button>`;
  };
  function drawSheet() {
    if (!sheet) return;
    let head, body;
    if (sheet.room) {
      const r = ROOMS.find(r => r.id === sheet.room), f = roomFresh(r);
      const due = r.jobs.filter(isDue).sort((a, b) => fresh(a) - fresh(b));
      const ok = r.jobs.filter(x => !isDue(x)).sort((a, b) => (a.paused ? 1 : 0) - (b.paused ? 1 : 0) || fresh(a) - fresh(b));
      head = `<span class="cl-sring">${ringSvg(f, 29, 5)}<span class="ico">${ico(r.icon)}</span></span><div><div class="cl-stitle">${esc(r.name)}</div><div class="cl-ssub">${due.length ? due.length + ' due · tap anything you’ve just done, even early' : 'All fresh · tap to log an early clean'}</div></div>`;
      body = (due.length ? `<div class="cl-sec">Due</div>${due.map(x => jobRow(x)).join('')}` : '') + (ok.length ? `<div class="cl-sec">Fresh</div>${ok.map(x => jobRow(x)).join('')}` : '');
    } else {
      const P = picks(), d = live().filter(isDue).filter(x => !P.includes(x.id) && x.u === sheet.list).sort(rank);
      head = `<div><div class="cl-stitle">${sheet.list === 'w' ? 'Later this week' : 'This month'}</div><div class="cl-ssub">No rush. Do any of these whenever you feel like it.</div></div>`;
      body = d.length ? d.map(x => jobRow(x, 1)).join('') : '<div class="cl-sec">Nothing here.</div>';
    }
    const top = sheetEl.querySelector('.cl-jobs'), y = top ? top.scrollTop : 0;
    sheetEl.innerHTML = `<div class="cl-shead">${head}<button class="cl-close press" data-close aria-label="Close"><svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13"/></svg></button></div><div class="cl-jobs">${body}</div>`;
    sheetEl.querySelector('.cl-jobs').scrollTop = y;
  }
  const openSheet = s => { sheet = s; drawSheet(); sheetEl.querySelector('.cl-jobs').scrollTop = 0; document.body.classList.add('cl-open'); };
  const closeSheet = () => { document.body.classList.remove('cl-open'); sheet = null; };

  function redraw(first) { TODAY = dayOf(Date.now()); drawHero(); drawQuick(); drawRooms(first); drawSheet(); }
  const pulseRooms = ids => ids.forEach(id => { const t = view.querySelector(`[data-r="${id}"]`); if (t) { t.classList.remove('cl-pulse'); void t.offsetWidth; t.classList.add('cl-pulse'); } });

  /* ---------- taps ---------- */
  $('clHero').addEventListener('click', e => {
    const l = e.target.closest('[data-list]'); if (l) { openSheet({list: l.dataset.list}); return; }
    if (e.target.closest('#clMore')) { const n = live().filter(isDue).sort(rank).find(x => !st.picks.ids.includes(x.id)); if (n) { st.picks.ids.push(n.id); save(); } drawHero(); return; }
    const b = e.target.closest('.cl-pick'); if (!b || b.classList.contains('ticked')) return;
    const x = byId(b.dataset.id); if (!x) return;
    b.classList.add('ticked'); setTimeout(() => b.classList.add('gone'), 380);
    setTimeout(() => { markDone([x]); redraw(); pulseRooms([x.room.id]); }, 850);
  });
  $('clQuick').addEventListener('click', e => {
    const a = e.target.closest('#clAllBaths'), q = e.target.closest('[data-q]'); if (!a && !q) return;
    const list = a ? quickJobs().filter(x => x.room.icon === 'bath') : [byId(q.dataset.q)].filter(Boolean);
    const els = a ? [a, ...[...view.querySelectorAll('.cl-qb')].filter(el => list.some(x => x.id === el.dataset.q))] : [q];
    els.forEach(el => el.classList.add('flash'));
    setTimeout(() => { markDone(list); redraw(); pulseRooms(list.map(x => x.room.id)); }, 700);
  });
  $('clRooms').addEventListener('click', e => { const t = e.target.closest('[data-r]'); if (t) openSheet({room: t.dataset.r}); });
  scrim.addEventListener('click', closeSheet);
  sheetEl.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    const b = e.target.closest('.cl-job'); if (!b || b.disabled) return;
    const x = byId(b.dataset.id); if (!x) return;
    if (doneToday(x)) { b.classList.remove('ticked'); setTimeout(() => { undo(x); redraw(); }, 250); return; }
    b.classList.add('ticked'); setTimeout(() => { markDone([x]); redraw(); }, 500);
  });

  // the app calls this when the Cleaning tab opens; also catch the 4am flip while it's open
  let shown = false;
  window.showCleaning = () => { redraw(!shown); shown = true; };
  window.hideCleaning = closeSheet;
  setInterval(() => { if (view.style.display !== 'none' && dayOf(Date.now()).getTime() !== TODAY.getTime()) redraw(); }, 60000);
  if (view.style.display !== 'none') window.showCleaning();
})();

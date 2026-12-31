// Food tab: the Pantry tab. Same rules as the old calorie tracker's pantry
// (pantry-screen.tsx, pantry-item.tsx, pantry-actions.ts, food-units.tsx, custom-food-form.tsx):
// - Your pantry = foods you pinned, renamed, ate, or made yourself. Shelves come from the food's category.
// - Pin / unpin writes ONLY is_pinned to user_foods. Unpinning keeps the row, so a rename survives it.
// - A shared food is renamed for you only (user_foods overrides). Empty name / same as the shared one
//   = no override (null), so it goes back to following the shared name.
// - A food you made is edited on the food itself (name, icon, shelf, numbers).
// - Renaming carries the new name and icon onto meals already logged and batches already cooked
//   (words only, no question asked). Changing NUMBERS asks whether to fix meals already logged.
// - Blank is unknown, never zero. kcal is the one number a food must have.
// - "Make your own copy" copies a shared food into one you own, to fix its numbers. The original is untouched.
// - Delete is only for your own foods, needs two taps, and the database refuses it if the food was
//   ever eaten or cooked with.
// - Units: "1 tbsp = 30 g". Units you add are yours; shared ones are read-only. Yours win over shared
//   ones with the same name. Default = what the amount window opens on (one personal default per food).
// - Search: your pantry first, right here; "Search all foods" asks the database (search_foods), and the
//   archive only when asked.
(function () {
  const app = window.foodApp, U = window.foodUnits;
  if (!app || !U) return;
  const { esc, fmt } = app;
  const COLS = 'id,display_name,icon,category,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,fibre_per_100g,owner_id,archived';
  const NUMS = [['kcal_per_100g', 'kcal', ''], ['protein_per_100g', 'Protein', 'g'], ['carbs_per_100g', 'Carbs', 'g'], ['fat_per_100g', 'Fat', 'g'], ['fibre_per_100g', 'Fibre', 'g']];
  const SHELVES = ['Fruit', 'Vegetables', 'Meat', 'Fish & seafood', 'Eggs & dairy', 'Grains & pasta', 'Bread & wraps', 'Beans & pulses',
    'Nuts & seeds', 'Oils & fats', 'Herbs & spices', 'Sauces & condiments', 'Sweet things', 'Broths', 'Drinks', 'Other'];
  const ICONS = {
    'Fruit': '🍎 🍌 🍊 🍓 🍇 🥭 🍉 🧃', 'Vegetables': '🥬 🥕 🍅 🥒 🧅 🌽 🥔 🍆', 'Meat': '🥩 🍗 🍖 🥓 🌭 🍔 🍢 🟥',
    'Fish & seafood': '🐟 🍤 🦐 🦑 🐙 🦪 🍣 🐠', 'Eggs & dairy': '🥛 🧀 🥚 🍶 🧈 🥣 🍦 ⬜', 'Grains & pasta': '🌾 🍚 🍝 🍜 🫓 🥖 🥣 🟨',
    'Bread & wraps': '🍞 🫓 🥖 🥐 🥯 🌯 🌮 🥪', 'Beans & pulses': '🫘 🫛 🟤 🟢 🌱 🥜 ⚪ 🟩', 'Nuts & seeds': '🥜 🌰 🫘 🌻 🥥 🟤 ⚪ 🫒',
    'Oils & fats': '🫒 🧈 🥥 🌻 🟡 🫙 🥜 🟨', 'Herbs & spices': '🌿 🧂 🌶️ 🍃 🧄 🟤 🟥 ⚫', 'Sauces & condiments': '🥫 🍅 🧂 🫙 🍯 🟥 🟫 🥣',
    'Sweet things': '🍫 🍬 🍯 🍪 🧁 🍭 🍩 🍿', 'Broths': '🍲 🥣 🥫 🫙 🍜 🟤 🟫 ⚪', 'Drinks': '🥤 ☕ 🍵 🧃 💧 🥛 🍷 🍺',
  };
  const COMMON = '🍽️ 🥬 🥕 🧅 🧄 🥔 🍅 🍆 🌶️ 🌽 🥒 🥦 🍎 🍌 🍊 🍋 🍓 🫐 🍇 🥭 🍉 🥥 🥜 🌰 🫘 🫛 🌾 🍚 🍝 🍞 🫓 🥚 🥛 🧀 🧈 🍗 🥩 🥓 🐟 🍤 🫒 🍯 🧂 🌿 🍵 ☕ 🥤 🍫 🟩 🟥 🟨 🟦 🟫 ⚪ ⚫ 🟠';
  const signedIn = () => window.homeDB && homeDB.signedIn();
  const n1 = v => String(Math.round(v * 10) / 10);
  const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const oneIcon = v => { const s = String(v || '').trim(); if (!s) return ''; const seg = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)]; return seg.length ? seg[seg.length - 1].segment : ''; };
  const failMsg = x => navigator.onLine ? (x && x.message) || 'Couldn’t save that' : 'No connection. Nothing was saved.';

  // ----- the pane -----
  const body = document.querySelector('#view-food .fd-body');
  const pane = document.createElement('div');
  pane.className = 'fd-pane'; pane.id = 'p-pantry'; pane.style.display = 'none';
  pane.innerHTML = `<div class="fd-pantry">
    <section class="glass fd-card"><div class="cardhead"><div class="fd-h">Pantry <small id="ptCount"></small></div></div><div class="fd-scroll" id="ptRail"></div></section>
    <section class="glass fd-card"><div class="cardhead"><div class="fd-h" id="ptShelf">All foods</div><button class="addpill" id="ptNew"><svg><use href="#i-plus"/></svg>New food</button></div>
      <div class="pt-search"><input class="fd-search" id="ptSearch" placeholder="Search your pantry" autocomplete="off"><button class="pt-clear" id="ptClear" aria-label="Clear">✕</button></div>
      <div class="fd-scroll" id="ptList"><div class="fd-empty">Loading…</div></div></section>
    <section class="glass fd-card" id="ptDetail"></section></div>`;
  body.appendChild(pane);
  const rail = pane.querySelector('#ptRail'), list = pane.querySelector('#ptList'), detail = pane.querySelector('#ptDetail'), search = pane.querySelector('#ptSearch');

  // ----- state -----
  let foods = new Map(), overrides = {}, lastEaten = {}, loaded = false;
  let shelf = 'All', lib = null, libArchive = false, libBusy = false, libReq = 0;
  let sel = null;            // the food on the right (from the pantry or from a search)
  let mode = 'view';         // view | edit (own food) | new | fork | ask (fix past meals?)
  let pending = null;        // for "ask": { food, per100, count }
  let pinErr = null;         // id of a pin that didn't save

  const ov = f => overrides[f.id] || {};
  const nameOf = f => (ov(f).display_name && ov(f).display_name.trim()) || f.display_name;
  const iconOf = f => (ov(f).icon && ov(f).icon.trim()) || f.icon || '🍽️';
  const isPinned = f => !!ov(f).is_pinned;
  const isOwn = f => f.owner_id && f.owner_id === homeDB.userId();
  const shelfOf = f => U.groupFor(f.category);
  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b));

  async function pageAll(path) {
    const out = [];
    for (let off = 0; ; off += 1000) {
      const rows = await homeDB.get(`${path}&limit=1000&offset=${off}`);
      out.push(...rows); if (rows.length < 1000) return out;
    }
  }
  async function foodsById(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 120) out.push(...await homeDB.get(`foods?select=${COLS}&id=in.(${ids.slice(i, i + 120).join(',')})`));
    return out;
  }

  async function load() {
    if (!signedIn()) return;
    try {
      const [uf, hist, own] = await Promise.all([
        pageAll('user_foods?select=food_id,display_name,icon,is_pinned&order=food_id.asc'),
        pageAll('log_entries?select=food_id,log_date&source_type=eq.food&food_id=not.is.null&order=log_date.desc'),
        homeDB.get(`foods?select=${COLS}&owner_id=eq.${homeDB.userId()}&archived=eq.false`),
      ]);
      overrides = {}; uf.forEach(r => { overrides[r.food_id] = r; });
      lastEaten = {}; hist.forEach(r => { if (!lastEaten[r.food_id] || r.log_date > lastEaten[r.food_id]) lastEaten[r.food_id] = r.log_date; });
      const have = new Set(own.map(f => f.id));
      const more = [...new Set([...uf.map(r => r.food_id), ...Object.keys(lastEaten)])].filter(x => !have.has(x));
      foods = new Map(); [...own, ...await foodsById(more)].forEach(f => foods.set(f.id, f));
      loaded = true;
      if (sel && foods.has(sel.id)) sel = foods.get(sel.id);
      drawRail(); drawList(); drawDetail();
    } catch (e) { list.innerHTML = '<div class="fd-empty">Couldn’t load your pantry</div>'; }
  }
  const changed = () => { if (window.foodQuick && foodQuick.reload) foodQuick.reload(); };

  // ----- left: shelves -----
  function drawRail() {
    const all = [...foods.values()];
    pane.querySelector('#ptCount').textContent = all.length || '';
    const counts = {}; all.forEach(f => { const s = shelfOf(f); counts[s] = (counts[s] || 0) + 1; });
    const items = [['All', all.length], ['Pinned', all.filter(isPinned).length], ...SHELVES.filter(s => counts[s]).map(s => [s, counts[s]])];
    if (!items.some(([s]) => s === shelf)) shelf = 'All';
    rail.innerHTML = items.map(([s, n], i) => `${i === 2 ? '<div class="pt-gap"></div>' : ''}<button class="pt-shelf${s === shelf && !search.value.trim() ? ' on' : ''}" data-s="${esc(s)}"><b>${esc(s === 'All' ? 'All foods' : s)}</b><span>${n}</span></button>`).join('');
  }
  rail.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    shelf = b.dataset.s; search.value = ''; lib = null; libArchive = false; drawRail(); drawList(); list.scrollTop = 0;
  });

  // ----- middle: the list -----
  function row(f, inPantry) {
    const own = isOwn(f), pinned = isPinned(f);
    const sub = [`${fmt(f.kcal_per_100g)} kcal / 100 g`, own ? 'your own' : '', lastEaten[f.id] ? `last eaten ${shortDate(lastEaten[f.id])}` : ''].filter(Boolean).join(' · ');
    return `<div class="fd-row pt-row${sel && sel.id === f.id ? ' sel' : ''}${inPantry ? '' : ' lib'}" data-id="${f.id}" role="button" tabindex="0">
      <span class="fd-ico">${esc(iconOf(f))}</span><span class="fd-txt"><b>${esc(nameOf(f))}</b><span>${esc(sub)}</span></span>
      ${pinErr === f.id ? '<span class="pt-pinerr">didn’t save</span>' : ''}
      <button class="pt-pin${pinned ? ' on' : ''}" data-pin="${f.id}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin from Quick add' : 'Pin to Quick add'}"><svg><use href="#${pinned ? 'i-pin-on' : 'i-pin'}"/></svg></button></div>`;
  }
  function drawList() {
    if (!loaded) return;
    const q = search.value.trim();
    pane.querySelector('#ptClear').style.display = q ? '' : 'none';
    pane.querySelector('#ptShelf').textContent = q ? 'Search' : shelf === 'All' ? 'All foods' : shelf;
    list._foods = new Map();
    const keep = arr => { arr.forEach(f => list._foods.set(f.id, f)); return arr; };
    if (!q) {
      const all = [...foods.values()];
      if (!all.length) { list.innerHTML = '<div class="fd-empty">Nothing here yet. Search for a food and tap its pin, or make your own with New food.</div>'; return; }
      if (shelf === 'All') {
        list.innerHTML = SHELVES.map(s => { const items = keep(all.filter(f => shelfOf(f) === s).sort(byName));
          return items.length ? `<div class="fd-sec">${esc(s)}</div>` + items.map(f => row(f, true)).join('') : ''; }).join('');
      } else {
        const items = keep(all.filter(f => shelf === 'Pinned' ? isPinned(f) : shelfOf(f) === shelf).sort(byName));
        list.innerHTML = items.length ? items.map(f => row(f, true)).join('') : '<div class="fd-empty">Nothing pinned yet. Tap the pin on a food to put it on Quick add.</div>';
      }
      return;
    }
    const words = q.toLowerCase().split(/\s+/);
    const mine = [...foods.values()].filter(f => { const n = nameOf(f).toLowerCase(); return words.every(w => n.includes(w)); }).sort(byName);
    // a pantry food the database search found by another word ("aubergine" → eggplant) still counts as yours
    const extra = lib ? lib.filter(f => foods.has(f.id) && !mine.some(m => m.id === f.id)).map(f => foods.get(f.id)) : [];
    const yours = keep([...mine, ...extra]), others = keep(lib ? lib.filter(f => !foods.has(f.id)) : []);
    let h = yours.length ? `<div class="fd-sec">In your pantry</div>${yours.map(f => row(f, true)).join('')}` : '';
    if (lib) {
      h += others.length ? `<div class="fd-sec pt-libsec">All foods · ${others.length}</div>${others.map(f => row(f, false)).join('')}`
        : !yours.length ? '<div class="fd-empty">Nothing by that name, in your pantry or in all foods.</div>' : '';
      h += `<button class="qa-more pt-arch" id="ptArch">${libArchive ? 'Leave out old and rare foods' : 'Also search old and rare foods'}</button>`;
    } else {
      if (!yours.length) h += '<div class="fd-empty">Not in your pantry.</div>';
      h += `<button class="qa-more" id="ptAll">${libBusy ? 'Searching all foods…' : 'Search all foods'}</button>`;
    }
    h += `<button class="pt-make" id="ptMake"><svg><use href="#i-plus"/></svg>Make “${esc(q)}” as your own food</button>`;
    list.innerHTML = h;
  }

  search.addEventListener('input', () => { lib = null; libArchive = false; ++libReq; libBusy = false; drawRail(); drawList(); });
  search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchAll(); } });
  pane.querySelector('#ptClear').addEventListener('click', () => { search.value = ''; lib = null; libArchive = false; drawRail(); drawList(); });
  async function searchAll() {
    const q = search.value.trim(), id = ++libReq; if (!q) return;
    libBusy = true; drawList();
    try {
      const rows = await homeDB.rpc('search_foods', { query: q, max_results: 40, include_archive: libArchive });
      if (id !== libReq) return;
      lib = rows; libBusy = false; drawList();
    } catch (e) { if (id === libReq) { libBusy = false; list.insertAdjacentHTML('beforeend', '<div class="fd-err" style="padding:8px">Search isn’t working right now</div>'); } }
  }

  list.addEventListener('click', e => {
    if (e.target.closest('#ptAll')) return searchAll();
    if (e.target.closest('#ptArch')) { libArchive = !libArchive; return searchAll(); }
    if (e.target.closest('#ptMake')) return openForm('new', null, search.value.trim());
    const p = e.target.closest('[data-pin]'); if (p) return togglePin(list._foods.get(p.dataset.pin));
    const r = e.target.closest('[data-id]'); if (r) select(list._foods.get(r.dataset.id));
  });
  list.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.id) select(list._foods.get(e.target.dataset.id)); });

  function select(f) { if (!f) return; sel = f; mode = 'view'; pending = null; drawList(); drawDetail(); }

  // ----- pin: writes is_pinned and nothing else -----
  async function togglePin(f) {
    if (!f) return;
    const next = !isPinned(f), before = overrides[f.id] ? { ...overrides[f.id] } : null;
    overrides[f.id] = { ...(overrides[f.id] || { food_id: f.id, display_name: null, icon: null }), is_pinned: next };
    if (!foods.has(f.id)) foods.set(f.id, f);     // pinning a food from "all foods" puts it in the pantry
    pinErr = null; drawRail(); drawList(); if (sel && sel.id === f.id) drawDetail();
    try { await homeDB.upsert('user_foods', { user_id: homeDB.userId(), food_id: f.id, is_pinned: next }, 'user_id,food_id'); changed(); }
    catch (x) {
      if (before) overrides[f.id] = before; else { delete overrides[f.id]; if (!lastEaten[f.id] && !isOwn(f)) foods.delete(f.id); }
      pinErr = f.id; drawRail(); drawList(); if (sel && sel.id === f.id) drawDetail();
    }
  }

  // ----- right: one food -----
  function numsBox(f) {
    return `<div class="fd-cooktot pt-nums">${NUMS.map(([k, label, u]) => { const v = f[k];
      return `<div><b>${v === null || v === undefined ? '?' : u ? n1(v) + '<small> g</small>' : fmt(v)}</b><span>${label}</span></div>`; }).join('')}</div>`;
  }

  function drawDetail() {
    if (mode === 'new' || mode === 'edit' || mode === 'fork') return drawForm();
    if (mode === 'ask') return drawAsk();
    if (!sel) { detail.innerHTML = '<div class="fd-empty" style="margin:auto;text-align:center">Pick a food to see it here</div>'; return; }
    const f = sel, own = isOwn(f), pinned = isPinned(f), inPantry = foods.has(f.id);
    const where = [shelfOf(f), own ? 'your own food' : '', lastEaten[f.id] ? `last eaten ${shortDate(lastEaten[f.id])}` : '', !inPantry ? 'not in your pantry yet' : ''].filter(Boolean).join(' · ');
    detail.innerHTML = `<div class="fd-rhead"><span class="fd-ico">${esc(iconOf(f))}</span><h2>${esc(nameOf(f))}<small>${esc(where)}</small></h2>
        <button class="fd-pill pt-pinbig${pinned ? ' on' : ''}" id="pdPin"><svg><use href="#${pinned ? 'i-pin-on' : 'i-pin'}"/></svg>${pinned ? 'On Quick add' : 'Pin to Quick add'}</button></div>
      <div class="fd-scroll">
        <div class="fd-sec">Per 100 g</div>${numsBox(f)}
        ${own ? '' : `<div class="fd-sec">Name and icon <span class="pt-hint">just for you</span></div>
          <div class="pt-namerow">${iconBtn(iconOf(f))}<input class="fd-in" id="pdName" value="${esc(nameOf(f))}" placeholder="${esc(f.display_name)}" autocomplete="off"><button class="fd-btn go" id="pdSave" disabled>Save</button></div>
          <div id="pdIcons"></div>
          ${ov(f).display_name ? `<div class="fd-note pt-orig">Called “${esc(f.display_name)}” in the food list. Clear the name to go back to it.</div>` : ''}`}
        <div class="fd-err" id="pdErr"></div>
        <div class="fd-sec">Units</div><div id="pdUnits"><div class="fd-empty">Loading…</div></div>
        <div class="pt-actions">${own
          ? '<button class="fd-btn" id="pdEdit">Edit this food</button><button class="fd-btn del" id="pdDel">Delete</button>'
          : '<button class="fd-btn" id="pdFork">Make your own copy</button><span class="pt-hint">to fix its numbers to the one in your kitchen</span>'}</div>
      </div>`;
    detail.querySelector('#pdPin').onclick = () => togglePin(f);
    if (own) {
      detail.querySelector('#pdEdit').onclick = () => openForm('edit', f);
      wireDelete(f);
    } else {
      detail.querySelector('#pdFork').onclick = () => openForm('fork', f);
      wireRename(f);
    }
    drawUnits(f);
  }

  // icon picker: suggestions for the shelf, "More", and a box for any emoji
  const iconBtn = ic => `<button class="pt-iconbtn" id="pdIcon" aria-label="Change icon">${esc(ic)}</button>`;
  function wireIcons(box, shelfName, get, set) {
    let open = false, more = !ICONS[shelfName()];
    const draw = () => {
      if (!open) { box.innerHTML = ''; return; }
      const set1 = (more || !ICONS[shelfName()] ? COMMON : ICONS[shelfName()]).split(' ');
      box.innerHTML = `<div class="pt-icons">${set1.map(i => `<button data-ic="${i}" class="${i === get() ? 'on' : ''}">${i}</button>`).join('')}</div>
        <div class="pt-icmore">${ICONS[shelfName()] ? `<button class="fd-chip" data-more>${more ? 'Fewer' : 'More'}</button>` : ''}<input class="fd-in" data-type placeholder="Or type any emoji" autocomplete="off"></div>`;
    };
    box.parentElement.querySelector('#pdIcon').onclick = e => { e.preventDefault(); open = !open; draw(); };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-ic]'); if (b) { set(b.dataset.ic); open = false; draw(); return; }
      if (e.target.closest('[data-more]')) { more = !more; draw(); }
    });
    box.addEventListener('input', e => { if (e.target.dataset.type !== undefined) { const v = oneIcon(e.target.value); e.target.value = v; if (v) set(v); } });
  }

  // rename a shared food for yourself: only what changed is sent; empty or the shared name = back to shared
  function wireRename(f) {
    const name = detail.querySelector('#pdName'), save = detail.querySelector('#pdSave'), err = detail.querySelector('#pdErr');
    let icon = iconOf(f);
    const startName = nameOf(f), startIcon = iconOf(f);
    const check = () => { save.disabled = name.value.trim() === startName && icon === startIcon; };
    name.addEventListener('input', check);
    name.addEventListener('keydown', e => { if (e.key === 'Enter' && !save.disabled) save.click(); });
    wireIcons(detail.querySelector('#pdIcons'), () => shelfOf(f), () => icon, v => { icon = v; detail.querySelector('#pdIcon').textContent = v; check(); });
    save.onclick = async () => {
      const nn = name.value.trim(), ch = {};
      if (nn !== startName) ch.display_name = !nn || nn === f.display_name ? null : nn;
      if (icon !== startIcon) ch.icon = icon === f.icon ? null : icon;
      if (!Object.keys(ch).length) return;
      save.disabled = true; err.textContent = '';
      try {
        await homeDB.upsert('user_foods', { user_id: homeDB.userId(), food_id: f.id, ...ch }, 'user_id,food_id');
        overrides[f.id] = { ...(overrides[f.id] || { food_id: f.id, is_pinned: false, display_name: null, icon: null }), ...ch };
        if (!foods.has(f.id)) foods.set(f.id, f);
        try { await renameInHistory(f.id, nameOf(f), iconOf(f)); } catch (x) { err.textContent = 'Renamed, but the meals already logged still say the old name.'; }
        drawRail(); drawList(); if (!err.textContent) drawDetail(); changed(); app.reloadDay();
      } catch (x) { err.textContent = failMsg(x); save.disabled = false; }
    };
  }

  // a new name or icon goes onto everything already logged or cooked with this food (words only)
  async function renameInHistory(foodId, name, icon) {
    await homeDB.patch(`log_entries?food_id=eq.${foodId}`, { display_name: name, icon });
    await homeDB.patch(`cook_ingredients?food_id=eq.${foodId}`, { food_display_name: name, food_icon: icon });
  }

  // delete your own food: two taps; refused by the database if it was ever eaten or cooked with
  function wireDelete(f) {
    const b = detail.querySelector('#pdDel'), err = detail.querySelector('#pdErr');
    let armed = false;
    b.onclick = async () => {
      if (!armed) { armed = true; b.textContent = 'Tap again to delete'; setTimeout(() => { if (armed && b.isConnected) { armed = false; b.textContent = 'Delete'; } }, 4000); return; }
      b.disabled = true; err.textContent = '';
      try {
        await homeDB.del(`foods?id=eq.${f.id}`);
        foods.delete(f.id); delete overrides[f.id]; sel = null; drawRail(); drawList(); drawDetail(); changed();
      } catch (x) {
        err.textContent = /foreign key|violates|23503/i.test(x.message) ? 'This food has been eaten or used in a recipe, so it can’t be deleted.' : failMsg(x);
        armed = false; b.disabled = false; b.textContent = 'Delete';
      }
    };
  }

  // ----- units -----
  async function drawUnits(f) {
    const box = detail.querySelector('#pdUnits'); if (!box) return;
    let rows;
    try { rows = (await homeDB.get(`food_units?select=id,unit_name,grams,is_default,owner_id&food_id=eq.${f.id}&order=unit_name.asc`)).map(u => ({ ...u, grams: +u.grams })); }
    catch (e) { box.innerHTML = '<div class="fd-empty">Couldn’t load the units</div>'; return; }
    if (!sel || sel.id !== f.id || !box.isConnected) return;
    const { units, defaultUnit } = U.resolveUnits(rows);
    const extra = U.builtInUnits(f.category, f.display_name).filter(b => !units.some(u => u.unit_name === b.unit_name)).map(b => b.unit_name);
    box.innerHTML = (units.length ? units.map(u => {
      const mine = u.owner_id !== null, def = defaultUnit && defaultUnit.id === u.id;
      return `<div class="pt-unit" data-u="${u.id}"><span class="pt-u1">1 ${esc(u.unit_name)} =</span>
        ${mine ? `<input class="fd-in" inputmode="decimal" value="${n1(u.grams)}" data-g>` : `<b class="pt-ug">${n1(u.grams)}</b>`}<span class="pt-ugl">g</span>
        ${mine ? `<button class="fd-chip${def ? ' on' : ''}" data-def>${def ? 'Opens on this' : 'Open on this'}</button><button class="pt-x" data-x aria-label="Remove">✕</button>` : def ? '<span class="pt-hint">opens on this</span>' : ''}</div>`;
    }).join('') : '<div class="fd-empty" style="padding:6px 8px">No units yet. Add one, like 1 tbsp = 15 g.</div>')
      + (extra.length ? `<div class="pt-hint" style="padding:4px 8px 2px">Always offered too: ${esc(extra.join(', '))}</div>` : '')
      + `<div class="pt-unit pt-add"><span class="pt-u1">1</span><input class="fd-in" id="unName" placeholder="tbsp, slice, pot…" autocomplete="off"><span class="pt-u1">=</span>
         <input class="fd-in" id="unG" inputmode="decimal" placeholder="0"><span class="pt-ugl">g</span><button class="fd-btn go" id="unAdd" disabled>Add</button></div>
         <div class="fd-err" id="unErr"></div>`;
    const err = box.querySelector('#unErr'), nm = box.querySelector('#unName'), g = box.querySelector('#unG'), add = box.querySelector('#unAdd');
    const num = el => { const n = parseFloat(el.value.replace(',', '.')); return n > 0 && n < 100000 ? Math.round(n * 10) / 10 : null; };
    const check = () => { add.disabled = !nm.value.trim() || num(g) === null; };
    nm.addEventListener('input', check);
    g.addEventListener('input', () => { g.value = g.value.replace(',', '.').replace(/[^0-9.]/g, ''); check(); });
    [nm, g].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter' && !add.disabled) add.click(); }));
    const run = async (fn, busyEl) => { err.textContent = ''; if (busyEl) busyEl.disabled = true;
      try { await fn(); drawUnits(f); } catch (x) { err.textContent = failMsg(x); if (busyEl) busyEl.disabled = false; } };
    add.onclick = () => {
      const name = nm.value.trim().toLowerCase();
      if (rows.some(u => u.owner_id !== null && u.unit_name.toLowerCase() === name)) { err.textContent = `This food already has “${name}”. Change its number instead.`; return; }
      run(() => homeDB.insert('food_units', { owner_id: homeDB.userId(), food_id: f.id, unit_name: name, grams: num(g), is_default: false }), add);
    };
    box.querySelectorAll('.pt-unit[data-u]').forEach(r => {
      const u = rows.find(x => x.id === r.dataset.u), inp = r.querySelector('[data-g]');
      if (inp) {
        const save = () => { const v = num(inp); if (v === null) { inp.value = n1(u.grams); return; } if (v !== u.grams) run(() => homeDB.patch(`food_units?id=eq.${u.id}`, { grams: v })); };
        inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); });
        inp.addEventListener('change', save);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
      }
      const x = r.querySelector('[data-x]'); if (x) x.onclick = () => run(() => homeDB.del(`food_units?id=eq.${u.id}`), x);
      const d = r.querySelector('[data-def]');
      // one personal default per food: clear the old one first, then set the new (tap again to clear)
      if (d) d.onclick = () => run(async () => {
        const wasOn = d.classList.contains('on');
        await homeDB.patch(`food_units?food_id=eq.${f.id}&owner_id=eq.${homeDB.userId()}&is_default=eq.true`, { is_default: false });
        if (!wasOn) await homeDB.patch(`food_units?id=eq.${u.id}`, { is_default: true });
      }, d);
    });
  }

  // ----- the full form: a new food, editing your own, or copying a shared one -----
  let form = null;   // { kind, food, name, icon, shelf, vals:{k:string} }
  function openForm(kind, food, name) {
    const base = food;
    form = { kind, food, name: kind === 'new' ? name || '' : nameOf(food), icon: kind === 'new' ? '🍽️' : iconOf(food),
      shelf: kind === 'new' ? (shelf !== 'All' && shelf !== 'Pinned' ? shelf : 'Other') : shelfOf(food),
      vals: Object.fromEntries(NUMS.map(([k]) => [k, base && base[k] !== null && base[k] !== undefined ? n1(base[k]) : ''])) };
    mode = kind; drawDetail();
  }
  function drawForm() {
    const F = form, title = F.kind === 'new' ? 'New food' : F.kind === 'fork' ? 'Your own copy' : 'Edit food';
    const sub = F.kind === 'fork' ? `Copied from “${esc(nameOf(F.food))}”. Fix the numbers to match the label.` : 'Numbers per 100 g. Leave a box empty if the label doesn’t say.';
    detail.innerHTML = `<div class="fd-rhead"><h2>${title}<small>${sub}</small></h2></div>
      <div class="fd-scroll">
        <div class="pt-namerow">${iconBtn(F.icon)}<input class="fd-in" id="pfName" value="${esc(F.name)}" placeholder="Name" autocomplete="off"></div>
        <div id="pdIcons"></div>
        <div class="fd-sec">Shelf</div><div class="fd-chips" id="pfShelf">${SHELVES.map(s => `<button class="fd-chip${s === F.shelf ? ' on' : ''}" data-sh="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <div class="fd-sec">Per 100 g</div>
        <div class="fd-five">${NUMS.map(([k, label, u]) => `<label>${label}${u ? ' (g)' : ''}${k === 'kcal_per_100g' ? '' : ''}<input class="fd-in" data-k="${k}" inputmode="decimal" value="${esc(F.vals[k])}" placeholder="${k === 'kcal_per_100g' ? 'needed' : '?'}"></label>`).join('')}</div>
        <div class="fd-err" id="pfErr"></div>
        <div class="pt-actions"><button class="fd-btn go" id="pfSave">${F.kind === 'edit' ? 'Save' : 'Add to pantry'}</button><button class="fd-btn" id="pfCancel">Cancel</button>
          ${F.kind === 'edit' ? '<button class="fd-btn del" id="pdDel" style="margin-left:auto">Delete</button>' : ''}</div>
      </div>`;
    const S = detail, name = S.querySelector('#pfName'), save = S.querySelector('#pfSave'), err = S.querySelector('#pfErr');
    name.addEventListener('input', () => { F.name = name.value; });
    wireIcons(S.querySelector('#pdIcons'), () => F.shelf, () => F.icon, v => { F.icon = v; S.querySelector('#pdIcon').textContent = v; });
    S.querySelector('#pfShelf').addEventListener('click', e => { const b = e.target.closest('[data-sh]'); if (!b) return; F.shelf = b.dataset.sh;
      S.querySelectorAll('#pfShelf .fd-chip').forEach(c => c.classList.toggle('on', c === b)); });
    S.querySelectorAll('[data-k]').forEach(inp => inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); F.vals[inp.dataset.k] = inp.value; }));
    S.querySelector('#pfCancel').onclick = () => { mode = 'view'; form = null; drawDetail(); };
    if (F.kind === 'edit') wireDelete(F.food);
    save.onclick = () => saveForm(save, err);
    if (F.kind === 'new') setTimeout(() => (F.name ? S.querySelector('[data-k]') : name).focus(), 50);
  }

  async function saveForm(btn, err) {
    const F = form, name = F.name.trim();
    if (!name) { err.textContent = 'The food needs a name.'; return; }
    const per = {};
    for (const [k] of NUMS) {
      const v = F.vals[k].trim();
      if (v === '') { per[k] = null; continue; }
      const n = parseFloat(v);
      if (!(n >= 0) || (k !== 'kcal_per_100g' && n > 100) || n > 900) { err.textContent = 'Each box needs a plain number per 100 g, like 4 or 12.5, or nothing.'; return; }
      per[k] = Math.round(n * 10) / 10;
    }
    if (per.kcal_per_100g === null) { err.textContent = 'kcal per 100 g is the one number that’s needed.'; return; }
    btn.disabled = true; err.textContent = '';
    const uid = homeDB.userId();
    try {
      if (F.kind === 'edit') {
        const f = F.food, ch = {};
        if (name !== f.display_name) ch.display_name = name;
        if (F.icon !== (f.icon || '🍽️')) ch.icon = F.icon;
        if (F.shelf !== shelfOf(f)) ch.category = F.shelf;
        const numChanged = NUMS.some(([k]) => per[k] !== (f[k] === null || f[k] === undefined ? null : Math.round(+f[k] * 10) / 10));
        if (numChanged) Object.assign(ch, per);
        if (Object.keys(ch).length) await homeDB.patch(`foods?id=eq.${f.id}`, ch);
        const nf = { ...f, ...ch }; foods.set(f.id, nf); sel = nf;
        if (ch.display_name || ch.icon) { try { await renameInHistory(f.id, nameOf(nf), iconOf(nf)); } catch (x) { /* names only; numbers below still matter */ } }
        changed(); drawRail(); drawList();
        if (numChanged) {
          const used = await homeDB.get(`log_entries?select=id,grams&food_id=eq.${f.id}`);
          if (used.length) { pending = { food: nf, per, rows: used }; form = null; mode = 'ask'; return drawDetail(); }
        }
        form = null; mode = 'view'; app.reloadDay(); return drawDetail();
      }
      // new food or your own copy: the food, then its pin (a food you can't see is no use)
      let row = { source: 'custom', owner_id: uid, display_name: name, icon: F.icon, category: F.shelf, archived: false, source_name: name, ...per };
      if (F.kind === 'fork') {
        const orig = (await homeDB.get(`foods?select=source_name,state,search_terms&id=eq.${F.food.id}`))[0] || {};
        row = { ...row, forked_from_id: F.food.id, source_name: orig.source_name || F.food.display_name, state: orig.state, search_terms: orig.search_terms };
      }
      const made = (await homeDB.insert('foods', row))[0];
      await homeDB.upsert('user_foods', { user_id: uid, food_id: made.id, is_pinned: true }, 'user_id,food_id');
      overrides[made.id] = { food_id: made.id, display_name: null, icon: null, is_pinned: true };
      // your own copy takes the original's place on Quick add (the original stays in the pantry)
      if (F.kind === 'fork' && isPinned(F.food)) {
        try { await homeDB.upsert('user_foods', { user_id: uid, food_id: F.food.id, is_pinned: false }, 'user_id,food_id'); overrides[F.food.id] = { ...overrides[F.food.id], is_pinned: false }; }
        catch (x) { /* both stay pinned; she can unpin the original herself */ }
      }
      foods.set(made.id, made); sel = made; form = null; mode = 'view';
      search.value = ''; lib = null; shelf = 'All';
      drawRail(); drawList(); drawDetail(); changed();
      const r = list.querySelector(`[data-id="${made.id}"]`); if (r) r.scrollIntoView({ block: 'center' });
    } catch (x) { err.textContent = failMsg(x); btn.disabled = false; }
  }

  // numbers fixed on a food already eaten: fix those meals too? (default yes, like the old app)
  function drawAsk() {
    const P = pending;
    detail.innerHTML = `<div class="fd-rhead"><span class="fd-ico">${esc(iconOf(P.food))}</span><h2>Saved<small>${esc(nameOf(P.food))}</small></h2></div>
      <div class="pt-ask"><p>You’ve logged this food ${P.rows.length === 1 ? 'once' : P.rows.length + ' times'}. Fix ${P.rows.length === 1 ? 'that meal' : 'those meals'} with the new numbers too?</p>
      <p class="pt-hint">Batches already cooked keep the numbers they were cooked with.</p>
      <div class="fd-err" id="paErr"></div>
      <div class="pt-actions"><button class="fd-btn go" id="paYes">Fix ${P.rows.length === 1 ? 'it' : 'them'}</button><button class="fd-btn" id="paNo">Leave as they are</button></div></div>`;
    const done = () => { pending = null; mode = 'view'; app.reloadDay(); drawDetail(); };
    detail.querySelector('#paNo').onclick = done;
    detail.querySelector('#paYes').onclick = async e => {
      const b = e.currentTarget, err = detail.querySelector('#paErr'); b.disabled = true; err.textContent = '';
      const sc = (k, g) => P.per[k] === null ? null : P.per[k] * g / 100;
      try {
        const rows = P.rows.filter(r => +r.grams > 0);
        for (let i = 0; i < rows.length; i += 10) await Promise.all(rows.slice(i, i + 10).map(r => homeDB.patch(`log_entries?id=eq.${r.id}`,
          { kcal: sc('kcal_per_100g', +r.grams), protein_g: sc('protein_per_100g', +r.grams), carbs_g: sc('carbs_per_100g', +r.grams), fat_g: sc('fat_per_100g', +r.grams), fibre_g: sc('fibre_per_100g', +r.grams) })));
        done();
      } catch (x) { err.textContent = failMsg(x) + ' Some meals may still have the old numbers.'; b.disabled = false; }
    };
  }

  pane.querySelector('#ptNew').addEventListener('click', () => openForm('new', null, search.value.trim()));

  // ----- when to load -----
  addEventListener('foodpane', e => { if (e.detail === 'pantry') { if (!loaded) load(); else { drawRail(); drawList(); } } });
  if (window.homeDB) homeDB.onChange(() => { loaded = false; sel = null; mode = 'view'; if (pane.style.display !== 'none') load(); });
  drawDetail();
})();

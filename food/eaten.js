// Food tab: tap something in Eaten to change it or delete it.
// - A food opens the same amount window as Quick add, on what was logged; Save rewrites the row
//   with numbers worked out again from the food.
// - Something from the freezer: change the portions or grams. Its numbers scale with the grams (same
//   share of the batch), and it can't take more than the batch has left plus what this row already took.
//   Deleting it puts it back in the freezer (what's left is worked out from what was eaten).
// - A rough entry: change the name or numbers.
// - A whole cook eaten at once ("Eat it all now"): delete only.
// Delete asks for a second tap. Nothing else changes: same day, same time.
(function () {
  const app = window.foodApp;
  if (!app) return;
  const { esc, fmt, amount } = app;
  const NUTS = [['kcal', 'kcal'], ['protein_g', 'Protein'], ['carbs_g', 'Carbs'], ['fat_g', 'Fat'], ['fibre_g', 'Fibre']];
  const offline = x => navigator.onLine ? x.message : 'No connection. Nothing was saved.';

  const buttons = (save = true) => `<div class="fd-arow"><button class="fd-btn del" id="edDel">Delete</button><span class="fd-sp"></span>${save ? '<button class="fd-btn go" id="amGo">Save</button>' : '<button class="fd-btn" id="edClose">Close</button>'}</div>`;

  async function save(entry, nums, go, err) {
    go.disabled = true; err.textContent = '';
    try { await homeDB.patch(`log_entries?id=eq.${entry.id}`, nums); done(entry); }
    catch (x) { err.textContent = offline(x); go.disabled = false; }
  }
  // a whole cook eaten at once: deleting the meal also undoes the cook, so anything it took
  // from a freezer batch (wrap filling in the wraps) goes back, and the recipe forgets it was made
  function wireDelete(entry) {
    const S = app.sheet, del = S.querySelector('#edDel');
    let armed = false;
    const wholeCook = entry.source_type === 'cook' && entry.grams === null && entry.cook_id;
    del.addEventListener('click', async () => {
      if (!armed) { armed = true; del.textContent = 'Tap again to delete'; setTimeout(() => { armed = false; del.textContent = 'Delete'; }, 3000); return; }
      del.disabled = true;
      try {
        await homeDB.del(`log_entries?id=eq.${entry.id}`);
        if (wholeCook) {
          try { await homeDB.del(`cooks?id=eq.${entry.cook_id}&yield_mode=eq.whole`); } catch (x) { /* the meal is gone; the cook stays */ }
          if (window.foodRecipes) window.foodRecipes.reload();
        }
        done(entry);
      }
      catch (x) { const e = S.querySelector('.fd-err'); if (e) e.textContent = offline(x); del.disabled = false; }
    });
    const c = S.querySelector('#edClose'); if (c) c.addEventListener('click', app.closeSheet);
  }
  function done(entry) {
    app.closeSheet(); app.reloadDay();
    if (entry.source_type === 'cook' && window.foodFreezer) window.foodFreezer.reload();
  }
  // the right window for any logged row (also used by the Days tab)
  function open(entry) {
    if (entry.source_type === 'food' && entry.food_id) return editFood(entry);
    if (entry.source_type === 'cook' && entry.grams !== null) return editCook(entry);
    if (entry.source_type === 'cook') return wholeCook(entry);
    return editRough(entry);
  }
  window.foodEaten = { buttons, save, wireDelete, open };

  document.getElementById('ltList').addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const entry = (app.entries() || [])[+b.dataset.i]; if (entry) open(entry);
  });

  // ---------- a food ----------
  async function editFood(entry) {
    try {
      const [f] = await homeDB.get(`foods?select=${window.foodQuick.FOOD_COLS}&id=eq.${entry.food_id}`);
      if (f) return window.foodQuick.amountSheet(f, entry);
    } catch (x) { /* fall through: edit it like a rough entry */ }
    editRough(entry);
  }

  // ---------- from the freezer ----------
  function editCook(entry) {
    const line = window.foodFreezer && window.foodFreezer.lines().find(l => l.c.id === entry.cook_id);
    const was = +entry.grams, perG = k => entry[k] === null ? null : +entry[k] / was;
    const pw = line && line.pw ? line.pw : entry.unit_name === 'portion' && +entry.unit_amount > 0 ? was / +entry.unit_amount : null;
    const cap = (line ? line.remainingG : 0) + was;
    let portions = entry.unit_name === 'portion' && pw ? +entry.unit_amount : null;
    const opts = pw ? [0.25, 0.5, 1, 1.5, 2].filter(p => p * pw <= cap + 0.5) : [];
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(entry.icon || '🍽️')}</span><h3>${esc(entry.display_name)}<small>${pw ? `${fmt(pw)} g a portion` : 'by weight'}</small></h3></div>
      ${pw ? `<div class="fd-chips" id="ckCh">${opts.map(p => `<button class="fd-chip" data-p="${p}">${p === 1 ? '1 portion' : amount(p)}</button>`).join('')}<button class="fd-chip" data-p="">grams</button></div>` : ''}
      <div class="fd-amt"><input class="fd-in" id="ckIn" inputmode="decimal"><span>g</span></div>
      <div class="fd-preview" id="ckPrev"></div><div class="fd-err" id="ckErr"></div>${buttons()}`);
    const S = app.sheet, inp = S.querySelector('#ckIn');
    const grams = () => portions !== null ? portions * pw : (parseFloat(inp.value) > 0 ? parseFloat(inp.value) : null);
    function paint() {
      S.querySelectorAll('#ckCh [data-p]').forEach(c => c.classList.toggle('on', c.dataset.p === '' ? portions === null : +c.dataset.p === portions));
      if (portions !== null) inp.value = String(Math.round(portions * pw));
      const g = grams(), over = g !== null && g > cap + 0.5;
      S.querySelector('#ckPrev').innerHTML = NUTS.map(([k, label], i) => { const p = perG(k); const v = g === null ? '–' : p === null ? '?' : i ? Math.round(p * g * 10) / 10 : fmt(p * g);
        return `<div><b>${v}${i && g !== null && p !== null ? '<small> g</small>' : ''}</b><span>${label}</span></div>`; }).join('');
      S.querySelector('#ckErr').textContent = over ? `Only ${fmt(cap)} g of this batch is left to eat.` : '';
      S.querySelector('#amGo').disabled = g === null || over;
    }
    inp.value = String(Math.round(was));
    S.addEventListener('click', ev => { const c = ev.target.closest('#ckCh [data-p]'); if (!c) return; portions = c.dataset.p === '' ? null : +c.dataset.p; paint(); if (portions === null) inp.select(); });
    inp.addEventListener('input', () => { inp.value = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); portions = null; paint(); });
    S.querySelector('#amGo').addEventListener('click', () => {
      const g = grams(); if (g === null) return;
      const nums = { grams: Math.round(g * 10) / 10, unit_name: portions !== null ? 'portion' : null, unit_amount: portions };
      NUTS.forEach(([k]) => { const p = perG(k); nums[k] = p === null ? null : p * g; });
      save(entry, nums, S.querySelector('#amGo'), S.querySelector('#ckErr'));
    });
    wireDelete(entry); paint();
  }

  // ---------- a whole cook eaten at once ----------
  function wholeCook(entry) {
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(entry.icon || '🍽️')}</span><h3>${esc(entry.display_name)}<small>The whole batch, eaten at once. Deleting it also undoes the cook.</small></h3></div>
      <div class="fd-preview">${NUTS.map(([k, label], i) => `<div><b>${entry[k] === null ? '?' : i ? Math.round(+entry[k] * 10) / 10 + '<small> g</small>' : fmt(entry[k])}</b><span>${label}</span></div>`).join('')}</div>
      <div class="fd-err"></div>${buttons(false)}`);
    wireDelete(entry);
  }

  // ---------- a rough entry ----------
  function editRough(entry) {
    app.openSheet(`<div class="fd-shead"><span class="fd-ico">${esc(entry.icon || '🍽️')}</span><h3>Rough entry</h3></div>
      <input class="fd-in" id="rgName" autocomplete="off" value="${esc(entry.display_name)}">
      <div class="fd-five">${NUTS.map(([k, label]) => `<label>${label}<input class="fd-in" data-k="${k}" inputmode="decimal" value="${entry[k] === null ? '' : Math.round(+entry[k] * 10) / 10}"></label>`).join('')}</div>
      <div class="fd-err" id="rgErr"></div>${buttons()}`);
    const S = app.sheet, go = S.querySelector('#amGo'), name = S.querySelector('#rgName');
    const val = k => { const v = S.querySelector(`[data-k="${k}"]`).value.replace(',', '.').trim(); const n = parseFloat(v); return v === '' || !(n >= 0) ? null : n; };
    const check = () => { go.disabled = val('kcal') === null; };
    S.addEventListener('input', ev => { if (ev.target.dataset.k) ev.target.value = ev.target.value.replace(',', '.').replace(/[^0-9.]/g, ''); check(); });
    go.addEventListener('click', () => {
      const nums = { display_name: name.value.trim() || 'Rough entry' }; NUTS.forEach(([k]) => { nums[k] = val(k); });
      save(entry, nums, go, S.querySelector('#rgErr'));
    });
    wireDelete(entry); check();
  }
})();

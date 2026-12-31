// Sample data for while the app isn't signed in (design time). It answers the same requests the
// real database does, so every card and window works: add food, eat from the freezer, cook, log
// a weight. Nothing is saved: it lives in this page and resets when the page reloads.
// Once Lynn signs in, db.js stops using this and talks to the real database instead.
(function () {
  const day = n => { const d = new Date(Date.now() - 4 * 3600000 - n * 864e5); return d.toLocaleDateString('en-CA'); };
  const id = (() => { let n = 0; return p => `${p}-${++n}`; })();
  const F = (name, icon, cat, k, p, c, f, fi) => ({ id: id('food'), display_name: name, icon, category: cat, kcal_per_100g: k, protein_per_100g: p, carbs_per_100g: c, fat_per_100g: f, fibre_per_100g: fi, owner_id: null, archived: false });

  const foods = [
    F('Boiled egg', '🥚', 'Dairy and Egg Products', 155, 12.6, 1.1, 10.6, 0), F('Arabic bread', '🍞', 'Bread & wraps', 275, 9, 55, 1.2, 2.4),
    F('Labneh', '🫒', 'Dairy and Egg Products', 157, 6, 4, 13, 0), F('Cucumber', '🥒', 'Vegetables and Vegetable Products', 15, 0.7, 3.6, 0.1, 0.5),
    F('Banana', '🍌', 'Fruits and Fruit Juices', 89, 1.1, 23, 0.3, 2.6), F('Greek yoghurt', '🥛', 'Dairy and Egg Products', 97, 9, 4, 5, 0),
    F('Halloumi', '🧀', 'Dairy and Egg Products', 321, 21, 2, 25, 0), F('Peanut butter', '🥜', 'Nut and Seed Products', 588, 25, 20, 50, 6),
    F('Oat milk', '☕', 'Beverages', 46, 1, 6.6, 1.5, 0.8), F('Apple', '🍎', 'Fruits and Fruit Juices', 52, 0.3, 14, 0.2, 2.4),
    F('Avocado', '🥑', 'Fruits and Fruit Juices', 160, 2, 8.5, 14.7, 6.7), F('Dark chocolate', '🍫', 'Sweets', 598, 7.8, 46, 43, 11),
    F('Chicken breast', '🍗', 'Poultry Products', 165, 31, 0, 3.6, 0), F('White rice, cooked', '🍚', 'Cereal Grains and Pasta', 130, 2.7, 28, 0.3, 0.4),
    F('Olive oil', '🫒', 'Fats and Oils', 884, 0, 0, 100, null), F('Tortilla wrap', '🫓', 'Bread & wraps', 300, 8, 50, 7, 3),
    F('Beef mince, 5% fat', '🥩', 'Beef Products', 137, 21, 0, 5, 0), F('Onion', '🧅', 'Vegetables and Vegetable Products', 40, 1.1, 9, 0.1, 1.7),
    F('Chopped tomatoes', '🍅', 'Vegetables and Vegetable Products', 21, 1.2, 3.5, 0.2, 1), F('Red lentils', '🫘', 'Legumes and Legume Products', 116, 9, 20, 0.4, 8),
    F('Cheddar', '🧀', 'Dairy and Egg Products', 403, 25, 1.3, 33, 0), F('Butter', '🧈', 'Fats and Oils', 717, 0.9, 0.1, 81, 0),
    { ...F('Mum’s labneh balls', '🫒', 'Eggs & dairy', 220, 8, 3, 19, null), owner_id: 'demo' },
  ];
  const fd = n => foods.find(f => f.display_name === n);
  const unit = (n, u, g, def) => ({ id: id('unit'), food_id: fd(n).id, unit_name: u, grams: g, is_default: !!def, owner_id: null });
  const food_units = [unit('Boiled egg', 'egg', 50, 1), unit('Arabic bread', 'loaf', 80), { ...unit('Labneh', 'tbsp', 30), owner_id: 'demo' }, unit('Banana', 'medium', 118, 1),
    unit('Apple', 'medium', 180, 1), unit('Avocado', 'half', 75), unit('Peanut butter', 'tbsp', 16), unit('Dark chocolate', 'square', 10),
    unit('Halloumi', 'slice', 30), unit('Tortilla wrap', 'wrap', 62, 1), unit('Greek yoghurt', 'pot', 170)];
  const user_foods = foods.slice(0, 12).map(f => ({ id: id('uf'), user_id: 'demo', food_id: f.id, display_name: null, icon: null, is_pinned: true }));

  const settings = [{ user_id: 'demo', target_kcal_min: 1510, target_kcal_max: 1590, target_kcal_workout_min: 1710, target_kcal_workout_max: 1790,
    target_protein_g_min: 90, target_protein_g_max: 120, target_protein_g_workout_min: 100, target_protein_g_workout_max: 130,
    target_carbs_g_min: 150, target_carbs_g_max: 200, target_carbs_g_workout_min: 170, target_carbs_g_workout_max: 220,
    target_fat_g_min: 45, target_fat_g_max: 65, target_fat_g_workout_min: 45, target_fat_g_workout_max: 65,
    target_fibre_g_min: 25, target_fibre_g_max: 35, target_fibre_g_workout_min: 25, target_fibre_g_workout_max: 35,
    base_kcal_min: 180, base_kcal_max: 320, protein_g_min: 25, protein_g_max: 50 }];

  // recipes + their ingredients (last amounts)
  const R = (name, icon, prefix, type, method) => ({ id: id('rec'), name, icon, accent_color: null, code_prefix: prefix, dish_type: type, method, archived: false, owner_id: 'demo' });
  const recipes = [R('Chicken & rice', '🍛', 'CR', 'mixed', '1. Rice on, 12 min.\n\n2. Season and roast the chicken, 25 min at 200°.\n\n3. Weigh the pot before portioning.'),
    R('Bolognese', '🍝', 'BO', 'mixed', '1. Soften the onion in the oil, 10 min.\n\n2. Brown the mince in two batches.\n\n3. Tomatoes in, simmer 45 min with the lid half on.'),
    R('Lentil soup', '🍲', 'LS', 'mixed', null), R('Beef wrap filling', '🫙', 'BF', 'protein', null), R('Chicken wraps', '🌯', 'CW', 'mixed', null),
    R('Omelette', '🍳', 'OM', 'protein', null)];
  const rc = n => recipes.find(r => r.name === n);
  const ING = [];
  const ing = (rn, food, g, src) => ING.push({ id: id('ri'), recipe_id: rc(rn).id, food_id: food ? fd(food).id : null, source_recipe_id: src ? rc(src).id : null,
    last_grams: g, group_name: null, group_color: null, sort_order: ING.filter(x => x.recipe_id === rc(rn).id).length });
  ing('Chicken & rice', 'Chicken breast', 1200); ing('Chicken & rice', 'White rice, cooked', 1400); ing('Chicken & rice', 'Olive oil', 20);
  ing('Bolognese', 'Beef mince, 5% fat', 1000); ing('Bolognese', 'Chopped tomatoes', 800); ing('Bolognese', 'Onion', 300); ing('Bolognese', 'Olive oil', 15); ing('Bolognese', 'Cheddar', 0);
  ing('Lentil soup', 'Red lentils', 500); ing('Lentil soup', 'Onion', 200); ing('Lentil soup', 'Olive oil', 20);
  ing('Beef wrap filling', 'Beef mince, 5% fat', 800); ing('Beef wrap filling', 'Onion', 200);
  ing('Chicken wraps', 'Tortilla wrap', 372); ing('Chicken wraps', null, 450, 'Beef wrap filling'); ing('Chicken wraps', 'Cheddar', 30);
  ing('Omelette', 'Boiled egg', 150); ing('Omelette', 'Butter', 5);

  // freezer batches: [recipe, code, days ago, portions made, left, kcal/portion, protein/portion, grams/portion]
  const cooks = [], cook_adjustments = [], log_entries = [], cook_ingredients = [];
  [['Chicken & rice', 'CR-004', 35, 6, 4.5, 540, 46, 410], ['Bolognese', 'BO-007', 12, 20, 14, 390, 38, 380], ['Lentil soup', 'LS-002', 63, 6, 2, 210, 13, 350],
   ['Chicken wraps', 'CW-003', 4, 8, 6, 420, 35, 230]].forEach(([rn, code, ago, made, left, k, p, pw]) => {
    const c = { id: id('cook'), recipe_id: rc(rn).id, code, name: null, cooked_at: day(ago), created_at: day(ago), yield_mode: 'weighed', total_weight_g: pw * made, portions_made: made,
      total_kcal: k * made, total_protein_g: p * made, total_carbs_g: k * made * 0.11, total_fat_g: k * made * 0.03, total_fibre_g: made * 3, status: 'active', owner_id: 'demo' };
    cooks.push(c);
    if (made - left > 0) cook_adjustments.push({ id: id('adj'), cook_id: c.id, grams: (made - left) * pw, reason: 'reconcile' });
  });
  cooks.push({ id: id('cook'), recipe_id: rc('Beef wrap filling').id, code: 'BF-002', name: null, cooked_at: day(3), created_at: day(3), yield_mode: 'bulk', total_weight_g: 900,
    portions_made: null, total_kcal: 1665, total_protein_g: 198, total_carbs_g: 20, total_fat_g: 80, total_fibre_g: 5, status: 'active', owner_id: 'demo' });
  cook_adjustments.push({ id: id('adj'), cook_id: cooks[4].id, grams: 260, reason: 'reconcile' });

  // today's meals
  const E = (name, icon, food, unitName, amt, g, k, p, c, f, fi, extra = {}) => log_entries.push({ id: id('log'), owner_id: 'demo', log_date: day(0), logged_at: new Date(Date.now() - (6 - log_entries.length) * 3600e3).toISOString(),
    source_type: 'food', food_id: food ? fd(food).id : null, cook_id: null, display_name: name, icon, grams: g, unit_name: unitName, unit_amount: amt,
    kcal: k, protein_g: p, carbs_g: c, fat_g: f, fibre_g: fi, is_estimate: false, note: null, ...extra });
  E('Boiled egg', '🥚', 'Boiled egg', 'egg', 3, 150, 233, 19, 2, 16, 0);
  E('Arabic bread', '🍞', 'Arabic bread', 'loaf', 0.5, 40, 110, 3.6, 22, 0.5, 1);
  E('Labneh', '🫒', 'Labneh', 'tbsp', 2, 60, 94, 3.6, 2.4, 7.8, 0);
  E('Fattoush, out', '🥗', null, null, null, null, 263, null, null, null, null, { source_type: 'freeform', is_estimate: true });

  // past days, about five weeks: some under, some in the band, a few over, one with an unknown, some days not logged
  const P = (ago, name, icon, food, g, k, p, c, f, fi, extra = {}) => log_entries.push({ id: id('log'), owner_id: 'demo', log_date: day(ago),
    logged_at: new Date(Date.now() - ago * 864e5).toISOString(), source_type: food ? 'food' : 'freeform', food_id: food ? fd(food).id : null, cook_id: null,
    display_name: name, icon, grams: g, unit_name: null, unit_amount: null, kcal: k, protein_g: p, carbs_g: c, fat_g: f, fibre_g: fi, is_estimate: !food, note: null, ...extra });
  for (let ago = 1; ago <= 38; ago++) {
    if (ago % 9 === 4 || ago % 11 === 7) continue;              // nothing logged that day
    const s = [0.86, 1.0, 1.02, 0.97, 1.16, 0.92, 1.01][ago % 7]; // how big the day was
    P(ago, 'Greek yoghurt', '🥛', 'Greek yoghurt', 200 * s, 194 * s, 18 * s, 8 * s, 10 * s, 0);
    P(ago, 'Banana', '🍌', 'Banana', 118, 105, 1.3, 27, 0.4, 3.1);
    P(ago, 'Chicken breast', '🍗', 'Chicken breast', 180 * s, 297 * s, 56 * s, 0, 6.5 * s, 0);
    P(ago, 'White rice, cooked', '🍚', 'White rice, cooked', 200 * s, 260 * s, 5.4 * s, 56 * s, 0.6 * s, 0.8);
    P(ago, 'Arabic bread', '🍞', 'Arabic bread', 80, 220, 7.2, 44, 1, 1.9);
    P(ago, 'Halloumi', '🧀', 'Halloumi', 60 * s, 193 * s, 12.6 * s, 1.2, 15 * s, 0);
    P(ago, 'Avocado', '🥑', 'Avocado', 75, 120, 1.5, 6.4, 11, 5);
    P(ago, 'Olive oil', '🫒', 'Olive oil', 17, 150, 0, 0, 17, null);
    // a couple of different plants a day, so Analytics → 30 plants has something to count
    [['Cucumber', 100], ['Apple', 90], ['Onion', 40], ['Chopped tomatoes', 80], ['Red lentils', 40], ['Peanut butter', 10]]
      .filter((_, i) => (i + ago) % 3 === 0).forEach(([n, g]) => { const f = fd(n), x = g / 100;
        P(ago, n, f.icon, n, g, f.kcal_per_100g * x, f.protein_per_100g * x, f.carbs_per_100g * x, f.fat_per_100g * x, f.fibre_per_100g * x); });
    if (ago % 7 === 4) P(ago, 'Dark chocolate', '🍫', 'Dark chocolate', 40, 239, 3.1, 18, 17, 4.4);
    if (ago === 6) P(ago, 'Manousheh, out', '🫓', null, null, 330, null, null, null, null);
  }

  // weigh-ins, most mornings over four weeks
  const weigh_ins = [70.4, 70.1, 70.3, 70.0, 69.9, 70.2, 69.8, 69.9, 69.7, 69.9, 69.6, 69.8, 69.5, 69.6, 69.4, 69.7, 69.3, 69.5, 69.2, 69.4, 69.1, 69.3, 69.0, 69.2, 69.1, 68.9, 69.2]
    .map((kg, i, a) => ({ user_id: 'demo', log_date: day(a.length - i), kg })).filter((_, i) => i % 5 !== 3);

  const T = { foods, food_units, user_foods, settings, recipes, recipe_ingredients: ING, cooks, cook_adjustments, cook_ingredients, log_entries, weigh_ins, home_state: [] };

  // ---- a tiny stand-in for the database's request format ----
  const val = v => v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v;
  function match(row, key, expr) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) return true;
    const neg = expr.startsWith('not.'), e = neg ? expr.slice(4) : expr;
    const op = e.slice(0, e.indexOf('.')), arg = decodeURIComponent(e.slice(e.indexOf('.') + 1)), v = row[key];
    let ok;
    if (op === 'eq') ok = String(v) === arg || v === val(arg);
    else if (op === 'is') ok = v === val(arg) || (arg === 'null' && v === undefined);
    else if (op === 'in') ok = arg.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(v));
    else if (op === 'gte') ok = String(v) >= arg;
    else if (op === 'lte') ok = String(v) <= arg;
    else if (op === 'like') ok = new RegExp('^' + arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(String(v));
    else ok = true;
    return neg ? !ok : ok;
  }
  function parse(path) {
    const [table, qs = ''] = path.split('?');
    const params = qs ? qs.split('&').map(p => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]) : [];
    return { table, params };
  }
  function embed(table, row) {
    if (table === 'cooks') { const r = recipes.find(x => x.id === row.recipe_id); return { ...row, recipes: r ? { name: r.name, icon: r.icon, accent_color: r.accent_color } : null }; }
    if (table === 'recipe_ingredients') { const s = recipes.find(x => x.id === row.source_recipe_id);
      return { ...row, foods: foods.find(f => f.id === row.food_id) || null, source: s ? { name: s.name, icon: s.icon } : null }; }
    return { ...row };
  }
  const copy = x => JSON.parse(JSON.stringify(x));

  window.homeDemo = {
    async handle(method, path, body, prefer) {
      if (path.startsWith('rpc/search_foods')) { const q = String(body.query || '').toLowerCase();
        return copy(foods.filter(f => f.display_name.toLowerCase().includes(q)).slice(0, body.max_results || 30)); }
      const { table, params } = parse(path); const rows = T[table];
      if (!rows) return [];
      const filters = params.filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k));
      const hits = rows.filter(r => filters.every(([k, e]) => match(r, k, e)));
      if (method === 'GET') {
        let out = hits.map(r => embed(table, r));
        const order = (params.find(([k]) => k === 'order') || [])[1];
        if (order) { const [col, dir] = order.split(',')[0].split('.'); out.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (dir === 'desc' ? -1 : 1)); }
        const limit = (params.find(([k]) => k === 'limit') || [])[1];
        const offset = +((params.find(([k]) => k === 'offset') || [])[1] || 0);
        return copy(limit ? out.slice(offset, offset + +limit) : out.slice(offset));
      }
      if (method === 'POST') {
        const list = (Array.isArray(body) ? body : [body]).map(r => ({ id: r.id || id(table), created_at: new Date().toISOString(), ...r }));
        const conflict = (params.find(([k]) => k === 'on_conflict') || [])[1];
        list.forEach(r => {
          if (conflict) { const keys = conflict.split(','); const i = rows.findIndex(x => keys.every(k => String(x[k]) === String(r[k]))); if (i >= 0) { rows[i] = { ...rows[i], ...r }; return; } }
          rows.push(r);
        });
        return copy(list.map(r => embed(table, r)));
      }
      if (method === 'PATCH') { hits.forEach(r => Object.assign(r, body)); return null; }
      // like the real database: a food that was ever eaten or cooked with can't be deleted
      if (method === 'DELETE' && table === 'foods' && hits.some(f => T.log_entries.some(e => e.food_id === f.id) || ING.some(i => i.food_id === f.id) || cook_ingredients.some(i => i.food_id === f.id)))
        throw new Error('update or delete on table "foods" violates foreign key constraint');
      if (method === 'DELETE' && table === 'recipes' && hits.some(r => cooks.some(c => c.recipe_id === r.id) || ING.some(i => i.source_recipe_id === r.id)))
        throw Object.assign(new Error('update or delete on table "recipes" violates foreign key constraint'), { code: '23503' });
      if (method === 'DELETE' && table === 'recipes') hits.forEach(r => { for (let k = ING.length - 1; k >= 0; k--) if (ING[k].recipe_id === r.id) ING.splice(k, 1); });
      // like the real database: a cook with meals on it can't go; its ingredient and correction rows go with it
      if (method === 'DELETE' && table === 'cooks' && hits.some(c => T.log_entries.some(e => e.cook_id === c.id)))
        throw Object.assign(new Error('update or delete on table "cooks" violates foreign key constraint'), { code: '23503' });
      if (method === 'DELETE' && table === 'cooks') hits.forEach(c => [cook_ingredients, cook_adjustments].forEach(t => { for (let k = t.length - 1; k >= 0; k--) if (t[k].cook_id === c.id) t.splice(k, 1); }));
      if (method === 'DELETE') { hits.forEach(r => rows.splice(rows.indexOf(r), 1)); return null; }
      return null;
    },
  };
})();

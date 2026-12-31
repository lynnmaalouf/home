// Food units: the same rules as the old calorie tracker (unit-list.ts, opening-unit.ts,
// tier2-units.ts, liquid-units.ts, food-groups.ts), carried over unchanged.
// - A food's units are its own saved ones plus a few built-in ones (pinch, knob, ml, glass...).
// - When two units share a name, Lynn's own wins over the shared one.
// - The unit a food opens on: the one she used last time, else her default, else the shared
//   default, else the single food-specific unit if there is exactly one, else grams.
(function () {
  const GROUP_BY_CATEGORY = {
    'Fruits and Fruit Juices': 'Fruit', 'Vegetables and Vegetable Products': 'Vegetables',
    'Beef Products': 'Meat', 'Pork Products': 'Meat', 'Poultry Products': 'Meat', 'Lamb, Veal, and Game Products': 'Meat',
    'Sausages and Luncheon Meats': 'Meat', 'Finfish and Shellfish Products': 'Fish & seafood', 'Dairy and Egg Products': 'Eggs & dairy',
    'Cereal Grains and Pasta': 'Grains & pasta', 'Breakfast Cereals': 'Grains & pasta', 'Baked Products': 'Grains & pasta',
    'Legumes and Legume Products': 'Beans & pulses', 'Nut and Seed Products': 'Nuts & seeds', 'Fats and Oils': 'Oils & fats',
    'Spices and Herbs': 'Herbs & spices', 'Soups, Sauces, and Gravies': 'Sauces & condiments', 'Baked Products, bread': 'Bread & wraps',
    'Sweets': 'Sweet things', 'Snacks': 'Sweet things', 'Beverages': 'Drinks', 'Alcoholic Beverages': 'Drinks',
  };
  const GROUP_ORDER = ['Fruit', 'Vegetables', 'Meat', 'Fish & seafood', 'Eggs & dairy', 'Grains & pasta', 'Bread & wraps', 'Beans & pulses',
    'Nuts & seeds', 'Oils & fats', 'Herbs & spices', 'Sauces & condiments', 'Sweet things', 'Broths', 'Drinks', 'Other'];
  const groupFor = c => c === null || c === undefined ? 'Other' : GROUP_ORDER.includes(c) ? c : GROUP_BY_CATEGORY[c] || 'Other';

  const TIER2 = [
    { name: 'pinch', grams: 0.4, shelves: ['Herbs & spices'] },
    { name: 'dash', grams: 0.6, shelves: ['Herbs & spices', 'Sauces & condiments'] },
    { name: 'knob', grams: 5, shelves: ['Oils & fats', 'Eggs & dairy'], names: /\b(butter|ghee|margarine|lard|dripping|suet)\b/i },
    { name: 'drizzle', grams: 5, shelves: ['Oils & fats', 'Sauces & condiments'] },
  ];
  const LIQUIDS = [
    { density: 0.99, shelves: ['Drinks'], names: /\b(wine|champagne|prosecco|sherry|port|vermouth)\b/i },
    { density: 0.95, shelves: ['Drinks'], names: /\b(vodka|whisk(e)?y|gin|rum|tequila|brandy|cognac|arak|ouzo|raki|liqueur|distilled)\b/i },
    { density: 1.01, shelves: ['Drinks'], names: /\b(beer|lager|ale|stout|cider)\b/i },
    { density: 1.03, shelves: ['Eggs & dairy', 'Drinks'], names: /\b(milk|buttermilk|kefir|ayran|labneh drink|drinking yogh?urt)\b/i },
    { density: 0.92, shelves: ['Oils & fats'] },
    { density: 1.02, shelves: ['Sauces & condiments', 'Broths'], names: /\b(vinegar|soy|stock|broth|juice|sauce|mirin|wine)\b/i },
    { density: 1.0, shelves: ['Drinks'] },
  ];
  const POURS = [
    { name: 'glass', ml: 150, names: /\b(wine|champagne|prosecco|sherry|port|vermouth)\b/i },
    { name: 'shot', ml: 30, names: /\b(vodka|whisk(e)?y|gin|rum|tequila|brandy|cognac|arak|ouzo|raki|liqueur|distilled)\b/i },
    { name: 'can', ml: 330, names: /\b(beer|lager|ale|stout|cider)\b/i },
    { name: 'glass', ml: 250, names: /\b(water|juice|milk|buttermilk|kefir|ayran|squash|lemonade|cola|soda)\b/i },
  ];
  const STANDARD = new Set(['g', 'kg', 'mg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'cups', 'fl oz', 'oz', 'lb', 'pint', 'quart']);

  function builtInUnits(category, name = '') {
    const shelf = groupFor(category), out = [];
    TIER2.filter(u => u.shelves.includes(shelf) && (!u.names || u.names.test(name)))
      .forEach(u => out.push({ id: 'tier2:' + u.name, unit_name: u.name, grams: u.grams, is_default: false, owner_id: null, approx: true }));
    const liquid = LIQUIDS.find(l => l.shelves.includes(shelf) && (!l.names || l.names.test(name)));
    if (liquid) {
      out.push({ id: 'ml:ml', unit_name: 'ml', grams: liquid.density, is_default: false, owner_id: null });
      POURS.forEach(p => { if (p.names.test(name) && !out.some(u => u.unit_name === p.name))
        out.push({ id: 'pour:' + p.name, unit_name: p.name, grams: Math.round(p.ml * liquid.density), is_default: false, owner_id: null, approx: true }); });
    }
    return out;
  }

  function resolveUnits(units) {
    const byName = new Map();
    units.forEach(u => { const ex = byName.get(u.unit_name); if (!ex || (ex.owner_id === null && u.owner_id !== null)) byName.set(u.unit_name, u); });
    const list = [...byName.values()].sort((a, b) => a.unit_name.localeCompare(b.unit_name));
    const def = list.find(u => u.is_default && u.owner_id !== null) || list.find(u => u.is_default && u.owner_id === null) || null;
    return { units: list, defaultUnit: def };
  }

  // lastUsed: undefined = never eaten, null = last time was in grams, else the unit name
  function openingUnit(units, defaultUnit, lastUsed) {
    if (lastUsed === null) return null;
    if (lastUsed !== undefined) { const r = units.find(u => u.unit_name === lastUsed); if (r) return r; }
    if (defaultUnit) return defaultUnit;
    const specific = units.filter(u => !STANDARD.has(u.unit_name.trim().toLowerCase()));
    return specific.length === 1 ? specific[0] : null;
  }

  window.foodUnits = { builtInUnits, resolveUnits, openingUnit, groupFor };
})();

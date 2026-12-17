const macros = ['protein', 'carbs', 'fat'];
const keys = ['calories', ...macros];

const number = (value, max) => {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= max ? parsed : 0;
};

function normalizeNutrition(dish, warnings, nested = false) {
  const nutrition = nested ? dish.nutrition : dish;
  for (const macro of macros) nutrition[macro] = number(nutrition[macro], 500);
  if (nested) nutrition.fiber = number(nutrition.fiber, 150);
  const energy = nutrition.protein * 4 + nutrition.carbs * 4 + nutrition.fat * 9;
  const reported = number(dish.calories, 8500);
  const consistent = Math.abs(reported - energy) <= Math.max(25, energy * 0.25);
  dish.calories = Math.round(consistent ? reported : energy);
  if (!consistent) warnings.add('Calories adjusted to align with estimated macronutrients.');
  if (dish.confidence !== undefined) dish.confidence = number(dish.confidence, 1);
}

function words(value) {
  return String(value ?? '').toLowerCase().replace(/đ/g, 'd')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const allergenNames = [
  ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'đậu phộng', 'lạc'],
  ['egg', 'eggs', 'trứng'],
  ['shrimp', 'prawn', 'prawns', 'tôm'],
  ['crab', 'crabs', 'cua'],
  ['fish', 'cá'],
  ['soy', 'soya', 'soybean', 'soybeans', 'đậu nành', 'đậu tương'],
  ['wheat', 'lúa mì', 'bột mì'],
  ['cow milk', "cow's milk", 'sữa bò'],
  ['sesame', 'vừng', 'mè'],
].map((group) => group.map(words));

function checkAllergies(item, allergies, warnings) {
  const ingredients = Array.isArray(item.ingredients) ? item.ingredients : [];
  const normalized = [item.name || item.customName, ...ingredients.map(
    (ingredient) => typeof ingredient === 'string' ? ingredient : ingredient?.name,
  )].map((name) => ` ${words(name)} `);
  for (const allergy of allergies) {
    const term = words(allergy);
    const names = allergenNames.find((group) => group.includes(term)) ?? [term];
    if (term && normalized.some((name) => names.some((alias) => name.includes(` ${alias} `)))) {
      warnings.add(`Possible allergen (${allergy}) in ${item.name || item.customName}.`);
    }
  }
}

function validateResult(data, options, allergies) {
  const invalid = () => Object.assign(new Error('AI returned an unexpected response'), { statusCode: 502 });
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw invalid();
  if (options.arrayKey && !Array.isArray(data[options.arrayKey])) throw invalid();
  if (options.recipe && (!Array.isArray(data.ingredients) || !Array.isArray(data.steps) ||
      !data.nutrition || typeof data.nutrition !== 'object' || Array.isArray(data.nutrition))) throw invalid();
  if (options.weekly && (!data.suggestions || typeof data.suggestions !== 'object' || Array.isArray(data.suggestions))) throw invalid();

  if (options.arrayKey === 'items') {
    const categories = new Set(['Proteins', 'Vegetables', 'Fruits', 'Dairy', 'Grains', 'OilsAndCondiments', 'Spices', 'Other']);
    for (const item of data.items) {
      if (!item || typeof item.name !== 'string' || !item.name.trim()) throw invalid();
      item.category = categories.has(item.category) ? item.category : 'Other';
      item.quantity = number(item.quantity, 100000) || 1;
      item.unit = typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim().slice(0, 80) : 'pieces';
      const days = Number(item.estimatedExpiryDays);
      item.estimatedExpiryDays = item.estimatedExpiryDays != null && Number.isInteger(days) && days >= 0 && days <= 3650 ? days : 7;
    }
  }

  const warnings = new Set();
  let items = options.recipe ? [data] : data[options.arrayKey] || [];
  if (options.weekly) {
    items = Object.values(data.suggestions).flatMap((day) => {
      if (!day || typeof day !== 'object' || Array.isArray(day)) throw invalid();
      return Object.values(day).flatMap((slot) => {
        if (!Array.isArray(slot?.dishes)) throw invalid();
        return slot.dishes;
      });
    });
  }
  for (const item of items) {
    if (typeof (item?.name ?? item?.customName) !== 'string' || !(item.name ?? item.customName).trim()) throw invalid();
    if (options.nutrition) normalizeNutrition(item, warnings, options.recipe);
    checkAllergies(item, allergies, warnings);
  }
  if (options.arrayKey === 'dishes') {
    data.totalNutrition = Object.fromEntries(keys.map((key) =>
      [key, items.reduce((sum, item) => sum + item[key], 0)]));
  }
  if (options.nutrition) data.nutritionDisclaimer = 'AI-estimated nutrition is for reference.';
  if (warnings.size) data.warnings = [...warnings];
  return data;
}

module.exports = { validateResult };

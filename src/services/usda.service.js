import { NutritionEngine } from './nutrilens/nutrition-engine/index.js';
import { readAsset } from './nutrilens/assets';

let engine;
export function loadUsda(base = process.env.PUBLIC_URL || '') {
  engine ??= readAsset(`${base}/data/nutrition-db.json`)
    .then((db) => new NutritionEngine(db))
    .catch((error) => { engine = undefined; throw error; });
  return engine;
}

export function lookupNutrition(engine, id, grams) {
  const portion = engine.forPortion(id, grams);
  if (!portion) return null;
  const { nutrients, name } = portion;
  const value = (key) => Math.round((nutrients[key]?.value ?? 0) * 10) / 10;
  return {
    foodName: name, calories: Math.round(value('kcal')),
    protein: value('protein'), carbs: value('carbs'), fat: value('fat'),
    source: 'usda-local',
  };
}

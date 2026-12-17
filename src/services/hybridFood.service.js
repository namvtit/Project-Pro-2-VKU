import { analyzeFood } from './aiService';
import { analyzeLocalFood } from './edgeAi.service';

const rawThreshold = process.env.REACT_APP_CONFIDENCE_THRESHOLD;
const threshold = rawThreshold !== undefined && rawThreshold !== '' && Number(rawThreshold) >= 0 &&
  Number(rawThreshold) <= 1 ? Number(rawThreshold) : 0.65;

export async function analyzeCloudFood(file, mode) {
  const { data } = await analyzeFood(file, mode);
  return { ...data, source: 'cloud-openai' };
}

export async function analyzeHybridFood(file, publish = () => {}) {
  let edge;
  try {
    edge = await analyzeLocalFood(file, (result) => { edge = result; publish(result); });
    publish(edge);
  } catch (error) {
    if (!navigator.onLine && !edge) throw error;
  }
  if (edge?.dishes.length && !edge.preliminary && edge.confidence >= threshold) return edge;
  if (!navigator.onLine) return edge;
  try {
    return await analyzeCloudFood(file);
  } catch (error) {
    if (!edge?.dishes.length) throw error;
    return { ...edge, cloudError: error.error || error.message || 'Cloud analysis failed.' };
  }
}

export function dishEntry(dish, date) {
  return {
    date, mealType: ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(dish.mealType) ? dish.mealType : 'Lunch',
    foodName: dish.name, quantity: 1, unit: dish.servingSize || 'serving',
    calories: Math.round(dish.calories), protein: dish.protein, carbs: dish.carbs, fat: dish.fat,
    fromPhoto: true,
  };
}

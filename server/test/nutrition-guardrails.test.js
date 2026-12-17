const { validateResult } = require('../src/services/nutrition-guardrails');
const { parseJsonResponse } = require('../src/services/openai-completion');

test('normalizes malformed macros and recomputes meal totals', () => {
  const output = validateResult({
    dishes: [{
      name: 'Canh tôm', ingredients: [{ name: 'tôm tươi' }],
      calories: 8000, protein: '20', carbs: -4, fat: 10, confidence: 4,
    }],
  }, { arrayKey: 'dishes', nutrition: true }, ['shrimp']);
  expect(output.totalNutrition).toEqual({ calories: 170, protein: 20, carbs: 0, fat: 10 });
  expect(output.dishes[0].confidence).toBe(0);
  expect(output.warnings).toContain('Possible allergen (shrimp) in Canh tôm.');
});

test('preserves reasonable energy and avoids partial allergy matches', () => {
  const output = validateResult({
    name: 'Eggplant', ingredients: ['eggplant'], steps: ['Roast'],
    calories: 95, nutrition: { protein: 2, carbs: 16, fat: 2, fiber: 7 },
  }, { recipe: true, nutrition: true }, ['egg']);
  expect(output.calories).toBe(95);
  expect(output.warnings).toBeUndefined();
});

test('checks allergens in weekly dishes and receipt items', () => {
  const weekly = validateResult({
    suggestions: { Mon: { Lunch: { dishes: [
      { customName: 'Noodles', ingredients: ['milk powder'], calories: 80, carbs: 20 },
    ] } } },
  }, { weekly: true, nutrition: true }, ['milk']);
  const receipt = validateResult({ items: [{ name: 'Whole Milk' }] }, { arrayKey: 'items' }, ['milk']);
  expect(weekly.warnings).toContain('Possible allergen (milk) in Noodles.');
  expect(receipt.warnings).toContain('Possible allergen (milk) in Whole Milk.');
});

test('removes accidental JSON fences and rejects malformed responses', () => {
  expect(parseJsonResponse('```json\n{"dishes":[]}\n```')).toEqual({ dishes: [] });
  expect(() => parseJsonResponse('invalid')).toThrow('invalid JSON');
  expect(() => validateResult({ suggestions: { Mon: { Dinner: {} } } }, { weekly: true }, []))
    .toThrow('unexpected response');
});

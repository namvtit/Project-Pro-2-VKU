const { buildNutritionFhirBundle } = require('../src/services/fhir.service');

const user = {
  id: 'ed31668e-deb6-49ed-8da8-2c2702623fe7',
  name: 'Demo Chef',
  email: 'demo@chefone.app',
  passwordHash: 'private',
  allergies: ['Peanuts'],
  calorieGoal: 2000,
  updatedAt: new Date('2026-12-18T02:30:00Z'),
};
const meal = {
  id: '0ae35a4e-e054-4d3d-a98f-6318942e1b98',
  date: new Date('2026-12-18T00:00:00Z'),
  mealType: 'Lunch',
  foodName: 'Cơm gà',
  quantity: 1,
  unit: 'serving',
  calories: 420,
  protein: 22.5,
  carbs: 57,
  fat: 0,
};

test('exports the original diary amounts with R5 links and matching terminology', () => {
  const bundle = buildNutritionFhirBundle({ user, calorieEntries: [meal], rangeDays: 30 });
  const [patient, allergy, goal, intake, ...observations] = bundle.entry;

  expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'collection' });
  expect(patient.resource).toEqual({
    resourceType: 'Patient',
    id: user.id,
    name: [{ text: user.name }],
    telecom: [{ system: 'email', value: user.email }],
  });
  expect(allergy.resource).toMatchObject({
    category: ['food'],
    code: { text: 'Peanuts' },
    type: { coding: [{ code: 'allergy' }] },
    verificationStatus: { coding: [{ code: 'unconfirmed' }] },
    patient: { reference: patient.fullUrl },
  });
  expect(goal.resource.target[0].detailQuantity).toMatchObject({
    value: 2000, system: 'http://unitsofmeasure.org', code: 'kcal/d',
  });
  expect(intake.resource).toMatchObject({
    resourceType: 'NutritionIntake',
    occurrenceDateTime: '2026-12-18',
    consumedItem: [{ nutritionProduct: { concept: { text: 'Cơm gà' } } }],
  });
  expect(observations.map(({ resource }) => [
    resource.code.coding[0].system,
    resource.code.coding[0].code,
    resource.valueQuantity.value,
    resource.valueQuantity.code,
  ])).toEqual([
    ['https://chefone.app/fhir/CodeSystem/nutrition', 'meal-energy', 420, 'kcal'],
    ['http://loinc.org', '9079-5', 22.5, 'g'],
    ['http://loinc.org', '9059-7', 57, 'g'],
    ['http://loinc.org', '9066-2', 0, 'g'],
  ]);
  expect(observations.map(({ resource }) => resource.valueQuantity))
    .toEqual(intake.resource.ingredientLabel.map(({ amount }) => amount));
  for (const { resource } of observations) {
    expect(resource.focus).toEqual([{ reference: intake.fullUrl }]);
    expect(resource.subject.reference).toBe(patient.fullUrl);
  }
});

test('keeps resource identities stable and accepts an empty diary', () => {
  const build = (allergies) => buildNutritionFhirBundle({
    user: { ...user, allergies }, calorieEntries: [], rangeDays: 7,
  });
  expect(build([]).entry.map(({ resource }) => resource.resourceType)).toEqual(['Patient', 'Goal']);
  expect(build(['Peanuts', 'Almonds'])).toEqual(build(['Almonds', 'Peanuts']));
  const peanutsUrl = (bundle) => bundle.entry.find(({ resource }) => resource.code?.text === 'Peanuts').fullUrl;
  expect(peanutsUrl(build(['Peanuts']))).toBe(peanutsUrl(build(['Almonds', 'Peanuts'])));
});

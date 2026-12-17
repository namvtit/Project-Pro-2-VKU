const { createHash } = require('node:crypto');

const FHIR = 'http://hl7.org/fhir';
const HL7_TERMINOLOGY = 'http://terminology.hl7.org/CodeSystem';
const UCUM = 'http://unitsofmeasure.org';
const LOINC = 'http://loinc.org';
const NUTRITION = 'https://chefone.app/fhir/CodeSystem/nutrition';

const NUTRIENTS = [
  // LOINC 9052-2 describes an energy rate. The diary stores an amount per meal.
  { field: 'calories', system: NUTRITION, code: 'meal-energy', display: 'Meal energy intake', unit: 'kcal' },
  { field: 'protein', system: LOINC, code: '9079-5', display: 'Protein intake Estimated', unit: 'g' },
  { field: 'carbs', system: LOINC, code: '9059-7', display: 'Carbohydrate intake Estimated', unit: 'g' },
  { field: 'fat', system: LOINC, code: '9066-2', display: 'Fat intake Estimated', unit: 'g' },
];

const concept = (system, code, display) => ({
  coding: [{ system, code, ...(display && { display }) }],
});

const quantity = (value, code) => ({ value, unit: code, system: UCUM, code });

function stableId(...parts) {
  const bytes = createHash('sha256').update(JSON.stringify(parts)).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80; // UUID version 8 (application-defined)
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

const fullUrl = (resource) => `urn:uuid:${stableId('ChefOne', resource.resourceType, resource.id)}`;
const referenceTo = (resource) => ({ reference: fullUrl(resource) });

function mealResources(meal, subject) {
  const date = new Date(meal.date).toISOString().slice(0, 10);
  const nutrients = NUTRIENTS.map(({ field, system, code, display, unit }) => ({
    code: concept(system, code, display),
    amount: quantity(meal[field], unit),
    field,
  }));

  const intake = {
    resourceType: 'NutritionIntake',
    id: meal.id,
    status: 'completed',
    code: { text: meal.mealType },
    subject,
    occurrenceDateTime: date,
    consumedItem: [{
      type: { text: 'Food' },
      nutritionProduct: { concept: { text: meal.foodName } },
      amount: { value: meal.quantity, unit: meal.unit },
    }],
    ingredientLabel: nutrients.map(({ code, amount }) => ({
      nutrient: { concept: code },
      amount,
    })),
  };

  const observations = nutrients.map(({ code, amount, field }) => ({
    resourceType: 'Observation',
    id: stableId('observation', meal.id, field),
    status: 'final',
    category: [concept(NUTRITION, 'nutrition', 'Nutrition')],
    code,
    subject,
    focus: [referenceTo(intake)],
    effectiveDateTime: date,
    valueQuantity: amount,
  }));

  return [intake, ...observations];
}

/**
 * Maps the account and its prefiltered PostgreSQL diary rows to FHIR R5.
 * The controller supplies the assembly time. Without it, use the latest stored
 * modification time so the same inputs produce the same bundle.
 */
function buildNutritionFhirBundle({ user, calorieEntries, rangeDays, generatedAt }) {
  const patient = {
    resourceType: 'Patient',
    id: user.id,
    name: [{ text: user.name }],
    telecom: [{ system: 'email', value: user.email }],
  };
  const subject = referenceTo(patient);
  const allergyNames = Array.isArray(user.allergies)
    ? user.allergies.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim()).sort()
    : [];
  const allergyCounts = new Map();
  const allergies = allergyNames.map((name) => {
    const index = allergyCounts.get(name) ?? 0;
    allergyCounts.set(name, index + 1);
    return {
      resourceType: 'AllergyIntolerance',
      id: stableId('allergy', user.id, name, index),
      clinicalStatus: concept(`${HL7_TERMINOLOGY}/allergyintolerance-clinical`, 'active'),
      verificationStatus: concept(`${HL7_TERMINOLOGY}/allergyintolerance-verification`, 'unconfirmed'),
      type: concept(`${FHIR}/allergy-intolerance-type`, 'allergy'),
      category: ['food'],
      code: { text: name },
      patient: subject,
      note: [{ text: 'Self-reported in the nutrition profile.' }],
    };
  });

  const goal = {
    resourceType: 'Goal',
    id: stableId('daily-calorie-goal', user.id),
    lifecycleStatus: 'active',
    description: { text: 'Daily energy intake target' },
    subject,
    target: [{
      measure: concept(LOINC, '9057-1', 'Calorie intake total 24 hour'),
      detailQuantity: quantity(user.calorieGoal, 'kcal/d'),
    }],
  };

  const meals = [...calorieEntries].sort((left, right) => {
    const dateOrder = new Date(left.date) - new Date(right.date);
    return dateOrder || (left.id < right.id ? -1 : Number(left.id > right.id));
  });
  const timestamp = generatedAt
    ? generatedAt.toISOString()
    : new Date(meals.reduce(
      (latest, meal) => Math.max(latest, +new Date(meal.createdAt ?? meal.date)),
      +new Date(user.updatedAt ?? user.createdAt),
    )).toISOString();

  const resources = [patient, ...allergies, goal, ...meals.flatMap((meal) => mealResources(meal, subject))];
  return {
    resourceType: 'Bundle',
    id: stableId('nutrition-export', rangeDays, timestamp, resources),
    type: 'collection',
    timestamp,
    meta: { profile: [`${FHIR}/StructureDefinition/Bundle|5.0.0`] },
    entry: resources.map((resource) => ({ fullUrl: fullUrl(resource), resource })),
  };
}

module.exports = { buildNutritionFhirBundle };

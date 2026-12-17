<h1 align="center">ChefOne</h1>

<p align="center"><strong>Hybrid edge–cloud nutrition and kitchen assistant for Vietnamese family meals</strong></p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-007A9A?style=flat-square&amp;logo=react&amp;logoColor=white">
  <img alt="Tailwind CSS 3" src="https://img.shields.io/badge/Tailwind%20CSS-3-087F9C?style=flat-square&amp;logo=tailwindcss&amp;logoColor=white">
  <img alt="ONNX Runtime Web" src="https://img.shields.io/badge/ONNX%20Runtime%20Web-1.27-6850A4?style=flat-square&amp;logo=onnx&amp;logoColor=white">
  <img alt="Node.js / Express" src="https://img.shields.io/badge/Node.js-Express%204-35784A?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white">
  <img alt="Prisma ORM" src="https://img.shields.io/badge/Prisma-6-384A70?style=flat-square&amp;logo=prisma&amp;logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Data-4169A8?style=flat-square&amp;logo=postgresql&amp;logoColor=white">
  <img alt="OpenAI-Compatible API" src="https://img.shields.io/badge/OpenAI--Compatible%20API-Cloud-21786B?style=flat-square">
  <img alt="MIT License" src="https://img.shields.io/badge/License-MIT-B36220?style=flat-square">
</p>

ChefOne brings pantry inventory, cooking, meal planning, and nutrition tracking into a single workflow for Vietnamese households. It recognizes food in the browser and estimates portions and macronutrients from a local USDA dataset. Cloud AI handles more detailed tasks such as recognizing individual dishes in a **mâm cơm Việt**, reading grocery receipts, and planning meals. The nutrition diary remains usable offline and syncs to PostgreSQL after sign-in.

| Layer | Technologies |
| --- | --- |
| Web application | React 19, Tailwind CSS 3, Zustand, ApexCharts |
| On-device AI | ONNX Runtime Web 1.27, Swin-Food101, MobileCLIP-S2, SlimSAM |
| Backend | Node.js, Express 4, Joi, JWT bearer authentication |
| Data | Prisma ORM 6, PostgreSQL, browser localStorage and Cache Storage, USDA FNDDS |
| Cloud AI | OpenAI SDK and an OpenAI-compatible Chat Completions API with vision and JSON mode |

## 📸 App showcase

Captured in Chromium using the demo account. The food scan ran offline on the device, and the recipe wizard shows a live cloud-generated meal.

| Dashboard | Seven-day nutrition analytics |
| --- | --- |
| [![Dashboard with four KPIs and an expiry alert](docs/screenshots/dashboard.png)](docs/screenshots/dashboard.png) | [![ApexCharts calorie and macro views](docs/screenshots/nutrition-analytics.png)](docs/screenshots/nutrition-analytics.png) |
| Pantry alerts, daily calories, and kitchen shortcuts. | Calorie trends, macro breakdown, and daily summaries under **Nutrition & Tracking**. |

| Offline food recognition | Mâm cơm Việt recipe generator |
| --- | --- |
| [![Edge AI confidence and estimated dishes from a food photo](docs/screenshots/nutrition-edge-ai.png)](docs/screenshots/nutrition-edge-ai.png) | [![Live Vietnamese multi-dish meal with nutrition estimates](docs/screenshots/recipe-generator.png)](docs/screenshots/recipe-generator.png) |
| On-device recognition of the NutriLens sample photo with USDA portion and nutrition estimates. | Live recipe results with per-dish nutrition and meal totals. |

| Weekly meal planner | Pantry manager |
| --- | --- |
| [![Weekly planner with multiple dishes in meal slots](docs/screenshots/meal-planner.png)](docs/screenshots/meal-planner.png) | [![Pantry manager with ingredient categories and expiry badges](docs/screenshots/pantry.png)](docs/screenshots/pantry.png) |
| Color-coded meal slots and weekly totals. | Inventory with category filters, quantities, and expiry badges. |

<details>
<summary>Smart Shopping List</summary>

[![Smart Grocery List with ingredients missing from the pantry](docs/screenshots/smart-shopping-list.png)](docs/screenshots/smart-shopping-list.png)

The list appears in **Pantry Manager** and shows ingredients from planned recipes that are missing from the pantry.

</details>

## 🧭 System architecture

### Hybrid Edge–Cloud Architecture

```mermaid
flowchart TB
    Photo["Meal photo or camera"] --> Worker["Browser ONNX worker<br/>Swin-Food101 · MobileCLIP-S2 · SlimSAM"]
    Worker --> Router{"Confidence router"}
    USDA[("Local USDA<br/>nutrition lookup")] --> Router
    Router -->|"Local estimate"| Review["Review dish and macro estimates"]
    Router -->|"Low confidence, unavailable edge,<br/>or manual mâm cơm analysis"| Guard["Express API · 3-layer guardrails"]
    Tasks["Receipt · recipe · weekly plan"] --> Guard
    Guard -->|"Joi validation and profile context<br/>WHO and Vietnamese meal guidance"| AI["OpenAI-compatible provider"]
    AI --> Output["JSON shape, allergy, and<br/>macro-calorie checks"]
    Output --> Review
    Output --> Kitchen["Pantry, recipes, and weekly plan"]
    Review --> Diary[("Local diary · localStorage")]
    Diary -->|"Online with JWT"| Sync["Retry-safe calorie API"]
    Sync --> DB[("PostgreSQL")]
    DB -.->|"Account nutrition profile"| Guard

    classDef edge fill:#DDF7EF,stroke:#147D68,color:#073D31,stroke-width:2px
    classDef route fill:#FFF0CF,stroke:#B97310,color:#522E04,stroke-width:2px
    classDef cloud fill:#ECE5FF,stroke:#7754C4,color:#372167,stroke-width:2px
    classDef data fill:#E1EFFF,stroke:#3870AB,color:#143B63,stroke-width:2px
    classDef action fill:#F4F4F5,stroke:#71717A,color:#27272A,stroke-width:1px
    class Worker,USDA edge
    class Router route
    class Guard,AI,Output cloud
    class Diary,Sync,DB data
    class Photo,Tasks,Review,Kitchen action
```

- **Edge AI.** A single-threaded WebAssembly worker runs Swin-Food101 and MobileCLIP-S2 for recognition and SlimSAM for segmentation. The app looks up recognized dishes in the bundled USDA table and scales nutrients to estimated portions. The production service worker caches the app shell and runtime assets, and the inference worker stores downloaded model weights in Cache Storage.
- **Cloud AI.** Express calls a configurable OpenAI-compatible endpoint. A scan can upload the image automatically when the browser is online and confidence is below `0.65` or local inference is unavailable. **Analyze Vietnamese Meal (Cloud AI)** explicitly requests multi-dish analysis. Cloud AI also powers receipt extraction, the single-recipe wizard, Vietnamese meal generation, and weekly plan suggestions.
- **Offline-first sync.** The diary writes entries to localStorage before attempting a network request. Anonymous entries are assigned to the first account verified after sign-in. The calorie API uses client-generated UUIDs to prevent duplicate rows on retry. Photo entries and their corresponding planner dishes are written in one database transaction.

## 🛡️ Three-layer nutrition guardrails

| Layer | Implementation |
| --- | --- |
| Input validation and profile context | Joi validates AI and calorie route inputs. For authenticated AI requests, the backend reads `calorieGoal`, `dietaryPreferences`, and `allergies` from the database and places them in a structured profile block in the system message. Request data is sent in a separate user message. |
| Nutrition grounding | The browser uses USDA FoodData Central Survey Foods (FNDDS 2021–2023) for local nutrient lookups. Meal-generation prompts use WHO healthy-diet targets for fruit and vegetables, free sugars, total fat, saturated fat, and sodium. Vietnamese meal prompts specify rice, soup, a savory protein, and a vegetable dish. [WHO Healthy Diet guidance](https://www.who.int/news-room/fact-sheets/detail/healthy-diet) |
| Deterministic output checks | The API requests JSON object mode, parses and checks the response shape, and compares identified ingredient and dish names with declared allergens. Nutrition checks normalize invalid values and reconcile calories against `4P + 4C + 9F` when the difference exceeds the configured tolerance. |

Nutrition values are reference estimates only and do not constitute medical advice. Allergy warnings depend on ingredient names identified or returned by the model. Hidden ingredients and cross-contact are outside the scope of the checks. The application validates dish-level macronutrient estimates and calculates meal totals. Full-day numeric checks for sodium, free sugars, and other WHO targets remain future work.

## 🍽️ Core features and user flows

### Closed-Loop Kitchen Workflow

```mermaid
flowchart LR
    Receipt["Scan receipt"] --> Pantry["Review and stock pantry"]
    Pantry --> Recipe["Generate AI recipe<br/>or mâm cơm"]
    Recipe --> Scan["Scan the served meal<br/>with hybrid AI"]
    Scan --> Diary["Log offline<br/>and sync after sign-in"]
    Diary --> Analytics["Review 7-day<br/>nutrition analytics"]
    Analytics --> Planner["Plan meals and<br/>generate shopping list"]
    Planner -.->|"Restock missing ingredients"| Pantry

    classDef intake fill:#FFF0CF,stroke:#B97310,color:#522E04,stroke-width:2px
    classDef ai fill:#ECE5FF,stroke:#7754C4,color:#372167,stroke-width:2px
    classDef logs fill:#DDF7EF,stroke:#147D68,color:#073D31,stroke-width:2px
    classDef plan fill:#E1EFFF,stroke:#3870AB,color:#143B63,stroke-width:2px
    class Receipt,Pantry intake
    class Recipe,Scan ai
    class Diary,Analytics logs
    class Planner plan
```


1. **Receipt to pantry.** Upload a grocery receipt, review extracted names, quantities, categories, estimated expiry dates, and any allergy warnings, then bulk-add the items. The pantry flags expiring and expired inventory.
2. **Pantry to recipe.** Select ingredients from the pantry or enter them manually. The seven-step wizard generates a single recipe with ingredients, instructions, and nutrition estimates, or a Vietnamese meal with **cơm** (rice), **canh** (soup), **món mặn** (savory protein), and **rau** (vegetables).
3. **Hybrid food recognition.** Upload or capture a meal photo in **Nutrition & Tracking**. Review the locally estimated dishes and confidence. When connected, request a cloud review of the whole meal or let a low-confidence scan trigger the fallback.
4. **Offline diary and sync.** Log detected dishes or enter a meal manually. Entries survive a reload on the same device. Sign in and reconnect to sync pending entries to PostgreSQL.
5. **Weekly planner and smart shopping list.** Build a weekly meal plan or apply cloud suggestions to open slots. Generate a shopping list by comparing planned recipe ingredients with current pantry inventory.
6. **Dashboard and seven-day analytics.** Review daily calorie and macro totals, recent trends in ApexCharts, and kitchen status from the dashboard.
7. **JWT sign-in and profile setup.** Sign in with the seeded demo account. The application loads account goals from `GET /api/v1/auth/me`, and cloud requests use the dietary preferences and allergies stored on the account. The seed defines the demo profile.

### HL7 FHIR R5 Interoperability Export

Sign in and select **Export HL7 FHIR (.json)** in **Nutrition & Tracking**. The browser downloads `nutrition-fhir-bundle.json` after a successful response. The authenticated `GET /api/v1/export/fhir?days=30` endpoint returns an attachment with `Content-Type: application/fhir+json; charset=utf-8`. It accepts `7`, `30` (default), or `90` UTC calendar days, including today. The export reflects the signed-in account and its synced PostgreSQL diary entries.

| PostgreSQL source | FHIR R5 resource | FHIRPath or JSON field | Terminology and meaning |
| --- | --- | --- | --- |
| `users.id`, `name`, `email` | `Patient` | `id`, `name.text`, `telecom.value` | HL7 ContactPoint system `email` |
| `users.allergies` | `AllergyIntolerance` | `code.text`, `patient.reference`, `category`, `verificationStatus` | Active food allergy declared by the user and shared with the allergy guardrail. HL7 verification status `unconfirmed` |
| `users.calorieGoal` | `Goal` | `target.measure`, `target.detailQuantity` | Daily energy intake target, LOINC `9057-1` and UCUM `kcal/d` |
| `calorie_entries.foodName`, `mealType`, `date`, `quantity`, `unit` | `NutritionIntake` | `consumedItem`, `code.text`, `occurrenceDateTime` | Completed diary event, including the food and logged portion |
| `calorie_entries.calories` | `NutritionIntake` + `Observation` | `ingredientLabel.amount`, `valueQuantity` | ChefOne `meal-energy`, UCUM `kcal` per meal |
| `calorie_entries.protein` | `NutritionIntake` + `Observation` | `ingredientLabel.amount`, `valueQuantity` | LOINC `9079-5`, UCUM `g` of estimated protein |
| `calorie_entries.carbs` | `NutritionIntake` + `Observation` | `ingredientLabel.amount`, `valueQuantity` | LOINC `9059-7`, UCUM `g` of estimated carbohydrate |
| `calorie_entries.fat` | `NutritionIntake` + `Observation` | `ingredientLabel.amount`, `valueQuantity` | LOINC `9066-2`, UCUM `g` of estimated fat |
| Export response | `Bundle` | `type`, `meta.profile`, `entry.fullUrl`, `entry.resource` | R5 `collection` with internal references. Four final nutrition observations link to each diary event through `Observation.focus` |

LOINC `9052-2` describes an energy rate, `9057-1` describes 24-hour calorie intake, `9059-7` describes estimated carbohydrate, and `9061-3` describes one-hour carbohydrate intake. The per-meal energy amount uses the `meal-energy` code from `https://chefone.app/fhir/CodeSystem/nutrition`. The same system defines the `nutrition` observation category. [9052-2](https://loinc.org/9052-2), [9057-1](https://loinc.org/9057-1), [9059-7](https://loinc.org/9059-7), [9061-3](https://loinc.org/9061-3).

Standards references. [HL7 FHIR R5](https://hl7.org/fhir/R5/), [LOINC](https://loinc.org/), [UCUM](https://ucum.org/).

## 🚀 Quick start

### 1. Install dependencies

Use **Node.js 22+**, **npm 9+**, a running **PostgreSQL** instance, and a current browser with WebAssembly SIMD. The locked OpenAI SDK and Concurrently packages require Node.js 22 or newer for the complete application. The model downloader requires Bash, curl, and sha256sum.

```bash
git clone https://github.com/namvtit/Project-Pro-2-VKU.git
cd Project-Pro-2-VKU
npm ci
npm ci --prefix server
cp server/.env.example server/.env
```

### 2. Configure the backend

Edit `server/.env` using the [environment template](server/.env.example). Keep credentials in that local file or in the hosting environment.

<details>
<summary>Server environment variables</summary>

| Variable | Purpose and default |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for the target database. Create a dedicated database for the demo. |
| `JWT_SECRET` | JWT signing secret. Replace the template value with a strong random secret of at least 32 characters. |
| `JWT_EXPIRES_IN` | JWT lifetime. Defaults to `24h`. |
| `OPENAI_API_KEY` | Server-side credential for OpenAI or an OpenAI-compatible provider. Cloud routes return HTTP 503 if the key is unset. |
| `OPENAI_BASE_URL` | Optional provider API base URL, including its API version path when required. The SDK uses the standard OpenAI endpoint when this is unset. A custom provider must support Chat Completions JSON mode and image inputs for vision routes. |
| `OPENAI_MODEL` | Model identifier recognized by the provider. Defaults to `gpt-4o-mini`. |
| `AI_REQUIRE_AUTH` | JWT requirement for cloud routes. Defaults to `true` in production and `false` in development. The calorie API always requires authentication. |
| `PORT`, `NODE_ENV` | Server port and environment. Default to `5000` and `development`. |
| `FRONTEND_URL` | Comma-separated CORS origins. Defaults to `http://localhost:3000`. Set this to the application origin for a deployed build. |
| `MAX_FILE_SIZE`, `UPLOAD_DIR` | Image upload limit and storage directory. Default to 10 MiB and `server/uploads/`. |

</details>

### 3. Prepare inference and nutrition assets

From the repository root, run:

```bash
npm run fetch:edge
```

The downloader installs four ONNX weights and the Swin label configuration under `public/models/` and checks their SHA-256 hashes against [the asset manifest](scripts/edge-models.sha256). The weights total about 171 MiB. `npm start` and `npm run build` copy the version-matched JavaScript and WASM runtime files into `public/wasm/` automatically. The [USDA nutrition database](public/data/nutrition-db.json), vocabulary, embeddings, and classifier probe are included in `public/data/`.

To test a fully offline reload, use a production build on localhost or HTTPS. Allow the service worker to install and complete a first scan while connected so the browser can cache the runtime and model files.

### 4. Migrate and seed PostgreSQL

Set `DATABASE_URL` first, then run these commands against a **dedicated demo database**:

```bash
cd server
npx prisma migrate dev
npm run db:seed
cd ..
```

The seed command replaces existing data in the configured database. It creates the demo account **`demo@chefone.app` / `demo1234`**, pantry items, recipes, planned meals, and diary entries.

The active migration history starts with a PostgreSQL baseline. The original SQLite migrations are kept under `server/prisma/legacy-sqlite-migrations/`. Use `npx prisma migrate deploy` for deployment. If an existing PostgreSQL database already matches the baseline, record it with `npx prisma migrate resolve --applied 20261218000000_postgresql_baseline` after verifying its schema. Move legacy SQLite data through an explicit export and import.

### 5. Run the application

| Command from the repository root | What it starts or builds |
| --- | --- |
| `npm run dev` | React at `http://localhost:3000` and Express at `http://localhost:5000` by default |
| `npm run server` | Express with Nodemon for backend development |
| `npm start` | React development server with API requests proxied to Express on port 5000 |
| `npm run build` | Production frontend and offline service worker in `build/` |
| `npm start --prefix server` | Express without Nodemon. Serves the production frontend from the same origin when `build/` exists. |

For a separate frontend deployment, set `REACT_APP_API_URL` to the API URL ending in `/api/v1` at build time and set the backend CORS origin in `FRONTEND_URL`. Set `REACT_APP_CONFIDENCE_THRESHOLD` before starting or building the frontend to override the default scan threshold.

## 🔌 API overview and verification

Routes are relative to `/api/v1`. Protected requests use `Authorization: Bearer <token>`. The standalone server health endpoint is `GET /health`.

<details>
<summary>API routes by feature</summary>

| Area | Endpoints |
| --- | --- |
| Authentication | `POST /auth/login`, `GET /auth/me` |
| Food and receipt analysis | `POST /ai/analyze-food` and `POST /ai/scan-receipt` accept multipart `image`. Food analysis also accepts `mode=vietnamese-meal`. |
| AI generation | `POST /ai/generate-vietnamese-meal`, `POST /recipes/generate`, `POST /ai/suggest-meal-plan` |
| Recipes | `GET /recipes`, `POST /recipes`, `GET`, `PATCH`, and `DELETE /recipes/:id` |
| Pantry | `GET /pantry`, `GET /pantry/stats`, `POST /pantry`, `POST /pantry/bulk`, `PATCH` and `DELETE /pantry/:id` |
| Meal plan | `GET /meal-plan/week`, `PUT /meal-plan/slot`, `DELETE /meal-plan/slot/:id`, `POST /meal-plan/slot/:slotId/dish`, `DELETE /meal-plan/dish/:id` |
| Calories | `GET` and `POST /calories`, `GET /calories/summary`, `DELETE /calories/:id` |
| Dashboard | `GET /dashboard/stats` |

</details>

The production build and four automated guardrail tests passed. In a live verification run, all five AI operations returned HTTP 200 with valid response shapes. The allergy test flagged a receipt item containing peanuts and the recipe test omitted peanuts for a profile that declared the allergy. The largest difference from calculated macro energy was 9 kcal across 44 returned nutrition records.

In Chromium, a food photo was analyzed offline after a reload. Three diary entries survived another reload, synced after sign-in, and were reflected in the analytics view. Manual cloud analysis also displayed and saved three dishes. The verified browser flow recorded zero asset failures and zero error-level console messages. Pantry add and bulk writes, planner slot updates, and shopping-list generation passed. A pre-push scan of the staged files and reachable Git history found zero real credentials or private environment files.

Re-run the deterministic checks with `npm --prefix server test`. For an end-to-end check, complete an initial online scan, take Chromium offline, reload, scan and save a photo, then reconnect and sign in. Confirm the pending entries sync once and appear in the seven-day analytics view.

## 🧪 Limitations and future work

- **Cloud latency.** In the live verification run, receipt extraction took about 8 seconds and the weekly-plan request took about 62 seconds. Time varies with provider, model, and request size.
- **Full-day nutrition checks.** Add daily sodium and free-sugar fields and aggregate nutrients across meals so the application can evaluate numeric WHO targets.
- **Vietnamese dish coverage.** Extend the edge vocabulary and validate it against more Vietnamese dishes and shared plates. The cloud can supplement recognition when the edge estimate is uncertain.

## 📚 Acknowledgements and license

- The application builds on the ChefOne AI web project and the Horizon UI React dashboard template. [ChefOne upstream](https://github.com/Tienphucpk/chefone-ai-web) · [Horizon UI](https://github.com/horizon-ui/horizon-tailwind-react)
- The browser inference and nutrition integration adapts NutriLens by Thejus Dutt at revision `117302d`. The bundled nutrition table is derived from USDA Survey Foods data. [NutriLens upstream](https://github.com/thejusdutt/nutrilens)
- MIT license notices are included in [LICENSE.md](LICENSE.md) and the [vendored NutriLens license](src/services/nutrilens/LICENSE). Downloaded model weights retain their upstream licenses.

# ChefOne Hybrid Nutrition & Kitchen Assistant

ChefOne combines the React 19 kitchen dashboard, pantry, recipes, meal planner, shopping list and nutrition diary with NutriLens browser inference and OpenAI cloud analysis. Express 4 and Prisma 6 use PostgreSQL for server-side data.

## Local setup

Use Node.js 22, npm, PostgreSQL and a current browser with WebAssembly SIMD. The asset installer uses Bash, curl and sha256sum.

```bash
npm ci
npm ci --prefix server
npm run fetch:edge
cp server/.env.example server/.env
```

Create an empty PostgreSQL database and set `DATABASE_URL` in `server/.env`. Set a strong `JWT_SECRET`, and set `OPENAI_API_KEY` for cloud features. `OPENAI_MODEL` defaults to `gpt-4o-mini`. The diary and on-device scan can run while the OpenAI key is unset. Cloud endpoints return 503 in that configuration. [OpenAI API keys](https://platform.openai.com/api-keys)

```bash
cd server
npx prisma migrate deploy
npm run db:seed
cd ..
npm run dev
```

Open `http://localhost:3000`. Use **Nutrition & Tracking** for food photos or to log meals manually. The demo sign-in is **demo@chefone.app** with password **demo1234**. The seed command replaces the contents of the target database and is intended for a dedicated demo database.

The upstream migration files targeted SQLite. This integration uses a PostgreSQL baseline for new installations and keeps the original SQL in `server/prisma/legacy-sqlite-migrations/`. For an existing PostgreSQL database that already matches the baseline, verify the schema and record the baseline with `npx prisma migrate resolve --applied 20261218000000_postgresql_baseline`. Existing SQLite data requires an explicit export and import.

## Production build

```bash
npm run fetch:edge
npm run build
NODE_ENV=production npm start --prefix server
```

Express serves the build and `/api/v1` from the same origin when `build/` exists. Use HTTPS for service workers outside localhost. Set `FRONTEND_URL` to the deployed app origin. For a separately hosted frontend, set `REACT_APP_API_URL` to the full API base ending in `/api/v1` at build time and configure the matching backend CORS origin. Serve the build assets directly and use an SPA fallback for page routes. Keep uploaded images on persistent storage if their returned URLs need to survive deployment.

`AI_REQUIRE_AUTH` defaults to `true` in production and `false` in development. An explicit `true` or `false` overrides the default. The calorie API always requires JWT authentication. Development pantry, planner and dashboard APIs can resolve the seeded user when a token is absent. Use the seeded credentials only for a demo.

## Inference and nutrition assets

| Upstream NutriLens source | ChefOne location | Purpose |
| --- | --- | --- |
| `packages/{food-recognition,food-segmentation,image-preprocess,plate-analyzer,portion-estimator,nutrition-engine}/src/` | `src/services/nutrilens/<package>/` | SWIN and MobileCLIP classification, SlimSAM segmentation, region fusion, portions and USDA scaling |
| `app/src/workers/inference-worker.js`, `app/src/model-cache.js` | `src/services/nutrilens/` | Adapted browser worker and Cache Storage model loader |
| `app/public/data/{nutrition-db,vocabulary,label-embeddings,probe}.json` and the two binary companions | `public/data/` | USDA FNDDS 2021–2023 nutrient table and classifier data |
| `swin-food101/onnx/model_int8.onnx`, `mobileclip-s2/onnx/vision_model_fp16.onnx`, `slimsam/onnx/{vision_encoder_quantized,prompt_encoder_mask_decoder_quantized}.onnx` | `public/models/` | Four inference weights and Swin label config, fetched and verified by `npm run fetch:edge` |
| ONNX Runtime Web 1.27.0 CPU runtime pair | `public/wasm/` | Version-matched JavaScript and WASM, copied during prestart and prebuild |

The models total approximately 171 MiB. Serve them as static binary assets and allow the initial scan to complete online. After that scan and service worker installation, the production app can reload and scan without connectivity while the browser retains the cached files. The worker runs WASM with one thread and does not require cross-origin isolation. Browser memory, download speed and processor speed affect first-use latency. The nutrition table, embeddings, probe and ported code come from NutriLens commit `117302d`. [NutriLens upstream](https://github.com/thejusdutt/nutrilens/tree/117302d)

## Hybrid pipeline

```mermaid
flowchart TD
    A[Photo or camera] --> B[Browser worker]
    B --> C[Swin and MobileCLIP classify, SlimSAM segments]
    C --> D[USDA local portion and macro estimates]
    D --> E[Review edge result]
    E -->|Confidence below threshold or manual mâm cơm request| F[Express Cloud AI]
    F --> G[Joi validation and PostgreSQL user profile]
    G --> H[OpenAI JSON mode with WHO and Vietnamese meal guidance]
    H --> I[Check allergens and reconcile macro energy]
    I --> J[Review cloud result and warnings]
    E --> K[Local diary]
    J --> K
    K -->|Online with valid JWT| L[Retry-safe calorie API and PostgreSQL]
    K --> M[Zustand and ApexCharts]
```

Set `REACT_APP_CONFIDENCE_THRESHOLD` before starting or building the frontend to override the default of `0.65`. Online low-confidence scans can upload the image automatically. **Analyze Vietnamese Meal (Cloud AI)** explicitly requests a multi-dish analysis. The cloud response includes potential allergen warnings and labels nutrition as a reference estimate. Ingredient matching checks named ingredients and cannot infer hidden ingredients or cross-contact. [WHO healthy diet guidance](https://www.who.int/news-room/fact-sheets/detail/healthy-diet)

Anonymous entries are stored locally and queued for the first account verified after sign-in. Authenticated entries remain scoped to that account on the device. The calorie API uses the client entry UUID to make retries idempotent. Saving a photo entry and adding its planner dish occur in one PostgreSQL transaction.

## API and verification

All paths below are relative to `/api/v1`. Authenticated calls accept `Authorization: Bearer <token>`. The OpenAI API key stays on the backend.

| Method and path | Behavior |
| --- | --- |
| `POST /auth/login`, `GET /auth/me` | Obtain a JWT and retrieve the current profile |
| `POST /ai/analyze-food` | Multipart `image`, with optional `mode=vietnamese-meal` |
| `POST /ai/scan-receipt` | Multipart `image`, returns pantry items |
| `POST /ai/generate-vietnamese-meal` | Generates rice, soup, savory protein and vegetable dishes |
| `POST /recipes/generate` | Single recipe or Vietnamese meal via the existing wizard contract |
| `GET /recipes`, `POST /recipes`, `GET/PATCH/DELETE /recipes/:id` | Account-scoped recipe storage |
| `POST /ai/suggest-meal-plan` | Generates a weekly meal plan |
| `GET /calories`, `GET /calories/summary` | Diary entries and totals, with `date` or `from` and `to` |
| `POST /calories`, `DELETE /calories/:id` | Create and delete diary entries. Supply `clientId` for retry-safe creation |
| `/pantry/*`, `/meal-plan/*`, `GET /dashboard/stats` | Existing pantry, meal planner and dashboard routes |

Run `npm --prefix server test` for deterministic output checks and `npm run build` for the production bundle. To verify the complete integration, sign in, scan a food photo, reload the app offline, scan and save again, then reconnect. Confirm the pending entry syncs once and the calorie chart reflects the entry. With a working OpenAI key, repeat using the manual Mâm cơm action and try the receipt scanner, both recipe modes, and the weekly suggestion button.

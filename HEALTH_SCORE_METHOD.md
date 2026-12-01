# CampusBite nutrition score (0–20)

## What the score means
Higher means the item is estimated to be more nutrient-dense per listed serving. It is a transparent classroom prototype, not a clinically validated rating and not a judgement of a person's diet.

## Inputs used
The app reads each item's serving-level estimates from `data/foods.json`:
- Energy (kcal)
- Protein (g)
- Carbohydrates (g)
- Total fat (g)
- Fibre (g)
- Food name/section to identify broad food groups and obvious treat/fried-food patterns

## Scoring logic in `public/app.js`
- Starts at 8 points.
- Protein contributes up to +4 points (roughly 1 point per 5 g).
- Fibre contributes up to +4 points (0.8 point per gram, capped at 5 g).
- Food-group bonuses reward fruits/vegetables, pulses, whole grains, and protein-containing foods; complex-carbohydrate sources can receive an additional bonus.
- Penalties are applied for desserts/sugary drinks, deep-fried foods, some highly processed snack foods, very high total fat, and some high-energy snack/treat items.
- The final score is rounded and clamped to 0–20.

Carbohydrates are **not automatically penalised** because they are an important energy source. The app does not yet have reliable added-sugar, sodium, saturated-fat or ingredient-level data, so the score cannot fully assess nutritional quality. For mixed dishes, oil, recipe, serving size and ingredients can change the true values substantially.

## How to improve accuracy
Replace the approximate per-serving macro values in `data/foods.json` with values from the actual recipe, a verified nutrition label, or a reliable Indian food-composition reference. Use the same serving size for every nutrient. Avoid presenting the score as medically accurate until the model is validated by a qualified nutrition professional.

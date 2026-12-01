# CampusBite
Food, nutrition and spending tracker for RVCE students (170 foods from the nutrition spreadsheet).

## Run
1. Install Node.js (v18+)
2. In this folder: `npm install` then `npm start`
3. Open http://localhost:3000 and register an account

Optional real AI: set ANTHROPIC_API_KEY before `npm start` (PowerShell: `$env:ANTHROPIC_API_KEY="your-key"`).
Without it, the AI page uses simple keyword rules on your own data.

## Files
- server.js     backend: database tables, login, API routes, AI
- data/foods.json  nutrition data from the spreadsheet (loaded into SQLite once)
- public/       frontend: index.html (structure), style.css (look), app.js (behaviour)

## Tech stack
Node.js · Express · SQLite (better-sqlite3) · JWT + bcrypt login · REST API · vanilla JS · Chart.js


## Nutrition and wellbeing updates
- Expense totals and charts use prices entered when logging Mini Mingos purchases. Hostel Mess is treated as free; enter the actual amount paid for paid purchases.
- Calories are displayed as an estimate with a default ±15% range to acknowledge portion and preparation differences.
- The Nutrition & wellbeing page provides a rough, non-medical 0–20 food score (0 = more nutrient-dense; 20 = less nutrient-dense), optional BMI calculation, gentle variety reminders, and a link to ICMR–NIN's Dietary Guidelines for Indians (2024).
- BMI is not used to calculate a personal calorie target. The app's food-balance score is a heuristic, not a medical or dietitian assessment.
- Height and weight entered in the optional BMI calculator are saved in this browser's localStorage, not in the SQLite database.


## Live 0–20 food score (project heuristic)
- `public/app.js` → `foodHealthScore(f)` is the scoring model. It uses food-name/section patterns plus listed fibre and protein values. A lower score means the rule set sees more nutrient-dense signals; a higher score means the item may be better enjoyed as part of a varied diet.
- The daily score is the quantity-weighted average of foods logged for the selected date. It refreshes when the Health page loads and after a user logs/deletes food then opens/refreshes the page.
- This is a rule-based prototype, **not a trained ML model** and not a clinically validated measure. Food names can misclassify recipes; manually improve `foodHealthScore` rules or add reviewed tags/nutrients to `data/foods.json`.
- Calories currently use the database's per-serving estimates multiplied by logged quantity. The displayed ±15% is a rough uncertainty band, **not a measured 85%/95% accuracy guarantee**.

## How to discuss estimation and accuracy in viva
1. **Calorie estimate:** compare each logged food/portion with a trusted nutrition reference or weighed recipe. Record reference calories and app estimates for many foods.
2. **Measure error:** MAE = average of `|app estimate − reference|` kcal. Also report percentage error where reference calories are non-zero. Report results on foods not used to tune the rules.
3. **Validate the 0–20 score:** ask a qualified nutrition professional to review a sample of foods, compare the model's scores with their ratings, and report agreement. Do not claim accuracy until this test is done.
4. **Limitations:** portion size, cooking oil, brand/recipe, missing ingredients and broad name-matching can change scores. Show scores as guidance, not diagnosis, and allow users to correct food/portion data.


## Recent updates: fixed mess, automatic menu prices and nutrition score
- Hostel Mess is logged as a fixed meal estimate by meal period; students do not select individual dishes.
- Mini Mingos prices are preloaded in `data/foods.json`; logging an item automatically adds its estimated price to spending. Students no longer type prices.
- The spending page shows Mini Mingos totals, a simple month-end projection, and the highest-spend item.
- The 0–20 nutrition score uses serving-level estimated calories, protein, carbohydrates, fat, fibre and food-category/preparation signals. See `HEALTH_SCORE_METHOD.md`.
- Initial Mini Mingos prices and nutrition values are estimates and should be replaced with verified menu/recipe data when available. See `data/PRICE_UPDATE_GUIDE.md`.

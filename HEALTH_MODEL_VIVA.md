# CampusBite health model — quick viva notes

## What updates automatically?
When a user logs food, the app retrieves their day's records from SQLite. The Health page calculates each food's score and then the quantity-weighted average for that date. Refresh/reopen Health after adding or deleting a meal.

## Score logic
`public/app.js` → `foodHealthScore(f)`:
- Uses specific food-name patterns to set a starting estimate for fruits, vegetables, pulses, grains, drinks, desserts and fried/processed foods. Common foods such as masala dosa, rice bath, coconut chutney, dal tadka, poori and bread butter have different starting estimates.
- Fibre and protein can raise the score modestly; high fat and very high per-serving calories can lower it modestly.
- Clamps the final score between 0 and 20: **20 means generally more nutrient-dense and 0 means generally less nutrient-dense**. No reverse-score step is used.
- Different foods receive different estimates; higher displayed scores mean healthier choices. Scores are heuristic, not a validated medical standard.
- The daily number is the quantity-weighted average of individual food scores.

This is a transparent rule-based heuristic, not machine learning and not a medical standard. A food name may not describe the exact recipe.

## Estimation and accuracy
- Calories = stored calories per serving × quantity. The ±15% display is a rough uncertainty band, not a proven accuracy score.
- To test calorie estimates, collect weighed portions and reliable reference calorie values; calculate MAE (average absolute kcal error) and percentage error on a separate test set.
- To test the 0–20 score, have a qualified nutrition professional rate a sample and measure agreement. Until tested, say “prototype heuristic” rather than claiming a percentage accuracy.

## Main files
- `public/app.js`: score rules, live average, frontend interactions.
- `public/index.html`: Health-page score display.
- `public/style.css`: visual styling.
- `data/foods.json`: food names, categories/sections, calories and nutrient estimates.
- `server.js`: Express API and SQLite storage of users, foods and food logs.

## Nutrition score and automatic Mini Mingos prices
The Health page uses a transparent 0–20 estimate based on listed energy, protein, carbohydrates, fat, fibre and broad food-group/food-preparation clues. Higher scores mean more nutrient-dense under the prototype rules. The formula and limitations are documented in `HEALTH_SCORE_METHOD.md`; it is not clinically validated, and the app lacks reliable sodium, added-sugar and saturated-fat data.

Hostel Mess is treated as a fixed meal: students select the meal period, not individual dishes. The app uses a typical serving estimate for breakfast, lunch, dinner or snacks. Mini Mingos menu prices are stored in `data/foods.json` and added automatically when an item is logged. The prices are initial estimates, not a live verified price feed; see `data/PRICE_UPDATE_GUIDE.md` to update them after checking the current counter menu.

## Spending insights
The Expenses page now focuses on Mini Mingos spending only. It estimates month-end spend from the current month's daily average and identifies the highest-spend logged menu item. These are simple projections, not guarantees.

# Updating Mini Mingos menu prices

Mini Mingos prices are stored in `foods.json` in the `price` field for each item with `"source": "Mini Mingos"`. They are **initial estimates for the prototype, not verified live/current counter prices**. Public online listings are incomplete or outdated, so check the current menu board/receipt before treating a price as exact.

To update a price:
1. Open `data/foods.json`.
2. Find the item's name.
3. Change its numeric `price`, e.g. `"price": 45`.
4. Save the file and restart the server (`Ctrl+C`, then `npm.cmd start`).

The server synchronizes menu prices from this file on startup. New Mini Mingos purchases automatically use `price × quantity`; students do not type prices themselves. Hostel Mess is fixed at ₹0 in the expense tracker and uses a typical serving estimate by meal type.

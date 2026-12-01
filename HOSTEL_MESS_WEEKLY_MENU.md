# Hostel Mess Weekly Menu (editable sample)

CampusBite now retains the full Hostel Mess food catalogue, but the meal logger only shows foods scheduled for the selected weekday and meal. This prevents users from choosing any item from the entire catalogue on any day.

The default weekly timetable is an illustrative sample because the actual official hostel timetable was not supplied. Edit `HOSTEL_MESS_WEEKLY_MENU` in `public/app.js` to match the real menu. Food names must match `name` fields in `data/foods.json` exactly.

When logging a meal, students can select only the components served that day, and can log multiple components as separate entries if they ate them. Mini Mingos menu and price-based expense tracking remain separate and unchanged.

// CampusBite backend: Express (web server) + SQLite (database) + JWT (login tokens)
const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = 'change-this-secret';          // used to sign login tokens
const db = new Database('campusbite.db');       // creates the database file
const app = express();
app.use(express.json());
app.use(express.static('public'));              // serves the frontend files

// ---------- 1. DATABASE TABLES ----------
db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT, goal INTEGER DEFAULT 2200);
CREATE TABLE IF NOT EXISTS foods (id INTEGER PRIMARY KEY, name TEXT, source TEXT, section TEXT, cal REAL, pro REAL, carbs REAL, fat REAL, fibre REAL, price REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS logs  (id INTEGER PRIMARY KEY, user_id INTEGER, food_id INTEGER, meal TEXT, date TEXT, qty REAL DEFAULT 1, price REAL DEFAULT 0, status TEXT DEFAULT 'eaten');
CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY, user_id INTEGER, date TEXT NOT NULL, description TEXT NOT NULL, category TEXT DEFAULT 'Other', amount REAL NOT NULL CHECK(amount >= 0));
`);
// Keep menu nutrition and estimated Mini Mingos prices in one editable file: data/foods.json.
// Migrate older databases without deleting users' historical food logs.
const foodColumns = db.prepare('PRAGMA table_info(foods)').all().map(c => c.name);
if (!foodColumns.includes('price')) db.exec('ALTER TABLE foods ADD COLUMN price REAL DEFAULT 0');
const menuRows = require('./data/foods.json');
const findFood = db.prepare('SELECT id FROM foods WHERE name=? AND source=?');
const insertFood = db.prepare('INSERT INTO foods (name,source,section,cal,pro,carbs,fat,fibre,price) VALUES (?,?,?,?,?,?,?,?,?)');
const updateFood = db.prepare('UPDATE foods SET section=?,cal=?,pro=?,carbs=?,fat=?,fibre=?,price=? WHERE id=?');
const syncMenu = db.transaction(() => {
  for (const f of menuRows) {
    const existing = findFood.get(f.name, f.source);
    if (existing) updateFood.run(f.section || '', f.cal || 0, f.pro || 0, f.carbs || 0, f.fat || 0, f.fibre || 0, f.price || 0, existing.id);
    else insertFood.run(f.name, f.source, f.section || '', f.cal || 0, f.pro || 0, f.carbs || 0, f.fat || 0, f.fibre || 0, f.price || 0);
  }
});
syncMenu();
// Backfill older Mini Mingos logs that previously had no automatic price stored.
db.prepare(`UPDATE logs SET price=(SELECT foods.price * COALESCE(logs.qty,1) FROM foods WHERE foods.id=logs.food_id)
  WHERE price=0 AND food_id IN (SELECT id FROM foods WHERE source='Mini Mingos')`).run();

// ---------- 2. LOGIN / REGISTER ----------
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Fill all fields' });
  try {
    const r = db.prepare('INSERT INTO users (name,email,password) VALUES (?,?,?)').run(name, email.toLowerCase(), bcrypt.hashSync(password, 8));
    res.json({ token: jwt.sign({ id: r.lastInsertRowid }, SECRET) });
  } catch { res.status(400).json({ error: 'Email already registered' }); }
});
app.post('/api/login', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get((req.body.email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(req.body.password || '', u.password)) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: jwt.sign({ id: u.id }, SECRET) });
});
// middleware: runs before protected routes and finds out WHO is calling
function auth(req, res, next) {
  try { req.uid = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET).id; next(); }
  catch { res.status(401).json({ error: 'Please log in' }); }
}

// ---------- 3. DATA ROUTES ----------
app.get('/api/me', auth, (req, res) => {
  const user = db.prepare(
    'SELECT id, name, email, goal FROM users WHERE id = ?'
  ).get(req.uid);

  if (!user) {
    return res.status(401).json({ error: 'Please log in again' });
  }

  return res.json(user);
});
app.get('/api/foods', auth, (req, res) => res.json(db.prepare('SELECT * FROM foods ORDER BY source, section, name').all()));

// all logs of one day, joined with food info
app.get('/api/day/:date', auth, (req, res) => res.json(db.prepare(
  `SELECT logs.*, foods.name, foods.source, foods.cal*logs.qty AS cal, foods.pro*logs.qty AS pro, foods.carbs*logs.qty AS carbs,
          foods.fat*logs.qty AS fat, foods.fibre*logs.qty AS fibre
   FROM logs LEFT JOIN foods ON foods.id=logs.food_id WHERE user_id=? AND date=?`).all(req.uid, req.params.date)));

app.post('/api/log', auth, (req, res) => {
  const { food_id, meal, date, qty, status } = req.body;
  const quantity = Number(qty) > 0 ? Number(qty) : 1;
  const food = food_id ? db.prepare('SELECT id,source,price FROM foods WHERE id=?').get(food_id) : null;
  if (status !== 'skipped' && !food) return res.status(400).json({ error: 'Choose a valid menu item.' });
  // Prices are taken from the app-owned menu data, never typed by the student.
  const totalPrice = food && food.source === 'Mini Mingos' ? Number(food.price || 0) * quantity : 0;
  db.prepare('INSERT INTO logs (user_id,food_id,meal,date,qty,price,status) VALUES (?,?,?,?,?,?,?)')
    .run(req.uid, food_id || null, meal, date, quantity, totalPrice, status || 'eaten');
  res.json({ ok: true, price: totalPrice });
});
app.delete('/api/log/:id', auth, (req, res) => {
  db.prepare('DELETE FROM logs WHERE id=? AND user_id=?').run(req.params.id, req.uid);
  res.json({ ok: true });
});

// calories + spend per day for the last N days (for charts)
app.get('/api/stats/:days', auth, (req, res) => res.json(db.prepare(
  `SELECT logs.date, SUM(foods.cal*logs.qty) AS cal, SUM(foods.pro*logs.qty) AS pro, SUM(logs.price) AS spend
   FROM logs LEFT JOIN foods ON foods.id=logs.food_id
   WHERE user_id=? AND status='eaten' AND date >= date('now', ?) GROUP BY logs.date ORDER BY logs.date`)
  .all(req.uid, `-${+req.params.days} day`)));

// every purchase (anything with a price) for the expenses page
app.get('/api/expenses/:days', auth, (req, res) => res.json(db.prepare(
  `SELECT logs.id, logs.date, logs.meal, logs.price, foods.name, foods.source, 'menu' AS type
   FROM logs JOIN foods ON foods.id=logs.food_id
   WHERE logs.user_id=? AND logs.price>0 AND foods.source='Mini Mingos' AND logs.date >= date('now', ?)
   ORDER BY logs.date DESC`).all(req.uid, `-${+req.params.days} day`)));

// ---------- 4. CAMPUSBITE CHAT ASSISTANT ----------
// Works without an API key using local rules; optional Claude API enhances replies.
app.post('/api/ai', auth, async (req, res) => {
  const q = String(req.body.question || '').trim();
  if (!q) return res.status(400).json({ error: 'Please type a question first.' });

  const rows = db.prepare(`SELECT logs.date, logs.meal, logs.status, logs.price, logs.qty,
      foods.name, foods.source, foods.cal*logs.qty AS cal, foods.pro*logs.qty AS pro,
      foods.carbs*logs.qty AS carbs, foods.fat*logs.qty AS fat, foods.fibre*logs.qty AS fibre
    FROM logs LEFT JOIN foods ON foods.id=logs.food_id
    WHERE logs.user_id=? AND logs.date >= date('now','-30 day') ORDER BY logs.date`).all(req.uid);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const lower = q.toLowerCase();
  const sum = (items, key) => Math.round(items.reduce((total, item) => total + (Number(item[key]) || 0), 0));
  const eaten = rows.filter(r => r.status === 'eaten');
  const todayRows = rows.filter(r => r.date === today);
  const todayEaten = todayRows.filter(r => r.status === 'eaten');
  const recent7 = rows.filter(r => (Date.parse(today) - Date.parse(r.date)) / 86400000 <= 7);
  const recent7Eaten = recent7.filter(r => r.status === 'eaten');
  const monthRows = rows;
  let answer;

  // Optional AI provider. If the key/network/provider fails, the local assistant below still answers.
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 500,
          system: `You are CampusBite's concise student food, nutrition and spending helper. Today is ${today}. Use only these logged records and clearly call nutrition values estimates. If records do not answer the question, say so. Records: ${JSON.stringify(rows)}`,
          messages: [{ role: 'user', content: q }] })
      });
      if (response.ok) {
        const payload = await response.json();
        const text = payload.content?.find(part => part.type === 'text')?.text;
        if (text) return res.json({ answer: text });
      }
    } catch (e) { /* use offline responses below */ }
  }

  if (/\b(hi|hello|hey|namaste)\b/.test(lower)) {
    answer = `Hi ${db.prepare('SELECT name FROM users WHERE id=?').get(req.uid)?.name || 'there'}! I can help with your logged meals, estimated nutrition and Mini Mingos spending. Try asking “calories today”, “protein this week”, “spending this month”, or “what meals have I not reported?”`;
  } else if (/not reported|unreported|which meals|missing meal/.test(lower)) {
    const done = new Set(todayRows.map(r => r.meal));
    const missing = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'].filter(m => !done.has(m));
    answer = `Meals not reported for today: ${missing.join(', ') || 'none — all meal slots have an entry'}. This only checks your app log; it cannot tell whether you actually ate.`;
  } else if (/skip|skipped/.test(lower)) {
    answer = `You marked ${rows.filter(r => r.status === 'skipped').length} meal slot(s) as skipped in the last 30 days. This reflects your logs only.`;
  } else if (/spend|spent|cost|expense|mingos|money|price/.test(lower)) {
    const periodRows = /today|today's/.test(lower) ? todayRows : /week|7 day|7-day/.test(lower) ? recent7 : monthRows;
    const period = /today|today's/.test(lower) ? 'today' : /week|7 day|7-day/.test(lower) ? 'the last 7 days' : 'the last 30 days';
    answer = `Your logged Mini Mingos spending for ${period} is ₹${sum(periodRows, 'price')}. Only purchases logged in CampusBite are included; unlogged purchases won't appear.`;
  } else if (/protein/.test(lower)) {
    const periodRows = /today/.test(lower) ? todayEaten : /week|7 day|7-day/.test(lower) ? recent7Eaten : eaten;
    const period = /today/.test(lower) ? 'today' : /week|7 day|7-day/.test(lower) ? 'the last 7 days' : 'the last 30 days';
    answer = `Your estimated protein from logged meals in ${period} is ${sum(periodRows, 'pro')} g. This is only as accurate as the food data, serving sizes and logs.`;
  } else if (/carb/.test(lower)) {
    const periodRows = /today/.test(lower) ? todayEaten : /week|7 day|7-day/.test(lower) ? recent7Eaten : eaten;
    const period = /today/.test(lower) ? 'today' : /week|7 day|7-day/.test(lower) ? 'the last 7 days' : 'the last 30 days';
    answer = `Your estimated carbohydrates from logged meals in ${period} are ${sum(periodRows, 'carbs')} g.`;
  } else if (/fibre|fiber/.test(lower)) {
    const periodRows = /today/.test(lower) ? todayEaten : /week|7 day|7-day/.test(lower) ? recent7Eaten : eaten;
    const period = /today/.test(lower) ? 'today' : /week|7 day|7-day/.test(lower) ? 'the last 7 days' : 'the last 30 days';
    answer = `Your estimated fibre from logged meals in ${period} is ${sum(periodRows, 'fibre')} g.`;
  } else if (/fat/.test(lower)) {
    answer = `Your estimated fat from logged meals today is ${sum(todayEaten, 'fat')} g.`;
  } else if (/calor|energy|intake/.test(lower)) {
    const periodRows = /week|7 day|7-day/.test(lower) ? recent7Eaten : /month|30 day|30-day/.test(lower) ? eaten : todayEaten;
    const period = /week|7 day|7-day/.test(lower) ? 'the last 7 days' : /month|30 day|30-day/.test(lower) ? 'the last 30 days' : 'today';
    answer = `Your logged food adds up to about ${sum(periodRows, 'cal')} kcal for ${period} (estimate). If the result is zero, check that you have logged foods and marked them as eaten.`;
  } else if (/what did i eat|meals today|foods today|show.*meal/.test(lower)) {
    answer = todayEaten.length ? `Foods logged as eaten today: ${todayEaten.map(r => `${r.name || 'Food'} (${r.meal}, ×${r.qty || 1})`).join(', ')}.` : 'You have no foods marked as eaten in today’s log yet.';
  } else if (/help|what can you do|suggest/.test(lower)) {
    answer = 'I can summarise your CampusBite records. Try: “calories today”, “protein this week”, “fibre today”, “how much did I spend this month?”, “what did I eat today?”, or “which meals have I not reported?” Nutrition and prices are estimates and only logged records are counted.';
  } else {
    answer = 'I can answer questions about your CampusBite logs, estimated nutrition and Mini Mingos spending. Try “calories today”, “protein this week”, “fibre today”, “spending this month”, or “which meals have I not reported?” For general questions, this offline version may not know the answer unless an AI API key is configured.';
  }
  return res.json({ answer });
});

app.listen(3000, () => console.log('CampusBite running → http://localhost:3000'));

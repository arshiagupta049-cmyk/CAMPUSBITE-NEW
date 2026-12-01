// CampusBite frontend. Plain JavaScript: it talks to the server using fetch().
let token = localStorage.getItem('token'), me = null, foods = [], currentMeal = '';
const $ = id => document.getElementById(id);
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const dateToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const CAL_UNCERTAINTY = 0.15; // preparation and portion sizes vary
const calorieRange = n => { const v = Math.round(n || 0); return `${v} ± ${Math.round(v * CAL_UNCERTAINTY)} kcal`; };
// Nutrition score: estimated per serving from the food's listed macros and category.
// 20 = more nutrient-dense; 0 = less nutrient-dense. Not a medical rating.
function foodHealthScore(f) {
  if (!f) return { score: 0, label: 'Insufficient nutrition data', breakdown: 'Nutrition data unavailable' };
  const name = String(f.name || '').toLowerCase();
  const section = String(f.section || '').toLowerCase();
  const n = `${name} ${section}`;
  const cal = Math.max(0, Number(f.cal) || 0);
  const protein = Math.max(0, Number(f.pro) || 0);
  const carbs = Math.max(0, Number(f.carbs) || 0);
  const fat = Math.max(0, Number(f.fat) || 0);
  const fibre = Math.max(0, Number(f.fibre) || 0);
  // Components use serving-level estimates. Carbohydrates are not penalised just for being carbs.
  const proteinPts = Math.min(4, protein / 5);          // up to +4 for ~20 g protein
  const fibrePts = Math.min(4, fibre * 0.8);            // up to +4 for ~5 g fibre
  let foodGroupPts = 0;
  if (/fruit|banana|apple|orange|papaya|watermelon|vegetable|greens|salad|palya|subzi|saagu|bhindi|okra|gobi|pumpkin|beans poriyal|kosambari/.test(n)) foodGroupPts += 3;
  if (/dal|lentil|channa|chana|rajma|bean|sprout|moong|karamani|sambar|rasam/.test(n)) foodGroupPts += 2.5;
  if (/oats|ragi|millet|whole.?grain|chapati|phulka|roti|brown rice/.test(n)) foodGroupPts += 1.5;
  if (/egg|chicken|fish|paneer|curd|yogurt|milk|buttermilk/.test(n)) foodGroupPts += 1.5;
  if (/fixed mess/.test(n)) foodGroupPts += 1;
  const complexCarbPts = carbs >= 10 && /oats|ragi|millet|whole.?grain|fruit|vegetable|dal|lentil|chana|bean|sprout|moong|chapati|phulka|roti/.test(n) ? 1.5 : 0;
  let penalties = 0;
  if (/ice cream|rasmalai|casata|chocolava|pastry|brownie|honey cake|tea cake|doughnut|donut|gulab jamun|cake|biscuits|cookie/.test(name)) penalties += 5;
  if (/lemonade|lemon ice tea|cold orange|cold chocolate|cold mocha|cold coffee|milk shake|milkshake|hot chocolate|can juice|soft drink|soda/.test(name)) penalties += 3;
  if (/poori|fries|potato pop|samosa|kachori|puff|vada|pakoda|pakora|deep.?fried|crispy/.test(name)) penalties += 3;
  if (/maggi|noodles|burger|pizza|alfredo|mac n cheese|cheese pasta|manchurian|jungli fungli/.test(name)) penalties += 2;
  if (/white rice|steamed rice|rice bath|biryani|puliyogare|lemon rice|pulao|fried rice/.test(name)) penalties += 0.5;
  if (fat >= 25) penalties += 2;
  else if (fat >= 16) penalties += 1;
  if (cal >= 650 && /snack|beverage|dessert|pastry|burger|fries|maggi/.test(n)) penalties += 1;
  // Start at 8, add nutrient/food-group evidence, then subtract treat/frying/fat signals.
  const raw = 8 + proteinPts + fibrePts + foodGroupPts + complexCarbPts - penalties;
  const score = Math.max(0, Math.min(20, Math.round(raw)));
  const label = score >= 16 ? 'More nutrient-dense' : score >= 12 ? 'Moderate nutrient value' : score >= 8 ? 'Mixed; recipe matters' : 'Less nutrient-dense';
  const breakdown = `Protein +${proteinPts.toFixed(1)} · Fibre +${fibrePts.toFixed(1)} · Food groups +${(foodGroupPts + complexCarbPts).toFixed(1)} · Recipe/fat penalties −${penalties.toFixed(1)}`;
  return { score, label, breakdown };
}
function scorePill(score) { return `<span class="badge">${score}/20 · ${score >= 16 ? 'More nutrient-dense' : score >= 12 ? 'Moderate' : score >= 8 ? 'Mixed' : 'Less nutrient-dense'}</span>`; }
function foodForLog(l) { return foods.find(f => f.id === l.food_id) || { name: l.name, section: '', pro: l.pro, fibre: l.fibre }; }
function balanceBadge(l) { return scorePill(foodHealthScore(foodForLog(l)).score); }

// helper: call the server with the login token attached
async function api(url, method = 'GET', body) {
  const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) });
  if (r.status === 401 && token) return logout();
  return r.json();
}

// ---------- login / register ----------
async function auth(kind) {
  const d = await api('/' + kind, 'POST', { name: $('name').value, email: $('email').value, password: $('pw').value });
  if (d.error) return $('err').textContent = d.error;
  token = d.token; localStorage.setItem('token', token); start();
}
function logout() { localStorage.removeItem('token'); token = null; location.reload(); }

async function start() {
  if (!token) return $('loginBox').classList.remove('hidden');
  me = await api('/me'); if (!me || me.error) return logout();
  foods = await api('/foods');
  $('loginBox').classList.add('hidden'); $('appBox').classList.remove('hidden');
  $('date').value = dateToday(); show('today');
}

// ---------- switching pages ----------
function show(page) {
  ['today', 'history', 'expenses', 'health', 'ai'].forEach(p => { $(p).classList.toggle('hidden', p != page); $('t-' + p).classList.toggle('on', p == page); });
  if (page == 'today') loadToday(); if (page == 'history') loadHistory(7); if (page == 'expenses') loadExpenses(); if (page == 'health') loadHealth(); if (page == 'ai') initAI();
}

// ---------- TODAY page ----------
async function loadToday() {
  const date = $('date').value, logs = await api('/day/' + date);
  const h = new Date().getHours();
  $('dateText').textContent = new Date(date).toDateString().toUpperCase();
  $('hello').textContent = (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + ', ' + me.name;
  const eaten = logs.filter(l => l.status == 'eaten'), sum = (a, k) => Math.round(a.reduce((s, l) => s + (l[k] || 0), 0));
  const skipped = MEALS.filter(m => logs.some(l => l.meal == m && l.status == 'skipped'));
  const reported = MEALS.filter(m => logs.some(l => l.meal == m));
  const cal = sum(eaten, 'cal');
  const weightedScore = eaten.length ? Math.round(eaten.reduce((s, l) => s + foodHealthScore(foodForLog(l)).score * (Number(l.qty) || 1), 0) / eaten.reduce((s, l) => s + (Number(l.qty) || 1), 0)) : '—';
  $('counters').innerHTML = [['Consumed (estimate)', calorieRange(cal)], ['Food score (0–20)', weightedScore === '—' ? '—' : `${weightedScore}/20`], ['Foods logged', eaten.length], ['Skipped', skipped.length], ['Not reported', MEALS.length - reported.length], ['Spent', '₹' + sum(logs, 'price')]]
    .map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join('');
  $('meals').innerHTML = MEALS.map(m => {
    const items = logs.filter(l => l.meal == m);
    const state = items.length ? (items[0].status == 'skipped' ? 'Skipped' : 'Logged') : 'Not reported';
    return `<div class="card"><div class="meal"><h3>${m}</h3><span class="badge">${state}</span></div>
      ${items.map(l => `<div class="row"><span>${l.name || 'Skipped meal'} ${l.qty > 1 ? '×' + l.qty : ''} <span class="mut">${l.source || ''}</span> ${l.status === 'eaten' ? balanceBadge(l) : ''}</span>
        <span>${calorieRange(l.cal)} <button class="ghost" onclick="del(${l.id})">✕</button></span></div>`).join('')}
      <div class="meal" style="margin-top:10px"><b>${calorieRange(sum(items, 'cal'))}</b>
      <span><button class="ghost" onclick="skip('${m}')">Skip</button> <button onclick="openLog('${m}')">+ Log meal</button></span></div></div>`;
  }).join('');
  const goals = { pro: 110, carbs: 280, fat: 65, fibre: 30 };
  $('macros').innerHTML = Object.entries(goals).map(([k, g]) => `<div class="meal"><span>${k.toUpperCase()}</span><span>${sum(eaten, k)} / ${g} g</span></div>
    <div class="bar"><i style="width:${Math.min(100, sum(eaten, k) / g * 100)}%"></i></div>`).join('');
}

// ---------- log meal popup ----------
function openLog(meal) { currentMeal = meal; $('dlgTitle').textContent = 'Log ' + meal; fillFoods(); $('dlg').showModal(); }
// Fixed weekly hostel-mess timetable. Only foods scheduled for the selected
// weekday and meal are offered in the logger. Edit this timetable to match the
// actual hostel menu; these are illustrative defaults, not an official timetable.
const HOSTEL_MESS_WEEKLY_MENU = {
  Monday: {
    Breakfast: ['Idly (2 pieces)', 'Sambar', 'Chutney', 'Banana'],
    Lunch: ['White Rice (1 serving)', 'Channa Dal Tadka', 'Aloo Gobi Dry Subzi', 'Green Salad', 'Buttermilk (1 glass)'],
    Dinner: ['Steamed Rice', 'Dal Tadka', 'Fry Bhindi Dry', 'Beans Poriyal'],
    Snacks: ['Cut Fruits', 'Lemon Tea']
  },
  Tuesday: {
    Breakfast: ['Poha', 'Sprouts', 'Coffee', 'Fresh Cut Fruits'],
    Lunch: ['White Rice (1 serving)', 'Pumpkin Sambar', 'Karamani Subzi', 'Kosambari', 'Papad (1 piece)'],
    Dinner: ['Puliyogare', 'Masoor Dal Tadka', 'Aloo Gobi Dry', 'Green Salad'],
    Snacks: ['Veg Sub', 'Lemon Tea']
  },
  Wednesday: {
    Breakfast: ['Set Dosa (2 pieces)', 'Coconut Chutney', 'Sambar', 'Milk (1 glass)'],
    Lunch: ['White Rice (1 serving)', 'Dal Tadka', 'Kadai Vegetable', 'Plain Rasam', 'Buttermilk (1 glass)'],
    Dinner: ['Veg Soyabean Pulao', 'Paneer Bhurji', 'Green Salad'],
    Snacks: ['Cut Fruits', 'Badam Milk']
  },
  Thursday: {
    Breakfast: ['Methi Paratha', 'Aloo Pallya', 'Red Chutney', 'Coffee'],
    Lunch: ['Chapati (1 piece)', 'Paneer Butter Masala', 'Green Salad', 'Plain Rasam'],
    Dinner: ['Lemon Rice', 'Chana Dal Tadka', 'Beans Poriyal', 'Curd Rice'],
    Snacks: ['Kachori', 'Lemon Tea']
  },
  Friday: {
    Breakfast: ['Masala Dosa', 'Sambar', 'Chutney', 'Banana'],
    Lunch: ['White Rice (1 serving)', 'Black Channa Palya', 'Baigan Ka Bharta', 'Kosambari', 'Buttermilk (1 glass)'],
    Dinner: ['Bisibele Bath', 'Dal Tadka', 'Fry Bhindi Dry'],
    Snacks: ['Cut Fruits', 'Milk (1 glass)']
  },
  Saturday: {
    Breakfast: ['Rava Idly (2 pieces)', 'Sambar', 'Chutney', 'Fresh Cut Fruits'],
    Lunch: ['Vegetable Biryani', 'Green Salad', 'Curd Rice', 'Papad (1 piece)'],
    Dinner: ['Paneer Biryani', 'Green Salad', 'Plain Rasam'],
    Snacks: ['Pav Bhaji', 'Lemon Tea']
  },
  Sunday: {
    Breakfast: ['Poori (2 pieces)', 'Chana Masala', 'Onion Slice', 'Coffee'],
    Lunch: ['White Rice (1 serving)', 'Green Moong Subzi', 'Kadi Pakodi', 'Green Salad', 'Buttermilk (1 glass)'],
    Dinner: ['Rice Bath', 'Palak Paneer', 'Green Salad'],
    Snacks: ['Ice Cream', 'Cut Fruits']
  }
};

function fillFoods() {
  const src = $('src').value;
  const isMess = src === 'Hostel Mess';
  $('foodPicker').classList.remove('hidden');
  $('messFixedNote').classList.toggle('hidden', !isMess);
  $('pricePreview').classList.toggle('hidden', isMess);
  if (isMess) {
    const dateValue = $('date').value || dateToday();
    const date = new Date(dateValue + 'T12:00:00');
    const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()];
    const scheduledNames = (HOSTEL_MESS_WEEKLY_MENU[dayName] && HOSTEL_MESS_WEEKLY_MENU[dayName][currentMeal]) || [];
    const scheduledFoods = foods.filter(f => f.source === 'Hostel Mess' && scheduledNames.includes(f.name));
    $('food').innerHTML = scheduledFoods.map(f => `<option value="${f.id}">${f.name} · ${calorieRange(f.cal)} · score ${foodHealthScore(f).score}/20</option>`).join('');
    $('messFixedNote').textContent = `${dayName}'s fixed hostel menu for ${currentMeal}. Only items scheduled for this day are shown. This is an editable sample timetable—update HOSTEL_MESS_WEEKLY_MENU in public/app.js to match your actual mess menu.`;
  } else {
    $('food').innerHTML = foods.filter(f => f.source === 'Mini Mingos').map(f => `<option value="${f.id}">${f.name} (${calorieRange(f.cal)} · score ${foodHealthScore(f).score}/20 · ₹${Number(f.price || 0)})</option>`).join('');
    updatePricePreview();
  }
}
function updatePricePreview() {
  const f = foods.find(x => x.id === Number($('food').value));
  const qty = Math.max(0, Number($('qty').value) || 1);
  if (!f || f.source !== 'Mini Mingos') { $('pricePreview').textContent = ''; return; }
  $('pricePreview').textContent = `Estimated menu price: ₹${Number(f.price || 0)} each · ₹${(Number(f.price || 0) * qty).toFixed(0)} total. Price is preloaded by CampusBite; confirm against the current counter menu.`;
}
async function saveLog() {
  const qty = Number($('qty').value);
  if (!Number.isFinite(qty) || qty <= 0) return alert('Please enter a quantity greater than zero.');
  const foodId = Number($('food').value);
  if (!foodId) return alert('No menu item is available for this selection.');
  await api('/log', 'POST', { food_id: foodId, meal: currentMeal, date: $('date').value, qty });
  $('dlg').close(); loadToday();
}
async function skip(meal) { await api('/log', 'POST', { meal, date: $('date').value, status: 'skipped' }); loadToday(); }
async function del(id) { await api('/log/' + id, 'DELETE'); loadToday(); }

// ---------- HISTORY page (chart) ----------
let calChart, spendChart;
async function loadHistory(days) {
  const d = await api('/stats/' + days);
  calChart?.destroy();
  calChart = new Chart($('calChart'), { type: 'bar', data: { labels: d.map(x => x.date.slice(5)), datasets: [{ label: 'kcal', data: d.map(x => Math.round(x.cal)), backgroundColor: '#c2410c' }] } });
}

// ---------- EXPENSES page ----------
async function loadExpenses() {
  const d = await api('/expenses/30'), t = dateToday(), total = a => a.reduce((s, x) => s + Number(x.price || 0), 0);
  const today = d.filter(x => x.date === t);
  const week = d.filter(x => (new Date(t) - new Date(x.date)) / 864e5 < 7);
  const monthStart = t.slice(0, 7);
  const month = d.filter(x => x.date.slice(0, 7) === monthStart);
  const dayOfMonth = Number(t.slice(8, 10));
  const daysInMonth = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)), 0).getDate();
  const projection = dayOfMonth ? Math.round(total(month) / dayOfMonth * daysInMonth) : 0;
  $('spendStats').innerHTML = [['Today', today], ['This week', week], ['Last 30 days', d]].map(([a,b]) => `<div class="stat"><small>${a}</small><b>₹${total(b).toFixed(0)}</b></div>`).join('');
  const byDay = {}; d.forEach(x => byDay[x.date] = (byDay[x.date] || 0) + Number(x.price || 0));
  const days = Object.keys(byDay).sort();
  spendChart?.destroy();
  spendChart = new Chart($('spendChart'), { type: 'line', data: { labels: days.map(x => x.slice(5)), datasets: [{ label: 'Mini Mingos spend (₹)', data: days.map(x => byDay[x]), borderColor: '#c2410c' }] } });
  const itemSpend = {}; d.forEach(x => itemSpend[x.name] = (itemSpend[x.name] || 0) + Number(x.price || 0));
  const top = Object.entries(itemSpend).sort((a,b) => b[1]-a[1])[0];
  $('spendInsights').innerHTML = `<div class="meal"><span><b>Estimated month-end spend</b><br><small class="mut">Based on your current month's average per day</small></span><b>₹${projection}</b></div><div class="meal"><span><b>Highest-spend menu item</b><br><small class="mut">Based on logged Mini Mingos purchases</small></span><b>${top ? `${top[0]} · ₹${top[1].toFixed(0)}` : 'No purchases yet'}</b></div><p class="mut">Mini Mingos prices are preloaded estimates in data/foods.json, not a verified live price feed. Update that file when the counter menu changes.</p>`;
  $('expList').innerHTML = d.map(x => `<div class="row"><span>${x.name || 'Menu item'} <span class="mut">${x.date} · ${x.meal}</span></span><span><b>₹${Number(x.price).toFixed(2)}</b></span></div>`).join('') || '<p class="mut">No Mini Mingos purchases logged yet. Logging a menu item automatically adds its preloaded price.</p>';
}

// ---------- NUTRITION & WELLBEING ----------
function saveHealthProfile() {
  const h = Number($('heightCm').value), w = Number($('weightKg').value);
  if (!h || !w || h < 50 || h > 250 || w < 10 || w > 300) {
    $('bmiResult').textContent = 'Enter a valid height and weight, or leave the profile blank.';
    return;
  }
  localStorage.setItem('cb_height_cm', String(h));
  localStorage.setItem('cb_weight_kg', String(w));
  const bmi = w / ((h / 100) ** 2);
  $('bmiResult').textContent = `BMI: ${bmi.toFixed(1)}. This is only a screening measure, not a diagnosis or a calorie target. For anyone under 18, adult BMI categories should not be used; a clinician can interpret age-specific growth charts.`;
}
async function loadHealth() {
  $('heightCm').value = localStorage.getItem('cb_height_cm') || '';
  $('weightKg').value = localStorage.getItem('cb_weight_kg') || '';
  if ($('heightCm').value && $('weightKg').value) saveHealthProfile();
  const date = $('date').value || dateToday();
  const todayLogs = await api('/day/' + date);
  const eaten = todayLogs.filter(l => l.status === 'eaten');
  const sum = (a, k) => Math.round(a.reduce((s, l) => s + (Number(l[k]) || 0), 0));
  const avgScore = eaten.length
    ? Math.round(eaten.reduce((s, l) => s + foodHealthScore(foodForLog(l)).score * (Number(l.qty) || 1), 0) /
      eaten.reduce((s, l) => s + (Number(l.qty) || 1), 0))
    : null;
  $('healthStats').innerHTML = [
    ['Foods logged', eaten.length],
    ['Today’s food score', avgScore === null ? '—' : `${avgScore}/20`],
    ['Calories (estimate)', calorieRange(sum(eaten,'cal'))]
  ].map(([k,v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join('');

  const scorePanel = $('healthScore');
  if (scorePanel) {
    const pct = avgScore === null ? 0 : avgScore / 20 * 100;
    scorePanel.innerHTML = `<div class="meal"><b>${avgScore === null ? 'Log food to begin' : `Daily average: ${avgScore}/20`}</b><span>${avgScore === null ? 'No data yet' : avgScore >= 16 ? 'More nutrient-dense choices' : avgScore >= 12 ? 'Moderate nutrient value' : avgScore >= 8 ? 'Mixed nutrition profile' : 'Lower nutrient density; recipes matter'}</span></div>
      <div class="bar"><i style="width:${pct}%;background:${avgScore !== null && avgScore >= 13 ? '#0f766e' : '#c2410c'}"></i></div>
      <div class="meal"><small>0 · Less nutrient-dense</small><small>20 · More nutrient-dense</small></div>
      <p class="mut">Higher means more nutrient-dense under this simple estimate. Recipes and portions vary; this is not a medical rating.</p>`;
  }

  $('healthLog').innerHTML = eaten.length ? eaten.map(l => {
    const h = foodHealthScore(foodForLog(l));
    return `<div class="row"><span>${l.name || 'Food'} × ${l.qty || 1}<br><span class="mut">${h.label}</span><br><small class="mut">${h.breakdown}</small></span><b>${h.score}/20</b></div>`;
  }).join('') : '<p class="mut">Log a meal to start your food-score history.</p>';

  const skipped = todayLogs.filter(l => l.status === 'skipped');
  const groups = new Set(eaten.map(l => {
    const n = `${l.name || ''} ${l.section || ''}`.toLowerCase();
    if (/fruit|banana|apple|orange/.test(n)) return 'fruit';
    if (/vegetable|salad|sambar|rasam|palya|subzi|saagu/.test(n)) return 'vegetables';
    if (/dal|chana|channa|sprout|bean|paneer|milk|curd|chicken|egg/.test(n)) return 'protein';
    if (/rice|chapati|dosa|idly|poha|bread|pasta|maggi|noodle|paratha/.test(n)) return 'grains';
    if (/nut|almond|peanut/.test(n)) return 'nuts';
    return 'other';
  }));
  const alerts = [];
  if (skipped.length) alerts.push('You marked a meal as skipped. If you are hungry, it is okay to eat; this app is not asking you to compensate or restrict later.');
  if (eaten.length && groups.size < 3) alerts.push('Your logged foods show limited variety so far. When convenient, consider adding a different food group such as fruit, vegetables, pulses, or dairy/alternatives.');
  if (!eaten.length) alerts.push('No foods logged for this date yet. An empty log does not mean you have eaten nothing.');
  alerts.push('The 0–20 score estimates protein, fibre, carbohydrate sources, fat, energy and food type per serving. Recipes, oil, portion sizes and missing ingredients can change the result. It is not a medical rating.');
  $('safeAlerts').innerHTML = alerts.map(a => `<p>${a}</p>`).join('');
}

// ---------- AI page ----------
function initAI() {
  $('chips').innerHTML = ['How many calories did I consume today?', 'How much protein did I get this week?', 'How much did I spend this month?', 'Which meals have I not reported?']
    .map(q => `<span class="chip" onclick="$('q').value=this.textContent;ask()">${q}</span>`).join('');
}
async function ask() {
  const q = $('q').value.trim();
  if (!q) return;
  const userBubble = document.createElement('div');
  userBubble.className = 'm u';
  userBubble.textContent = q;
  $('chat').appendChild(userBubble);
  $('q').value = '';
  const pending = document.createElement('div');
  pending.className = 'm b';
  pending.textContent = 'Thinking…';
  $('chat').appendChild(pending);
  try {
    const r = await api('/ai', 'POST', { question: q });
    pending.textContent = r && r.answer ? r.answer : (r && r.error ? r.error : 'I could not get a reply. Please try again.');
  } catch (err) {
    pending.textContent = 'Could not reach the CampusBite server. Make sure npm.cmd start is running, then refresh the page and try again.';
  }
  $('chat').scrollTop = $('chat').scrollHeight;
}
start();

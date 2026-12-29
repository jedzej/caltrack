/* ---------- Analizy: pure calculations ---------- */
// Per muscle group (EX_GROUPS order, no cardio): in how many workouts in [from, to] it had working sets, and how many.
function groupCounts(workouts, groupOf, from, to) {
  const out = new Map(EX_GROUPS.filter(g => g[0] !== 'kardio').map(([g, label]) => [g, { g, label, workouts: 0, sets: 0 }]));
  for (const w of workouts) {
    if (w.deleted || w.date < from || w.date > to) continue;
    const seen = new Set();
    for (const it of w.items) { const o = out.get(groupOf(it.ex)), n = workSets(it.sets).length; if (!o || !n) continue; o.sets += n; seen.add(o); }
    for (const o of seen) o.workouts++;
  }
  return [...out.values()];
}
// Muscle groups by day in [from, to]: every day as a column, every group with working sets in the range as a row (EX_GROUPS
// order), with the working sets of all its exercises on each day.
function groupGrid(workouts, groupOf, from, to) {
  const days = []; for (let k = from; k <= to; k = addDays(k, 1)) days.push(k);
  const m = new Map();
  for (const w of workouts) {
    if (w.deleted || w.date < from || w.date > to) continue;
    for (const it of w.items) {
      const n = workSets(it.sets).length, g = groupOf(it.ex); if (!n || !g) continue;
      const r = m.get(g) || { g, total: 0, by: {} }; r.total += n; r.by[w.date] = (r.by[w.date] || 0) + n; m.set(g, r);
    }
  }
  return { days, rows: EX_GROUPS.filter(([g]) => m.has(g)).map(([g, label]) => ({ ...m.get(g), label })) };
}
// Records in [from, to]: exercises tracked as kg × reps whose best estimated 1RM in the range beats the best before it.
// [{ ex, date, e1rm, prev }], biggest gain first.
function rangeRecords(workouts, typeOf, from, to) {
  const best = new Map();   // ex -> { before, in, date }
  for (const w of workouts) {
    if (w.deleted || w.date > to) continue;
    for (const it of w.items) {
      if (typeOf(it.ex) !== 'wr') continue;
      const v = Math.max(0, ...it.sets.filter(s => s.done && s.type !== 'w').map(s => e1rm(s.kg, s.reps) || 0)); if (!v) continue;
      const b = best.get(it.ex) || { before: 0, in: 0, date: null }; best.set(it.ex, b);
      if (w.date < from) b.before = Math.max(b.before, v);
      else if (v > b.in) { b.in = v; b.date = w.date; }
    }
  }
  return [...best.entries()].filter(([, b]) => b.before > 0 && b.in > b.before)
    .map(([ex, b]) => ({ ex, date: b.date, e1rm: b.in, prev: b.before })).sort((a, b) => (b.e1rm / b.prev) - (a.e1rm / a.prev));
}
// Energy balance per day: eaten − needs (bal) and the planned one, goal − needs (plan); cum: the balance summed over the
// counted days so far, and kg: what it amounts to in body weight (7700 kcal/kg). A day without needs or not counted (no
// entries, today before its last meal) has bal null and adds nothing.
// days: [{ k, kcal, counted }], needs[i]: kcal or null, goals[i]: the day's kcal goal or null.
function balanceSeries(days, needs, goals) {
  let cum = 0;
  return days.map((d, i) => {
    const n = needs[i] > 0 ? needs[i] : null, bal = n != null && d.counted ? d.kcal - n : null;
    if (bal != null) cum += bal;
    return { k: d.k, bal, plan: n != null && goals[i] > 0 ? goals[i] - n : null, cum, kg: cum / 7700 };
  });
}
// One product: its barcode, own product or name + brand.
const foodKey = e => e.code ? 'c:' + e.code : e.customId ? 'u:' + e.customId : 'n:' + (e.name || '').trim().toLowerCase() + '|' + (e.brand || '').trim().toLowerCase();
// What each product does to a day, all products at once. devs: [{ k, dev }] for counted days with a goal (dev = eaten kcal −
// goal). Model: dev = mean + weekday + Σ effect of each product eaten that day, fitted by ridge regression (every effect pulled
// towards 0 by `lambda` pseudo-days, so a product seen on 3 days gets a small, unsure effect and a frequent one without
// influence ends near 0; products eaten together share the blame). Products on at least minDays and missing on at least 2 days.
// Bootstrap over days (seeded, so the result is stable) gives how sure each effect is (conf: share of resamples with the same
// sign) and whether the product changes the day by more or less than its own kcal (more: it pulls other food along; less: it
// replaces other food; else it just adds its kcal). Returns { n, mean, foods: [{ id, name, brand, days, kcal, effect, conf,
// own: 'more' | 'less' | 'adds', with: the product it is nearly always eaten with, or null }] }.
const FOOD_LAMBDA = 1, FOOD_WD_LAMBDA = 1, FOOD_BOOT = 200;
function foodEffects(entries, devs, minDays, boots) {
  const B = boots == null ? FOOD_BOOT : boots, idx = new Map(devs.map((d, i) => [d.k, i])), n = devs.length, m = new Map();
  for (const e of entries) {
    const i = idx.get(e.date); if (i == null || e.deleted || e.planned) continue;
    const id = foodKey(e), x = m.get(id) || { id, name: e.name, brand: e.brand || '', on: new Map() };
    x.on.set(i, (x.on.get(i) || 0) + entryNutrition(e).kcal); m.set(id, x);
  }
  const foods = [...m.values()].filter(x => x.on.size >= (minDays || 3) && n - x.on.size >= 2);
  const mean = n ? devs.reduce((t, d) => t + d.dev, 0) / n : 0;
  if (n < 6 || !foods.length) return { n, mean, foods: [] };
  // columns: the products, then the 7 weekdays; X[i] lists the columns set on day i
  const P = foods.length, Q = P + 7, X = devs.map((d, i) => { const c = []; foods.forEach((f, j) => { if (f.on.has(i)) c.push(j); }); c.push(P + (parseKey(d.k).getDay() + 6) % 7); return c; });
  const lam = [...Array(P).fill(FOOD_LAMBDA), ...Array(7).fill(FOOD_WD_LAMBDA)];
  const fit = w => {   // w[i]: how many times day i is in the sample; ridge on centred columns
    let W = 0, ym = 0; const xm = new Float64Array(Q);
    for (let i = 0; i < n; i++) if (w[i]) { W += w[i]; ym += w[i] * devs[i].dev; for (const c of X[i]) xm[c] += w[i]; }
    ym /= W; for (let c = 0; c < Q; c++) xm[c] /= W;
    const A = new Float64Array(Q * Q), b = new Float64Array(Q);
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue;
      const y = devs[i].dev - ym, set = X[i];
      for (const c of set) { b[c] += w[i] * y; for (const c2 of set) A[c * Q + c2] += w[i]; }
    }
    for (let c = 0; c < Q; c++) { for (let c2 = 0; c2 < Q; c2++) A[c * Q + c2] -= W * xm[c] * xm[c2]; A[c * Q + c] += lam[c]; }
    // b was Σ w x y with y centred, so it is already Σ w (x − x̄)(y − ȳ); solve A β = b (Cholesky: A is symmetric positive definite)
    const L = new Float64Array(Q * Q);
    for (let r = 0; r < Q; r++) for (let c = 0; c <= r; c++) {
      let v = A[r * Q + c]; for (let k = 0; k < c; k++) v -= L[r * Q + k] * L[c * Q + k];
      L[r * Q + c] = r === c ? Math.sqrt(Math.max(v, 1e-9)) : v / L[c * Q + c];
    }
    const z = new Float64Array(Q), beta = new Float64Array(Q);
    for (let r = 0; r < Q; r++) { let v = b[r]; for (let k = 0; k < r; k++) v -= L[r * Q + k] * z[k]; z[r] = v / L[r * Q + r]; }
    for (let r = Q - 1; r >= 0; r--) { let v = z[r]; for (let k = r + 1; k < Q; k++) v -= L[k * Q + r] * beta[k]; beta[r] = v / L[r * Q + r]; }
    return beta;
  };
  const est = fit(new Array(n).fill(1)), own = foods.map(f => [...f.on.values()].reduce((t, v) => t + v, 0) / f.on.size);
  let seed = 0x9e3779b9 ^ n * 2654435761; const rnd = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const same = new Array(P).fill(0), more = new Array(P).fill(0), less = new Array(P).fill(0);
  for (let r = 0; r < B; r++) {
    const w = new Array(n).fill(0); for (let i = 0; i < n; i++) w[Math.floor(rnd() * n)]++;
    const bt = fit(w);
    for (let j = 0; j < P; j++) { if (Math.sign(bt[j]) === Math.sign(est[j])) same[j]++; if (bt[j] > own[j]) more[j]++; else less[j]++; }
  }
  // eaten mostly together with another, not everyday product (on 75%+ of its days): the two cannot be told apart well
  const withOf = f => { let best = null, bs = 0; for (const g of foods) { if (g === f || g.on.size > n / 2) continue; let c = 0; for (const i of f.on.keys()) if (g.on.has(i)) c++; if (c / f.on.size > bs) { bs = c / f.on.size; best = g; } } return bs >= 0.75 ? best.name : null; };
  return { n, mean, foods: foods.map((f, j) => ({ id: f.id, name: f.name, brand: f.brand, days: f.on.size, kcal: own[j], effect: est[j],
    conf: B ? same[j] / B : 0, own: B && more[j] / B >= 0.9 ? 'more' : B && less[j] / B >= 0.9 ? 'less' : 'adds', with: withOf(f) })) };
}
// Days that kept the plan vs the others (status: date -> 'ok' | 'over' | 'under'): per kind the number of days, the average
// kcal of each meal a day (0 on days without it) and the average grams of protein, fat and carbs a day with the share of kcal
// each gives (4 / 9 / 4 kcal per gram).
function planDayProfile(entries, status) {
  const mk = () => ({ n: 0, meals: Object.fromEntries(MEALS.map(m => [m, 0])), p: 0, f: 0, c: 0 });
  const g = { ok: mk(), off: mk() };
  for (const v of status.values()) g[v === 'ok' ? 'ok' : 'off'].n++;
  for (const e of entries) {
    const st = status.get(e.date); if (e.deleted || e.planned || !st) continue;
    const x = g[st === 'ok' ? 'ok' : 'off'], n = entryNutrition(e);
    if (e.meal in x.meals) x.meals[e.meal] += n.kcal;
    x.p += n.p; x.f += n.f; x.c += n.c;
  }
  for (const x of Object.values(g)) {
    if (!x.n) continue;
    for (const m in x.meals) x.meals[m] /= x.n;
    x.p /= x.n; x.f /= x.n; x.c /= x.n;
    const t = x.p * 4 + x.f * 9 + x.c * 4;
    x.share = { p: t ? x.p * 4 / t : 0, f: t ? x.f * 9 / t : 0, c: t ? x.c * 4 / t : 0 };
  }
  return g;
}
// Size of each meal in [from, to]: a meal = that meal's kcal (or grams of a macro, key p / f / c) on one day (days without it are skipped, not zeros; planned and
// deleted entries skipped; days in `skip` left out, e.g. today in progress). Per meal: n, mean, min, q1, median, q3, max
// (quartiles linearly interpolated), or null when it was never eaten.
function mealSizes(entries, from, to, skip, key) {
  key = key || 'kcal';
  const by = Object.fromEntries(MEALS.map(m => [m, new Map()]));
  for (const e of entries) {
    if (e.deleted || e.planned || e.date < from || e.date > to || !(e.meal in by) || (skip && skip.has(e.date))) continue;
    const d = by[e.meal], n = entryNutrition(e), x = d.get(e.date) || { kcal: 0, v: 0 }; x.kcal += n.kcal; x.v += n[key]; d.set(e.date, x);
  }
  const q = (s, p) => { const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
  return Object.fromEntries(MEALS.map(m => {
    const s = [...by[m].values()].filter(x => x.kcal > 0).map(x => x.v).sort((a, b) => a - b);
    return [m, s.length ? { n: s.length, mean: s.reduce((t, v) => t + v, 0) / s.length, min: s[0], q1: q(s, .25), median: q(s, .5), q3: q(s, .75), max: s[s.length - 1] } : null];
  }));
}
// Products eaten in [from, to] (planned and deleted entries skipped), one per barcode / own product / name + brand: kcal,
// macros, entries and days, with each one's share of all kcal and of each macro; sorted by `by` (kcal, p, f, c or n).
function topFoods(entries, from, to, by) {
  const m = new Map(), T = { kcal: 0, p: 0, f: 0, c: 0 }, K = Object.keys(T);
  for (const e of entries) {
    if (e.deleted || e.planned || e.date < from || e.date > to) continue;
    const id = foodKey(e), n = entryNutrition(e), x = m.get(id) || { id, name: e.name, brand: e.brand || '', kcal: 0, p: 0, f: 0, c: 0, n: 0, days: new Set() };
    for (const k of K) { x[k] += n[k]; T[k] += n[k]; }
    x.n++; x.days.add(e.date); m.set(id, x);
  }
  const key = by === 'n' || K.includes(by) ? by : 'kcal', share = (x, k) => T[k] ? x[k] / T[k] : 0;
  return [...m.values()].map(x => ({ ...x, days: x.days.size, kcalShare: share(x, 'kcal'), pShare: share(x, 'p'), fShare: share(x, 'f'), cShare: share(x, 'c') }))
    .sort((a, b) => b[key] - a[key] || b.kcal - a.kcal);
}
// Days that kept the plan vs the others per weekday (Monday first), status: date -> 'ok' | 'over' | 'under'.
function planWeekdays(status) {
  const s = Array.from({ length: 7 }, (_, i) => ({ dow: i, ok: 0, over: 0, under: 0 }));
  for (const [k, v] of status) { const x = s[(parseKey(k).getDay() + 6) % 7]; if (v in x) x[v]++; }
  return s;
}
// Regularity in [from, to]: the share of days with entries and with a weigh-in, the longest run of days with entries in the
// range and the current one (up to today, or yesterday while today has nothing yet). Today counts for each once it has one.
function streaks(logged, weighed, from, to, today) {
  let n = 0, w = 0, run = 0, best = 0, total = 0, tn = 0, tw = 0;
  for (let k = from; k <= to; k = addDays(k, 1)) {
    total++;
    // today is not over: it counts for entries once it has one, for weigh-ins once weighed
    if (k !== today || logged.has(k)) tn++;
    if (k !== today || weighed.has(k)) tw++;
    if (weighed.has(k)) w++;
    if (logged.has(k)) { n++; run++; best = Math.max(best, run); } else if (k !== today) run = 0;
  }
  let cur = 0, k = logged.has(today) ? today : addDays(today, -1);
  while (logged.has(k)) { cur++; k = addDays(k, -1); }
  return { logged: tn ? n / tn : 0, weighed: tw ? w / tw : 0, best, cur, total };
}

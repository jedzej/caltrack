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
// Products on days that kept the plan vs days that did not. status: date -> 'ok' | 'over' | 'under' (counted days with a goal
// only). Per product seen on at least minDays of them: on how many days of each kind it was eaten (okShare, offShare: of all
// days of that kind) and how many kcal it added a day on average (kcalOk, kcalOff: over all days of that kind, 0 when not
// eaten), so kcalOff − kcalOk is what it added on the days off the plan. Also the number of days of each kind.
function planFoods(entries, status, minDays) {
  const days = { ok: 0, over: 0, under: 0 }; for (const v of status.values()) if (v in days) days[v]++;
  const nOk = days.ok, nOff = days.over + days.under, m = new Map();
  for (const e of entries) {
    const st = status.get(e.date); if (e.deleted || e.planned || !st) continue;
    const id = foodKey(e), x = m.get(id) || { id, name: e.name, brand: e.brand || '', ok: new Set(), off: new Set(), kOk: 0, kOff: 0 };
    const kc = entryNutrition(e).kcal;
    if (st === 'ok') { x.ok.add(e.date); x.kOk += kc; } else { x.off.add(e.date); x.kOff += kc; }
    m.set(id, x);
  }
  const N = nOk + nOff, foods = [...m.values()].filter(x => x.ok.size + x.off.size >= (minDays || 1)).map(x => {
    const n = x.ok.size + x.off.size, over = [...x.off].filter(d => status.get(d) === 'over').length;
    return { id: x.id, name: x.name, brand: x.brand,
      okDays: x.ok.size, offDays: x.off.size, okShare: nOk ? x.ok.size / nOk : 0, offShare: nOff ? x.off.size / nOff : 0,
      kcalOk: nOk ? x.kOk / nOk : 0, kcalOff: nOff ? x.kOff / nOff : 0,
      // with / without it: the share of days that ended over the goal and that kept the plan, and how likely a gap at least
      // that big is by chance alone (one-sided Fisher exact test), so a product is judged against the days it was not eaten
      // and a frequent one is not blamed just for being there on many bad days
      n, without: N - n, overWith: n ? over / n : 0, overWithout: N - n ? (days.over - over) / (N - n) : 0,
      okWith: n ? x.ok.size / n : 0, okWithout: N - n ? (nOk - x.ok.size) / (N - n) : 0,
      pOver: fisherGreater(over, n, days.over, N), pOk: fisherGreater(x.ok.size, n, nOk, N) };
  });
  // Many products are tested at once: Benjamini–Hochberg adjusted p-values (qOver, qOk) keep chance finds rare
  for (const [p, q] of [['pOver', 'qOver'], ['pOk', 'qOk']]) {
    const o = foods.filter(f => f.without > 0).sort((a, b) => a[p] - b[p]); let min = 1;
    for (let i = o.length - 1; i >= 0; i--) { min = Math.min(min, o[i][p] * o.length / (i + 1)); o[i][q] = min; }
    for (const f of foods) if (f[q] == null) f[q] = 1;
  }
  return { days, foods };
}
// P(X ≥ a) for X hypergeometric: a of the n days with a product among the K days of one kind out of N (one-sided Fisher test).
function fisherGreater(a, n, K, N) {
  if (n <= 0 || n >= N) return 1;
  const lf = [0]; for (let i = 1; i <= N; i++) lf[i] = lf[i - 1] + Math.log(i);
  const lc = (x, y) => lf[x] - lf[y] - lf[x - y];
  let p = 0; for (let x = a; x <= Math.min(n, K); x++) if (n - x <= N - K) p += Math.exp(lc(K, x) + lc(N - K, n - x) - lc(N, n));
  return Math.min(1, p);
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
// Products eaten in [from, to] (planned and deleted entries skipped), one per barcode / own product / name + brand: kcal,
// protein, entries and days, with each one's share of all kcal and all protein; sorted by `by` (kcal, p or n).
function topFoods(entries, from, to, by) {
  const m = new Map(); let kcal = 0, p = 0;
  for (const e of entries) {
    if (e.deleted || e.planned || e.date < from || e.date > to) continue;
    const id = foodKey(e), n = entryNutrition(e), x = m.get(id) || { id, name: e.name, brand: e.brand || '', kcal: 0, p: 0, n: 0, days: new Set() };
    x.kcal += n.kcal; x.p += n.p; x.n++; x.days.add(e.date); m.set(id, x); kcal += n.kcal; p += n.p;
  }
  const key = by === 'p' ? 'p' : by === 'n' ? 'n' : 'kcal';
  return [...m.values()].map(x => ({ ...x, days: x.days.size, kcalShare: kcal ? x.kcal / kcal : 0, pShare: p ? x.p / p : 0 }))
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

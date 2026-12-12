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
// Exercises by day in [from, to]: every day as a column, every exercise done in the range as a row (by muscle group in
// EX_GROUPS order, then by sets), with the working sets on each day.
function exerciseGrid(workouts, groupOf, from, to) {
  const days = []; for (let k = from; k <= to; k = addDays(k, 1)) days.push(k);
  const m = new Map(), order = new Map(EX_GROUPS.map(([g], i) => [g, i]));
  for (const w of workouts) {
    if (w.deleted || w.date < from || w.date > to) continue;
    for (const it of w.items) {
      const n = workSets(it.sets).length; if (!n) continue;
      const r = m.get(it.ex) || { ex: it.ex, total: 0, by: {} }; r.total += n; r.by[w.date] = (r.by[w.date] || 0) + n; m.set(it.ex, r);
    }
  }
  const go = r => order.has(groupOf(r.ex)) ? order.get(groupOf(r.ex)) : 99;
  return { days, rows: [...m.values()].sort((a, b) => go(a) - go(b) || b.total - a.total) };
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
  const foods = [...m.values()].filter(x => x.ok.size + x.off.size >= (minDays || 1)).map(x => ({ id: x.id, name: x.name, brand: x.brand,
    okDays: x.ok.size, offDays: x.off.size, okShare: nOk ? x.ok.size / nOk : 0, offShare: nOff ? x.off.size / nOff : 0,
    kcalOk: nOk ? x.kOk / nOk : 0, kcalOff: nOff ? x.kOff / nOff : 0 }));
  return { days, foods };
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
// Average kcal per weekday (Monday first) over the counted days: [{ dow, avg, n }], and weekend (Sat, Sun) vs work days.
// days: [{ k, kcal, counted }]
function weekdayAvg(days) {
  const s = Array.from({ length: 7 }, (_, i) => ({ dow: i, sum: 0, n: 0 }));
  for (const d of days) if (d.counted) { const x = s[(parseKey(d.k).getDay() + 6) % 7]; x.sum += d.kcal; x.n++; }
  const avgOf = a => { const n = a.reduce((t, x) => t + x.n, 0); return n ? a.reduce((t, x) => t + x.sum, 0) / n : null; };
  return { days: s.map(x => ({ dow: x.dow, avg: x.n ? x.sum / x.n : null, n: x.n })), weekend: avgOf(s.slice(5)), work: avgOf(s.slice(0, 5)) };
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

/* ---------- Analizy: pure calculations ---------- */
// Muscle groups: an exercise counts fully for its own group and partly for the groups it also works (a bench press for the
// triceps and shoulders, a row for the biceps…), so a push-only plan does not show the triceps as untrained.
const MUSCLE_ASSIST = {
  klatka: { triceps: 0.5, barki: 0.5 }, plecy: { biceps: 0.5, przedramiona: 0.25, barki: 0.25 }, barki: { triceps: 0.25 },
  biceps: { przedramiona: 0.25 }, 'uda-przod': { posladki: 0.5 }, 'uda-tyl': { posladki: 0.5 }, posladki: { 'uda-tyl': 0.5 }
};
// Working sets a week: under the first number "mało", over the second "dużo" (a common guideline: about 10–20 hard sets a
// week per muscle; fewer for the small ones that also work in other exercises).
const MUSCLE_TARGET = { przedramiona: [4, 12], lydki: [6, 16], brzuch: [6, 16] };
const MUSCLE_DEF_TARGET = [10, 20];
const MUSCLE_STALE = 14;   // no direct sets for this many days: undertrained
// Per group (EX_GROUPS order, no cardio): working sets (done, not warm-ups) in [from, to] counting assists, the direct ones,
// sets a week over the weeks with training data in the range, the latest day with direct sets (up to `to`) and a status.
function muscleSets(workouts, groupOf, from, to) {
  const out = new Map(EX_GROUPS.filter(g => g[0] !== 'kardio').map(([g, label]) => [g, { g, label, sets: 0, direct: 0, last: null }]));
  let first = null;
  for (const w of workouts) {
    if (w.deleted || w.date > to) continue;
    for (const it of w.items) {
      const g = groupOf(it.ex), o = out.get(g); if (!o) continue;
      const n = it.sets.filter(s => s.done && s.type !== 'w').length; if (!n) continue;
      if (!o.last || w.date > o.last) o.last = w.date;
      if (w.date < from) continue;
      if (!first || w.date < first) first = w.date;
      o.sets += n; o.direct += n;
      for (const [a, f] of Object.entries(MUSCLE_ASSIST[g] || {})) { const x = out.get(a); if (x) x.sets += n * f; }
    }
  }
  // weeks from the first workout in the range (a range reaching back before training started must not dilute it)
  const weeks = first ? Math.max(1, (daysBetween(first, to) + 1) / 7) : 1;
  return [...out.values()].map(o => {
    const [lo, hi] = MUSCLE_TARGET[o.g] || MUSCLE_DEF_TARGET, perWeek = o.sets / weeks, ago = o.last ? daysBetween(o.last, to) : null;
    const stale = ago == null || ago >= MUSCLE_STALE;
    return { ...o, perWeek, lo, hi, ago, stale, status: stale || perWeek < lo ? 'low' : perWeek > hi ? 'high' : 'ok' };
  });
}
// Monday-to-Sunday weeks covering [from, to]: workouts (finished), working sets (no warm-ups), volume (kg × reps), cardio minutes.
function trainingWeeks(workouts, typeOf, from, to) {
  const out = [];
  for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) out.push({ m, n: 0, sets: 0, volume: 0, cardioMin: 0 });
  for (const w of workouts) {
    if (w.deleted || !w.endedAt || w.date < mondayOf(from) || w.date > to) continue;
    const wk = out[Math.floor(daysBetween(mondayOf(from), w.date) / 7)], st = workoutStats(w, typeOf); if (!wk) continue;
    wk.n++; wk.volume += st.volume; wk.cardioMin += st.cardioSec / 60;
    for (const it of w.items) if (typeOf(it.ex) !== 'c') wk.sets += it.sets.filter(s => s.done && s.type !== 'w').length;   // working sets, as per muscle
  }
  return out;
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

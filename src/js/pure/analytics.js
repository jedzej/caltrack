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

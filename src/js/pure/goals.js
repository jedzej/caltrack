/* ---------- Goals per day ---------- */
// goalLog: dated goal records; a record applies from its date until the next one. id = 'g:' + date (one record per day).
// none = counting without a goal. source 'auto' = set by the weight-goal algorithm (meta: what it was based on).
const GOAL_START = '2000-01-01';   // "from the beginning": the record that keeps the goal used before goals were logged
function normGoalRec(g) {
  return { id: 'g:' + g.date, date: g.date, none: !!g.none, kcal: num(g.kcal, 0), p: num(g.p, 0), f: num(g.f, 0), c: num(g.c, 0), source: g.source === 'auto' ? 'auto' : 'manual',
    ...(g.meta && typeof g.meta === 'object' ? { meta: JSON.parse(JSON.stringify(g.meta)) } : {}), createdAt: num(g.createdAt, 0), updatedAt: num(g.updatedAt, 0), deleted: !!g.deleted };
}
// An automatic goal actually calculated from the weight goal (not a 'pending' record waiting for the energy needs).
const isAutoGoal = g => g.source === 'auto' && !g.none;
// The weight goal is on but has not been able to work out a kcal goal for this day yet (a 'pending' record is in force).
function wgPendingAt(k) {
  if (!(state.settings.wgoal && state.settings.wgoal.on)) return false;
  const rec = liveGoals(state).filter(g => g.date <= k).pop();
  return !!(rec && rec.meta && rec.meta.pending);
}
const WG_PENDING_TIP = 'Jedz jak zwykle, waż się codziennie rano i zapisuj wszystko, co jesz.';
const liveGoals = st => (st.goalLog || []).filter(g => !g.deleted).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
// The goal in force on a day: { kcal, p, f, c } or null (no goal). Before the first record: none (the goal used before goals
// were logged has its own record from GOAL_START); no records: settings.goals.
// The "from the beginning" record an older version wrote with the default goal when the first goal was saved (same moment as
// the next record, default values): that default was never chosen, so it is no goal. Returns the record, or null.
function unchosenStartGoal(st) {
  const gl = liveGoals(st), s = gl[0], next = gl[1];
  return s && next && s.date === GOAL_START && !s.none && ['kcal', 'p', 'f', 'c'].every(k => s[k] === DEFAULT_GOALS[k]) &&
    Math.abs((s.createdAt || 0) - (next.createdAt || 0)) < 5000 ? s : null;
}
function goalAt(st, date, list) {
  const gl = list || liveGoals(st);
  if (!gl.length) { const g = st.settings.goals; return g && g.kcal > 0 ? { kcal: g.kcal, p: g.p, f: g.f, c: g.c } : null; }
  let r = null;
  for (const g of gl) { if (g.date <= date) r = g; else break; }
  return !r || r.none ? null : { kcal: r.kcal, p: r.p, f: r.f, c: r.c, source: r.source, date: r.date };
}
/* Weight goal: keep the weight in [min, max]; above it lose `rate` kg/week, below it gain `gain` kg/week (records from before
   `gain` existed get the 0.2 default; `rate` keeps its meaning, the cut rate). mode 'c' = calories are
   adjusted with carbs (protein and fat fixed), 'f' = with fat (protein and carbs fixed). */
const wgRate = (v, def) => (r => Number.isFinite(r) && r > 0 ? Math.min(1.5, Math.max(0.1, Math.round(r * 10) / 10)) : def)(num(v, NaN));
function normWGoal(w) {
  w = w && typeof w === 'object' ? w : {};
  return { on: !!w.on, min: numOrNull(w.min), max: numOrNull(w.max), rate: wgRate(w.rate, 0.5), gain: wgRate(w.gain, 0.2), mode: w.mode === 'f' ? 'f' : 'c',
    p: numOrNull(w.p), f: numOrNull(w.f), c: numOrNull(w.c) };
}
const mondayOf = k => addDays(k, -((parseKey(k).getDay() + 6) % 7));
// Weekly estimate: energy needs from the previous week (Mon–Sun): its average intake minus the energy of the change between
// its average weight and the week before. Falls back to the 28-day trend (estimateTDEE) when a week has too few data.
// days: [{ k, kcal, n }] covering at least the 4 weeks before `today`; weights: [{ date, kg }] sorted.
// Energy needs on day k, recomputed every day (a smooth series): average intake of the 14 days before k (no entry days left
// out) minus the energy of the weight change (7700 kcal/kg). The change: average weight of the last 14 days (up to k) against
// the average of the 14 days before that, i.e. two windows 14 days apart; with no weigh-ins in the earlier window, a trend
// through the weigh-ins of the last 4 weeks. Needs at least one weigh-in in the last 14 days. The same estimate drives the
// weight goal, the Diary and the History chart. days: [{ k, kcal, n }], weights: [{ date, kg }] sorted.
// since (optional): ignore intake and weigh-ins before that day (used after a change of intake, see needsSmart); the weight
// change is then a trend through the weigh-ins from `since`, spanning at least 7 days.
// cl (optional): with menstrual cycles tracked, the length of the cycle (cycLenAt). The water held before a period (0.5–2 kg)
// would swing two 14-day windows (half a cycle each) against each other, so the windows are a whole cycle each instead, and
// a trend after a change of intake must span about a cycle too.
const WEIGH_SD = 0.6, WEIGH_SD_MIN = 0.2;   // kg: assumed scatter of single weigh-ins around the trend (too few to measure) / its floor
function needsFor(days, weights, k, since, cl) {
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length, W = cl || 14, wk = W / 7;
  if (since) weights = weights.filter(w => w.date >= since);
  const logged = days.filter(d => d.k >= addDays(k, -W) && d.k <= addDays(k, -1) && d.n > 0 && (!since || d.k >= since));
  if (!logged.length) return { err: 'Brak dodanych posiłków z ostatnich ' + W + ' dni, więc nie da się ocenić zapotrzebowania.' };
  const intake = avg(logged.map(d => d.kcal));
  const wNow = weights.filter(w => w.date > addDays(k, -W) && w.date <= k).map(w => w.kg);
  const wPrev = weights.filter(w => w.date > addDays(k, -2 * W) && w.date <= addDays(k, -W)).map(w => w.kg);
  // scatter of single weigh-ins around the trend line: measured when there are enough of them, else assumed
  const scatter = fit => fit && fit.n >= 10 ? fit.sd : fit && fit.n >= 5 ? Math.max(fit.sd, WEIGH_SD_MIN) : WEIGH_SD;
  const fitOf = ws => linFit(ws.map(w => ({ x: parseKey(w.date).getTime() / 864e5, y: w.kg })));
  if (!wNow.length) return { err: 'Potrzebny jest co najmniej jeden pomiar wagi z ostatnich ' + W + ' dni.' };
  let dKg, method, se;
  if (wPrev.length && !(since && since > addDays(k, -(2 * W - 1)))) {   // windows W days apart -> per week
    dKg = (avg(wNow) - avg(wPrev)) / wk; method = cl ? 'avgCycle' : 'avg14';
    se = scatter(fitOf(weights.filter(w => w.date > addDays(k, -2 * W) && w.date <= k))) * Math.sqrt(1 / wNow.length + 1 / wPrev.length) / wk;
  } else {
    const pts = weights.filter(w => w.date > addDays(k, -2 * W) && w.date <= k);
    if (since && (pts.length < 2 || daysBetween(pts[0].date, pts[pts.length - 1].date) < (cl ? cl - 2 : 7))) return { err: 'Za mało ważeń od zmiany spożycia.' };
    if (pts.length < 2) return { err: 'Potrzeba co najmniej dwóch pomiarów wagi z ostatnich ' + (cl ? 2 * W + ' dni' : '4 tygodni') + ', żeby ocenić, jak zmienia się waga.' };
    const fit = fitOf(pts);
    dKg = fit.slope * 7; method = 'trend';
    se = scatter(fit) / Math.sqrt(fit.sxx || 1) * 7;
  }
  // Day-to-day weigh-ins swing by water, salt and gut content: over a short stretch that noise looks like a trend (0.4 kg of
  // noise over 8 days reads as ±0.4 kg/week, i.e. ±470 kcal/day). Shrink the change by its own uncertainty (se, from how much
  // the weigh-ins scatter): a change small next to its se counts little, a clear one almost fully.
  const measured = dKg;
  dKg = dKg * dKg * dKg / (dKg * dKg + se * se || 1);
  const raw = dKg;
  dKg = Math.max(-1.5, Math.min(1.5, dKg));   // a couple of weigh-ins can swing a lot (water, salt): cap the change used
  // Few data points still give an estimate, with a note on what is missing.
  const low = [];
  if (logged.length < Math.round(W * 0.7)) low.push(logged.length + ' z ' + W + ' dni z dodanymi posiłkami');
  if (wNow.length < 3) low.push(wNow.length + ' ' + (wNow.length === 1 ? 'ważenie' : 'ważenia') + ' w ostatnich ' + W + ' dniach');
  if (wPrev.length < 3) low.push(wPrev.length ? wPrev.length + ' ' + (wPrev.length === 1 ? 'ważenie' : 'ważenia') + ' w ' + W + ' dniach wcześniej' : 'brak ważeń w ' + W + ' dniach wcześniej');
  if (cl && method === 'trend') { const pts = weights.filter(w => w.date > addDays(k, -2 * W) && w.date <= k); if (pts.length && daysBetween(pts[0].date, pts[pts.length - 1].date) < cl - 2) low.push('ważenia z krótszego okresu niż cykl: woda z cyklu może zaburzać trend'); }
  if (raw !== dKg) low.push('zmiana wagi ' + (raw > 0 ? '+' : '') + Math.round(raw * 10) / 10 + ' kg/tydz. ograniczona do ±1,5');
  return { tdee: intake - dKg * 7700 / 7, intake, dKg, measured, se, method, low, ...(cl ? { cl } : {}) };
}
// Start of the current stretch of tracking: the first day with entries after at least 14 days without any (null when
// `days` shows no such gap, i.e. tracking started long enough ago).
function trackingStart(days, k) {
  const logged = days.filter(d => d.k <= k && (d.n > 0 || d.e > 0)).map(d => d.k);   // e: entries of a day not finished yet
  if (!logged.length) return null;
  const first = days.length ? days[0].k : k;
  for (let i = logged.length - 1; i >= 0; i--) {
    const prev = i ? logged[i - 1] : null;
    if (prev ? daysBetween(prev, logged[i]) > 14 : daysBetween(first, logged[i]) >= 14) return logged[i];
  }
  return null;
}
// A sustained change of intake within the last 35 days: the (first) day s whose next days (up to 7, at least 5 logged)
// have a median 15% or more below or above the 14 days before s (at least 7 logged). null when none.
const NEEDS_SHIFT = 0.15;
function intakeShift(days, k, back) {
  const by = new Map(days.map(d => [d.k, d]));
  // median, not mean: one odd day (a half-logged day, a party) must not look like a new diet
  // (the mean then only picks the exact day within a run of qualifying days)
  const avgR = (a, b) => { const v = []; for (let d = a; d <= b; d = addDays(d, 1)) { const x = by.get(d); if (x && x.n > 0) v.push(x.kcal); } v.sort((x, y) => x - y); const h = v.length >> 1;
    return v.length ? { v: v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2, mean: v.reduce((t, x) => t + x, 0) / v.length, n: v.length } : null; };
  let best = null, bestR = 0;
  for (let s = addDays(k, -(back || 34)); s <= addDays(k, -5); s = addDays(s, 1)) {
    const before = avgR(addDays(s, -14), addDays(s, -1)), after = avgR(s, addDays(s, 6) < k ? addDays(s, 6) : addDays(k, -1));
    const ch = before && after && before.n >= 7 && after.n >= 5 ? Math.abs(after.v - before.v) / before.v : 0;
    if (ch >= NEEDS_SHIFT) { const m = Math.abs(after.mean - before.mean) / before.mean; if (m > bestR) { best = s; bestR = m; } }
    else if (best) break;   // the first run of such days: its day with the biggest change is where the change starts
  }
  return best;
}
// A break in the records: the latest run of NEEDS_GAP or more days before k with unknown intake (no entries, or marked as not
// fully recorded: n = 0), within `back` days -> { a: its first day, b: its last day, s: the day after it }, or null. Shorter
// holes are only left out of the average intake; what was eaten in a longer one (Christmas, a holiday) can move the weight a
// lot, and nothing in the records explains it.
const NEEDS_GAP = 3;
function needsGap(days, k, back) {
  const d = days.filter(x => x.k < k);
  for (let i = d.length - 1; i >= 0; i--) {
    if (d[i].n > 0) continue;
    let j = i; while (j > 0 && !(d[j - 1].n > 0)) j--;
    if (addDays(d[i].k, 1) <= addDays(k, -back)) return null;
    if (i - j + 1 >= NEEDS_GAP) return j > 0 ? { a: d[j].k, b: d[i].k, s: addDays(d[i].k, 1) } : null;   // nothing before it: tracking had not started
    i = j;
  }
  return null;
}
// needsFor with three corrections, used everywhere in the app:
// - after a clear change of intake (start of a cut or a bulk) the weight first moves with water, glycogen and gut content,
//   which 7700 kcal/kg would read as fat: for 14 days the needs from just before the change are held, then the weight
//   change is a trend through the weigh-ins from 7 days after the change (until the normal windows are past it);
// - a break in the records (needsGap) works the same way: the needs from the day before it are held for 14 days after it, then
//   the weight change is a trend from 7 days after it (the water of the feast is gone), so neither the weight gained while
//   nothing was recorded nor its water is put down to the recorded kcal;
// - the same trend from 7 days after the start of tracking (or a restart after a 14-day break), from day 14 to day 35;
// - in the first 14 days of tracking (or after a 14-day break) the estimate is marked uncertain.
// With cycles tracked (cl, see needsFor) the windows are a cycle long, so these stretches last until two cycles have passed
// (the trend after a change of intake waits for a cycle of weigh-ins: the needs from before the change are held until then).
// days must reach about 63 days back from k (77 with cycles).
function needsSmart(days, weights, k, cl) {
  const ts = trackingStart(days, k), uncertain = !!ts && k < addDays(ts, 14), past = cl ? 2 * cl + 7 : 35;
  const base = d => {   // needsFor, but from day 14 to 35 after the start of tracking only from the weigh-ins of its 2nd week on
    if (ts && d >= addDays(ts, 14) && d < addDays(ts, past)) { const n = needsFor(days, weights, d, addDays(ts, 7), cl); if (!n.err) return { ...n, shift: ts }; }
    return needsFor(days, weights, d, null, cl);
  };
  const est = (d, noShift) => {   // the latest change of intake or break before day d decides; what is held is worked out the same way
    const g = needsGap(days, d, past), gap = g && !(ts && g.a < ts) ? g : null;
    let s = noShift ? null : intakeShift(days, d, past - 1);
    if (s && ts && s < addDays(ts, 14)) s = null;
    if (gap && !(s && s > gap.s)) {
      if (d >= addDays(gap.s, 14)) { const n = needsFor(days, weights, d, addDays(gap.s, 7), cl); if (!n.err) return { ...n, shift: gap.s, gap }; }
      const held = est(gap.a); if (!held.err) return { ...held, held: held.held || gap.a, shift: gap.s, gap };
    } else if (s) {
      if (d >= addDays(s, 14)) { const n = needsFor(days, weights, d, addDays(s, 7), cl); if (!n.err) return { ...n, shift: s }; }
      const held = est(s, true); if (!held.err) return { ...held, held: held.held || s, shift: s };
    }
    return base(d);
  };
  const r = est(k);
  return uncertain ? { ...r, uncertain: ts } : r;
}
// Weight inside the goal range: no change within ±max(KEEP_DZ_MIN kg, KEEP_DZ of the half-width) of its middle, up to
// KEEP_PACE of the set pace (cut or gain) at the range's edge.
const KEEP_DZ = 0.25, KEEP_DZ_MIN = 0.2, KEEP_PACE = 0.25;
// cl: with menstrual cycles tracked, the cycle's length: the average weight then covers a whole cycle (every phase once, so
// the water held before a period does not tip the decision) and the needs use cycle-long windows (needsFor).
function autoGoal(wg, days, weights, today, cl) {
  if (!wg.on) return { err: 'off' };
  if (!(wg.min > 0) || !(wg.max >= wg.min)) return { err: 'Podaj przedział wagi (od–do).' };
  const fixed = wg.mode === 'c' ? ['p', 'f'] : ['p', 'c'];
  if (fixed.some(k => !(wg[k] >= 0))) return { err: 'Podaj stałe gramy: ' + fixed.map(k => ({ p: 'białko', f: 'tłuszcz', c: 'węglowodany' })[k]).join(' i ') + '.' };
  const now = weights.filter(w => w.date > addDays(today, -7) && w.date <= today);
  if (!now.length) return { err: 'Zważ się: cel kalorii przeliczam po każdym ważeniu (potrzebne ważenie z ostatnich 7 dni).', needWeight: true };
  // The average of the weigh-ins of the last 7 days (a rolling window) decides whether to cut, keep or gain: one morning's
  // water or salt swing must not flip it. wDate: the latest weigh-in (a new one triggers a recalculation).
  const inKg = cl ? weights.filter(w => w.date > addDays(today, -cl) && w.date <= today) : now;
  const kg = inKg.reduce((s, w) => s + w.kg, 0) / inKg.length, wDate = now[now.length - 1].date;
  const n = needsSmart(days, weights, today, cl);
  if (n.err) return { err: n.err };
  // The first 14 days of tracking (or after a long break) the needs are unknown (Diary and the day summary say so too): no kcal goal yet.
  if (n.uncertain) return { err: 'Pierwsze 14 dni śledzenia: zapotrzebowanie jest jeszcze nieznane, cel kalorii policzę później. Jedz jak zwykle, waż się codziennie rano i zapisuj wszystko, co jesz.', uncertain: true };
  const why = kg > wg.max ? 'cut' : kg < wg.min ? 'bulk' : 'keep';
  let rate = why === 'cut' ? wg.rate : why === 'bulk' ? wg.gain : 0, toward = why === 'keep' ? null : why;
  if (why === 'keep') {
    // Inside the range: steer gently towards its middle. Within KEEP_DZ of the middle exactly the needs; beyond it the pace
    // grows linearly up to KEEP_PACE of the set pace at the range's edge (so the weight does not drift out and then jump).
    const mid = (wg.min + wg.max) / 2, half = (wg.max - wg.min) / 2, d = kg - mid;
    const dz = Math.min(half, Math.max(KEEP_DZ_MIN, KEEP_DZ * half));
    if (Math.abs(d) > dz && half > dz) {
      toward = d > 0 ? 'cut' : 'bulk';
      rate = Math.round((toward === 'cut' ? wg.rate : wg.gain) * KEEP_PACE * Math.min(1, (Math.abs(d) - dz) / (half - dz)) * 1000) / 1000;
    }
  }
  let kcal = n.tdee + (toward === 'cut' ? -1 : 1) * rate * 7700 / 7;
  kcal = Math.max(1200, Math.round(kcal / 10) * 10);
  const g = { kcal, p: wg.p };
  if (wg.mode === 'c') { g.f = wg.f; g.c = Math.round((kcal - 4 * wg.p - 9 * wg.f) / 4); }
  else { g.c = wg.c; g.f = Math.round((kcal - 4 * wg.p - 4 * wg.c) / 9); }
  if (g.c < 0 || g.f < 0) { g.c = Math.max(0, g.c); g.f = Math.max(0, g.f); g.kcal = Math.round(4 * g.p + 9 * g.f + 4 * g.c); }   // fixed macros alone exceed the target
  return { ...g, meta: { tdee: Math.round(n.tdee), kg: Math.round(kg * 10) / 10, kgN: inKg.length, ...(cl ? { cl } : {}), wDate, dKg: Math.round(n.dKg * 100) / 100, intake: Math.round(n.intake), why, method: n.method, min: wg.min, max: wg.max, rate, ...(why === 'keep' && toward ? { toward } : {}), ...(n.low.length ? { low: n.low } : {}) } };
}
// The day's balance (eaten − needs) against the planned one (goal − needs), in words. st: goalStatus of the eaten kcal.
// A balance on the other side of zero than planned is named as such ("Nadwyżka zamiast deficytu"), unless the plan is
// about maintenance (up to 100 kcal either way).
function balanceVerdict(bal, plan, st) {
  if (st === 'ok') return bal < 0 && plan < 0 ? 'Deficyt zgodny z celem' : bal > 0 && plan > 0 ? 'Nadwyżka zgodna z celem' : 'Bilans zgodny z celem';
  if (st === 'under') return plan <= 0 || (plan <= 100 && bal < 0) ? 'Za duży deficyt' : bal > 0 ? 'Za mała nadwyżka' : bal < 0 ? 'Deficyt zamiast nadwyżki' : 'Brak nadwyżki';
  if (st === 'over') return plan >= 0 || (plan >= -100 && bal > 0) ? 'Za duża nadwyżka' : bal < 0 ? 'Za mały deficyt' : bal > 0 ? 'Nadwyżka zamiast deficytu' : 'Brak deficytu';
  return '';
}

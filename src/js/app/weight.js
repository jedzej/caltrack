/* ---------- Body weight ---------- */
// Energy needs on day k (needsFor: 14-day averages, a new value every day), or null without enough data.
function intakeByDay() {
  const m = new Map();
  for (const e of state.entries) {
    if (e.deleted || e.planned) continue;
    const d = m.get(e.date) || { kcal: 0, n: 0 }; d.kcal += entryNutrition(e).kcal; d.n++; m.set(e.date, d);
  }
  return m;
}
// null without an estimate, { uncertain } in the first 14 days of tracking even without one.
function needsAt(k, im, ws) {
  const days = [], cl = cycLenNow(k);
  for (let d = addDays(k, cl ? -77 : -63); d <= k; d = addDays(d, 1)) { const x = im.get(d); days.push({ k: d, kcal: x ? x.kcal : 0, n: x && dayDone(d) ? x.n : 0, e: x ? x.n : 0 }); }
  const r = needsSmart(days, ws.filter(w => w.date <= k), k, cl);
  return r.err ? (r.uncertain ? { uncertain: r.uncertain } : null) : r;
}
const liveWeights = () => dayWeights(state.weights);
// Menstrual cycles (Ustawienia → Cele → Cykl miesiączkowy): off, nothing about them shows (the records stay)
const cycOn = () => !!state.settings.cycle;
const liveCycles = list => cycOn() ? cycleStats(cycleStarts(state.cycles), list, todayKey()) : [];
// the cycle length the weight goal and the energy needs use on day k (null without cycles tracked then)
const cycLenNow = k => cycOn() ? cycLenAt(cycleStarts(state.cycles), k) : null;
// The weight the weight goal goes by on day k: the average of the last 7 days, or with cycles of the last cycle -> { v, n, cl } | null
function goalKgAt(list, k) {
  const cl = cycLenNow(k), ws = list.filter(w => w.date > addDays(k, -(cl || 7)) && w.date <= k);
  return ws.length ? { v: ws.reduce((t, w) => t + w.kg, 0) / ws.length, n: ws.length, cl } : null;
}
const fmtKg = x => fmt(x, 1);
const fmtDiff = d => (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(Math.abs(d), 1);
function renderMeasure() {
  // tabs Waga / Cykl, only with the cycles on (remembered on this device)
  const tab = cycOn() && (ui.measTab || prefGet('measTab')) === 'cykl' ? 'cykl' : 'waga';
  $('meas-tabs').hidden = !cycOn();
  $('h-measure').textContent = !cycOn() ? 'Pomiar · waga ciała' : 'Pomiar';
  for (const t of ['waga', 'cykl']) { const b = $('mt-' + t); b.setAttribute('aria-selected', String(t === tab)); b.setAttribute('aria-pressed', String(t === tab)); }
  $('meas-w').hidden = tab !== 'waga'; $('meas-c').hidden = tab !== 'cykl';
  if (tab === 'cykl') { renderCycle(); return; }
  if (!$('w-date').value) $('w-date').value = todayKey();
  $('w-date').max = todayKey();
  const list = liveWeights();
  if (!$('w-kg').value && !$('w-kg').matches(':focus')) {
    const same = list.find(w => w.date === $('w-date').value);
    $('w-kg').placeholder = same ? fmtKg(same.kg) : list.length ? fmtKg(list[list.length - 1].kg) : 'np. 78,4';
  }
  const mr = renderRange($('meas-range'), 'measRange', 56);
  $('meas-stats').innerHTML = '';
  if (!list.length) { $('measure-content').innerHTML = '<div class="empty">Brak pomiarów. Wpisz dzisiejszą wagę powyżej.</div>'; return; }
  const last = list[list.length - 1];
  // Averages over rolling 7-day windows (the same one the weight goal uses): the last 7 days up to today, and the 7 before
  const curFrom = addDays(todayKey(), -6), prevFrom = addDays(curFrom, -7);
  const avgIn = (from, to) => { const ws = list.filter(w => w.date >= from && w.date < to); return ws.length ? { v: ws.reduce((a, w) => a + w.kg, 0) / ws.length, n: ws.length } : null; };
  const wCur = avgIn(curFrom, addDays(todayKey(), 1)), wPrev = avgIn(prevFrom, curFrom);
  const dm = d => { const x = parseKey(d); return x.getDate() + '.' + String(x.getMonth() + 1).padStart(2, '0'); };
  let h = '<div class="wstats">' +
    // the unit on the value's line; under the averages the days they cover
    '<div><span>' + esc(last.date === todayKey() ? 'Dziś' : last.date === addDays(todayKey(), -1) ? 'Wczoraj' : dm(last.date)) + '</span><b>' + fmtKg(last.kg) + '<i>kg</i></b></div>' +
    '<div><span>Śr. 7 dni</span><b>' + (wCur ? fmtKg(wCur.v) + '<i>kg</i>' : '–') + '</b><small>' + dm(curFrom) + '–' + dm(todayKey()) + '</small></div>' +
    '<div><span>Poprz. 7 dni</span><b>' + (wPrev ? fmtKg(wPrev.v) + '<i>kg</i>' : '–') + '</b><small>' + dm(prevFrom) + '–' + dm(addDays(curFrom, -1)) + '</small></div></div>';
  const wg = state.settings.wgoal;
  if (wg && wg.on && wg.min > 0) {   // weight goal status
    const gk = goalKgAt(list, todayKey()), last = gk ? gk.v : list[list.length - 1].kg;   // as the goal: the 7-day average (with cycles: of the last cycle)
    // One box: the range, how far to it (from the 7-day average) and, at the planned rate (cut or gain), roughly when it is reached
    const dist = last > wg.max ? last - wg.max : last < wg.min ? wg.min - last : 0, rate = last > wg.max ? wg.rate : wg.gain;
    h += '<div class="wg-eta' + (dist >= 0.05 ? '' : ' in') + '" role="status"><div>Cel wagowy: <b>' + fmtKg(wg.min) + '–' + fmtKg(wg.max) + ' kg</b>' + (gk && gk.cl ? ' <span class="muted small">(liczę od śr. wagi z cyklu: ' + fmtKg(gk.v) + ' kg z ' + gk.cl + ' dni)</span>' : '') + '</div>';
    if (dist >= 0.05) {
      const days = Math.max(1, Math.round(dist / rate * 7)), weeks = Math.max(1, Math.round(days / 7)), d = weeks % 10, hh = weeks % 100;
      h += '<div>Do osiągnięcia celu: <b>' + (last > wg.max ? '−' : '+') + fmtKg(dist) + ' kg</b></div><div>Szacunkowo osiągniesz cel za <b>' + (days < 7 ? 'niecały tydzień' : weeks + ' ' + (weeks === 1 ? 'tydzień' : d >= 2 && d <= 4 && !(hh >= 12 && hh <= 14) ? 'tygodnie' : 'tygodni')) + '</b> (' + dmy(addDays(todayKey(), days)) + ')</div>';
    } else h += '<div>Jesteś w przedziale celu wagowego. Utrzymuj wagę.</div>';
    h += (!list.some(w => w.date > addDays(todayKey(), -7)) ? '<div class="wg-ask">Zważ się: cel kalorii przeliczam po każdym ważeniu.</div>' : '') + '</div>';
  }
  $('meas-stats').innerHTML = h; h = '';
  h += weightChartHTML(list, mr.from, mr.to, $('measure-content').clientWidth);
  h += '<div><h3 class="eyebrow" style="margin:4px 0 2px">Pomiary</h3>';
  const rows = list.filter(w => w.date >= mr.from && w.date <= mr.to).reverse();
  if (!rows.length) h += '<div class="muted small" style="padding:6px 0">Brak pomiarów w wybranym okresie.</div>';
  const SHOWN = 7, more = rows.length - SHOWN;
  rows.forEach((w, i) => {
    if (i >= SHOWN && !ui.wMore) return;   // the latest 7, the rest folded
    const before = rows[i + 1];
    h += '<div class="wrow"><span>' + esc(dayTitle(w.date)) + ' <span class="muted small">' + DOW[parseKey(w.date).getDay()].slice(0, 3) + '.</span></span><b>' + fmtKg(w.kg) + ' kg</b>' +
      '<span class="d">' + (before ? fmtDiff(w.kg - before.kg) : '') + '</span>' +
      '<button type="button" class="btn ghost" data-action="weight-del" data-arm-label="Na pewno?" data-id="' + esc(w.id) + '" aria-label="Usuń pomiar z ' + esc(longDate(w.date)) + '">Usuń</button></div>';
  });
  if (more > 0) h += '<button type="button" class="btn ghost wmore" data-action="w-more" aria-expanded="' + !!ui.wMore + '">' + (ui.wMore ? 'Zwiń starsze pomiary' : 'Pokaż starsze pomiary (' + more + ')') + '</button>';
  h += '</div>' + bmiHTML(list, mr.from, mr.to, $('measure-content').clientWidth, wCur);
  $('measure-content').innerHTML = h;
}
// Pomiar → Cykl (with the cycles on): the day and phase of the cycle in progress, the next period expected, the start form
// and the cycles so far with their length. Phases are estimated from the recent cycles (cyclePhase), as a guide only.
const PHASES = { m: ['Miesiączka', 'Waga zwykle spada w ciągu kilku dni od początku miesiączki, gdy organizm pozbywa się wody zatrzymanej przed nią.', 'Miesiączka'],
  f: ['Faza folikularna', 'Zwykle najniższa i najstabilniejsza waga w cyklu: najlepszy czas, żeby porównywać się z poprzednimi cyklami.', 'Folikularna'],
  o: ['Owulacja (szacunkowo)', 'Możliwy krótki wzrost wagi o kilkaset gramów, zwykle znika po 1–2 dniach.', 'Owulacja'],
  l: ['Faza lutealna', 'Organizm zatrzymuje więcej wody, a apetyt często rośnie. Wzrost wagi o 0,5–2 kg przed miesiączką to woda, nie tłuszcz: patrz na średnią z cyklu.', 'Lutealna'] };
PHASES.x = ['Po spodziewanym terminie', 'Jeśli miesiączka już się zaczęła, wpisz jej pierwszy dzień powyżej.', 'Spóźnienie'];
// What to expect in each phase (typical, it differs between women): [label, text]. Weight and appetite only: no phase is
// called a stronger or a weaker one, as studies find next to no effect of the phase on strength and endurance (McNulty 2020,
// Colenso-Semple 2023), and foretelling low energy discourages by itself. Training has one text, the same in every phase.
const PHASE_EXPECT = {
  m: [['Waga', 'spada w ciągu kilku dni, gdy schodzi woda zatrzymana przed miesiączką.'], ['Apetyt', 'zwykle taki jak na co dzień.']],
  f: [['Waga', 'najniższa i najstabilniejsza w cyklu: najlepszy moment, żeby porównywać się z poprzednimi cyklami.'], ['Apetyt', 'zwykle taki jak na co dzień.']],
  o: [['Waga', 'możliwy krótki wzrost o kilkaset gramów, zwykle znika po 1–2 dniach.'], ['Apetyt', 'bez większych zmian.']],
  l: [['Waga', 'może wzrosnąć o 0,5–2 kg przez zatrzymaną wodę. To nie tłuszcz i nie cofa Twoich postępów: patrz na średnią z cyklu.'], ['Apetyt', 'może być trochę większy, organizm też spala wtedy nieco więcej. Sycące posiłki z białkiem i błonnikiem ułatwiają trzymanie celu.']],
  x: [['Waga', 'może być jeszcze podwyższona przez wodę, aż miesiączka się zacznie.'], ['Długość', 'cykl o kilka dni dłuższy niż średnio to częsta rzecz.']]
};
const PHASE_TRAINING = ['Trening', 'w każdej fazie możesz ćwiczyć i bić rekordy: w badaniach faza cyklu prawie nie wpływa na siłę i wytrzymałość. Kieruj się tym, jak czujesz się danego dnia, nie kalendarzem.'];
const plDays = n => n === 1 ? 'dzień' : 'dni';
// The tip under the phase bar: the chosen phase, its days in the cycle in progress (past, now or to come) and what to expect.
// mid: where its arrow points, in % of the bar.
function cycTipHTML(ph, p, mid) {
  const a = addDays(ph.start, p.from - 1), z = addDays(ph.start, p.to - 1), t = todayKey(), dd = k => { const x = parseKey(k); return x.getDate() + '.' + String(x.getMonth() + 1).padStart(2, '0'); };
  const span = a === z ? dd(a) : dd(a) + '–' + dd(z), toEnd = Math.round((parseKey(z) - parseKey(t)) / 864e5), toStart = Math.round((parseKey(a) - parseKey(t)) / 864e5);
  const when = p.k === 'x' ? 'od ' + dd(a) + ' · ' + ph.late + ' ' + plDays(ph.late) + ' po terminie'
    : z < t ? 'była ' + span : a > t ? (toStart === 1 ? 'od jutra' : 'za ' + toStart + ' dni') + ' · ' + span
    : 'teraz · ' + span + (toEnd === 0 ? ', ostatni dzień' : ', jeszcze ' + toEnd + ' ' + plDays(toEnd));
  return '<div class="cyc-tip ph-' + p.k + '" style="--at:' + mid + '%" aria-live="polite"><div class="cyc-tip-h"><b>' + PHASES[p.k][0] + '</b><span class="muted small">' + (p.k === 'x' ? '' : 'dni ' + p.from + '–' + p.to + ' · ') + when + '</span></div>' +
    (p.k === 'x' ? '<div>' + PHASES.x[1] + '</div>' : '') +
    '<dl>' + PHASE_EXPECT[p.k].concat([PHASE_TRAINING]).map(([l, x]) => '<dt>' + l + '</dt><dd>' + x + '</dd>').join('') + '</dl></div>';
}
function renderCycle() {
  if (!$('c-date').value) $('c-date').value = todayKey();
  $('c-date').max = todayKey();
  const list = liveWeights(), starts = cycleStarts(state.cycles), ph = cyclePhase(starts, todayKey()), dm = k => { const x = parseKey(k); return x.getDate() + '.' + String(x.getMonth() + 1).padStart(2, '0'); };
  let h = '', st = '';
  if (!ph) h = '<div class="empty">Wpisz powyżej pierwszy dzień ostatniej miesiączki: pokażę dzień i fazę cyklu, a na wykresie wagi średnią z całego cyklu.</div>';
  else if (ph.stale) h = '<div class="wg-eta" role="status"><div>Ostatni zapisany początek miesiączki: <b>' + dmy(ph.start) + '</b> (' + ph.day + ' dni temu).</div><div>Wpisz pierwszy dzień ostatniej miesiączki, żeby zobaczyć bieżącą fazę.</div></div>';
  else {
    const P = PHASES[ph.cur], total = Math.max(ph.len, ph.day);
    st = '<div class="wstats">' +
      '<div><span>Dzień cyklu</span><b>' + ph.day + '</b><small>od ' + dm(ph.start) + '</small></div>' +
      '<div><span>Śr. długość</span><b>' + ph.len + '<i>dni</i></b><small>' + (ph.used ? (ph.min !== ph.max ? ph.min + '–' + ph.max + ' dni · ' : '') + ph.used + ' ' + (ph.used === 1 ? 'cykl' : ph.used < 5 ? 'cykle' : 'cykli') : 'typowa') + '</small></div>' +
      '<div><span>Następna</span><b>' + (ph.late ? '+' + ph.late + '<i>' + plDays(ph.late) + '</i>' : dm(ph.next)) + '</b><small>' + (ph.late ? 'spóźnienie wobec średniej' : ph.inDays === 1 ? 'jutro' : 'za ' + ph.inDays + ' dni') + '</small></div></div>';
    // the phases across the cycle's expected length (longer when late), today marked; each phase (and the days past the
    // expected start) can be tapped, on the bar or in the legend, for its days in this cycle and what to expect in it
    const segs = ph.phases.map(p => ({ ...p })).concat(ph.late ? [{ k: 'x', from: ph.len + 1, to: ph.day }] : []);
    const curK = ph.late ? 'x' : ph.cur, sel = segs.find(p => p.k === ui.cycSel) || segs.find(p => p.k === curK);
    const bar = segs.map(p => '<button type="button" class="ph-' + p.k + (p.k === curK ? ' on' : '') + '" data-action="cyc-ph" data-k="' + p.k + '" aria-pressed="' + (p === sel) + '" style="flex-grow:' + (p.to - p.from + 1) + '" aria-label="' + PHASES[p.k][0] + ', dni ' + p.from + '–' + p.to + '"></button>').join('');
    const mid = ((sel.from - 1 + sel.to) / 2 / total * 100).toFixed(1);
    h += '<div class="cyc-now ph-' + ph.cur + '"><div class="cyc-ph"><b>' + P[0] + '</b><span class="muted small">' + (ph.late ? 'dzień ' + ph.day + ', miesiączka spóźnia się o ' + ph.late + ' ' + plDays(ph.late) + ' wobec średniej' : 'dni ' + ph.phases.find(p => p.k === ph.cur).from + '–' + ph.phases.find(p => p.k === ph.cur).to + ' cyklu') + '</span></div>' +
      '<div class="cyc-bar">' + bar + '<i style="left:' + ((ph.day - 0.5) / total * 100).toFixed(1) + '%" aria-hidden="true"></i></div>' +
      '<div class="cyc-lg">' + segs.map(p => '<button type="button" class="ph-' + p.k + '" data-action="cyc-ph" data-k="' + p.k + '" aria-pressed="' + (p === sel) + '">' + PHASES[p.k][2] + '</button>').join('') + '</div>' +
      cycTipHTML(ph, sel, mid) +
      '<div class="muted small">Szacunek ' + (ph.used ? 'z długości Twoich ostatnich cykli' : 'z typowych 28 dni: z kolejnymi wpisanymi cyklami będzie dokładniejszy') + '. Miesiączka to tu 5 pierwszych dni, owulacja ok. 14 dni przed następną. Orientacyjnie, nie do antykoncepcji.</div></div>';
  }
  $('cyc-stats').innerHTML = st; $('cyc-stats').hidden = !st;
  $('cyc-now').innerHTML = h; $('cyc-now').hidden = !h;
  $('cyc-list').innerHTML = cycleListHTML(list);
}
// Every cycle, newest first (the latest 6, the rest folded): its days, length (or the day of the one in progress), the mean weight
// of the whole cycle with its change from the cycle before (finished cycles only: one in progress has not covered every phase),
// and the mean of days 5–10 with its change, comparable before a cycle ends.
function cycleListHTML(list) {
  const all = liveCycles(list), rows = all.map((c, i) => ({ c, prev: all[i - 1] })).reverse();
  if (!all.length) return '';
  const lens = all.filter(c => c.done).map(c => c.len), maxLen = Math.max(35, ...lens, all[all.length - 1].len);
  let h = '<div class="cycles"><h3 class="eyebrow meas-h">Cykle</h3>';
  if (list.length) h += '<div class="muted small">Średnia waga pełnego cyklu obejmuje wszystkie fazy, więc woda zatrzymana przed miesiączką się znosi. Dni 5–10 to zwykle najniższa i najstabilniejsza waga, porównywalna, zanim cykl się skończy.</div>';
  const SHOWN = 6;
  rows.forEach(({ c, prev }, i) => {
    if (i >= SHOWN && !ui.cMore) return;
    const e = c.early, pe = prev && prev.early, d = Math.round((c.avg - (prev && prev.avg)) * 10) / 10;
    const wt = [c.avg != null ? 'śr. ' + fmtKg(c.avg) + ' kg' + (c.done && prev && prev.done && prev.avg != null ? ' (' + fmtDiff(d) + ')' : c.done ? '' : ', na razie') : '',
      e ? 'dni 5–10: ' + fmtKg(e.avg) + ' kg' + (pe ? ' (' + fmtDiff(Math.round((e.avg - pe.avg) * 10) / 10) + ')' : '') : ''].filter(Boolean).join(' · ');
    const warn = c.len > 45 ? (c.done ? 'długi cykl: może brakuje wpisu' : 'nowy początek nie wpisany?') : '';
    h += '<div class="crow' + (c.done ? '' : ' cur') + '"><span class="cd">' + esc(cycDm(c.a) + ' – ' + (c.done ? dmy(addDays(c.b, -1)) : 'trwa')) + (wt || warn ? '<small class="muted">' + esc([wt, warn].filter(Boolean).join(' · ')) + '</small>' : '') + '</span>' +
      '<b>' + (c.done ? c.len + ' dni' : 'dzień ' + c.len) + '</b>' +
      '<button type="button" class="btn ghost" data-action="cycle-del" data-arm-label="Na pewno?" data-date="' + esc(c.a) + '" aria-label="Usuń początek cyklu z ' + esc(longDate(c.a)) + '">Usuń</button>' +
      '<span class="clen" aria-hidden="true"><span style="width:' + (Math.min(c.len, maxLen) / maxLen * 100).toFixed(1) + '%"></span></span></div>';
  });
  if (rows.length > SHOWN) h += '<button type="button" class="btn ghost wmore" data-action="c-more" aria-expanded="' + !!ui.cMore + '">' + (ui.cMore ? 'Zwiń starsze cykle' : 'Pokaż starsze cykle (' + (rows.length - SHOWN) + ')') + '</button>';
  return h + '</div>';
}
const cycDm = k => { const x = parseKey(k); return String(x.getDate()).padStart(2, '0') + '.' + String(x.getMonth() + 1).padStart(2, '0'); };
function saveCycle(ev) {
  ev.preventDefault();
  const date = $('c-date').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayKey()) { $('c-msg').textContent = 'Wybierz dzień, najpóźniej dziś.'; return; }
  if (!state.cycles) state.cycles = [];
  if (cycleStarts(state.cycles).includes(date)) { $('c-msg').textContent = 'Ten dzień jest już zapisany.'; return; }
  $('c-msg').textContent = '';
  const id = 'c:' + date, now = Date.now(), cur = state.cycles.find(c => c.id === id);
  if (cur) Object.assign(cur, { deleted: false, updatedAt: now });
  else state.cycles.push({ id, date, createdAt: now, updatedAt: now, deleted: false });
  if (state.settings.wgoal && state.settings.wgoal.on) runAutoGoal(true);   // the cycle's length (and window) may change
  $('c-date').value = ''; commit(); flash('Zapisano początek cyklu: ' + dmy(date) + '.');
}
// BMI: the height field (synced setting), today's BMI from the 7-day average (as the weight goal) with its category and the
// weight range of a normal BMI for that height, and a chart of BMI (7-day average at each weigh-in) over the range with the
// WHO bands (under 18.5, 18.5–25, 25–30, 30 and over).
// an: drawn in Analizy → Bilans (no height field there: it is in Pomiar, and its id must stay unique)
function bmiHTML(list, from, to, width, wCur, an) {
  const cm = state.settings.height || null;
  if (an && !cm) return '<div class="muted small" style="padding:6px 0">Wpisz wzrost w zakładce Pomiar, żeby zobaczyć BMI i jego wykres.</div>';
  let h = an ? '<div class="bmi">' : '<div class="bmi"><h3 class="eyebrow meas-h">BMI</h3><div class="bmi-h"><label class="f">Wzrost (cm)<input type="text" id="bmi-h" inputmode="decimal" autocomplete="off" placeholder="np. 180" value="' + (cm ? cm : '') + '"></label><div id="bmi-msg" class="msg err" aria-live="polite"></div></div>';
  if (!cm) return h + '<div class="muted small" style="padding:6px 0">Wpisz wzrost, żeby zobaczyć BMI i jego wykres.</div></div>';
  const kg = wCur ? wCur.v : list[list.length - 1].kg, b = bmiOf(kg, cm), cat = bmiCat(b), m2 = (cm / 100) ** 2;
  h += '<div class="bmi-now"><b class="' + cat[2] + '">' + fmt(b, 1) + '</b><span><b class="' + cat[2] + '">' + cat[1] + '</b><span class="muted small">' + (wCur ? 'ze śr. wagi z 7 dni' : 'z ostatniego ważenia') + ' (' + fmtKg(kg) + ' kg) · norma dla ' + cm + ' cm: ' + fmtKg(18.5 * m2) + '–' + fmtKg(25 * m2) + ' kg</span></span></div>';
  const pts = list.filter(w => w.date >= from && w.date <= to).map(w => { const ws = list.filter(x => x.date > addDays(w.date, -7) && x.date <= w.date); const avg = ws.reduce((a, x) => a + x.kg, 0) / ws.length; return { date: w.date, kg: w.kg, avg, v: bmiOf(avg, cm), d: bmiOf(w.kg, cm) }; });
  if (pts.length < 2) return h + '</div>';
  const W = Math.max(300, Math.min(640, width || 600)), H = 180, padL = 38, padR = 8, padT = 12, padB = 26, DAY = 864e5;
  const t0 = parseKey(from).getTime(), span = Math.max(1, (parseKey(to).getTime() - t0) / DAY + 1);
  const x = k => padL + (W - padL - padR) * ((parseKey(k).getTime() - t0) / DAY + 0.5) / span;
  const vs = pts.flatMap(p => [p.v, p.d]);
  let lo = Math.floor(Math.min(...vs) - 0.5), hi = Math.ceil(Math.max(...vs) + 0.5); if (hi - lo < 3) { lo -= 1; hi += 1; }
  const step = hi - lo > 8 ? 2 : 1;
  const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
  const tips = pts.map(p => [+x(p.date).toFixed(1), tipDay(p.date), 'BMI ' + fmt(p.v, 1) + ' (' + bmiCat(p.v)[1] + ') · śr. 7 dni ' + fmtKg(p.avg) + ' kg · ważenie ' + fmtKg(p.kg) + ' kg', '', p.date]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="BMI ze średniej wagi z 7 dni" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '">';
  let prev = -Infinity;   // the WHO bands within the plotted values
  for (const c of BMI_CATS) {
    const a = Math.max(prev, lo), z = Math.min(c[0], hi); prev = c[0];
    if (z <= a) continue;
    svg += '<rect class="bmi-z ' + c[2] + '" x="' + padL + '" y="' + y(z).toFixed(1) + '" width="' + (W - padL - padR) + '" height="' + (y(a) - y(z)).toFixed(1) + '"><title>' + c[1] + '</title></rect>' +
      '<text class="bmi-zt ' + c[2] + '" x="' + (W - padR - 4) + '" y="' + (y(z) + 11).toFixed(1) + '" text-anchor="end">' + c[1] + '</text>';
  }
  svg += '<g class="grid">';
  for (let v = lo; v <= hi; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = lo; v <= hi; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + '</text>';
  const nx = Math.min(6, Math.max(2, Math.floor((W - padL - padR) / 70)));
  for (let i = 0; i < nx; i++) { const k = addDays(from, Math.round((span - 1) * i / (nx - 1))), d = parseKey(k); svg += '<text x="' + x(k).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle') + '">' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '</text>'; }
  svg += '</g>';
  svg += pts.map(p => '<circle class="bmi-d" r="2.2" cx="' + x(p.date).toFixed(1) + '" cy="' + y(p.d).toFixed(1) + '"/>').join('');
  svg += '<polyline class="bmi-l" points="' + pts.map(p => x(p.date).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ') + '"/></svg>';
  // the legend shows / hides each series, as on the weight chart (remembered on this device with it)
  const hide = local.wHide || [], lg = (s, look, label) => '<button type="button" class="' + look + '" data-action="wseries" data-s="' + s + '" aria-pressed="' + !hide.includes(s) + '" title="Pokaż / ukryj">' + label + '</button>';
  return h + '<div class="chart-wrap bmi-chart' + hide.filter(s => s.startsWith('bmi')).map(s => ' hide-' + s).join('') + '">' + svg + '<div class="wlegend">' + lg('bmil', 'lg-roll', 'BMI ze śr. z 7 dni') + lg('bmid', 'lg-dot', 'z ważenia') + lg('bmiz', 'lg-zone', 'kategorie') + '</div></div></div>';
}
function saveHeight() {
  const raw = $('bmi-h').value.trim().replace(',', '.'); let v = raw ? parseFloat(raw) : null;
  if (v != null && v > 0 && v < 3) v *= 100;   // typed in metres: 1,82
  if (v != null && !(v >= 100 && v <= 250)) { $('bmi-msg').textContent = 'Podaj wzrost w centymetrach, np. 180.'; return; }
  if (v == null) delete state.settings.height; else state.settings.height = Math.round(v);
  touchSettings(); commit();
}
// The weight chart (measurements, rolling 7-day and weekly averages, the weight-goal band) and the trend line under it, for
// the weeks of [from, to]; '' without weigh-ins there. Shown in Pomiar and in Historia.
// The weight goal's range day by day in [from, toEx): it holds while the goal in force comes from the weight goal (its record
// keeps the range it was calculated with; older "pending" records without one take it from the next weight-goal record, or
// from the weight goal now). Manual goals and "Tylko zliczanie" have none. Runs of days with the same range: [{ a, b, min, max }]
// (b exclusive).
function wgoalRuns(from, toEx) {
  const gl = liveGoals(state), wg = state.settings.wgoal, now = wg && wg.on && wg.min > 0 && wg.max >= wg.min ? wg : null;
  const rangeOf = (g, i) => {
    if (!g || g.source !== 'auto' || !g.meta) return null;
    if (g.meta.min > 0 && g.meta.max >= g.meta.min) return { min: g.meta.min, max: g.meta.max };
    const nx = gl.slice(i + 1).find(x => x.source === 'auto' && x.meta && x.meta.min > 0);
    return nx && !gl.slice(i + 1, gl.indexOf(nx)).some(x => x.source !== 'auto') ? { min: nx.meta.min, max: nx.meta.max } : i === gl.length - 1 ? now : null;
  };
  const runs = []; let gi = -1;
  for (let k = from; k < toEx; k = addDays(k, 1)) {
    while (gi + 1 < gl.length && gl[gi + 1].date <= k) gi++;
    let r = gi >= 0 ? rangeOf(gl[gi], gi) : null;
    if (r && gi === gl.length - 1 && now && k >= todayKey()) r = now;   // from today on: the weight goal as it is set now
    const last = runs[runs.length - 1];
    if (r && last && last.b === k && last.min === r.min && last.max === r.max) last.b = addDays(k, 1);
    else if (r) runs.push({ a: k, b: addDays(k, 1), min: r.min, max: r.max });
  }
  return runs;
}
function weightChartHTML(list, from, to, width) {
  const mr = { from, to };
  // chart: measurements + weekly (Mon–Sun) averages, up to the last 12 weeks
  const monday = k => addDays(k, -((parseKey(k).getDay() + 6) % 7));
  const thisMon = monday(todayKey());
  const start = monday(mr.from);
  const end = addDays(monday(mr.to), 7);   // exclusive: Monday after the last week of the range
  const pts = list.filter(w => w.date >= start && w.date < end);
  let h = '';
  if (pts.length) {
    const weeks = [];
    for (let m = start; m < end; m = addDays(m, 7)) {
      const ws = pts.filter(w => w.date >= m && w.date < addDays(m, 7));
      weeks.push({ m, n: ws.length, avg: ws.length ? ws.reduce((a, w) => a + w.kg, 0) / ws.length : null });
    }
    const W = Math.max(300, Math.min(640, width || 600)), H = 210, padL = 38, padR = 8, padT = 16, padB = 26;
    const DAY = 864e5, t0 = parseKey(start).getTime(), span = (parseKey(end).getTime() - t0) / DAY;
    const xd = k => padL + (W - padL - padR) * ((parseKey(k).getTime() - t0) / DAY) / span;   // left edge of a day
    const xc = k => xd(k) + (W - padL - padR) / span / 2;                                       // centre of a day
    const bands = wgoalRuns(start, end);   // the weight-goal ranges, each over the days it was in force, stay in view
    let lo = Math.min(...pts.map(w => w.kg), ...bands.map(b => b.min)), hi = Math.max(...pts.map(w => w.kg), ...bands.map(b => b.max));
    const step = niceStep(Math.max(2, hi - lo) * 1.2); lo = Math.floor((lo - step * 0.3) / step) * step; hi = Math.ceil((hi + step * 0.3) / step) * step;
    const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
    const ww = (W - padL - padR) / weeks.length;
    const wkOf = k => weeks.find(wk => k >= wk.m && k < addDays(wk.m, 7));
    // rolling 7-day average at each weigh-in: the weigh-ins of the 7 days up to it (earlier ones outside the range count too),
    // so the line ends at the latest weigh-in with the same figure as the "Śr. 7 dni" tile and the weight goal
    const roll = new Map(pts.map(w => { const ws = list.filter(x => x.date > addDays(w.date, -7) && x.date <= w.date); return [w.date, ws.reduce((a, x) => a + x.kg, 0) / ws.length]; }));
    // menstrual cycles (when tracked): a marker at each period start, and on choice the mean of each whole cycle in place of
    // the weekly means (Mon–Sun weeks are a quarter of a cycle, so their means still swing with it)
    const cyc = liveCycles(list), byCyc = cyc.length > 0 && local.wAvg === 'cycle', cycOf = k => cyc.find(c => k >= c.a && k < c.b);
    const tips = pts.map(w => {
      const wk = wkOf(w.date), c = cycOf(w.date), day = c ? Math.round((parseKey(w.date) - parseKey(c.a)) / DAY) + 1 : 0;
      return [+xc(w.date).toFixed(1), tipDay(w.date), fmtKg(w.kg) + ' kg · śr. 7 dni ' + fmtKg(roll.get(w.date)) + ' kg' +
        (byCyc ? (c && c.avg != null ? ' · śr. cyklu ' + fmtKg(c.avg) + ' kg' + (c.done ? '' : ' (trwa)') : '') : wk && wk.avg != null ? ' · śr. tyg. ' + fmtKg(wk.avg) + ' kg' : '') +
        (c ? ' · ' + day + '. dzień cyklu' : ''), '', w.date];
    });
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Waga ciała: pomiary, średnia z 7 dni i średnie ' + (byCyc ? 'z cykli' : 'tygodniowe') + '" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
    for (let v = lo; v <= hi + 1e-9; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
    for (const wk of weeks) svg += '<line class="wsep" x1="' + xd(wk.m).toFixed(1) + '" x2="' + xd(wk.m).toFixed(1) + '" y1="' + padT + '" y2="' + (H - padB) + '"/>';
    svg += '</g><g class="axis">';
    for (let v = lo; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v, step % 1 ? 1 : 0) + '</text>';
    const every = ww >= 38 ? 1 : ww >= 19 ? 2 : 4;
    weeks.forEach((wk, i) => { if ((weeks.length - 1 - i) % every || xd(wk.m) + 2 > W - padR - 30) return; const d = parseKey(wk.m); svg += '<text x="' + (xd(wk.m) + 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="start">' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '</text>'; });
    svg += '</g>';
    bands.forEach((b, i) => {
      const y1 = y(b.max), y2 = y(b.min), x1 = xd(b.a), x2 = xd(b.b);
      // the centre (cel = zapotrzebowanie) and the outer parts of the range (the goal steers gently towards the centre), as autoGoal
      const mid = (b.min + b.max) / 2, half = (b.max - b.min) / 2, dz = Math.min(half, Math.max(KEEP_DZ_MIN, KEEP_DZ * half)), yc1 = y(mid + dz), yc2 = y(mid - dz);
      svg += '<rect class="wband" x="' + x1.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + Math.max(1, x2 - x1).toFixed(1) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '"><title>Cel wagowy ' + fmtKg(b.min) + '–' + fmtKg(b.max) + ' kg: przy brzegach cel lekko kieruje wagę do środka</title></rect>' +
        (dz < half ? '<rect class="wband-c" x="' + x1.toFixed(1) + '" y="' + yc1.toFixed(1) + '" width="' + Math.max(1, x2 - x1).toFixed(1) + '" height="' + Math.max(1, yc2 - yc1).toFixed(1) + '"><title>Środek celu ' + fmtKg(mid - dz) + '–' + fmtKg(mid + dz) + ' kg: cel kalorii = zapotrzebowanie</title></rect>' : '') +
        [y1, y2].map(v => '<line class="wband-l" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + v.toFixed(1) + '" y2="' + v.toFixed(1) + '"/>').join('') +
        (i === bands.length - 1 && x2 - x1 > 24 ? '<text class="wband-t" x="' + (x2 - 4).toFixed(1) + '" y="' + (y2 - 4).toFixed(1) + '" text-anchor="end">cel</text>' : '');
    });
    if (pts.length > 1) svg += '<polyline class="wline" points="' + pts.map(w => xc(w.date).toFixed(1) + ',' + y(w.kg).toFixed(1)).join(' ') + '"/>';
    if (pts.length > 1) svg += '<polyline class="wroll" points="' + pts.map(w => xc(w.date).toFixed(1) + ',' + y(roll.get(w.date)).toFixed(1)).join(' ') + '"><title>Średnia z 7 dni (krocząca)</title></polyline>';
    svg += pts.map(w => '<circle class="wdot" r="2.8" cx="' + xc(w.date).toFixed(1) + '" cy="' + y(w.kg).toFixed(1) + '"><title>' + w.date + ': ' + fmtKg(w.kg) + ' kg</title></circle>').join('');
    for (const c of cyc) {   // period starts in view
      if (c.a < start || c.a >= end) continue;
      const xx = xd(c.a).toFixed(1);
      svg += '<g class="wcyc"><line x1="' + xx + '" x2="' + xx + '" y1="' + padT + '" y2="' + (H - padB) + '"/><circle r="3" cx="' + xx + '" cy="' + (padT - 7) + '"/><title>Początek miesiączki: ' + dmy(c.a) + '</title></g>';
    }
    if (byCyc) for (const c of cyc) {   // the mean of each cycle across its days (the one in progress lighter: not every phase yet)
      if (c.avg == null || c.b <= start || c.a >= end) continue;
      const x1 = xd(c.a < start ? start : c.a) + 2, x2 = xd(c.b > end ? end : c.b) - 2, yy = y(c.avg);
      if (x2 - x1 < 2) continue;
      svg += '<line class="wavg' + (c.done ? '' : ' wip') + '" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"><title>Cykl od ' + dmy(c.a) + (c.done ? ' (' + c.len + ' dni)' : ' (trwa, dzień ' + c.len + ')') + ': średnio ' + fmtKg(c.avg) + ' kg (' + c.n + ' pom.)</title></line>';
      if (x2 - x1 >= 30) svg += '<text class="wavg-l' + (c.done ? '' : ' wip') + '" x="' + ((x1 + x2) / 2).toFixed(1) + '" y="' + (yy - 6).toFixed(1) + '" text-anchor="middle">' + fmtKg(c.avg) + '</text>';
    }
    if (!byCyc) for (const wk of weeks) {
      if (wk.avg == null) continue;
      const x1 = xd(wk.m) + 2, x2 = xd(addDays(wk.m, 7)) - 2, yy = y(wk.avg);
      svg += '<line class="wavg" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"><title>Tydzień od ' + wk.m + ': średnio ' + fmtKg(wk.avg) + ' kg (' + wk.n + ' pom.)</title></line>';
      if (ww >= 30) svg += '<text class="wavg-l" x="' + ((x1 + x2) / 2).toFixed(1) + '" y="' + (yy - 6).toFixed(1) + '" text-anchor="middle">' + fmtKg(wk.avg) + '</text>';
    }
    const fitW = linFit(pts.map(w => ({ x: parseKey(w.date).getTime() / 864e5, y: w.kg })));
    // the legend shows / hides each series (remembered on this device)
    const hide = local.wHide || [], lg = (s, label) => '<button type="button" class="lg-' + s + '" data-action="wseries" data-s="' + s + '" aria-pressed="' + !hide.includes(s) + '" title="Pokaż / ukryj">' + label + '</button>';
    // with cycles the legend offers both means, one at a time (together they would overlap): tapping the other one switches to
    // it, tapping the one shown hides it, as any other series
    const avgLg = !cyc.length ? lg('avg', 'śr. (pn–nd)') : [['week', 'avg', 'śr. (pn–nd)'], ['cycle', 'cavg', 'śr. z cyklu']].map(([m, cls, l]) =>
      '<button type="button" class="lg-' + cls + '" data-action="wavg-mode" data-m="' + m + '" aria-pressed="' + ((m === 'cycle') === byCyc && !hide.includes('avg')) + '" title="Pokaż tę średnią / ukryj">' + l + '</button>').join('');
    h += '<div class="chart-wrap wchart' + hide.filter(s => !s.startsWith('bmi')).map(s => ' hide-' + s).join('') + '">' + svg + '<div class="wlegend">' + lg('dot', 'pomiary') + lg('roll', 'śr. z 7d') + avgLg + (bands.length ? lg('band', 'cel') : '') + (cyc.some(c => c.a >= start && c.a < end) ? lg('cyc', 'miesiączka') : '') + '</div></div>' +
      (fitW && fitW.n >= 3 ? '<div class="trend">Trend tygodniowy: <b class="' + trendCls(fitW.slope * 7) + '">' + fmtDiff(Math.round(fitW.slope * 70) / 10) + ' kg/tydz.</b> · wariancja wokół trendu: <b>' + fmt(fitW.variance, 2) + ' kg²</b> <span class="muted">(odch. std. ' + fmt(fitW.sd, 2) + ' kg, ' + fitW.n + ' pom.)</span></div>'
        : '<div class="trend muted">Trend i wariancja pojawią się przy co najmniej 3 pomiarach w wybranym okresie.</div>');
  }
  return h;
}
// Colour of the weekly trend: none when it rounds to ±0.0; with a weight goal green when it moves towards the middle of the
// range (or stays there), red when away from it; without one a loss is green and a gain red, as before.
function trendCls(perWeek) {
  const v = Math.round(perWeek * 10) / 10, wg = state.settings.wgoal;
  if (!v) return '';
  if (!(wg && wg.on && wg.min > 0 && wg.max >= wg.min)) return v < 0 ? 'good' : 'bad';
  const gk = goalKgAt(liveWeights(), todayKey()), mid = (wg.min + wg.max) / 2, kg = gk ? gk.v : mid;
  return (kg > mid ? v < 0 : v > 0) ? 'good' : 'bad';
}
function saveWeight(ev) {
  ev.preventDefault();
  const date = $('w-date').value, raw = $('w-kg').value.trim().replace(',', '.'), kg = Math.round(parseFloat(raw) * 10) / 10;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $('w-msg').textContent = 'Wybierz datę.'; return; }
  if (!(kg >= 20 && kg <= 400)) { $('w-msg').textContent = 'Podaj wagę w kilogramach, np. 78,4.'; $('w-kg').focus(); return; }
  $('w-msg').textContent = '';
  if (!state.weights) state.weights = [];
  const id = 'w:' + date, now = Date.now(), cur = state.weights.find(w => w.id === id);
  for (const w of state.weights) if (w.date === date && w.id !== id && !w.deleted) { w.deleted = true; w.updatedAt = now; }   // e.g. the day's weight from a Fitatu import
  if (cur) Object.assign(cur, { kg, deleted: false, updatedAt: now });
  else state.weights.push({ id, date, kg, createdAt: now, updatedAt: now, deleted: false });
  $('w-kg').value = ''; $('w-kg').blur();
  // every weigh-in (the latest one, not an older day filled in later) recalculates the goal of the weight goal
  const r = date <= todayKey() && !liveWeights().some(w => w.date > date && w.date <= todayKey()) ? runAutoGoal(true) : null;
  if (r && !r.err) $('wg-msg').textContent = '';   // the "weigh in first" note is done
  commit();
  if (r && !r.err) flash((r.changed ? 'Nowy cel kalorii: ' : 'Cel kalorii bez zmian: ') + fmt(r.kcal) + ' kcal (' + whyLabel(r.meta) + ')' + (r.meta.low ? '. Mało danych, cel orientacyjny.' : '.'));
}

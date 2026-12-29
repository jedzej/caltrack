/* ---------- Month calendar (Dziennik date picker) ---------- */
const MON_NOM = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
// "Anuluj" (or Esc) in the add sheet's day-and-meal modal: back to the day and meal it had when opened.
function calWhenCancel() { const p = ui.calPick;
  if (p && p.orig && p.entry) { ui.entryDate = p.orig.date; ui.entryMeal = p.orig.meal; ui.calPick = null; renderEntryMeals(); return; }
  if (p && p.orig && ui.multi) { p.obj.date = p.orig.date; p.obj.meal = p.orig.meal; if (p.obj === ui.multi.cp) p.obj.off = new Set(); renderMultiPickers(); } ui.calPick = null; }
$('dlg-cal').addEventListener('cancel', () => { if (ui.calPick && ui.calPick.orig) calWhenCancel(); });
function calMealMode(on) { $('cal-meal-box').hidden = $('cal-cancel-btn').hidden = !on; $('cal-close-btn').textContent = on ? 'Gotowe' : 'Zamknij'; $('cal-close-btn').classList.toggle('primary', on); $('cal-close-btn').classList.toggle('ghost', !on); }
function renderCal() {
  const [y, m] = ui.calMonth, first = new Date(y, m, 1), today = todayKey(), gl = liveGoals(state);
  $('cal-title').textContent = MON_NOM[m] + ' ' + y;
  let k = addDays(dateKey(first), -((first.getDay() + 6) % 7));   // Monday on/before the 1st
  let h = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(d => '<span class="dow">' + d + '</span>').join('');
  for (let i = 0; i < 42; i++, k = addDays(k, 1)) {
    const d = parseKey(k), list = liveEntries(state, k), out = d.getMonth() !== m;
    if (i >= 35 && out) break;
    const st = list.length ? (blind() ? '' : goalStatus(sumEntries(list).kcal, (goalAt(state, k, gl) || {}).kcal) || 'nogoal') : null;
    h += '<button type="button" data-action="cal-day" data-date="' + k + '" class="' + (out ? 'out' : '') + (k === today ? ' today' : '') + '" aria-pressed="' + (k === (ui.calPick ? ui.calPick.sel : ui.date)) + '" aria-label="' + esc(longDate(k)) + (list.length ? ', ' + list.length + ' ' + plWpis(list.length) : '') + '">' +
      d.getDate() + (st !== null ? '<i class="' + st + '"></i>' : '') + '</button>';
  }
  $('cal-grid').innerHTML = h;
}
/* Swipe left/right on the diary changes the day: the day follows the finger, then slides out and the next one slides in. */
(() => {
  // Listen on <main>, not the diary section: with the meals collapsed the section ends high up and the empty space below it
  // belongs to <main>, so a swipe there would not reach a listener on the section.
  const diary = $('view-diary'), view = diary.closest('main'), parts = () => [$('day-meals'), $('day-sum')];
  let sx = 0, sy = 0, st = 0, track = false, drag = false, busy = false;
  const setX = (x, ms) => { for (const el of parts()) { el.style.transition = ms ? 'transform ' + ms + 'ms ease-out, opacity ' + ms + 'ms ease-out' : 'none'; el.style.transform = x ? 'translateX(' + x + 'px)' : ''; el.style.opacity = x ? String(Math.max(.35, 1 - Math.abs(x) / innerWidth)) : ''; } };
  view.addEventListener('touchstart', ev => {
    const t = ev.touches[0];
    track = !busy && !diary.hidden && ev.touches.length === 1 && !ev.target.closest('input, textarea, svg[data-tip], dialog, .datenav');
    drag = false; sx = t.clientX; sy = t.clientY; st = Date.now();
  }, { passive: true });
  view.addEventListener('touchmove', ev => {
    if (!track) return;
    const t = ev.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (!drag) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { track = false; return; }   // vertical scroll: leave it alone
      if (Math.abs(dx) < 12) return;
      drag = true;
    }
    setX(dx * 0.9, 0);
  }, { passive: true });
  const end = ev => {
    if (!track) return; track = false;
    if (!drag) return;
    const t = ev.changedTouches[0], dx = t.clientX - sx, fast = Date.now() - st < 300 && Math.abs(dx) > 40;
    if (Math.abs(dx) < innerWidth * 0.22 && !fast) { setX(0, 160); return; }   // not far enough: snap back
    const dir = dx < 0 ? 1 : -1, w = innerWidth;
    busy = true;
    setX(-dir * w, 150);
    setTimeout(() => {
      ui.date = addDays(ui.date, dir); render();
      setX(dir * w * 0.6, 0);
      requestAnimationFrame(() => requestAnimationFrame(() => { setX(0, 200); setTimeout(() => { busy = false; }, 210); }));
    }, 150);
  };
  view.addEventListener('touchend', end, { passive: true });
  view.addEventListener('touchcancel', () => { if (drag) setX(0, 160); track = false; }, { passive: true });
})();

/* ---------- Date range picker (Historia, Pomiar) ---------- */
const RANGE_PRESETS = [[14, '2 tyg.'], [28, '4 tyg.'], [56, '8 tyg.'], [84, '12 tyg.'], [365, 'Rok']];
function getRange(key, defDays) {
  if (!ui[key]) {   // restore the last choice for this view from localStorage
    let saved = null; try { saved = JSON.parse(prefGet('range:' + key) || 'null'); } catch (e) { }
    const okKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
    ui[key] = saved && saved.days > 0 ? { days: +saved.days } : saved && okKey(saved.from) && okKey(saved.to) ? { from: saved.from, to: saved.to, days: null } : { days: defDays };
  }
  const r = ui[key];
  if (r.days) { r.to = todayKey(); r.from = addDays(r.to, -(r.days - 1)); }   // presets follow "today"
  if (r.to > todayKey()) r.to = todayKey();
  if (r.from > r.to) r.from = r.to;
  return r;
}
function saveRange(key) { const r = ui[key]; if (r) prefSet('range:' + key, JSON.stringify(r.days ? { days: r.days } : { from: r.from, to: r.to })); }
function renderRange(el, key, defDays) {
  const r = getRange(key, defDays);
  el.innerHTML = '<div class="range-dates"><label class="f">Od<input type="date" data-range="' + key + '" data-end="from" value="' + r.from + '" max="' + todayKey() + '"></label>' +
    '<label class="f">Do<input type="date" data-range="' + key + '" data-end="to" value="' + r.to + '" max="' + todayKey() + '"></label></div>' +
    '<div class="seg range-presets" role="group" aria-label="Szybki wybór okresu">' + RANGE_PRESETS.map(([d, l]) => '<button type="button" data-action="range-preset" data-range="' + key + '" data-days="' + d + '" aria-pressed="' + (r.days === d) + '">' + l + '</button>').join('') + '</div>';
  return r;
}
// Today counts towards averages and balances only once its last visible meal has something eaten (a half-eaten day would
// pull the averages down). Past days count unless marked as not fully recorded (dayPart).
const lastMeal = () => { const c = mealCfg(); return MEALS.filter(m => c[m].on).pop() || 'kolacja'; };
const dayPart = k => (state.dayMarks || []).some(d => d.date === k && d.part && !d.deleted);
const partWord = k => dayPart(k) ? 'niepełny zapis' : 'w trakcie';   // a day with entries that is not counted
// part: true = not everything was recorded, false = a whole day after all, null = the mark removed
function setDayMark(k, part) {
  const now = Date.now(), id = 'd:' + k, cur = (state.dayMarks || (state.dayMarks = [])).find(d => d.id === id), v = { part: !!part, updatedAt: now, deleted: part == null };
  if (cur) Object.assign(cur, v); else state.dayMarks.push({ id, date: k, createdAt: now, ...v });
  if (state.settings.wgoal && state.settings.wgoal.on) runAutoGoal(true);   // the needs, and so the goal, may change
}
// Finished days in [from, to] that look only partly recorded and were not answered yet (oddDays), newest first
function oddList(from, to) {
  const im = intakeByDay(), days = [], known = new Set((state.dayMarks || []).filter(d => !d.deleted).map(d => d.date)), last = addDays(todayKey(), -1);
  for (let k = addDays(from, -14); k <= addDays(to, 14) && k <= last; k = addDays(k, 1)) { const x = im.get(k); if (x) days.push({ k, kcal: x.kcal, n: dayDone(k) ? x.n : 0 }); }
  return oddDays(days, known).filter(d => d.k >= from && d.k <= to).reverse();
}
const markBtns = k => '<div class="dq-btns"><button type="button" class="btn sm" data-action="day-mark" data-date="' + k + '" data-v="part">Niepełny zapis</button><button type="button" class="btn ghost sm" data-action="day-mark" data-date="' + k + '" data-v="full">To cały dzień</button></div>';
const oddText = d => blind() ? 'wyjątkowo mało wpisów' : fmt(d.kcal) + ' kcal, a zwykle ok. ' + fmt(Math.round(d.usual / 50) * 50);
// The Diary: a marked day says so; else a question about this day, or on today about the last such day of the week
function dayMarkHTML(k) {
  const today = todayKey(); if (k > today) return '';
  if (dayPart(k)) return '<div class="day-q part"><span><b>Niepełny zapis</b>Ten dzień nie liczy się do średnich, bilansu ani zapotrzebowania.</span><div class="dq-btns"><button type="button" class="btn ghost sm" data-action="day-mark" data-date="' + k + '" data-v="none">Cofnij</button></div></div>';
  const d = k === today ? oddList(addDays(today, -7), addDays(today, -1))[0] : oddList(k, k)[0];
  return d ? '<div class="day-q"><span><b>Czy to cały dzień?</b>' + esc(d.k === today || d.k === k ? '' : dayTitle(d.k) + ': ') + oddText(d) + '. Jeśli czegoś brakuje, oznacz niepełny zapis: inaczej zaniży zapotrzebowanie.</span>' + markBtns(d.k) + '</div>' : '';
}
// Why the needs are held (needsSmart): a break in the records or a change of diet
const heldWhy = r => r.gap ? 'przerwa w zapisach ' + dm2(r.gap.a) + '–' + dm2(r.gap.b) : 'zmiana diety';
function dayDone(k) { return !dayPart(k) && (k !== todayKey() || eatenEntries(state, k).some(e => e.meal === lastMeal())); }
function needsCaption(days, res) {
  const pts = days.map((d, i) => res[i] && res[i].tdee > 0 ? { k: d.k, v: Math.round(res[i].tdee / 10) * 10, r: res[i] } : null).filter(Boolean);
  if (!pts.length) return '<div class="trend muted">Linia zapotrzebowania pojawi się przy dodanych posiłkach i co najmniej dwóch ważeniach w ostatnich 4 tygodniach (w tym jednym z ostatnich 14 dni).</div>';
  const last = pts[pts.length - 1], r = last.r, note = r.uncertain ? 'niepewne, początek śledzenia' : r.held ? 'wstrzymane od ' + dayTitle(r.held).toLowerCase() + ' (' + heldWhy(r) + ')' : r.low && r.low.length ? 'mało danych' : '';
  return '<div class="trend" title="Średnio zjedzone kcal z ' + (r.cl ? r.cl + ' dni (długość cyklu)' : '14 dni') + ' minus energia zmiany wagi (7700 kcal/kg). Po zmianie diety i na początku śledzenia pomijany jest pierwszy spadek wagi (woda, glikogen).">Zapotrzebowanie ≈ <b>' + fmt(last.v) + ' kcal/dzień</b>' +
    ' <span class="muted">' + [r.held ? '' : 'jesz ' + fmt(r.intake) + ' kcal, waga ' + fmtDiff(r.dKg) + ' kg/tydz.', note].filter(Boolean).map(x => '· ' + x).join(' ') + '</span></div>';
}
// Analizy → Żywienie (rg: the range chosen above the tabs)
function renderHistory(rg) {
  const gl = liveGoals(state);
  const days = [];
  for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) {
    const list = eatenEntries(state, k), m = {}, mm = {};
    for (const e of list) { const n = entryNutrition(e), x = mm[e.meal] || (mm[e.meal] = { kcal: 0, p: 0, f: 0, c: 0 }); for (const q in x) x[q] += n[q]; m[e.meal] = x.kcal; }
    days.push({ k, t: sumEntries(list), n: list.length, m, mm, goal: goalAt(state, k, gl), partial: list.length > 0 && !dayDone(k) });
  }
  const counted = d => d.n > 0 && !d.partial, partial = days.find(d => d.partial && !dayPart(d.k)), parts = days.filter(d => dayPart(d.k)).length;
  const gArr = key => days.map(d => d.goal ? d.goal[key] : 0), g = gArr('kcal');   // goal of each day
  const goalLabel = key => { const vals = [...new Set(days.filter(d => d.n).map(d => d.goal ? d.goal[key] : 0))], last = days.length && days[days.length - 1].goal, u = key === 'kcal' ? ' kcal' : ' g';
    return vals.length > 1 ? 'cel zmienny, teraz ' + (last ? fmt(last[key]) + u : 'brak') : last ? 'cel ' + fmt(last[key]) + u : 'bez celu'; };
  const W = Math.max(300, Math.min(640, $('history-content').clientWidth || 600));
  const im = intakeByDay(), ws = liveWeights(), needsRes = days.map(d => d.k <= todayKey() ? needsAt(d.k, im, ws) : null);
  const needsArr = needsRes.map(r => r && r.tdee > 0 ? Math.round(r.tdee / 10) * 10 : null);
  const svg = barChart(days, 'kcal', g, 'kcal', W, 220, 'Kalorie zjedzone, cel i szacowane zapotrzebowanie', needsArr, needsRes.map(r => !!(r && r.uncertain)));
  const loggedM = days.filter(counted);
  const avgOf = k => loggedM.length ? loggedM.reduce((s, d) => s + d.t[k], 0) / loggedM.length : 0;
  const macroCharts = [['p', 'Białko'], ['f', 'Tłuszcz'], ['c', 'Węglowodany']].map(([k, nm]) =>
    '<div class="macro-chart"><div class="mc-head"><b>' + nm + '</b><span class="muted small num">' + goalLabel(k) + ' · średnio ' + fmt(avgOf(k)) + ' g</span></div>' +
    '<div class="chart-wrap">' + barChart(days, k, gArr(k), 'g', W, 150, nm + ' w wybranym okresie na tle celu') + '</div></div>').join('');
  const logged = days.filter(counted);
  // Energy from macronutrients: the period's split (all the days with entries added up, as the gram averages above) and each day
  const avgSh = macroShares({ p: avgOf('p'), f: avgOf('f'), c: avgOf('c') });
  const lastG = days.length && days[days.length - 1].goal, gSh = lastG && lastG.kcal > 0 ? macroShares(lastG) : null;   // the goal in force now (end of the period)
  const anyG = days.some(d => d.goal && d.goal.kcal > 0 && macroShares(d.goal));
  const shRow = (cls, l, pc, g) => '<div class="ms-row' + cls + '"><span>' + l + '</span><b class="num">' + pc + '<i>%</i></b><small class="num">' + g + ' g</small></div>';
  const shareCard = '<div class="macro-chart"><div class="mc-head"><b>Energia z makroskładników</b><span class="muted small">% kcal z białka, tłuszczu i węglowodanów</span></div>' +
    (avgSh ? '<div class="wstats mshare">' + MACRO_SER.map(([k, nm]) => '<div style="--mc:var(--m-' + k + ')"><span class="ms-name"><span class="lf">' + nm + '</span><span class="ls">' + (k === 'c' ? 'Węglow.' : nm) + '</span></span>' +
      shRow('', 'spożycie', fmt(avgSh[k]), fmt(avgOf(k))) + (gSh ? shRow(' ms-goal', 'cel', fmt(gSh[k]), fmt(lastG[k])) : '') + '</div>').join('') + '</div>' +
      '<div class="muted small">Spożycie: średnio w okresie (' + logged.length + ' ' + (logged.length === 1 ? 'dzień' : 'dni') + ' z wpisami)' + (gSh ? '; cel: obecny' : '') + '. Białko i węglowodany 4 kcal/g, tłuszcz 9 kcal/g.' + (anyG ? ' Linie na wykresie: podział celu obowiązującego w danym dniu.' : '') + '</div>' : '') +
    '<div class="chart-legend">' + MACRO_SER.map(([k, nm]) => '<span class="ml" style="--mc:var(--m-' + k + ')">' + nm + '</span>').join('') + (anyG ? '<span class="lg-goal">podział celu</span>' : '') + '</div>' +
    '<div class="chart-wrap">' + macroShareChart(days, W, 180, 'Udział białka, tłuszczu i węglowodanów w energii każdego dnia na tle podziału celu') + '</div></div>';
  const avg = logged.length ? logged.reduce((s, d) => s + d.t.kcal, 0) / logged.length : 0;
  const inGoal = logged.filter(d => goalStatus(d.t.kcal, d.goal && d.goal.kcal) === 'ok').length;
  const list = days.some(d => d.n) ? '' : '<div class="empty">Brak wpisów w wybranym okresie.</div>';   // the days themselves: in the calendar above
  const mc = mealCfg(), shownMeals = MEALS.filter(m => mc[m].on || days.some(d => d.m[m] > 0));
  // By meal: calories or one macro, in kcal / grams or as each meal's share of the day (how the split between meals changed)
  const mk = ['kcal', 'p', 'f', 'c'].includes(prefGet('histMealKey')) ? prefGet('histMealKey') : 'kcal', mpct = prefGet('histMealPct') === '1';
  const mfocus = MEALS.includes(prefGet('histMealFocus')) && shownMeals.includes(prefGet('histMealFocus')) ? prefGet('histMealFocus') : null;
  const MK = { kcal: ['Kalorie', 'Kalorie'], p: ['Białko', 'Białko'], f: ['Tłuszcz', 'Tłuszcz'], c: ['Węglowodany', 'Węglow.'] };
  const shareAvg = m => { const ds = logged.filter(d => d.mm && MEALS.some(x => d.mm[x] && d.mm[x][mk] > 0)); if (!ds.length) return null;
    return ds.reduce((a, d) => { const t = MEALS.reduce((s, x) => s + ((d.mm[x] && d.mm[x][mk]) || 0), 0); return a + ((d.mm[m] && d.mm[m][mk]) || 0) / t; }, 0) / ds.length * 100; };
  const mealChart = '<div class="macro-chart"><div class="mc-head"><b>' + MK[mk][0] + ' wg posiłków</b><span class="muted small">' + (mpct ? 'udział posiłków w dniu' : mk === 'kcal' ? 'kcal dziennie' : 'gramy dziennie') + '</span></div>' +
    '<div class="row hm-ctl"><div class="seg hm-seg" role="group" aria-label="Składnik">' + Object.entries(MK).map(([k, l]) => '<button type="button" data-action="hist-meal-key" data-k="' + k + '" aria-pressed="' + (k === mk) + '"><span class="lf">' + l[0] + '</span><span class="ls">' + l[1] + '</span></button>').join('') + '</div>' +
    '<div class="seg hm-seg" role="group" aria-label="Jednostka"><button type="button" data-action="hist-meal-pct" data-v="0" aria-pressed="' + !mpct + '">' + (mk === 'kcal' ? 'kcal' : 'g') + '</button><button type="button" data-action="hist-meal-pct" data-v="1" aria-pressed="' + mpct + '">%</button></div></div>' +
    // a tap on a meal in the legend puts it at the bottom of the bars, the only one in colour (again: all meals)
    '<div class="chart-legend ml-pick' + (mfocus ? ' focused' : '') + '">' + shownMeals.map(m => { const a = mpct ? shareAvg(m) : null; return '<button type="button" class="ml" data-action="hist-meal-focus" data-m="' + m + '" aria-pressed="' + (mfocus === m) + '" style="--mc:var(--meal-' + m + ')" title="' + (mfocus === m ? 'Pokaż wszystkie posiłki' : 'Porównaj ten posiłek między dniami') + '"><span>' + MEAL_LABELS[m] + (a != null ? ' ' + fmt(a) + '%' : '') + '</span></button>'; }).join('') + '</div>' +
    '<div class="chart-wrap">' + mealStackChart(days, mpct ? [] : gArr(mk), W, 200, MK[mk][0] + (mpct ? ': udział posiłków w każdym dniu' : ' dziennie z podziałem na posiłki') + (mfocus ? ', wyróżniony: ' + MEAL_LABELS[mfocus] : ''), mk, mpct, mfocus) + '</div>' +
    (mk !== 'kcal' || mpct ? '<div class="mc-sub"><b>Kalorie dziennie</b><span class="muted small">suma dnia, dla porównania</span></div><div class="chart-wrap">' + barChart(days, 'kcal', g, 'kcal', W, 96, 'Kalorie dziennie (suma) pod wykresem wg posiłków', null, null, true) + '</div>' : '') +
    (mpct ? '<div class="muted small">Przy posiłkach: średni udział w dniach z wpisami w wybranym okresie.</div>' : '') + '</div>';
  const hk = ['kcal', 'p', 'f', 'c'].includes(prefGet('histHeatKey')) ? prefGet('histHeatKey') : 'kcal';
  const heatCard = '<div class="macro-chart"><div class="mc-head"><b>Kalendarz</b><span class="muted small">' + MK[hk][0].toLowerCase() + ' na tle celu dnia</span></div>' +
    '<div class="row hm-ctl"><div class="seg hm-seg" role="group" aria-label="Składnik kalendarza">' + Object.entries(MK).map(([k, l]) => '<button type="button" data-action="hist-heat-key" data-k="' + k + '" aria-pressed="' + (k === hk) + '"><span class="lf">' + l[0] + '</span><span class="ls">' + l[1] + '</span></button>').join('') + '</div></div>' +
    heatmapHTML(hk, W, ui.heatSel, ui.heatPage) + '</div>';
  const hidden = blind() && !ui.historyReveal;
  $('history-content').innerHTML = hidden ? '<div class="chart-wrap" aria-hidden="true" style="height:240px"></div>' :
    '<div class="mc-head"><b>Spożycie kalorii</b><span class="muted small">kcal dziennie</span></div>' +
    '<div class="row small muted"><span>Dni z wpisami: <b class="num">' + logged.length + '</b></span><span>Średnio: <b class="num">' + fmt(avg) + ' kcal</b></span><span>W zakresie (' + tolLabel() + '): <b class="num">' + inGoal + '</b></span></div>' +
    '<div class="chart-legend"><span class="ok">w zakresie</span>' + (tolPref() === 'below' ? '' : '<span class="under">poniżej</span>') + '<span class="over">powyżej</span>' + (logged.some(d => !(d.goal && d.goal.kcal > 0)) ? '<span class="nogoal">bez celu</span>' : '') + '<span class="lg-goal">cel</span>' + (needsArr.some(Boolean) ? '<span class="lg-needs">zapotrzebowanie</span>' : '') + '</div>' +
    '<div class="chart-wrap">' + svg + '</div>' + needsCaption(days, needsRes) + (partial ? '<div class="muted small">Dziś liczy się do średnich po dodaniu posiłku: ' + MEAL_LABELS[lastMeal()] + '.</div>' : '') + (parts ? '<div class="muted small">Dni z niepełnym zapisem (nie liczą się do średnich): ' + parts + '.</div>' : '') + mealChart + heatCard + '<h3 class="eyebrow" style="margin:6px 0 0">Makroskładniki</h3>' + shareCard + macroCharts + list;
  $('history-content').classList.toggle('blurred', hidden);
  $('history-veil').hidden = !hidden;
}

function renderSettings() {
  renderFitSettings();
  renderGoalHist();
  renderWGoal();
  const ed = ui.goalEdit && liveGoals(state).find(x => x.date === ui.goalEdit), curGoal = goalAt(state, todayKey());
  const saved = savedGoalKind(), kind = ui.goalKind || (ed ? (ed.none ? 'none' : 'kcal') : saved);
  for (const k of ['none', 'kcal', 'weight']) $('gk-' + k).setAttribute('aria-pressed', String(kind === k));
  $('gk-info').textContent = { none: 'Tylko sumy kalorii i makro, bez porównań z celem.', kcal: 'Stały cel kalorii i makro, który ustawiasz sam.', weight: '' }[kind];
  $('gk-info').hidden = !$('gk-info').textContent.trim();
  $('goal-fields').hidden = kind !== 'kcal';
  $('g-save').textContent = kind === 'none' ? 'Zapisz: tylko zliczanie' : 'Zapisz cele';
  renderStabs(kind);
  $('g-cancel').hidden = !ed; $('g-head').textContent = ed ? 'Edycja celu od ' + (ed.date === GOAL_START ? 'początku' : dmy(ed.date)) : ''; $('g-head').hidden = !ed;   // a heading only while editing an older goal
  const g0 = ed && !ed.none ? ed : curGoal || state.settings.goals, g = g0 && g0.kcal > 0 ? g0 : null;   // no goal yet: empty fields, no made-up numbers
  if (!$('goals-form').contains(document.activeElement)) {   // don't clobber what the user is typing
    $('g-from').value = ed ? ed.date : todayKey();
    for (const [id, k] of [['g-kcal', 'kcal'], ['g-p', 'p'], ['g-f', 'f'], ['g-c', 'c']]) $(id).value = g ? numIn(g[k]) : '';
    const kc = g ? (g.kcal > 0 ? g.kcal : 4 * g.p + 9 * g.f + 4 * g.c || 1) : 0;
    const pp = g ? Math.round(4 * g.p / kc * 100) : 25, fp = g ? Math.round(9 * g.f / kc * 100) : 30;   // percentages: a common split to start from
    $('g-pp').value = pp; $('g-fp').value = fp; $('g-cp').value = Math.max(0, 100 - pp - fp);
  }
  renderGoalsCalc();
  if (!$('meals-set').contains(document.activeElement) || document.activeElement.type === 'checkbox') {
    const c = mealCfg(), cur = nowMeal();
    $('meal-rows').innerHTML = MEALS.map(m => '<div class="meal-row' + (c[m].on ? '' : ' off') + '"><label><input type="checkbox" data-meal-on="' + m + '"' + (c[m].on ? ' checked' : '') + '>' + MEAL_LABELS[m] +
      (m === cur ? ' <span class="tag">teraz</span>' : '') + '</label>' +
      '<input type="time" step="300" data-meal-time="' + m + '" value="' + c[m].time + '" aria-label="Pora: ' + MEAL_LABELS[m] + '"' + (c[m].on ? '' : ' disabled') + '></div>').join('');
  }
  $('tol-seg').innerHTML = TOL_OPTIONS.map(([v, l]) => '<button type="button" data-action="tol" data-tol="' + v + '" aria-pressed="' + (tolPref() === v) + '">' + l + '</button>').join('');
  $('tol-info').textContent = tolPref() === 'below' ? 'Zielone jest wszystko do celu włącznie, czerwone powyżej celu. Kolory w Dzienniku i Historii; ustawienie zapisane na tym urządzeniu.'
    : 'Zielone, gdy wartość mieści się w ±' + tolPref() + '% celu; niebieskie poniżej, czerwone powyżej. Kolory w Dzienniku i Historii; ustawienie zapisane na tym urządzeniu.';
  const cid = $('client-id'); if (document.activeElement !== cid) cid.value = state.settings.driveClientId || DEFAULT_CLIENT_ID;
  const cur = Sync.clientId();
  $('drive-link-box').hidden = !cur;
  if (cur) $('drive-link').textContent = driveLink(cur);
  const th = prefGet('theme') || 'system';
  for (const t of ['system', 'light', 'dark']) $('theme-' + t).setAttribute('aria-pressed', String(th === t));
  $('about-db').textContent = DB.ready ? 'Baza produktów: ' + fmt(DB.rows.length) + ' produktów' + (DB.generated ? ', wygenerowana ' + new Date(DB.generated).toLocaleDateString('pl-PL') : '') + (DB.sample ? ' (DANE PRZYKŁADOWE)' : '') + '. Wczytana w ' + DB.ms + ' ms.' : (DB.error ? 'Baza produktów niedostępna.' : 'Baza produktów: wczytywanie…');
  if (Sync.clientId() && !Sync.envProblem()) Sync.loadGIS().catch(() => { });
  $('howto-origin').textContent = /^https?:$/.test(location.protocol) ? location.origin : '(otwórz aplikację przez http:// lub https://)';
  { const h = location.hostname, w = $('howto-origin-warn');
    const priv = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || /\.local$/.test(h);
    w.hidden = !(priv && location.protocol === 'http:');
    w.textContent = 'Google nie przyjmie tego adresu: dozwolone są tylko http://localhost albo https:// w publicznej domenie. Na telefonie otwieraj aplikację z hostingu https (np. GitHub Pages, Netlify).'; }
  { const b = BUILD_INFO, d = b && new Date(b.time);
    $('about-build').textContent = d && !isNaN(d) ? 'Wersja aplikacji: zbudowana ' + d.toLocaleString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + (b.rev ? ' · ' + b.rev : '') + '.' : 'Wersja aplikacji: wersja deweloperska (bez znacznika czasu).'; }
  $('about-layout').textContent = 'Układ: ' + layoutInfo();
  $('about-storage').textContent = 'Zapis lokalny: ' + ({ idb: 'IndexedDB', ls: 'localStorage', mem: 'tylko pamięć (dane znikną po zamknięciu karty)' })[Store.mode] + '. Wpisów: ' + liveEntries(state).length + '.';
}


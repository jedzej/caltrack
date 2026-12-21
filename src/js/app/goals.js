/* ---------- Goal history and the weight goal ---------- */
const dmy = k => { const d = parseKey(k); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear(); };
// Upsert the goal record of `date` (replacing the one at `oldDate` when an edit moved it). The very first logged goal keeps the
// goal used so far as a record "from the beginning", so earlier days keep their goal.
function saveGoalRec(date, g, source, oldDate, meta) {
  const now = Date.now(), log = state.goalLog || (state.goalLog = []);
  if (!liveGoals(state).length && date !== GOAL_START) {
    const old = state.settings.goals;
    log.push(normGoalRec({ date: GOAL_START, ...(old && old.kcal > 0 ? old : { none: true }), source: 'manual', createdAt: now, updatedAt: now }));
  }
  if (oldDate && oldDate !== date) { const o = log.find(x => x.date === oldDate); if (o) { o.deleted = true; o.updatedAt = now; } }
  const rec = normGoalRec({ date, ...g, source, meta, createdAt: now, updatedAt: now });
  const i = log.findIndex(x => x.id === rec.id);
  if (i >= 0) { rec.createdAt = log[i].createdAt || now; log[i] = rec; } else log.push(rec);
  syncCurrentGoal();
}
function syncCurrentGoal() {   // settings.goals mirrors today's goal (older app versions and other devices read it)
  const cur = goalAt(state, todayKey());
  if (cur && ['kcal', 'p', 'f', 'c'].some(k => state.settings.goals[k] !== cur[k])) { state.settings.goals = { kcal: cur.kcal, p: cur.p, f: cur.f, c: cur.c }; touchSettings(); }
}
function goalText(g) { return g.none ? 'bez celu (tylko zliczanie)' : fmt(g.kcal) + ' kcal · B ' + fmt(g.p) + ' · T ' + fmt(g.f) + ' · W ' + fmt(g.c); }
const WHY_L = { cut: 'redukcja', bulk: 'nadwyżka', keep: 'utrzymanie (waga w przedziale)' };
// keep: toward set = a light deficit / surplus towards the middle of the range; rate 0 = near the middle (older records: rate > 0)
const keepKcal = m => Math.round(m.rate * 7700 / 7);
function whyLabel(m) {
  if (m.why !== 'keep') return WHY_L[m.why];
  if (m.toward) return 'w przedziale, lekko w stronę środka (' + fmt((m.min + m.max) / 2, 1) + ' kg): ' + (m.toward === 'cut' ? '−' : '+') + fmt(keepKcal(m)) + ' kcal/dzień';
  return m.rate === 0 ? 'utrzymanie (blisko środka przedziału)' : WHY_L.keep;
}
function autoMetaText(m) {
  return (m.kgN ? 'śr. waga z ' + (m.cl ? 'cyklu (' + m.cl + ' dni) ' : '7 dni ') : 'waga ') + fmt(m.kg, 1) + ' kg' + (m.kgN ? ' (' + m.kgN + ' ' + (m.kgN === 1 ? 'ważenie' : m.kgN < 5 ? 'ważenia' : 'ważeń') + ')' : '') + ' (cel ' + fmt(m.min, 1) + '–' + fmt(m.max, 1) + '), zapotrzebowanie ≈ ' + fmt(m.tdee) + ' kcal (' + 'śr. z ' + (m.cl || 14) + ' dni ' + fmt(m.intake) + ' kcal/dzień, waga ' + fmtDiff(m.dKg) + ' kg/tydz., ' + (m.method === 'trend' ? 'trend z ważeń' : m.method === 'avgCycle' ? 'średnie z cykli' : 'średnie 14-dniowe') + ') → ' + whyLabel(m) + (m.why === 'keep' ? '' : ' ' + fmt(m.rate, 1) + ' kg/tydz.');
}
function lowDataNote(low) {
  return '<span class="wg-low">Mało danych: ' + esc(low.join(', ')) + '. Cel jest orientacyjny: im więcej dni z dodanymi posiłkami i ważeń (najlepiej kilka w tygodniu), tym dokładniej.</span>';
}
function renderGoalHist() {
  const list = liveGoals(state), today = todayKey();
  $('goal-hist-btn').textContent = 'Pokaż historię celów' + (list.length ? ' (' + list.length + ')' : '');
  if (!list.length) { $('goal-hist').innerHTML = ''; if ($('dlg-ghist').open) closeDialog($('dlg-ghist')); return; }
  const cur = list.filter(g => g.date <= today).pop() || list[0];
  $('goal-hist').innerHTML = list.slice().reverse().map(g =>
    '<div class="gh-row' + (g === cur ? ' cur' : '') + (ui.goalEdit === g.date ? ' edit' : '') + '"><span class="gd">od ' + (g.date === GOAL_START ? 'początku' : dmy(g.date)) + (g.source === 'auto' ? ' <span class="tag">auto</span>' : '') + '</span>' +
    '<span class="gv">' + (g.meta && g.meta.pending ? 'cel wagowy: kalorie po wyliczeniu zapotrzebowania' : goalText(g)) + '</span>' + (g.meta && !g.meta.pending ? '<span class="gm">' + esc(autoMetaText(g.meta)) + (g.meta.low ? ' · mało danych' : '') + '</span>' : '') +
    '<span class="ga"><button type="button" data-action="goal-edit" data-date="' + g.date + '">Edytuj</button>' +
    (list.length > 1 ? '<button type="button" class="danger" data-action="goal-del" data-date="' + g.date + '" data-arm-label="Usunąć?">Usuń</button>' : '') + '</span></div>').join('');
}
// Days with intake for the algorithm: 4 weeks before this week's Monday up to yesterday.
function intakeDays(from, to) { const out = []; for (let k = from; k <= to; k = addDays(k, 1)) { const l = eatenEntries(state, k); out.push({ k, kcal: sumEntries(l).kcal, n: dayDone(k) ? l.length : 0, e: l.length }); } return out; }
// After every weigh-in (and on opening the app when the latest weigh-in has not been used yet), or now when forced: set the
// goal from the weight goal, from today on. A new goal is saved only when it differs by AUTO_STEP kcal or more from the
// automatic goal in force (day-to-day noise would otherwise change it by 10–20 kcal every morning); `always` (the weight goal
// was just saved or "Przelicz teraz") saves it anyway.
const AUTO_STEP = 50;
function runAutoGoal(force, always) {
  const wg = state.settings.wgoal; if (!wg || !wg.on) return null;
  const today = todayKey(), lastW = liveWeights().filter(w => w.date <= today).pop();
  if (!force && lastW && liveGoals(state).some(g => isAutoGoal(g) && g.meta && g.meta.wDate >= lastW.date)) return null;
  const r = autoGoal(wg, intakeDays(addDays(today, -77), today), liveWeights(), today, cycLenNow(today));
  ui.autoErr = r.err || null; ui.autoNeedWeight = !!r.needWeight;
  if (r.err) {
    // Nothing calculated yet: don't fall back to the old manual (or default) goal. From today the goal is "pending" (no kcal
    // goal, totals only) until the energy needs are known. A goal calculated earlier stays in force.
    const cur = liveGoals(state).filter(g => g.date <= today).pop();
    if (!cur || cur.source !== 'auto') { saveGoalRec(today, { none: true }, 'auto', null, { pending: true, min: wg.min, max: wg.max }); r.pendingSaved = true; }
    return r;
  }
  const prev = goalAt(state, today), prevRec = liveGoals(state).filter(g => g.date <= today).pop();
  if (!always && prev && prevRec && isAutoGoal(prevRec) && Math.abs(r.kcal - prev.kcal) < AUTO_STEP)
    return { ...r, kcal: prev.kcal, p: prev.p, f: prev.f, c: prev.c, meta: prevRec.meta || r.meta, calc: r.kcal, changed: false, kept: true };
  saveGoalRec(today, { kcal: r.kcal, p: r.p, f: r.f, c: r.c }, 'auto', null, r.meta);
  r.changed = !prev || prev.kcal !== r.kcal || prev.p !== r.p || prev.f !== r.f || prev.c !== r.c;
  return r;
}
function renderWGoal(force) {
  const wg = ui.wgDraft || state.settings.wgoal || normWGoal(null), focus = !force && $('wgoal-set').contains(document.activeElement) && document.activeElement.type !== 'checkbox';
  if (!focus) {
    // macros to start from: today's goal, else from body weight (protein 1,8 g/kg, fat 0,8 g/kg, carbs 3 g/kg), else empty
    const kg = (ws => ws.length ? ws[ws.length - 1].kg : 0)(liveWeights());
    const cur = (g => g && g.kcal > 0 ? g : kg ? { p: Math.round(kg * 1.8), f: Math.round(kg * 0.8), c: Math.round(kg * 3) } : {})(goalAt(state, todayKey()) || state.settings.goals);
    ui.wgMode = wg.mode;
    $('wg-min').value = wg.min != null ? String(wg.min).replace('.', ',') : ''; $('wg-max').value = wg.max != null ? String(wg.max).replace('.', ',') : '';
    $('wg-rate').value = numIn(wg.rate); $('wg-gain').value = numIn(wg.gain);
    // Protein, fat and carbs in a column; fat and carbs have an "auto" switch (exactly one is on: it gets the rest of the calories,
    // its field is disabled and shows the calculated grams).
    $('wg-fixed').innerHTML = [['p', 'Białko'], ['f', 'Tłuszcz'], ['c', 'Węglowodany']].map(([k, l]) => { const auto = k === ui.wgMode;
      return '<div class="wg-mac' + (auto ? ' auto' : '') + '"><label for="wg-' + k + '">' + l + ' <small>(g)</small></label><input type="text" inputmode="decimal" id="wg-' + k + '" autocomplete="off"' + (auto ? ' disabled placeholder="auto"' : '') + ' value="' + (auto ? '' : numIn(wg[k] != null ? wg[k] : cur[k] || '')) + '">' +
        (k === 'p' ? '<span></span>' : '<button type="button" class="sw" role="switch" aria-checked="' + auto + '" data-action="wg-auto" data-k="' + k + '" aria-label="' + l + ': auto (reszta kalorii)"><i aria-hidden="true"></i>auto</button>') + '</div>'; }).join('');
  }
  renderWgCalc();
  const last = liveGoals(state).filter(isAutoGoal).pop();
  $('wg-status').innerHTML = (ui.autoErr ? '<div class="banner' + (ui.autoNeedWeight ? '' : ' err') + '">' + esc(ui.autoErr) + '</div>' : '') +
    (last ? '<div class="tdee"><span class="muted small">Ostatnie przeliczenie: ' + dmy(last.date) + '</span><b class="big">' + fmt(last.kcal) + ' kcal</b><span>B ' + fmt(last.p) + ' g · T ' + fmt(last.f) + ' g · W ' + fmt(last.c) + ' g</span>' + (last.meta ? '<span class="muted small">' + esc(autoMetaText(last.meta)) + '</span>' : '') + (last.meta && last.meta.low ? lowDataNote(last.meta.low) : '') + '</div>' : '');
}
// The draft's goal as it would be calculated now: the "auto" macro's grams in its (disabled) field, and the kcal under the
// macros; when it cannot be calculated yet (no weigh-in in 7 days, needs unknown…), why.
function renderWgCalc() {
  const el = $('wg-calc'); if (!el || !$('wg-p')) return;
  const today = todayKey(), wg = readWGoal(), rangeErr = wgRangeErr(wg), r = rangeErr ? { err: rangeErr } : autoGoal(wg, intakeDays(addDays(today, -77), today), liveWeights(), today, cycLenNow(today)), k = wg.mode;
  $('wg-' + k).value = r.err ? '' : numIn(r[k]);
  el.innerHTML = r.err ? esc(r.err) : wgEquationHTML(r, wg);
}
// "zapotrzebowanie − deficyt = cel" (or "+ nadwyżka"), every figure labelled with what it is and the pace it comes from.
// Needs shown rounded to 10 kcal like the goal, so the three figures add up and a goal equal to the needs shows 0.
function wgEquationHTML(r, wg) {
  const m = r.meta, need = Math.round(m.tdee / 10) * 10, d = r.kcal - need, dir = m.why === 'keep' ? m.toward : m.why, floor = r.kcal === 1200 && m.tdee - (dir === 'cut' ? 1 : -1) * m.rate * 7700 / 7 < 1200;
  const op = d > 0 ? '+' : d < 0 ? '−' : '±', dL = d < 0 ? 'deficyt' : d > 0 ? 'nadwyżka' : 'bez korekty', pace = m.why === 'keep' && !dir ? 'waga przy środku' : (dir === 'cut' ? '−' : '+') + fmt(m.rate, m.why === 'keep' ? 2 : 1) + ' kg/tydz.' + (m.why === 'keep' ? ', do środka' : '');
  const cell = (v, l, sub, cls) => '<span class="eq-c' + (cls ? ' ' + cls : '') + '"><b>' + v + '</b><span class="eq-l">' + l + '</span>' + (sub ? '<span class="eq-s">' + sub + '</span>' : '') + '</span>';
  return '<div class="wg-eq" role="group" aria-label="Zapotrzebowanie ' + fmt(need) + ' ' + op + ' ' + dL + ' ' + fmt(Math.abs(d)) + ' = cel ' + fmt(r.kcal) + ' kcal">' +
    cell(fmt(need), 'zapotrze&shy;bowanie', 'ile spalasz') + '<span class="eq-op" aria-hidden="true">' + op + '</span>' +
    cell((d < 0 ? '<i class="eq-arr" aria-hidden="true">↓</i>' : d > 0 ? '<i class="eq-arr" aria-hidden="true">↑</i>' : '') + fmt(Math.abs(d)), dL, pace, d < 0 ? 'eq-def' : d > 0 ? 'eq-sur' : '') + '<span class="eq-op" aria-hidden="true">=</span>' +
    cell(fmt(r.kcal), 'cel', 'kcal na dzień', 'eq-goal') + '</div>' +
    '<div class="eq-note">' + (m.why === 'keep' ? keepNote(m, wg) : '1 kg ≈ 7700 kcal, więc ' + fmt(m.rate, 1) + ' kg/tydz. ≈ ' + fmt(Math.round(m.rate * 7700 / 7)) + ' kcal/dzień. ') + (floor ? 'Cel nie schodzi poniżej 1200 kcal. ' : '') + (m.low ? 'Mało danych, cel orientacyjny.' : '') + '</div>';
}
// Inside the range: where the weight is against the middle and why the goal steers a little (or not at all), with the
// same zone and pace as autoGoal (KEEP_DZ / KEEP_PACE).
function keepNote(m, wg) {
  const mid = (m.min + m.max) / 2, half = (m.max - m.min) / 2, dz = Math.min(half, Math.max(KEEP_DZ_MIN, KEEP_DZ * half)), d = m.kg - mid;
  const where = 'Śr. waga ' + fmt(m.kg, 1) + ' kg jest w przedziale ' + fmt(m.min, 1) + '–' + fmt(m.max, 1) + ' kg' + (Math.abs(d) < 0.05 ? ', na środku. ' : ', ' + fmt(Math.abs(d), 1) + ' kg ' + (d > 0 ? 'nad' : 'pod') + ' środkiem (' + fmt(mid, 1) + '). ');
  if (!m.toward) return where + 'Do ' + fmt(dz, 1) + ' kg od środka cel to po prostu zapotrzebowanie.';
  const full = m.toward === 'cut' ? wg.rate : wg.gain;
  return where + 'Dalej niż ' + fmt(dz, 1) + ' kg od środka cel lekko ją do niego kieruje: tym mocniej, im bliżej ' + (d > 0 ? 'górnego' : 'dolnego') + ' limitu, najwyżej ' + Math.round(KEEP_PACE * 100) + '% tempa ' + (m.toward === 'cut' ? 'redukcji' : 'zwiększania') + (full ? ' (' + fmt(KEEP_PACE * full, 2) + ' kg/tydz.)' : '') + '. Teraz ' + fmt(m.rate, 2) + ' kg/tydz. ≈ ' + fmt(keepKcal(m)) + ' kcal/dzień.';
}
// Which goal mode is in force: weight goal on, else today's goal or none.
function savedGoalKind() { return state.settings.wgoal && state.settings.wgoal.on ? 'weight' : goalAt(state, todayKey()) ? 'kcal' : 'none'; }
// Settings tabs; within "Cele" the goal mode decides between the manual form and the weight goal.
function renderStabs(kind) {
  let tab = ui.stab || prefGet('stab') || 'cele';
  if (tab === 'sync') tab = 'dane';   // the old Synchronizacja tab is now part of Dane
  if (tab === 'ai') tab = 'cele';     // Analiza AI moved to Analizy
  ui.stab = tab;
  for (const b of $('set-tabs').querySelectorAll('button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-selected', String(on)); }
  for (const el of document.querySelectorAll('#view-settings [data-stab]'))
    el.hidden = el.dataset.stab !== tab || (el.id === 'goals-form' && kind === 'weight') || (el.id === 'wgoal-set' && kind !== 'weight') || (el.id === 'goal-hist-set' && !$('goal-hist').innerHTML);
}
function readWGoal(mode) {   // the weight-goal form as entered (not saved)
  const g = id => $(id) ? numOrNull($(id).value) : undefined, prev = ui.wgDraft || state.settings.wgoal || normWGoal(null);
  const wg = normWGoal({ ...prev, on: true, min: g('wg-min'), max: g('wg-max'), rate: $('wg-rate').value.replace(',', '.'), gain: $('wg-gain').value.replace(',', '.'), mode: mode || ui.wgMode || prev.mode });
  for (const k of ['p', 'f', 'c']) if ($('wg-' + k) && k !== wg.mode) wg[k] = g('wg-' + k);   // the "auto" one only shows the calculation
  if (wg.min != null && wg.max != null && wg.min > wg.max) [wg.min, wg.max] = [wg.max, wg.min];
  return wg;
}
// "Oblicz z % tłuszczu": the weight at the target body-fat % if only fat mass changes (the lean mass of the 7-day average
// weight stays). The new range keeps the width of the one in the form (2 kg when there is none), centred on that weight.
function wgBfCalc() {
  const today = todayKey(), now = liveWeights().filter(w => w.date > addDays(today, -7) && w.date <= today);
  if (!now.length) return { err: 'Potrzebne jest ważenie z ostatnich 7 dni (zakładka Pomiar).' };
  const kg = now.reduce((s, w) => s + w.kg, 0) / now.length, cur = numOrNull($('wbf-cur').value), tgt = numOrNull($('wbf-tgt').value);
  const r = { kg, n: now.length };
  if (cur == null || tgt == null) return r;
  if (!(cur >= 3 && cur <= 70) || !(tgt >= 3 && tgt <= 70)) return { ...r, err: 'Podaj procent tłuszczu od 3 do 70.' };
  const target = kg * (1 - cur / 100) / (1 - tgt / 100), fm = numOrNull($('wg-min').value), fx = numOrNull($('wg-max').value);
  const width = fm > 0 && fx > 0 && Math.abs(fx - fm) >= 1 ? Math.round(Math.abs(fx - fm) * 10) / 10 : 2;
  const min = Math.round((target - width / 2) * 10) / 10;
  return { ...r, target, fat: kg * cur / 100, fatT: target * tgt / 100, min, max: Math.round((min + width) * 10) / 10 };
}
function renderWgBf() {
  const r = wgBfCalc();
  // Now → target side by side (weight big, body fat % and fat mass under it), what changes, then the range that gets saved.
  const cur = numOrNull($('wbf-cur').value), tgt = numOrNull($('wbf-tgt').value), t = r.target;
  const pct = x => fmt(x, x % 1 ? 1 : 0) + '% tłuszczu', okPct = x => x >= 3 && x <= 70;
  const tile = (cls, label, kg, sub1, sub2) => '<div class="wbf-tile' + cls + '"><span>' + label + '</span><b>' + kg + '<i>kg</i></b><small>' + sub1 + '</small><small>' + sub2 + '</small></div>';
  $('wbf-res').innerHTML = !r.kg ? '' :
    '<div class="wbf-cmp">' +
      tile('', 'Teraz · śr. 7 dni', fmtKg(r.kg), okPct(cur) ? pct(cur) : 'wpisz bieżący %', t ? 'tłuszcz ' + fmtKg(r.fat) + ' kg' : r.n + ' ' + (r.n === 1 ? 'ważenie' : r.n < 5 ? 'ważenia' : 'ważeń')) +
      '<span class="wbf-arrow" aria-hidden="true">→</span>' +
      tile(t ? ' tgt' : ' none', 'Docelowo', t ? fmtKg(t) : '?', t ? pct(tgt) : okPct(tgt) ? pct(tgt) : 'wpisz docelowy %', t ? 'tłuszcz ' + fmtKg(r.fatT) + ' kg' : '&nbsp;') +
    '</div>' +
    (t ? '<div class="wbf-delta"><b>' + fmtDiff(t - r.kg) + ' kg</b> tłuszczu ' + (t <= r.kg ? 'do zrzucenia' : 'do przybrania') + ' · masa beztłuszczowa bez zmian: ' + fmtKg(r.kg - r.fat) + ' kg</div>' +
      '<div class="wbf-goal"><span>Nowy cel wagowy</span><b>' + fmtKg(r.min) + '–' + fmtKg(r.max) + ' kg</b><small>przedział ' + fmt(r.max - r.min, (r.max - r.min) % 1 ? 1 : 0) + ' kg wokół ' + fmtKg(t) + ' kg</small></div>' : '');
  $('wbf-msg').textContent = r.err && (r.target || !r.kg || $('wbf-cur').value && $('wbf-tgt').value) ? r.err : '';
  $('wbf-ok').disabled = !r.target;
  return r;
}
// Why the weight range cannot be saved (both limits, at least 1 kg apart), or ''.
const wgRangeErr = wg => !(wg.min > 0 && wg.max > 0) ? 'Podaj dolny i górny limit masy.' : Math.round((wg.max - wg.min) * 10) < 10 ? 'Przedział masy musi mieć co najmniej 1 kg.' : '';


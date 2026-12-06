/* ---------- Rendering ---------- */
const blind = () => !!state.settings.blindMode;
let productCache = [];
function productButton(p, idx) {
  const u0 = p.units && p.units[0];
  const meta = [p.brand, p.qty, u0 ? '1 ' + u0.one + ' ≈ ' + fmt(u0.g) + ' g' : p.basic && !p.lastGrams ? 'produkt podstawowy' : '', p.lastGrams ? 'ostatnio ' + fmt(p.lastGrams) + ' g' + (u0 && piecesOf(p.lastGrams, u0) ? ' (' + piecesOf(p.lastGrams, u0) + ')' : '') : ''].filter(Boolean).join(' · ');
  return '<button type="button" class="res" data-action="pick" data-idx="' + idx + '">' +
    '<span class="rn">' + (isFav(p) ? '<span class="fav-mark" title="ulubiony">★</span>' : '') + (p.custom || (p.customId && !p.code) ? '<span class="tag">własny</span>' : '') + (p.basic ? '<span class="tag basic">podst.</span>' : '') + esc(p.name) + '</span>' +
    (blind() ? '' : '<span class="rk">' + fmt(p.kcal) + '<small>kcal / 100 g</small></span>') +
    '<span class="rb">' + (esc(meta) || '&nbsp;') + '</span></button>';
}
function render() {
  setCustomBands(state.settings && state.settings.bands);   // your own bands (synced): names and colours for sets and pickers
  document.documentElement.dataset.blind = blind() ? '1' : '0';
  document.documentElement.dataset.dl = twoLine() ? '2' : 'cols';
  // Entering the Diary (from another view, at start, or back to the app after 30 s away): every meal folded but the current one
  if (ui.view === 'diary' && (ui._lastView !== 'diary' || (ui._hiddenAt && Date.now() - ui._hiddenAt > 30000))) { ui.mealOpen = {}; ui.mealReset = Date.now(); }
  ui._lastView = ui.view; ui._hiddenAt = 0;
  document.documentElement.dataset.view = ui.view;
  $('add-bar').hidden = ui.view !== 'diary';
  $('set-blind').textContent = blind() ? 'Wyłącz' : 'Włącz';
  const fit = ui.mode === 'fit';
  document.documentElement.dataset.mode = ui.mode;
  $('mode-eat').setAttribute('aria-pressed', String(!fit)); $('mode-fit').setAttribute('aria-pressed', String(fit));
  for (const v of ['diary', 'recipes', 'history', 'measure', 'settings', ...FIT_VIEWS]) {
    $('view-' + v).hidden = ui.view !== v;
    const nb = $('nav-' + v); if (ui.view === v) nb.setAttribute('aria-current', 'page'); else nb.removeAttribute('aria-current');
    if (v !== 'settings') nb.hidden = fit !== FIT_VIEWS.includes(v);
  }
  if (ui.view === 'workout') renderWorkout();
  if (ui.view === 'plans') renderPlans();
  if (ui.view === 'exercises') renderExLib();
  if (ui.view === 'wlog') renderWlog();
  if (ui.view === 'diary') renderDiary();
  if (ui.view === 'recipes') renderRecipes();
  if (ui.view === 'history') renderHistory();
  if (ui.view === 'measure') renderMeasure();
  if (ui.view === 'settings') renderSettings();
  renderSyncStatus();
  renderLive();
}
// The header's "workout in progress" button: shown on every screen while a workout is running.
function renderLive() {
  const w = activeWorkout(), b = $('wk-live');
  b.hidden = !w;
  if (!b.hidden) $('wk-live-t').textContent = clockText(Date.now() - w.startedAt);
}

// Bottom of the Diary: the day's balance, eaten minus the day's energy needs (needsFor); negative = deficit.
// With a calorie goal, the planned balance (goal minus needs) follows it like a meter's goal: "−480/−500".
// Whole kcal, the same figures as the day summary's "Bilans dnia" (the sign from the rounded value: never "−0").
const signed = v => { v = Math.round(v); return (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v)); };
function balanceRow(k, r, eaten, goalKcal) {
  if (!r) return '<div class="db db-bal unk" title="' + (k > todayKey() ? 'Dzień jeszcze się nie zaczął: spalania tego dnia nie da się jeszcze ocenić' : 'Za mało danych, żeby ocenić spalanie') + ', więc bilans jest nieznany.">' +   // a day ahead, or no data
    '<span class="db-h">Bilans</span><span class="db-t"><b>?</b></span><span class="db-s">nieznany</span></div>';
  if (r.uncertain || !(r.tdee > 0)) return '<div class="db db-bal unk" title="Pierwsze 14 dni śledzenia (od ' + esc(dayTitle(r.uncertain).toLowerCase()) + '): za mało danych, żeby ocenić spalanie, więc bilans jest nieznany.">' +
    '<span class="db-h">Bilans</span><span class="db-t"><b>?</b></span><span class="db-s">nieznany</span></div>';
  const burn = Math.round(r.tdee / 10) * 10, bal = Math.round(eaten - burn), planned = goalKcal > 0 ? goalKcal - burn : null;
    // coloured like the eaten kcal: the balance against the planned one is the eaten kcal against the goal (same tolerance)
  return '<div class="db db-bal ' + (goalKcal > 0 ? goalStatus(eaten, goalKcal) : bal > 0 ? 'plus' : 'minus') + '" title="' + (k === todayKey() ? 'Na razie: z' : 'Z') + 'jedzone ' + fmt(eaten) + ' kcal minus szacowane spalanie ok. ' + fmt(burn) + ' kcal (z ostatnich 14 dni)' + (r.low && r.low.length ? ', mało danych' : '') + '.' +
    (planned != null ? ' Planowany bilans: ' + signed(planned) + ' kcal (cel ' + fmt(goalKcal) + ' kcal minus spalanie).' : '') + ' Minus = deficyt, plus = nadwyżka.">' +
    '<span class="db-h">Bilans</span><span class="db-t"><b>' + signed(bal) + '</b></span>' + (planned != null ? '<span class="db-g" title="Planowany bilans">' + '/' + signed(planned) + '</span>' : '') +
    '<span class="db-s">' + (bal < 0 ? 'deficyt' : bal > 0 ? 'nadwyżka' : 'na zero') + (r.low && r.low.length ? '*' : '') + '</span></div>';
}
// Day summary (tap on the Diary's goal tiles): shown in the Diary in place of the meals and the "Dodaj" button, under the
// date bar (swipe changes the day). A table of kcal and macros (eaten, planned (only if anything is planned), goal, left),
// then "Bilans": the energy needs, the day's balance against them (at the goal and so far) and the rate of weight change
// it implies (eating the goal / eating what was eaten). Rows that cannot be worked out are left out.
function renderDayInfo() {
  const k = ui.date, today = todayKey(), list = liveEntries(state, k), eaten = sumEntries(list), plan = sumEntries(list.filter(e => e.planned).map(e => ({ ...e, planned: false })));
  const g = goalAt(state, k), r = k <= today ? needsAt(k, intakeByDay(), liveWeights()) : needsAt(today, intakeByDay(), liveWeights());
  const tdee = r && !r.uncertain && r.tdee > 0 ? Math.round(r.tdee / 10) * 10 : null, wg = state.settings.wgoal, hasGoal = !!(g && g.kcal > 0);
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(Math.round(v)));
  const rateTxt = kcalDay => { const x = Math.round(kcalDay * 7 / 7700 * 10) / 10; return (x > 0 ? '+' : x < 0 ? '−' : '±') + fmt(Math.abs(x), 1) + '<small>kg/tydz.</small>'; };
  const cls = v => v < 0 ? 'under' : v > 0 ? 'over' : '';
  const row = (label, val, unit, hint, c) => '<div class="dd-row"><span class="l">' + label + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + val + (unit ? '<small>' + unit + '</small>' : '') + '</b>' + (hint ? '<span class="h">' + hint + '</span>' : '') + '</div>';
  // A row split into sub-rows: [label, value html, word (deficyt / nadwyżka / ...), class, caption]
  const group = (label, subs, hint) => '<div class="dd-grp"><span class="l">' + label + '</span>' + subs.map(([l, v, w, c, cap]) =>
    '<div class="dd-sub"><span class="sl">' + l + '</span><span class="w' + (c ? ' ' + c : '') + '">' + w + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b>' + (cap ? '<span class="sh">' + cap + '</span>' : '') + '</div>').join('') + (hint ? '<span class="h">' + hint + '</span>' : '') + '</div>';
  const done = k < today || dayDone(k), ongoing = k === today && !done, withPlan = eaten.kcal + plan.kcal;
  const hasPlan = plan.kcal > 0 || plan.p > 0 || plan.f > 0 || plan.c > 0;
  let h = (!hasGoal && wgPendingAt(k) ? '<div class="dd-tip"><b>Cel wagowy: zbieram dane</b>Jedz jak zwykle, waż się codziennie rano (po toalecie, przed jedzeniem i piciem) i zapisuj wszystko, co jesz. Cel kalorii policzę, gdy będzie znane zapotrzebowanie: potrzebne są posiłki z ostatnich 14 dni i ważenia z kilku tygodni, w tym ważenie z ostatnich 7 dni.</div>' : '') +
    (ongoing ? '<div class="dd-live" role="status"><i aria-hidden="true"></i><span><b>Dzień jeszcze trwa</b>Liczby pokazują stan na teraz; bieżący bilans i tempo zmienią się z kolejnymi posiłkami.</span></div>' : '') +
    '<div class="dd-sec"><h3>Cele kalorii i makroskładników</h3><table class="dd-mac"><thead><tr><th></th><th>Zjedzone</th>' + (hasPlan ? '<th>Plan</th>' : '') + '<th>Cel</th><th>Bilans</th></tr></thead><tbody>' +
    [['kcal', 'Kalorie', 'kcal'], ['p', 'Białko', 'g'], ['f', 'Tłuszcz', 'g'], ['c', 'Węglowodany', 'g']].map(([q, l, u]) => { const gq = g && g[q] > 0 ? g[q] : 0, bl = Math.round(eaten[q]) - Math.round(gq);   // eaten minus the goal: − under it, + over it (as the Diary's BILANS)
      const st = gq ? goalStatus(eaten[q], gq) : '';   // under / ok / over, as in the day bar
      return '<tr' + (q === 'kcal' ? ' class="kc"' : '') + '><td>' + l + '</td><td' + (st ? ' class="' + st + '"' : '') + '>' + fmt(eaten[q]) + ' ' + u + '</td>' + (hasPlan ? '<td>' + (plan[q] > 0 ? fmt(plan[q]) + ' ' + u : '–') + '</td>' : '') + '<td>' + (gq ? fmt(gq) + ' ' + u : '–') + '</td><td' + (st ? ' class="' + st + '"' : '') + '>' + (gq ? (bl > 0 ? '+' : bl < 0 ? '−' : '') + fmt(Math.abs(bl)) + ' ' + u : '–') + '</td></tr>'; }).join('') +
    '</tbody></table>' + (hasGoal ? '<div class="muted small">Cel ' + (g.source === 'auto' ? 'ustawiony automatycznie z celu wagowego' : 'ustawiony ręcznie') + (g.date && g.date !== GOAL_START ? ', obowiązuje od ' + dmy(g.date) : '') + '.</div>' : '') +
    (twoLine() && list.length ? '<div class="day-del"><button type="button" class="btn danger sm" data-action="delete-day" data-arm-label="Na pewno usunąć cały dzień?">' + ICONS.del + ' Usuń dzień</button></div>' : '') +   // two-line layout: only here
    '</div><div class="dd-sec"><h3>Bilans</h3>';
  if (tdee) {
    const word = v => v < 0 ? 'deficyt' : v > 0 ? 'nadwyżka' : 'na zero';
    const gd = hasGoal ? g.kcal - tdee : null, bal = eaten.kcal - tdee, est = hasGoal ? goalStatus(eaten.kcal, g.kcal) : cls(bal);   // as the day bar
    h += row('Zapotrzebowanie', fmt(tdee), 'kcal', 'Szacowane dzienne spalanie: średnio zjedzone kcal z 14 dni minus energia zmiany wagi (7700 kcal/kg)' + (r.low && r.low.length ? '; mało danych, wartość orientacyjna' : '') + (r.held ? '; wstrzymane od ' + dmy(r.held) + ' po zmianie diety' : '') + '.');
    const soFar = ongoing ? ' (na razie, dzień jeszcze trwa)' : '';
    h += group('Bilans dnia', [
      ...(hasGoal ? [['Według celu', sg(gd) + '<small>kcal</small>', word(gd), '', 'Ustalony plan: cel kalorii minus zapotrzebowanie.']] : []),
      ['Według spożycia', sg(bal) + '<small>kcal</small>', word(bal), est, 'Tyle zjedzone tego dnia' + soFar + ', minus zapotrzebowanie.' + (plan.kcal > 0 ? ' Z planem: ' + sg(withPlan - tdee) + ' kcal.' : '')]]);
    h += group('Spodziewane tempo zmiany masy', [
      ...(hasGoal ? [['Według celu', rateTxt(gd), '', '', 'Ustalony plan: tak zmieni się masa, jeśli codziennie zjesz zgodnie z celem' + (wg && wg.on ? ' (cel wagowy zakłada ' + fmt(wg.rate, 1) + ' kg/tydz. redukcji, ' + fmt(wg.gain, 1) + ' kg/tydz. zwiększania)' : '') + '.']] : []),
      ['Według spożycia', rateTxt(bal), '', est, 'Taki efekt będzie mieć odnotowane spożycie' + soFar + ', jeśli tak jeść codziennie.']],
      '7700 kcal ≈ 1 kg. Pierwsze dni po zmianie diety waga skacze też przez wodę i glikogen.');
  } else h += '<div class="muted small">' + (r && r.uncertain ? 'Pierwsze 14 dni śledzenia: zapotrzebowanie, bilans i tempo pojawią się później.' : 'Zapotrzebowanie, bilans i tempo pojawią się przy posiłkach z ostatnich 14 dni i co najmniej dwóch ważeniach w ostatnich 4 tygodniach (w tym jednym z 14 dni).') + '</div>';
  h += '</div>';
  $('dd-body').innerHTML = h;
}
function openDayInfo() {
  if (blind()) return;
  ui.daySum = !ui.daySum; render(); scrollTop();
}
/* Small fork before the "left to eat" figure in the day bar; crossed out when nothing is left. The CSS tilts it 30°, so the
   stroke is drawn shallow here to end up as a "\\" across the "/" of the tilted fork. */
const forkIco = crossed => '<svg class="fk" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 1v3.2a2.5 2.5 0 0 0 5 0V1M6 1v10"/>' + (crossed ? '<path d="M1 4.6L11 7.4"/>' : '') + '</svg>';
function renderDiary() {
  const k = ui.date;
  $('add-to').textContent = MEAL_LABELS[nowMeal()] + ' · ' + dayTitle(k).toLowerCase();   // where the "Dodaj" button adds
  $('date-label').textContent = dayTitle(k);
  $('date-sub').textContent = longDate(k);
  const list = liveEntries(state, k);
  const g = goalAt(state, k) || { kcal: 0, p: 0, f: 0, c: 0 };   // no goal: plain totals
  // Bottom bar: the day totals, or (blind mode) a short note with "Sprawdź cel"
  if (blind()) $('day-bar').classList.remove('has-bal');
  if (blind()) $('day-bar').innerHTML = '<div class="blind-bar"><span><b>Tryb w ciemno</b> Liczby są ukryte. Dodawaj wszystko, wynik sprawdzisz na koniec dnia.</span>' +
    '<button type="button" class="btn sm" id="check-goal" data-action="check-open">Sprawdź cel</button></div>';
  else {
    const t = sumEntries(list);
    // Left to eat: the goal minus what was eaten; a macro is also capped at what the kcal left allow (20 kcal left with
    // 200 g of carbs to go: 5 g of carbs), so following the figures never goes over the calorie goal.
    const kLeft = g.kcal > 0 ? Math.round(g.kcal) - Math.round(t.kcal) : null, KPG = { p: 4, f: 9, c: 4 };
    const leftOf = k => { const lf = Math.round(g[k]) - Math.round(t[k]); return KPG[k] && kLeft != null ? Math.min(lf, Math.floor(Math.max(0, kLeft) / KPG[k])) : lf; };
    // Each figure: left to eat (fork: green while there is something left, red and crossed out when not), eaten, goal;
    // the bar shows eaten against the goal.
    const meter = (cls, label, k, unit, short) => {
      const v = t[k], goal = g[k], st = goalStatus(v, goal), pct = goal > 0 ? Math.min(100, v / goal * 100) : 0;
      const lf = goal > 0 ? leftOf(k) : 0, capped = goal > 0 && lf < Math.round(goal) - Math.round(v);
      return '<div class="db ' + cls + ' ' + st + (goal > 0 ? '' : ' ng') + '" title="' + label.replace(/ · .*/, '') + ': ' + fmt(v) + ' z ' + fmt(goal) + ' ' + unit + (goal > 0 ? ' (' + fmt(v / goal * 100) + '%)' : '') + '">' +
        '<span class="db-h">' + (short ? '<span class="lf">' + label + '</span><span class="ls">' + short + '</span>' : label) + '</span>' +
        (goal > 0 ? '<span class="db-d ' + (lf > 0 ? 'go' : 'stop') + '" title="' + (lf > 0 ? 'Zostało do zjedzenia' + (capped ? ' (tyle, ile pozwalają pozostałe kalorie)' : '') : 'Nic już nie zostało do zjedzenia' + (capped ? ' (kalorie już wyczerpane)' : '')) + '">' + forkIco(lf <= 0) + fmt(Math.max(0, lf)) + '</span>' : '') +
        '<span class="db-t"><b>' + fmt(v) + '</b>' + (cls !== 'db-k' && !(goal > 0) ? '<small class="u">' + unit + '</small>' : '') + '</span>' +
        (goal > 0 ? '<span class="db-g" title="Cel">' + '/' + fmt(goal) + '</span>' : '') +
        (goal > 0 ? '<i role="img" aria-label="' + label + ' ' + Math.round(pct) + '% celu"><s style="--p:' + pct.toFixed(1) + '%"></s></i>' : '<i class="nogoal" aria-hidden="true"></i>') + '</div>';
    };
    const planK = sumEntries(list.filter(e => e.planned).map(e => ({ ...e, planned: false }))).kcal;
    const r = k <= todayKey() ? needsAt(k, intakeByDay(), liveWeights()) : null;
    const bal = balanceRow(k, r, t.kcal, g.kcal);
    $('day-bar').classList.toggle('has-bal', !!bal);
    $('day-bar').innerHTML = (twoLine() ? '<span class="dbl" aria-hidden="true">KCAL</span><span class="dbl" aria-hidden="true">B</span><span class="dbl" aria-hidden="true">T</span><span class="dbl" aria-hidden="true">W</span>' : '') + (wgPendingAt(k) ? '<div class="wg-tip"><b>Cel wagowy: zbieram dane.</b> ' + WG_PENDING_TIP + '</div>' : '') + meter('db-k', planK > 0 ? 'Kalorie · plan +' + fmt(planK) : 'Kalorie', 'kcal', 'kcal') + meter('', 'Białko', 'p', 'g') + meter('', 'Tłuszcz', 'f', 'g') + meter('', 'Węglowodany', 'c', 'g', 'Węglow.') + bal;
  }
  const sum = !!ui.daySum && !blind();
  $('day-sum').hidden = !sum; $('day-meals').hidden = sum; $('day-bar').hidden = sum; $('add-open').hidden = sum; $('day-sum-back').hidden = !sum;   // the summary replaces the meals; the bottom bar holds only "Wróć do dziennika"
  if (sum) { $('dlegend').hidden = true; renderDayInfo(); requestAnimationFrame(updateDiaryHead); return; }
  requestAnimationFrame(updateDiaryHead);
  { const db = $('day-bar');   // two-line layout: the day's totals at the top, under the column legend
    if (twoLine()) { if (db.parentNode !== $('diary-head')) $('diary-head').appendChild(db); }
    else if (db.nextElementSibling !== $('day-sum-back')) $('day-sum-back').parentNode.insertBefore(db, $('day-sum-back')); }
  let mh = '';
  const mc = mealCfg(), nowM = k === todayKey() ? nowMeal() : null;
  for (const m of MEALS) {
    const items = list.filter(e => e.meal === m).sort((a, b) => a.createdAt - b.createdAt);
    if (!mc[m].on && !items.length) continue;
    const sum = sumEntries(items);
    if (twoLine()) { mh += mealTwoLineHTML(m, items, sum, m === nowM, k); continue; }
    const cols = (g, k, pp, f, c, cls) => '<span class="dg">' + g + '</span>' + (blind() ? '' : '<span class="dk' + (cls || '') + '">' + k + '</span><span class="dm">' + pp + '</span><span class="dm">' + f + '</span><span class="dm">' + c + '</span>');
    mh += '<div class="meal" data-meal="' + m + '"><div class="meal-head drow' + (blind() ? ' blind' : '') + '"><h3>' + MEAL_LABELS[m] + (m === nowM ? ' <span class="now-clk" title="Teraz">' + CLOCK + '<span class="sr-only">teraz</span></span>' : '') + '</h3>' +
      (items.length ? (items.every(e => e.planned) ? (() => { const ps = sumEntries(items.map(e => ({ ...e, planned: false }))); return cols('', '<span class="plan-sum">plan ' + fmt(ps.kcal) + '</span>', fmt(ps.p), fmt(ps.f), fmt(ps.c), ' plan-col'); })()
        : cols('', '<b>' + fmt(sum.kcal) + '</b>', fmt(sum.p), fmt(sum.f), fmt(sum.c))) : '') + '</div>';
    const planned = items.filter(e => e.planned).length;
    for (const e of items) {
      const n = entryNutrition(e);
      mh += '<button type="button" class="drow dentry' + (blind() ? ' blind' : '') + (e.planned ? ' planned' : '') + '" data-action="edit-entry" data-id="' + esc(e.id) + '" title="' + esc(e.name + (e.brand ? ' · ' + e.brand : '') + (e.planned ? ' (zaplanowane)' : '')) + '"><span class="dn">' + (e.planned ? '<span class="tag plan-tag">plan</span>' : '') + esc(e.name) + (e.portion ? ' <small class="pq">' + esc(portionText(e.portion)) + '</small>' : '') + (e.brand ? ' <small>' + esc(e.brand) + '</small>' : '') + '</span>' +
        cols(fmt(e.grams) + '<small>g</small>', fmt(n.kcal), fmt(n.p), fmt(n.f), fmt(n.c)) + '</button>';
    }
    mh += '<div class="meal-actions"><button type="button" class="meal-add" data-action="add-to-meal" data-meal="' + m + '" aria-label="Dodaj do: ' + MEAL_LABELS[m] + '">+ Dodaj</button>' +
      (planned && k <= todayKey() ? '<button type="button" class="btn sm eaten-btn" data-action="meal-eaten" data-meal="' + m + '">✓ Zjedzone' + (planned > 1 ? ' (' + planned + ')' : '') + '</button>' : '') +
      '<span class="ma-ico"><button type="button" class="ico" data-action="copy-from" data-meal="' + m + '" title="Kopiuj z innego dnia" aria-label="Kopiuj do: ' + MEAL_LABELS[m] + ' z innego dnia">' + ICONS.from + '</button>' +
      (items.length ? '<button type="button" class="ico" data-action="copy-to" data-meal="' + m + '" title="Kopiuj do innego dnia" aria-label="Kopiuj ' + MEAL_LABELS[m] + ' do innego dnia">' + ICONS.to + '</button>' +
        '<button type="button" class="ico" data-action="recipe-save" data-meal="' + m + '" title="Zapisz jako przepis" aria-label="Zapisz ' + MEAL_LABELS[m] + ' jako przepis">' + ICONS.recipe + '</button>' +
        '<button type="button" class="ico" data-action="share-meal" data-meal="' + m + '" title="Udostępnij" aria-label="Udostępnij ' + MEAL_LABELS[m] + '">' + ICONS.share + '</button>' +
        '<button type="button" class="ico danger" data-action="delete-meal" data-meal="' + m + '" data-arm-label="Usunąć?" title="Usuń posiłek" aria-label="Usuń posiłek: ' + MEAL_LABELS[m] + '">' + ICONS.del + '</button>' : '') + '</span></div></div>';
  }
  if (list.length && !twoLine()) mh += '<div class="day-del"><button type="button" class="btn danger sm" data-action="delete-day" data-arm-label="Na pewno usunąć cały dzień?">' + ICONS.del + ' Usuń dzień</button></div>';
  $('dlegend').hidden = blind() || twoLine();   // two-line layout: the column names are the day bar's first row
  $('day-meals').innerHTML = mh;
}

// cal: a key for "pick-cal" -> a calendar button at the end (any date; it then takes the oldest slot)
// Previous 7 days + today (+ days ahead). A selected date outside that range: only [that date] … [wczoraj] [dziś] [jutro]
// (a far future date: [wczoraj] [dziś] [jutro] … [that date]); it shows its full date.
function dayPickHTML(sel, action, cal = null) {   // the last 7 days up to today; another day (e.g. tomorrow) via the calendar
  const today = todayKey(), yest = addDays(today, -1), GAP = '…';
  let keys = [];
  for (let i = 6; i >= 0; i--) keys.push(addDays(today, -i));
  const far = sel && !keys.includes(sel);   // shown with its full date
  if (far) { keys = keys.filter(k => k >= yest); if (sel < yest) keys.unshift(sel, GAP); else keys.push(GAP, sel); }
  return keys.map(k => {
    if (k === GAP) return '<span class="gap" aria-hidden="true">…</span>';
    const d = parseKey(k), n = liveEntries(state, k).length;
    return '<button type="button" role="radio" data-action="' + action + '" data-date="' + k + '" aria-checked="' + (k === sel) + '" class="' + (n ? 'has' : '') + (k === today ? ' is-today' : '') + (far && k === sel ? ' far' : '') +
      '" aria-label="' + esc(longDate(k)) + '"><span class="dw">' + (k === today ? 'dziś' : k === yest ? 'wczoraj' : k === addDays(today, 1) ? 'jutro' : ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][d.getDay()]) + '</span>' + (far && k === sel ? d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear() : d.getDate()) + '</button>';
  }).join('') + (cal ? '<button type="button" class="cal-btn" data-action="pick-cal" data-for="' + cal + '" aria-label="Inny dzień (kalendarz)" title="Inny dzień">' + CAL_ICON + '</button>' : '');
}
const CAL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';

/* ---------- Analizy: one view with tabs, in both modes ---------- */
const AN_TABS = ['zywienie', 'bilans', 'nawyki', 'dieta', 'treningi', 'raport', 'ai'];
// The tab: chosen in this session, else the last one chosen in this mode, else Żywienie (Jedz) / Treningi (Ćwicz).
function anTab() {
  const t = ui.anTab || prefGet('an:' + ui.mode);
  return AN_TABS.includes(t) ? t : ui.mode === 'fit' ? 'treningi' : 'zywienie';
}
function renderAnalytics() {
  const tab = ui.anTab = anTab();
  for (const b of $('an-tabs').querySelectorAll('button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-selected', String(on)); }
  for (const el of document.querySelectorAll('#view-analytics [data-an]')) el.hidden = el.dataset.an !== tab;
  $('an-range').hidden = tab === 'ai';   // Analiza AI has its own range
  if (tab === 'ai') { renderAi(); return; }
  const rg = renderRange($('an-range'), 'anRange', 56);
  if (tab === 'zywienie') renderHistory(rg);
  else if (tab === 'bilans') renderBalanceTab(rg);
  else if (tab === 'nawyki') renderHabitsTab(rg);
  else if (tab === 'dieta') renderDietTab(rg);
  else if (tab === 'treningi') renderTrainingTab(rg);
  else if (tab === 'raport') renderReportTab(rg);
}
const anWidth = id => Math.max(300, Math.min(640, $(id).clientWidth || 600));
// Bilans: the daily balance against the needs and the plan, what it adds up to vs the scale, the weight chart, needs
// and the kcal goal over time with the automatic goal's changes.
function renderBalanceTab(rg) {
  const W = anWidth('an-bilans'), gl = liveGoals(state), im = intakeByDay(), ws = liveWeights();
  const days = [];
  for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) { const x = im.get(k); days.push({ k, kcal: x ? x.kcal : 0, counted: !!x && x.n > 0 && dayDone(k) }); }
  const nr = days.map(d => { const r = needsAt(d.k, im, ws); return r && !r.uncertain && r.tdee > 0 ? r : null; });
  const needs = nr.map(r => r ? Math.round(r.tdee / 10) * 10 : null);
  const goals = days.map(d => { const g = goalAt(state, d.k, gl); return g && g.kcal > 0 ? g.kcal : null; });
  const bs = balanceSeries(days, needs, goals), withBal = bs.filter(b => b.bal != null);
  let h = dayCheckHTML(rg);
  // how the needs come about: intake (14-day average) and the energy of the weight trend
  if (!(blind() && !ui.historyReveal) && nr.some(Boolean)) h += needsExplainHTML(days, nr, rg, W);
  if (blind() && !ui.historyReveal) h += '<div class="muted small">Kalorie ukryte: bilans też jest niewidoczny.</div>';
  else if (!withBal.length) h += '<div class="empty">Bilans pojawi się, gdy będą dni z wpisami i znane zapotrzebowanie (po pierwszych 14 dniach śledzenia z ważeniami).</div>';
  else {
    const avg = a => a.reduce((t, x) => t + x, 0) / a.length, withPlan = withBal.filter(b => b.plan != null);
    const avgBal = avg(withBal.map(b => b.bal)), avgPlan = withPlan.length ? avg(withPlan.map(b => b.plan)) : null;
    const TOL = 150, onPlan = withPlan.filter(b => Math.abs(b.bal - b.plan) <= TOL).length;
    const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(Math.round(v)));
    h += '<div class="macro-chart"><div class="mc-head"><b>Bilans dzienny</b><span class="muted small">zjedzone − zapotrzebowanie</span></div>' +
      '<div class="row small muted"><span>Średnio: <b class="num">' + sg(avgBal) + ' kcal</b></span>' + (avgPlan != null ? '<span>Plan (cel − zapotrzebowanie): <b class="num">' + sg(avgPlan) + ' kcal</b></span><span>Zgodnie z planem (±' + TOL + '): <b class="num">' + onPlan + ' / ' + withPlan.length + '</b></span>' : '') + '</div>' +
      '<div class="chart-legend"><span class="lg-zero">0 = zapotrzebowanie</span><span class="ok">zgodnie z planem</span><span class="under">mniej niż plan</span><span class="over">więcej niż plan</span><span class="lg-goal">plan</span></div>' +
      '<div class="chart-wrap">' + balanceChartSVG(bs, W, 210, TOL) + '</div></div>';
  }
  const wChart = weightChartHTML(ws, rg.from, rg.to, W);
  h += wChart ? '<div class="macro-chart"><div class="mc-head"><b>Waga ciała</b><span class="muted small">pomiary i średnie</span></div>' + wChart + '</div>' : '<div class="empty">Brak pomiarów wagi w wybranym okresie.</div>';
  // BMI, as in Pomiar: now from the 7-day average weight, and over the range
  if (ws.length) {
    const c7 = ws.filter(w => w.date >= addDays(todayKey(), -6) && w.date <= todayKey()), wCur = c7.length ? { v: c7.reduce((t, w) => t + w.kg, 0) / c7.length } : null;
    h += '<div class="macro-chart"><div class="mc-head"><b>BMI</b><span class="muted small">' + (state.settings.height ? 'wzrost ' + state.settings.height + ' cm' : '') + '</span></div>' + bmiHTML(ws, rg.from, rg.to, W, wCur, true) + '</div>';
  }
  // needs and the kcal goal over time, and the automatic goal's changes
  if (!(blind() && !ui.historyReveal) && needs.some(Boolean)) {
    h += '<div class="macro-chart"><div class="mc-head"><b>Zapotrzebowanie i cel kalorii</b><span class="muted small">kcal dziennie</span></div>' +
      '<div class="chart-legend"><span class="lg-needs">zapotrzebowanie</span><span class="lg-goal">cel kalorii</span></div>' +
      '<div class="chart-wrap">' + anLines([{ cls: 'ln-needs', pts: days.map((d, i) => needs[i] ? { k: d.k, v: needs[i] } : null).filter(Boolean) }, { cls: 'ln-goal', step: true, pts: days.map((d, i) => goals[i] ? { k: d.k, v: goals[i] } : null).filter(Boolean) }], rg.from, rg.to, W, 180, 'Zapotrzebowanie i cel kalorii', 100, false, v => fmt(v) + ' kcal') + '</div>';
    const ch = gl.filter(g => g.source === 'auto' && g.meta && !g.none && g.date >= rg.from && g.date <= rg.to).reverse();
    if (ch.length) h += '<div class="goal-ch"><div class="eyebrow">Zmiany celu automatycznego</div>' + ch.slice(0, 7).map(g => '<div class="goal-ch-r"><span class="num">' + dm2(g.date) + '</span><b class="num">' + fmt(g.kcal) + ' kcal</b><span class="muted small">' + esc(whyLabel(g.meta)) + ' · śr. waga ' + fmt(g.meta.kg, 1) + ' kg, zapotrz. ' + fmt(g.meta.tdee) + '</span></div>').join('') + (ch.length > 7 ? '<div class="muted small">…i ' + (ch.length - 7) + ' wcześniejszych w tym okresie.</div>' : '') + '</div>';
    h += '</div>';
  }
  $('an-bilans').innerHTML = h;
}
// Bilans, at the top: days that look only partly recorded, to answer one by one, and the days marked so
function dayCheckHTML(rg) {
  const MAX = 5, odd = oddList(rg.from, rg.to), marked = (state.dayMarks || []).filter(d => !d.deleted && d.part && d.date >= rg.from && d.date <= rg.to).map(d => d.date).sort();
  if (!odd.length && !marked.length) return '';
  return '<div class="macro-chart"><div class="mc-head"><b>Niepełne dni</b><span class="muted small">nie liczą się do średnich i zapotrzebowania</span></div>' +
    (odd.length ? '<div class="muted small">Wyglądają na niedokończone zapisy. Czy to całe dni?</div>' + odd.slice(0, MAX).map(d => '<div class="day-q row"><button type="button" class="dq-day" data-action="goto-day" data-date="' + d.k + '"><b>' + esc(tipDay(d.k)) + '</b>' + oddText(d) + '</button>' + markBtns(d.k) + '</div>').join('') +
      (odd.length > MAX ? '<div class="muted small">…i ' + (odd.length - MAX) + ' wcześniejszych.</div>' : '') : '') +
    (marked.length ? '<div class="dq-marked small"><span class="muted">Oznaczone:</span>' + marked.map(k => '<button type="button" class="linkish" data-action="goto-day" data-date="' + k + '">' + dm2(k) + '</button>').join('') + '</div>' : '') + '</div>';
}
// "Zapotrzebowanie": needs = average intake of the 14 days before − weight change × 7700 / 7. One chart: the intake
// average and the needs as lines, the gap between them (the weight trend in kcal) shaded blue while the weight falls and orange
// while it rises, each day's intake as faint bars; above it the latest estimate as "spożycie − zapotrzebowanie = bilans" with
// the days its averages come from.
function needsExplainHTML(days, nr, rg, W) {
  const H = 232, padL = 44, padR = 40, padT = 24, padB = 24, n = days.length, bw = (W - padL - padR) / n, cx = i => padL + bw * (i + 0.5);
  const vals = [];
  nr.forEach(r => { if (r) vals.push(r.intake, r.tdee); });
  days.forEach(d => { if (d.counted) vals.push(d.kcal); });
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 400) { const c = (hi + lo) / 2; lo = c - 200; hi = c + 200; }
  const step = niceStep((hi - lo) * 1.1); lo = Math.max(0, Math.floor(lo / step) * step); hi = Math.ceil(hi / step) * step;
  const y = v => padT + (H - padT - padB) * (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo);
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(Math.round(v)));
  const tips = days.map((d, i) => { const r = nr[i], rows = [];
    if (r) rows.push(['spożycie (śr. 14 dni)', fmt(Math.round(r.intake)) + ' kcal', '--accent'], ['zmiana wagi', fmtDiff(r.dKg) + ' kg/tydz.', '--paper'], ['bilans (z trendu wagi)', sg(r.dKg * 7700 / 7) + ' kcal', r.dKg <= 0 ? '--under' : '--warn'], ['zapotrzebowanie', fmt(Math.round(r.tdee)) + ' kcal', '--needs']);
    if (d.counted) rows.push(['zjedzone tego dnia', fmt(Math.round(d.kcal)) + ' kcal', '--muted']);
    return [+cx(i).toFixed(1), tipDay(d.k), r ? '' : 'zapotrzebowanie nieznane', '', d.k, rows]; });
  // right axis: the weight change per week the needs use (two 14-day averages 14 days apart, halved; or the trend's slope ×7),
  // the same change that sets the gap
  const wv = nr.filter(Boolean).map(r => r.dKg);
  let wlo = Math.min(0, ...wv), whi = Math.max(0, ...wv);
  if (whi - wlo < .5) { const c = (whi + wlo) / 2; wlo = c - .25; whi = c + .25; }
  const wst = niceStep((whi - wlo) * 1.1); wlo = Math.floor(wlo / wst - 1e-9) * wst; whi = Math.ceil(whi / wst + 1e-9) * wst;
  const yw = v => padT + (H - padT - padB) * (whi - v) / (whi - wlo), wdec = wst < 0.1 ? 2 : wst < 1 ? 1 : 0;
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Zapotrzebowanie ze spożycia i trendu wagi" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = lo; v <= hi + 1e-9; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = lo; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + '</text>';
  const tick = n <= 45 ? 7 : Math.ceil(n / 6 / 7) * 7;
  days.forEach((d, i) => { if ((n - 1 - i) % tick) return; const x = cx(i), a = x > W - padR - 16 ? 'end' : x < padL + 16 ? 'start' : 'middle'; svg += '<text x="' + (a === 'end' ? W - padR : x).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + a + '">' + dm2(d.k) + '</text>'; });
  for (let v = wlo; v <= whi + 1e-9; v += wst) svg += '<text class="ax-r" x="' + (W - padR + 6) + '" y="' + (yw(v) + 4).toFixed(1) + '" text-anchor="start">' + (v > 1e-9 ? '+' : v < -1e-9 ? '−' : '') + fmt(Math.abs(v), wdec) + '</text>';
  svg += '<text class="ax-r" x="' + (W - 2) + '" y="10" text-anchor="end">kg/tydz.</text><text x="' + (padL - 6) + '" y="10" text-anchor="end">kcal</text></g>';
  days.forEach((d, i) => { if (!d.counted) return; const x = padL + bw * i + Math.min(2, bw * .15), w = Math.max(1, bw - 2 * Math.min(2, bw * .15)), yt = y(d.kcal); svg += '<rect class="ne-day" x="' + x.toFixed(1) + '" y="' + yt.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(0, H - padB - yt).toFixed(1) + '"/>'; });
  // the gap, one quad per pair of neighbouring days with an estimate
  for (let i = 0; i < n - 1; i++) {
    const a = nr[i], b = nr[i + 1]; if (!a || !b) continue;
    const cls = (a.tdee - a.intake) + (b.tdee - b.intake) >= 0 ? 'ne-loss' : 'ne-gain';
    svg += '<polygon class="' + cls + '" points="' + [[cx(i), a.intake], [cx(i + 1), b.intake], [cx(i + 1), b.tdee], [cx(i), a.tdee]].map(p => p[0].toFixed(1) + ',' + y(p[1]).toFixed(1)).join(' ') + '"/>';
  }
  const line = (cls, f) => { let d = ''; nr.forEach((r, i) => { if (!r) return; d += (i && nr[i - 1] ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + y(f(r)).toFixed(1); }); return d ? '<path class="an-ln ' + cls + '" d="' + d + '"/>' : ''; };
  const z = yw(0).toFixed(1);
  svg += '<line class="wbal-zero" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + z + '" y2="' + z + '"/>';
  let wd = ''; nr.forEach((r, i) => { if (!r) return; wd += (i && nr[i - 1] ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + yw(r.dKg).toFixed(1); });
  svg += line('ln-intake', r => r.intake) + line('ln-needs', r => r.tdee) + (wd ? '<path class="an-ln ln-wbal" d="' + wd + '"/>' : '') + '</svg>';
  // the latest day with an estimate
  let li = n - 1; while (li >= 0 && !nr[li]) li--;
  // the days the averages come from: the 14 (or a cycle) before it; before the change of diet while the needs are held, or
  // only from a week after the change / the start of tracking (needsSmart)
  const r = nr[li], intake = Math.round(r.intake), need = Math.round(r.tdee), bal = intake - need, word = bal < 0 ? 'deficyt' : bal > 0 ? 'nadwyżka' : 'na zero';
  const ref = r.held || days[li].k, from = [addDays(ref, -(r.cl || 14)), r.shift && !r.held ? addDays(r.shift, 7) : ''].sort().pop();
  const op = o => '<span class="eq-op" aria-hidden="true">' + o + '</span>';
  const eq = '<div class="wg-eq" role="group" aria-label="' + esc('Spożycie ' + fmt(intake) + ' − zapotrzebowanie ' + fmt(need) + ' = ' + word + ' ' + fmt(Math.abs(bal)) + ' kcal') + '">' +
    eqCell(fmt(intake), 'spożycie', 'śr. na dzień') + op('−') +
    eqCell(fmt(need), 'zapotrze&shy;bowanie', 'śr. na dzień', 'eq-needs') + op('=') +
    eqCell(signed(bal), word, 'waga ' + fmtDiff(r.dKg) + ' kg/tydz.', bal < 0 ? 'eq-def' : bal > 0 ? 'eq-sur' : '') + '</div>' +
    (r.held ? '<div class="muted small">' + (r.gap ? 'Przez przerwę w zapisach (' + dm2(r.gap.a) + '–' + dm2(r.gap.b) + ') nie wiadomo, ile było zjedzone, więc zapotrzebowanie jest na razie sprzed przerwy. Nowe policzę z ważeń i wpisów od ' + dm2(addDays(r.gap.s, 7)) + ', najwcześniej ' + dm2(addDays(r.gap.s, 14)) + '.'
      : 'Po zmianie diety (' + dm2(r.held) + ') zapotrzebowanie jest na razie wstrzymane, więc to średnie sprzed zmiany.') + '</div>'
      : r.gap ? '<div class="muted small">Liczone z ważeń i wpisów od ' + dm2(from) + ': przerwa w zapisach ' + dm2(r.gap.a) + '–' + dm2(r.gap.b) + ' i pierwszy tydzień po niej (schodząca woda) są pominięte.</div>' : '');
  return '<div class="macro-chart"><div class="mc-head"><b>Zapotrzebowanie</b><span class="muted small">średnie z ' + dm2(from) + '–' + dm2(addDays(ref, -1)) + '</span></div>' + eq +
    '<div class="chart-legend"><span class="lg-intake">spożycie (śr. 14 dni)</span><span class="lg-needs">zapotrzebowanie</span><span class="lg-loss">waga spada</span><span class="lg-gain">waga rośnie</span><span class="lg-day">zjedzone danego dnia</span><span class="lg-wbal">zmiana wagi (prawa oś, kg/tydz.)</span></div>' +
    '<div class="chart-wrap">' + svg + '</div></div>';
}
// Bars of the daily balance around zero, coloured by how they match the plan (±tol), and the plan as a dashed step line.
function balanceChartSVG(bs, W, H, tol) {
  const padL = 44, padR = 8, padT = 12, padB = 24, n = bs.length, bw = (W - padL - padR) / n;
  const vals = bs.flatMap(b => [b.bal, b.plan]).filter(v => v != null), lim = Math.max(300, ...vals.map(Math.abs)) * 1.1;
  const step = niceStep(lim), top = Math.ceil(lim / step) * step, y = v => padT + (H - padT - padB) * (top - v) / (2 * top);
  const tips = bs.map((b, i) => [+(padL + bw * (i + 0.5)).toFixed(1), tipDay(b.k), b.bal == null ? 'bez bilansu' : 'bilans ' + (b.bal > 0 ? '+' : '') + fmt(b.bal) + ' kcal' + (b.plan != null ? ' · plan ' + (b.plan > 0 ? '+' : '') + fmt(b.plan) : ''), '', b.k]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Bilans dzienny względem planu" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = -top; v <= top + 1e-9; v += step) svg += '<line' + (v === 0 ? ' class="zero"' : '') + ' x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = -top; v <= top + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + (v > 0 ? '+' : '') + fmt(v) + '</text>';
  const tick = n <= 45 ? 7 : Math.ceil(n / 6 / 7) * 7;
  bs.forEach((b, i) => { if ((n - 1 - i) % tick) return; const cx = padL + bw * (i + 0.5), a = cx > W - padR - 16 ? 'end' : cx < padL + 16 ? 'start' : 'middle'; svg += '<text x="' + (a === 'end' ? W - padR : cx).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + a + '">' + dm2(b.k) + '</text>'; });
  svg += '</g>';
  bs.forEach((b, i) => {
    if (b.bal == null) return;
    const cls = b.plan == null ? 'ok' : Math.abs(b.bal - b.plan) <= tol ? 'ok' : b.bal > b.plan ? 'over' : 'under';
    const x = padL + bw * i + Math.min(2, bw * .15), w = Math.max(1, bw - 2 * Math.min(2, bw * .15)), y0 = y(Math.max(0, b.bal)), y1 = y(Math.min(0, b.bal));
    svg += '<rect class="b ' + cls + '" x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, y1 - y0).toFixed(1) + '"/>';
  });
  let d = '';
  bs.forEach((b, i) => { if (b.plan == null) return; const x0 = padL + bw * i, x1 = x0 + bw, yy = y(b.plan).toFixed(1); d += (d && bs[i - 1] && bs[i - 1].plan != null ? 'L' : 'M') + x0.toFixed(1) + ' ' + yy + 'L' + x1.toFixed(1) + ' ' + yy; });
  if (d) svg += '<path class="goal" d="' + d + '"/>';
  return svg + '</svg>';
}
// Lines over days [from, to]: series [{ cls, pts: [{ k, v }], step }]; minSpan: the least value span shown; zero: a zero line.
function anLines(series, from, to, W, H, aria, minSpan, zero, tipFmt) {
  const padL = 44, padR = 8, padT = 12, padB = 24, span = Math.max(1, daysBetween(from, to) + 1), all = series.flatMap(s => s.pts.map(p => p.v));
  if (!all.length) return '';
  let lo = Math.min(...all, ...(zero ? [0] : [])), hi = Math.max(...all, ...(zero ? [0] : []));
  if (hi - lo < minSpan) { const c = (hi + lo) / 2; lo = c - minSpan / 2; hi = c + minSpan / 2; }
  const step = niceStep((hi - lo) * 1.1); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
  const x = k => padL + (W - padL - padR) * (daysBetween(from, k) + 0.5) / span, y = v => padT + (H - padT - padB) * (hi - v) / (hi - lo);
  const byK = new Map(); series.forEach((s, si) => s.pts.forEach(p => { const e = byK.get(p.k) || []; e[si] = p.v; byK.set(p.k, e); }));
  const tips = [...byK.entries()].sort().map(([k, e]) => [+x(k).toFixed(1), tipDay(k), e.map(v => v == null ? '–' : tipFmt(v)).join(' · '), '', k]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = lo; v <= hi + 1e-9; v += step) svg += '<line' + (zero && Math.abs(v) < 1e-9 ? ' class="zero"' : '') + ' x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  const dec = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
  for (let v = lo; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + (zero && v > 0 ? '+' : '') + fmt(v, dec) + '</text>';
  const nx = Math.min(6, Math.max(2, Math.floor((W - padL - padR) / 70)));
  for (let i = 0; i < nx; i++) { const k = addDays(from, Math.round((span - 1) * i / (nx - 1))); svg += '<text x="' + x(k).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + (i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle') + '">' + dm2(k) + '</text>'; }
  svg += '</g>';
  for (const s of series) {
    if (s.pts.length < 1) continue;
    // days without a value (no goal, needs unknown) break the line: one piece per run of consecutive days
    const runs = []; s.pts.forEach((p, i) => { if (!i || daysBetween(s.pts[i - 1].k, p.k) > 1) runs.push([]); runs[runs.length - 1].push(p); });
    for (const run of runs) {
      const pts = s.step ? run.flatMap((p, i) => i ? [{ k: p.k, v: run[i - 1].v, h: true }, p] : [p]) : run;
      svg += pts.length > 1 ? '<polyline class="an-ln ' + s.cls + '" points="' + pts.map(p => x(p.k).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ') + '"/>'
        : '<circle class="an-dot ' + s.cls + '" cx="' + x(pts[0].k).toFixed(1) + '" cy="' + y(pts[0].v).toFixed(1) + '" r="1.5"/>';   // a lone day: a dot
    }
  }
  return svg + '</svg>';
}
// Nawyki: what is eaten most, weekdays, regularity
function renderHabitsTab(rg) {
  const W = anWidth('an-nawyki'), im = intakeByDay(), hidden = blind() && !ui.historyReveal;
  let h = '';
  // regularity
  const logged = new Set([...im.keys()]), weighed = new Set(liveWeights().map(w => w.date));
  const st = streaks(logged, weighed, rg.from, rg.to, todayKey()), pct = v => fmt(v * 100) + '%';
  h += '<div class="macro-chart"><div class="mc-head"><b>Regularność</b><span class="muted small">' + st.total + ' dni</span></div><div class="wstats hab-stats">' +
    '<div><span>Dni z wpisami</span><b>' + pct(st.logged) + '</b></div><div><span>Dni z ważeniem</span><b>' + pct(st.weighed) + '</b></div>' +
    '<div><span>Seria teraz</span><b>' + st.cur + '<i>' + plDni(st.cur) + '</i></b></div><div><span>Najdłuższa</span><b>' + st.best + '<i>' + plDni(st.best) + '</i></b></div></div></div>';
  if (hidden) { $('an-nawyki').innerHTML = h + '<div class="muted small">Kalorie ukryte: produkty i porównania z planem też są niewidoczne.</div>'; return; }
  // products
  // what the products are ranked by: [button, its short form on a phone, the heading's note]
  const KL = { kcal: ['Kalorie', 'Kcal', 'największe źródła kalorii'], p: ['Białko', 'Białko', 'największe źródła białka'], f: ['Tłuszcz', 'Tłuszcz', 'największe źródła tłuszczu'],
    c: ['Węglowodany', 'Węgle', 'największe źródła węglowodanów'], n: ['Najczęściej', 'Często', 'najczęściej dodawane'] };
  const by = KL[prefGet('habitKey')] ? prefGet('habitKey') : 'kcal';
  const foods = topFoods(state.entries, rg.from, rg.to, by).filter(f => f[by] > 0), top = foods.slice(0, 10), max = top.length ? Math.max(...top.map(f => f[by])) : 1;
  h += '<div class="macro-chart"><div class="mc-head"><b>Produkty</b><span class="muted small">' + KL[by][2] + '</span></div>' +
    '<div class="row hm-ctl"><div class="seg hm-seg" role="group" aria-label="Sortowanie produktów">' + Object.entries(KL).map(([k, l]) => '<button type="button" data-action="habit-key" data-k="' + k + '" aria-pressed="' + (k === by) + '" aria-label="' + l[0] + '"><span class="lf">' + l[0] + '</span><span class="ls">' + l[1] + '</span></button>').join('') + '</div></div>' +
    (top.length ? '<div class="food-list">' + top.map((f, i) => {
      const val = by === 'n' ? f.n + '× · ' + f.days + ' ' + plDni(f.days) : fmt(f[by]) + (by === 'kcal' ? ' kcal' : ' g') + ' · ' + fmt(f[by + 'Share'] * 100) + '%';
      return '<div class="food-row"><span class="food-i num">' + (i + 1) + '</span><span class="food-n">' + esc(f.name) + (f.brand ? ' <span class="muted small">' + esc(f.brand) + '</span>' : '') + '<i class="food-bar"><s style="width:' + (f[by] / max * 100).toFixed(1) + '%"></s></i></span><span class="food-v num">' + val + '</span></div>';
    }).join('') + '</div>' + (foods.length > 10 ? '<div class="muted small">' + foods.length + ' produktów w tym okresie; pokazane 10 pierwszych.</div>' : '')
      : '<div class="muted small" style="padding:4px 0">Brak wpisów w wybranym okresie.</div>') + '</div>';
  h += mealSizesHTML(rg, W);
  const days = []; for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) { const x = im.get(k); days.push({ k, kcal: x ? x.kcal : 0, counted: !!x && x.n > 0 && dayDone(k) }); }
  const status = planStatus(days);
  h += planFoodsHTML(days, status) + planDaysHTML(status) + planWeekdaysHTML(status);
  $('an-nawyki').innerHTML = h;
}
// Meal sizes: per meal, the kcal of each time it was eaten in the period, as a horizontal box: the line from min to max, the box
// where the middle half of the meals fall (Q1–Q3), the median as a thin line in it and the mean as a dot; the numbers in a table below.
function mealSizesHTML(rg, W) {
  const t = todayKey(), going = t >= rg.from && t <= rg.to && !dayDone(t), skip = new Set((state.dayMarks || []).filter(d => d.part && !d.deleted).map(d => d.date).concat(going ? [t] : []));
  const MK = { kcal: ['Kalorie', 'Kcal', 'kcal'], p: ['Białko', 'Białko', 'białka'], f: ['Tłuszcz', 'Tłuszcz', 'tłuszczu'], c: ['Węglowodany', 'Węgle', 'węglowodanów'] };
  const key = MK[prefGet('mealSizeKey')] ? prefGet('mealSizeKey') : 'kcal', unit = key === 'kcal' ? 'kcal' : 'g';
  const r = mealSizes(state.entries, rg.from, rg.to, skip, key), mc = mealCfg(), meals = MEALS.filter(m => r[m] || mc[m].on);
  let h = '<div class="macro-chart"><div class="mc-head"><b>Wielkość posiłków</b><span class="muted small">' + (key === 'kcal' ? 'kcal' : 'gramy ' + MK[key][2]) + ' w jednym posiłku</span></div>' +
    '<div class="row hm-ctl"><div class="seg hm-seg" role="group" aria-label="Składnik posiłków">' + Object.entries(MK).map(([k, l]) => '<button type="button" data-action="meal-size-key" data-k="' + k + '" aria-pressed="' + (k === key) + '" aria-label="' + l[0] + '"><span class="lf">' + l[0] + '</span><span class="ls">' + l[1] + '</span></button>').join('') + '</div></div>';
  if (!meals.some(m => r[m])) return h + '<div class="muted small" style="padding:4px 0">Brak wpisów w wybranym okresie.</div></div>';
  const padL = 84, padR = 14, padT = 6, padB = 24, rowH = 30, H = padT + rowH * meals.length + padB;
  const hi = Math.max(1, ...meals.map(m => r[m] ? r[m].max : 0)), step = niceStep(hi), top = Math.ceil(hi / step) * step || step;
  const x = v => padL + (W - padL - padR) * v / top, X = v => x(v).toFixed(1);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Wielkość posiłków: średnia, środkowa połowa, minimum i maksimum ' + (key === 'kcal' ? 'kcal' : 'gramów ' + MK[key][2]) + ' w posiłku"><g class="grid">';
  for (let v = 0; v <= top + 1e-9; v += step) svg += '<line x1="' + X(v) + '" x2="' + X(v) + '" y1="' + padT + '" y2="' + (H - padB) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = 0; v <= top + 1e-9; v += step) svg += '<text x="' + X(v) + '" y="' + (H - 8) + '" text-anchor="middle">' + fmt(v) + '</text>';
  meals.forEach((m, i) => svg += '<text class="ms-lbl" x="0" y="' + (padT + rowH * i + rowH / 2 + 4).toFixed(1) + '">' + MEAL_LABELS[m] + '</text>');
  svg += '</g>';
  meals.forEach((m, i) => {
    const s = r[m]; if (!s) return;
    const cy = padT + rowH * i + rowH / 2, bh = 14, c = 'style="--mc:var(--meal-' + m + ')"';
    svg += '<g class="ms-box" ' + c + '><line class="wh" x1="' + X(s.min) + '" x2="' + X(s.max) + '" y1="' + cy + '" y2="' + cy + '"/>' +
      '<line class="wh" x1="' + X(s.min) + '" x2="' + X(s.min) + '" y1="' + (cy - 5) + '" y2="' + (cy + 5) + '"/><line class="wh" x1="' + X(s.max) + '" x2="' + X(s.max) + '" y1="' + (cy - 5) + '" y2="' + (cy + 5) + '"/>' +
      '<rect x="' + X(s.q1) + '" y="' + (cy - bh / 2) + '" width="' + Math.max(1.5, x(s.q3) - x(s.q1)).toFixed(1) + '" height="' + bh + '" rx="2"/>' +
      '<line class="md" x1="' + X(s.median) + '" x2="' + X(s.median) + '" y1="' + (cy - bh / 2) + '" y2="' + (cy + bh / 2) + '"/>' +
      '<circle cx="' + X(s.mean) + '" cy="' + cy + '" r="4"/><title>' + MEAL_LABELS[m] + ': średnio ' + fmt(s.mean) + ' ' + unit + ', połowa posiłków ' + fmt(s.q1) + '–' + fmt(s.q3) + ', min ' + fmt(s.min) + ', max ' + fmt(s.max) + ' (' + s.n + '×)</title></g>';
  });
  svg += '</svg>';
  const r10 = v => key === 'kcal' ? fmt(Math.round(v / 10) * 10) : fmt(v);
  h += '<div class="chart-wrap">' + svg + '</div>' +
    '<div class="ms-legend muted small"><span><i class="ms-k dot"></i>średnio</span><span><i class="ms-k box"></i>połowa posiłków</span><span><i class="ms-k md"></i>mediana</span><span><i class="ms-k wh"></i>min–max</span></div>' +
    '<div class="pd-meals ms-tbl"><div class="pd-hd"><span>Posiłek</span><span>Średnio</span><span>Połowa posiłków</span><span>Min–max</span></div>' +
    meals.map(m => { const s = r[m];
      return '<div class="pd-row"><span>' + MEAL_LABELS[m] + ' <small>' + (s ? s.n + '×' : '') + '</small></span>' + (s ? '<span class="num"><b>' + r10(s.mean) + '</b>' + (key === 'kcal' ? '' : ' g') + '</span><span class="num">' + r10(s.q1) + '–' + r10(s.q3) + '</span><span class="num">' + r10(s.min) + '–' + r10(s.max) + '</span>'
        : '<span class="muted">—</span><span></span><span></span>') + '</div>'; }).join('') + '</div>' +
    '<div class="muted small">Posiłek to wszystko, co wpisane w nim jednego dnia; dni bez tego posiłku się nie liczą' + (going ? ', dzisiejszy dzień w toku też nie' : '') + '. Połowa posiłków mieści się w zakresie od dolnego do górnego kwartyla, po ćwierć jest poniżej i powyżej.</div></div>';
  return h;
}
const plDni = n => n === 1 ? 'dzień' : 'dni';
// Days that kept the plan vs the others, as two tables (two cards): a row per meal (average kcal a day) and per macro (share of kcal and grams
// a day), columns "Sabotują plan" (days off the plan) and "Wspierają plan" (days on it), and the difference.
function planDaysHTML(status) {
  const r = planDayProfile(state.entries, status), MIN = 3, ok = r.ok, off = r.off, sg = (v, d) => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v), d);
  const card = (title, sub) => '<div class="macro-chart"><div class="mc-head"><b>' + title + '</b><span class="muted small">' + sub + '</span></div>';
  if (ok.n < MIN || off.n < MIN) return card('Posiłki a plan', 'średnio kcal na dzień') + '<div class="muted small" style="padding:4px 0">Za mało dni do porównania: potrzeba co najmniej ' + MIN + ' dni zgodnych z planem i ' + MIN + ' poza nim (teraz ' + ok.n + ' i ' + off.n + ').</div></div>';
  const head = first => '<div class="pd-hd"><span>' + first + '</span><span class="over">Sabotują plan <small>' + off.n + ' ' + plDni(off.n) + ' poza planem</small></span><span class="ok">Wspierają plan <small>' + ok.n + ' ' + plDni(ok.n) + ' zgodnie · różnica</small></span></div>';
  // meals
  const mc = mealCfg(), meals = MEALS.filter(m => mc[m].on || ok.meals[m] > 0 || off.meals[m] > 0);
  const max = Math.max(1, ...meals.flatMap(m => [ok.meals[m], off.meals[m]]));
  const bar = (v, cls) => '<i class="pd-bar ' + cls + '"><s style="width:' + (v / max * 100).toFixed(1) + '%"></s></i>';
  const sum = x => meals.reduce((t, m) => t + x.meals[m], 0);
  // the difference, in "Wspierają plan": days on the plan minus days off it
  const diff = (d, big, unit) => ' <em class="pd-d' + (Math.abs(d) >= big ? ' big' : '') + '">' + sg(d) + (unit || '') + '</em>';
  let h = card('Posiłki a plan', 'średnio kcal na dzień') + '<div class="pd-meals">' + head('Posiłek') +
    meals.map(m => { const a = off.meals[m], b = ok.meals[m];
      return '<div class="pd-row"><span>' + MEAL_LABELS[m] + '</span><span class="num">' + fmt(a) + bar(a, 'over') + '</span><span class="num">' + fmt(b) + diff(b - a, 50) + bar(b, 'ok') + '</span></div>'; }).join('') +
    '<div class="pd-row pd-sum"><span>Razem</span><span class="num">' + fmt(sum(off)) + ' kcal</span><span class="num">' + fmt(sum(ok)) + ' kcal' + diff(sum(ok) - sum(off), 50) + '</span></div></div>';
  // macros: share of kcal and grams a day
  const ML = [['p', 'Białko'], ['f', 'Tłuszcz'], ['c', 'Węglowodany']];
  h += '<div class="muted small">Średnie kcal na dzień danego rodzaju (dzień bez posiłku liczy się jako 0). Liczba obok wartości w „Wspierają plan”: o ile więcej (+) albo mniej (−) niż w dni poza planem.</div></div>';
  h += card('Makro a plan', 'udział w kaloriach i gramy na dzień') + '<div class="pd-meals">' + head('Makro') +
    ML.map(([k, l]) => '<div class="pd-row"><span>' + l + '</span><span class="num">' + fmt(off.share[k] * 100) + '% <small>' + fmt(off[k]) + ' g</small></span><span class="num">' + fmt(ok.share[k] * 100) + '%' + diff((ok.share[k] - off.share[k]) * 100, 2, ' pp') + ' <small>' + fmt(ok[k]) + ' g</small></span></div>').join('') +
    '</div>';
  h += '<div class="muted small">Udział w kaloriach (białko i węglowodany 4 kcal/g, tłuszcz 9 kcal/g) i średnio gramów na dzień. Liczba obok wartości w „Wspierają plan”: o ile punktów procentowych więcej (+) albo mniej (−) niż w dni poza planem.</div></div>';
  return h;
}
// Products on days that kept the plan (the day's kcal goal, with the tolerance set in Cele, as the colours in Żywienie) vs days
// that did not: which are eaten more on days on the plan, and which add the most kcal on days off it.
// The plan's verdict for each counted day with a goal: date -> 'ok' | 'over' | 'under'.
function planStatus(days) {
  const gl = liveGoals(state), status = new Map();
  for (const d of days) { if (!d.counted) continue; const g = goalAt(state, d.k, gl), st = g && !g.none ? goalStatus(d.kcal, g.kcal) : ''; if (st) status.set(d.k, st); }
  return status;
}
function planFoodsHTML(days, status) {
  const MIN = 3, gl = liveGoals(state), devs = [];
  for (const d of days) { if (!status.has(d.k)) continue; const g = goalAt(state, d.k, gl); devs.push({ k: d.k, dev: d.kcal - g.kcal }); }
  const r = foodEffects(state.entries, devs, MIN), nOk = [...status.values()].filter(v => v === 'ok').length, nOver = [...status.values()].filter(v => v === 'over').length, nUnder = status.size - nOk - nOver;
  let h = '<div class="macro-chart"><div class="mc-head"><b>Plan a produkty</b><span class="muted small">jak produkt zmienia kalorie dnia względem celu</span></div>';
  if (devs.length < 14) return h + '<div class="muted small" style="padding:4px 0">Za mało dni do porównania: potrzeba co najmniej 14 dni z wpisami i celem (teraz ' + devs.length + '). Wybierz dłuższy okres.</div></div>';
  const sg = v => (v > 0 ? '+' : '−') + fmt(Math.abs(Math.round(v / 10) * 10));
  h += '<div class="row small muted"><span>Dni z celem: <b class="num">' + devs.length + '</b></span><span>Średnio: <b class="num">' + sg(r.mean) + ' kcal</b> względem celu</span><span>' + nOk + ' w zakresie, ' + nOver + ' powyżej, ' + nUnder + ' poniżej</span></div>';
  // the usual problem decides which way "sabotage" points: days mostly over the goal (or about on it) → more kcal is bad; mostly under → less
  const bad = r.mean < -50 ? -1 : 1, MINEFF = 100;
  const tier = f => f.conf >= 0.95 ? 2 : f.conf >= 0.8 ? 1 : 0, shown = r.foods.filter(f => Math.abs(f.effect) >= MINEFF && tier(f));
  const order = (a, b) => tier(b) - tier(a) || Math.abs(b.effect) - Math.abs(a.effect);
  const off = shown.filter(f => Math.sign(f.effect) === bad).sort(order).slice(0, 6), on = shown.filter(f => Math.sign(f.effect) === -bad).sort(order).slice(0, 6);
  const own = f => f.own === 'more' ? 'dzień rośnie bardziej: ciągnie za sobą inne jedzenie' : f.own === 'adds' ? 'dokłada swoje kalorie' : f.effect > 0 ? 'część zastępuje inne jedzenie' : 'zastępuje inne, bardziej kaloryczne jedzenie';
  const row = (f, cls) => '<div class="pf-row ' + cls + '"><span class="pf-n">' + esc(f.name) + (f.brand ? ' <span class="muted">' + esc(f.brand) + '</span>' : '') + '</span>' +
    '<span class="pf-v"><b class="num">' + sg(f.effect) + ' kcal</b><span class="pf-t' + (tier(f) === 2 ? ' sure' : '') + '">' + (tier(f) === 2 ? 'wyraźnie' : 'możliwe') + '</span></span>' +
    '<small class="pf-s">' + f.days + ' ' + plDni(f.days) + ' · sam ok. ' + fmt(Math.round(f.kcal / 10) * 10) + ' kcal, ' + own(f) + (f.with ? ' · zwykle razem z: ' + esc(f.with) : '') + '</small></div>';
  const none = '<div class="muted small">Nic wyraźnego. Dłuższy okres da pewniejszy obraz.</div>';
  h += '<div class="pf-cols"><div><div class="pf-h over">Sabotują plan</div>' + (off.length ? off.map(f => row(f, 'over')).join('') : none) + '</div>' +
    '<div><div class="pf-h ok">Wspierają plan</div>' + (on.length ? on.map(f => row(f, 'ok')).join('') : none) + '</div></div>' +
    '<div class="muted small">O ile kcal zmienia się dzień względem celu, gdy jesz produkt.' + (bad < 0 ? ' Twoje dni są zwykle poniżej celu.' : '') + '</div></div>';
  return h;
}
// Days that kept the plan vs the others per weekday, as the meals table: days off the plan ("Sabotują plan") and on it
// ("Wspierają plan", with the share of that weekday's days that kept it).
function planWeekdaysHTML(status) {
  const w = planWeekdays(status), DL = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
  const tot = w.reduce((t, x) => ({ ok: t.ok + x.ok, off: t.off + x.over + x.under }), { ok: 0, off: 0 });
  let h = '<div class="macro-chart"><div class="mc-head"><b>Dni tygodnia a plan</b><span class="muted small">liczba dni</span></div>';
  if (!tot.ok && !tot.off) return h + '<div class="muted small" style="padding:4px 0">Brak dni z celem w wybranym okresie.</div></div>';
  const max = Math.max(1, ...w.map(x => Math.max(x.ok, x.over + x.under))), all = tot.ok / (tot.ok + tot.off);
  const bar = (v, cls) => '<i class="pd-bar ' + cls + '"><s style="width:' + (v / max * 100).toFixed(1) + '%"></s></i>';
  const pc = v => fmt(v * 100) + '%';
  h += '<div class="pd-meals"><div class="pd-hd"><span>Dzień</span><span class="over">Sabotują plan <small>dni poza planem</small></span><span class="ok">Wspierają plan <small>dni zgodne · udanych</small></span></div>' +
    w.map(x => { const off = x.over + x.under, n = off + x.ok, sh = n ? x.ok / n : null;
      return '<div class="pd-row"><span>' + DL[x.dow] + '</span><span class="num">' + off + (off ? ' <small>' + (x.over && x.under ? x.over + '↑ ' + x.under + '↓' : x.under ? 'poniżej' : 'powyżej') + '</small>' : '') + bar(off, 'over') + '</span>' +
        '<span class="num">' + x.ok + (sh != null ? ' <em class="pd-d' + (Math.abs(sh - all) >= 0.1 ? ' big' + (sh < all ? ' low' : '') : '') + '">' + pc(sh) + '</em>' : '') + bar(x.ok, 'ok') + '</span></div>'; }).join('') +
    '<div class="pd-row pd-sum"><span>Razem</span><span class="num">' + tot.off + '</span><span class="num">' + tot.ok + ' <em class="pd-d">' + pc(all) + '</em></span></div></div>' +
    '<div class="muted small">Procent przy „Wspierają plan”: jaka część tych dni tygodnia była zgodna z planem; pogrubiony, gdy różni się od całości (' + pc(all) + ') o 10 punktów lub więcej. ↑ powyżej celu, ↓ poniżej.</div></div>';
  return h;
}
const dm2 = k => { const d = parseKey(k); return d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
const daysAgo = n => n === 0 ? 'dziś' : n === 1 ? 'wczoraj' : n + ' dni temu';
// Treningi: calendar, week by week, muscle groups, records
function renderTrainingTab(rg) {
  const all = liveWorkouts(state), typeOf = id => exById(id).type, groupOf = id => exById(id).group;
  if (!all.length) { $('an-treningi').innerHTML = ''; return; }
  const plTr = n => n === 1 ? 'trening' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'treningi' : 'treningów';
  // muscle groups: workouts and working sets in the range
  const gc = groupCounts(all, groupOf, rg.from, rg.to), maxS = Math.max(1, ...gc.map(g => g.sets));
  let h = '<div class="macro-chart"><div class="mc-head"><b>Partie mięśni</b><span class="muted small">treningi · serie robocze w okresie</span></div><div class="mus-list">' +
    gc.map(g => '<div class="mus-row' + (g.sets ? '' : ' zero') + '"><span class="mus-n">' + esc(g.label) + '</span><span class="mus-bar"><i style="width:' + (g.sets / maxS * 100).toFixed(1) + '%"></i></span>' +
      '<span class="mus-x num">' + (g.sets ? g.workouts + ' ' + plTr(g.workouts) + ' · <b>' + g.sets + '</b> serii' : '–') + '</span></div>').join('') + '</div></div>';
  // records
  const rec = rangeRecords(all, typeOf, rg.from, rg.to);
  h += '<div class="macro-chart"><div class="mc-head"><b>Rekordy w okresie</b><span class="muted small">szacowany 1RM lepszy niż wcześniej</span></div>' +
    (rec.length ? '<div class="rec-list">' + rec.slice(0, 12).map(r => '<button type="button" class="rec-row" data-action="ex-info" data-ex="' + esc(r.ex) + '"><span>' + esc(exById(r.ex).name) + ' <span class="muted small">' + dm2(r.date) + '</span></span><span class="num"><b>' + fmtW(Math.round(r.e1rm * 10) / 10) + ' kg</b> <span class="muted small">było ' + fmtW(Math.round(r.prev * 10) / 10) + '</span> <span class="rec-up">+' + fmt((r.e1rm / r.prev - 1) * 100) + '%</span></span></button>').join('') + '</div>'
      : '<div class="muted small" style="padding:4px 0">Brak nowych rekordów w wybranym okresie.</div>') + '</div>';
  h += groupGridHTML(all, rg, groupOf);
  $('an-treningi').innerHTML = h;
  // the selected day in view, or else the latest days
  const sc = $('an-treningi').querySelector('.xg-scroll'), th = sc && sc.querySelector('.xg-d.sel'), ex = sc && sc.querySelector('thead .xg-ex');
  if (sc) sc.scrollLeft = th ? th.offsetLeft - ex.offsetWidth - (sc.clientWidth - ex.offsetWidth - th.offsetWidth) / 2 : sc.scrollWidth;
}
// Muscle groups by day: a column for every day of the range, a row for every group trained in it, the working sets in the
// cell (green); a day without them grey. Scrolls sideways, starting at the latest day. A tap on a day lists its workouts below.
function groupGridHTML(all, rg, groupOf) {
  const g = groupGrid(all, groupOf, rg.from, rg.to), today = todayKey(), sel = ui.anCalSel;
  const byDay = new Map(); for (const w of all) if (w.date >= rg.from && w.date <= rg.to) { const l = byDay.get(w.date); if (l) l.push(w); else byDay.set(w.date, [w]); }
  let h = '<div class="macro-chart"><div class="mc-head"><b>Partie dzień po dniu</b><span class="muted small">serie robocze</span></div>';
  if (!g.rows.length) return h + '<div class="muted small" style="padding:4px 0">Brak treningów w wybranym okresie.</div></div>';
  const DN = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
  h += '<div class="xg-scroll"><table class="xg"><thead><tr><th class="xg-ex"></th>' + g.days.map(k => {
    const d = parseKey(k), has = byDay.has(k), cls = (has ? ' on' : '') + (k === sel ? ' sel' : '') + (k === today ? ' today' : '') + (d.getDay() === 1 ? ' mon' : '');
    const mon = d.getDate() === 1 || k === g.days[0] ? '<em>' + MON[d.getMonth()].slice(0, 3) + '</em>' : '';
    return '<th class="xg-d' + cls + '">' + (has ? '<button type="button" data-action="an-cal-day" data-date="' + k + '" title="' + esc(tipDay(k)) + '">' : '<span>') + mon + '<small>' + DN[d.getDay()] + '</small>' + d.getDate() + (has ? '</button>' : '</span>') + '</th>';
  }).join('') + '</tr></thead><tbody>' + g.rows.map(r => '<tr><th class="xg-ex"><span>' + esc(r.label) + '</span></th>' +
    g.days.map(k => { const n = r.by[k] || 0, cls = (n ? 'on' : '') + (new Date(parseKey(k)).getDay() === 1 ? ' mon' : '') + (k === sel ? ' sel' : ''); return '<td' + (cls.trim() ? ' class="' + cls.trim() + '"' : '') + '>' + (n || '') + '</td>'; }).join('') + '</tr>').join('') +
    '</tbody></table></div>';
  const selW = sel && byDay.get(sel);
  h += selW ? '<div class="heat-sel"><span><b>' + esc(tipDay(sel)) + '</b>: ' + (selW.length === 1 ? 'trening' : selW.length + ' treningi') + '</span></div><div class="tcal-sel">' + selW.map(wlRowHTML).join('') + '</div>'
    : '<div class="muted small">Dotknij dnia, żeby zobaczyć trening.</div>';
  return h + '</div>';
}

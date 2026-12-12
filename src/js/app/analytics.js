/* ---------- Analizy: one view with tabs, in both modes ---------- */
const AN_TABS = ['zywienie', 'bilans', 'nawyki', 'treningi', 'ai'];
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
  else if (tab === 'treningi') renderTrainingTab(rg);
}
const anWidth = id => Math.max(300, Math.min(640, $(id).clientWidth || 600));
// Bilans i waga: the daily balance against the needs and the plan, what it adds up to vs the scale, the weight chart, needs
// and the kcal goal over time with the automatic goal's changes.
function renderBalanceTab(rg) {
  const W = anWidth('an-bilans'), gl = liveGoals(state), im = intakeByDay(), ws = liveWeights();
  const days = [];
  for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) { const x = im.get(k); days.push({ k, kcal: x ? x.kcal : 0, counted: !!x && x.n > 0 && dayDone(k) }); }
  const needs = days.map(d => { const r = needsAt(d.k, im, ws); return r && !r.uncertain && r.tdee > 0 ? Math.round(r.tdee / 10) * 10 : null; });
  const goals = days.map(d => { const g = goalAt(state, d.k, gl); return g && g.kcal > 0 ? g.kcal : null; });
  const bs = balanceSeries(days, needs, goals), withBal = bs.filter(b => b.bal != null);
  let h = '';
  if (blind() && !ui.historyReveal) h += '<div class="muted small">Kalorie ukryte: bilans też jest niewidoczny.</div>';
  else if (!withBal.length) h += '<div class="empty">Bilans pojawi się, gdy będą dni z wpisami i znane zapotrzebowanie (po pierwszych 14 dniach śledzenia z ważeniami).</div>';
  else {
    const avg = a => a.reduce((t, x) => t + x, 0) / a.length, withPlan = withBal.filter(b => b.plan != null);
    const avgBal = avg(withBal.map(b => b.bal)), avgPlan = withPlan.length ? avg(withPlan.map(b => b.plan)) : null;
    const TOL = 150, onPlan = withPlan.filter(b => Math.abs(b.bal - b.plan) <= TOL).length;
    const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(Math.round(v)));
    h += '<div class="macro-chart"><div class="mc-head"><b>Bilans dzienny</b><span class="muted small">zjedzone − zapotrzebowanie</span></div>' +
      '<div class="row small muted"><span>Średnio: <b class="num">' + sg(avgBal) + ' kcal</b></span>' + (avgPlan != null ? '<span>Plan (cel − zapotrzebowanie): <b class="num">' + sg(avgPlan) + ' kcal</b></span><span>Zgodnie z planem (±' + TOL + '): <b class="num">' + onPlan + ' / ' + withPlan.length + '</b></span>' : '') + '</div>' +
      '<div class="chart-legend"><span class="ok">zgodnie z planem</span><span class="under">mniej niż plan</span><span class="over">więcej niż plan</span><span class="lg-goal">plan</span></div>' +
      '<div class="chart-wrap">' + balanceChartSVG(bs, W, 210, TOL) + '</div></div>';
    // what the balance adds up to vs the scale (7-day averages, from the first day with both)
    const roll = k => { const x = ws.filter(w => w.date > addDays(k, -7) && w.date <= k); return x.length ? x.reduce((t, w) => t + w.kg, 0) / x.length : null; };
    const i0 = bs.findIndex(b => b.bal != null && roll(b.k) != null);
    if (i0 >= 0) {
      const base = roll(bs[i0].k), c0 = bs[i0].cum - bs[i0].bal;
      const pred = bs.slice(i0).map(b => ({ k: b.k, v: (b.cum - c0) / 7700 })), real = bs.slice(i0).map(b => { const r = roll(b.k); return r == null ? null : { k: b.k, v: r - base }; }).filter(Boolean);
      const lastP = pred[pred.length - 1].v, lastR = real.length ? real[real.length - 1].v : null;
      h += '<div class="macro-chart"><div class="mc-head"><b>Bilans narastająco</b><span class="muted small">zmiana wagi od ' + dm2(bs[i0].k) + ', kg</span></div>' +
        '<div class="row small muted"><span>Z bilansu: <b class="num">' + fmtDiff(lastP) + ' kg</b></span>' + (lastR != null ? '<span>Na wadze (śr. 7 dni): <b class="num">' + fmtDiff(lastR) + ' kg</b></span>' : '') + '</div>' +
        '<div class="chart-legend"><span class="lg-pred">z bilansu (7700 kcal = 1 kg)</span><span class="lg-real">na wadze</span></div>' +
        '<div class="chart-wrap">' + anLines([{ cls: 'ln-pred', pts: pred }, { cls: 'ln-real', pts: real }], bs[i0].k, rg.to, W, 180, 'Zmiana wagi przewidywana z bilansu i rzeczywista', 1, true, v => fmtDiff(v) + ' kg') + '</div>' +
        '<div class="muted small">Gdy linie się rozjeżdżają, zapotrzebowanie albo wpisy są niedokładne (lub waga zmienia się przez wodę, np. po zmianie diety).</div></div>';
    }
  }
  const wChart = weightChartHTML(ws, rg.from, rg.to, W);
  h += wChart ? '<div class="macro-chart"><div class="mc-head"><b>Waga ciała</b><span class="muted small">pomiary i średnie</span></div>' + wChart + '</div>' : '<div class="empty">Brak pomiarów wagi w wybranym okresie.</div>';
  // needs and the kcal goal over time, and the automatic goal's changes
  if (!(blind() && !ui.historyReveal) && needs.some(Boolean)) {
    h += '<div class="macro-chart"><div class="mc-head"><b>Zapotrzebowanie i cel kalorii</b><span class="muted small">kcal dziennie</span></div>' +
      '<div class="chart-legend"><span class="lg-needs">zapotrzebowanie</span><span class="lg-goal">cel kalorii</span></div>' +
      '<div class="chart-wrap">' + anLines([{ cls: 'ln-needs', pts: days.map((d, i) => needs[i] ? { k: d.k, v: needs[i] } : null).filter(Boolean) }, { cls: 'ln-goal', step: true, pts: days.map((d, i) => goals[i] ? { k: d.k, v: goals[i] } : null).filter(Boolean) }], rg.from, rg.to, W, 180, 'Zapotrzebowanie i cel kalorii', 100, false, v => fmt(v) + ' kcal') + '</div>';
    const ch = gl.filter(g => g.source === 'auto' && g.meta && !g.none && g.date >= rg.from && g.date <= rg.to).reverse();
    if (ch.length) h += '<div class="goal-ch"><div class="eyebrow">Zmiany celu automatycznego</div>' + ch.slice(0, 12).map(g => '<div class="goal-ch-r"><span class="num">' + dm2(g.date) + '</span><b class="num">' + fmt(g.kcal) + ' kcal</b><span class="muted small">' + esc(whyLabel(g.meta)) + ' · śr. waga ' + fmt(g.meta.kg, 1) + ' kg, zapotrz. ' + fmt(g.meta.tdee) + '</span></div>').join('') + (ch.length > 12 ? '<div class="muted small">…i ' + (ch.length - 12) + ' wcześniejszych w tym okresie.</div>' : '') + '</div>';
    h += '</div>';
  }
  $('an-bilans').innerHTML = h;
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
    const pts = s.step ? s.pts.flatMap((p, i) => i ? [{ k: p.k, v: s.pts[i - 1].v, h: true }, p] : [p]) : s.pts;
    svg += '<polyline class="an-ln ' + s.cls + '" points="' + pts.map(p => x(p.k).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ') + '"/>';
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
  if (hidden) { $('an-nawyki').innerHTML = h + '<div class="muted small">Kalorie ukryte: produkty i dni tygodnia też są niewidoczne.</div>'; return; }
  // products
  const by = ['kcal', 'p', 'n'].includes(prefGet('habitKey')) ? prefGet('habitKey') : 'kcal';
  const foods = topFoods(state.entries, rg.from, rg.to, by), top = foods.slice(0, 10), max = top.length ? Math.max(...top.map(f => f[by])) : 1;
  const KL = { kcal: 'Kalorie', p: 'Białko', n: 'Najczęściej' };
  h += '<div class="macro-chart"><div class="mc-head"><b>Produkty</b><span class="muted small">' + (by === 'n' ? 'najczęściej dodawane' : by === 'p' ? 'największe źródła białka' : 'największe źródła kalorii') + '</span></div>' +
    '<div class="row hm-ctl"><div class="seg hm-seg" role="group" aria-label="Sortowanie produktów">' + Object.entries(KL).map(([k, l]) => '<button type="button" data-action="habit-key" data-k="' + k + '" aria-pressed="' + (k === by) + '">' + l + '</button>').join('') + '</div></div>' +
    (top.length ? '<div class="food-list">' + top.map((f, i) => {
      const val = by === 'n' ? f.n + '× · ' + f.days + ' ' + plDni(f.days) : by === 'p' ? fmt(f.p) + ' g · ' + fmt(f.pShare * 100) + '%' : fmt(f.kcal) + ' kcal · ' + fmt(f.kcalShare * 100) + '%';
      return '<div class="food-row"><span class="food-i num">' + (i + 1) + '</span><span class="food-n">' + esc(f.name) + (f.brand ? ' <span class="muted small">' + esc(f.brand) + '</span>' : '') + '<i class="food-bar"><s style="width:' + (f[by] / max * 100).toFixed(1) + '%"></s></i></span><span class="food-v num">' + val + '</span></div>';
    }).join('') + '</div>' + (foods.length > 10 ? '<div class="muted small">' + foods.length + ' produktów w tym okresie; pokazane 10 pierwszych.</div>' : '')
      : '<div class="muted small" style="padding:4px 0">Brak wpisów w wybranym okresie.</div>') + '</div>';
  const days = []; for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) { const x = im.get(k); days.push({ k, kcal: x ? x.kcal : 0, counted: !!x && x.n > 0 && dayDone(k) }); }
  h += planFoodsHTML(days);
  // weekdays
  const wd = weekdayAvg(days), DN = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'], DL = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
  if (wd.days.some(d => d.n)) {
    const diff = wd.weekend != null && wd.work != null ? wd.weekend - wd.work : null;
    h += '<div class="macro-chart"><div class="mc-head"><b>Dni tygodnia</b><span class="muted small">średnio kcal</span></div>' +
      '<div class="row small muted">' + (wd.work != null ? '<span>Pn–pt: <b class="num">' + fmt(wd.work) + ' kcal</b></span>' : '') + (wd.weekend != null ? '<span>Weekend: <b class="num">' + fmt(wd.weekend) + ' kcal</b></span>' : '') + (diff != null ? '<span>Różnica: <b class="num">' + (diff > 0 ? '+' : diff < 0 ? '−' : '±') + fmt(Math.abs(diff)) + ' kcal</b></span>' : '') + '</div>' +
      '<div class="chart-wrap">' + anColumns(wd.days.map(d => ({ k: DN[d.dow], v: d.avg || 0, label: DN[d.dow], tipTitle: DL[d.dow], tip: d.n ? 'średnio ' + fmt(d.avg) + ' kcal (' + d.n + ' ' + plDni(d.n) + ')' : 'brak dni z wpisami' })), W, 170, 'Średnie kalorie w poszczególne dni tygodnia', 'kcal') + '</div></div>';
  }
  $('an-nawyki').innerHTML = h;
}
const plDni = n => n === 1 ? 'dzień' : 'dni';
// Products on days that kept the plan (the day's kcal goal, with the tolerance set in Cele, as the colours in Żywienie) vs days
// that did not: which are eaten more on days on the plan, and which add the most kcal on days off it.
function planFoodsHTML(days) {
  const gl = liveGoals(state), status = new Map();
  for (const d of days) { if (!d.counted) continue; const g = goalAt(state, d.k, gl), st = g && !g.none ? goalStatus(d.kcal, g.kcal) : ''; if (st) status.set(d.k, st); }
  const MIN = 3, r = planFoods(state.entries, status, MIN), nOk = r.days.ok, nOff = r.days.over + r.days.under;
  let h = '<div class="macro-chart"><div class="mc-head"><b>Plan a produkty</b><span class="muted small">dni zgodne z celem (' + tolLabel() + ') i pozostałe</span></div>';
  if (nOk < MIN || nOff < MIN) return h + '<div class="muted small" style="padding:4px 0">Za mało dni do porównania: potrzeba co najmniej ' + MIN + ' dni na planie i ' + MIN + ' poza nim (teraz ' + nOk + ' i ' + nOff + ').</div></div>';
  const pc = v => fmt(v * 100) + '%';
  h += '<div class="row small muted"><span>Na planie: <b class="num">' + nOk + ' ' + plDni(nOk) + '</b></span><span>Poza planem: <b class="num">' + nOff + ' ' + plDni(nOff) + '</b>' +
    (r.days.over && r.days.under ? ' (' + r.days.over + ' powyżej, ' + r.days.under + ' poniżej)' : r.days.under ? ' (poniżej celu)' : ' (powyżej celu)') + '</span></div>';
  const off = r.foods.map(f => ({ ...f, add: f.kcalOff - f.kcalOk })).filter(f => f.add >= 20 && f.offDays >= 2).sort((a, b) => b.add - a.add).slice(0, 6);
  const on = r.foods.map(f => ({ ...f, lift: f.okShare - f.offShare })).filter(f => f.lift >= 0.05 && f.okDays >= 2).sort((a, b) => b.lift - a.lift).slice(0, 6);
  const row = (f, val, cls) => '<div class="pf-row ' + cls + '"><span class="pf-n">' + esc(f.name) + (f.brand ? ' <span class="muted small">' + esc(f.brand) + '</span>' : '') +
    '<small>w ' + pc(f.offShare) + ' dni poza planem · ' + pc(f.okShare) + ' na planie</small></span><b class="num">' + val + '</b></div>';
  h += '<div class="pf-cols"><div><div class="pf-h over">Dokładają najwięcej w dni poza planem</div>' +
    (off.length ? off.map(f => row(f, '+' + fmt(f.add) + ' kcal/dzień', 'over')).join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div>' +
    '<div><div class="pf-h ok">Częściej w dni na planie</div>' +
    (on.length ? on.map(f => row(f, '+' + fmt(f.lift * 100) + ' pp', 'ok')).join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div></div>' +
    '<div class="muted small">„kcal/dzień”: ile średnio więcej kalorii ten produkt dawał w dni poza planem niż w dni na planie (liczone na wszystkie dni danego rodzaju). „pp”: o ile punktów procentowych częściej był jedzony w dni na planie. Produkty z co najmniej ' + MIN + ' dni.</div></div>';
  return h;
}
// Columns over weeks (or days): one value each, a tooltip each; cls colours them.
function anColumns(items, W, H, aria, unit, cls) {
  const padL = 38, padR = 8, padT = 12, padB = 24, n = items.length || 1, cw = (W - padL - padR) / n;
  const max = Math.max(1, ...items.map(i => i.v)), step = niceStep(max * 1.15), hi = Math.ceil(max * 1.15 / step) * step;
  const y = v => padT + (H - padT - padB) * (1 - v / hi);
  const tips = items.map((it, i) => [+(padL + cw * (i + 0.5)).toFixed(1), it.tipTitle, it.tip, '', it.k]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = 0; v <= hi + 1e-9; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = 0; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + '</text>';
  const every = Math.max(1, Math.ceil(34 / cw));
  items.forEach((it, i) => { if ((n - 1 - i) % every) return; svg += '<text x="' + (padL + cw * (i + 0.5)).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + esc(it.label) + '</text>'; });
  svg += '</g>';
  items.forEach((it, i) => { if (!(it.v > 0)) return; const x = padL + cw * i + Math.max(1, cw * 0.18), w = Math.max(2, cw * 0.64); svg += '<rect class="an-col ' + (cls || '') + '" x="' + x.toFixed(1) + '" y="' + y(it.v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (y(0) - y(it.v)).toFixed(1) + '" rx="2"/>'; });
  return svg + '</svg>';
}
const dm2 = k => { const d = parseKey(k); return d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
const daysAgo = n => n === 0 ? 'dziś' : n === 1 ? 'wczoraj' : n + ' dni temu';
// Treningi: calendar, week by week, muscle groups, records
function renderTrainingTab(rg) {
  const all = liveWorkouts(state), W = anWidth('an-treningi'), typeOf = id => exById(id).type, groupOf = id => exById(id).group;
  if (!all.length) { $('an-treningi').innerHTML = ''; return; }
  let h = trainingCalendarHTML(all);
  // week by week
  const weeks = trainingWeeks(all, typeOf, rg.from, rg.to), done = weeks.filter(w => w.n);
  const avgN = weeks.length ? weeks.reduce((t, w) => t + w.n, 0) / weeks.length : 0;
  h += '<div class="macro-chart"><div class="mc-head"><b>Tydzień po tygodniu</b><span class="muted small">serie robocze</span></div>' +
    '<div class="row small muted"><span>Treningów: <b class="num">' + weeks.reduce((t, w) => t + w.n, 0) + '</b></span><span>Średnio: <b class="num">' + fmt(avgN, 1) + '</b> / tydz.</span><span>Serii: <b class="num">' + fmt(weeks.reduce((t, w) => t + w.sets, 0)) + '</b></span></div>' +
    '<div class="chart-wrap">' + anColumns(weeks.map(w => ({ k: w.m, v: w.sets, label: dm2(w.m), tipTitle: 'Tydzień od ' + dm2(w.m), tip: w.n + ' ' + (w.n === 1 ? 'trening' : w.n > 1 && w.n < 5 ? 'treningi' : 'treningów') + ' · ' + w.sets + ' serii · ' + fmt(w.volume) + ' kg objętości' + (w.cardioMin ? ' · kardio ' + fmt(w.cardioMin) + ' min' : '') })), W, 170, 'Serie robocze w kolejnych tygodniach', 'serie') + '</div>' +
    (done.length ? '' : '<div class="muted small">Brak zakończonych treningów w wybranym okresie.</div>') + '</div>';
  // muscle groups
  const ms = muscleSets(all, groupOf, rg.from, rg.to), maxW = Math.max(...ms.map(m => Math.max(m.perWeek, m.hi)));
  const weak = ms.filter(m => m.status === 'low');
  h += '<div class="macro-chart"><div class="mc-head"><b>Partie mięśni</b><span class="muted small">serie robocze na tydzień</span></div>' +
    (weak.length ? '<div class="mus-warn">Niedotrenowane: <b>' + weak.map(m => esc(m.label)).join(', ') + '</b></div>' : '<div class="mus-ok">Każda partia w zalecanym zakresie.</div>') +
    '<div class="mus-list">' + ms.map(m => {
      const pct = v => (Math.min(v, maxW) / maxW * 100).toFixed(1) + '%';
      const note = m.ago == null ? (m.sets > 0 ? 'tylko pomocniczo' : 'bez serii') : m.stale ? 'bez serii od ' + m.ago + ' dni' : 'ostatnio ' + daysAgo(m.ago);
      return '<div class="mus-row ' + m.status + '" title="Zalecane ' + m.lo + '–' + m.hi + ' serii na tydzień. Bezpośrednio: ' + fmt(m.direct) + ' serii, razem z pomocniczymi: ' + fmt(m.sets, 1) + '.">' +
        '<span class="mus-n">' + esc(m.label) + '</span>' +
        '<span class="mus-bar"><i class="mus-zone" style="left:' + pct(m.lo) + ';width:calc(' + pct(m.hi) + ' - ' + pct(m.lo) + ')"></i><i class="mus-v" style="width:' + pct(m.perWeek) + '"></i></span>' +
        '<span class="mus-x num"><b>' + fmt(m.perWeek, 1) + '</b></span><span class="mus-a ' + (m.stale ? 'stale' : '') + '">' + note + '</span></div>';
    }).join('') + '</div>' +
    '<div class="muted small">Pasek: serie na tydzień (od pierwszego treningu w okresie). Jasne pole: zalecany zakres. Ćwiczenie liczy się w całości dla swojej partii i w połowie dla tych, które też pracują (np. wyciskanie dla tricepsa i barków). Niedotrenowane: poniżej zakresu albo ' + MUSCLE_STALE + '+ dni bez serii.</div></div>';
  // records
  const rec = rangeRecords(all, typeOf, rg.from, rg.to);
  h += '<div class="macro-chart"><div class="mc-head"><b>Rekordy w okresie</b><span class="muted small">szacowany 1RM lepszy niż wcześniej</span></div>' +
    (rec.length ? '<div class="rec-list">' + rec.slice(0, 12).map(r => '<button type="button" class="rec-row" data-action="ex-info" data-ex="' + esc(r.ex) + '"><span>' + esc(exById(r.ex).name) + ' <span class="muted small">' + dm2(r.date) + '</span></span><span class="num"><b>' + fmtW(Math.round(r.e1rm * 10) / 10) + ' kg</b> <span class="muted small">było ' + fmtW(Math.round(r.prev * 10) / 10) + '</span> <span class="rec-up">+' + fmt((r.e1rm / r.prev - 1) * 100) + '%</span></span></button>').join('') + '</div>'
      : '<div class="muted small" style="padding:4px 0">Brak nowych rekordów w wybranym okresie.</div>') + '</div>';
  $('an-treningi').innerHTML = h;
}
// Calendar of workouts laid out as the one in Żywienie: 12 weeks in columns (Monday on top), 3 weeks back or forward a page;
// a day with a workout is filled in, and the right column counts workouts on each weekday. A tap selects a day and lists its
// workouts below (a tap on one opens it).
function trainingCalendarHTML(all) {
  const today = todayKey(), W = anWidth('an-treningi');
  const byDay = new Map(); for (const w of all) { const l = byDay.get(w.date); if (l) l.push(w); else byDay.set(w.date, [w]); }
  const firstK = [...byDay.keys()].sort()[0] || today, firstMon = mondayOf(firstK < today ? firstK : today);
  const maxOff = Math.max(0, daysBetween(firstMon, mondayOf(today)) / 7 + 1 - HEAT_WEEKS), pg = Math.max(0, Math.min(maxOff, ui.anCalPage || 0));
  const start = addDays(mondayOf(today), -7 * (HEAT_WEEKS - 1 + pg)), sel = ui.anCalSel;
  const labW = 24, avgW = 52, padT = 16, cs = Math.max(12, Math.min(34, Math.floor((W - labW - avgW) / HEAT_WEEKS))), gap = 2, H = padT + cs * 7;
  const cnt = [0, 0, 0, 0, 0, 0, 0]; let n = 0, last = start;
  let svg = '<svg class="heat" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kalendarz treningów, ' + HEAT_WEEKS + ' tygodni">';
  ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].forEach((l, i) => { svg += '<text class="hl" x="0" y="' + (padT + cs * i + cs / 2 + 4).toFixed(1) + '">' + l + '</text>'; });
  let lastMon = -1;
  for (let i = 0; i < HEAT_WEEKS * 7; i++) {
    const k = addDays(start, i); if (k > today) break; last = k;
    const ws = byDay.get(k) || [], wi = Math.floor(i / 7), wd = i % 7, x = labW + wi * cs, y = padT + wd * cs, dd = parseKey(k);
    if (wd === 0 && dd.getMonth() !== lastMon && (wi === 0 || dd.getDate() <= 7)) { svg += '<text class="hl" x="' + x + '" y="10">' + MON[dd.getMonth()].slice(0, 3) + '</text>'; lastMon = dd.getMonth(); }
    if (ws.length) { cnt[wd]++; n += ws.length; }
    const tip = tipDay(k) + ': ' + (ws.length ? ws.map(w => w.name || 'Trening').join(', ') : 'bez treningu');
    svg += '<rect class="hc' + (ws.length ? ' tr' : ' none') + (k === sel ? ' sel' : '') + '" data-action="an-cal-day" data-date="' + k + '" x="' + (x + gap / 2) + '" y="' + (y + gap / 2) + '" width="' + (cs - gap) + '" height="' + (cs - gap) + '" rx="3"><title>' + esc(tip) + '</title></rect>';
    if (cs >= 18) svg += '<text class="hd' + (ws.length ? ' tr' : ' none') + '" x="' + (x + cs / 2) + '" y="' + (y + cs / 2 + 3.5) + '" text-anchor="middle">' + dd.getDate() + '</text>';
  }
  const ax = labW + HEAT_WEEKS * cs + 6;
  svg += '<text class="hl" x="' + ax + '" y="10">razem</text>';
  for (let i = 0; i < 7; i++) svg += '<text class="ha" x="' + ax + '" y="' + (padT + cs * i + cs / 2 + 4).toFixed(1) + '">' + (cnt[i] || '–') + '</text>';
  svg += '</svg>';
  const nav = '<div class="heat-nav"><button type="button" class="btn sm" data-action="an-cal-page" data-p="' + Math.min(maxOff, pg + HEAT_STEP) + '"' + (pg >= maxOff ? ' disabled' : '') + ' aria-label="3 tygodnie wcześniej">‹</button>' +
    '<span>' + dm2(start) + ' – ' + dm2(last) + (pg ? '' : ' (do dziś)') + '</span>' +
    '<button type="button" class="btn sm" data-action="an-cal-page" data-p="' + Math.max(0, pg - HEAT_STEP) + '"' + (pg <= 0 ? ' disabled' : '') + ' aria-label="3 tygodnie później">›</button></div>';
  const selW = sel && sel >= start && sel <= last ? byDay.get(sel) || [] : null;
  const info = selW ? '<div class="heat-sel"><span><b>' + esc(tipDay(sel)) + '</b>: ' + (selW.length ? selW.length === 1 ? 'trening' : selW.length + ' treningi' : 'bez treningu') + '</span></div>' + (selW.length ? '<div class="tcal-sel">' + selW.map(wlRowHTML).join('') + '</div>' : '')
    : '<div class="muted small">Dotknij dnia, żeby zobaczyć trening.</div>';
  return '<div class="macro-chart"><div class="mc-head"><b>Kalendarz treningów</b><span class="muted small">' + n + ' w ' + HEAT_WEEKS + ' tyg.</span></div>' + nav +
    '<div class="chart-wrap heat-wrap">' + svg + '</div>' + info + '</div>';
}

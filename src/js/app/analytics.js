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
  const status = planStatus(days);
  h += planDaysHTML(status) + planFoodsHTML(days, status);
  // weekdays
  const wd = weekdayAvg(days), DN = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'], DL = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
  if (wd.days.some(d => d.n)) {
    const diff = wd.weekend != null && wd.work != null ? wd.weekend - wd.work : null;
    h += '<div class="macro-chart"><div class="mc-head"><b>Dni tygodnia</b><span class="muted small">względem średniej ' + fmt(wd.all) + ' kcal</span></div>' +
      '<div class="row small muted">' + (wd.work != null ? '<span>Pn–pt: <b class="num">' + fmt(wd.work) + ' kcal</b></span>' : '') + (wd.weekend != null ? '<span>Weekend: <b class="num">' + fmt(wd.weekend) + ' kcal</b></span>' : '') + (diff != null ? '<span>Różnica: <b class="num">' + (diff > 0 ? '+' : diff < 0 ? '−' : '±') + fmt(Math.abs(diff)) + ' kcal</b></span>' : '') + '</div>' +
      '<div class="chart-wrap">' + weekdayDiffSVG(wd, W, DN, DL) + '</div></div>';
  }
  $('an-nawyki').innerHTML = h;
}
const plDni = n => n === 1 ? 'dzień' : 'dni';
// Days that kept the plan vs the others, as two lists side by side like "Plan a produkty": the meals and the macros that are
// bigger on days off the plan ("Sabotują plan", left) and on days that kept it ("Wspierają plan", right), by how much.
function planDaysHTML(status) {
  const r = planDayProfile(state.entries, status), MIN = 3, ok = r.ok, off = r.off;
  let h = '<div class="macro-chart"><div class="mc-head"><b>Posiłki i makro a plan</b><span class="muted small">średnio na dzień</span></div>';
  if (ok.n < MIN || off.n < MIN) return h + '<div class="muted small" style="padding:4px 0">Za mało dni do porównania: potrzeba co najmniej ' + MIN + ' dni zgodnych z planem i ' + MIN + ' poza nim (teraz ' + ok.n + ' i ' + off.n + ').</div></div>';
  const mc = mealCfg(), meals = MEALS.filter(m => mc[m].on || ok.meals[m] > 0 || off.meals[m] > 0), sum = x => meals.reduce((t, m) => t + x.meals[m], 0);
  h += '<div class="row small muted"><span>Zgodnie z planem: <b class="num">' + fmt(sum(ok)) + ' kcal</b> (' + ok.n + ' ' + plDni(ok.n) + ')</span><span>Poza planem: <b class="num">' + fmt(sum(off)) + ' kcal</b> (' + off.n + ' ' + plDni(off.n) + ')</span></div>';
  const row = (name, val, sub, cls) => '<div class="pf-row ' + cls + '"><span class="pf-n">' + name + '</span><span class="pf-v"><b class="num">' + val + '</b><small>' + sub + '</small></span></div>';
  const cols = (bad, good) => '<div class="pf-cols"><div><div class="pf-h over">Sabotują plan</div>' + (bad.length ? bad.join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div>' +
    '<div><div class="pf-h ok">Wspierają plan</div>' + (good.length ? good.join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div></div>';
  // meals: bigger on days off the plan (left) or on days on it (right), by how many kcal a day
  const md = meals.map(m => ({ m, d: off.meals[m] - ok.meals[m] }));
  // each against the other kind of day: a sabotaging meal vs days on the plan, a supporting one vs days off it
  const mrow = (x, cls) => { const [a, b] = cls === 'over' ? [off, ok] : [ok, off];
    return row(MEAL_LABELS[x.m], '+' + fmt(Math.abs(x.d)) + ' kcal', fmt(a.meals[x.m]) + ' vs ' + fmt(b.meals[x.m]) + ' kcal ' + (cls === 'over' ? 'zgodnie z planem' : 'poza planem'), cls); };
  h += '<div class="pd-sub">Posiłki</div>' + cols(md.filter(x => x.d >= 20).sort((a, b) => b.d - a.d).map(x => mrow(x, 'over')), md.filter(x => x.d <= -20).sort((a, b) => a.d - b.d).map(x => mrow(x, 'ok')));
  // macros: a bigger share of kcal on days off the plan (left) or on it (right), by how many percentage points
  const ML = { p: 'Białko', f: 'Tłuszcz', c: 'Węglowodany' };
  const xd = Object.keys(ML).map(k => ({ k, d: (off.share[k] - ok.share[k]) * 100 }));
  const xrow = (x, cls) => { const [a, b] = cls === 'over' ? [off, ok] : [ok, off];
    return row('<i class="mk mk-' + x.k + '"></i>' + ML[x.k], '+' + fmt(Math.abs(x.d)) + ' pp', fmt(a.share[x.k] * 100) + '% vs ' + fmt(b.share[x.k] * 100) + '% ' + (cls === 'over' ? 'zgodnie z planem' : 'poza planem') + ' · ' + fmt(a[x.k]) + ' vs ' + fmt(b[x.k]) + ' g', cls); };
  h += '<div class="pd-sub">Makro</div>' + cols(xd.filter(x => x.d >= 1).sort((a, b) => b.d - a.d).map(x => xrow(x, 'over')), xd.filter(x => x.d <= -1).sort((a, b) => a.d - b.d).map(x => xrow(x, 'ok')));
  h += '<div class="pd-splits"><div><div class="pd-split">' + Object.keys(ML).map(k => '<i class="mk-' + k + '" style="width:' + (off.share[k] * 100).toFixed(1) + '%"></i>').join('') + '</div><small>poza planem</small></div>' +
    '<div><div class="pd-split">' + Object.keys(ML).map(k => '<i class="mk-' + k + '" style="width:' + (ok.share[k] * 100).toFixed(1) + '%"></i>').join('') + '</div><small>zgodnie z planem</small></div></div>';
  h += '<div class="muted small">Sabotują: o ile więcej było tego w dni poza planem niż w dni zgodne z planem. Wspierają: o ile więcej było tego w dni zgodne z planem niż w dni poza planem. Posiłki w kcal na dzień (dzień bez posiłku liczy się jako 0), makro w punktach procentowych udziału w kaloriach (pp), obok gramy na dzień.</div></div>';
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
  const MIN = 3, r = planFoods(state.entries, status, MIN), nOk = r.days.ok, nOff = r.days.over + r.days.under;
  let h = '<div class="macro-chart"><div class="mc-head"><b>Plan a produkty</b><span class="muted small">dni zgodne z celem (' + tolLabel() + ') i pozostałe</span></div>';
  if (nOk < MIN || nOff < MIN) return h + '<div class="muted small" style="padding:4px 0">Za mało dni do porównania: potrzeba co najmniej ' + MIN + ' dni zgodnych z planem i ' + MIN + ' poza nim (teraz ' + nOk + ' i ' + nOff + ').</div></div>';
  const pc = v => fmt(v * 100) + '%';
  h += '<div class="row small muted"><span>Zgodnie z planem: <b class="num">' + nOk + ' ' + plDni(nOk) + '</b></span><span>Poza planem: <b class="num">' + nOff + ' ' + plDni(nOff) + '</b>' +
    (r.days.over && r.days.under ? ' (' + r.days.over + ' powyżej, ' + r.days.under + ' poniżej)' : r.days.under ? ' (poniżej celu)' : ' (powyżej celu)') + '</span></div>';
  const off = r.foods.map(f => ({ ...f, add: f.kcalOff - f.kcalOk })).filter(f => f.add >= 20 && f.offDays >= 2).sort((a, b) => b.add - a.add).slice(0, 6);
  const on = r.foods.map(f => ({ ...f, lift: f.okShare - f.offShare })).filter(f => f.lift >= 0.05 && f.okDays >= 2).sort((a, b) => b.lift - a.lift).slice(0, 6);
  // compact rows, so both columns fit side by side on a phone: the name, then the value and the share of days off / on the plan
  const row = (f, val, cls) => '<div class="pf-row ' + cls + '"><span class="pf-n">' + esc(f.name) + (f.brand ? ' <span class="muted">' + esc(f.brand) + '</span>' : '') + '</span>' +
    '<span class="pf-v"><b class="num">' + val + '</b><small title="w ilu dniach poza planem / zgodnie z planem">' + pc(f.offShare) + ' / ' + pc(f.okShare) + ' dni</small></span></div>';
  h += '<div class="pf-cols"><div><div class="pf-h over">Sabotują plan</div>' +
    (off.length ? off.map(f => row(f, '+' + fmt(f.add) + ' kcal/d', 'over')).join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div>' +
    '<div><div class="pf-h ok">Wspierają plan</div>' +
    (on.length ? on.map(f => row(f, '+' + fmt(f.lift * 100) + ' pp', 'ok')).join('') : '<div class="muted small">Nic wyraźnego.</div>') + '</div></div>' +
    '<div class="muted small">„kcal/d”: ile średnio więcej kalorii dziennie produkt dawał w dni poza planem niż w dni zgodne z planem. „pp”: o ile punktów procentowych częściej był jedzony w dni zgodne z planem. „x / y dni”: w jakiej części dni poza planem / zgodnych z planem się pojawił. Produkty z co najmniej ' + MIN + ' dni.</div></div>';
  return h;
}
// Weekdays against the average of all days: bars up (more kcal) or down (fewer) from the average line, the difference on
// each bar; the tooltip gives the weekday's own average.
function weekdayDiffSVG(wd, W, DN, DL) {
  const H = 180, padL = 44, padR = 8, padT = 18, padB = 24, cw = (W - padL - padR) / 7;
  const ds = wd.days.map(d => d.avg == null ? null : d.avg - wd.all), m = Math.max(50, ...ds.map(v => Math.abs(v || 0)));
  const step = niceStep(m * 1.25), hi = Math.ceil(m * 1.25 / step) * step, y = v => padT + (H - padT - padB) * (hi - v) / (2 * hi);
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  const tips = wd.days.map((d, i) => [+(padL + cw * (i + 0.5)).toFixed(1), DL[d.dow], d.n ? 'średnio ' + fmt(d.avg) + ' kcal, ' + sg(ds[i]) + ' kcal względem średniej (' + d.n + ' ' + plDni(d.n) + ')' : 'brak dni z wpisami', '', DN[d.dow]]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kalorie w dni tygodnia względem średniej" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = -hi; v <= hi + 1e-9; v += step) svg += '<line' + (Math.abs(v) < 1e-9 ? ' class="zero"' : '') + ' x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = -hi; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + (Math.abs(v) < 1e-9 ? 'śr.' : sg(v)) + '</text>';
  wd.days.forEach((d, i) => { svg += '<text x="' + (padL + cw * (i + 0.5)).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + DN[d.dow] + '</text>'; });
  svg += '</g>';
  ds.forEach((v, i) => {
    if (v == null) return;
    const x = padL + cw * i + cw * 0.2, w = cw * 0.6, y0 = y(0), y1 = y(v), up = v >= 0;
    svg += '<rect class="wd-bar ' + (up ? 'up' : 'down') + '" x="' + x.toFixed(1) + '" y="' + Math.min(y0, y1).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, Math.abs(y1 - y0)).toFixed(1) + '" rx="2"/>' +
      '<text class="wd-val" x="' + (x + w / 2).toFixed(1) + '" y="' + (up ? y1 - 4 : y1 + 11).toFixed(1) + '" text-anchor="middle">' + sg(v) + '</text>';
  });
  return svg + '</svg>';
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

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
  else if (tab === 'treningi') { renderTrainingTab(rg); renderWlog(); }
}
const anWidth = id => Math.max(300, Math.min(640, $(id).clientWidth || 600));
// Bilans i waga
function renderBalanceTab(rg) {
  const W = anWidth('an-bilans'), wChart = weightChartHTML(liveWeights(), rg.from, rg.to, W);
  $('an-bilans').innerHTML = wChart ? '<div class="macro-chart"><div class="mc-head"><b>Waga ciała</b><span class="muted small">pomiary i średnie</span></div>' + wChart + '</div>' : '<div class="empty">Brak pomiarów wagi w wybranym okresie.</div>';
}
// Nawyki
function renderHabitsTab(rg) {
  $('an-nawyki').innerHTML = '<div class="empty">Wkrótce.</div>';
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
// Month calendar of workouts: a dot on each day with one (the main muscle group under it); a tap opens the workout, or with
// several that day lists them below.
function trainingCalendarHTML(all) {
  const today = todayKey(), cur = ui.anCal || today.slice(0, 7), [yy, mm] = cur.split('-').map(Number);
  const first = cur + '-01', start = mondayOf(first), last = dateKey(new Date(yy, mm, 0));
  const byDay = new Map(); for (const w of all) { const l = byDay.get(w.date); if (l) l.push(w); else byDay.set(w.date, [w]); }
  const mainGroup = ws => { const c = {}; for (const w of ws) for (const it of w.items) { const n = it.sets.filter(s => s.done && s.type !== 'w').length; if (n) { const g = exById(it.ex).group; c[g] = (c[g] || 0) + n; } } const g = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; return g ? GROUP_L[g] : ''; };
  const nMonth = [...byDay.keys()].filter(k => k >= first && k <= last).reduce((t, k) => t + byDay.get(k).length, 0);
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  let h = '<div class="macro-chart"><div class="mc-head"><b>Kalendarz treningów</b><span class="muted small">' + nMonth + ' w miesiącu</span></div>' +
    '<div class="tcal-nav"><button type="button" class="btn ghost" data-action="an-cal" data-d="-1" aria-label="Poprzedni miesiąc">‹</button><b>' + MONTHS[mm - 1] + ' ' + yy + '</b><button type="button" class="btn ghost" data-action="an-cal" data-d="1" aria-label="Następny miesiąc"' + (cur >= today.slice(0, 7) ? ' disabled' : '') + '>›</button></div>' +
    '<div class="tcal">' + ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(d => '<span class="tcal-h">' + d + '</span>').join('');
  for (let k = start; k <= last || parseKey(k).getDay() !== 1; k = addDays(k, 1)) {
    const ws = byDay.get(k) || [], out = k < first || k > last, sel = ui.anCalSel === k;
    if (out) { h += '<span class="tcal-d out"></span>'; continue; }
    const g = ws.length ? mainGroup(ws) : '';
    h += ws.length ? '<button type="button" class="tcal-d on' + (sel ? ' sel' : '') + (k === today ? ' today' : '') + '" data-action="an-cal-day" data-date="' + k + '" title="' + esc(ws.map(w => w.name || 'Trening').join(', ')) + '"><b>' + parseKey(k).getDate() + '</b><i></i><small>' + esc(g) + '</small></button>'
      : '<span class="tcal-d' + (k === today ? ' today' : '') + '"><b>' + parseKey(k).getDate() + '</b></span>';
  }
  h += '</div>';
  const selW = ui.anCalSel && byDay.get(ui.anCalSel);
  if (selW && selW.length > 1) h += '<div class="tcal-sel">' + selW.map(wlRowHTML).join('') + '</div>';
  return h + '</div>';
}

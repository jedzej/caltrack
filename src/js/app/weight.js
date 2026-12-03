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
  const days = [];
  for (let d = addDays(k, -63); d <= k; d = addDays(d, 1)) { const x = im.get(d); days.push({ k: d, kcal: x ? x.kcal : 0, n: x && dayDone(d) ? x.n : 0, e: x ? x.n : 0 }); }
  const r = needsSmart(days, ws.filter(w => w.date <= k), k);
  return r.err ? (r.uncertain ? { uncertain: r.uncertain } : null) : r;
}
const liveWeights = () => dayWeights(state.weights);
const fmtKg = x => fmt(x, 1);
const fmtDiff = d => (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(Math.abs(d), 1);
function renderMeasure() {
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
    const last = wCur ? wCur.v : list[list.length - 1].kg, auto =   // as the goal: the 7-day average
      liveGoals(state).filter(isAutoGoal).pop(), cg = goalAt(state, todayKey());
    // How far to the range (from the 7-day average) and, at the planned rate (cut or gain), roughly when it is reached
    const dist = last > wg.max ? last - wg.max : last < wg.min ? wg.min - last : 0, rate = last > wg.max ? wg.rate : wg.gain;
    if (dist >= 0.05) {
      const days = Math.max(1, Math.round(dist / rate * 7)), weeks = Math.max(1, Math.round(days / 7)), d = weeks % 10, hh = weeks % 100;
      h += '<div class="wg-eta" role="status">Do osiągnięcia celu <b>' + (last > wg.max ? '−' : '+') + fmtKg(dist) + ' kg</b>. Szacunkowo osiągniesz cel za <b>' + (days < 7 ? 'niecały tydzień' : weeks + ' ' + (weeks === 1 ? 'tydzień' : d >= 2 && d <= 4 && !(hh >= 12 && hh <= 14) ? 'tygodnie' : 'tygodni')) + '</b> (' + dmy(addDays(todayKey(), days)) + ')' +
        '<small>przy tempie ' + (last > wg.max ? '−' : '+') + fmt(rate, 1) + ' kg/tydz.</small></div>';
    } else h += '<div class="wg-eta in" role="status">Jesteś w przedziale celu wagowego. Utrzymuj masę.</div>';
    h += '<div class="wg-line"><span>Cel wagowy <b>' + fmtKg(wg.min) + '–' + fmtKg(wg.max) + ' kg</b></span>' +
      '<span class="muted small">' + (cg ? 'Cel kalorii: ' + fmt(cg.kcal) + ' kcal' + (auto && cg.date === auto.date ? ' (auto, ' + WHY_L[auto.meta.why] + (auto.meta.low ? ', mało danych' : '') + ')' : '') : 'Cel kalorii: jeszcze nieznany (czeka na zapotrzebowanie)') + ' · tempo −' + fmt(wg.rate, 1) + ' / +' + fmt(wg.gain, 1) + ' kg/tydz.</span>' +
      (!list.some(w => w.date > addDays(todayKey(), -7)) ? '<span class="wg-ask">Zważ się: cel kalorii przeliczam po każdym ważeniu.</span>' : '') + '</div>';
  }
  $('meas-stats').innerHTML = h; h = '';
  // chart: measurements + weekly (Mon–Sun) averages, up to the last 12 weeks
  const monday = k => addDays(k, -((parseKey(k).getDay() + 6) % 7));
  const thisMon = monday(todayKey());
  const start = monday(mr.from);
  const end = addDays(monday(mr.to), 7);   // exclusive: Monday after the last week of the range
  const pts = list.filter(w => w.date >= start && w.date < end);
  if (pts.length) {
    const weeks = [];
    for (let m = start; m < end; m = addDays(m, 7)) {
      const ws = pts.filter(w => w.date >= m && w.date < addDays(m, 7));
      weeks.push({ m, n: ws.length, avg: ws.length ? ws.reduce((a, w) => a + w.kg, 0) / ws.length : null });
    }
    const W = Math.max(300, Math.min(640, $('measure-content').clientWidth || 600)), H = 210, padL = 38, padR = 8, padT = 16, padB = 26;
    const DAY = 864e5, t0 = parseKey(start).getTime(), span = (parseKey(end).getTime() - t0) / DAY;
    const xd = k => padL + (W - padL - padR) * ((parseKey(k).getTime() - t0) / DAY) / span;   // left edge of a day
    const xc = k => xd(k) + (W - padL - padR) / span / 2;                                       // centre of a day
    const band = wg && wg.on && wg.min > 0 && wg.max >= wg.min ? wg : null;   // the weight-goal range stays in view
    let lo = Math.min(...pts.map(w => w.kg), ...(band ? [band.min] : [])), hi = Math.max(...pts.map(w => w.kg), ...(band ? [band.max] : []));
    const step = niceStep(Math.max(2, hi - lo) * 1.2); lo = Math.floor((lo - step * 0.3) / step) * step; hi = Math.ceil((hi + step * 0.3) / step) * step;
    const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
    const ww = (W - padL - padR) / weeks.length;
    const wkOf = k => weeks.find(wk => k >= wk.m && k < addDays(wk.m, 7));
    // rolling 7-day average at each weigh-in: the weigh-ins of the 7 days up to it (earlier ones outside the range count too),
    // so the line ends at the latest weigh-in with the same figure as the "Śr. 7 dni" tile and the weight goal
    const roll = new Map(pts.map(w => { const ws = list.filter(x => x.date > addDays(w.date, -7) && x.date <= w.date); return [w.date, ws.reduce((a, x) => a + x.kg, 0) / ws.length]; }));
    const tips = pts.map(w => { const wk = wkOf(w.date); return [+xc(w.date).toFixed(1), tipDay(w.date), fmtKg(w.kg) + ' kg · śr. 7 dni ' + fmtKg(roll.get(w.date)) + ' kg' + (wk && wk.avg != null ? ' · śr. tyg. ' + fmtKg(wk.avg) + ' kg' : ''), '', w.date]; });
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Waga ciała: pomiary, średnia z 7 dni i średnie tygodniowe" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
    for (let v = lo; v <= hi + 1e-9; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
    for (const wk of weeks) svg += '<line class="wsep" x1="' + xd(wk.m).toFixed(1) + '" x2="' + xd(wk.m).toFixed(1) + '" y1="' + padT + '" y2="' + (H - padB) + '"/>';
    svg += '</g><g class="axis">';
    for (let v = lo; v <= hi + 1e-9; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v, step % 1 ? 1 : 0) + '</text>';
    const every = ww >= 38 ? 1 : ww >= 19 ? 2 : 4;
    weeks.forEach((wk, i) => { if ((weeks.length - 1 - i) % every || xd(wk.m) + 2 > W - padR - 30) return; const d = parseKey(wk.m); svg += '<text x="' + (xd(wk.m) + 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="start">' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '</text>'; });
    svg += '</g>';
    if (band) {
      const y1 = y(band.max), y2 = y(band.min);
      svg += '<rect class="wband" x="' + padL + '" y="' + y1.toFixed(1) + '" width="' + (W - padL - padR) + '" height="' + Math.max(1, y2 - y1).toFixed(1) + '"><title>Cel wagowy ' + fmtKg(band.min) + '–' + fmtKg(band.max) + ' kg</title></rect>' +
        [y1, y2].map(v => '<line class="wband-l" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + v.toFixed(1) + '" y2="' + v.toFixed(1) + '"/>').join('') +
        '<text class="wband-t" x="' + (W - padR - 4) + '" y="' + (y2 - 4).toFixed(1) + '" text-anchor="end">cel</text>';
    }
    if (pts.length > 1) svg += '<polyline class="wline" points="' + pts.map(w => xc(w.date).toFixed(1) + ',' + y(w.kg).toFixed(1)).join(' ') + '"/>';
    if (pts.length > 1) svg += '<polyline class="wroll" points="' + pts.map(w => xc(w.date).toFixed(1) + ',' + y(roll.get(w.date)).toFixed(1)).join(' ') + '"><title>Średnia z 7 dni (krocząca)</title></polyline>';
    svg += pts.map(w => '<circle class="wdot" r="2.8" cx="' + xc(w.date).toFixed(1) + '" cy="' + y(w.kg).toFixed(1) + '"><title>' + w.date + ': ' + fmtKg(w.kg) + ' kg</title></circle>').join('');
    for (const wk of weeks) {
      if (wk.avg == null) continue;
      const x1 = xd(wk.m) + 2, x2 = xd(addDays(wk.m, 7)) - 2, yy = y(wk.avg);
      svg += '<line class="wavg" x1="' + x1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"><title>Tydzień od ' + wk.m + ': średnio ' + fmtKg(wk.avg) + ' kg (' + wk.n + ' pom.)</title></line>';
      if (ww >= 30) svg += '<text class="wavg-l" x="' + ((x1 + x2) / 2).toFixed(1) + '" y="' + (yy - 6).toFixed(1) + '" text-anchor="middle">' + fmtKg(wk.avg) + '</text>';
    }
    const fitW = linFit(pts.map(w => ({ x: parseKey(w.date).getTime() / 864e5, y: w.kg })));
    // the legend shows / hides each series (remembered on this device)
    const hide = local.wHide || [], lg = (s, label) => '<button type="button" class="lg-' + s + '" data-action="wseries" data-s="' + s + '" aria-pressed="' + !hide.includes(s) + '" title="Pokaż / ukryj">' + label + '</button>';
    h += '<div class="chart-wrap wchart' + hide.map(s => ' hide-' + s).join('') + '">' + svg + '<div class="wlegend">' + lg('dot', 'pomiary') + lg('roll', 'śr. z 7d') + lg('avg', 'śr. (pn–nd)') + (band ? lg('band', 'cel') : '') + '</div></div>' +
      (fitW && fitW.n >= 3 ? '<div class="trend">Trend tygodniowy: <b class="' + (fitW.slope < 0 ? 'down' : 'up') + '">' + fmtDiff(fitW.slope * 7) + ' kg/tydz.</b> · wariancja wokół trendu: <b>' + fmt(fitW.variance, 2) + ' kg²</b> <span class="muted">(odch. std. ' + fmt(fitW.sd, 2) + ' kg, ' + fitW.n + ' pom.)</span></div>'
        : '<div class="trend muted">Trend i wariancja pojawią się przy co najmniej 3 pomiarach w wybranym okresie.</div>');
  }
  h += '<div><h3 class="eyebrow" style="margin:4px 0 2px">Pomiary</h3>';
  const rows = list.filter(w => w.date >= mr.from && w.date <= mr.to).reverse();
  if (!rows.length) h += '<div class="muted small" style="padding:6px 0">Brak pomiarów w wybranym okresie.</div>';
  rows.forEach((w, i) => {
    const before = rows[i + 1];
    h += '<div class="wrow"><span>' + esc(dayTitle(w.date)) + ' <span class="muted small">' + DOW[parseKey(w.date).getDay()].slice(0, 3) + '.</span></span><b>' + fmtKg(w.kg) + ' kg</b>' +
      '<span class="d">' + (before ? fmtDiff(w.kg - before.kg) : '') + '</span>' +
      '<button type="button" class="btn ghost" data-action="weight-del" data-arm-label="Na pewno?" data-id="' + esc(w.id) + '" aria-label="Usuń pomiar z ' + esc(longDate(w.date)) + '">Usuń</button></div>';
  });
  $('measure-content').innerHTML = h + '</div>';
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
  if (r && !r.err) flash((r.changed ? 'Nowy cel kalorii: ' : 'Cel kalorii bez zmian: ') + fmt(r.kcal) + ' kcal (' + WHY_L[r.meta.why] + ')' + (r.meta.low ? '. Mało danych, cel orientacyjny.' : '.'));
}

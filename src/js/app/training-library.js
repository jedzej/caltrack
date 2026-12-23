/* Exercise library + analysis */
function renderExLib() {
  ui.lib = ui.lib || { q: '', group: '', equip: '' };
  $('exlib-filters').innerHTML = filterHTML(ui.lib, 'xl-filter');
  $('exlib-list').innerHTML = exListHTML(ui.lib, { action: 'ex-info', lib: true });
}
function lineChart(pts, unit, aria, minSpan = 1) {   // pts: [{ k: dateKey, v, best, tip? }] chronological; tip replaces the value in the tooltip
  const W = 600, H = 190, padL = 44, padR = 12, padT = 14, padB = 26;
  const vals = pts.map(p => p.v), mx = Math.max(...vals), mn = Math.min(...vals);
  const step = niceStep(Math.max(mx - mn, mx * 0.2, minSpan) * 1.6), lo = Math.max(0, Math.floor((mn - step / 2) / step) * step), top = Math.ceil((mx + step / 4) / step) * step;
  const x = i => pts.length === 1 ? (padL + W - padR) / 2 : padL + (W - padL - padR) * i / (pts.length - 1);
  const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (top - lo || 1));
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '"><g class="grid">';
  for (let v = lo; v <= top + 1e-9; v += step) s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  s += '</g><g class="axis">';
  const dec = step % 1 ? (Math.abs(step * 10 - Math.round(step * 10)) < 1e-9 ? 1 : 2) : 0;
  for (let v = lo; v <= top + 1e-9; v += step) s += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v, dec) + '</text>';
  const every = Math.max(1, Math.ceil(pts.length / 6));
  pts.forEach((p, i) => { if ((pts.length - 1 - i) % every === 0) { const d = parseKey(p.k); s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '</text>'; } });
  s += '</g><path class="ln" d="' + pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join('') + '"/>';
  pts.forEach((p, i) => { if (pts.length > 20 && !p.best && !p.color && i !== pts.length - 1) return;   // dense series: line only, plus the best and the latest point
    s += '<circle class="dt' + (p.best ? ' best' : '') + (p.color ? ' band' : '') + '"' + (p.color ? ' style="--bc:' + p.color + '"' : '') + ' cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (p.best ? 5 : 3.5) + '"><title>' + tipDay(p.k) + ': ' + esc(p.tip || fmt(p.v, p.v % 1 ? 1 : 0) + ' ' + unit) + '</title></circle>'; });
  return s + '</svg>';
}
// Band level chart: one row per band (better band higher: assisted - "bez gumy" on top, then lightest first; resisted - heaviest on top),
// one column per session; a point for each band used in that session (its best set), in the band's colour with the reps above. No line.
// days: [dateKey] chronological; pts: [{ i: day index, band, reps, tip, best }]
function bandChart(days, pts, type, aria) {
  const key = b => BAND_L[b] ? b : '';
  const used = new Set(pts.map(p => key(p.band)));
  let levels = fitPref('bands').filter(k => BAND_L[k]);
  for (const k of used) if (k && !levels.includes(k)) levels.push(k);
  levels.sort((a, b) => bandRank(a) - bandRank(b));
  const idx = levels.map(k => used.has(k)).reduce((r, u, i) => u ? [Math.min(r[0], i), Math.max(r[1], i)] : r, [Infinity, -Infinity]);
  levels = idx[0] <= idx[1] ? levels.slice(idx[0], idx[1] + 1) : [];   // from the weakest to the strongest band used, with the ones between
  // rows top to bottom = best to worst: assisted - no band, then lightest -> heaviest; resisted - heaviest -> lightest, then no band
  if (type === 'bo') levels.reverse();
  if (used.has('')) levels = type === 'ba' ? [''].concat(levels) : levels.concat('');
  const W = 600, rowH = 30, padL = 112, padR = 16, padT = 22, padB = 28, H = padT + padB + rowH * Math.max(1, levels.length - 1);
  const x = i => days.length === 1 ? (padL + W - padR) / 2 : padL + (W - padL - padR) * i / (days.length - 1);
  const y = b => padT + rowH * levels.indexOf(key(b));
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '"><g class="grid">';
  levels.forEach(k => { s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(k) + '" y2="' + y(k) + '"/>'; });
  s += '</g><g class="axis">';
  levels.forEach(k => { const yy = y(k); s += (k ? '<circle cx="' + (padL - 98) + '" cy="' + yy + '" r="5" style="fill:' + BAND_C[k] + ';stroke:var(--muted);stroke-width:.8"/>' : '<circle cx="' + (padL - 98) + '" cy="' + yy + '" r="4.5" style="fill:none;stroke:var(--muted);stroke-dasharray:2 2"/>') +
    '<text x="' + (padL - 88) + '" y="' + (yy + 4) + '">' + esc(k ? BAND_L[k] : 'bez gumy') + '</text>'; });
  const every = Math.max(1, Math.ceil(days.length / 6));
  days.forEach((k, i) => { if ((days.length - 1 - i) % every === 0) { const d = parseKey(k); s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '</text>'; } });
  s += '</g>';
  const label = days.length <= 20;
  pts.forEach(p => { const cx = x(p.i).toFixed(1), cy = y(p.band);
    s += '<circle class="dt band' + (p.best ? ' best' : '') + '" style="--bc:' + (BAND_C[key(p.band)] || 'var(--card)') + '" cx="' + cx + '" cy="' + cy + '" r="' + (p.best ? 6 : 5) + '"><title>' + tipDay(days[p.i]) + ': ' + esc(p.tip) + '</title></circle>';
    if (label || p.best) s += '<text class="br" x="' + cx + '" y="' + (cy - 9) + '" text-anchor="middle">' + (p.reps || 0) + '</text>'; });
  return s + '</svg>';
}
function openExInfo(id) {
  const ex = exById(id), type = ex.type, sess = exerciseSessions(state, id, null);
  $('xi-eyebrow').textContent = exMeta(ex) + (ex.builtin ? '' : ' · własne');
  $('xi-title').textContent = ex.name;
  let h = '';
  if (!ex.builtin && !ex.missing) h += '<div><button type="button" class="btn sm ghost" data-action="cex-edit" data-ex="' + esc(id) + '">Edytuj ćwiczenie</button></div>';
  if (!sess.length) { $('xi-body').innerHTML = h + '<div class="empty">Brak zapisanych serii. Analiza pojawi się po pierwszym treningu z tym ćwiczeniem.</div>'; openDialog($('dlg-exinfo')); return; }
  const all = []; for (const s of sess) for (const x of s.sets) all.push({ s: x, date: s.date });
  const step = fitPref('step');
  const last = sess[0];
  // Body weight (that day's 7-day average): relative strength for lifts; pull-ups, dips (…) count the body in the load.
  const ws = liveWeights(), bwOf = k => bodyWeightAt(ws, k), share = bwShare(ex, all.map(a => a.s)), bw = share > 0 && ws.length > 0;
  const r1 = x => Math.round(x * 10) / 10;
  const bwBest = list => {   // [{ s, date }] -> the working set with the most reps worth at body weight alone, as { c, s, date }
    let b = null;
    for (const a of list) { if (a.s.type === 'w') continue; const c = bwSetCalc(a.s, bwOf(a.date), share); if (c && (!b || c.reps > b.c.reps)) b = { c, s: a.s, date: a.date }; }
    return b;
  };
  if (type === 'wr') {
    let best = null; for (const a of all) if (a.s.type !== 'w' && (!best || e1rm(a.s.kg, a.s.reps) > e1rm(best.s.kg, best.s.reps))) best = a;
    if (!best) best = all[0];
    const oneRm = e1rm(best.s.kg, best.s.reps);
    const heavy = all.reduce((m, a) => (a.s.kg || 0) > (m.s.kg || 0) || ((a.s.kg || 0) === (m.s.kg || 0) && (a.s.reps || 0) > (m.s.reps || 0)) ? a : m, all[0]);
    const vol = sess.reduce((m, s) => { const v = s.sets.reduce((t, x) => t + setVolume(x), 0); return v > m.v ? { v, date: s.date } : m; }, { v: 0, date: '' });
    const mostReps = all.reduce((m, a) => (a.s.reps || 0) > (m.s.reps || 0) ? a : m, all[0]);
    h += '<div class="xi-top"><span class="eyebrow">Najlepsza seria (top set)</span><span class="big">' + fmtW(best.s.kg) + '<small> kg</small> × ' + best.s.reps + '</span><span class="muted small">' + longDate(best.date) + ' · szacowany 1RM <b>' + fmtW(Math.round(oneRm * 10) / 10) + ' kg</b></span></div>';
    h += '<div class="xi-recs"><div><span>Szac. 1RM</span><b>' + fmtW(Math.round(oneRm * 10) / 10) + ' kg</b><small>wzór Epleya</small></div>' +
      '<div><span>Największy ciężar</span><b>' + fmtW(heavy.s.kg || 0) + ' kg</b><small>× ' + (heavy.s.reps || 0) + ' · ' + shortDate(heavy.date) + '</small></div>' +
      '<div><span>Najwięcej powtórzeń</span><b>' + (mostReps.s.reps || 0) + '</b><small>przy ' + fmtW(mostReps.s.kg || 0) + ' kg · ' + shortDate(mostReps.date) + '</small></div>' +
      '<div><span>Objętość w treningu</span><b>' + fmt(vol.v) + ' kg</b><small>' + (vol.date ? shortDate(vol.date) : '') + '</small></div></div>';
    h += '<div class="xi-sug"><b>Ostatnio (' + shortDate(last.date) + '):</b> ' + esc(last.sets.map(x => setText(x, type, id)).join(', ')) + '</div>';
    // Estimates from the best e1RM of the last 8 weeks (fallback: all time); compared with what you actually lifted for at least that many reps.
    const since = addDays(todayKey(), -56), recent = all.filter(a => a.date >= since && a.s.type !== 'w');
    const base = recent.length ? Math.max(...recent.map(a => e1rm(a.s.kg, a.s.reps))) : oneRm;
    h += '<div><h3 class="eyebrow" style="margin:0 0 6px">Szacowany ciężar na liczbę powtórzeń</h3><table class="xi-est"><thead><tr><th>Powt.</th><th>Szacunek</th><th>Twój rekord</th></tr></thead><tbody>' +
      [1, 2, 3, 5, 6, 8, 10, 12, 15].map(r => { const est = roundTo(weightForReps(base, r), step), act = all.filter(a => (a.s.reps || 0) >= r).reduce((m, a) => Math.max(m, a.s.kg || 0), 0); return '<tr' + (act && act >= est ? ' class="hit"' : '') + '><td>' + r + '</td><td><b>' + fmtW(est) + ' kg</b></td><td>' + (act ? fmtW(act) + ' kg' : '—') + '</td></tr>'; }).join('') +
      '</tbody></table><div class="muted small" style="margin-top:4px">Z najlepszej serii z ostatnich 8 tygodni' + (recent.length ? '' : ' (brak, więc z całej historii)') + ', zaokrąglone do ' + fmtW(step) + ' kg. Szacunki dla wielu powtórzeń (12+) są mniej dokładne. „Twój rekord” to największy ciężar, z którym udało się zrobić co najmniej tyle powtórzeń.</div></div>';
  } else if (isBand(type)) {
    const work = all.filter(a => a.s.type !== 'w'), list = work.length ? work : all;
    const best = list.reduce((m, a) => bandScore(a.s, type) > bandScore(m.s, type) ? a : m, list[0]);
    h += '<div class="xi-top"><span class="eyebrow">Najlepsza seria</span><span class="big">' + (BAND_L[best.s.band] ? bandDot(best.s.band) : '') + esc(setText(best.s, type, id)) + '</span><span class="muted small">' + longDate(best.date) + ' · ' + (type === 'ba' ? 'guma z asystą: im lżejsza, tym lepiej' : 'guma jako opór: im mocniejsza, tym lepiej') + '</span></div>';
    // the most reps on each band, lightest band first (assisted: no band on top, it is the goal)
    const by = new Map(); for (const a of list) { const k = BAND_L[a.s.band] ? a.s.band : ''; const o = by.get(k); if (!o || (a.s.reps || 0) > (o.s.reps || 0) || ((a.s.reps || 0) === (o.s.reps || 0) && a.date > o.date)) by.set(k, a); }
    const keys = [...by.keys()].sort((x, y) => (x ? bandRank(x) : type === 'ba' ? -1 : -2) - (y ? bandRank(y) : type === 'ba' ? -1 : -2));
    h += '<div><h3 class="eyebrow" style="margin:0 0 6px">Rekordy na każdej gumie</h3><table class="xi-est xi-bands"><thead><tr><th>Guma</th><th>Najwięcej powt.</th><th>Kiedy</th></tr></thead><tbody>' +
      keys.map(k => { const a = by.get(k); return '<tr><td>' + (k ? bandDot(k) + BAND_L[k] : 'bez gumy') + '</td><td><b>' + (a.s.reps || 0) + '</b></td><td>' + shortDate(a.date) + '</td></tr>'; }).join('') +
      '</tbody></table><div class="muted small" style="margin-top:4px">Kolejność gum (od najlżejszej) ustawisz w Ustawienia → Trening → Twoje gumy.</div></div>';
    h += '<div class="xi-sug"><b>Ostatnio (' + shortDate(last.date) + '):</b> ' + esc(last.sets.map(x => setText(x, type, id)).join(', ')) + '</div>';
  } else {
    const cp = profOf(id), val = type === 'r' ? a => a.s.reps || 0 : type === 't' ? a => a.s.sec || 0 : a => cAny(a.s);
    const best = all.reduce((m, a) => val(a) > val(m) ? a : m, all[0]);
    const unit = type === 'r' ? 'powt.' : type === 't' ? '' : 'km';
    h += type === 'c' ? '<div class="xi-top"><span class="eyebrow">' + (cp.dist === 'fl' ? 'Najwięcej pięter' : 'Najdłuższy dystans') + '</span><span class="big">' + esc(distText(cAmt(best.s, cp), cp) || durText(best.s.sec || 0)) + '</span><span class="muted small">' + esc([durText(best.s.sec || 0), cardioPace(best.s.sec, cAmt(best.s, cp), cp)].filter(Boolean).join(' · ')) + ' · ' + longDate(best.date) + '</span></div>'
      : '<div class="xi-top"><span class="eyebrow">Najlepsza seria</span><span class="big">' + esc(setText(best.s, type, id)) + '</span><span class="muted small">' + longDate(best.date) + '</span></div>';
    if (type === 'c') { const prof = cp, A = s => cAmt(s, prof) || 0, lt = all.reduce((m, a) => (a.s.sec || 0) > (m.s.sec || 0) ? a : m, all[0]), pace = all.filter(a => A(a.s) > 0 && a.s.sec > 0).reduce((m, a) => !m || a.s.sec / A(a.s) < m.s.sec / A(m.s) ? a : m, null);
      const tot = all.reduce((t, a) => t + A(a.s), 0), totS = all.reduce((t, a) => t + (a.s.sec || 0), 0);
      h += '<div class="xi-recs"><div><span>Najdłuższy czas</span><b>' + durText(lt.s.sec || 0) + '</b><small>' + shortDate(lt.date) + '</small></div><div><span>' + (prof.pace === 'kmh' ? 'Najwyższa prędkość' : 'Najlepsze tempo') + '</span><b>' + (pace ? cardioPace(pace.s.sec, A(pace.s), prof) : '—') + '</b><small>' + (pace ? shortDate(pace.date) : '') + '</small></div>' +
        '<div><span>' + (prof.dist === 'fl' ? 'Razem piętra' : 'Razem dystans') + '</span><b>' + (tot ? distText(tot, prof) : '—') + '</b><small>' + sess.length + ' ' + (sess.length === 1 ? 'trening' : [2, 3, 4].includes(sess.length % 10) && ![12, 13, 14].includes(sess.length % 100) ? 'treningi' : 'treningów') + '</small></div><div><span>Razem czas</span><b>' + durText(totS) + '</b><small>h:mm:ss</small></div></div>'; }
    if (type === 'r') {
      const hk = all.reduce((m, a) => (a.s.kg || 0) > (m.s.kg || 0) ? a : m, all[0]), b = bw && bwBest(all);
      let recs = b ? '<div><span>Szac. 1RM (ciało + kg)</span><b>' + fmtW(r1(b.c.e1rm)) + ' kg</b><small>' + fmt(b.c.ratio, 2) + '× masy ciała · ' + shortDate(b.date) + '</small></div><div><span>Bez obciążenia</span><b>' + fmt(b.c.reps, b.c.reps % 1 ? 1 : 0) + ' powt.</b><small>przeliczone · ' + shortDate(b.date) + '</small></div>' : '';
      if (hk.s.kg > 0) recs += '<div><span>Największe obciążenie</span><b>+' + fmtW(hk.s.kg) + ' kg</b><small>× ' + hk.s.reps + ' · ' + shortDate(hk.date) + '</small></div><div><span>Treningi</span><b>' + sess.length + '</b><small></small></div>';
      if (recs) h += '<div class="xi-recs">' + recs + '</div>';
    }
    void unit;
  }
  // Progress chart: best of each session, oldest -> newest (last 30 sessions)
  const metric = isBand(type) ? s => (bestSet(s.sets, type) || {}).reps || 0 : type === 'wr' ? s => Math.round(e1rm((bestSet(s.sets, type) || {}).kg, (bestSet(s.sets, type) || {}).reps) * 10) / 10 : type === 'r' ? s => (bestSet(s.sets, type) || {}).reps || 0 : type === 't' ? s => (bestSet(s.sets, type) || {}).sec || 0 : s => { const b = bestSet(s.sets, type) || {}, p = profOf(id), a = cAmt(b, p); return a > 0 ? (p.dist === 'm' ? Math.round(a * 1000) : a) : Math.round((b.sec || 0) / 60); };
  const pts = sess.slice(0, 30).reverse().map(s => ({ k: s.date, v: metric(s) }));
  if (isBand(type)) sess.slice(0, 30).reverse().forEach((s, i) => { const b = bestSet(s.sets, type) || {}; pts[i].color = BAND_C[b.band] || null; pts[i].score = bandScore(b, type); pts[i].tip = setText(b, type, id); });
  const chart = (title, sub, cp, unit, minSpan) => { const mxv = Math.max(...cp.map(p => p.v)); cp.forEach(p => { p.best = p.v === mxv; });
    return '<div class="macro-chart"><div class="mc-head"><b>' + title + '</b><span class="muted small">' + sub + '</span></div><div class="chart-wrap">' + lineChart(cp, unit, title + ': ' + ex.name, minSpan) + '</div></div>'; };
  const recent = sess.slice(0, 30).reverse();
  const bs = bw ? recent.map(s => ({ date: s.date, b: bwBest(s.sets.map(x => ({ s: x, date: s.date }))) })).filter(o => o.b) : [];
  if (bs.length >= 2) {   // bodyweight exercise: replaces "Najwięcej powtórzeń" (raw reps mix sets with and without extra kg)
    const how = o => setText(o.b.s, 'r', id) + ' przy ' + fmtKg(bwOf(o.date)) + ' kg masy ciała';
    h += chart('Powtórzenia bez obciążenia', 'najlepsza seria, dodatkowe kg przeliczone na powtórzenia', bs.map(o => ({ k: o.date, v: r1(o.b.c.reps), tip: fmt(o.b.c.reps, 1) + ' powt. · ' + how(o) })), 'powt.');
    h += chart('Szacowany 1RM: ciało + obciążenie', (share < 1 ? Math.round(share * 100) + '% masy ciała' : 'masa ciała') + ' + dodatkowe kg', bs.map(o => ({ k: o.date, v: r1(o.b.c.e1rm), tip: fmtW(r1(o.b.c.e1rm)) + ' kg · ' + fmt(o.b.c.ratio, 2) + '× masy ciała · ' + how(o) })), 'kg');
  } else if (isBand(type) && pts.length >= 2) {   // bands: per session, the best set on each band used (no line between sessions)
    const ss = sess.slice(0, 30).reverse(), bp = [];
    ss.forEach((s, i) => { const by = new Map(); for (const x of workSets(s.sets).length ? workSets(s.sets) : s.sets) { const k = BAND_L[x.band] ? x.band : '', o = by.get(k); if (!o || (x.reps || 0) > (o.reps || 0)) by.set(k, x); }
      for (const x of by.values()) bp.push({ i, band: x.band || '', reps: x.reps || 0, tip: setText(x, type, id), score: bandScore(x, type) }); });
    const mx = Math.max(...bp.map(p => p.score)); bp.forEach(p => { p.best = p.score === mx; });
    h += '<div class="macro-chart"><div class="mc-head"><b>Poziom gumy</b><span class="muted small">najlepsza seria na każdej gumie w treningu, liczba = powtórzenia</span></div><div class="chart-wrap">' + bandChart(ss.map(s => s.date), bp, type, 'Poziom gumy: ' + ex.name) + '</div></div>';
  } else if (pts.length >= 2) {
    const mxv = Math.max(...pts.map(p => p.score != null ? p.score : p.v)); pts.forEach(p => { p.best = (p.score != null ? p.score : p.v) === mxv; });
    const unit = type === 'wr' ? 'kg' : type === 'r' || isBand(type) ? 'powt.' : type === 't' ? 's' : sess.some(s => s.sets.some(x => cAmt(x, profOf(id)) > 0)) ? (profOf(id).dist === 'fl' ? 'piętra' : profOf(id).dist) : 'min';
    h += '<div class="macro-chart"><div class="mc-head"><b>' + (type === 'wr' ? 'Szacowany 1RM' : type === 'r' ? 'Najwięcej powtórzeń' : isBand(type) ? 'Powtórzenia i guma' : type === 't' ? 'Najdłuższy czas (s)' : unit === 'piętra' ? 'Piętra' : unit === 'min' ? 'Czas (min)' : 'Dystans (' + unit + ')') + '</b><span class="muted small">' + (type === 'c' ? 'z każdego treningu' : isBand(type) ? 'najlepsza seria, kolor punktu = guma' : 'najlepsza seria z każdego treningu') + '</span></div><div class="chart-wrap">' + lineChart(pts, unit, 'Postęp: ' + ex.name) + '</div></div>';
  }
  if (type === 'wr' && ws.length) {   // relative strength: e1RM ÷ that day's body weight
    const rel = recent.map(s => { const b = bestSet(s.sets, type) || {}, e = e1rm(b.kg, b.reps), m = bwOf(s.date); return { k: s.date, v: Math.round(e / m * 100) / 100, tip: fmt(e / m, 2) + '× masy ciała · 1RM ' + fmtW(r1(e)) + ' kg przy ' + fmtKg(m) + ' kg' }; }).filter(p => p.v > 0);
    if (rel.length >= 2) h += chart('Względem masy ciała', 'szacowany 1RM ÷ masa ciała', rel, '×', 0.2);
  }
  if ((type === 'wr' || share > 0) && !ws.length && pts.length >= 2) h += '<div class="muted small">Wykresy względem masy ciała pojawią się po dodaniu pomiaru wagi (Pomiar).</div>';
  h += '<div><h3 class="eyebrow" style="margin:0 0 4px">Historia (' + sess.length + ')</h3><div class="xi-sess">' + sess.slice(0, 40).map(s => {
    const b = bestSet(s.sets, type);
    return '<div class="ss"><span class="d">' + shortDate(s.date) + '</span><span>' + s.sets.map(x => (x.type === 'w' ? '<span class="muted">' : '') + (isBand(type) && BAND_L[x.band] ? bandDot(x.band) : '') + esc(setText(x, type, id)) + (x.type === 'w' ? '</span>' : '')).join(', ') + '</span><span class="b">' + (type === 'wr' && b ? fmtW(Math.round(e1rm(b.kg, b.reps))) + ' kg' : '') + '</span></div>';
  }).join('') + '</div></div>';
  $('xi-body').innerHTML = h;
  openDialog($('dlg-exinfo'));
  $('xi-body').scrollTop = 0;
}

/* Custom exercises */
function openCexDialog(x, name) {
  ui.cex = { id: x ? x.id : null };
  $('cx-title').textContent = x ? 'Edytuj ćwiczenie' : 'Nowe ćwiczenie';
  $('cx-name').value = x ? x.name : name || '';
  const g0 = x ? x.group : (ui.xp && ui.xp.group) || (ui.lib && ui.lib.group) || 'klatka', e0 = x ? x.equip : (ui.xp && ui.xp.equip) || (ui.lib && ui.lib.equip) || 'maszyna';
  $('cx-group').innerHTML = EX_GROUPS.map(([k, l]) => '<option value="' + k + '"' + (k === g0 ? ' selected' : '') + '>' + l + '</option>').join('');
  $('cx-equip').innerHTML = EX_EQUIP.map(([k, l]) => '<option value="' + k + '"' + (k === e0 ? ' selected' : '') + '>' + l + '</option>').join('');
  const t0 = x ? x.type : g0 === 'kardio' ? 'c' : e0 === 'masa' ? 'r' : e0 === 'guma' ? 'bo' : 'wr';
  $('cx-type').innerHTML = EX_TYPES.map(([k, l]) => '<option value="' + k + '"' + (k === t0 ? ' selected' : '') + '>' + l + '</option>').join('');
  const u0 = x && x.unit || 'km';
  $('cx-unit').innerHTML = Object.entries(CARDIO_UNITS).map(([k, u]) => '<option value="' + k + '"' + (k === u0 ? ' selected' : '') + '>' + u.label + '</option>').join('');
  $('cx-unit-f').hidden = t0 !== 'c';
  $('cx-delete').hidden = !x; $('cx-msg').textContent = '';
  openDialog($('dlg-cex'));
  if (!x) $('cx-name').focus();
}
function saveCex(ev) {
  ev.preventDefault();
  const name = $('cx-name').value.trim();
  if (!name) { $('cx-msg').textContent = 'Podaj nazwę.'; return; }
  const now = Date.now(), data = { name, group: $('cx-group').value, equip: $('cx-equip').value, type: $('cx-type').value, unit: $('cx-unit').value };
  let id = ui.cex && ui.cex.id;
  const cur = id && state.exercises.find(x => x.id === id);
  if (cur) Object.assign(cur, normExercise({ ...cur, ...data }), { updatedAt: now });
  else { id = 'x:' + uuid(); state.exercises.push(normExercise({ id, ...data, createdAt: now, updatedAt: now })); }
  closeDialog($('dlg-cex'));
  if (ui.xp && $('dlg-expick').open && !cur) { ui.xp.sel.push(id); ui.xp.q = ''; $('xp-search').value = ''; }
  commit(); renderPicker();
  if ($('dlg-exinfo').open) openExInfo(id);
}

// Leaving a past workout: back where it was opened from (the history dialog, Analizy) or to Trening.
function wkLeave() {
  const b = ui.wkBack; ui.wkBack = null; ui.wkBackDlg = false;
  if (activeWorkout() || !b) { ui.view = 'workout'; return; }
  if (b === 'analytics') { ui.view = 'analytics'; ui.anTab = 'treningi'; return; }
  ui.view = 'workout'; ui.wkBackDlg = true;   // the dialog opens again once Trening is drawn
}
/* Workout history */
// One workout in a list (tap opens it): day, name, sets / time / volume, the exercises done.
function wlRowHTML(w) {
  const d = parseKey(w.date), st = wStats(w);
  return '<button type="button" class="wl-row" data-action="wl-open" data-id="' + w.id + '"><span class="dd"><b>' + d.getDate() + '</b><small>' + ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][d.getDay()] + '</small></span>' +
    '<span class="nm">' + (w.endedAt ? '' : '<span class="tag">trwa</span>') + esc(w.name || 'Trening') + '</span>' +
    '<span class="st"><b>' + statsText(st) + '</b><br>' + (w.endedAt ? fmtDur(st.dur) : '') + (st.volume ? ' · ' + fmt(st.volume) + ' kg' : '') + '</span>' +
    '<span class="ex">' + esc(w.items.filter(i => i.sets.some(s => s.done)).map(i => exById(i.ex).name).join(', ') || 'bez serii') + '</span></button>';
}
function renderWlog() {
  const list = liveWorkouts(state).slice().sort(workoutOrder);
  if (!list.length) { $('wlog-content').innerHTML = '<div class="empty">Brak treningów. Zacznij w zakładce Trening.</div>'; return; }
  const mon = (() => { const d = parseKey(todayKey()); return addDays(todayKey(), -((d.getDay() + 6) % 7)); })();
  const wk = (from, to) => { const ws = list.filter(w => w.endedAt && w.date >= from && w.date <= to); return { n: ws.length, sets: ws.reduce((t, w) => t + wStats(w).sets, 0), vol: ws.reduce((t, w) => t + wStats(w).volume, 0) }; };
  const a = wk(mon, addDays(mon, 6)), b = wk(addDays(mon, -7), addDays(mon, -1));
  let h = '<div class="wl-week"><div><span>Treningi</span><b>' + a.n + '</b><small>tydz. temu ' + b.n + '</small></div><div><span>Serie</span><b>' + a.sets + '</b><small>tydz. temu ' + b.sets + '</small></div><div><span>Objętość</span><b>' + fmt(a.vol / 1000, a.vol >= 10000 ? 0 : 1) + ' t</b><small>tydz. temu ' + fmt(b.vol / 1000, b.vol >= 10000 ? 0 : 1) + ' t</small></div></div><div>';
  let m = '';
  for (const w of list) {
    const d = parseKey(w.date), mk = MON[d.getMonth()] + ' ' + d.getFullYear();
    if (mk !== m) { m = mk; h += '<div class="wl-month">' + ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'][d.getMonth()] + ' ' + d.getFullYear() + '</div>'; }
    h += wlRowHTML(w);
  }
  $('wlog-content').innerHTML = h + '</div>';
}
function renderFitSettings() {
  $('fs-rest').innerHTML = REST_OPTS.filter(o => o).map(o => '<option value="' + o + '"' + (fitPref('rest') === o ? ' selected' : '') + '>' + restLabel(o) + '</option>').join('');
  $('fs-step').value = String(fitPref('step'));
  $('fs-alert').value = fitPref('alert');
  const mine = fitPref('bands').filter(k => BAND_L[k]), btn = (a, k, label, txt, off) => '<button type="button" class="ico" data-action="' + a + '" data-b="' + k + '" aria-label="' + label + '"' + (off ? ' disabled' : '') + '>' + txt + '</button>';
  $('fs-bands').innerHTML = (mine.length ? '<ol class="band-list">' + mine.map((k, i) => '<li>' + bandDot(k) + '<span>' + BAND_L[k] + (mine.length > 1 && !i ? ' <small class="band-end">najsłabsza</small>' : mine.length > 1 && i === mine.length - 1 ? ' <small class="band-end">najmocniejsza</small>' : '') + '</span>' + btn('band-up', k, 'Lżejsza: ' + BAND_L[k], '↑', !i) + btn('band-down', k, 'Mocniejsza: ' + BAND_L[k], '↓', i === mine.length - 1) + btn('band-del', k, 'Usuń: ' + BAND_L[k], '×') + '</li>').join('') + '</ol>' : '<div class="muted small">Brak gum. Dodaj swoje kolory poniżej.</div>') +
    (allBands().some(b => !mine.includes(b[0])) ? '<div class="bands">' + allBands().filter(b => !mine.includes(b[0])).map(b => '<button type="button" data-action="band-add" data-b="' + b[0] + '">' + bandDot(b[0]) + '+ ' + esc(b[1]) + '</button>').join('') + '</div>' : '') +
    '<form class="band-new" id="band-new"><input type="color" id="bn-color" value="#e05297" aria-label="Kolor gumy"><input type="text" id="bn-name" maxlength="30" placeholder="Nazwa, np. różowa 15 kg" autocomplete="off" aria-label="Nazwa gumy"><button type="submit" class="btn sm">+ Własna guma</button></form>';
}

/* Training actions (called from the main click handler; returns true when handled) */
function fitAction(a, t) {
  switch (a) {
    case 'mode': {
      const m = ui.mode === 'fit' ? 'eat' : 'fit';   // a tap anywhere on the switch flips to the other mode
      ui.mode = m; prefSet('mode', m);
      // Ćwicz always opens Trening (the active workout if there is one), Jedz always the Dziennik
      if (m === 'fit') { ui.view = 'workout'; prefSet('view:fit', 'workout'); ui.wkId = null; ui.wkSummary = null; }
      else { ui.view = 'diary'; prefSet('view:eat', 'diary'); }
      render(); scrollTop(); return true;
    }
    case 'wk-empty': startWorkout({}); return true;
    case 'it-col': { const c = ui.wxCol = ui.wxCol || new Set(), id = t.dataset.item; if (c.has(id)) c.delete(id); else c.add(id); render(); return true; }
    case 'wk-live':   // the bar under the header: back to the workout from anywhere
      for (const d of document.querySelectorAll('dialog[open]')) closeDialog(d);
      ui.mode = 'fit'; prefSet('mode', 'fit'); ui.view = 'workout'; prefSet('view:fit', 'workout'); ui.wkId = null; ui.wkSummary = null; render(); scrollTop(); return true;
    case 'wk-add-ex': openPicker('workout'); return true;
    case 'plan-start': startPlan(t.dataset.plan); return true;
    case 'xp-filter': { const k = t.dataset.k; ui.xp[k] = ui.xp[k] === t.dataset.v ? '' : t.dataset.v; if (k === 'group' && ui.xp.equip && !exList().some(x => x.group === ui.xp.group && x.equip === ui.xp.equip) && ui.xp.group) ui.xp.equip = ''; renderPicker(); return true; }
    case 'xl-filter': { const k = t.dataset.k; ui.lib[k] = ui.lib[k] === t.dataset.v ? '' : t.dataset.v; if (k === 'group' && ui.lib.equip && ui.lib.group && !exList().some(x => x.group === ui.lib.group && x.equip === ui.lib.equip)) ui.lib.equip = ''; renderExLib(); return true; }
    case 'xp-toggle': { const s = ui.xp.sel, id = t.dataset.ex, i = s.indexOf(id); if (i >= 0) s.splice(i, 1); else s.push(id); const sc = $('xp-list').scrollTop; renderPicker(); $('xp-list').scrollTop = sc; return true; }
    case 'xp-ok': confirmPicker(); return true;
    case 'ex-info': openExInfo(t.dataset.ex); return true;
    case 'cex-new': openCexDialog(null, ui.xp && $('dlg-expick').open ? $('xp-search').value.trim() : $('xl-search').value.trim()); return true;
    case 'cex-edit': { const x = state.exercises.find(e => e.id === t.dataset.ex); if (x) openCexDialog(x); return true; }
    case 'cex-delete': if (armed(t)) { const x = state.exercises.find(e => e.id === ui.cex.id); if (x) { x.deleted = true; x.updatedAt = Date.now(); } closeDialog($('dlg-cex')); closeDialog($('dlg-exinfo')); commit(); flash('Usunięto ćwiczenie. Zapisane serie zostają w historii.'); } return true;
    case 'set-tick': tickSet(t.dataset.item, +t.dataset.si); return true;
    case 'set-open': openSetDialog(t.dataset.item, +t.dataset.si, t.dataset.f); return true;
    case 'set-type': openSetMenu(t.dataset.item, +t.dataset.si); return true;
    case 'st-type': { const m = ui.stMenu, f = m && findItem(m.itemId), st = f && f.it.sets[m.si]; if (st) { st.type = t.dataset.t; touchW(f.w); } closeDialog($('dlg-stype')); ui.stMenu = null; commit(); return true; }
    case 'st-delete': { const m = ui.stMenu; closeDialog($('dlg-stype')); ui.stMenu = null; if (m) deleteSet(m.itemId, m.si); return true; }
    case 'set-del': deleteSet(t.dataset.item, +t.dataset.si); return true;
    case 'set-prev': { const f = findItem(t.dataset.item); if (!f) return true; const p = prevSession(f.w, f.it.ex), si = +t.dataset.si, ps = p && p.sets[si]; if (!ps) return true; Object.assign(f.it.sets[si], { kg: ps.kg, reps: ps.reps, sec: ps.sec, km: ps.km, fl: ps.fl, band: ps.band || null }); touchW(f.w, f.it); commit(); return true; }
    case 'set-add': {   // a working set at the end; a warm-up after the last warm-up (else first)
      const f = findItem(t.dataset.item); if (!f) return true; const sets = f.it.sets;
      if (t.dataset.t === 'w') { let at = 0; sets.forEach((x, j) => { if (x.type === 'w') at = j + 1; }); sets.splice(at, 0, normSet({ type: 'w' })); }
      else sets.push(normSet({ type: 'n' }));
      touchW(f.w, f.it); commit(); return true;
    }
    case 'set-delete': { const ed = ui.setEd, f = ed && findItem(ed.itemId); if (f) { f.it.sets.splice(ed.si, 1); touchW(f.w); } closeDialog($('dlg-set')); ui.setEd = null; commit(); return true; }
    case 'set-save': saveSetDialog(false); return true;
    case 'ds-type': ui.setEd.type = t.dataset.t; renderSetType(); return true;
    case 'set-band': openBandPick(t.dataset.item, +t.dataset.si); return true;
    case 'bp-pick': { const p = ui.bandPick, f = p && findItem(p.itemId), s = f && f.it.sets[p.si]; closeDialog($('dlg-band')); ui.bandPick = null; if (!s) return true; s.band = t.dataset.b || null; touchW(f.w, f.it); commit(); return true; }
    case 'ds-band': { ui.setEd.band = t.dataset.b || null; const f = findItem(ui.setEd.itemId); if (f) renderDsBands(exById(f.it.ex).type); return true; }
    case 'band-up': case 'band-down': case 'band-del': case 'band-add': {   // Ustawienia → Trening → Twoje gumy
      const l = fitPref('bands'), k = t.dataset.b, i = l.indexOf(k);
      if (a === 'band-add') { if (i < 0) l.push(k); }
      else if (a === 'band-del') { if (i >= 0) l.splice(i, 1); }
      else { const j = i + (a === 'band-up' ? -1 : 1); if (i >= 0 && j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; }
      prefSet('fit:bands', l.join(',')); setBandOrder(l); renderFitSettings(); return true;
    }
    case 'stp': { const el = $(t.dataset.f); const v = numOrNull(el.value) || 0, d = +t.dataset.d; const n = Math.max(0, Math.round((v + d) * 100) / 100); el.value = String(n).replace('.', ','); updateDsPace(); return true; }
    case 'stp-set': $(t.dataset.f).value = String(t.dataset.v).replace('.', ','); if (t.dataset.f === 'ds-min' && $('ds-s') && !$('ds-s').value) $('ds-s').value = '00'; updateDsPace(); return true;
    case 'it-up': { const w = curWorkout(), i = w.items.findIndex(x => x.id === t.dataset.item); if (i > 0) { w.items.splice(i - 1, 0, w.items.splice(i, 1)[0]); touchW(w); commit(); } return true; }
    case 'it-del': if (armed(t)) { const w = curWorkout(), i = w.items.findIndex(x => x.id === t.dataset.item); if (i >= 0) { w.items.splice(i, 1); touchW(w); commit(); } } return true;
    case 'wk-finish': {
      const w = curWorkout(); if (!w) return true;
      const st = wStats(w), undone = undoneSets(w);
      if (!(st.sets + st.cardio) && !undone.some(x => x.sets.some(s => s.ok))) { if (armed(t)) { w.deleted = true; touchW(w); Rest.stop(); commit(); flash('Usunięto pusty trening.'); } return true; }
      if (undone.length) openFinish(w); else finishWorkout(w, false);
      return true;
    }
    case 'wf-confirm': case 'wf-drop': { closeDialog($('dlg-wkfin')); const w = curWorkout(); if (w && !w.endedAt) finishWorkout(w, a === 'wf-confirm'); return true; }
    case 'wsum-plan': { closeDialog($('dlg-wksum')); const w = ui.wkSummary && liveWorkouts(state).find(x => x.id === ui.wkSummary.id); ui.wkId = null; ui.wkSummary = null; ui.wkBack = null; ui.wkBackDlg = false; if (w) workoutToPlan(w); return true; }   // the plan editor, filled from this workout
    case 'wsum-ok': closeDialog($('dlg-wksum')); if (!(ui.wkSummary && ui.wkSummary.diff)) { ui.wkId = null; ui.wkSummary = null; wkLeave(); render(); scrollTop(); } return true;   // a plan difference still waits on the workout screen
    case 'wk-discard': if (armed(t)) { const w = curWorkout(); if (w) { w.deleted = true; touchW(w); } Rest.stop(); ui.wkId = null; commit(); flash('Trening usunięty.'); } return true;
    case 'wk-delete': if (armed(t)) { const w = curWorkout(); if (w) { w.deleted = true; touchW(w); } ui.wkId = null; wkLeave(); commit(); flash('Trening usunięty.'); if (ui.wkBackDlg) { ui.wkBackDlg = false; renderWlog(); openDialog($('dlg-wlog')); } } return true;
    case 'wk-back': ui.wkId = null; ui.wkSummary = null; wkLeave(); render(); scrollTop(); if (ui.view === 'workout' && ui.wkBackDlg) { ui.wkBackDlg = false; renderWlog(); openDialog($('dlg-wlog')); } return true;
    case 'wk-repeat': { const src = liveWorkouts(state).find(w => w.id === t.dataset.id); if (src) startWorkout({ name: src.name, planId: src.planId, dayId: src.dayId, items: src.items.map(it => newItem(it.ex, it.target ? { ...it.target, optional: it.optional } : null, it.rest)) }); return true; }
    case 'wk-to-plan': { const w = liveWorkouts(state).find(x => x.id === t.dataset.id); if (w) workoutToPlan(w); return true; }
    case 'wl-open': {   // a workout from the history dialog (back returns to it) or from Analizy (back returns there)
      const inLog = !!t.closest('#dlg-wlog'); if (inLog) closeDialog($('dlg-wlog'));
      ui.wkBack = inLog ? 'wlog' : ui.view === 'analytics' ? 'analytics' : null;
      ui.wkId = t.dataset.id; ui.wkSummary = null; ui.view = 'workout'; render(); scrollTop(); return true;
    }
    case 'wlog-open': renderWlog(); openDialog($('dlg-wlog')); $('wlog-content').scrollTop = 0; return true;
    case 'rest-add': Rest.add(+t.dataset.s); return true;
    case 'rest-skip': Rest.stop(); return true;
    case 'rest-test': Rest.unlock(); Rest.alert(); if (fitPref('alert') === 'none') flash('Sygnał jest wyłączony (Koniec przerwy: Bez sygnału).'); return true;
    case 'plan-new': openPlanEditor(null); return true;
    case 'plan-edit': { const p = livePlans().find(x => x.id === t.dataset.plan); if (p) openPlanEditor(p); return true; }
    case 'plan-dup': { const p = livePlans().find(x => x.id === t.dataset.plan); if (p) { const now = Date.now(); state.plans.push(normPlan({ ...JSON.parse(JSON.stringify(p)), id: uuid(), name: p.name + ' (kopia)', createdAt: now, updatedAt: now })); commit(); flash('Utworzono kopię planu.'); } return true; }
    case 'plan-share': sharePlan(t.dataset.plan); return true;
    case 'plan-view': viewPlan(t.dataset.plan); return true;
    case 'lw-view': viewLastWeek(t.dataset.id); return true;
    case 'pv-open': closeDialog($('dlg-pview')); ui.wkId = t.dataset.id; ui.wkSummary = null; ui.view = 'workout'; render(); scrollTop(); return true;
    case 'pv-repeat': closeDialog($('dlg-pview')); return fitAction('wk-repeat', t);
    case 'pv-start': closeDialog($('dlg-pview')); startPlan(t.dataset.plan); return true;
    case 'pv-join': { const d = ui.joinPending; ui.joinPending = null; closeDialog($('dlg-pview')); if (d) joinWorkout(d); return true; }
    case 'fit-scan': openFitScan(t.dataset.for); return true;
    case 'wk-share': shareWorkout(); return true;
    case 'plan-apply': applyWorkoutToPlan(false); return true;
    case 'plan-fork': applyWorkoutToPlan(true); return true;
    case 'plan-keep': if (ui.wkSummary) ui.wkSummary.diff = null; render(); return true;
    case 'plan-cancel': ui.planDraft = null; renderPlans(); scrollTop(); return true;
    case 'plan-save': savePlanDraft(); return true;
    case 'plan-delete': if (armed(t)) { const p = state.plans.find(x => x.id === ui.planDraft.id); if (p) { p.deleted = true; p.updatedAt = Date.now(); } ui.planDraft = null; commit(); flash('Usunięto plan.'); } return true;
    case 'pe-ex-add': openPicker('plan'); return true;
    case 'pe-up': { const its = ui.planDraft.items, i = +t.dataset.i; its.splice(i - 1, 0, its.splice(i, 1)[0]); renderPlanEditor(); return true; }
    case 'pe-del': if (armed(t)) { ui.planDraft.items.splice(+t.dataset.i, 1); renderPlanEditor(); } return true;
    case 'export-wcsv': download('caltrack-treningi-' + todayKey() + '.csv', workoutsCSV(state, id => exById(id).name), 'text/csv;charset=utf-8'); return true;
  }
  return false;
}
document.addEventListener('input', ev => {
  const el = ev.target, ds = el.dataset || {};
  if (ds.wk === 'name') { const w = curWorkout(); if (w) { w.name = el.value; touchW(w); quietSave(); } }
  else if (ds.setF) setFieldInput(el);
  else if (ds.pd && ui.planDraft) {
    const d = ui.planDraft;
    if (ds.pd === 'name') d.name = el.value;
    else if (ds.pd === 'sets' || ds.pd === 'reps' || ds.pd === 'kg') d.items[+ds.i][ds.pd] = el.value;
  }
  else if (ds.pi && ui.planImport) { const it = ui.planImport.items[+ds.i]; if (ds.pi === 'sets') it.sets = el.value; else it.kg = numOrNull(el.value); }
});
document.addEventListener('change', ev => {
  const el = ev.target, ds = el.dataset || {};
  if (ds.wk === 'rest') { const f = findItem(ds.item); if (f) { f.it.rest = +el.value; touchW(f.w); quietSave(); } }
  else if (ds.wk === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) { const w = curWorkout(); if (w) { w.date = el.value; touchW(w); commit(); } }
  else if (ds.pd === 'rest' && ui.planDraft) ui.planDraft.items[+ds.i].rest = el.value === '' ? null : +el.value;
  else if (ds.pd === 'optional' && ui.planDraft) { ui.planDraft.items[+ds.i].optional = el.checked; el.closest('.pe-item').classList.toggle('is-opt', el.checked); }
  else if (ds.fitpref) prefSet('fit:' + ds.fitpref, el.value);
});
$('xp-search').addEventListener('input', () => { if (ui.xp) { ui.xp.q = $('xp-search').value; renderPicker(); $('xp-list').scrollTop = 0; } });
$('xl-search').addEventListener('input', () => { ui.lib = ui.lib || { q: '', group: '', equip: '' }; ui.lib.q = $('xl-search').value; renderExLib(); });
// iOS suspends audio when the app goes to the background: any tap while a rest runs resumes it, so the bell can play.
document.addEventListener('pointerdown', () => { if (Rest.endAt) Rest.unlock(); }, { passive: true });
$('ds-fields').addEventListener('input', updateDsPace);
$('set-form').addEventListener('submit', ev => { ev.preventDefault(); saveSetDialog(true); });
$('cex-form').addEventListener('submit', saveCex);
$('pi-form').addEventListener('submit', savePlanImport);
$('dlg-expick').addEventListener('close', () => { if (ui.xp && !$('dlg-cex').open) ui.xp = null; });
setInterval(() => {   // live workout clock
  const el = $('wk-elapsed'), w = ui.view === 'workout' && !ui.wkId ? activeWorkout() : null;
  if (!el || !w) return;
  el.textContent = clockText(Date.now() - w.startedAt);
}, 1000);


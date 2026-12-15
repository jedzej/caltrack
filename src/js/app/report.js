/* ---------- Analizy → Raport: a PDF for a dietitian, trainer or doctor ----------
   A4 pages drawn on a canvas (1240 × 1754 px, ~150 dpi) and kept as JPEGs, like "Udostępnij jako PDF" (no font to embed), with
   the period's data (trimExport, the JSON export format) in the << /Type /CalTrack >> stream: { caltrack: 'raport', v, from, to,
   created, data }. "Otwórz plik do podglądu" opens it in someone else's CalTrack. Facts only: numbers, tables, charts. */
const REP_SECTIONS = [['przeglad', 'Podsumowanie', true], ['zywienie', 'Żywienie', true], ['bilans', 'Bilans i waga', false], ['nawyki', 'Nawyki', true],
  ['treningi', 'Treningi', false], ['dziennik', 'Dziennik żywienia', true]];   // [key, label, uses kcal]
const REP = { W: 1240, H: 1754, P: 80, TOP: 70, FOOT: 70 };
const RC = { bg: '#ffffff', ink: '#15181a', muted: '#5a625d', hair: '#d9ddd8', soft: '#f1f3f0', accent: '#0a6b4d', accentSoft: '#e3f1ea',
  ok: '#1d7a44', over: '#b02a20', under: '#2367c4', needs: '#8a4fd6', grey: '#c3c9c3' };
function repSections() {
  let saved = null; try { saved = JSON.parse(prefGet('report:sections') || 'null'); } catch (e) { }
  const o = {}; for (const [k] of REP_SECTIONS) o[k] = !saved || saved[k] !== false;
  return o;
}
const repWithData = () => prefGet('report:data') !== 'no';   // the period's data inside the PDF (for "Otwórz plik do podglądu"), on unless turned off
const repKcalHidden = () => blind() && !ui.historyReveal;

/* The numbers, from the same functions the Analizy tabs use */
function reportData(from, to) {
  const days = [], im = intakeByDay(), ws = liveWeights(), gl = liveGoals(state), by = new Map();
  for (const e of state.entries) if (!e.deleted && !e.planned && e.date >= from && e.date <= to) (by.get(e.date) || by.set(e.date, []).get(e.date)).push(e);
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const list = by.get(k) || [], t = sumEntries(list), g = goalAt(state, k, gl);
    days.push({ k, list, ...t, n: list.length, counted: list.length > 0 && dayDone(k), goal: g && g.kcal > 0 ? g : null });
  }
  const counted = days.filter(d => d.counted), avg = (a, f) => a.length ? a.reduce((t, x) => t + f(x), 0) / a.length : null;
  const wIn = ws.filter(w => w.date >= from && w.date <= to);
  const wAvg = (a, b) => { const l = ws.filter(w => w.date >= a && w.date <= b); return l.length ? avg(l, w => w.kg) : null; };
  const wStart = wAvg(from, addDays(from, 6)), wEnd = wAvg(addDays(to, -6), to), wMean = wIn.length ? avg(wIn, w => w.kg) : null;
  const ext = key => { if (!counted.length) return null; let lo = counted[0], hi = counted[0]; for (const d of counted) { if (d[key] < lo[key]) lo = d; if (d[key] > hi[key]) hi = d; } return { avg: avg(counted, d => d[key]), min: lo[key], minK: lo.k, max: hi[key], maxK: hi.k }; };
  const withGoal = counted.filter(d => d.goal);
  const workouts = liveWorkouts(state).filter(w => w.date >= from && w.date <= to).sort((a, b) => -workoutOrder(a, b));
  return { from, to, days, counted, ws, wIn, wStart, wEnd, wMean, im, gl, workouts,
    stat: { kcal: ext('kcal'), p: ext('p'), f: ext('f'), c: ext('c') },
    goalAvg: withGoal.length ? { kcal: avg(withGoal, d => d.goal.kcal), p: avg(withGoal, d => d.goal.p), f: avg(withGoal, d => d.goal.f), c: avg(withGoal, d => d.goal.c), n: withGoal.length } : null };
}

/* Page layout: a cursor going down the page; two passes (the first only measures, to know the page count for "n/N") */
function repLayout(draw, meta) {
  const c = repLayout.canvas || (repLayout.canvas = document.createElement('canvas'));
  c.width = REP.W; c.height = REP.H;
  const ctx = c.getContext('2d'), R = { draw, ctx, page: 0, y: 0, jpegs: [], total: meta.total || 0, meta };
  R.font = (w, px, d) => { ctx.font = cardFont(w, px, d); };
  R.bottom = REP.H - REP.FOOT - 10;
  R.x0 = REP.P; R.wd = REP.W - 2 * REP.P;
  R.text = (t, x, y, color, align) => { if (!draw) return; ctx.fillStyle = color || RC.ink; ctx.textAlign = align || 'left'; ctx.fillText(t, x, y); ctx.textAlign = 'left'; };
  R.rect = (x, y, w, h, color) => { if (draw) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); } };
  R.line = (x1, y1, x2, y2, color, lw, dash) => { if (!draw) return; ctx.strokeStyle = color; ctx.lineWidth = lw || 1; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); };
  R.finish = () => {
    if (!R.page) return;
    R.font('400', 18);
    R.line(REP.P, REP.H - REP.FOOT, REP.W - REP.P, REP.H - REP.FOOT, RC.hair);
    R.text('CalTrack · raport ' + meta.period, REP.P, REP.H - REP.FOOT + 34, RC.muted);
    R.text('strona ' + R.page + (R.total ? ' z ' + R.total : ''), REP.W - REP.P, REP.H - REP.FOOT + 34, RC.muted, 'right');
    if (draw) R.jpegs.push(canvasJpeg(c));   // toBlob copies the bitmap now, so the canvas can be drawn over at once
  };
  R.newPage = () => {
    R.finish(); R.page++;
    R.rect(0, 0, REP.W, REP.H, RC.bg); R.rect(0, 0, REP.W, 12, RC.accent);
    R.y = REP.TOP;
    if (R.page > 1) { R.font('800', 18, true); if (draw) ctx.letterSpacing = '3px'; R.text('CALTRACK', REP.P, R.y - 22, RC.accent); if (draw) ctx.letterSpacing = '0px'; R.y += 10; }
    if (R.onPage) R.onPage();
  };
  R.need = h => { if (R.y + h > R.bottom) { R.newPage(); return true; } return false; };
  R.heading = (t, sub) => {
    R.onPage = null;
    if (R.y > REP.TOP + 40) R.need(300); else R.need(80);
    R.y += R.y > REP.TOP + 40 ? 74 : 40; R.rect(REP.P, R.y - 34, 8, 40, RC.accent);
    R.font('900', 40, true); R.text(t.toUpperCase(), REP.P + 22, R.y);
    if (sub) { R.font('400', 20); R.text(sub, REP.W - REP.P, R.y, RC.muted, 'right'); }
    R.y += 26;
  };
  R.sub = (t, keep) => { R.need(110 + (keep || 0)); R.y += 46; R.font('700', 24); R.text(t, REP.P, R.y); R.y += 16; };   // keep: px that must follow on the same page
  R.para = (t, color, px) => {
    R.font('400', px || 20); const lh = Math.round((px || 20) * 1.4);
    for (const l of wrapLines(ctx, t, R.wd, 20)) { if (R.need(lh)) R.font('400', px || 20); R.y += lh - 6; R.text(l, REP.P, R.y, color || RC.muted); R.y += 6; }
    R.y += 4;
  };
  R.empty = t => R.para(t || 'Brak danych w tym okresie.');
  R.steps = list => {   // numbered steps: a green disc with the number, the text wrapped beside it
    list.forEach((t, i) => {
      R.font('400', 21); const lines = wrapLines(ctx, t, R.wd - 70, 6), h = Math.max(48, lines.length * 30 + 12);
      R.need(h + 8);
      if (draw) { ctx.fillStyle = RC.accent; ctx.beginPath(); ctx.arc(REP.P + 20, R.y + 22, 20, 0, 7); ctx.fill(); }
      R.font('800', 22, true); R.text(String(i + 1), REP.P + 20, R.y + 30, '#ffffff', 'center');
      R.font('400', 21); lines.forEach((l, k) => R.text(l, REP.P + 60, R.y + 29 + k * 30, RC.ink));
      R.y += h + 8;
    });
  };
  // tiles: [{ l, v, unit, lines: [] }] in rows of `per`
  R.tiles = (list, per) => {
    per = per || list.length; const gap = 16, tw = (R.wd - gap * (per - 1)) / per;
    for (let i = 0; i < list.length; i += per) {
      const row = list.slice(i, i + per), th = 108 + Math.max(0, ...row.map(t => (t.lines || []).length)) * 26;
      R.need(th + gap);
      row.forEach((t, j) => {
        const x = REP.P + j * (tw + gap), y = R.y;
        R.rect(x, y, tw, th, RC.soft); R.rect(x, y, 5, th, RC.accent);
        R.font('600', 17); if (draw) ctx.letterSpacing = '1.5px'; R.text(fitLine(ctx, t.l.toUpperCase(), tw - 34), x + 20, y + 32, RC.muted); if (draw) ctx.letterSpacing = '0px';
        R.font('900', 46, true); const vw = ctx.measureText(t.v).width; R.text(t.v, x + 20, y + 82);
        if (t.unit) { R.font('600', 20); R.text(t.unit, x + 26 + vw, y + 82, RC.muted); }
        R.font('400', 17); (t.lines || []).forEach((l, k) => R.text(fitLine(ctx, l, tw - 34), x + 20, y + 112 + k * 26, RC.ink));
      });
      R.y += th + gap;
    }
  };
  // table: cols [{ l, w (share), a: 'r' }], rows: arrays of cells, or { cells, bold, band: color, group: text, sumCells }
  R.table = (cols, rows, opt) => {
    opt = opt || {};
    const rh = opt.rh || 38, fs = opt.fs || 19, tot = cols.reduce((t, c) => t + c.w, 0), xs = []; let x = REP.P;
    for (const cl of cols) { xs.push(x); x += cl.w / tot * R.wd; }
    const cw = i => cols[i].w / tot * R.wd;
    const head = () => {
      R.font('700', 16); if (draw) ctx.letterSpacing = '1px';
      cols.forEach((cl, i) => R.text(cl.l.toUpperCase(), cl.a === 'r' ? xs[i] + cw(i) - 8 : xs[i] + 8, R.y + 24, RC.muted, cl.a === 'r' ? 'right' : 'left'));
      if (draw) ctx.letterSpacing = '0px';
      R.line(REP.P, R.y + 36, REP.W - REP.P, R.y + 36, RC.ink, 1.5); R.y += 40;
    };
    R.need(rh * Math.min(3, rows.length + 1) + 40); head();
    R.onPage = head;
    rows.forEach((r, ri) => {
      const o = Array.isArray(r) ? { cells: r } : r;
      if (o.keep) R.need(rh * o.keep);
      R.need(rh);
      if (o.group != null) {
        R.rect(REP.P, R.y + 2, R.wd, rh - 4, o.band || RC.accentSoft);
        R.font('700', fs); R.text(fitLine(ctx, o.group, R.wd - 16 - (o.right ? ctx.measureText(o.right).width + 30 : 0)), REP.P + 8, R.y + rh / 2 + fs * 0.36);
        if (o.right) { R.font('600', fs - 1); R.text(o.right, REP.W - REP.P - 8, R.y + rh / 2 + fs * 0.36, RC.ink, 'right'); }
        R.y += rh; return;
      }
      if (o.band) R.rect(REP.P, R.y + 2, R.wd, rh - 4, o.band);
      else if (opt.zebra && ri % 2) R.rect(REP.P, R.y + 2, R.wd, rh - 4, RC.soft);
      o.cells.forEach((v, i) => {
        if (v == null || v === '') return;
        const right = cols[i].a === 'r', isObj = typeof v === 'object';
        R.font(o.bold ? '700' : '400', fs);
        let t = isObj ? v.t : String(v);
        const sub = isObj && v.s ? '  ' + v.s : '', max = cw(i) - 16;
        t = fitLine(ctx, t, max);
        const tx = right ? xs[i] + cw(i) - 8 : xs[i] + 8, ty = R.y + rh / 2 + fs * 0.36;
        R.text(t, tx, ty, isObj && v.c ? v.c : RC.ink, right ? 'right' : 'left');
        if (sub && !right) { const w = ctx.measureText(t).width; R.font('400', fs - 3); R.text(fitLine(ctx, sub, max - w), tx + w, ty, RC.muted); }
      });
      if (!o.band) R.line(REP.P, R.y + rh, REP.W - REP.P, R.y + rh, RC.hair);
      R.y += rh;
    });
    R.onPage = null; R.y += 14;
  };
  R.box = (h, fn, pad) => { pad = pad == null ? 30 : pad; R.need(h + pad + 10); R.y += pad; if (draw) fn(ctx, REP.P, R.y, R.wd, h); R.y += h + 14; };   // pad: room above (the y axis unit)
  R.legend = items => {   // [[color, label, kind: 'bar' | 'line' | 'dash']]
    R.need(34); R.font('400', 17); let x = REP.P;
    for (const [col, l, kind] of items) {
      if (kind === 'line' || kind === 'dash') R.line(x, R.y + 16, x + 28, R.y + 16, col, 3, kind === 'dash' ? [7, 5] : null); else R.rect(x, R.y + 7, 18, 18, col);
      x += (kind === 'bar' || !kind ? 26 : 36); R.text(l, x, R.y + 22, RC.muted); x += ctx.measureText(l).width + 30;
    }
    R.y += 36;
  };
  return R;
}

/* Charts (drawn straight on the canvas: the app's SVG charts take their look from CSS) */
const repStep = span => { const r = span / 5, p = 10 ** Math.floor(Math.log10(r || 1)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
// frame: y axis with ticks, x date labels; returns { X(i), Y(v) }
function repFrame(ctx, x, y, w, h, lo, hi, keys, unit) {
  const step = repStep(hi - lo), a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, L = 70, B = 34;
  const pw = w - L, ph = h - B, Y = v => y + ph - (v - a) / ((b - a) || 1) * ph, n = keys.length, X = i => x + L + (n > 1 ? i / (n - 1) : 0.5) * pw;
  ctx.font = cardFont('400', 15); ctx.textAlign = 'right';
  for (let v = a; v <= b + step / 2; v += step) { ctx.strokeStyle = RC.hair; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + L, Y(v)); ctx.lineTo(x + w, Y(v)); ctx.stroke(); ctx.fillStyle = RC.muted; ctx.fillText(fmt(v, step < 1 ? 1 : 0), x + L - 10, Y(v) + 5); }
  if (unit) { ctx.textAlign = 'left'; ctx.fillText(unit, x, y - 8); }
  ctx.textAlign = 'center';
  const every = Math.max(1, Math.ceil(n / 10));
  for (let i = 0; i < n; i += every) ctx.fillText(dm2(keys[i]), X(i), y + h - 8);
  ctx.textAlign = 'left';
  return { X, Y, L, pw, ph, a, b };
}
function repKcalChart(ctx, x, y, w, h, days) {
  const vals = days.map(d => d.kcal), goals = days.map(d => d.goal ? d.goal.kcal : null);
  const hi = Math.max(500, ...vals, ...goals.filter(Boolean)) * 1.05, f = repFrame(ctx, x, y, w, h, 0, hi, days.map(d => d.k), 'kcal');
  const n = days.length, bw = Math.max(2, Math.min(28, f.pw / n * 0.7));
  days.forEach((d, i) => {
    if (!d.n) return;
    const st = d.goal ? goalStatus(d.kcal, d.goal.kcal) : '';
    ctx.fillStyle = !d.counted ? RC.grey : st === 'ok' ? RC.ok : st === 'over' ? RC.over : st === 'under' ? RC.under : RC.muted;
    ctx.fillRect(f.X(i) - bw / 2, f.Y(d.kcal), bw, f.Y(0) - f.Y(d.kcal));
  });
  ctx.strokeStyle = RC.ink; ctx.lineWidth = 2.5; ctx.setLineDash([8, 5]); ctx.beginPath(); let on = false;
  goals.forEach((g, i) => { if (g == null) { on = false; return; } const x0 = f.X(i) - (n > 1 ? f.pw / (n - 1) / 2 : 0), x1 = f.X(i) + (n > 1 ? f.pw / (n - 1) / 2 : 0); if (!on) ctx.moveTo(x0, f.Y(g)); else ctx.lineTo(x0, f.Y(g)); ctx.lineTo(x1, f.Y(g)); on = true; });
  ctx.stroke(); ctx.setLineDash([]);
}
function repWeightChart(ctx, x, y, w, h, D) {
  const keys = D.days.map(d => d.k), idx = new Map(keys.map((k, i) => [k, i])), pts = D.wIn;
  const avg7 = keys.map(k => { const l = D.ws.filter(w => w.date >= addDays(k, -6) && w.date <= k); return l.length ? l.reduce((t, w) => t + w.kg, 0) / l.length : null; });
  const wg = state.settings.wgoal, band = wg && wg.on && wg.min > 0 && wg.max > 0 ? [wg.min, wg.max] : null;
  const all = pts.map(p => p.kg).concat(avg7.filter(v => v != null), band || []);
  const lo = Math.min(...all) - 0.5, hi = Math.max(...all) + 0.5, f = repFrame(ctx, x, y, w, h, lo, hi, keys, 'kg');
  if (band) { ctx.fillStyle = 'rgba(29, 122, 68, .12)'; ctx.fillRect(x + f.L, f.Y(band[1]), f.pw, f.Y(band[0]) - f.Y(band[1])); }
  ctx.fillStyle = RC.muted; for (const p of pts) { ctx.beginPath(); ctx.arc(f.X(idx.get(p.date)), f.Y(p.kg), 4.5, 0, 7); ctx.fill(); }
  ctx.strokeStyle = RC.accent; ctx.lineWidth = 3.5; ctx.beginPath(); let on = false;
  avg7.forEach((v, i) => { if (v == null) { on = false; return; } if (!on) ctx.moveTo(f.X(i), f.Y(v)); else ctx.lineTo(f.X(i), f.Y(v)); on = true; });
  ctx.stroke();
  return !!band;
}
function repBalanceChart(ctx, x, y, w, h, bs) {
  const vals = bs.map(b => b.bal).filter(v => v != null), m = Math.max(300, ...vals.map(Math.abs)) * 1.05, f = repFrame(ctx, x, y, w, h, -m, m, bs.map(b => b.k), 'kcal');
  const n = bs.length, bw = Math.max(2, Math.min(28, f.pw / n * 0.7));
  bs.forEach((b, i) => { if (b.bal == null) return; ctx.fillStyle = b.bal > 0 ? RC.over : RC.under; const y0 = f.Y(0), y1 = f.Y(b.bal); ctx.fillRect(f.X(i) - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0)); });
  ctx.strokeStyle = RC.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + f.L, f.Y(0)); ctx.lineTo(x + w, f.Y(0)); ctx.stroke();
}
function repHBars(ctx, x, y, w, rows, rh) {   // rows: [{ l, v, t }]
  const max = Math.max(1, ...rows.map(r => r.v)), L = 260, T = 240;
  rows.forEach((r, i) => {
    const yy = y + i * rh; ctx.font = cardFont('400', 19); ctx.fillStyle = RC.ink; ctx.fillText(fitLine(ctx, r.l, L - 16), x, yy + rh / 2 + 7);
    ctx.fillStyle = RC.soft; ctx.fillRect(x + L, yy + 8, w - L - T, rh - 16);
    ctx.fillStyle = RC.accent; ctx.fillRect(x + L, yy + 8, (w - L - T) * r.v / max, rh - 16);
    ctx.fillStyle = RC.ink; ctx.textAlign = 'right'; ctx.fillText(r.t, x + w, yy + rh / 2 + 7); ctx.textAlign = 'left';
  });
}

/* The sections */
const repSg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(Math.round(v)));
const repKg = v => fmt(v, 1) + ' kg';
const repDow = k => ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][parseKey(k).getDay()];
const repTr = n => n === 1 ? 'trening' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'treningi' : 'treningów';
function repOverview(R, D, S) {
  const ctx = R.ctx, n = D.days.length;
  R.font('800', 24, true); if (R.draw) ctx.letterSpacing = '5px'; R.text('CALTRACK', REP.P, R.y + 10, RC.accent); if (R.draw) ctx.letterSpacing = '0px';
  R.y += 76; R.font('900', 64, true); R.text('RAPORT ŻYWIENIA I TRENINGU', REP.P, R.y);
  R.y += 46; R.font('600', 26); R.text(dmy(D.from) + ' – ' + dmy(D.to) + ' · ' + n + ' ' + plDni(n), REP.P, R.y);
  R.font('400', 19); R.text('wygenerowano ' + dmy(todayKey()) + ' ' + hhmm(Date.now()), REP.W - REP.P, R.y, RC.muted, 'right');
  R.y += 30;
  // profile and the goal in force at the end of the period
  const g = goalAt(state, D.to, D.gl), wg = state.settings.wgoal, h = state.settings.height;
  const prof = [];
  if (h) prof.push('wzrost ' + h + ' cm');
  if (D.wStart != null && D.wEnd != null) {
    const dk = D.wEnd - D.wStart, weeks = Math.max(1, n / 7);
    prof.push('waga (śr. 7 dni) ' + repKg(D.wStart) + ' → ' + repKg(D.wEnd) + ' (' + (dk > 0 ? '+' : dk < 0 ? '−' : '±') + fmt(Math.abs(dk), 1) + ' kg, ' + (dk >= 0 ? '+' : '−') + fmt(Math.abs(dk / weeks), 2) + ' kg/tydz.)');
  } else if (D.wMean != null) prof.push('waga średnio ' + repKg(D.wMean));
  if (h && D.wEnd != null) prof.push('BMI ' + fmt(bmiOf(D.wEnd, h), 1));
  const goalTxt = wg && wg.on && wg.min > 0 ? 'cel wagowy ' + fmt(wg.min, 1) + '–' + fmt(wg.max, 1) + ' kg' + (g ? ' · obecnie ' + fmt(g.kcal) + ' kcal (B ' + fmt(g.p) + ' g, T ' + fmt(g.f) + ' g, W ' + fmt(g.c) + ' g)' : '')
    : g ? 'cel ' + fmt(g.kcal) + ' kcal (B ' + fmt(g.p) + ' g, T ' + fmt(g.f) + ' g, W ' + fmt(g.c) + ' g)' : 'bez celu kalorii (tylko zliczanie)';
  R.rect(REP.P, R.y, R.wd, 1.5, RC.hair); R.y += 14;
  R.para((prof.length ? prof.join(' · ') + '. ' : '') + 'Na koniec okresu: ' + goalTxt + '.', RC.ink, 21);
  R.y += 8;
  if (S.kcalOK) {
    R.sub('Spożycie dzienne');
    const s = D.stat;
    if (!s.kcal) R.empty('Brak dni z wpisami w tym okresie.');
    else {
      const mm = (x, u) => ['min ' + fmt(x.min) + u + ' (' + dm2(x.minK) + ')', 'maks ' + fmt(x.max) + u + ' (' + dm2(x.maxK) + ')'];
      const pkg = D.wMean ? s.p.avg / D.wMean : null;
      R.tiles([
        { l: 'Kalorie · średnio', v: fmt(s.kcal.avg), unit: 'kcal', lines: mm(s.kcal, ' kcal') },
        { l: 'Białko · średnio', v: fmt(s.p.avg), unit: 'g', lines: mm(s.p, ' g').concat(pkg ? [fmt(pkg, 1) + ' g/kg masy ciała'] : []) },
        { l: 'Tłuszcz · średnio', v: fmt(s.f.avg), unit: 'g', lines: mm(s.f, ' g') },
        { l: 'Węglowodany · średnio', v: fmt(s.c.avg), unit: 'g', lines: mm(s.c, ' g') }], 2);
      R.para('Liczone z ' + D.counted.length + ' ' + plDni(D.counted.length) + ' z wpisami (dzisiejszy dzień liczy się dopiero po wpisie w ostatnim posiłku).');
    }
  }
  const logged = new Set(D.days.filter(d => d.n).map(d => d.k)), weighed = new Set(D.wIn.map(w => w.date));
  const st = streaks(logged, weighed, D.from, D.to, todayKey());
  R.sub('Regularność i aktywność');
  R.tiles([
    { l: 'Dni z wpisami', v: fmt(st.logged * 100), unit: '%', lines: [logged.size + ' z ' + n + ' dni'] },
    { l: 'Dni z ważeniem', v: fmt(st.weighed * 100), unit: '%', lines: [weighed.size + ' ' + (weighed.size === 1 ? 'ważenie' : 'ważeń')] },
    { l: 'Treningi', v: String(D.workouts.length), lines: [fmt(D.workouts.length / Math.max(1, n / 7), 1) + ' na tydzień'] }], 3);
  R.para('Dane pochodzą z wpisów użytkownika w aplikacji CalTrack (dziennik posiłków, ważenia, treningi). Wartości odżywcze i zapotrzebowanie są szacunkowe.' + (S.withData ? ' Do pliku dołączone są dane z tego okresu: jak je otworzyć w CalTracku, opisuje ostatnia sekcja raportu.' : ''));
}
function repNutrition(R, D) {
  R.heading('Żywienie', D.counted.length + ' ' + plDni(D.counted.length) + ' z wpisami');
  if (!D.counted.length) { R.empty(); return; }
  const s = D.stat, G = D.goalAvg, tot = s.p.avg * 4 + s.f.avg * 9 + s.c.avg * 4;
  const row = (l, x, g, kcalPer) => [l, fmt(x.avg) + (kcalPer ? ' g' : ' kcal'), kcalPer ? fmt(tot ? x.avg * kcalPer / tot * 100 : 0) + '%' : '100%', fmt(x.min) + ' – ' + fmt(x.max),
    g != null ? fmt(g) + (kcalPer ? ' g' : ' kcal') : '–', g != null ? { t: repSg(x.avg - g), c: Math.abs(x.avg - g) / (g || 1) <= 0.05 ? RC.ok : RC.ink } : '–'];
  R.table([{ l: 'Składnik', w: 3 }, { l: 'Średnio/dzień', w: 2.2, a: 'r' }, { l: '% energii', w: 1.6, a: 'r' }, { l: 'Zakres (min–maks)', w: 2.6, a: 'r' }, { l: 'Cel (średnio)', w: 2, a: 'r' }, { l: 'Różnica', w: 1.6, a: 'r' }], [
    row('Kalorie', s.kcal, G && G.kcal), row('Białko', s.p, G && G.p, 4), row('Tłuszcz', s.f, G && G.f, 9), row('Węglowodany', s.c, G && G.c, 4)]);
  if (D.wMean) R.para('Białko: ' + fmt(s.p.avg / D.wMean, 2) + ' g na kg masy ciała (średnia waga w okresie ' + repKg(D.wMean) + ').' + (G ? ' Cel średnio z ' + G.n + ' ' + plDni(G.n) + ' z celem.' : ' Brak celu kalorii w tym okresie.'));
  R.sub('Kalorie dziennie', 380);
  R.legend([[RC.ok, 'w celu', 'bar'], [RC.over, 'powyżej', 'bar'], [RC.under, 'poniżej', 'bar'], [RC.grey, 'dzień niezamknięty', 'bar'], [RC.ink, 'cel', 'dash']]);
  R.box(330, (ctx, x, y, w, h) => repKcalChart(ctx, x, y, w, h, D.days));
  // meals
  const mc = mealCfg(), meals = MEALS.filter(m => mc[m].on || D.counted.some(d => d.list.some(e => e.meal === m)));
  const mk = Object.fromEntries(meals.map(m => [m, { kcal: 0, days: 0 }]));
  for (const d of D.counted) for (const m of meals) { const l = d.list.filter(e => e.meal === m); if (l.length) { mk[m].kcal += sumEntries(l).kcal; mk[m].days++; } }
  const allK = meals.reduce((t, m) => t + mk[m].kcal, 0);
  R.sub('Posiłki');
  R.table([{ l: 'Posiłek', w: 3 }, { l: 'Średnio kcal/dzień', w: 2.4, a: 'r' }, { l: 'Udział', w: 1.6, a: 'r' }, { l: 'Dni z posiłkiem', w: 2.4, a: 'r' }],
    meals.map(m => [MEAL_LABELS[m], fmt(mk[m].kcal / D.counted.length), fmt(allK ? mk[m].kcal / allK * 100 : 0) + '%', mk[m].days + ' z ' + D.counted.length]), { zebra: true });
  const foodRows = (by, val) => topFoods(state.entries, D.from, D.to, by).slice(0, 10).map((f, i) => [String(i + 1), { t: f.name, s: f.brand }, val(f), f.days + ' ' + plDni(f.days)]);
  R.sub('Najwięcej kalorii dostarczyły');
  R.table([{ l: '#', w: 0.6 }, { l: 'Produkt', w: 6 }, { l: 'Kcal w okresie · udział', w: 3, a: 'r' }, { l: 'Dni', w: 1.4, a: 'r' }], foodRows('kcal', f => fmt(f.kcal) + ' · ' + fmt(f.kcalShare * 100) + '%'), { zebra: true });
  R.sub('Najwięcej białka dostarczyły');
  R.table([{ l: '#', w: 0.6 }, { l: 'Produkt', w: 6 }, { l: 'Białko w okresie · udział', w: 3, a: 'r' }, { l: 'Dni', w: 1.4, a: 'r' }], foodRows('p', f => fmt(f.p) + ' g · ' + fmt(f.pShare * 100) + '%'), { zebra: true });
}
function repBalance(R, D, S) {
  R.heading('Bilans i waga', D.wIn.length + ' ' + (D.wIn.length === 1 ? 'ważenie' : 'ważeń'));
  if (D.wIn.length) {
    R.sub('Waga ciała', 380);
    let band = false;
    R.box(330, (ctx, x, y, w, h) => { band = repWeightChart(ctx, x, y, w, h, D); });
    R.legend([[RC.muted, 'pomiar', 'bar'], [RC.accent, 'średnia 7 dni', 'line']].concat(band || (state.settings.wgoal.on && state.settings.wgoal.min > 0) ? [['rgba(29, 122, 68, .25)', 'zakres celu wagowego', 'bar']] : []));
    const kg = D.wIn.map(w => w.kg), lo = Math.min(...kg), hi = Math.max(...kg), h = state.settings.height;
    R.table([{ l: 'Waga', w: 4 }, { l: 'Wartość', w: 3, a: 'r' }, { l: 'BMI', w: 2, a: 'r' }], [
      ['Średnia 7 dni na początku', D.wStart != null ? repKg(D.wStart) : '–', h && D.wStart ? fmt(bmiOf(D.wStart, h), 1) : '–'],
      ['Średnia 7 dni na końcu', D.wEnd != null ? repKg(D.wEnd) : '–', h && D.wEnd ? fmt(bmiOf(D.wEnd, h), 1) : '–'],
      ['Zmiana', D.wStart != null && D.wEnd != null ? (D.wEnd - D.wStart > 0 ? '+' : D.wEnd - D.wStart < 0 ? '−' : '±') + fmt(Math.abs(D.wEnd - D.wStart), 1) + ' kg' : '–', ''],
      ['Najniższa / najwyższa', repKg(lo) + ' / ' + repKg(hi), '']], { zebra: true });
  } else R.empty('Brak pomiarów wagi w tym okresie.');
  if (S.kcalOK) {
    const nr = D.days.map(d => { const r = needsAt(d.k, D.im, D.ws); return r && !r.uncertain && r.tdee > 0 ? Math.round(r.tdee / 10) * 10 : null; });
    const bs = balanceSeries(D.days.map(d => ({ k: d.k, kcal: d.kcal, counted: d.counted })), nr, D.days.map(d => d.goal ? d.goal.kcal : null)), wb = bs.filter(b => b.bal != null);
    R.sub('Zapotrzebowanie i bilans energii');
    if (!wb.length) R.empty('Za mało danych do oszacowania zapotrzebowania (potrzeba 14 dni wpisów i ważeń).');
    else {
      const avg = a => a.reduce((t, x) => t + x, 0) / a.length, needs = nr.filter(Boolean), last = bs[bs.length - 1];
      R.tiles([
        { l: 'Zapotrzebowanie · średnio', v: fmt(avg(needs)), unit: 'kcal', lines: ['min ' + fmt(Math.min(...needs)) + ' · maks ' + fmt(Math.max(...needs))] },
        { l: 'Bilans dzienny · średnio', v: repSg(avg(wb.map(b => b.bal))), unit: 'kcal', lines: [wb.length + ' ' + plDni(wb.length) + ' ze znanym zapotrzebowaniem'] },
        { l: 'Bilans skumulowany', v: repSg(last.cum), unit: 'kcal', lines: ['≈ ' + (last.kg > 0 ? '+' : last.kg < 0 ? '−' : '±') + fmt(Math.abs(last.kg), 1) + ' kg (7700 kcal/kg)' + (D.wStart != null && D.wEnd != null ? ', waga ' + (D.wEnd - D.wStart >= 0 ? '+' : '−') + fmt(Math.abs(D.wEnd - D.wStart), 1) + ' kg' : '')] }], 3);
      R.need(310); R.legend([[RC.over, 'nadwyżka', 'bar'], [RC.under, 'deficyt', 'bar']]);
      R.box(260, (ctx, x, y, w, h) => repBalanceChart(ctx, x, y, w, h, bs));
      R.para('Zapotrzebowanie szacowane z 14-dniowej średniej spożycia i zmiany wagi (7700 kcal na kg). Bilans = zjedzone − zapotrzebowanie.');
    }
  }
  // goal history: the record in force at the start and those in the period
  const gl = D.gl.filter(g => g.date <= D.to), start = gl.filter(g => g.date < D.from).pop(), recs = (start ? [start] : []).concat(gl.filter(g => g.date >= D.from));
  R.sub('Cele w okresie');
  if (!recs.length) R.empty('Brak zapisanych celów.');
  else R.table([{ l: 'Od', w: 2 }, { l: 'Rodzaj', w: 3.2 }, { l: 'Kcal', w: 1.6, a: 'r' }, { l: 'B', w: 1.3, a: 'r' }, { l: 'T', w: 1.3, a: 'r' }, { l: 'W', w: 1.3, a: 'r' }],
    recs.map(g => [g.date === GOAL_START ? 'od początku' : g.date < D.from ? dmy(g.date) + '*' : dmy(g.date), g.none ? 'tylko zliczanie' : g.source === 'auto' ? (g.meta && g.meta.pending ? 'cel wagowy (oczekuje)' : 'automatyczny (cel wagowy)') : 'ręczny',
      g.none || !g.kcal ? '–' : fmt(g.kcal), g.none || !g.kcal ? '–' : fmt(g.p), g.none || !g.kcal ? '–' : fmt(g.f), g.none || !g.kcal ? '–' : fmt(g.c)]), { zebra: true });
  if (start) R.para('* cel obowiązujący na początku okresu.');
}
function repHabits(R, D) {
  R.heading('Nawyki');
  const logged = new Set(D.days.filter(d => d.n).map(d => d.k)), weighed = new Set(D.wIn.map(w => w.date)), st = streaks(logged, weighed, D.from, D.to, todayKey());
  R.tiles([{ l: 'Dni z wpisami', v: fmt(st.logged * 100), unit: '%' }, { l: 'Dni z ważeniem', v: fmt(st.weighed * 100), unit: '%' }, { l: 'Najdłuższa seria', v: String(st.best), unit: plDni(st.best) }, { l: 'Seria teraz', v: String(st.cur), unit: plDni(st.cur) }], 4);
  const status = planStatus(D.days.map(d => ({ k: d.k, kcal: d.kcal, counted: d.counted })));
  R.sub('Zgodność z celem kalorii');
  if (!status.size) { R.empty('Brak dni z celem kalorii w tym okresie.'); return; }
  const v = [...status.values()], nOk = v.filter(x => x === 'ok').length, nOver = v.filter(x => x === 'over').length, nUnder = v.length - nOk - nOver, pc = x => fmt(x / v.length * 100) + '%';
  R.para(v.length + ' ' + plDni(v.length) + ' z celem: ' + nOk + ' w zakresie (' + pc(nOk) + '), ' + nOver + ' powyżej (' + pc(nOver) + '), ' + nUnder + ' poniżej (' + pc(nUnder) + '). Zakres jak w aplikacji: tolerancja ustawiona w celach.', RC.ink);
  const DL = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
  R.table([{ l: 'Dzień tygodnia', w: 3 }, { l: 'W zakresie', w: 2, a: 'r' }, { l: 'Powyżej', w: 2, a: 'r' }, { l: 'Poniżej', w: 2, a: 'r' }, { l: '% w zakresie', w: 2, a: 'r' }],
    planWeekdays(status).map(x => { const n = x.ok + x.over + x.under; return [DL[x.dow], String(x.ok), String(x.over), String(x.under), n ? fmt(x.ok / n * 100) + '%' : '–']; }), { zebra: true });
  const devs = []; for (const d of D.days) if (status.has(d.k)) devs.push({ k: d.k, dev: d.kcal - d.goal.kcal });
  R.sub('Produkty a cel kalorii');
  if (devs.length < 14) { R.empty('Za mało dni z celem do oceny (potrzeba co najmniej 14, jest ' + devs.length + ').'); return; }
  const r = foodEffects(state.entries, devs, 3), sure = r.foods.filter(f => f.conf >= 0.95 && Math.abs(f.effect) >= 100).sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect)).slice(0, 12);
  if (!sure.length) { R.empty('Żaden produkt nie zmienia wyraźnie kalorii dnia względem celu.'); return; }
  const own = f => f.own === 'more' ? 'ciągnie za sobą inne jedzenie' : f.own === 'adds' ? 'dokłada swoje kalorie' : f.effect > 0 ? 'częściowo zastępuje inne jedzenie' : 'zastępuje inne, bardziej kaloryczne jedzenie';
  R.table([{ l: 'Produkt', w: 4.6 }, { l: 'Wpływ na dzień', w: 2, a: 'r' }, { l: 'Dni', w: 1, a: 'r' }, { l: 'Uwagi', w: 5 }],
    sure.map(f => [{ t: f.name, s: f.brand }, { t: repSg(Math.round(f.effect / 10) * 10) + ' kcal', c: f.effect > 0 ? RC.over : RC.under }, String(f.days), own(f) + (f.with ? '; zwykle z: ' + f.with : '')]), { zebra: true, fs: 18 });
  R.para('Model regresji dni (kcal dnia − cel) względem zjedzonych produktów i dnia tygodnia; pokazane efekty pewne na 95% (bootstrap) i co najmniej 100 kcal. Średnio dni ' + repSg(r.mean) + ' kcal względem celu.');
}
function repTraining(R, D) {
  const W = D.workouts, n = D.days.length;
  R.heading('Treningi', W.length + ' ' + repTr(W.length));
  if (!W.length) { R.empty('Brak treningów w tym okresie.'); return; }
  const st = W.map(w => wStats(w)), sum = k => st.reduce((t, s) => t + s[k], 0);
  const dur = sum('dur'), cardioSec = sum('cardioSec'), km = sum('km');
  R.tiles([
    { l: 'Treningi', v: String(W.length), lines: [fmt(W.length / Math.max(1, n / 7), 1) + ' na tydzień'] },
    { l: 'Łączny czas', v: fmtDur(dur), lines: ['średnio ' + fmtDur(dur / W.length)] },
    { l: 'Serie robocze', v: fmt(sum('sets')), lines: ['objętość ' + fmt(sum('volume')) + ' kg'] },
    { l: 'Kardio', v: cardioSec ? durText(cardioSec) : '–', lines: km ? [fmt(km, 1) + ' km'] : [] }], 4);
  const gc = groupCounts(liveWorkouts(state), id => exById(id).group, D.from, D.to).filter(g => g.sets);
  if (gc.length) {
    R.sub('Partie mięśni (serie robocze)', Math.min(400, gc.length * 36));
    const rh = 36; R.box(gc.length * rh, (ctx, x, y, w) => repHBars(ctx, x, y, w, gc.sort((a, b) => b.sets - a.sets).map(g => ({ l: g.label, v: g.sets, t: g.sets + ' serii · ' + g.workouts + ' ' + repTr(g.workouts) })), rh), 4);
  }
  const rec = rangeRecords(liveWorkouts(state), id => exById(id).type, D.from, D.to);
  R.sub('Rekordy w okresie (szacowany 1RM)');
  if (!rec.length) R.empty('Brak nowych rekordów.');
  else R.table([{ l: 'Ćwiczenie', w: 5 }, { l: 'Data', w: 1.6, a: 'r' }, { l: 'Szac. 1RM', w: 1.8, a: 'r' }, { l: 'Wcześniej', w: 1.8, a: 'r' }, { l: 'Zmiana', w: 1.5, a: 'r' }],
    rec.slice(0, 12).map(r => [exById(r.ex).name, dm2(r.date), fmt(r.e1rm, 1) + ' kg', fmt(r.prev, 1) + ' kg', { t: '+' + fmt((r.e1rm / r.prev - 1) * 100) + '%', c: RC.ok }]), { zebra: true });
  // main exercises: the most frequent kg × reps ones, best estimated 1RM at the first and the last session in the period
  const by = new Map();
  for (const w of W) for (const it of w.items) {
    if (exById(it.ex).type !== 'wr') continue;
    const v = Math.max(0, ...workSets(it.sets).map(s => e1rm(s.kg, s.reps) || 0)); if (!v) continue;
    const x = by.get(it.ex) || []; x.push({ k: w.date, v }); by.set(it.ex, x);
  }
  const main = [...by.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  if (main.length) {
    R.sub('Główne ćwiczenia');
    R.table([{ l: 'Ćwiczenie', w: 5 }, { l: 'Sesje', w: 1.2, a: 'r' }, { l: '1RM na początku', w: 2.2, a: 'r' }, { l: '1RM na końcu', w: 2.2, a: 'r' }, { l: 'Zmiana', w: 1.5, a: 'r' }],
      main.map(([ex, s]) => { const a = s[0].v, b = s[s.length - 1].v, d = (b / a - 1) * 100; return [exById(ex).name, String(s.length), fmt(a, 1) + ' kg (' + dm2(s[0].k) + ')', fmt(b, 1) + ' kg (' + dm2(s[s.length - 1].k) + ')', { t: (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(Math.abs(d)) + '%', c: d > 0 ? RC.ok : d < 0 ? RC.over : RC.ink }]; }), { zebra: true });
  }
  R.sub('Lista treningów');
  R.table([{ l: 'Data', w: 2 }, { l: 'Trening', w: 4.4 }, { l: 'Czas', w: 1.8, a: 'r' }, { l: 'Ćwicz.', w: 1.2, a: 'r' }, { l: 'Serie', w: 1.2, a: 'r' }, { l: 'Objętość / kardio', w: 2.6, a: 'r' }],
    W.map((w, i) => { const s = st[i]; return [repDow(w.date) + ' ' + dm2(w.date), w.name || 'Trening', s.dur ? fmtDur(s.dur) : '–', String(s.exercises), String(s.sets), s.volume ? fmt(s.volume) + ' kg' : s.cardioSec ? durText(s.cardioSec) + (s.km ? ' · ' + fmt(s.km, 1) + ' km' : '') : '–']; }), { zebra: true });
}
function repDiary(R, D) {
  R.heading('Dziennik żywienia', 'dni × posiłki · kcal posiłku · bilans dnia');
  if (!D.days.some(d => d.n)) { R.empty('Brak wpisów w tym okresie.'); return; }
  // a grid: a row per day, a column per meal (its kcal and what was eaten, names only), the day's kcal and macros last;
  // amounts and per-product numbers stay in the data attached to the PDF
  const ctx = R.ctx, wBy = new Map(D.wIn.map(w => [w.date, w.kg]));
  const cols = [{ l: 'Dzień', w: 1.25 }, ...MEALS.map(m => ({ l: MEAL_LABELS[m], w: 1.6, m })), { l: 'Razem', w: 1.45 }];
  const tot = cols.reduce((t, c) => t + c.w, 0), xs = []; let x = REP.P;
  for (const c of cols) { xs.push(x); x += c.w / tot * R.wd; }
  const cw = i => cols[i].w / tot * R.wd, PAD = 8, LH = 21, NL = 19, MAXN = 7;
  const head = () => {
    R.font('700', 15); if (R.draw) ctx.letterSpacing = '0.5px';
    cols.forEach((c, i) => R.text(fitLine(ctx, c.l.toUpperCase(), cw(i) - 2 * PAD), xs[i] + PAD, R.y + 24, RC.muted));
    if (R.draw) ctx.letterSpacing = '0px';
    R.line(REP.P, R.y + 36, REP.W - REP.P, R.y + 36, RC.ink, 1.5); R.y += 40;
  };
  R.need(200); head(); R.onPage = head;
  const gapRow = g => {
    R.need(34); R.rect(REP.P, R.y + 2, R.wd, 30, RC.soft);
    R.font('400', 16); R.text((g[0] === g[1] ? repDow(g[0]) + ' ' + dm2(g[0]) : dm2(g[0]) + ' – ' + dm2(g[1])) + ': brak wpisów', REP.P + PAD, R.y + 23, RC.muted);
    R.y += 34;
  };
  let gap = null, zebra = 0;
  for (const d of D.days) {
    if (!d.n) { gap = gap ? [gap[0], d.k] : [d.k, d.k]; continue; }
    if (gap) { gapRow(gap); gap = null; }
    // cells as lines: [text, font weight, px, color]
    const cells = cols.map((c, i) => {
      const w = cw(i) - 2 * PAD;
      if (i === 0) {
        const l = [[repDow(d.k) + ' ' + dm2(d.k), '700', 18, RC.ink]];
        if (wBy.has(d.k)) l.push([repKg(wBy.get(d.k)), '400', 15, RC.muted]);
        if (!d.counted) l.push(['niezamknięty', '400', 15, RC.over]);
        return l;
      }
      if (c.m) {
        const es = d.list.filter(e => e.meal === c.m); if (!es.length) return [['–', '400', 17, RC.grey]];
        const l = [[fmt(sumEntries(es).kcal) + ' kcal', '700', 17, RC.ink]];
        R.font('400', 14);
        const names = es.map(e => e.name || '(bez nazwy)');
        wrapLines(ctx, names.join(', '), w, MAXN).forEach(t => l.push([t, '400', 14, RC.muted]));
        return l;
      }
      const l = [[fmt(d.kcal) + ' kcal', '800', 18, RC.ink]];
      if (d.goal) { const df = d.kcal - d.goal.kcal; l.push(['cel ' + fmt(d.goal.kcal) + ' (' + repSg(df) + ')', '400', 14, RC.muted]); }
      l.push(['B ' + fmt(d.p) + ' g · T ' + fmt(d.f) + ' g', '400', 15, RC.ink], ['W ' + fmt(d.c) + ' g', '400', 15, RC.ink]);
      return l;
    });
    const lh = l => l[2] <= 14 ? NL : LH;
    const h = Math.max(...cells.map(l => l.reduce((t, r) => t + lh(r), 0))) + 2 * PAD + 4;
    R.need(h);
    if (zebra++ % 2) R.rect(REP.P, R.y, R.wd, h, RC.soft);
    cells.forEach((l, i) => {
      let y = R.y + PAD;
      for (const r of l) { y += lh(r); R.font(r[1], r[2]); R.text(fitLine(ctx, r[0], cw(i) - 2 * PAD), xs[i] + PAD, y - 4, r[3]); }
    });
    for (let i = 1; i < cols.length; i++) R.line(xs[i], R.y + 4, xs[i], R.y + h - 4, RC.hair);
    R.line(REP.P, R.y + h, REP.W - REP.P, R.y + h, RC.hair);
    R.y += h;
  }
  if (gap) gapRow(gap);
  R.onPage = null; R.y += 14;
}

// How to open the data attached to the PDF in CalTrack (only when it is attached)
function repDataHelp(R, D, T) {
  if (R.y > REP.TOP + 40) R.newPage();   // a page of its own: easy to find, print or pass on
  R.heading('Dane do podglądu w CalTracku');
  R.para('Do tego pliku PDF dołączone są dane, z których powstał raport. Można je obejrzeć w aplikacji CalTrack: dziennik posiłków dzień po dniu, wagę, cele, treningi i wszystkie analizy, także w innym ujęciu niż w raporcie.', RC.ink, 21);
  R.sub('Jak otworzyć');
  R.steps(['Otwórz CalTrack: jedzej.github.io/caltrack (w przeglądarce na telefonie lub komputerze; nie trzeba zakładać konta).',
    'Wejdź w Ustawienia (zębatka w prawym górnym rogu) → zakładka Dane.',
    'W części „Podgląd danych z pliku” wybierz „Otwórz plik do podglądu” i wskaż ten plik PDF.',
    'Aplikacja pokaże dane z raportu, a Analizy od razu ustawią się na okres ' + dmy(D.from) + ' – ' + dmy(D.to) + '. Podgląd zamykasz przyciskiem „Zamknij podgląd”.']);
  const days = new Set(T.entries.map(e => e.date)).size;
  R.sub('Co jest w pliku');
  R.table([{ l: 'Dane', w: 4 }, { l: 'Zakres', w: 5 }, { l: 'Liczba', w: 2, a: 'r' }], [
    ['Wpisy w dzienniku', T.entries.length ? dmy(T.entries.reduce((a, e) => e.date < a ? e.date : a, D.to)) + ' – ' + dmy(D.to) : '–', T.entries.length + ' (' + days + ' ' + plDni(days) + ')'],
    ['Ważenia', T.weights.length ? dmy(T.weights.reduce((a, w) => w.date < a ? w.date : a, D.to)) + ' – ' + dmy(D.to) : '–', String(T.weights.length)],
    ['Treningi', 'okres raportu i wcześniejsze sesje tych samych ćwiczeń', String(T.workouts.length)],
    ['Cele', 'obowiązujący na początku okresu i zmiany w nim', String(T.goalLog.length)],
    ['Plany, własne ćwiczenia i produkty', 'tylko użyte w tych danych', String(T.plans.length + T.exercises.length + T.customProducts.length)]], { zebra: true });
  R.para('Wpisy i ważenia sięgają 63 dni przed okresem raportu, bo z nich liczone jest zapotrzebowanie i średnie wagi. Podgląd niczego nie zapisuje ani nie wysyła: dane z pliku nie mieszają się z danymi osoby, która go otwiera, a po zamknięciu podglądu albo odświeżeniu strony znikają. Nie ma w nich ustawień synchronizacji ani danych urządzenia.');
}

/* The whole report -> { blob, name, pages } */
async function makeReport(from, to, sections, withData) {
  try { await Promise.race([Promise.all(['900 64px Archivo', '800 24px Archivo', '700 24px "IBM Plex Sans"', '400 20px "IBM Plex Sans"', '600 20px "IBM Plex Sans"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  const D = reportData(from, to), S = { ...sections, kcalOK: !repKcalHidden(), withData }, T = withData ? trimExport(state, from, to) : null;
  const meta = { period: dmy(from) + ' – ' + dmy(to) };
  const run = (draw, total) => {
    const R = repLayout(draw, { ...meta, total });
    R.newPage();
    if (S.przeglad) repOverview(R, D, S);
    if (S.zywienie && S.kcalOK) repNutrition(R, D);
    if (S.bilans) repBalance(R, D, S);
    if (S.nawyki && S.kcalOK) repHabits(R, D);
    if (S.treningi) repTraining(R, D);
    if (S.dziennik && S.kcalOK) repDiary(R, D);
    if (T) repDataHelp(R, D, T);
    R.finish();
    return R;
  };
  const total = run(false).page, R = run(true, total), pages = await Promise.all(R.jpegs);
  const data = T ? await packPdfData({ caltrack: 'raport', v: 1, from, to, created: Date.now(), data: T }) : null;
  const blob = buildPdf(pages, data, 'Raport CalTrack ' + meta.period);
  return { blob, name: 'caltrack-raport-' + from + '-' + to + '.pdf', pages: pages.length, withData: !!T };
}

/* The tab */
function renderReportTab(rg) {
  const S = repSections(), hide = repKcalHidden(), n = daysBetween(rg.from, rg.to) + 1;
  const has = {
    przeglad: true, zywienie: state.entries.some(e => !e.deleted && !e.planned && e.date >= rg.from && e.date <= rg.to),
    bilans: true, nawyki: true, treningi: liveWorkouts(state).some(w => w.date >= rg.from && w.date <= rg.to)
  };
  has.dziennik = has.zywienie;
  $('an-raport').innerHTML = '<div class="macro-chart rep"><div class="mc-head"><b>Raport PDF</b><span class="muted small">dla dietetyka, trenera lub lekarza</span></div>' +
    '<p class="small" style="margin:0">Okres: <b>' + dmy(rg.from) + ' – ' + dmy(rg.to) + '</b> (' + n + ' ' + plDni(n) + '). Zmienisz go nad zakładkami.</p>' +
    '<div class="rep-secs" role="group" aria-label="Sekcje raportu">' + REP_SECTIONS.map(([k, l, kc]) => {
      const off = kc && hide && k !== 'przeglad';
      return '<label class="rep-sec' + (off || !has[k] ? ' dim' : '') + '"><input type="checkbox" data-rep-sec="' + k + '"' + (S[k] && !off ? ' checked' : '') + (off ? ' disabled' : '') + '><span>' + l +
        (off ? ' <small>ukryte kalorie</small>' : !has[k] ? ' <small>brak danych w okresie</small>' : '') + '</span></label>';
    }).join('') + '</div>' +
    '<label class="rep-sec rep-data"><input type="checkbox" data-rep-data' + (repWithData() ? ' checked' : '') + '><span>Dołącz dane do podglądu w CalTracku' +
      '<small>Do pliku trafią posiłki, ważenia, cele i treningi z tego okresu. Odbiorca obejrzy je w swoim CalTracku (instrukcja na końcu raportu).</small></span></label>' +
    (hide ? '<div class="muted small">Włączone „Ukryj kalorie”: raport pomija kalorie i dziennik żywienia.</div>' : '') +
    '<button type="button" class="btn primary rep-gen" data-action="report-gen"' + (ui.reportBusy ? ' disabled' : '') + '>' + (ui.reportBusy ? 'Generuję raport…' : 'Wygeneruj raport PDF') + '</button>' +
    '</div>';
}
async function reportGenerate() {
  if (ui.reportBusy) return;
  const rg = getRange('anRange', 56), S = repSections();
  if (!REP_SECTIONS.some(([k]) => S[k])) { flash('Zaznacz co najmniej jedną sekcję.'); return; }
  ui.reportBusy = true; renderAnalytics();
  try { const r = await makeReport(rg.from, rg.to, S, repWithData()); downloadPdf(r.blob, r.name); }   // one action: made and downloaded, nothing kept
  catch (e) { console.error(e); flash('Nie udało się przygotować raportu.'); }
  ui.reportBusy = false;
  if (ui.view === 'analytics' && anTab() === 'raport') renderAnalytics();
}
$('an-raport').addEventListener('change', ev => {
  if (ev.target.dataset && 'repData' in ev.target.dataset) { prefSet('report:data', ev.target.checked ? 'yes' : 'no'); return; }
  const k = ev.target.dataset && ev.target.dataset.repSec; if (!k) return;
  const S = repSections(); S[k] = ev.target.checked; prefSet('report:sections', JSON.stringify(S));
});

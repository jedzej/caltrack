/* ---------- ĆWICZ: training log, plans, rest timer, exercise analysis ---------- */
const FIT_VIEWS = ['workout', 'plans', 'exercises'];
const EAT_VIEWS = ['diary', 'recipes', 'measure'];   // Analizy (analytics) belongs to both modes
const REST_OPTS = [0, 5, 10, 15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const GROUP_L = Object.fromEntries(EX_GROUPS), EQUIP_L = Object.fromEntries(EX_EQUIP);
const EQUIP_ICON = {
  maszyna: '<path d="M4 21V3M20 21V3M4 4h16M12 4v5"/><rect x="8" y="9" width="8" height="10" rx="1"/><path d="M8 12.5h8M8 15.5h8"/>',
  sztanga: ['0 0 36 24', '<path d="M1 12h34"/><rect x="5" y="5" width="3" height="14" rx=".7"/><rect x="9" y="7.5" width="2.4" height="9" rx=".6"/><rect x="28" y="5" width="3" height="14" rx=".7"/><rect x="24.6" y="7.5" width="2.4" height="9" rx=".6"/>'],
  hantle: '<g transform="rotate(-35 12 12)"><path d="M8 12h8"/><rect x="3" y="8" width="5" height="8" rx="1.2"/><rect x="16" y="8" width="5" height="8" rx="1.2"/></g>',
  kettle: '<path d="M8.6 10 7.9 6.4A2 2 0 0 1 9.9 4h4.2a2 2 0 0 1 2 2.4L15.4 10"/><circle cx="12" cy="15" r="6"/><path d="M9.5 19.5h5"/>',
  masa: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v6.5M6.5 10.5 12 9l5.5 1.5M12 14l-3.2 6.5M12 14l3.2 6.5"/>',
  guma: '<path d="M7 5.5h10a4.5 4.5 0 0 1 0 9H7a4.5 4.5 0 0 1 0-9z"/><path d="M7 9.5h10a4.5 4.5 0 0 1 0 9H7a4.5 4.5 0 0 1 0-9z"/>'
};
const EX_BUILTIN_MAP = new Map(EX_BUILTIN.map(x => [x.id, x]));
const SET_TYPE_L = { n: 'Robocza', w: 'Rozgrzewka', d: 'Drop set', f: 'Do upadku' };
function fitPref(k) {
  const v = prefGet('fit:' + k);
  if (k === 'rest') return v != null && REST_OPTS.includes(+v) ? +v : 90;
  if (k === 'step') return [1, 1.25, 2.5, 5].includes(+v) ? +v : 2.5;
  if (k === 'bands') { const l = String(v || '').split(',').filter(isBandKey); return v == null ? BANDS.map(b => b[0]) : l; }   // your bands, lightest first
  return ['both', 'vibrate', 'sound', 'none'].includes(v) ? v : 'both';
}
const profOf = id => cardioProfile(id, exById(id).unit);
function exById(id) {
  return EX_BUILTIN_MAP.get(id) || (state.exercises || []).find(x => x.id === id) || { id, name: '(nieznane ćwiczenie)', group: 'klatka', equip: 'maszyna', type: 'wr', missing: true };
}
const exList = () => EX_BUILTIN.concat((state.exercises || []).filter(x => !x.deleted));
const exMeta = x => GROUP_L[x.group] + ' · ' + EQUIP_L[x.equip];
const fmtW = x => fmt(x, Number.isInteger(x) ? 0 : Number.isInteger(Math.round(x * 1000) / 100) ? 1 : 2);
const fmtSec = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); };
function fmtDur(ms) { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min' : m + ' min'; }
function clockText(ms) { const s = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(s % 60).padStart(2, '0'); }
const restLabel = s => !s ? 'bez przerwy' : s < 60 ? s + ' s' : s % 60 ? fmtSec(s) : s / 60 + ' min';
const shortDate = k => { const d = parseKey(k); return d.getDate() + ' ' + MON[d.getMonth()].slice(0, 3) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
function setText(s, type, exId) {
  if (!s) return '';
  if (type === 'wr') return s.reps == null && s.kg == null ? '' : (s.kg != null ? fmtW(s.kg) : '–') + ' × ' + (s.reps != null ? fmt(s.reps) : '–');
  if (type === 'r') return s.reps == null ? '' : (s.kg > 0 ? '+' + fmtW(s.kg) + ' kg × ' : '') + fmt(s.reps) + ' powt.';
  if (type === 't') return s.sec == null ? '' : fmtSec(s.sec);
  if (isBand(type)) return s.reps == null ? '' : (BAND_L[s.band] ? BAND_L[s.band] + ' × ' : type === 'ba' ? 'bez gumy × ' : '') + fmt(s.reps) + ' powt.';
  const prof = profOf(exId), a = cAmt(s, prof);
  return [s.sec != null ? durText(s.sec) : '', distText(a, prof), cardioPace(s.sec, a, prof)].filter(Boolean).join(' · ');
}
const targetText = t => t ? t.sets + ' × ' + (repsText(t.rmin, t.rmax) || '?') : '';
function plSerie(n) { if (n === 1) return '1 seria'; const d = n % 10, h = n % 100; return n + (d >= 2 && d <= 4 && (h < 12 || h > 14) ? ' serie' : ' serii'); }
const quietSave = () => { saveState(); Sync.schedule(); };
const wStats = w => workoutStats(w, id => exById(id).type);
const statsText = st => [st.sets ? plSerie(st.sets) : '', st.cardio ? 'kardio' + (st.km ? ' ' + (Math.round(st.km * 10) / 10).toString().replace('.', ',') + ' km' : '') + (st.fl ? ' ' + distText(st.fl, CARDIO_UNITS.fl) : '') : ''].filter(Boolean).join(' · ') || '0 serii';

/* Workouts */
const activeWorkout = () => liveWorkouts(state).filter(w => !w.endedAt).sort(workoutOrder)[0] || null;
function curWorkout() {
  if (ui.wkId) { const w = liveWorkouts(state).find(x => x.id === ui.wkId); if (w) return w; ui.wkId = null; }
  return activeWorkout();
}
// it: the exercise something was just added to (a set, a value, the exercise itself); the bar at the top shows the last one.
const touchW = (w, it) => { w.updatedAt = Date.now(); if (it && !w.endedAt) { prefSet('last-item', w.id + '|' + it.id); Rest.tick(); } };
// What that bar shows between the rests: [label, exercise]
function lastItemText(w) {
  const [wid, id] = String(prefGet('last-item') || '').split('|');
  const it = (wid === w.id && w.items.find(x => x.id === id)) || w.items.filter(x => x.sets.some(s => s.done)).pop();
  if (it) return ['Ostatnie ćwiczenie', exById(it.ex).name];
  return w.items.length ? ['Zacznij od', exById(w.items[0].ex).name] : ['Trening trwa', 'Brak ćwiczeń'];
}
function defaultWorkoutName() { const h = new Date().getHours(); return h < 11 ? 'Trening poranny' : h < 17 ? 'Trening popołudniowy' : 'Trening wieczorny'; }
let prevMemo = new Map();
function prevSession(w, exId) {   // the newest earlier session of this exercise (not this workout)
  const key = w.id + '|' + exId;
  if (!prevMemo.has(key)) prevMemo.set(key, exerciseSessions(state, exId, w.id).filter(s => s.date < w.date || (s.date === w.date && (s.w.startedAt || 0) < (w.startedAt || Infinity)))[0] || null);
  return prevMemo.get(key);
}
// target = plan item ({ sets, rmin, rmax, kg, optional }) or null. From a plan: last time's warm-ups + the plan's number of
// working sets (extra sets done last time are not carried over). Without a plan: the same set pattern as last time.
function newItem(exId, target, rest) {
  const ex = exById(exId), prev = exerciseSessions(state, exId, null)[0];
  let types;
  if (ex.type === 'c') types = ['n'];   // cardio: one activity
  else if (target) { const warm = prev ? prev.sets.filter(s => s.type === 'w').length : 0; types = Array(warm).fill('w').concat(Array(normTarget(target).sets).fill('n')); }
  else types = prev ? prev.sets.map(s => s.type) : Array(ex.type === 'c' ? 1 : 3).fill('n');
  return { id: uuid(), ex: exId, rest: rest != null ? rest : prev && prev.item.rest != null ? prev.item.rest : null, target: target ? normTarget(target) : null,
    optional: !!(target && target.optional), sets: types.map(type => normSet({ type })) };
}
// Hint shown in an empty set (and used when it is ticked): the set with the same number last time (warm-ups count with
// warm-ups, working sets with working sets), so a ramp is repeated set by set. Past last time's sets: the last set of the same
// kind (this workout, else last time). Never done before: the plan's start weight / rep target. The app never raises the weight by itself.
const pickSet = o => ({ kg: o.kg, reps: o.reps, sec: o.sec, km: o.km, fl: o.fl, band: o.band });
function setHint(w, it, i) {
  const s = it.sets[i], isW = s.type === 'w', prev = prevSession(w, it.ex);
  if (prev) { const ps = prevSetFor(prev.sets, it.sets, i).set; if (ps) return pickSet(ps); }
  for (let j = i - 1; j >= 0; j--) {
    const o = it.sets[j]; if ((o.type === 'w') !== isW) continue;
    if (o.done || ['kg', 'reps', 'sec', 'km', 'fl', 'band'].some(k => o[k] != null)) { const h = o.done ? null : setHint(w, it, j); return h ? Object.assign(h, ...['kg', 'reps', 'sec', 'km', 'fl', 'band'].filter(k => o[k] != null).map(k => ({ [k]: o[k] }))) : pickSet(o); }
    return setHint(w, it, j);
  }
  const last = prev && prev.sets.filter(o => (o.type === 'w') === isW).slice(-1)[0];
  if (last) return pickSet(last);
  if (it.target && !isW && (it.target.kg != null || it.target.rmin != null)) return { kg: it.target.kg, reps: it.target.rmin };
  return null;
}
const restFor = it => it.rest != null ? it.rest : exById(it.ex).type === 'c' ? 0 : fitPref('rest');
function startWorkout(opts) {
  if (activeWorkout()) { ui.wkId = null; ui.view = 'workout'; render(); flash('Najpierw zakończ trwający trening.'); return null; }
  const now = Date.now();
  const w = normWorkout({ id: uuid(), date: todayKey(), name: opts.name || defaultWorkoutName(), startedAt: now, endedAt: 0, planId: opts.planId || null, dayId: opts.dayId || null, items: opts.items || [], createdAt: now, updatedAt: now });
  state.workouts.push(w);
  ui.wkId = null; ui.wkSummary = null; ui.view = 'workout'; ui.mode = 'fit'; prefSet('view:fit', 'workout');
  commit(); scrollTop();
  return w;
}
function startPlan(planId) {
  const p = livePlans().find(x => x.id === planId);
  if (!p || !p.items.length) return;
  startWorkout({ name: p.name, planId: p.id, items: p.items.map(i => newItem(i.ex, i, i.rest)) });
}
// Removes a set at once; "Cofnij" in the toast puts it back where it was.
function deleteSet(itemId, si) {
  const f = findItem(itemId); if (!f || !f.it.sets[si]) return;
  const [gone] = f.it.sets.splice(si, 1); touchW(f.w); commit();
  flash('Usunięto serię.', () => { const g = findItem(itemId); if (!g) return; g.it.sets.splice(Math.min(si, g.it.sets.length), 0, gone); touchW(g.w); commit(); });
}
// Set menu (tap on the set number): set type, or remove the set.
function openSetMenu(itemId, si) {
  const f = findItem(itemId); if (!f) return;
  const s = f.it.sets[si]; if (!s) return;
  ui.stMenu = { itemId, si };
  let n = 0; for (let j = 0; j <= si; j++) if (f.it.sets[j].type !== 'w') n++;
  $('st-eyebrow').textContent = s.type === 'w' ? 'Rozgrzewka' : 'Seria ' + n;
  $('st-title').textContent = exById(f.it.ex).name;
  const DESC = { n: 'liczy się do objętości i planu', w: 'nie liczy się do objętości ani planu', d: 'kolejna seria z mniejszym ciężarem', f: 'seria do upadku mięśniowego' };
  $('st-list').innerHTML = SET_TYPES.map(t => '<button type="button" data-action="st-type" data-t="' + t + '" aria-pressed="' + (s.type === t) + '"><b class="' + t + '">' + (t === 'n' ? (s.type === 'w' ? '1' : n) : t === 'w' ? 'R' : t === 'd' ? 'D' : 'U') + '</b>' + SET_TYPE_L[t] + '<small>' + DESC[t] + '</small></button>').join('');
  openDialog($('dlg-stype'));
}
function findItem(id) { const w = curWorkout(); const it = w && w.items.find(x => x.id === id); return it ? { w, it } : null; }
const SET_FIELDS = { wr: ['kg', 'reps'], r: ['kg', 'reps'], ba: ['band', 'reps'], bo: ['band', 'reps'], t: ['sec'], c: ['sec', 'km', 'fl'] };
const bandDot = (k, faint) => '<i class="bdot' + (faint ? ' faint' : '') + '" style="--bc:' + (BAND_C[k] || 'transparent') + '"></i>';
function setComplete(s, type) { return type === 'wr' || type === 'r' || isBand(type) ? s.reps > 0 : type === 't' ? s.sec > 0 : s.sec > 0 || s.km > 0 || s.fl > 0; }
function tickSet(itemId, si) {
  const f = findItem(itemId); if (!f) return;
  const { w, it } = f, s = it.sets[si], ex = exById(it.ex);
  if (s.done) { s.done = false; touchW(w); commit(); return; }
  Object.assign(s, filledSet(w, it, si));
  if (!setComplete(s, ex.type)) {
    if (ex.type === 'c') { openSetDialog(itemId, si); return; }
    const inp = document.querySelector('input[data-set-f="' + (ex.type === 't' ? 'sec' : 'reps') + '"][data-item="' + itemId + '"][data-si="' + si + '"]');
    if (inp) { inp.focus(); selectAll(inp); }
    flash(ex.type === 't' ? 'Wpisz czas.' : 'Wpisz liczbę powtórzeń.'); return;
  }
  s.done = true; touchW(w, it); commit();
  if (!w.endedAt) Rest.start(restFor(it), ex.name);
}
// A set as ticking it would save it: empty fields taken from the hint, bodyweight sets without added kg get 0 kg.
function filledSet(w, it, si) {
  const s = { ...it.sets[si] }, type = exById(it.ex).type, h = setHint(w, it, si);
  if (h) for (const k of SET_FIELDS[type]) if (s[k] == null && h[k] != null) s[k] = h[k];
  if (type === 'r' && s.kg == null) s.kg = 0;
  return s;
}

/* Finishing a workout */
// Sets not ticked (skipped optional exercises left out, they are dropped quietly): per exercise each set as "✓" would save it,
// and whether it can be saved at all (a set without reps / time cannot).
function undoneSets(w) {
  const out = [];
  for (const it of w.items) {
    if (it.optional && !it.sets.some(s => s.done)) continue;
    const type = exById(it.ex).type, sets = [];
    let n = 0;
    it.sets.forEach((s, i) => {
      if (s.type !== 'w') n++;
      if (s.done) return;
      const f = filledSet(w, it, i);
      sets.push({ i, label: type === 'c' ? '' : s.type === 'w' ? 'R' : String(n), set: f, ok: setComplete(f, type) });
    });
    if (sets.length) out.push({ it, type, sets });
  }
  return out;
}
// "Zakończ trening" with unticked sets: list them and ask: back to the workout, drop them, or tick them all.
function openFinish(w) {
  const list = undoneSets(w), st = wStats(w), n = list.reduce((t, x) => t + x.sets.length, 0), ok = list.reduce((t, x) => t + x.sets.filter(s => s.ok).length, 0);
  $('wf-title').textContent = 'Niepotwierdzone serie (' + n + ')';
  $('wf-sub').textContent = 'Te serie nie mają „✓”. Co z nimi zrobić?';
  $('wf-list').innerHTML = list.map(x => '<div class="wf-ex"><b>' + esc(exById(x.it.ex).name) + '</b>' +
    x.sets.map(s => '<div class="wf-set' + (s.ok ? '' : ' empty') + '">' + (s.label ? '<span class="n' + (s.label === 'R' ? ' w' : '') + '">' + s.label + '</span>' : '') +
      '<span>' + (s.ok ? esc(setText(s.set, x.type, x.it.ex)) : 'pusta') + '</span></div>').join('') + '</div>').join('');
  const done = st.sets + st.cardio;
  $('wf-acts').innerHTML = (ok ? '<button type="button" class="btn primary" data-action="wf-confirm">✓ Zatwierdź ' + (ok === n ? 'wszystkie' : ok) + ' i zakończ' + '</button>' +
      (ok < n ? '<small class="muted">Puste serie (' + (n - ok) + ') zostaną pominięte.</small>' : '') : '') +
    (done ? '<button type="button" class="btn" data-action="wf-drop">Odrzuć niepotwierdzone i zakończ</button>' : '') +
    '<button type="button" class="btn ghost" data-action="dlg-close">Wróć do treningu</button>';
  openDialog($('dlg-wkfin'));
}
// Ends the workout: skipped optional exercises dropped, unticked sets ticked (confirmAll, those that can be) or dropped.
function finishWorkout(w, confirmAll) {
  if (confirmAll) for (const x of undoneSets(w)) for (const s of x.sets) if (s.ok) Object.assign(x.it.sets[s.i], s.set, { done: true });
  w.items = w.items.filter(it => !(it.optional && !it.sets.some(s => s.done)));
  for (const it of w.items) it.sets = it.sets.filter(s => s.done);
  w.items = w.items.filter(it => it.sets.length);
  if (!w.items.length) { w.deleted = true; touchW(w); Rest.stop(); commit(); flash('Usunięto pusty trening.'); return; }
  w.endedAt = Date.now(); touchW(w);
  const plan = w.planId && livePlans().find(p => p.id === w.planId), diff = plan && planDiff(plan, w);
  ui.wkSummary = { id: w.id, recs: workoutRecords(state, w, id => exById(id).type), diff: diff && (diff.added.length || diff.missing.length) ? { planId: plan.id, ...diff } : null };
  ui.wkId = w.id; Rest.stop(); commit(); scrollTop();
  openWkSum(w, ui.wkSummary.recs);
}
function recText(r) {
  return exById(r.ex).name + ' · ' + (r.kind === '1RM' ? 'szac. 1RM ' + fmtW(Math.round(r.value * 10) / 10) + ' kg' : r.kind === 'kg' ? 'ciężar ' + fmtW(r.value) + ' kg' : r.kind === 'reps' ? r.value + ' powt.' : r.kind === 'band' ? setText({ band: r.band, reps: r.value }, exById(r.ex).type) : r.kind === 'sec' ? fmtSec(r.value) : r.kind === 'fl' ? distText(r.value, CARDIO_UNITS.fl) : 'dystans ' + distText(r.value, profOf(r.ex)));
}
// Shown once, right after "Zakończ trening": the numbers, the muscle groups that worked (working sets each), records,
// how many workouts this week, and the volume against the last workout from the same plan.
function openWkSum(w, recs) {
  const st = wStats(w), groups = new Map();
  for (const it of w.items) {
    const ex = exById(it.ex), g = groups.get(ex.group) || { sets: 0, sec: 0 };
    if (ex.type === 'c') g.sec += it.sets.reduce((t, s) => t + (s.sec || 0), 0); else g.sets += workSets(it.sets).length;
    groups.set(ex.group, g);
  }
  const gl = [...groups].filter(([k, g]) => g.sets || g.sec || k === 'kardio').sort((a, b) => b[1].sets - a[1].sets);
  const mon = addDays(w.date, -((parseKey(w.date).getDay() + 6) % 7)), nWeek = liveWorkouts(state).filter(o => o.endedAt && o.date >= mon && o.date <= w.date).length;
  const prev = w.planId && liveWorkouts(state).filter(o => o.id !== w.id && o.endedAt && o.planId === w.planId && (o.date < w.date || (o.date === w.date && o.startedAt < w.startedAt))).sort(workoutOrder)[0];
  const pv = prev && wStats(prev).volume, dv = pv && st.volume ? Math.round((st.volume / pv - 1) * 100) : null;
  $('ws-eyebrow').textContent = recs.length ? 'Trening zakończony · ' + (recs.length === 1 ? 'nowy rekord' : recs.length + (recs.length % 10 >= 2 && recs.length % 10 <= 4 && (recs.length % 100 < 12 || recs.length % 100 > 14) ? ' nowe rekordy' : ' nowych rekordów')) : 'Trening zakończony';
  $('ws-name').textContent = w.name;
  $('ws-body').innerHTML = '<div class="ws-stats"><div><span>Czas</span><b class="num">' + fmtDur(st.dur) + '</b></div><div><span>Ćwiczenia</span><b class="num">' + st.exercises + '</b></div>' +
      (st.sets ? '<div><span>Serie</span><b class="num">' + st.sets + '</b></div>' : '') + (st.volume ? '<div><span>Objętość</span><b class="num">' + fmt(st.volume) + '<small> kg</small></b></div>' : st.km ? '<div><span>Dystans</span><b class="num">' + fmt(st.km, st.km % 1 ? 1 : 0) + '<small> km</small></b></div>' : '') + '</div>' +
    (gl.length ? '<div class="ws-sec"><span class="eyebrow">Pracowały</span><div class="ws-groups">' + gl.map(([k, g]) => '<span class="pg">' + groupIcon(k) + GROUP_L[k] + '<small>' + (g.sets ? plSerie(g.sets) : g.sec ? durText(g.sec) : '') + '</small></span>').join('') + '</div></div>' : '') +
    (recs.length ? '<div class="ws-sec"><span class="eyebrow">Rekordy</span>' + recs.map(r => '<span class="pr">★ ' + esc(recText(r)) + '</span>').join('') + '</div>' : '') +
    '<div class="ws-note muted">' + nWeek + '. trening w tym tygodniu' + (dv != null ? ' · objętość ' + (dv > 0 ? '+' : dv < 0 ? '−' : '±') + Math.abs(dv) + '% względem poprzedniego razu z tym planem' : '') + '</div>';
  openDialog($('dlg-wksum'));
}

/* Rest timer: an end timestamp (survives reloads and the app going to the background). */
const Rest = {
  endAt: 0, total: 0, label: '', fired: false, timer: null, ctx: null,
  load() {
    try { const r = JSON.parse(prefGet('rest-timer') || 'null'); if (r && r.endAt > Date.now() - 60000) Object.assign(this, { endAt: r.endAt, total: r.total, label: r.label || '', fired: r.endAt <= Date.now() }); } catch (e) { }
    this.tick();
  },
  save() { prefSet('rest-timer', JSON.stringify(this.endAt ? { endAt: this.endAt, total: this.total, label: this.label } : null)); },
  start(sec, label) {
    if (!(sec > 0)) { this.stop(); return; }
    this.unlock();
    Object.assign(this, { endAt: Date.now() + sec * 1000, total: sec, label: label || '', fired: false, pipAt: null });
    this.save(); this.tick();
  },
  add(d) {
    if (!this.endAt) return;
    const now = Date.now();
    if (this.endAt <= now) { if (d > 0) this.start(d, this.label); return; }
    this.endAt = Math.max(now + 1000, this.endAt + d * 1000); this.total = Math.max(1, this.total + d);
    this.save(); this.tick();
  },
  stop() { this.endAt = 0; this.save(); this.tick(); },
  unlock() {   // audio may only start from a user gesture: create/resume the context while handling the tap
    if (fitPref('alert') === 'none' || fitPref('alert') === 'vibrate') return;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!this.ctx) this.ctx = new AC(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { }
  },
  sound() { const a = fitPref('alert'); return (a === 'both' || a === 'sound') && this.ctx; },
  // One strike of a small bell: a few inharmonic partials with a fast attack and a long exponential decay.
  bell(t, f, vol) {
    const c = this.ctx, out = c.createGain();
    out.gain.value = vol; out.connect(c.destination);
    for (const [ratio, amp, decay] of [[1, 1, 1.4], [2.76, 0.45, 0.8], [5.4, 0.25, 0.45], [8.93, 0.12, 0.25]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * ratio;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.05);
    }
  },
  ring() {   // "dryń-dryń": two quick double strikes
    if (!this.sound()) return;
    try { if (this.ctx.state !== 'running') this.ctx.resume(); const t0 = this.ctx.currentTime + 0.02; [0, 0.16, 0.6, 0.76].forEach((dt, i) => this.bell(t0 + dt, i % 2 ? 1320 : 1046, 0.55)); } catch (e) { }
  },
  pip() {   // countdown tick at 3, 2, 1 s
    if (!this.sound()) return;
    try { const c = this.ctx, t = c.currentTime + 0.01, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.14); } catch (e) { }
  },
  alert() {
    const a = fitPref('alert');
    if ((a === 'both' || a === 'vibrate') && navigator.vibrate) { try { navigator.vibrate([300, 120, 300, 120, 500]); } catch (e) { } }
    this.ring();
  },
  tick() {
    clearTimeout(this.timer);
    const bar = $('rest-bar');
    if (!this.endAt) {   // no rest: while a workout runs the bar stays, with the last exercise
      const w = activeWorkout();
      bar.hidden = !w; bar.classList.add('idle'); bar.classList.remove('over');
      if (w) { const [l, n] = lastItemText(w); $('rest-label').textContent = l; $('rest-time').textContent = n; }
      return;
    }
    const leftMs = this.endAt - Date.now(), left = Math.ceil(leftMs / 1000);
    if (leftMs <= -60000) { this.stop(); return; }   // the count is over a minute after the end
    if (leftMs <= 0 && !this.fired) { this.fired = true; if (leftMs > -4000) this.alert(); }   // don't ring for a timer that ended while the app was away
    if (leftMs > 0 && left <= 3 && this.total > 5 && this.pipAt !== left && left * 1000 - leftMs < 400) { this.pipAt = left; this.pip(); }
    bar.hidden = false; bar.classList.remove('idle');
    bar.classList.toggle('over', leftMs <= 0);
    $('rest-label').textContent = leftMs > 0 ? 'Przerwa' : 'Koniec przerwy';
    $('rest-time').textContent = leftMs > 0 ? fmtSec(left) : '+' + fmtSec(-leftMs / 1000);
    $('rest-prog').style.width = Math.min(100, Math.max(0, (1 - leftMs / 1000 / this.total) * 100)).toFixed(1) + '%';
    this.timer = setTimeout(() => this.tick(), 250);
  }
};

const iconSVG = (ic, h) => { const [vb, body] = Array.isArray(ic) ? ic : ['0 0 24 24', ic]; const [, , w, hh] = vb.split(' ').map(Number); return '<svg viewBox="' + vb + '" width="' + Math.round(h * w / hh) + '" height="' + h + '" aria-hidden="true">' + body + '</svg>'; };
/* Muscle-group icons: a small body seen from the front or back, the trained part filled in the group's colour
   (the rest takes the button's text colour, faded, so it works in both themes and when selected). Cardio: a heart. */
const BODY = {
  head: '<circle cx="12" cy="3.6" r="2.4"/>',
  sh: '<ellipse cx="7.2" cy="8.9" rx="2" ry="1.7"/><ellipse cx="16.8" cy="8.9" rx="2" ry="1.7"/>',
  chest: '<rect x="8.4" y="7.9" width="3.4" height="4.5" rx="1.3"/><rect x="12.2" y="7.9" width="3.4" height="4.5" rx="1.3"/>',
  abs: '<rect x="9.3" y="12.8" width="5.4" height="5.6" rx="1.1"/>',
  back: '<path d="M8.4 7.9h7.2l-.7 10.5H9.1z"/>',
  uarm: '<rect x="4.6" y="10.6" width="2.5" height="5.4" rx="1.2"/><rect x="16.9" y="10.6" width="2.5" height="5.4" rx="1.2"/>',
  farm: '<rect x="4" y="16.4" width="2.3" height="5" rx="1.1"/><rect x="17.7" y="16.4" width="2.3" height="5" rx="1.1"/>',
  hips: '<rect x="8.7" y="18.7" width="6.6" height="3.3" rx="1.3"/>',
  thigh: '<rect x="8.7" y="22.3" width="3.1" height="5.1" rx="1.3"/><rect x="12.2" y="22.3" width="3.1" height="5.1" rx="1.3"/>',
  calf: '<rect x="9" y="27.8" width="2.6" height="4" rx="1.2"/><rect x="12.4" y="27.8" width="2.6" height="4" rx="1.2"/>'
};
const GROUP_ICON = {   // [view, highlighted part, colour]
  klatka: ['f', 'chest', '#e5533d'], plecy: ['b', 'back', '#2f7bd8'], barki: ['f', 'sh', '#f29d38'], biceps: ['f', 'uarm', '#9b59d0'],
  triceps: ['b', 'uarm', '#c94fa0'], przedramiona: ['f', 'farm', '#b07c3c'], 'uda-przod': ['f', 'thigh', '#18a37a'], 'uda-tyl': ['b', 'thigh', '#0f9aa0'],
  posladki: ['b', 'hips', '#e06aa0'], lydki: ['b', 'calf', '#7c9a2e'], brzuch: ['f', 'abs', '#e0b12a']
};
function groupIcon(k) {
  if (k === 'kardio') return '<svg viewBox="0 0 24 32" width="24" height="32" aria-hidden="true"><path fill="#e23b4e" d="M12 26.5S3.5 21 3.5 14.6A4.6 4.6 0 0 1 12 12a4.6 4.6 0 0 1 8.5 2.6C20.5 21 12 26.5 12 26.5z"/><path d="M5 18.5h4l1.5-3 2.5 6 1.6-3H19" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const [view, part, color] = GROUP_ICON[k];
  const parts = view === 'f' ? ['head', 'sh', 'chest', 'abs', 'uarm', 'farm', 'hips', 'thigh', 'calf'] : ['head', 'sh', 'back', 'uarm', 'farm', 'hips', 'thigh', 'calf'];
  return '<svg viewBox="0 0 24 32" width="24" height="32" aria-hidden="true"><g fill="currentColor" fill-opacity=".3">' + parts.filter(p => p !== part).map(p => BODY[p]).join('') + '</g><g fill="' + color + '">' + BODY[part] + '</g></svg>';
}
/* Filters + exercise lists (picker and library share them) */
function filterHTML(f, action) {
  const all = exList(), inGroup = f.group ? all.filter(x => x.group === f.group) : all;
  const g = '<div class="fsel grpsel" role="group" aria-label="Partia mięśni lub kardio (kliknij ponownie, aby pokazać wszystkie)">' +
    EX_GROUPS.map(([k, l]) => '<button type="button" data-action="' + action + '" data-k="group" data-v="' + k + '" aria-pressed="' + (f.group === k) + '">' + groupIcon(k) + '<span>' + l + '</span></button>').join('') + '</div>';
  const e = '<div class="fsel eqsel" role="group" aria-label="Sprzęt (kliknij ponownie, aby pokazać każdy)">' +
    EX_EQUIP.map(([k, l]) => { const n = inGroup.filter(x => x.equip === k).length; return '<button type="button" data-action="' + action + '" data-k="equip" data-v="' + k + '" aria-pressed="' + (f.equip === k) + '"' + (n || f.equip === k ? '' : ' disabled') + '>' + iconSVG(EQUIP_ICON[k], 24) + '<span>' + l + '</span></button>'; }).join('') + '</div>';
  return g + e;
}
// Exercises done last come first (within each muscle group when the whole list is shown), never done ones after them by group and name.
function filterExercises(f) {
  const rank = exLastDone(state), rk = x => rank.has(x.id) ? rank.get(x.id) : Infinity, grp = x => EX_GROUPS.findIndex(g => g[0] === x.group), grouped = !f.q && !f.group && !f.equip;
  const toks = fold(f.q || '').split(' ').filter(Boolean);
  return exList().filter(x => (!f.group || x.group === f.group) && (!f.equip || x.equip === f.equip) &&
    (!toks.length || (n => toks.every(t => n.includes(t)))(fold(x.name + ' ' + GROUP_L[x.group] + ' ' + EQUIP_L[x.equip]))))
    .sort((a, b) => { const ra = rk(a), rb = rk(b), byRank = ra === rb ? 0 : ra - rb, byGroup = grp(a) - grp(b);
      return (grouped ? byGroup || byRank : byRank || byGroup) || a.name.localeCompare(b.name, 'pl'); });
}
function lastUse(exId) { const s = exerciseSessions(state, exId, null)[0]; if (!s) return null; const type = exById(exId).type; return { date: s.date, text: setText(bestSet(s.sets, type), type, exId) }; }
function recentExIds(limit) {
  const out = [];
  for (const w of liveWorkouts(state).slice().sort(workoutOrder)) for (const it of w.items) if (!out.includes(it.ex) && !exById(it.ex).missing) { out.push(it.ex); if (out.length >= limit) return out; }
  return out;
}
function exRowHTML(x, opts) {
  const lu = lastUse(x.id), sel = opts.sel;
  return '<button type="button" class="xr' + (opts.lib ? ' lib' : '') + '" data-action="' + opts.action + '" data-ex="' + esc(x.id) + '"' + (sel ? ' aria-selected="' + sel.includes(x.id) + '"' : '') + '>' +
    (opts.lib ? '' : '<span class="xc" aria-hidden="true">' + (sel && sel.includes(x.id) ? (sel.length > 1 ? sel.indexOf(x.id) + 1 : '✓') : '') + '</span>') +
    '<span class="xn">' + (x.builtin ? '' : '<span class="tag">własne</span>') + esc(x.name) + '</span>' +
    '<span class="xl">' + (lu ? '<b>' + esc(lu.text) + '</b>' + shortDate(lu.date) : '') + '</span>' +
    '<span class="xm">' + exMeta(x) + '</span></button>';
}
function exListHTML(f, opts) {
  const list = filterExercises(f);
  if (!list.length) return '<div class="empty">Nic nie znaleziono. Możesz dodać własne ćwiczenie.</div>';
  let h = '';
  if (!f.q && !f.group && !f.equip) {
    const rec = recentExIds(opts.lib ? 15 : 8);   // the Ćwiczenia tab shows more than the exercise picker
    if (rec.length) h += '<div class="xp-sub">Ostatnio</div>' + rec.map(id => exRowHTML(exById(id), opts)).join('');
    let g = null;
    for (const x of list) { if (x.group !== g) { g = x.group; h += '<div class="xp-sub">' + GROUP_L[g] + '</div>'; } h += exRowHTML(x, opts); }
    return h;
  }
  return list.map(x => exRowHTML(x, opts)).join('');
}
function openPicker(target, extra) {
  ui.xp = Object.assign({ target, sel: [], q: '', group: '', equip: '' }, extra || {});
  $('xp-search').value = '';
  $('xp-eyebrow').textContent = target === 'plan' ? 'Dodaj do planu' : 'Dodaj do treningu';
  renderPicker(); openDialog($('dlg-expick'));
}
function renderPicker() {
  const xp = ui.xp; if (!xp) return;
  $('xp-filters').innerHTML = filterHTML(xp, 'xp-filter');
  $('xp-list').innerHTML = exListHTML(xp, { action: 'xp-toggle', sel: xp.sel });
  $('xp-ok').disabled = !xp.sel.length;
  $('xp-ok').textContent = xp.sel.length ? 'Dodaj (' + xp.sel.length + ')' : 'Dodaj';
}
function confirmPicker() {
  const xp = ui.xp; if (!xp || !xp.sel.length) return;
  closeDialog($('dlg-expick'));
  if (xp.target === 'plan') {
    const d = ui.planDraft; if (!d) return;
    for (const id of xp.sel) d.items.push({ ex: id, sets: exById(id).type === 'c' ? 1 : 3, reps: exById(id).type === 'wr' ? '8–12' : isBand(exById(id).type) ? '10–15' : '', kg: '', rest: null, optional: false });
    renderPlans();
  } else {
    let w = curWorkout();
    if (!w) w = startWorkout({});
    if (!w) return;
    for (const id of xp.sel) w.items.push(newItem(id, null, null));
    touchW(w, w.items[w.items.length - 1]); commit();
    requestAnimationFrame(() => { const all = document.querySelectorAll('#workout-content .wx'), el = all[all.length - 1]; if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  }
  ui.xp = null;
}

// A value typed into a set row: saved as you type, without re-rendering (the field keeps focus). A done set that loses its reps/time is unticked.
function setFieldInput(el) {
  const f = findItem(el.dataset.item), k = el.dataset.setF; if (!f) return;
  const s = f.it.sets[+el.dataset.si], type = exById(f.it.ex).type; if (!s) return;
  let v = numOrNull(el.value);
  if (v != null && v < 0) v = null;
  if (k !== 'kg' && v != null) v = Math.round(v);
  if (k === 'kg' && v == null && type === 'r' && s.done) v = 0;
  s[k] = v;
  if (s.done && !setComplete(s, type)) { s.done = false; const row = el.closest('.ws.row'); if (row) { row.classList.remove('done'); const ck = row.querySelector('.ck'); if (ck) ck.setAttribute('aria-pressed', 'false'); } }
  touchW(f.w, v != null ? f.it : null); quietSave();
}
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.setF) { ev.preventDefault(); ev.target.blur(); } });

/* Set dialog: big steppers for weight/reps (or time/distance) */
function openSetDialog(itemId, si, focus) {
  const f = findItem(itemId); if (!f) return;
  const { w, it } = f, s = it.sets[si], ex = exById(it.ex), h = setHint(w, it, si) || {};
  ui.setEd = { itemId, si, type: s.type };
  const v = k => s[k] != null ? s[k] : h[k] != null ? h[k] : '';
  $('ds-eyebrow').textContent = ex.type === 'c' ? 'Kardio' + (it.sets.length > 1 ? ' · odcinek ' + (si + 1) + ' z ' + it.sets.length : '') : 'Seria ' + (si + 1) + ' z ' + it.sets.length + (it.target ? ' · cel ' + targetText(it.target) : '');
  $('ds-type').hidden = ex.type === 'c';
  $('ds-title').textContent = ex.name;
  const prev = prevSession(w, it.ex), ps = prev && (prev.sets[si] || prev.sets[prev.sets.length - 1]);
  $('ds-prev').textContent = ps ? 'Ostatnio (' + shortDate(prev.date) + '): ' + prev.sets.map(x => setText(x, ex.type, it.ex)).join(', ') : 'Pierwszy raz';
  const step = fitPref('step');
  const stp = (id, label, val, d, extra, chips) => '<div class="stp"><div class="stp-l"><span>' + label + '</span>' + (extra || '') + '</div>' +
    '<button type="button" data-action="stp" data-f="' + id + '" data-d="' + (-d) + '" aria-label="' + label + ' mniej">−</button>' +
    '<input type="text" inputmode="decimal" id="' + id + '" value="' + esc(val === '' ? '' : String(val).replace('.', ',')) + '" autocomplete="off" aria-label="' + label + '">' +
    '<button type="button" data-action="stp" data-f="' + id + '" data-d="' + d + '" aria-label="' + label + ' więcej">+</button>' +
    (chips && chips.length ? '<div class="quick">' + chips.map(c => '<button type="button" data-action="stp-set" data-f="' + id + '" data-v="' + c + '">' + String(c).replace('.', ',') + '</button>').join('') + '</div>' : '') + '</div>';
  const recentKg = () => { const out = []; for (const ss of exerciseSessions(state, it.ex, null)) for (const x of ss.sets) if (x.kg > 0 && !out.includes(x.kg)) out.push(x.kg); return out.slice(0, 6).sort((a, b) => a - b); };
  let html = '';
  if (ex.type === 'wr') html = stp('ds-kg', 'Ciężar (kg)', v('kg'), step, '', recentKg()) + stp('ds-reps', 'Powtórzenia', v('reps'), 1, '', [5, 6, 8, 10, 12, 15]);
  else if (ex.type === 'r') html = stp('ds-reps', 'Powtórzenia', v('reps'), 1, '', [5, 8, 10, 12, 15, 20]) + stp('ds-kg', 'Dodatkowe obciążenie (kg)', v('kg') || '', step, '<span>0 = masa ciała</span>');
  else if (ex.type === 't') html = stp('ds-sec', 'Czas (sekundy)', v('sec'), 5, '', [20, 30, 45, 60, 90, 120]);
  else if (isBand(ex.type)) { ui.setEd.band = s.band || (s.done ? null : h.band) || null; html = '<div class="stp ds-bands"><div class="stp-l"><span>Guma</span><span>' + (ex.type === 'ba' ? 'asysta: lżejsza = postęp' : 'opór: mocniejsza = postęp') + '</span></div><div class="bands" id="ds-bands"></div></div>' + stp('ds-reps', 'Powtórzenia', v('reps'), 1, '', [6, 8, 10, 12, 15, 20]); }
  else {
    const prof = profOf(it.ex), sec = v('sec'), km = v(prof.dist === 'fl' ? 'fl' : 'km'), m = prof.dist === 'm', fl = prof.dist === 'fl';
    html = '<div class="stp"><div class="stp-l"><span>Czas</span><span>minuty : sekundy</span></div>' +
      '<button type="button" data-action="stp" data-f="ds-min" data-d="-1" aria-label="Minuta mniej">−</button>' +
      '<div class="tm"><input type="text" inputmode="numeric" id="ds-min" value="' + (sec !== '' ? Math.floor(sec / 60) : '') + '" autocomplete="off" aria-label="Minuty"><b>:</b><input type="text" inputmode="numeric" id="ds-s" value="' + (sec !== '' ? String(sec % 60).padStart(2, '0') : '') + '" autocomplete="off" placeholder="00" aria-label="Sekundy"></div>' +
      '<button type="button" data-action="stp" data-f="ds-min" data-d="1" aria-label="Minuta więcej">+</button>' +
      '<div class="quick">' + [10, 15, 20, 30, 45, 60].map(c => '<button type="button" data-action="stp-set" data-f="ds-min" data-v="' + c + '">' + c + ' min</button>').join('') + '</div></div>' +
      (fl ? stp('ds-dist', 'Piętra', km, 1, '<span>opcjonalnie</span>', [10, 20, 30, 50, 100])
        : stp('ds-dist', 'Dystans (' + (m ? 'm' : 'km') + ')', km === '' ? '' : m ? Math.round(km * 1000) : Math.round(km * 100) / 100, m ? 100 : 0.5, '<span>opcjonalnie</span>',
          prof.pace === '500' ? [500, 1000, 2000, 5000] : m ? [200, 500, 1000, 1500] : [1, 3, 5, 10])) +
      '<div class="ds-pace" id="ds-pace"></div>';
  }
  $('ds-fields').innerHTML = html;
  if (isBand(ex.type)) renderDsBands(ex.type);
  ui.setEd.prof = ex.type === 'c' ? profOf(it.ex) : null; updateDsPace();
  renderSetType();
  $('ds-msg').textContent = '';
  $('ds-done').textContent = s.done ? 'Zapisz' : '✓ Zrobione';
  $('ds-save').hidden = s.done;
  openDialog($('dlg-set'));
  const fi = $(focus || (ex.type === 'wr' || ex.type === 'r' || isBand(ex.type) ? 'ds-reps' : ex.type === 't' ? 'ds-sec' : 'ds-min'));
  if (fi) { fi.focus(); selectAll(fi); }   // inside the tap, so iOS shows the keyboard
}
function dsCardio() {   // the cardio fields of the set dialog -> { sec, km } or { sec, fl }
  const n = id => $(id) ? numOrNull($(id).value) : null, mi = n('ds-min'), se = n('ds-s'), d = n('ds-dist'), prof = ui.setEd && ui.setEd.prof;
  const sec = mi == null && se == null ? null : Math.round((mi || 0) * 60 + (se || 0));
  return prof && prof.dist === 'fl' ? { sec, fl: d } : { sec, km: d == null ? null : prof && prof.dist === 'm' ? d / 1000 : d };
}
function updateDsPace() {
  const el = $('ds-pace'); if (!el || !ui.setEd || !ui.setEd.prof) return;
  const c = dsCardio(), t = cardioPace(c.sec, cAmt(c, ui.setEd.prof), ui.setEd.prof);
  el.innerHTML = t ? (ui.setEd.prof.pace === 'kmh' ? 'Średnia prędkość: ' : 'Tempo: ') + '<b>' + t + '</b>' : '<span class="muted">Tempo pojawi się po wpisaniu czasu i ' + (ui.setEd.prof.dist === 'fl' ? 'pięter' : 'dystansu') + '.</span>';
}
// The band cell of a set row: only the band colour is chosen (reps stay in their own field).
function openBandPick(itemId, si) {
  const f = findItem(itemId); if (!f) return;
  const s = f.it.sets[si]; if (!s) return;
  const type = exById(f.it.ex).type, h = s.band ? null : setHint(f.w, f.it, si), cur = s.band || (h && h.band) || (type === 'ba' ? 'none' : null);
  ui.bandPick = { itemId, si };
  let n = 0; for (let j = 0; j <= si; j++) if (f.it.sets[j].type !== 'w') n++;
  $('bp-eyebrow').textContent = 'Guma · ' + (s.type === 'w' ? 'rozgrzewka' : 'seria ' + n);
  $('bp-title').textContent = exById(f.it.ex).name;
  const keys = fitPref('bands').filter(k => BAND_L[k]); if (BAND_L[cur] && !keys.includes(cur)) keys.push(cur);
  $('bp-list').innerHTML = (type === 'ba' ? '<button type="button" data-action="bp-pick" data-b="none" aria-pressed="' + (cur === 'none') + '">' + bandDot('') + 'bez gumy</button>' : '') +
    keys.map(k => '<button type="button" data-action="bp-pick" data-b="' + k + '" aria-pressed="' + (cur === k) + '">' + bandDot(k) + BAND_L[k] + '</button>').join('');
  openDialog($('dlg-band'));
}
// Band choice in the set dialog: your bands, lightest first (plus the one this set has, if you no longer list it); assisted: "bez gumy" too.
function renderDsBands(type) {
  const ed = ui.setEd, keys = fitPref('bands').filter(k => BAND_L[k]);
  if (BAND_L[ed.band] && !keys.includes(ed.band)) keys.push(ed.band);
  $('ds-bands').innerHTML = (type === 'ba' ? '<button type="button" data-action="ds-band" data-b="none" aria-pressed="' + (!ed.band || ed.band === 'none') + '">' + bandDot('', false) + 'bez gumy</button>' : '') +
    keys.map(k => '<button type="button" data-action="ds-band" data-b="' + k + '" aria-pressed="' + (ed.band === k) + '">' + bandDot(k) + BAND_L[k] + '</button>').join('');
}
function renderSetType() {
  $('ds-type').innerHTML = SET_TYPES.map(t => '<button type="button" data-action="ds-type" data-t="' + t + '" aria-pressed="' + (ui.setEd.type === t) + '">' + SET_TYPE_L[t] + '</button>').join('');
}
function saveSetDialog(markDone) {
  const ed = ui.setEd, f = ed && findItem(ed.itemId); if (!f) return;
  const { w, it } = f, s = it.sets[ed.si], ex = exById(it.ex);
  const val = id => $(id) ? numOrNull($(id).value) : null;
  const nv = { type: ed.type };
  if (ex.type === 'wr' || ex.type === 'r') { nv.kg = val('ds-kg'); nv.reps = val('ds-reps'); if (ex.type === 'r' && nv.kg == null) nv.kg = 0; }
  else if (ex.type === 't') nv.sec = val('ds-sec');
  else if (isBand(ex.type)) { nv.band = ed.band || null; nv.reps = val('ds-reps'); }
  else Object.assign(nv, dsCardio());
  for (const k in nv) if (typeof nv[k] === 'number' && nv[k] < 0) { $('ds-msg').textContent = 'Wartości nie mogą być ujemne.'; return; }
  if (nv.reps != null) nv.reps = Math.round(nv.reps);
  const wasDone = s.done;
  Object.assign(s, nv);
  if (markDone || wasDone) {
    if (!setComplete(s, ex.type)) { $('ds-msg').textContent = ex.type === 't' ? 'Podaj czas.' : ex.type === 'c' ? (profOf(it.ex).dist === 'fl' ? 'Podaj czas albo piętra.' : 'Podaj czas albo dystans.') : 'Podaj liczbę powtórzeń.'; return; }
    s.done = true;
  }
  touchW(w, it); closeDialog($('dlg-set')); ui.setEd = null; commit();
  if (markDone && !wasDone && !w.endedAt) Rest.start(restFor(it), ex.name);
}

/* Workout screen */
function renderWorkout() {
  prevMemo = new Map();
  const w = curWorkout(), el = $('workout-content');
  if (!w) { el.innerHTML = startHTML(); return; }
  const st = wStats(w), active = !w.endedAt;
  let h = '';
  const sm = ui.wkSummary && ui.wkSummary.id === w.id ? ui.wkSummary : null;
  const pd = sm && sm.diff, dplan = pd && livePlans().find(p => p.id === pd.planId);
  if (dplan) h += '<div class="wk-diff"><b>Ćwiczenia różnią się od planu „' + esc(dplan.name) + '”</b>' +
    (pd.added.length ? '<span class="add">+ dodane: ' + esc(pd.added.map(x => exById(x).name).join(', ')) + '</span>' : '') +
    (pd.missing.length ? '<span class="miss">− pominięte: ' + esc(pd.missing.map(x => exById(x).name).join(', ')) + '</span>' : '') +
    '<div class="row"><button type="button" class="btn sm primary" data-action="plan-apply">Zaktualizuj plan</button><button type="button" class="btn sm" data-action="plan-fork">Utwórz nowy plan</button><button type="button" class="btn sm ghost" data-action="plan-keep">Zostaw plan</button></div></div>';
  const plan = w.planId && livePlans().find(p => p.id === w.planId);
  h += '<div class="wk-head">' +
    '<input type="text" class="wk-name" data-wk="name" value="' + esc(w.name) + '" maxlength="80" aria-label="Nazwa treningu" placeholder="Trening">' +
    '<div class="wk-meta">' + (active ? '<span class="tag">trwa</span><span>start ' + hhmm(w.startedAt) + '</span>' : '<input type="date" data-wk="date" value="' + w.date + '" aria-label="Data treningu">') +
    (plan ? '<span>Plan: ' + esc(plan.name) + '</span>' : '') + (active ? '<button type="button" class="wk-share" data-action="wk-share">' + ICONS.share + 'Udostępnij</button>' : '') + '</div>' +
    '<div class="wk-stats"><div><span>Czas</span><b class="num" id="wk-elapsed">' + (active ? clockText(Date.now() - w.startedAt) : fmtDur(st.dur)) + '</b></div>' +
    (st.cardio && !st.sets ? (st.fl && !st.km ? '<div><span>Piętra</span><b class="num">' + fmt(st.fl, st.fl % 1 ? 1 : 0) + '</b></div>' : '<div><span>Dystans</span><b class="num">' + fmt(st.km, st.km % 1 ? 1 : 0) + '<small style="font-size:13px"> km</small></b></div>') : '<div><span>Serie</span><b class="num">' + st.sets + '</b></div>') + (st.cardio && !st.sets ? '<div><span>Czas kardio</span><b class="num">' + durText(st.cardioSec) + '</b></div>' : !st.volume && w.items.some(it => isBand(exById(it.ex).type)) ? '<div><span>Powtórzenia</span><b class="num">' + w.items.reduce((t, it) => t + workSets(it.sets).reduce((a, s) => a + (s.reps || 0), 0), 0) + '</b></div>'   // band workout: no kg to add up
      : '<div><span>Objętość</span><b class="num">' + fmt(st.volume) + '<small style="font-size:13px"> kg</small></b></div>') + '</div>' +
    (active ? '<div class="row wk-end"><button type="button" class="btn wk-cancel" data-action="wk-discard" data-arm-label="Usunąć ten trening?">Anuluj trening</button>' +   // "Anuluj" left, "Zakończ" right
      '<button type="button" class="btn primary" data-action="wk-finish"' + (st.sets + st.cardio ? '' : ' data-arm-label="Brak zrobionych serii. Usunąć trening?"') + '>✓ Zakończ trening</button></div>' : '') + '</div>';
  w.items.forEach((it, ix) => { h += itemHTML(w, it, ix); });
  if (!w.items.length) h += '<div class="empty">' + (active ? 'Tu będą twoje ćwiczenia.' : 'Ten trening nie ma ćwiczeń.') + '</div>';
  h += '<div class="wk-add"><button type="button" class="btn big add-big" data-action="wk-add-ex"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></svg><span class="add-txt">Dodaj ćwiczenie</span></button></div>';
  if (!active) h += '<div class="wk-actions"><div class="row"><button type="button" class="btn" data-action="wk-back">← Wróć</button><button type="button" class="btn" data-action="wk-repeat" data-id="' + w.id + '">Powtórz trening</button>' +
    '<button type="button" class="btn" data-action="wk-to-plan" data-id="' + w.id + '">Zapisz jako plan</button>' +
    '<button type="button" class="btn danger" data-action="wk-delete" data-arm-label="Na pewno usunąć?">Usuń trening</button></div></div>';
  el.innerHTML = h;
}
// Cardio: one activity (time, distance, pace), no sets, no rest timer.
function cardioItemHTML(w, it, ix) {
  const ex = exById(it.ex), prof = profOf(it.ex), ak = prof.dist === 'fl' ? 'fl' : 'km', prev = prevSession(w, it.ex);
  let h = '<div class="wx' + (it.optional && !it.sets.some(s => s.done) ? ' opt' : '') + '" data-item="' + it.id + '"><div class="wx-head"><button type="button" class="wx-name" data-action="ex-info" data-ex="' + esc(it.ex) + '">' + esc(ex.name) + '</button>' +
    '<div class="wx-tools">' + colBtn(w, it) + (ix > 0 ? '<button type="button" class="ico" data-action="it-up" data-item="' + it.id + '" aria-label="Przesuń wyżej">↑</button>' : '') +
    '<button type="button" class="ico danger" data-action="it-del" data-item="' + it.id + '" data-arm-label="Usunąć?" aria-label="Usuń ćwiczenie">' + ICONS.del + '</button></div>' +
    '<div class="wx-sub">' + (it.optional ? '<span class="tag opt-tag">opcjonalne</span>' : '') + '<span>kardio · czas i ' + (ak === 'fl' ? 'piętra' : 'dystans') + '</span>' + (prev ? '' : '<span>pierwszy raz</span>') + colSum(w, it) + '</div></div>';
  if (isCol(w, it)) return h + '</div>';
  it.sets.forEach((s, i) => {
    const hint = s.done ? null : setHint(w, it, i), sec = s.sec != null ? s.sec : hint && hint.sec, km = s[ak] != null ? s[ak] : hint && hint[ak];
    const f = (k, fid, label, text) => '<button type="button" class="cx-f' + (s[k] == null ? ' ph' : '') + '" data-action="set-open" data-item="' + it.id + '" data-si="' + i + '" data-f="' + fid + '"><span>' + label + '</span><b>' + (text || '–') + '</b></button>';
    h += '<div class="cx' + (s.done ? ' done' : '') + '">' + f('sec', 'ds-min', 'Czas', sec != null ? durText(sec) : '') + f(ak, 'ds-dist', ak === 'fl' ? 'Piętra' : 'Dystans', km != null ? distText(km, prof) : '') +
      '<div class="cx-f pace"><span>' + (prof.pace === 'kmh' ? 'Prędkość' : 'Tempo') + '</span><b>' + (cardioPace(sec, km, prof).replace(/^(\S+) (.+)$/, '$1<small>$2</small>') || '–') + '</b></div>' +
      '<button type="button" class="ck" data-action="set-tick" data-item="' + it.id + '" data-si="' + i + '" aria-pressed="' + s.done + '" aria-label="Zrobione">✓</button></div>';
  });
  if (prev) h += '<div class="cx-prev">Ostatnio (' + shortDate(prev.date) + '): ' + esc(prev.sets.map(x => setText(x, 'c', it.ex)).join(' + ')) + '</div>';
  return h + '</div>';
}
// Collapsing an exercise during the workout (only the header stays, with how many sets are done); remembered for this session.
const isCol = (w, it) => !w.endedAt && !!(ui.wxCol && ui.wxCol.has(it.id));
const colBtn = (w, it) => w.endedAt ? '' : '<button type="button" class="ico wx-col" data-action="it-col" data-item="' + it.id + '" aria-expanded="' + !isCol(w, it) + '" aria-label="' + (isCol(w, it) ? 'Rozwiń' : 'Zwiń') + ' ćwiczenie" title="' + (isCol(w, it) ? 'Rozwiń' : 'Zwiń') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>';
function colSum(w, it) {
  if (!isCol(w, it)) return '';
  const work = it.sets.filter(s => s.type !== 'w'), done = work.filter(s => s.done).length;
  return '<span class="col-sum' + (work.length && done === work.length ? ' all' : '') + '">' + (exById(it.ex).type === 'c' ? (it.sets.some(s => s.done) ? '✓ zrobione' : 'nie zrobione') : '✓ ' + done + '/' + work.length + ' ' + (work.length === 1 ? 'seria' : 'serii')) + '</span>';
}
function itemHTML(w, it, ix) {
  const ex = exById(it.ex), prev = prevSession(w, it.ex), type = ex.type, planN = it.target ? it.target.sets : null;
  if (type === 'c') return cardioItemHTML(w, it, ix);
  const cols = type === 'wr' ? ['kg', 'Powt.'] : type === 'r' ? ['+kg', 'Powt.'] : isBand(type) ? ['Guma', 'Powt.'] : type === 't' ? ['Czas (s)'] : ['min', 'km'];
  const cls = type === 't' ? ' timeonly' : type === 'c' ? ' cardio' : '';
  const untouched = it.optional && !it.sets.some(s => s.done);
  let h = '<div class="wx' + (untouched ? ' opt' : '') + '" data-item="' + it.id + '"><div class="wx-head"><button type="button" class="wx-name" data-action="ex-info" data-ex="' + esc(it.ex) + '">' + esc(ex.name) + '</button>' +
    '<div class="wx-tools">' + colBtn(w, it) + (ix > 0 ? '<button type="button" class="ico" data-action="it-up" data-item="' + it.id + '" aria-label="Przesuń wyżej">↑</button>' : '') +
    '<button type="button" class="ico danger" data-action="it-del" data-item="' + it.id + '" data-arm-label="Usunąć?" aria-label="Usuń ćwiczenie">' + ICONS.del + '</button></div>' +
    '<div class="wx-sub">' + (it.optional ? '<span class="tag opt-tag">opcjonalne</span>' : '') + (it.target ? '<span>plan ' + targetText(it.target) + (it.target.kg != null ? ' · ' + fmtW(it.target.kg) + ' kg' : '') + '</span>' : '') +
    (prev ? '<span>ostatnio ' + shortDate(prev.date) + '</span>' : '<span>pierwszy raz</span>') + colSum(w, it) + '</div></div>';
  if (isCol(w, it)) return h + '</div>';
  h += '<div class="ws hd' + cls + '"><span>Seria</span><span>Poprzednio</span><span></span>' + cols.map(c => '<span>' + c + '</span>').join('') + '<span></span></div>';
  let n = 0;
  const pvText = (ps, k) => (isBand(type) && BAND_L[ps.band] ? bandDot(ps.band) : '') + esc(setText(ps, type, it.ex)) + (planN != null && k != null && k >= planN ? ' <i class="xtra" title="Ostatnio ponad plan">+</i>' : '');
  it.sets.forEach((s, i) => {
    if (s.type !== 'w') n++;
    const hint = s.done ? null : setHint(w, it, i), m = prev ? prevSetFor(prev.sets, it.sets, i) : { set: null, k: null }, ps = m.set;
    const over = planN != null && s.type !== 'w' && n > planN;
    // Typed straight into the row (no dialog); the hint (last time / the plan) is the placeholder and is used when the set is ticked.
    const cell = k => { const v = s[k], hv = hint && hint[k] != null ? hint[k] : null, f = x => x == null || (k === 'kg' && type === 'r' && !x) ? '' : String(x);
      return '<input type="number" class="vl" min="0" step="' + (k === 'kg' ? 'any' : '1') + '" inputmode="' + (k === 'kg' ? 'decimal' : 'numeric') + '" enterkeyhint="done" autocomplete="off" data-set-f="' + k + '" data-item="' + it.id + '" data-si="' + i + '" value="' + esc(f(v)) + '" placeholder="' + esc(f(hv) || '–') + '" aria-label="' + (k === 'kg' ? 'Ciężar' : k === 'reps' ? 'Powtórzenia' : 'Czas') + ', seria ' + (i + 1) + '">'; };
    // Band: a button with the colour (the hint's colour faint) that opens the set dialog
    const bandCell = () => { const k0 = s.band || (hint && hint.band) || '', k = BAND_L[k0] ? k0 : '', faint = !s.band; return '<button type="button" class="vl vb' + (faint ? ' hint' : '') + (k ? '' : ' none') + '" data-action="set-band" data-item="' + it.id + '" data-si="' + i + '"' + (k ? ' style="--bc:' + BAND_C[k] + '"' : '') + ' title="' + (k ? BAND_L[k] : 'bez gumy') + '" aria-label="Guma, seria ' + (i + 1) + ': ' + (k ? BAND_L[k] : 'bez gumy') + '. Zmień kolor"><i></i></button>'; };
    const cells = type === 'wr' || type === 'r' ? cell('kg') + cell('reps') : isBand(type) ? bandCell() + cell('reps') : cell('sec');
    h += '<div class="ws row' + cls + (s.done ? ' done' : '') + (over ? ' over' : '') + '"><button type="button" class="sn ' + s.type + '" data-action="set-type" data-item="' + it.id + '" data-si="' + i + '" title="' + SET_TYPE_L[s.type] + (over ? ', ponad plan' : '') + ' (zmień albo usuń)" aria-label="Seria ' + (i + 1) + ': ' + SET_TYPE_L[s.type] + '. Zmień rodzaj albo usuń">' + (s.type === 'w' ? 'R' : s.type === 'd' ? 'D' : s.type === 'f' ? 'U' : n) + '</button>' +
      '<button type="button" class="pv" data-action="set-prev" data-item="' + it.id + '" data-si="' + i + '"' + (ps ? ' title="Wpisz jak ostatnio"' : ' tabindex="-1"') + '>' + (ps ? pvText(ps, m.k) : '—') + '</button>' +
      '<button type="button" class="sdel" data-action="set-del" data-item="' + it.id + '" data-si="' + i + '" title="Usuń serię" aria-label="Usuń serię ' + (i + 1) + '">' + ICONS.del + '</button>' + cells +
      '<button type="button" class="ck" data-action="set-tick" data-item="' + it.id + '" data-si="' + i + '" aria-pressed="' + s.done + '" aria-label="Seria ' + (i + 1) + ' zrobiona">✓</button></div>';
  });
  // Working sets done last time beyond this list (from a plan: sets above the plan) as faint rows that can be added.
  if (prev) {
    const pw = workSets(prev.sets), have = it.sets.filter(s => s.type !== 'w').length;
    for (let k = have; k < pw.length; k++) h += '<div class="ws row ghost' + cls + '"><span class="sn"></span><span class="pv">' + pvText(pw[k], k) + '</span><span></span><span class="gh-l">' + (planN != null && k >= planN ? 'ostatnio ponad plan' : 'ostatnio') + '</span>' +
      '<button type="button" class="ck add" data-action="set-add" data-item="' + it.id + '" aria-label="Dodaj serię">+</button></div>';
  }
  h += '<div class="wx-foot"><button type="button" class="lnk" data-action="set-add" data-item="' + it.id + '">+ Seria robocza</button><button type="button" class="lnk" data-action="set-add" data-t="w" data-item="' + it.id + '">+ Seria rozgrzewkowa</button>' +
    '<label>Przerwa <select data-wk="rest" data-item="' + it.id + '">' + REST_OPTS.map(o => '<option value="' + o + '"' + (restFor(it) === o ? ' selected' : '') + '>' + restLabel(o) + '</option>').join('') + '</select></label></div></div>';
  return h;
}
const QR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h3v3h-3zM20.5 14v.5M17 20.5h3.5V17"/></svg>';
function startHTML() {
  let h = '<div class="wk-start"><button type="button" class="btn primary big add-big" data-action="wk-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/></svg><span class="add-txt">Pusty trening<small>ćwiczenia dodajesz na bieżąco</small></span></button>' +
    '<button type="button" class="btn big add-big" data-action="fit-scan" data-for="join">' + QR_ICON + '<span class="add-txt">Skanuj, żeby dołączyć<small>kod QR z treningu drugiej osoby</small></span></button></div>';
  const plans = livePlans();
  h += '<h3 class="eyebrow" style="margin:0">Trening z planu</h3>';
  if (!plans.length) h += '<div class="empty">Nie masz jeszcze żadnych planów. <button type="button" class="btn sm" data-action="plan-new">+ Utwórz plan</button></div>';
  else h += '<div class="pb-list">' + plans.map(p => '<button type="button" class="plan-btn" data-action="plan-view" data-plan="' + p.id + '"><span class="pb-name">' + esc(p.name || 'Plan') + '</span>' +
    '<span class="pb-n">' + (p.items.length ? p.items.length + ' ćw.' : 'pusty') + ' ›</span><span class="pb-groups">' + groupChips(p.items.map(i => i.ex)) + '</span></button>').join('') + '</div>';
  // This and last week's workouts (from last Monday to today), each with "Powtórz"; last week's ones already repeated this week are marked.
  const mon = mondayOf(todayKey()), from = addDays(mon, -7), to = todayKey();
  const done = liveWorkouts(state).filter(w => w.endedAt), now = done.filter(w => w.date >= mon);
  const exKey = w => [...new Set(w.items.map(i => i.ex))].sort().join('|');
  const again = w => w.date < mon && now.some(x => (w.planId && x.planId === w.planId) || (exKey(x) && exKey(x) === exKey(w)));
  const lw = done.filter(w => w.date >= from && w.date <= to).sort((a, b) => workoutOrder(b, a));
  h += '<h3 class="eyebrow" style="margin:4px 0 0">Bieżący i ubiegły tydzień · ' + shortDate(from) + ' – ' + shortDate(to) + '</h3>';
  if (!lw.length) h += '<div class="muted small">W tym i ubiegłym tygodniu nie było treningów.</div>';
  else h += '<div class="pb-list">' + lw.map(w => {
    const d = parseKey(w.date);
    return '<button type="button" class="plan-btn' + (again(w) ? ' was' : '') + '" data-action="lw-view" data-id="' + w.id + '"><span class="pb-name">' + esc(w.name || 'Trening') + '</span>' +
      '<span class="pb-n">' + ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][d.getDay()] + ' ' + d.getDate() + ' · ' + w.items.length + ' ćw. ›</span><span class="pb-groups">' + (again(w) ? '<span class="tag">✓ w tym tygodniu</span>' : '') + groupChips(w.items.map(i => i.ex)) + '</span></button>';
  }).join('') + '</div>';
  if (done.length) h += '<button type="button" class="btn wlog-btn" data-action="wlog-open">Pokaż historię treningów</button>';   // all of them, in a dialog
  return h;
}
// Muscle groups of a list of exercises, in order of appearance (defs: exercise objects from a shared link)
const exGroups = (ids, defs) => [...new Set(ids.map((id, k) => ((defs && defs[k]) || exById(id)).group))];
const groupsText = (ids, defs) => exGroups(ids, defs).map(g => GROUP_L[g]).join(', ');
const groupChips = (ids, defs) => exGroups(ids, defs).map(g => '<span class="pg">' + groupIcon(g) + GROUP_L[g] + '</span>').join('') || '<span class="pg">brak ćwiczeń</span>';
// Plan / shared workout preview: exercises only (no sets), with Rozpocznij (plan; sharing is in Plany) or Dołącz (a workout link).
function openPlanView(o) {   // o = { eyebrow, title, items: [{ ex, def, optional }], actions (HTML) }
  const defs = o.items.map(i => i.def || exById(i.ex));
  $('pv-eyebrow').textContent = o.eyebrow;
  $('pv-title').textContent = o.title;
  $('pv-groups').innerHTML = groupChips(o.items.map(i => i.ex), defs);
  $('pv-list').innerHTML = o.items.length ? o.items.map((it, k) => '<div class="pv-row">' + groupIcon(defs[k].group) + '<span class="nm">' + esc(defs[k].name) + (it.optional ? ' <span class="tag opt-tag">opcjonalne</span>' : '') + '</span><small>' + esc(EQUIP_L[defs[k].equip] || '') + '</small></div>').join('') : '<div class="empty">Ten plan nie ma ćwiczeń.</div>';
  $('pv-actions').innerHTML = o.actions;
  openDialog($('dlg-pview'));
}
function viewLastWeek(id) {   // a workout from this or last week: its exercises, "Powtórz" / "Szczegóły" (the workout with its sets)
  const w = liveWorkouts(state).find(x => x.id === id); if (!w) return;
  openPlanView({ eyebrow: longDate(w.date) + ' · ' + statsText(wStats(w)), title: w.name || 'Trening', items: w.items,
    actions: '<button type="button" class="btn" data-action="pv-open" data-id="' + w.id + '">Szczegóły</button><button type="button" class="btn primary" data-action="pv-repeat" data-id="' + w.id + '">Powtórz</button>' });
}
function viewPlan(id) {
  const p = livePlans().find(x => x.id === id); if (!p) return;
  openPlanView({ eyebrow: 'Plan treningowy · ' + p.items.length + ' ćw.', title: p.name || 'Plan', items: p.items,
    actions: '<button type="button" class="btn primary" data-action="pv-start" data-plan="' + p.id + '"' + (p.items.length ? '' : ' disabled') + '>Rozpocznij</button>' });
}


/* Plans: one training day each */
const livePlans = () => (state.plans || []).filter(p => !p.deleted).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
const planItemText = i => exById(i.ex).type === 'c' ? exById(i.ex).name : exById(i.ex).name + ' ' + i.sets + '×' + (repsText(i.rmin, i.rmax) || '') + (i.kg != null ? ' ' + fmtW(i.kg) + ' kg' : '') + (i.optional ? ' (opc.)' : '');
function planCardHTML(p) {
  return '<div class="plan-card"><div class="pc-top"><h3>' + esc(p.name || 'Plan') + '</h3>' +
    '<button type="button" class="btn sm" data-action="plan-start" data-plan="' + p.id + '"' + (p.items.length ? '' : ' disabled') + '>Start</button></div>' +
    '<div class="pc-x">' + (p.items.length ? esc(p.items.map(planItemText).join(' · ')) : 'brak ćwiczeń') + '</div>' +
    ('<div class="pc-act"><button type="button" class="lnk" data-action="plan-edit" data-plan="' + p.id + '">Edytuj</button><button type="button" class="lnk" data-action="plan-share" data-plan="' + p.id + '">Udostępnij</button><button type="button" class="lnk" data-action="plan-dup" data-plan="' + p.id + '">Duplikuj</button></div>') + '</div>';
}
function renderPlans() {
  const d = ui.planDraft;
  $('plan-editor').hidden = !d; $('plans-content').hidden = !!d; $('plans-head').hidden = !!d;
  if (d) { renderPlanEditor(); return; }
  const plans = livePlans();
  $('plans-content').innerHTML = plans.length ? '<div class="plan-list">' + plans.map(p => planCardHTML(p)).join('') + '</div>' : '<div class="empty">Nie masz jeszcze żadnych planów.</div>';
}
const draftItem = i => ({ ex: i.ex, sets: i.sets, reps: repsText(i.rmin, i.rmax), kg: i.kg != null ? String(i.kg).replace('.', ',') : '', rest: i.rest, optional: !!i.optional });
function openPlanEditor(p) {
  ui.planDraft = p ? { id: p.id, name: p.name, items: p.items.map(draftItem) } : { id: null, name: '', items: [] };
  ui.view = 'plans'; ui.mode = 'fit'; render(); scrollTop();
}
function renderPlanEditor() {
  const d = ui.planDraft;
  let h = '<div class="eyebrow">' + (d.id ? 'Edycja planu' : 'Nowy plan') + '</div>' +
    '<label class="f">Nazwa planu<input type="text" data-pd="name" value="' + esc(d.name) + '" maxlength="80" placeholder="np. Góra, Push, FBW A" autocomplete="off"></label><div class="pe-list">';
  d.items.forEach((it, ii) => {
    const ex = exById(it.ex), noReps = ex.type === 't' || ex.type === 'c', noKg = ex.type !== 'wr' && ex.type !== 'r';
    if (ex.type === 'c') { h += '<div class="pe-item' + (it.optional ? ' is-opt' : '') + '"><div class="nm"><span>' + esc(ex.name) + '</span><span class="mv">' + (ii > 0 ? '<button type="button" data-action="pe-up" data-i="' + ii + '" aria-label="Wyżej">↑</button>' : '') +
      '<button type="button" data-action="pe-del" data-i="' + ii + '" data-arm-label="Usunąć?" aria-label="Usuń">✕</button></span></div><span class="pe-c">kardio: czas i dystans wpisujesz na treningu</span>' +
      '<label class="opt"><input type="checkbox" data-pd="optional" data-i="' + ii + '"' + (it.optional ? ' checked' : '') + '> opcjonalne</label></div>'; return; }
    h += '<div class="pe-item' + (it.optional ? ' is-opt' : '') + '"><div class="nm"><span>' + esc(ex.name) + '</span><span class="mv">' +
      (ii > 0 ? '<button type="button" data-action="pe-up" data-i="' + ii + '" aria-label="Wyżej">↑</button>' : '') +
      '<button type="button" data-action="pe-del" data-i="' + ii + '" data-arm-label="Usunąć?" aria-label="Usuń">✕</button></span></div>' +
      '<label>Serie<input type="text" inputmode="numeric" data-pd="sets" data-i="' + ii + '" value="' + esc(it.sets) + '" autocomplete="off"></label>' +
      (noReps ? '<span></span>' : '<label>Powt.<input type="text" data-pd="reps" data-i="' + ii + '" value="' + esc(it.reps) + '" placeholder="8–12" autocomplete="off"></label>') +
      (noKg ? '<span></span>' : '<label>' + (ex.type === 'r' ? '+kg' : 'kg') + '<input type="text" inputmode="decimal" data-pd="kg" data-i="' + ii + '" value="' + esc(typeof it.kg === 'number' ? numIn(it.kg) : it.kg) + '" placeholder="—" autocomplete="off"></label>') +
      '<label>Przerwa<select data-pd="rest" data-i="' + ii + '"><option value="">domyślna</option>' + REST_OPTS.map(o => '<option value="' + o + '"' + (it.rest === o ? ' selected' : '') + '>' + restLabel(o) + '</option>').join('') + '</select></label>' +
      '<label class="opt"><input type="checkbox" data-pd="optional" data-i="' + ii + '"' + (it.optional ? ' checked' : '') + '> opcjonalne</label></div>';
  });
  if (!d.items.length) h += '<div class="muted small pe-empty">Brak ćwiczeń.</div>';
  h += '</div><button type="button" class="btn sm" data-action="pe-ex-add">+ Dodaj ćwiczenia</button>' +
    '<div id="pe-msg" class="msg err"></div>' +
    '<div class="de-actions">' + (d.id ? '<button type="button" class="btn danger sm" data-action="plan-delete" data-arm-label="Usunąć plan?">Usuń</button>' : '') +
    '<button type="button" class="btn ghost sm" data-action="plan-cancel">Anuluj</button><button type="button" class="btn primary sm" data-action="plan-save">Zapisz plan</button></div>';
  $('plan-editor').innerHTML = h;
}
function savePlanDraft() {
  const d = ui.planDraft; if (!d) return;
  for (const it of d.items) {
    const ex = exById(it.ex);
    if ((ex.type === 'wr' || ex.type === 'r') && String(it.reps || '').trim() && parseReps(it.reps).rmin == null) { $('pe-msg').textContent = 'Niepoprawne powtórzenia: „' + it.reps + '” (' + ex.name + '). Wpisz np. 8–12 albo 10.'; return; }
    if (String(it.kg || '').trim() && !(numOrNull(it.kg) >= 0)) { $('pe-msg').textContent = 'Niepoprawny ciężar: „' + it.kg + '” (' + ex.name + ').'; return; }
  }
  const now = Date.now(), name = d.name.trim() || 'Plan treningowy';
  const items = d.items.map(it => { const r = parseReps(it.reps); return normPlanItem({ ex: it.ex, sets: Math.round(num(it.sets, 3)) || 1, rmin: r.rmin, rmax: r.rmax, kg: numOrNull(it.kg), rest: it.rest, optional: it.optional }); });
  const cur = d.id && state.plans.find(p => p.id === d.id);
  if (cur) Object.assign(cur, normPlan({ ...cur, name, items }), { updatedAt: now });
  else state.plans.push(normPlan({ id: uuid(), name, items, createdAt: now, updatedAt: now }));
  ui.planDraft = null; commit(); scrollTop(); flash('Zapisano plan.');
}
function workoutToPlan(w) {
  ui.planDraft = { id: null, name: w.name, items: planItemsFromWorkout(null, w).map(draftItem) };
  ui.view = 'plans'; render(); scrollTop();
}
function applyWorkoutToPlan(fork) {
  const sm = ui.wkSummary, w = sm && liveWorkouts(state).find(x => x.id === sm.id), plan = sm && sm.diff && state.plans.find(p => p.id === sm.diff.planId);
  if (!w || !plan) return;
  const items = planItemsFromWorkout(plan, w), now = Date.now();
  if (fork) {
    const np = normPlan({ id: uuid(), name: plan.name + ' (nowy)', items, createdAt: now, updatedAt: now });
    state.plans.push(np); w.planId = np.id; touchW(w);
    flash('Utworzono plan „' + np.name + '”. Nazwę zmienisz w zakładce Plany.');
  } else { plan.items = items; plan.updatedAt = now; flash('Zaktualizowano plan „' + plan.name + '”.'); }
  sm.diff = null; commit();
}
/* Sharing a plan: <app>#plan=<code>. The link carries the plan (and definitions of custom exercises); whoever opens it can
   adjust sets and weights before saving it as their own plan. */
const FIT_LINK_RE = /[#&](share|plan|join)=[A-Za-z0-9_-]+/;
const appUrl = hash => location.origin + location.pathname + hash;
// Plan and workout links carry exercise rows: [ex, sets, rmin, rmax, kg, rest, optional, custom exercise def | null, (workout:) had a plan target]
function fitRow(exId, sets, rmin, rmax, kg, rest, optional, target) {
  const x = exById(exId), r = [exId, sets, rmin, rmax, kg, rest, optional ? 1 : 0, x.builtin ? null : [x.name, x.group, x.equip, x.type, x.unit || null]];
  if (target != null) r.push(target ? 1 : 0);
  return r;
}
async function sharePlan(id) {
  const p = livePlans().find(x => x.id === id); if (!p) return;
  const code = await encodeShare({ v: 1, t: 'plan', n: p.name, i: p.items.map(i => fitRow(i.ex, i.sets, i.rmin, i.rmax, i.kg, i.rest, i.optional)) });
  showQR({ eyebrow: 'Udostępnij plan', heading: p.name || 'Plan', summary: p.items.length + ' ćw. · ' + groupsText(p.items.map(i => i.ex)), what: 'planu',
    too: 'Ten plan ma za dużo ćwiczeń na kod QR. Udostępnij link.', help: 'Pokaż ten ekran drugiej osobie. W CalTracku: <b>Ćwicz → Plany → Skanuj plan</b>; zwykły aparat w telefonie też otworzy link.',
    title: 'Plan treningowy · ' + p.name, text: p.name + ': ' + p.items.map(i => exById(i.ex).name).slice(0, 4).join(', ') + (p.items.length > 4 ? '…' : ''), url: appUrl('#plan=' + code),
    data: (p.name || 'Plan') + '\n' + p.items.map(i => '• ' + planItemText(i)).join('\n') });
}
// Sharing the workout in progress: whoever scans it ("Skanuj, żeby dołączyć") starts the same exercises with the same number of working sets.
async function shareWorkout() {
  const w = curWorkout(); if (!w || w.endedAt) return;
  if (!w.items.length) { flash('Najpierw dodaj ćwiczenia.'); return; }
  const work = it => it.sets.filter(s => s.type !== 'w').length || 1;
  const code = await encodeShare({ v: 1, t: 'wk', n: w.name, i: w.items.map(it => fitRow(it.ex, work(it), it.target ? it.target.rmin : null, it.target ? it.target.rmax : null, null, it.rest, it.optional, !!it.target)) });
  const names = w.items.map(it => exById(it.ex).name);
  showQR({ eyebrow: 'Udostępnij trening', heading: w.name || 'Trening', summary: w.items.length + ' ćw. · ' + groupsText(w.items.map(it => it.ex)), what: 'treningu',
    too: 'Ten trening ma za dużo ćwiczeń na kod QR. Udostępnij link.', help: 'Pokaż ten ekran osobie, z którą ćwiczysz. W CalTracku: <b>Ćwicz → Trening → Skanuj, żeby dołączyć</b>; zwykły aparat w telefonie też otworzy link.',
    title: 'Trening · ' + w.name, text: w.name + ': ' + names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : ''), url: appUrl('#join=' + code),
    data: (w.name || 'Trening') + '\n' + w.items.map(it => '• ' + exById(it.ex).name + (exById(it.ex).type === 'c' ? '' : ': ' + plSerie(work(it)) + (it.target && repsText(it.target.rmin, it.target.rmax) ? ' × ' + repsText(it.target.rmin, it.target.rmax) : ''))).join('\n') });
}
// kind: 'plan' | 'wk' -> { name, items: [{ ex, def, sets, rmin, rmax, kg, rest, optional, target }] }
async function decodeFitCode(code, kind) {
  const bytes = unb64u(code.slice(1));
  const text = code[0] === 'z' ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(bytes);
  const o = JSON.parse(text);
  if (!o || o.v !== 1 || o.t !== kind || !Array.isArray(o.i)) throw new Error('format');
  const items = o.i.slice(0, 60).filter(r => Array.isArray(r) && typeof r[0] === 'string').map(r => {
    const def = Array.isArray(r[7]) ? normExercise({ id: r[0], name: String(r[7][0] || '').slice(0, 100), group: r[7][1], equip: r[7][2], type: r[7][3], unit: r[7][4] }) : null;
    return { ex: r[0].slice(0, 80), def, sets: normTarget({ sets: r[1] }).sets, rmin: numOrNull(r[2]), rmax: numOrNull(r[3]), kg: numOrNull(r[4]), rest: numOrNull(r[5]), optional: !!r[6], target: r[8] == null || !!r[8] };
  }).filter(i => i.def || EX_BUILTIN_MAP.has(i.ex));
  if (!items.length) throw new Error('empty');
  return { name: String(o.n || (kind === 'plan' ? 'Plan' : 'Trening')).slice(0, 80), items };
}
// A custom exercise from a link: reuse one with the same name, else create it. Returns the exercise id to use.
function linkExercise(it, now) {
  if (!it.def) return it.ex;
  const same = exList().find(x => fold(x.name) === fold(it.def.name));
  if (same) return same.id;
  const id = 'x:' + uuid(); state.exercises.push(normExercise({ ...it.def, id, createdAt: now, updatedAt: now }));
  return id;
}
// A shared link / QR code: meal, plan or workout. direct: a workout scanned with "Skanuj, żeby dołączyć" starts at once;
// opened as a link it shows the exercises first.
async function openLinkCode(kind, code, direct, to) {   // to: where a shared meal goes ({ date, meal }), see openCopy
  if (kind === 'share') { openShareCode(code, to); return; }
  if (kind === 'plan') { openPlanCode(code); return; }
  let d; try { d = await decodeFitCode(code, 'wk'); } catch (e) { flash('Nieprawidłowy lub uszkodzony link do treningu.'); return; }
  if (direct) { joinWorkout(d); return; }
  ui.joinPending = d; ui.mode = 'fit'; ui.view = 'workout'; ui.wkId = null; render();
  openPlanView({ eyebrow: 'Udostępniony trening · ' + d.items.length + ' ćw.', title: d.name, items: d.items,
    actions: '<button type="button" class="btn" data-action="dlg-close">Anuluj</button><button type="button" class="btn primary" data-action="pv-join">Dołącz</button>' });
}
function joinWorkout(d) {
  if (activeWorkout()) { startWorkout({}); return; }   // refuses with "Najpierw zakończ trwający trening."
  const now = Date.now();
  const items = d.items.map(it => { const n = newItem(linkExercise(it, now), { sets: it.sets, rmin: it.rmin, rmax: it.rmax, kg: null, optional: it.optional }, it.rest); if (!it.target) n.target = null; return n; });
  if (startWorkout({ name: d.name, items })) flash('Dołączono do treningu „' + d.name + '”.');
}
function scannedFit(code) {
  const link = /[#&](share|plan|join)=([A-Za-z0-9_-]+)/.exec(String(code));
  closeDialog($('dlg-fscan'));
  if (link) openLinkCode(link[1], link[2], true);
}
function openFitScan(what) {
  $('fs-eyebrow').textContent = what === 'plan' ? 'Udostępniony plan' : 'Wspólny trening';
  $('fs-title').textContent = what === 'plan' ? 'Skanuj plan' : 'Skanuj, żeby dołączyć';
  openDialog($('dlg-fscan'));
  Scanner.open('fit');
}
async function openPlanCode(code) {
  try {
    const d = await decodeFitCode(code, 'plan');
    ui.planImport = d;
    ui.mode = 'fit'; ui.view = 'plans'; render();
    renderPlanImport(); openDialog($('dlg-planimp'));
  } catch (e) { flash('Nieprawidłowy lub uszkodzony link do planu.'); }
}
function renderPlanImport() {
  const pi = ui.planImport;
  $('pi-name').value = pi.name;
  $('pi-list').innerHTML = pi.items.map((it, i) => {
    const ex = it.def || exById(it.ex), kgOk = ex.type === 'wr' || ex.type === 'r';
    return '<div class="pi-row"><div class="nm"><span>' + esc(ex.name) + (it.optional ? ' <span class="tag opt-tag">opc.</span>' : '') + '</span><small>' + (repsText(it.rmin, it.rmax) ? repsText(it.rmin, it.rmax) + ' powt.' : exMeta(ex)) + '</small></div>' +
      (ex.type === 'c' ? '<span></span>' : '<label>Serie<input type="text" inputmode="numeric" data-pi="sets" data-i="' + i + '" value="' + it.sets + '" autocomplete="off"></label>') +
      (kgOk ? '<label>' + (ex.type === 'r' ? '+kg' : 'kg') + '<input type="text" inputmode="decimal" data-pi="kg" data-i="' + i + '" value="' + numIn(it.kg) + '" placeholder="—" autocomplete="off"></label>' : '<span></span>') + '</div>';
  }).join('');
}
function savePlanImport(ev) {
  ev.preventDefault();
  const pi = ui.planImport; if (!pi) return;
  const now = Date.now(), items = [];
  for (const it of pi.items) {
    const ex = linkExercise(it, now);
    items.push(normPlanItem({ ...it, ex, sets: Math.round(num(it.sets, 3)) || 1 }));
  }
  state.plans.push(normPlan({ id: uuid(), name: $('pi-name').value.trim() || pi.name, items, createdAt: now, updatedAt: now }));
  ui.planImport = null; closeDialog($('dlg-planimp')); commit(); flash('Dodano plan treningowy.');
}


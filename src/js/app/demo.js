/* ---------- Demo mode: generated data (demoState) in memory in place of yours ----------
   While it is on nothing is written to the browser's storage (Store.set skips) and nothing is synced; export, import and
   "Wyczyść wszystko" are blocked. Turning it off, or reloading the page, brings back your own data untouched. */
const Demo = { on: null, real: null };
const DEMO_BLOCKED = new Set(['export-json', 'export-csv', 'export-wcsv', 'import-paste', 'sync-connect', 'sync-now', 'sync-relogin', 'sync-disconnect', 'wipe-open', 'wipe-go', 'drive-link-copy']);
const DEMO_MSG = 'Niedostępne w trybie demo. Wyłącz dane demonstracyjne, żeby wrócić do swoich danych.';
const demoLabel = v => (DEMO_VARIANTS.find(x => x[0] === v) || [])[1] || '';
function demoStart(variant) {
  if (!DEMO_VARIANTS.some(v => v[0] === variant)) return;
  if (!Demo.on) { Demo.real = { state, local }; clearTimeout(Sync.timer); }
  Demo.on = variant;
  const d = new Date();
  state = demoState(variant, todayKey(), d.getHours() * 60 + d.getMinutes());
  local = { fileId: null, connected: false, lastSync: 0, wHide: (Demo.real.local.wHide || []).slice() };
  ui.date = todayKey(); ui.daySum = false; ui.anCalSel = null;
  render();
  flash('Dane demonstracyjne: ' + demoLabel(variant).toLowerCase() + '. Twoje dane są bezpieczne.');
}
function demoStop() {
  if (!Demo.on) return;
  state = Demo.real.state; local = Demo.real.local;
  Demo.on = null; Demo.real = null;
  Rest.stop();   // a rest timer started in the demo
  ui.date = todayKey(); ui.daySum = false; ui.anCalSel = null;
  Sync.set(local.connected ? 'idle' : 'off');
  render();
  if (local.connected) Sync.run('start');
  flash('Wrócono do Twoich danych.');
}
// Nothing logged yet (no entries, weigh-ins or workouts): the Diary offers the demo, until it is declined ("Nie, dziękuję").
function demoAskHTML() {
  if (Demo.on || prefGet('demo:ask') === 'no' || ui.date !== todayKey()) return '';
  if (liveEntries(state).length || state.weights.some(w => !w.deleted) || state.workouts.some(w => !w.deleted)) return '';   // deleted records (tombstones) do not count
  const goal = savedGoalKind() === 'none';   // no goal set yet: offer to set one
  return '<div class="demo-ask"><b class="da-h">Pierwszy raz w CalTracku?</b>' +
    '<p><b>Zobacz demo.</b> Aplikacja po 12 tygodniach używania: posiłki, waga, cele kalorii, treningi i analizy, na przykładowych danych. Niczego nie zapisuje, w każdej chwili wrócisz do pustego dziennika.</p>' +
    '<div class="demo-vars">' + DEMO_VARIANTS.map(v => '<button type="button" class="btn" data-action="demo-start" data-v="' + v[0] + '"><b>' + v[1] + '</b><small>' + v[2] + '</small></button>').join('') + '</div>' +
    (goal ? '<p><b>Albo zacznij od siebie.</b> Ustal cel: stałe kalorie i makro albo cel wagowy, z którego aplikacja sama wyliczy kalorie. Bez celu CalTrack tylko zlicza.</p>' : '') +
    '<div class="da-foot">' + (goal ? '<button type="button" class="btn primary" data-action="goto-goals">Ustal swój cel</button>' : '') + '<button type="button" class="btn ghost sm" data-action="demo-no">Nie, dziękuję</button></div></div>';
}
function renderDemo() {
  $('demo-chip').hidden = !Demo.on; $('sync-chip').hidden = !!Demo.on;
  if (Demo.on) $('demo-chip-v').textContent = ' · ' + demoLabel(Demo.on);
  if (ui.view !== 'settings') return;
  $('demo-ctl').innerHTML = '<div class="demo-vars">' + DEMO_VARIANTS.map(v => '<button type="button" class="btn" data-action="demo-start" data-v="' + v[0] + '" aria-pressed="' + (Demo.on === v[0]) + '"><b>' + v[1] + '</b><small>' + v[2] + '</small></button>').join('') + '</div>' +
    (Demo.on ? '<div class="row"><span class="grow small"><b>Włączone: ' + demoLabel(Demo.on).toLowerCase() + '.</b> Zmiany w tym trybie nie są zapisywane.</span><button type="button" class="btn primary" data-action="demo-stop">Wyłącz i wróć do moich danych</button></div>' : '');
}
// -> true when the click was a demo action (or one the demo blocks)
function demoAction(a, t) {
  if (Demo.on && DEMO_BLOCKED.has(a)) { flash(DEMO_MSG); return true; }
  switch (a) {
    case 'demo-start': demoStart(t.dataset.v); return true;
    case 'demo-stop': demoStop(); return true;
    case 'demo-no': prefSet('demo:ask', 'no'); render(); return true;
    case 'goto-goals': ui.view = 'settings'; ui.stab = 'cele'; ui.goalKind = null; render(); document.querySelector('main').scrollTop = 0; return true;
    case 'goto-demo': ui.view = 'settings'; ui.stab = 'dane'; render(); $('demo-section').scrollIntoView({ block: 'start' }); return true;
  }
  return false;
}

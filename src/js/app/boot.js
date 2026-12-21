/* ---------- Boot ---------- */
async function boot() {
  applyTheme();
  setBandOrder(fitPref('bands'));
  if (prefGet('mode') === 'fit') { ui.mode = 'fit'; const v = prefGet('view:fit'); ui.view = FIT_VIEWS.includes(v) ? v : v === 'analytics' || v === 'wlog' ? 'analytics' : 'workout'; }   // wlog: the old workout history, now in Analizy
  render();
  const storeP = Store.open();   // start IndexedDB before the CPU-heavy DB decode so its callbacks are not starved
  const dbP = loadDB();
  await storeP;
  if (Store.mode === 'mem') showStorageBanner('Przeglądarka nie pozwala zapisywać danych (tryb prywatny lub zablokowane dane witryny). Wpisy znikną po zamknięciu karty. Użyj eksportu, aby je zachować.');
  try {
    const saved = await Store.get('state');
    if (saved) state = normalizeState(saved);
    else state.settings.driveClientId = DEFAULT_CLIENT_ID;
    if (!state.deviceId) state.deviceId = uuid();
    // Saved by an older version before anything was logged: the default goal was never chosen, so start with "Tylko zliczanie"
    const g = state.settings.goals;
    if (!state.goalLog.length && !state.entries.length && !state.weights.length && !state.workouts.length && ['kcal', 'p', 'f', 'c'].every(k => g[k] === DEFAULT_GOALS[k])) state.settings.goals = { ...NO_GOALS };
    const u = unchosenStartGoal(state);
    if (u) { Object.assign(u, { none: true, kcal: 0, p: 0, f: 0, c: 0, updatedAt: Date.now() }); syncCurrentGoal(); }
    const l = await Store.get('local');
    if (l && typeof l === 'object') local = { fileId: l.fileId || null, connected: !!l.connected, lastSync: num(l.lastSync, 0),
      wHide: Array.isArray(l.wHide) ? l.wHide.filter(s => ['dot', 'roll', 'avg', 'band', 'cyc', 'bmil', 'bmid', 'bmiz'].includes(s)) : [], wAvg: l.wAvg === 'cycle' ? 'cycle' : 'week' };   // the weight chart's hidden series
  } catch (e) {
    console.error(e);
    if (e.readFailed) {   // don't overwrite data we merely failed to read: keep this session in memory only
      Store.mode = 'mem';
      showStorageBanner('Nie udało się odczytać zapisanych danych (' + e.message + '). Ta sesja działa tylko w pamięci, aby niczego nie nadpisać. Odśwież stronę; zmiany z tej sesji zachowaj eksportem.');
    } else showStorageBanner('Zapisane dane są nieczytelne (' + e.message + '). Zaczynam od pustego dziennika.');
  }
  { const r = runAutoGoal(false); if (r && r.pendingSaved) { saveState(); Sync.schedule(); } if (r && !r.err && !r.kept) { saveState(); Sync.schedule(); if (r.changed) setTimeout(() => flash('Nowy cel kalorii: ' + fmt(r.kcal) + ' kcal (' + whyLabel(r.meta) + ')' + (r.meta.low ? '. Mało danych, cel orientacyjny.' : '.')), 600); } }
  render();
  Rest.load();
  await dbP;
  render();
  handleShareHash();
  if (local.connected) { Sync.set('idle'); Sync.run('start'); }
  // Day rollover: keep "today" fresh if the app stays open past midnight.
  let lastToday = todayKey();
  let lastMeal = nowMeal();
  setInterval(() => {   // keep "today" and the current-meal clock fresh while the app stays open
    const t = todayKey(), nm = nowMeal();
    if (t !== lastToday) { if (ui.date === lastToday) ui.date = t; lastToday = t; lastMeal = nm; const r = runAutoGoal(false); if (r && (!r.err || r.pendingSaved)) { syncCurrentGoal(); saveState(); Sync.schedule(); } render(); }
    else if (nm !== lastMeal) { lastMeal = nm; if (ui.view === 'diary' || ui.view === 'settings') render(); }
  }, 60000);
}
boot();

/* ---------- Theme ---------- */
function applyTheme() {
  const t = prefGet('theme') || 'system';
  if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--card').trim();   // the header's colour
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) if (bar) m.setAttribute('content', bar);
}
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { }
/* Layout diagnostics for the installed app (iOS keeps changing how home-screen web apps lay out). */
function layoutInfo() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe), top = parseFloat(cs.paddingTop) || 0, bottom = parseFloat(cs.paddingBottom) || 0; probe.remove();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = (/OS (\d+)_(\d+)/.exec(navigator.userAgent) || []).slice(1).join('.');
  const b = document.body.getBoundingClientRect();
  return (standalone ? 'aplikacja (PWA)' : 'przeglądarka') + (ios ? ' · iOS ' + ios : '') + ' · ekran ' + screen.width + '×' + screen.height +
    ' · okno ' + innerWidth + '×' + innerHeight + ' · body ' + Math.round(b.top) + '–' + Math.round(b.bottom) + ' · safe-area ' + Math.round(top) + '/' + Math.round(bottom) + '';
}

/* ---------- Export / import ---------- */
function exportJSON() { return JSON.stringify(state, null, 1); }
function download(name, text, type) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  } catch (e) { return false; }
}
// Import: first ask whether the file is your own data (merged into your history for good) or someone else's (a preview).
function importText(text, name) {
  const msg = $('imp-msg');
  if (Demo.on) { msg.className = 'msg err'; msg.textContent = DEMO_MSG; return; }
  let st;
  try { st = parseExport(text); } catch (e) { msg.className = 'msg err'; msg.textContent = 'Nie udało się zaimportować: ' + exportErr(e); return; }
  msg.textContent = '';
  ui.impPending = { text, name: name || 'wklejone dane' };
  const F = exportSummary(st, ui.impPending.name);
  $('imp-q-sum').innerHTML = '<b>' + esc(F.name) + '</b>: ' + summaryText(F) + '.';
  $('imp-confirm').hidden = false; $('imp-confirm').scrollIntoView({ block: 'nearest' });
}
function importAnswer(kind) {
  const p = ui.impPending; ui.impPending = null; $('imp-confirm').hidden = true;
  if (!p || kind === 'cancel') return;
  if (kind === 'preview') { previewState(parseExport(p.text), p.name); return; }
  importMerge(p.text);
}
function importMerge(text) {
  const msg = $('imp-msg');
  try {
    const incoming = normalizeState(JSON.parse(text));
    const before = liveEntries(state).length;
    importForWipe(state, incoming, Date.now());
    state = mergeStates(state, incoming);
    commit();
    msg.className = 'msg ok'; msg.textContent = 'Zaimportowano. Wpisów: ' + before + ' → ' + liveEntries(state).length + '.';
  } catch (e) { msg.className = 'msg err'; msg.textContent = 'Nie udało się zaimportować: ' + (e instanceof SyntaxError ? 'to nie jest poprawny JSON.' : e.message); }
}

/* ---------- Google Drive sync ---------- */
const FILE_NAME = 'caltrack-data.json';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const Sync = {
  status: 'off', detail: '', busy: false, gen: 0, pending: false, timer: null, token: null, tokenExp: 0, client: null, clientFor: '', silentTried: false, resolver: null, gisError: null,
  clientId() { return (state.settings.driveClientId || DEFAULT_CLIENT_ID || '').trim(); },
  set(status, detail) { this.status = status; this.detail = detail || ''; renderSyncStatus(); },
  envProblem() {
    if (location.protocol === 'file:') return 'Ta kopia jest otwarta jako plik (file://). Google nie pozwala logować się z plików lokalnych. Uruchom aplikację przez serwer http(s), np. „python3 -m http.server 8000” w folderze dist, i dodaj ten adres w Google Cloud jako Authorized JavaScript origin.';
    if (location.origin === 'null' || /claude\.(ai|site)|claudeusercontent/.test(location.hostname)) return 'Synchronizacja nie działa w podglądzie artefaktu (sandbox blokuje logowanie Google). Użyj samodzielnego pliku caltrack.html udostępnionego przez http(s) z adresu dodanego w Google Cloud. Eksport/import JSON działa tutaj normalnie.';
    return null;
  },
  loadGIS() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (this._gisPromise) return this._gisPromise;
    this._gisPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      const t = setTimeout(() => rej(new Error('Przekroczono czas ładowania Google Identity Services.')), 12000);
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => { clearTimeout(t); (window.google && google.accounts && google.accounts.oauth2) ? res() : rej(new Error('Skrypt Google załadował się niepoprawnie.')); };
      s.onerror = () => { clearTimeout(t); rej(new Error('Nie udało się wczytać skryptu logowania Google (blokada sieci, rozszerzenie lub sandbox).')); };
      (document.head || document.body).appendChild(s);
    }).catch(e => { this._gisPromise = null; throw e; });
    return this._gisPromise;
  },
  tokenValid() { return this.token && Date.now() < this.tokenExp - 60000; },
  getToken(interactive) {
    const cid = this.clientId();
    if (!cid) return Promise.reject(Object.assign(new Error('Wpisz OAuth Client ID.'), { auth: true }));
    if (!this.client || this.clientFor !== cid) {
      this.client = google.accounts.oauth2.initTokenClient({
        client_id: cid, scope: SCOPE,
        callback: (resp) => { const r = this.resolver; this.resolver = null; if (!r) return; if (resp && resp.access_token) { this.token = resp.access_token; this.tokenExp = Date.now() + (Number(resp.expires_in) || 3600) * 1000; r.res(); } else r.rej(Object.assign(new Error((resp && (resp.error_description || resp.error)) || 'Brak tokenu'), { auth: true })); },
        error_callback: (err) => { const r = this.resolver; this.resolver = null; if (r) r.rej(Object.assign(new Error(err && err.type === 'popup_closed' ? 'Okno logowania zostało zamknięte.' : err && err.type === 'popup_failed_to_open' ? 'Przeglądarka zablokowała okno logowania.' : 'Logowanie nieudane (' + (err && (err.type || err.message) || 'nieznany błąd') + ').'), { auth: true })); }
      });
      this.clientFor = cid;
    }
    return new Promise((res, rej) => {
      this.resolver = { res, rej };
      const to = setTimeout(() => { if (this.resolver && this.resolver.rej === rej) { this.resolver = null; rej(Object.assign(new Error('Logowanie nie zostało dokończone.'), { auth: true })); } }, interactive ? 180000 : 20000);
      const r0 = this.resolver; r0.res = (...a) => { clearTimeout(to); res(...a); }; r0.rej = (e) => { clearTimeout(to); rej(e); };
      try { this.client.requestAccessToken({ prompt: '' }); } catch (e) { clearTimeout(to); this.resolver = null; rej(Object.assign(e, { auth: true })); }
    });
  },
  async api(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + this.token } });
    if (r.status === 401) { this.token = null; throw Object.assign(new Error('Sesja Google wygasła.'), { auth: true, status: 401 }); }
    if (!r.ok) { let t = ''; try { t = (await r.json()).error.message; } catch (e) { } throw Object.assign(new Error('Google Drive: ' + r.status + (t ? ' ' + t : '')), { status: r.status }); }
    return r;
  },
  async findFile() {
    const q = encodeURIComponent("name='" + FILE_NAME + "' and trashed=false");
    const r = await this.api('https://www.googleapis.com/drive/v3/files?spaces=drive&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)&q=' + q);
    const j = await r.json();
    return j.files && j.files.length ? j.files[0].id : null;
  },
  async download(id) { const r = await this.api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media'); return r.text(); },
  async create(body) {
    const boundary = 'caltrack' + Math.random().toString(36).slice(2);
    const meta = { name: FILE_NAME, mimeType: 'application/json', description: 'Dane aplikacji CalTrack' };
    const payload = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + boundary + '\r\nContent-Type: application/json\r\n\r\n' + body + '\r\n--' + boundary + '--';
    const r = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: payload });
    return (await r.json()).id;
  },
  async upload(id, body) { await this.api('https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(id) + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }); },
  schedule(ms = 3000) {
    if (!local.connected) return;
    clearTimeout(this.timer); this.timer = setTimeout(() => this.run('change'), ms);
  },
  async run(reason, interactive = false) {
    if (!local.connected && !interactive) return;
    if (Demo.on) return;
    if (this.busy) { this.pending = true; return; }
    const env = this.envProblem();
    if (env) { this.set('error', 'Niedostępna w tym środowisku'); return; }
    if (!navigator.onLine) { this.set('offline'); return; }
    this.busy = true; this.set('syncing');
    const gen = this.gen;   // bumped by disconnect(); a run that outlives it must not reconnect or write
    try {
      await this.loadGIS();
      if (!this.tokenValid()) {
        if (interactive || !this.silentTried) { this.silentTried = true; await this.getToken(interactive); }
        else { this.set('relogin', 'Sesja Google wygasła.'); return; }
      }
      let fileId, remoteText;
      for (let attempt = 0; ; attempt++) {
        try {
          fileId = local.fileId; remoteText = null;
          if (fileId) { try { remoteText = await this.download(fileId); } catch (e) { if (e.status === 404) fileId = null; else throw e; } }
          if (!fileId) { fileId = await this.findFile(); if (fileId) remoteText = await this.download(fileId); }
          break;
        } catch (e) {
          // Token revoked/expired early (401): get a fresh one once, then retry. Only one popup per run.
          if (e.status !== 401 || attempt > 0) throw e;
          if (!interactive && this.silentTried) throw e;
          this.silentTried = true;
          await this.getToken(interactive);
        }
      }
      let remote = null;
      if (remoteText && remoteText.trim()) { try { remote = normalizeState(JSON.parse(remoteText)); } catch (e) { throw new Error('Plik na Dysku jest uszkodzony: ' + e.message); } }
      if (gen !== this.gen || Demo.on) return;   // the demo started meanwhile: state is not yours now
      const merged = remote ? mergeStates(state, remote) : JSON.parse(JSON.stringify(state));
      merged.deviceId = state.deviceId;
      const body = JSON.stringify({ ...merged, deviceId: 'drive' });
      if (!fileId) fileId = await this.create(body);
      else if (!remote || JSON.stringify({ ...remote, deviceId: 'drive' }) !== body) await this.upload(fileId, body);
      if (gen !== this.gen || Demo.on) return;
      const cid = this.clientId();
      state = mergeStates(state, merged);   // keeps edits made while the sync was running
      if (!state.settings.driveClientId && cid) state.settings.driveClientId = cid;
      saveState();
      local.fileId = fileId; local.connected = true; local.lastSync = Date.now(); saveLocal();
      this.set('ok');
      render();
    } catch (e) {
      console.warn('sync', reason, e);
      if (gen !== this.gen) return;
      if (e.auth) this.set('relogin', e.message);
      else if (!navigator.onLine) this.set('offline');
      else this.set('error', e.message || String(e));
    } finally {
      this.busy = false;
      if (this.pending) { this.pending = false; if (gen === this.gen) this.schedule(800); }
    }
  },
  async connect() {
    const cidInput = extractClientId($('client-id').value); $('client-id').value = cidInput;
    if (cidInput !== (state.settings.driveClientId || '')) { state.settings.driveClientId = cidInput; saveState(); }   // no touchSettings(): a device-level value must not make this device's goals win the merge
    const env = this.envProblem();
    if (env) { showSyncEnv(env); this.set('off'); return; }
    if (!this.clientId()) { $('sync-msg').className = 'msg err'; $('sync-msg').textContent = 'Najpierw wpisz OAuth Client ID (instrukcja w README).'; $('client-id').focus(); return; }
    $('sync-msg').textContent = '';
    try { await this.loadGIS(); } catch (e) { showSyncEnv(e.message + ' Synchronizacja wymaga samodzielnego pliku caltrack.html otwartego przez http(s) z adresu dodanego w Google Cloud.'); return; }
    local.connected = true; saveLocal();
    await this.run('connect', true);
    if (this.status !== 'ok') {
      const m = $('sync-msg'); m.className = 'msg err'; m.textContent = 'Nie udało się połączyć: ' + (this.detail || 'nieznany błąd') + (this.status === 'relogin' ? ' Spróbuj ponownie i zezwól na okno logowania Google.' : '');
      if (!local.fileId) { local.connected = false; saveLocal(); }
    } else { $('sync-msg').className = 'msg ok'; $('sync-msg').textContent = 'Połączono. Plik caltrack-data.json jest na Twoim Dysku.'; }
    renderSyncStatus();
  },
  async relogin() {   // user gesture: interactive token request, keeps the stored client ID and fileId
    this.token = null; this.tokenExp = 0;
    await this.run('relogin', true);
    const m = $('sync-msg');
    if (this.status === 'ok') { m.className = 'msg ok'; m.textContent = 'Zalogowano ponownie.'; }
    else { m.className = 'msg err'; m.textContent = 'Nie udało się zalogować: ' + (this.detail || 'nieznany błąd'); }
  },
  disconnect() {
    try { if (this.token && window.google && google.accounts) google.accounts.oauth2.revoke(this.token, () => { }); } catch (e) { }
    this.token = null; this.tokenExp = 0; clearTimeout(this.timer); this.gen++; this.pending = false; this.silentTried = false;
    local.connected = false; local.fileId = null; saveLocal();
    this.set('off');
    $('sync-msg').className = 'msg ok'; $('sync-msg').textContent = 'Rozłączono. Dane zostały w tej przeglądarce, plik na Dysku nie został usunięty.';
  }
};
function showSyncEnv(text) { const b = $('sync-env'); b.textContent = text; b.hidden = false; }
function hhmm(t) { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function renderSyncStatus() {
  const s = local.connected ? Sync.status : 'off';
  const chip = $('sync-chip'); chip.dataset.state = s;
  const txt = { off: 'Lokalnie', ok: 'Zsynchronizowano ' + (local.lastSync ? hhmm(local.lastSync) : ''), syncing: 'Synchronizacja…', offline: 'Offline', relogin: 'Zaloguj ponownie', error: 'Błąd synchronizacji', idle: 'Google Drive' }[s] || s;
  $('sync-chip-text').textContent = txt;
  chip.title = Sync.detail || txt; chip.setAttribute('aria-label', 'Synchronizacja: ' + txt);
  const line = $('sync-status');
  line.textContent = !local.connected ? 'Synchronizacja wyłączona. Dane są zapisane tylko w tej przeglądarce.' :
    s === 'ok' ? 'Połączono z Google Drive. Ostatnia synchronizacja: ' + (local.lastSync ? new Date(local.lastSync).toLocaleString('pl-PL') : '–') + '.' :
      s === 'syncing' ? 'Synchronizacja w toku…' : s === 'offline' ? 'Brak internetu. Zmiany zostaną wysłane po powrocie sieci.' :
        s === 'relogin' ? 'Trzeba zalogować się ponownie do Google. ' + Sync.detail :
          s === 'error' ? 'Błąd: ' + Sync.detail : 'Połączono z Google Drive' + (local.lastSync ? ', ostatnia synchronizacja ' + new Date(local.lastSync).toLocaleString('pl-PL') : '') + '.';
  $('sync-connect').hidden = local.connected;
  $('sync-now').hidden = !local.connected || s === 'relogin';
  $('sync-relogin').hidden = !(local.connected && s === 'relogin');
  $('sync-disconnect').hidden = !local.connected;
  const env = Sync.envProblem();
  if (env) showSyncEnv(env);
}


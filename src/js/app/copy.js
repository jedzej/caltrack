/* ---------- Copy between days / share a meal ---------- */
const mealItems = (date, meal) => liveEntries(state, date).filter(e => e.meal === meal).sort((a, b) => a.createdAt - b.createdAt);
// to: where to add ({ date, meal }), e.g. the add sheet the code was scanned in; else today and the shared meal (or the current one).
function openCopy(mode, meal, items, to) {
  ui.copy = { mode, items: items.map(e => ({ ...e })), sharedMeal: meal, date: (to && to.date) || todayKey(), meal: (to && to.meal) || meal || nowMeal() };   // an editable copy: grams changed
  ui.copy.off = new Set();   // unticked items (left out)
  $('dcp-msg').textContent = '';
  renderCopy();
  openDialog($('dlg-copy'));
}
function copySource() {
  const c = ui.copy;
  return c.items;
}
function renderCopy() {
  const c = ui.copy, items = copySource();
  $('dcp-title').textContent = c.label ? c.label : 'Udostępniony posiłek';
  $('dcp-eyebrow').textContent = c.label ? 'Przepis' : (c.sharedMeal && MEAL_LABELS[c.sharedMeal] ? 'Udostępniono: ' + MEAL_LABELS[c.sharedMeal] : 'Dodaj do dziennika');
  $('dcp-sub').textContent = 'Dokąd dodać';
  $('dcp-days').innerHTML = dayPickHTML(c.date, 'copy-day', 'copy');
  $('dcp-meals').innerHTML = mealPickHTML(c.meal, 'copy-meal', c.date);
  const on = items.filter((e, i) => !c.off.has(i));
  let h = pickHead('Pozycje', items, c.off);
  if (!items.length) h += '<div class="im-empty">Brak wpisów w tym posiłku.</div>';
  // import (a scanned / shared meal, a recipe): grams can be changed; in both modes items can be unticked
  if (c.mode === 'import') items.forEach((e, i) => { h += '<div class="dm-row ck' + (c.off.has(i) ? ' off' : '') + '"><input type="checkbox" data-copy-on="' + i + '"' + (c.off.has(i) ? '' : ' checked') + ' aria-label="' + esc(e.name) + '">' +
    '<span class="nmw"><span class="nm">' + esc(e.name) + (e.brand ? ' <span class="muted small">' + esc(e.brand) + '</span>' : '') + '</span>' +
    (e.portion ? '<span class="src"><span class="pq" id="dcp-pq' + i + '">' + esc(portionText(e.portion)) + '</span></span>' : '') + '</span>' +
    '<span class="g"><input type="text" inputmode="decimal" data-copy-g="' + i + '" value="' + numIn(e.grams) + '" aria-label="Gramy: ' + esc(e.name) + '">g</span>' +
    (blind() ? '<span class="k"></span>' : '<span class="k" id="dcp-k' + i + '">' + fmt(entryNutrition(e).kcal) + ' kcal</span>') +
    '</div>'; });
  else h += pickRowsHTML(items, c.off, 'data-copy-on');
  $('dcp-list').innerHTML = h;
  $('dcp-ok').disabled = !on.length;
  $('dcp-ok').textContent = 'Dodaj' + (on.length ? ' (' + on.length + ')' : '');
}
function confirmCopy(ev) {
  ev.preventDefault();
  const c = ui.copy; if (!c) return;
  const items = copySource().filter((e, i) => !c.off.has(i)); if (!items.length) return;
  const date = c.date, meal = c.meal, now = Date.now();
  items.forEach((e, i) => state.entries.push({ id: uuid(), date, meal, code: e.code || null, customId: e.customId || null, name: e.name, brand: e.brand || '', grams: e.grams,
    per100: { ...e.per100 }, createdAt: now + i, updatedAt: now + i, deleted: false, ...planFlag(date), ...(c.mode === 'import' && e.portion ? { portion: e.portion } : {}) }));
  closeDialog($('dlg-copy'));
  ui.copy = null; ui.date = date; ui.view = 'diary'; ui.daySum = false;
  commit();
  const el = document.querySelector('#day-meals .meal[data-meal="' + meal + '"]'); if (el) el.scrollIntoView({ block: 'start' });
  flash((c.mode === 'import' ? 'Dodano ' : 'Skopiowano ') + items.length + ' poz. → ' + MEAL_LABELS[meal].toLowerCase() + ', ' + dayTitle(date).toLowerCase());
}
function flash(text, undoIds, undoAdd) {
  ui.toastId = null; ui.undoFn = typeof undoIds === 'function' ? undoIds : null; ui.undoIds = !ui.undoFn && undoIds && undoIds.length ? undoIds : null; ui.undoAdd = !!undoAdd;
  $('toast-text').textContent = text;
  for (const id of ['toast-edit', 'toast-undo', 'toast-scan']) $(id).hidden = true;
  if (ui.undoIds || ui.undoFn) $('toast-undo').hidden = false;
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 4000);
}
const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
async function encodeShare(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  try { return 'z' + b64u(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())); }
  catch (e) { return 'j' + b64u(bytes); }
}
async function decodeShare(str) {
  const bytes = unb64u(str.slice(1));
  const text = str[0] === 'z' ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(bytes);
  const o = JSON.parse(text);
  if (!o || o.v !== 1 || !Array.isArray(o.i)) throw new Error('format');
  const items = o.i.slice(0, 100).filter(r => Array.isArray(r) && typeof r[0] === 'string' && num(r[2], 0) > 0 && num(r[2], 0) <= 10000).map(r => ({
    name: r[0].slice(0, 200), brand: String(r[1] || '').slice(0, 120), grams: num(r[2], 0), code: typeof r[7] === 'string' && r[7] ? r[7].slice(0, 40) : null, customId: null,
    per100: { kcal: Math.max(0, num(r[3], 0)), p: Math.max(0, num(r[4], 0)), f: Math.max(0, num(r[5], 0)), c: Math.max(0, num(r[6], 0)) },
    ...(Array.isArray(r[8]) && normPortion({ n: r[8][0], one: r[8][1], few: r[8][2], many: r[8][3], g: r[8][4] }) ? { portion: normPortion({ n: r[8][0], one: r[8][1], few: r[8][2], many: r[8][3], g: r[8][4] }) } : {}) }));
  if (!items.length) throw new Error('empty');
  return { meal: MEALS.includes(o.m) ? o.m : null, items };
}
// Sharing a meal: a full-screen QR code of the meal's link (shown to someone next to you, read by "Skanuj kod" or a phone
// camera), plus "Udostępnij dane" (the items as plain text) and "Udostępnij link" (system share sheet, else clipboard).
async function shareMeal(meal) {
  const items = mealItems(ui.date, meal); if (!items.length) return;
  const code = await encodeShare({ v: 1, m: meal, i: items.map(e => [e.name, e.brand || '', e.grams, e.per100.kcal, e.per100.p, e.per100.f, e.per100.c, e.code || '', e.portion ? [e.portion.n, e.portion.one, e.portion.few, e.portion.many, e.portion.g] : 0]) });
  const url = location.origin + location.pathname + '#share=' + code, tot = sumEntries(items);
  const summary = items.length + ' poz.' + (blind() ? '' : ' · ' + fmt(tot.kcal) + ' kcal');
  const text = MEAL_LABELS[meal] + ': ' + items.map(e => e.name).slice(0, 4).join(', ') + (items.length > 4 ? '…' : '') + ' (' + summary.replace(' · ', ', ') + ')';
  const data = MEAL_LABELS[meal] + ' (' + longDate(ui.date) + ')\n' + items.map(e => { const n = entryNutrition(e); return '• ' + e.name + (e.brand ? ' (' + e.brand + ')' : '') + ': ' + (e.portion ? portionText(e.portion) + ' = ' : '') + fmt(e.grams) + ' g, ' + fmt(n.kcal) + ' kcal, B ' + fmt(n.p, 1) + ' T ' + fmt(n.f, 1) + ' W ' + fmt(n.c, 1); }).join('\n') +
    '\nRazem: ' + fmt(tot.kcal) + ' kcal, B ' + fmt(tot.p) + ' g, T ' + fmt(tot.f) + ' g, W ' + fmt(tot.c) + ' g';
  showQR({ eyebrow: 'Udostępnij posiłek', heading: MEAL_LABELS[meal] + ' · ' + dayTitle(ui.date).toLowerCase(), summary, what: 'posiłku', too: 'Ten posiłek ma za dużo pozycji na kod QR. Udostępnij link.',
    help: 'Pokaż ten ekran drugiej osobie. W CalTracku: <b>Dodaj → Skanuj kod</b>; zwykły aparat w telefonie też otworzy link.', title: 'CalTrack · ' + MEAL_LABELS[meal], text, url, data });
}
// The full-screen QR dialog (meal, plan, workout): o = { eyebrow, heading, summary, help (HTML), too, what, title, text, url, data }
function showQR(o) {
  ui.qrShare = o;
  $('qr-eyebrow').textContent = o.eyebrow;
  $('qr-title').textContent = o.heading;
  $('qr-sum').textContent = o.summary;
  $('qr-help').innerHTML = o.help;
  const qr = qrEncode(o.url, 'L');
  $('qr-box').innerHTML = qr ? qrSVG(qr) : '<div class="msg err">' + esc(o.too) + '</div>';
  openDialog($('dlg-qr'));
}
async function shareOut(kind) {   // kind: 'link' | 'data'
  const s = ui.qrShare; if (!s) return;
  const payload = kind === 'link' ? { title: s.title, text: s.text, url: s.url } : { title: s.title, text: s.data };
  if (navigator.share) { try { await navigator.share(payload); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const v = kind === 'link' ? s.url : s.data;
  try { await navigator.clipboard.writeText(v); flash(kind === 'link' ? 'Skopiowano link do ' + s.what + '.' : 'Skopiowano listę.'); }
  catch (e) { window.prompt(kind === 'link' ? 'Skopiuj link do ' + s.what + ':' : 'Skopiuj listę:', v); }
}
async function openShareCode(code, to) {
  try { const d = await decodeShare(code); ui.view = 'diary'; ui.daySum = false; render(); openCopy('import', d.meal, d.items, to); }
  catch (e) { flash('Nieprawidłowy lub uszkodzony link do posiłku.'); }
}
/* Drive setup link: <app>#drive=<OAuth Client ID>. Opening it (or pasting it into the Client ID field / the add search)
   stores the Client ID on this device, so a phone needs no typing. The ID is not secret (it only names the OAuth app). */
const CLIENT_ID_RE = /[0-9]+-[a-z0-9_]+\.apps\.googleusercontent\.com/i;
function extractClientId(text) { const m = CLIENT_ID_RE.exec(String(text || '')); return m ? m[0] : String(text || '').trim(); }
function driveLink(cid) { return location.origin + location.pathname + '#drive=' + encodeURIComponent(cid); }
function applyDriveLink(text) {
  const cid = extractClientId(decodeURIComponent(text)); if (!CLIENT_ID_RE.test(cid)) return false;
  state.settings.driveClientId = cid; saveState(); Sync.client = null;   // device-level value: no touchSettings()
  closeDialog($('dlg-multi')); ui.multi = null;
  ui.view = 'settings'; ui.stab = 'dane'; render();
  $('sync-section').scrollIntoView({ block: 'start' });
  const m = $('sync-msg'); m.className = 'msg ok';
  m.textContent = local.connected ? 'Zapisano Client ID z linku.' : 'Zapisano Client ID z linku. Kliknij „Połącz z Google Drive” i zaloguj się do Google.';
  return true;
}
function handleShareHash() {
  const d = /[#&]drive=([^&]+)/.exec(location.hash);
  if (d) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } applyDriveLink(d[1]); return; }
  const pl = /[#&](plan|join)=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (pl) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } openLinkCode(pl[1], pl[2], false); return; }
  const m = /[#&]share=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (!m) return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
  openShareCode(m[1]);
}
// Toasts sit above the diary's bottom bar (its height varies).
function updateDiaryHead() {
  document.documentElement.style.setProperty('--addbar-h', $('add-bar').offsetHeight + 'px');
}
window.addEventListener('resize', () => { if (ui.view === 'diary') updateDiaryHead(); });
function scrollTop() { const m = document.querySelector('main'); if (m) m.scrollTop = 0; }
function hideToast() { $('toast').hidden = true; ui.toastId = null; ui.undoIds = null; ui.undoFn = null; for (const id of ['toast-edit', 'toast-undo', 'toast-scan']) $(id).hidden = false; }
$('dlg-multi').addEventListener('close', () => { if (Scanner.ctx === 'add') Scanner.stop(); });
$('dlg-fscan').addEventListener('close', () => { if (Scanner.ctx === 'fit') Scanner.stop(); });
$('scan-photo').addEventListener('change', (ev) => { const f = ev.target.files && ev.target.files[0]; Scanner.photo(f); ev.target.value = ''; });


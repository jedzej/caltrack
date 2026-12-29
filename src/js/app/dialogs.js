/* ---------- Entry dialog ---------- */
function openDialog(d) { try { if (!d.open) d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
function closeDialog(d) { try { d.close(); } catch (e) { d.removeAttribute('open'); } }
// Closing a dialog gives focus back to whatever had it (e.g. the tapped day bar), and iOS Safari then draws the focus ring
// around it. After touch / mouse use drop that restored focus; keyboard users keep it.
let lastPointer = false;
document.addEventListener('pointerdown', () => { lastPointer = true; }, { capture: true, passive: true });
document.addEventListener('keydown', () => { lastPointer = false; }, true);
document.addEventListener('close', ev => {
  if (!lastPointer || !(ev.target instanceof HTMLDialogElement)) return;
  setTimeout(() => { const a = document.activeElement; if (a && a !== document.body && !a.closest('dialog[open]') && !a.matches('input, textarea, select')) a.blur(); }, 0);
}, true);
$('day-bar').addEventListener('click', () => { if (lastPointer) $('day-bar').blur(); });

function openEntryDialog(product, entry, opts) {
  ui.entryBack = null;
  ui.fromScan = !!(opts && opts.scan);
  ui.entryRecipe = !entry && !!(opts && opts.recipe);   // add to the recipe being edited instead of the diary
  ui.entryRow = opts && opts.row != null ? opts.row : null;   // a row of the add sheet's list ("Dodaj"): only its amount changes
  $('de-when').hidden = ui.entryRecipe || ui.entryRow != null;
  ui.product = product; ui.editing = entry || null; ui.entrySwap = null;
  $('de-swapped').hidden = true;   // a tap on the name picks another product (see openEntrySwap)
  $('de-when-l').textContent = entry ? 'Posiłek' : 'Dodaj do';
  $('de-eyebrow').hidden = !entry;
  ui.entryDate = entry ? entry.date : ui.date;
  renderEntryHead(product);
  const recent = recentGrams(product);
  const units = product.units || [];
  const lastP = renamedUnit(product, entry ? entry.portion : lastPortionOf(product));
  const uopts = unitsFor(product, lastP);
  ui.entryUnits = uopts; ui.entryTyped = false;   // typed by hand: a unit change then keeps the number
  ui.entryAuto = null; ui.entryAutoOff = false; $('de-auto').hidden = true; $('entry-unit').classList.remove('auto');   // the amount switched to grams by itself (see autoGrams)
  $('entry-unit').innerHTML = unitOptions(uopts);
  $('entry-unit').disabled = uopts.length < 2;   // grams only: nothing to choose
  renderUnitSeg();
  let ui0 = 0, val;
  if (entry) { if (entry.portion) { ui0 = uopts.findIndex(o => o.one === entry.portion.one); val = entry.portion.n; } else val = entry.grams; }
  else if (lastP) { ui0 = uopts.findIndex(o => o.one === lastP.one); val = lastP.n; }
  else if (!recent.length && units[0]) { ui0 = 1; val = 1; }
  else val = recent[0] || product.serv || 100;
  if (ui0 < 0) { ui0 = 0; val = entry ? entry.grams : 100; }
  setEntryUnit(ui0, Math.round(val * 100) / 100);
  renderEntryQuick(product, recent);
  const meal = entry ? entry.meal : (ui.prefMeal || nowMeal());
  ui.entryMeal = meal;
  renderEntryMeals();
  $('de-delete').hidden = !entry || ui.entryRow != null; disarm($('de-delete'));
  $('de-eaten').hidden = !(entry && entry.planned) || ui.entryRow != null;
  $('de-save').textContent = entry ? 'Zapisz' : ui.entryRecipe ? 'Dodaj do przepisu' : 'Dodaj';
  $('de-msg').textContent = '';
  $('dlg-entry').querySelector('.dlg').scrollTop = 0;
  updatePreview();
  openDialog($('dlg-entry'));
  $('entry-grams').focus(); selectAll($('entry-grams'));   // synchronously, inside the tap: iOS opens the keyboard only then (selectAll picks the value)
}
// Units renamed in the data (fries: "mała porcja" -> "małe", pizza: "cała (32 cm)" -> "32cm"): a portion saved under the old name takes the new one.
const UNIT_RENAMED = { 'mała porcja': 'małe', 'średnia porcja': 'średnie', 'duża porcja': 'duże', 'cała (32 cm)': '32cm' };
function renamedUnit(product, p) {
  const u = p && UNIT_RENAMED[p.one] && (product.units || []).find(x => x.one === UNIT_RENAMED[p.one]);
  return u ? { ...p, one: u.one, few: u.few, many: u.many } : p;
}
function renderEntryHead(product) {
  $('de-name-t').textContent = product.name;
  renderFavBtn();
  $('de-brand').textContent = [product.brand, product.qty].filter(Boolean).join(' · ');
  $('de-edible').hidden = !product.edible; $('de-edible').textContent = product.edible ? 'Waga i wartości na 100 g: ' + product.edible : '';   // what is weighed: peeled, without the stone…
}
// The quick amounts under the field: recent grams, the serving, and counts of the product's units.
function renderEntryQuick(product, recent) {
  const units = product.units || [];
  const q = recent.map(g => ({ g, rec: true }));
  const add = g => { if (g > 0 && !q.some(x => x.g === g) && q.length < 6) q.push({ g }); };
  if (product.serv) add(Math.round(product.serv * 10) / 10);
  if (!units.length) for (const g of (recent.length ? [100, 200] : [50, 100, 150, 200])) add(g);
  $('de-quick').innerHTML = q.map(x => '<button type="button" data-action="quick" data-g="' + x.g + '"' + (x.rec ? ' class="rec" title="ostatnio"' : '') + '>' +
    (x.g === product.serv && !x.rec ? 'porcja ' : '') + fmt(x.g, x.g % 1 ? 1 : 0) + ' g' + (x.rec && units[0] && piecesOf(x.g, units[0]) ? ' <small>' + piecesOf(x.g, units[0]) + '</small>' : '') + '</button>').join('');
  let ph = '';
  units.forEach((u, ui_) => {
    const counts = ui_ === 0 ? (u.g >= 100 ? [0.5, 1, 2] : [1, 2, 3]) : [1, 2];
    for (const n of counts) { const g = Math.round(n * u.g * 10) / 10; ph += '<button type="button" data-action="quick-unit" data-u="' + ui.entryUnits.findIndex(o => o.one === u.one) + '" data-n="' + n + '"><b>' + countText(fmtCount(n), u, n) + '</b> <small>' + fmt(g) + ' g</small></button>'; }
  });
  $('de-pieces').innerHTML = ph; $('de-pieces').hidden = !ph; $('de-quick').hidden = !q.length;
}
// A tap on the name (a Diary entry, a new one, a row of the add sheet's list): another product in its place, with the same amount: grams stay grams; a unit
// stays with the same count (the new product's own weight of it when it has that unit, else the old unit's weight).
function openEntrySwap() {
  const p = ui.product; if (!p) return;
  const w = fold(p.name).split(' ').find(x => x.length > 2 && !/^\d/.test(x)) || fold(p.name).split(' ')[0] || '';
  const row = ui.entryRow != null && ui.multi && ui.multi.rows[ui.entryRow];
  ui.alt = { entry: true, base: [] };
  ui.alt.base = row ? row.cands.slice() : w ? searchProducts(w, 60).items : [];   // a list's row: what matched its text
  if (!ui.alt.base.some(c => prodKey(c) === prodKey(p))) ui.alt.base.unshift(p);
  ui.alt.list = ui.alt.base.slice();
  $('da-title').textContent = p.name;
  $('da-search').value = '';
  renderAlt();
  openDialog($('dlg-alt'));
  $('da-list').scrollTop = 0;
}
function swapEntryProduct(c) {
  if (!c) return;
  if (!ui.entrySwap) ui.entrySwap = { orig: ui.product };
  const back = prodKey(c) === prodKey(ui.entrySwap.orig);
  if (back) c = ui.entrySwap.orig;
  const u = entryUnitObj(), raw = $('entry-grams').value;
  ui.product = c;
  renderEntryHead(c);
  const uopts = unitsFor(c, u.g === 1 ? null : u);
  ui.entryUnits = uopts;
  ui.entryAuto = null; ui.entryAutoOff = false; $('de-auto').hidden = true; $('entry-unit').classList.remove('auto');
  $('entry-unit').innerHTML = unitOptions(uopts);
  $('entry-unit').disabled = uopts.length < 2;
  renderUnitSeg();
  const i = Math.max(0, uopts.findIndex(o => o.one === u.one));
  ui.entryUnit = i; $('entry-unit').value = String(i); $('entry-grams').value = raw;
  renderEntryQuick(c, recentGrams(c));
  const o = ui.entrySwap.orig;
  $('de-swapped').innerHTML = back ? '' : '<span>Zamiast: <b>' + esc(o.name) + '</b>' + (o.brand ? ' <small>' + esc(o.brand) + '</small>' : '') + '</span>' +
    '<button type="button" class="btn ghost sm" data-action="entry-swap-undo">Przywróć</button>';
  $('de-swapped').hidden = back;
  if (back) ui.entrySwap = null;
  $('de-msg').textContent = '';
  updatePreview();
}
function renderFavBtn() { const on = !!ui.product && isFav(ui.product), b = $('de-fav'); b.innerHTML = STAR(on); b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'; }
// Typed a number in a unit that makes no sense for one entry ("100" kromek = 6 kg): the number becomes grams, with a note and a way back.
function autoGrams() {
  const u = entryUnitObj(), v = num(String($('entry-grams').value).replace(',', '.'), NaN);
  if (ui.entryAutoOff || u.g === 1 || !implausibleAmount(v, u.g, ui.product && ui.product.kcal)) return;
  const n = v, nw = countText(fmt(n), u, n), g = n * u.g;
  ui.entryAuto = { i: ui.entryUnit, n };
  ui.entryUnit = 0; $('entry-unit').value = '0'; $('entry-unit').classList.add('auto');
  $('de-auto').innerHTML = '<span class="da-t"><span class="da-h">Liczę ' + esc(fmt(n)) + ' g</span>, bo ' +
    esc(nw + ' to ' + (g >= 1000 ? fmt(Math.round(g / 100) / 10, Math.round(g / 100) % 10 ? 1 : 0) + ' kg' : fmt(g) + ' g') + (blind() ? '' : ' i ' + fmt(g * num(ui.product.kcal, 0) / 100) + ' kcal') + '.') + '</span>' +
    '<button type="button" class="btn ghost sm" data-action="entry-auto-undo">Wróć do: ' + esc(nw) + '</button>';
  $('de-auto').hidden = false;
}
function setEntryUnit(i, val) { ui.entryUnit = i; ui.entryTyped = false; $('entry-unit').value = String(i); $('entry-grams').value = numIn(val); }
const entryUnitObj = () => (ui.entryUnits || [])[ui.entryUnit || 0] || { one: 'g', g: 1 };
function entryGrams() { const v = num(String($('entry-grams').value).replace(',', '.'), NaN), u = entryUnitObj(); return v * u.g; }
function recentGrams(p) {   // last 3 distinct amounts used for this product
  const out = [];
  const list = state.entries.filter(e => !e.deleted && (p.code ? e.code === p.code : p.customId && e.customId === p.customId)).sort((a, b) => b.createdAt - a.createdAt);
  for (const e of list) { const g = Math.round(num(e.grams, 0) * 10) / 10; if (g > 0 && !out.includes(g)) out.push(g); if (out.length === 3) break; }
  return out;
}
function renderEntryMeals() {
  $('de-when-txt').textContent = MEAL_LABELS[ui.entryMeal] + ' · ' + dayTitle(ui.entryDate).toLowerCase();
  const p = ui.calPick;   // the day-and-meal modal is open over the dialog: its meals follow
  if (p && p.entry && !$('cal-meal-box').hidden) $('cal-meals').innerHTML = mealPickHTML(ui.entryMeal, 'entry-meal', ui.entryDate);
  renderEntryLeft();
}
// Calories left on day k to reach its goal: { goal, eaten, left }, or null (no goal, blind mode). A future day counts its plan.
// excludeId: an entry being edited (its new amount is passed as `add` instead).
function kcalLeft(k, excludeId) {
  if (blind()) return null;
  const g = goalAt(state, k); if (!g || !(g.kcal > 0)) return null;
  const fut = k > todayKey(), list = liveEntries(state, k).filter(e => e.id !== excludeId).map(e => fut && e.planned ? { ...e, planned: false } : e);
  const t = sumEntries(list);
  const L = q => Math.round(g[q]) - Math.round(t[q]);   // rounded like the Diary tiles
  return { goal: g, eaten: t, left: { kcal: L('kcal'), p: L('p'), f: L('f'), c: L('c') } };
}
// One line: "Po dodaniu zostanie dziś: 650 kcal 40 B 20 T 80 W" (next to the buttons of "Kopiuj"). add: { kcal, p, f, c } being added (the line then shows what will be left after it), or null.
function kcalLeftHTML(k, add, opts) {
  const r = kcalLeft(k, opts && opts.excludeId); if (!r) return '';
  const on = add && (add.kcal > 0 || !!(opts && opts.after)), edit = !!(opts && opts.excludeId);
  // the label on its own line, then "650 kcal 40 B 20 T 80 W": each figure with its unit after it, small and light (as the Diary's entries)
  const v = (key, u) => { const x = r.left[key] - (on ? add[key] || 0 : 0), o = Math.round(x) < 0; return '<span><b' + (o ? ' class="over"' : '') + '>' + (o ? '−' : '') + fmt(Math.abs(x)) + '</b>' + mU(u) + '</span>'; };
  const macros = [['p', 'B'], ['f', 'T'], ['c', 'W']].filter(([key]) => r.goal[key] > 0).map(([key, l]) => v(key, l));
  const day = k === todayKey() ? 'dziś' : 'na ' + dayTitle(k).toLowerCase();
  return '<span class="kl-h">' + (on ? (edit ? 'Po zmianie' : 'Po dodaniu') + ' zostanie ' + day : 'Zostało ' + day) + ':</span><span class="kl-v">' + v('kcal', 'kcal') + macros.join('') + '</span>';
}
const per100Add = (p, g) => p && g > 0 ? { kcal: num(p.kcal, 0) * g / 100, p: num(p.p, 0) * g / 100, f: num(p.f, 0) * g / 100, c: num(p.c, 0) * g / 100 } : null;
// Under the amount: a small table with the product's kcal and macros per 100 g and for this portion.
function renderEntryLeft() {
  const el = $('de-sum'); if (!el) return;
  const p = ui.product;
  if (blind() || !p) { el.innerHTML = ''; el.hidden = true; return; }
  const gv = entryGrams(), g = gv > 0 ? gv : 0, k = g / 100, u = entryUnitObj();
  const u0 = p.units && p.units[0], n = u.g === 1 && u0 && g > 0 ? Math.round(g / u0.g * 10) / 10 : 0;
  const pc = u.g !== 1 ? (g ? '= ' + fmt(g, g % 1 ? 1 : 0) + ' g' : '') : n ? '≈ ' + countText(n === 0.5 ? '½' : fmt(n, n % 1 ? 1 : 0), u0, n) : '';
  const row = (cls, label, f) => '<tr class="' + cls + '"><th>' + label + '</th><td>' + fmt(p.kcal * f) + '</td><td>' + fmt(p.p * f, 1) + '</td><td>' + fmt(p.f * f, 1) + '</td><td>' + fmt(p.c * f, 1) + '</td></tr>';
  el.innerHTML = '<table><thead><tr><th></th><th>kcal</th><th>B</th><th>T</th><th>W</th></tr></thead><tbody>' +
    row('ds-100', 'Na 100 g', 1) + row('ds-p', 'Ta porcja' + (pc ? '<small>' + pc + '</small>' : ''), k) + '</tbody></table>';
  el.hidden = false;
}
// Up to 4 units: a button group in place of the dropdown (the <select> stays the state, see markUnitSeg).
function renderUnitSeg() {
  const u = ui.entryUnits || [], seg = $('entry-useg'), on = u.length > 1 && u.length <= 4;
  seg.hidden = !on; $('entry-unit').hidden = on;
  seg.innerHTML = on ? u.map((o, i) => '<button type="button" data-action="entry-unit-pick" data-i="' + i + '" aria-pressed="false"><b>' + esc(o.one) + '</b>' + (i ? '<small>' + fmt(o.g, o.g % 1 ? 1 : 0) + ' g</small>' : '') + '</button>').join('') : '';
}
function markUnitSeg() {
  const seg = $('entry-useg'); if (seg.hidden) return;
  const v = $('entry-unit').value;
  for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.i === v));
  seg.classList.toggle('auto', $('entry-unit').classList.contains('auto'));
}
function updatePreview() { markUnitSeg(); renderEntryLeft(); }
function saveEntry() {
  const g = Math.round(entryGrams() * 10) / 10, u = entryUnitObj();
  if (!(g > 0) || g > 10000) { $('de-msg').textContent = u.g === 1 ? 'Podaj ilość w gramach (od 1 do 10 000).' : 'Podaj ilość (' + u.one + ').'; $('entry-grams').focus(); return; }
  const portion = u.g === 1 ? null : normPortion({ n: num(String($('entry-grams').value).replace(',', '.'), 0), one: u.one, few: u.few, many: u.many, g: u.g });
  ui.entryBack = null;
  if (ui.entryRow != null) {   // back to the add sheet's list with the row's new amount
    const i = ui.entryRow, r = ui.multi && ui.multi.rows[i];
    ui.entryRow = null; ui.editing = null;
    closeDialog($('dlg-entry'));
    if (r && ui.entrySwap) { const m = ui.multi, k = prodKey(ui.product); m.picks[r.raw] = k; (m.pickP || (m.pickP = {}))[k] = ui.product; }   // another product picked by its name
    ui.entrySwap = null;
    if (r) multiSetQty(i, g, portion);   // also written into the typed list, so editing the list keeps it
    else if (ui.multi) renderMultiList();
    return;
  }
  if (ui.entryRecipe) {
    ui.entryRecipe = false; ui.fromScan = false; ui.entrySwap = null;
    closeDialog($('dlg-entry'));
    draftAdd([recipeItem(ui.product, g, portion)], ui.product.name + ' ' + (portion ? portionText(portion) : fmt(g) + ' g'));
    return;
  }
  const meal = ui.entryMeal || nowMeal();
  const now = Date.now(), p = ui.product;
  if (ui.editing) {
    const e = state.entries.find(x => x.id === ui.editing.id);
    if (e && ui.entrySwap) { e.code = p.code || null; e.customId = p.customId || null; e.name = p.name; e.brand = p.brand || ''; e.per100 = { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) }; }
    if (e) { e.grams = g; e.meal = meal; e.date = ui.entryDate || e.date; e.updatedAt = now; if (portion) e.portion = portion; else delete e.portion; }
  } else {
    var added = { id: uuid(), date: ui.entryDate || ui.date, meal, code: p.code || null, customId: p.customId || null, name: p.name, brand: p.brand || '', grams: g,
      per100: { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) }, createdAt: now, updatedAt: now, deleted: false, ...planFlag(ui.entryDate || ui.date), ...(portion ? { portion } : {}) };
    state.entries.push(added);
  }
  ui.entrySwap = null;
  const wasAdd = !ui.editing, fromScan = ui.fromScan; ui.fromScan = false;
  ui.editing = null; ui.prefMeal = null;
  closeDialog($('dlg-entry'));
  if (wasAdd) { ui.date = added.date; ui.view = 'diary'; ui.daySum = false; }   // show the day it went to
  commit();
  if (fromScan && added) showToast(added);   // offers Zmień / Cofnij / Skanuj dalej
  if (wasAdd) { const el = document.querySelector('#day-meals .meal[data-meal="' + meal + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }
}

// "Na pewno?": a small modal over the current one; ok runs only after its confirming button.
function askConfirm(title, text, okLabel, ok) {
  $('cf-title').textContent = title; $('cf-text').textContent = text; $('cf-ok').textContent = okLabel;
  $('cf-ok').onclick = () => { closeDialog($('dlg-confirm')); ok(); };
  openDialog($('dlg-confirm'));
}
/* ---------- Two-step confirm ---------- */
const ICONS = {from: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/><path d="M20 4l-9 9M11 7v6h6"/></svg>', to: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/><path d="M11 13l9-9M14 4h6v6"/></svg>', share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>', del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>', recipe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M12 6v6M9 9h6"/></svg>', more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>', plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'};
// The meal's "⋮": a modal with what can be done with the meal as tiles (copy from / to another day, save as recipe, share;
// all but the first need entries) and "Usuń posiłek" on the left of the footer, by "Anuluj".
const mealMenuHTML = m => '<button type="button" class="mh-ico" data-action="meal-menu" data-meal="' + m + '" aria-haspopup="dialog" title="Więcej" aria-label="Więcej: ' + MEAL_LABELS[m] + '">' + ICONS.more + '</button>';
function openMealActions(m) {
  const n = liveEntries(state, ui.date).filter(e => e.meal === m).length;
  const it = (action, icon, label) => '<button type="button" data-action="' + action + '" data-meal="' + m + '">' + icon + '<span>' + label + '</span></button>';
  $('ma-eyebrow').textContent = dayTitle(ui.date) + (n ? ' · ' + n + ' ' + plWpis(n) : '');
  $('ma-title').textContent = MEAL_LABELS[m];
  $('ma-list').innerHTML = it('copy-from', ICONS.from, 'Kopiuj z…') +
    (n ? it('copy-to', ICONS.to, 'Kopiuj do…') + it('recipe-save', ICONS.recipe, 'Zapisz jako przepis') + it('share-meal', ICONS.share, 'Udostępnij') : '');
  const del = $('ma-delete'); disarm(del); del.hidden = !n; del.dataset.meal = m;
  openDialog($('dlg-mact'));
}
// A tile closes the modal before it runs (it may open another dialog); "Usuń posiłek" only on the second, confirming tap.
$('ma-list').addEventListener('click', ev => { if (ev.target.closest('button')) closeDialog($('dlg-mact')); });
$('ma-delete').addEventListener('click', ev => { if (ev.currentTarget.dataset.armed === '1') setTimeout(() => closeDialog($('dlg-mact')), 0); });
// Each value with its unit ("kcal", B, T, W) in small muted type after it; the columns line up with the day bar's legend at the top.
const mU = u => '<small class="mu">' + u + '</small>';
const macroLine = (n, kcalHTML) => '<span class="mk">' + kcalHTML + mU('kcal') + '</span><span>' + fmt(n.p) + mU('B') + '</span><span>' + fmt(n.f) + mU('T') + '</span><span>' + fmt(n.c) + mU('W') + '</span>';
// An entry's amount: its portion as entered ("2 szt.", "3 łyżki"), else the grams.
const qtyHTML = e => e.portion ? '<span class="pq">' + esc(portionText(e.portion)) + '</span>' : fmt(e.grams, e.grams % 1 ? 1 : 0) + mU('g');
// Collapsing: by default only the current meal (closest by time of day, as nowMeal()) is open; a tap on the name toggles it
// (remembered per day and meal until the Diary is entered again, see render()); a meal opens by itself when an entry was
// added to it since then and since the meal was last toggled.
function mealOpen(k, m, items) {
  const o = (ui.mealOpen || {})[k + '|' + m], last = items.reduce((a, e) => Math.max(a, e.createdAt || 0), 0);
  if (last > Math.max(ui.mealReset || 0, o ? o.at : 0)) return true;
  return o ? o.v : m === nowMeal();
}
const plPozycja = n => n === 1 ? 'pozycja' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'pozycje' : 'pozycji';
function mealTwoLineHTML(m, items, sum, isNow, k) {
  const b = blind(), planned = items.filter(e => e.planned).length, open = !items.length || mealOpen(k, m, items);   // nothing to fold in an empty meal
  let ms = '';
  if (!b) {   // an empty meal shows 0 0 0 0
    if (items.length && items.every(e => e.planned)) { const ps = sumEntries(items.map(e => ({ ...e, planned: false }))); ms = '<span class="msum mgrid plan" title="Plan">' + macroLine(ps, fmt(ps.kcal)) + '</span>'; }
    else ms = '<span class="msum mgrid">' + macroLine(sum, fmt(sum.kcal)) + '</span>';
  }
  let h = '<div class="meal two' + (open ? '' : ' shut') + (items.length ? '' : ' bare') + (isNow ? ' now' : '') + '" data-meal="' + m + '"><div class="meal-head"><div class="mh-l"><h3>' + (items.length ? '<button type="button" class="mt" data-action="meal-toggle" data-meal="' + m + '" aria-expanded="' + open + '">' : '<span class="mt empty">') + '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' + MEAL_LABELS[m] +
    (isNow ? ' <span class="now-clk" title="Teraz">' + CLOCK + '<span class="sr-only">teraz</span></span>' : '') + (!open && items.length ? ' <span class="mcnt">' + items.length + ' ' + plPozycja(items.length) + '</span>' : '') + (items.length ? '</button>' : '</span>') + '</h3>' + ms + '</div><span class="mh-btns">' +
    (planned && k <= todayKey() ? '<button type="button" class="btn sm eaten-btn" data-action="meal-eaten" data-meal="' + m + '">✓ Zjedzone' + (planned > 1 ? ' (' + planned + ')' : '') + '</button>' : '') +
    '<button type="button" class="mh-ico add" data-action="add-to-meal" data-meal="' + m + '" title="Dodaj" aria-label="Dodaj do: ' + MEAL_LABELS[m] + '">' + ICONS.plus + '</button>' + mealMenuHTML(m, items.length) + '</span></div>';
  if (open) for (const e of items) {
    const n = entryNutrition(e);
    h += '<button type="button" class="dentry2' + (e.planned ? ' planned' : '') + '" data-action="edit-entry" data-id="' + esc(e.id) + '" title="' + esc(e.name + (e.brand ? ' · ' + e.brand : '') + (e.planned ? ' (zaplanowane)' : '')) + '">' +
      '<span class="l1"><span class="dn">' + (e.planned ? '<span class="tag plan-tag">plan</span>' : '') + esc(e.name) + (e.brand ? ' <small>' + esc(e.brand) + '</small>' : '') + '</span>' +
      '<span class="dq">' + qtyHTML(e) + '</span></span>' +
      (b ? '' : '<span class="l2 mgrid">' + macroLine(n, fmt(n.kcal)) + '</span>') + '</button>';
  }
  h += '</div>';
  return h;
}
function armed(btn) {
  if (btn.dataset.armed === '1') { disarm(btn); return true; }
  btn._orig = btn.innerHTML; btn.dataset.armed = '1'; btn.textContent = btn.dataset.armLabel || 'Na pewno? Kliknij ponownie';
  clearTimeout(btn._t); btn._t = setTimeout(() => disarm(btn), 4000);
  return false;
}
function disarm(btn) { if (btn.dataset.armed === '1' && btn._orig != null) { btn.innerHTML = btn._orig; } btn.dataset.armed = '0'; clearTimeout(btn._t); }

/* ---------- Check goal (blind mode reveal) ---------- */
function openCheck() {
  const k = ui.date, t = dayTotals(k), g = goalAt(state, k) || { kcal: 0, p: 0, f: 0, c: 0 }, v = verdict(t.kcal, g.kcal);
  $('dc-date').textContent = dayTitle(k) + ' · ' + longDate(k);
  const box = $('dc-verdict'); box.dataset.v = v.status;
  const labels = { below: 'Poniżej celu', within: 'W celu', above: 'Powyżej celu', nogoal: 'Brak celu' };
  $('dc-v').textContent = labels[v.status];
  $('dc-text').textContent = v.status === 'below' ? 'Możesz jeszcze zjeść około ' + fmt(v.diff) + ' kcal.' :
    v.status === 'above' ? 'Cel przekroczony o około ' + fmt(v.diff) + ' kcal.' :
      v.status === 'within' ? 'Jesteś w przedziale 90–105% celu kalorii.' : 'Ten dzień jest bez celu, tylko zliczasz. Zjedzone: ' + fmt(t.kcal) + ' kcal.';
  const row = (nm, a, b, u) => '<div class="lb-row"><span class="nm">' + nm + '</span><span class="vl">' + fmt(a, u === 'kcal' ? 0 : 1) + ' <span>' + (b > 0 ? '/ ' + fmt(b) + ' ' : '') + u + '</span></span></div>';
  $('dc-details').innerHTML = '<div class="label-box"><p class="lb-title" style="font-size:22px">Wartość odżywcza</p><div class="lb-sub">suma dnia</div>' +
    row('Energia', t.kcal, g.kcal, 'kcal') + row('Białko', t.p, g.p, 'g') + row('Tłuszcz', t.f, g.f, 'g') + row('Węglowodany', t.c, g.c, 'g') + '</div>';
  $('dc-details').hidden = true;
  $('dc-more').hidden = false;
  openDialog($('dlg-check'));
}
$('dlg-check').addEventListener('close', () => { $('dc-details').hidden = true; $('dc-details').innerHTML = ''; });


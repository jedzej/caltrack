/* ---------- Multi-add from free text / dictation ---------- */
const UNIT_FALLBACK_G = { lyzka: 15, lyzeczka: 5, garsc: 30, szklanka: 250, kromka: 60, plaster: 15, kostka: 5, zabek: 5, kubek: 150, puszka: 300, opakowanie: 200, kawalek: 50, talerz: 300, kulka: 125, galka: 50, butelka: 500, kieliszek: 100, kufel: 500, arkusz: 275 };
const FOOD_STOP = new Set(['z', 'ze', 'w', 'na', 'do', 'od', 'dla', 'troche', 'jakis', 'jakies', 'jakiegos', 'okolo', 'ok', 'tego', 'ten', 'ta', 'to']);
// A name without what follows "bez": "Herbata (napar, bez cukru)" is not a match for "cukru".
const withoutBez = n => n.replace(/(^| )bez( .*|$)/, '').trim();
const prodKey = p => p.recipeId ? 'r:' + p.recipeId : p.code ? 'c:' + p.code : p.customId ? 'u:' + p.customId : 'n:' + fold(p.name) + '|' + fold(p.brand || '');
// Words that name a maker: more products have them in the brand than only in the name ("krakus", "mlekovita", but not "kabanos"
// or "deser", which some brands contain too), and no basic product has them in its name or aliases. Counted once, on first use.
let brandWords = null;
function isBrandWord(w) {
  if (!DB.rows || !DB.rows.length) return false;
  if (!brandWords) {
    brandWords = new Map();
    DB.rows.forEach((r, i) => {
      const bw = new Set(fold(r[DB.I.brand]).split(' '));
      for (const x of bw) brandWords.set(x, (brandWords.get(x) || 0) + 1);
      for (const x of new Set(DB.normName[i].split(' '))) if (!bw.has(x)) brandWords.set(x, (brandWords.get(x) || 0) - 1);
    });
    for (const b of BASIC) for (const x of b.norm.split(' ')) brandWords.delete(x);
  }
  return w.length > 3 && brandWords.get(w) > 0;
}
// -> { p, basic, tier: 'all' | 'brand' | 'first' | 'db', cands } ; basic = best generic product (lends piece weights), cands = alternatives to pick from
function matchFood(name, history) {
  const words = name.split(' ').filter(w => w.length > 1 && !FOOD_STOP.has(w) && !/^\d/.test(w));
  if (!words.length) return null;
  const all = [0, 1].map(sh => words.map(w => foodStem(w, sh)));
  const first = words.length > 1 ? [0, 1].map(sh => [foodStem(words[0], sh)]) : [];
  const fits = (w, st, t) => w.startsWith(st) && !wordClash(t, w);
  const starts = (hay, st, t) => hay.split(' ').some(w => fits(w, st, t) && w.length <= st.length + 4);   // stem starts a word of similar length
  const local = (stems, typed) => {   // history + basic products, every stem must start a word; sorted best first
    const found = [];
    const consider = (p, isHist, rank) => {
      // m: what the name and aliases may match ("norm" begins with the name, then the aliases)
      const n = fold(p.name), norm = p.norm || '', m = withoutBez(n) + ' ' + (norm.startsWith(n) ? norm.slice(n.length) : norm), hay = m + ' ' + fold(p.brand || '');
      if (!starts(m, stems[0], typed[0]) || !stems.every((st, i) => starts(hay, st, typed[i]))) return;
      const extra = n.split(' ').filter(w => !stems.some(st => w.startsWith(st))).length;
      // Several products whose name starts with the typed word: the one eaten most recently wins (history comes newest first),
      // ahead of recipes, favourites and basic products. A name that only contains the word ("Masło do chleba" for "chleb")
      // keeps the usual order.
      const head = fits(n.split(' ')[0], stems[0], typed[0]);
      // How far the name's words are from the typed ones: "masła" fits "Masło" but not "Maślanka", which only shares the stem.
      // A loose fit loses the history bonus and ranks behind the close ones.
      const off = stems.reduce((a, st, i) => {
        const ws = m.split(' ').filter(w => fits(w, st, typed[i]));
        return a + (ws.length ? Math.min(...ws.map(w => Math.max(0, Math.abs(w.length - (typed[i] || st).length) - 2))) : 0);
      }, 0);
      // A typed word that is word for word an alias but not in the name ("pomidorki" for "Pomidor koktajlowy").
      const nw = n.split(' '), aw = (p.norm || '').split(' ');
      const alias = typed.slice(0, stems.length).filter(t => !nw.includes(t) && aw.includes(t));
      // A restaurant item ranks behind other products unless the chain was named ("frytki z kfc") or it was eaten recently
      const chain = p.restaurant && !isHist && !stems.some(st => starts(p.brandNorm, st)) ? 20 : 0;
      found.push({ p, isHist, extra, nw, alias, score: isHist && head && !off ? -2000 + rank : (head ? 0 : 10) + extra * 2 + off * 3 + (isHist ? 0 : 1) + chain });
    };
    history.forEach((p, i) => consider(p, true, i));
    for (const b of BASIC) consider(b, false);
    for (const b of RESTAURANT) consider(b, false);
    // The basic product the typed words name: one whose alias is the typed word, when no product has that word in its name
    // ("pomidorki" -> "Pomidor koktajlowy", but "mleko" is not "Napój owsiany"), else one named just the typed word ("pomidory" ->
    // "Pomidor"). It beats a recent product that fits less well ("Pomidor koktajlowy" for "pomidor"); a recent product that is
    // this one, or is named just the typed word itself, keeps the history bonus.
    const inName = t => found.some(x => x.nw.includes(t));
    for (const x of found) x.lit = x.alias.length > 0 && !x.alias.some(inName);
    const basics = found.filter(x => !x.isHist && x.p.basic && x.score < 10);
    const exact = basics.filter(x => x.lit).sort((a, b) => a.extra - b.extra)[0] || basics.find(x => !x.extra && x.score === 1);
    if (exact) {
      const k = prodKey(exact.p);
      for (const x of found) if (x.isHist && x.score < -1000 && prodKey(x.p) !== k && (x.extra || exact.lit)) x.score = 2 + x.extra * 2;
      exact.score = -1000.5;   // ahead of recipes and favourites, behind a recent one that fits as well
    }
    const nr = found.length;
    for (const r of liveRecipes()) if (r.items.length && fits(fold(r.name).split(' ')[0], stems[0], words[0])) consider(recipeAsProduct(r), false);   // a recipe only when its name starts with the first word
    for (let i = nr; i < found.length; i++) found[i].score -= 1000;
    const nf = found.length;
    for (const f of liveFavs()) { if (f.recipeId) continue; const fp = favToProduct(f); if (fp) consider(fp, false); }
    for (let i = nf; i < found.length; i++) found[i].score -= 500;   // priority: recipes, favourites, basic products / history, then the OFF database
    return found.sort((x, y) => x.score - y.score);
  };
  const db = stems => searchProducts(stems.join(' '), 40).items.filter(p => { const n = withoutBez(fold(p.name));
    return !p.basic && !p.restaurant && starts(n, stems[0], words[0]) && stems.every((st, i) => starts(n + ' ' + fold(p.brand || ''), st, words[i])); });
  // Products found by their maker ("boltimpek", "mlekovita masło"): every word fits the name or the brand, at least one the brand;
  // the ones eaten before come first. exact: that word is typed just as in the brand and names a maker (isBrandWord).
  const byBrand = (stems, exact) => {
    const ok = p => {
      const b = fold(p.brand || ''), bw = b.split(' '), hay = withoutBez(fold(p.name)) + ' ' + b;
      return b && !p.restaurant && stems.some((st, i) => exact ? bw.includes(words[i]) && isBrandWord(words[i]) : starts(b, st, words[i])) &&
        stems.every((st, i) => starts(hay, st, words[i]));
    };
    const seen = new Set();
    return [...history.filter(ok), ...searchProducts(stems.join(' '), 200).items.filter(ok)]
      .filter(p => { const k = prodKey(p); return !seen.has(k) && seen.add(k); }).slice(0, 12);
  };
  const brandRes = list => list.length ? { p: list[0], basic: null, tier: 'brand', cands: list } : null;
  const pack = (list, tier, stems) => {
    const seen = new Set(), cands = [];
    for (const p of [...list, ...db(stems)]) { const k = prodKey(p); if (!seen.has(k)) { seen.add(k); cands.push(p); } if (cands.length >= 12) break; }
    return cands;
  };
  const tries = [...all.map(s => [s, 'all']), ...first.map(s => [s, 'first'])];
  let chainOnly = null;   // only restaurant items fit and no chain was named: a product from the database goes first, if there is one
  for (const [stems, tier] of tries) {
    if (stems === all[1]) { const b = brandRes(byBrand(all[0], true)); if (b) return b; }   // before the looser stems ("mlekovita" is not "mleko")
    const l = local(stems, words);
    if (!l.length) continue;
    const basic = l.find(x => !x.isHist && x.p.basic), res = { p: l[0].p, basic: basic && basic.p, tier, cands: pack(l.map(x => x.p), tier, stems) };
    if (l[0].p.restaurant && l[0].score >= 20) { chainOnly = chainOnly || { res, stems }; continue; }
    return res;
  }
  for (const [stems] of tries) { const d = db(stems); if (d.length) return { p: d[0], basic: null, tier: 'db', cands: pack(chainOnly && chainOnly.stems === stems ? [d[0], ...chainOnly.res.cands] : [], 'db', stems) }; }
  return chainOnly ? chainOnly.res : brandRes(byBrand(all[0], false));
}
// The amount as typed ("3 łyżki", "2 jabłka", "pół szklanki") as a portion, or null when it was given in g/ml or for a recipe.
function portionFor(item, p, basic, grams) {
  if (item.grams || p.recipe || !(grams > 0)) return null;
  const units = (p.units && p.units.length ? p.units : basic && basic.units) || [];
  const q = item.qty == null ? 1 : item.qty;
  if (!(q > 0)) return null;
  let u = item.unit ? units.find(x => fold(x.one) === item.unit) : null;
  if (!u && (item.unit === 'szt' || item.unit === 'porcja' || !item.unit)) u = units[0] || (p.serv ? { one: 'porcja', few: 'porcje', many: 'porcji' } : { one: 'szt.', few: 'szt.', many: 'szt.' });
  if (!u && item.unit && UNIT_FORMS[item.unit]) { const f = UNIT_FORMS[item.unit]; u = { one: f[0], few: f[1], many: f[2] }; }
  if (!u) return null;
  if (!item.unit && item.qty != null && item.qty > 20) return null;   // "150 jogurtu": grams, not pieces
  return normPortion({ n: q, one: u.one, few: u.few, many: u.many, g: grams / q });
}
function gramsFor(item, p, basic) {
  if (item.grams) return item.grams;
  const units = p.recipe ? [] : (p.units && p.units.length ? p.units : basic && basic.units) || [];   // a recipe: 1 portion = its whole weight (p.serv)
  if (item.unit) {
    const u = units.find(u => fold(u.one) === item.unit);
    const q = item.qty == null ? 1 : item.qty;
    if (u) return q * u.g;
    if (item.unit === 'szt' || item.unit === 'porcja') return q * (units[0] ? units[0].g : p.serv || 100);
    return q * (UNIT_FALLBACK_G[item.unit] || 100);
  }
  if (item.qty != null) {
    if (item.qty <= 20 && units[0]) return item.qty * units[0].g;
    if (item.qty <= 20 && p.serv) return item.qty * p.serv;
    if (item.qty <= 20) return item.qty * 100;
    return item.qty;
  }
  return (units[0] && units[0].g) || p.lastGrams || p.serv || 100;
}
/* "Porcjuj": the typed list is the whole dish, por = { n, d } the part of it that is added (n of d portions). Every row keeps its
   whole amount in "full"; its grams and portion are that times n / d, so another choice never adds up rounding. */
const multiF = m => m.por ? m.por.n / m.por.d : 1;
function scaleMultiRow(r, f) {
  const g = r.full.grams * f;
  r.grams = f === 1 ? r.full.grams : g < 10 ? Math.max(0.1, Math.round(g * 10) / 10) : Math.round(g);
  r.portion = scalePortion(r.full.portion, f);
  if (r.portion && !(r.portion.n > 0)) r.portion = null;
  return r;
}
function openPortions() {
  const m = ui.multi; if (!m || !m.rows.length) return;
  ui.por = m.por ? { ...m.por } : { n: 1, d: 1 };
  renderPortions();
  openDialog($('dlg-por'));
  document.querySelector('#por-grid [data-k="n"][aria-pressed="true"]').focus();
}
// "1 z 4 porcji", "2 × całość", "5/3 całości" (more than the whole)
const porText = q => q.d === 1 ? q.n + ' × całość' : q.n > q.d ? q.n + '/' + q.d + ' całości' : q.n + ' z ' + q.d + ' porcji';
// The whole as a pie cut into d slices, the n added ones filled; more than the whole takes further pies.
function porPies(n, d) {
  const pt = i => { const a = 2 * Math.PI * i / d - Math.PI / 2; return (50 + 46 * Math.cos(a)).toFixed(2) + ' ' + (50 + 46 * Math.sin(a)).toFixed(2); };
  const slice = (i, on) => d === 1 ? '<circle cx="50" cy="50" r="46"' + on + '/>' : '<path d="M50 50L' + pt(i) + 'A46 46 0 0 1 ' + pt(i + 1) + 'Z"' + on + '/>';
  return Array.from({ length: Math.ceil(n / d) }, (_, k) => '<svg viewBox="0 0 100 100">' +
    Array.from({ length: d }, (_, i) => slice(i, k * d + i < n ? ' class="on"' : '')).join('') + '</svg>').join('');
}
function renderPortions() {   // two rows of 1–8: how many portions are added, how many the whole is
  const s = ui.por, m = ui.multi, word = (n, one) => n === 1 ? one : n < 5 ? 'porcje' : 'porcji';
  const row = (k, l, one) => '<div class="por-l" id="por-l-' + k + '">' + l + ' <b>' + s[k] + ' ' + word(s[k], one) + '</b></div><div class="por-row" role="group" aria-labelledby="por-l-' + k + '">' +
    [1, 2, 3, 4, 5, 6, 7, 8].map(v => '<button type="button" data-action="por-pick" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (v === s[k]) + '">' + v + '</button>').join('') + '</div>';
  $('por-grid').innerHTML = row('n', 'Dodaję', 'porcję') + row('d', 'Całość to', 'porcja');
  const f = s.n / s.d, tot = m.rows.reduce((a, r) => a + num(r.p.kcal, 0) * r.full.grams / 100, 0);
  $('por-pie').innerHTML = porPies(s.n, s.d);
  $('por-sum').innerHTML = '<b>' + (f === 1 ? 'Całość, bez zmian' : porText(s)) + '</b>' +
    (blind() ? '' : '<span class="num">' + (f === 1 ? '' : fmt(tot) + ' → ') + fmt(tot * f) + ' kcal</span>');
}
function applyPortions() {
  const m = ui.multi, s = ui.por;
  closeDialog($('dlg-por')); if (!m || !s) return;
  m.por = s.n === s.d ? null : { n: s.n, d: s.d };
  for (const r of m.rows) scaleMultiRow(r, multiF(m));
  renderMultiList();
}
function renderPorBtn() {
  const m = ui.multi, b = $('dm-por');
  b.hidden = m.mode !== 'multi'; b.disabled = !m.rows.length;
  b.textContent = m.por ? porText(m.por) : 'Porcjuj'; b.classList.toggle('on', !!m.por);
}
let multiTimer = null;
// cp: the "Kopiuj" source ({ date, meal }), e.g. "Kopiuj do innego dnia" opens the sheet with this meal as the source
function openMulti(date, meal, mode, target, cp) {
  ui.multi = { date: date || ui.date, meal: meal || ui.prefMeal || nowMeal(), rows: [], skipped: [], found: [], target: target || null, ...(cp ? { cp: { ...cp, off: new Set() } } : {}) };
  $('dm-cp-move').checked = false;
  $('dm-when').hidden = $('dmm-copy').hidden = target === 'recipe';
  document.querySelector('#dlg-multi .dm-mode').classList.toggle('no-copy', target === 'recipe');
  $('multi-text').value = ''; $('dm-search').value = '';
  renderMultiPickers(); renderMultiList();
  openDialog($('dlg-multi'));
  setMultiMode(mode || 'multi');   // always starts on "Dodaj wiele"
}
// Popup modes: "Dodaj wiele" (free-text list), "Skanuj kod" (barcode scanner), search inside the popup (no tab: shown when a scanned code is unknown),
// "Kopiuj" (a meal from another day, items picked one by one; not when adding to a recipe), "Z pliku" (a file from "Udostępnij jako plik").
function setMultiMode(mode) {
  const m = ui.multi; if (!m) return;
  const was = m.mode;
  m.mode = mode;
  for (const k of ['multi', 'scan', 'copy', 'file']) $('dmm-' + k).setAttribute('aria-selected', String(k === mode));   // no tab for 'search': it only opens when a scanned code is not in the database
  $('dm-search-pane').hidden = mode !== 'search';
  $('dm-multi-pane').hidden = mode !== 'multi';
  $('dm-scan-pane').hidden = mode !== 'scan';
  $('dm-copy-pane').hidden = mode !== 'copy';
  $('dm-when').hidden = m.target === 'recipe' || mode === 'copy';   // "Kopiuj" has its own "Dokąd" next to "Skąd"
  $('dm-file-pane').hidden = mode !== 'file';
  $('dm-ok').hidden = mode !== 'multi' && mode !== 'copy';
  $('dm-photo').hidden = mode !== 'scan';
  renderPorBtn();
  renderMultiLeft();
  if (mode === 'scan') { if (was !== 'scan') { hideToast(); Scanner.open(); } return; }
  if (was === 'scan') Scanner.stop();
  if (mode === 'file') {   // "Z pliku": the file picker opens at once (the tab tap is the user gesture it needs)
    $('dm-file-msg').textContent = ''; $('dm-file-msg').className = 'msg';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (was !== 'file') $('dm-file').click();
    return;
  }
  if (mode === 'copy') { if (!m.cp) m.cp = { date: copySourceDay(m.date, m.meal), meal: m.meal, off: new Set() }; m.cp.move = $('dm-cp-move').checked; renderMultiCopy(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return; }
  updateMultiOk();
  if (mode === 'search') renderMultiSearch();
  // focus synchronously inside the tap handler: iOS only raises the keyboard for focus() during a user gesture
  const el = mode === 'search' ? $('dm-search') : $('multi-text'); el.focus();
  setTimeout(() => { if (document.activeElement !== el && $('dlg-multi').open) el.focus(); }, 60);
}
// A code read inside the popup: found -> entry dialog for the popup's day/meal (or the recipe being edited);
// not found -> stay in the popup and switch to search with the code typed in.
function scannedInPopup(code) {
  const m = ui.multi; if (!m) return;
  const link = /[#&](share|plan|join)=([A-Za-z0-9_-]+)/.exec(String(code));   // a QR code with a shared meal / plan / workout link
  if (link) {
    closeDialog($('dlg-multi')); ui.multi = null;
    openLinkCode(link[1], link[2], link[1] === 'join', m.target === 'recipe' ? null : { date: m.date, meal: m.meal });   // a shared meal goes to the sheet's day and meal
    return;
  }
  const digits = String(code).replace(/\D/g, '') || String(code), idx = lookupCode(digits);
  if (idx == null) {
    setMultiMode('search'); $('dm-search').value = digits; renderMultiSearch();
    $('dm-search-info').textContent = 'Kodu ' + digits + ' nie ma w bazie. Wyszukaj produkt po nazwie.';
    return;
  }
  ui.lastScan = { date: m.date, meal: m.meal, target: m.target };
  const back = popupBack(m);
  closeDialog($('dlg-multi')); ui.multi = null;
  if (m.target === 'recipe') openEntryDialog(rowToProduct(idx), null, { recipe: true });
  else { ui.date = m.date; ui.prefMeal = m.meal; openEntryDialog(rowToProduct(idx), null, { scan: true }); }
  ui.entryBack = back;
}
// Cancelling the entry dialog opened from the popup goes back to the popup as it was (mode, query, day, meal).
const popupBack = m => ({ date: m.date, meal: m.meal, target: m.target, mode: m.mode, q: $('dm-search').value });
function reopenPopup(b) {
  openMulti(b.date, b.meal, b.mode, b.target);
  if (b.mode === 'search' && b.q) { $('dm-search').value = b.q; renderMultiSearch(); }
}
function renderMultiSearch() {
  const m = ui.multi; if (!m) return;
  const q = $('dm-search').value.trim();
  let recs, items, info;
  const toRecipe = m.target === 'recipe', own = toRecipe && ui.recipeDraft && ui.recipeDraft.id;
  if (!q) { recs = liveRecipes(); items = recentProducts(toRecipe ? null : m.meal); info = items.length || recs.length ? (toRecipe ? 'Przepisy i ostatnio używane' : 'Przepisy i ostatnio używane: ' + MEAL_LABELS[m.meal].toLowerCase()) : 'Wpisz nazwę produktu.'; }
  else {
    const r = searchProducts(q); recs = searchRecipes(q); items = r.items;
    info = r.total + recs.length ? (r.total > items.length ? 'Pokazano ' + items.length + ' z ' + fmt(r.total) + '. Dopisz słowo, aby zawęzić.' : 'Wyników: ' + (r.total + recs.length)) : 'Brak wyników.';
  }
  if (own) recs = recs.filter(r => r.id !== own);
  // favourites first: favourite recipes + favourite products, then the rest without repeats
  const favs = (q ? searchFavs(q) : liveFavs()).map(favToProduct).filter(p => p && !(own && p.recipeId === own));
  const favKeys = new Set(favs.map(favKey));
  const favRecs = favs.filter(p => p.recipe).map(p => p.recipe), favProds = favs.filter(p => !p.recipe);
  recs = recs.filter(r => !favKeys.has('r:' + r.id));
  items = favProds.concat(items.filter(p => !favKeys.has(favKey(p))));
  m.found = items;
  if (!q && favs.length) info = 'Ulubione, przepisy i ostatnio używane';
  $('dm-search-info').textContent = info;
  const pb = (p, i) => productButton(p, i).replace('data-action="pick"', 'data-action="dm-pick"');
  $('dm-results').innerHTML = favRecs.map(recipeButton).join('') + favProds.map(pb).join('') + recs.map(recipeButton).join('') +
    items.slice(favProds.length).map((p, i) => pb(p, i + favProds.length)).join('') +
    (q && !items.length && !recs.length && !favRecs.length ? '<button type="button" class="btn" data-action="custom-new-from-search">Dodaj „' + esc(q) + '” jako własny produkt</button>' : '');
}
function renderMultiPickers() {
  $('dm-when-txt').textContent = MEAL_LABELS[ui.multi.meal] + ' · ' + dayTitle(ui.multi.date).toLowerCase();
  const p = ui.calPick;   // the "when" modal is open: its meals follow the day and meal it edits (the target, or the "Kopiuj" source)
  if (!$('cal-meal-box').hidden && p && p.obj) $('cal-meals').innerHTML = mealPickHTML(p.obj.meal, p.obj === ui.multi.cp ? 'mcp-meal' : 'multi-meal', p.obj.date);
  renderMultiLeft();
  if (ui.multi.mode === 'copy') renderMultiCopy();
}
// A list of items with a checkbox each (all ticked to start with); unticked ones are left out. off = Set of unticked keys.
function pickRowsHTML(items, off, attr) {
  return items.map((e, i) => '<label class="ck-row' + (off.has(i) ? ' off' : '') + '"><input type="checkbox" ' + attr + '="' + i + '"' + (off.has(i) ? '' : ' checked') + ' aria-label="' + esc(e.name) + '">' +
    '<span class="nmw"><span class="en">' + esc(e.name) + '</span>' + (e.brand ? '<span class="eb">' + esc(e.brand) + '</span>' : '') + '</span><span class="eg">' + esc(qtyLabel(e)) + (blind() ? '' : '<small>' + fmt(entryNutrition(e).kcal) + ' kcal</small>') + '</span></label>').join('');
}
const pickHead = (title, items, off) => { const on = items.filter((e, i) => !off.has(i)), sum = sumEntries(on);
  return '<div class="im-head"><b>' + title + '</b><span class="muted small num">' + (items.length ? (on.length < items.length ? on.length + ' z ' : '') + items.length + ' poz.' + (blind() ? '' : ' · <span id="dcp-tot">' + fmt(sum.kcal) + '</span> kcal') : '') + '</span></div>'; };
function renderMultiCopy() {
  const m = ui.multi, cp = m && m.cp; if (!cp) return;
  $('dm-cp-meal').textContent = MEAL_LABELS[cp.meal]; $('dm-cp-day').textContent = dayTitle(cp.date);
  $('dm-cp-to-meal').textContent = MEAL_LABELS[m.meal]; $('dm-cp-to-day').textContent = dayTitle(m.date);
  const items = mealItems(cp.date, cp.meal);
  $('dm-cp-list').innerHTML = pickHead('Pozycje', items, cp.off) +
    (items.length ? pickRowsHTML(items, cp.off, 'data-mcp-on') : '<div class="im-empty">Brak wpisów w tym posiłku.</div>');
  $('dm-cp-move-sub').textContent = 'Zaznaczone pozycje znikną z: ' + MEAL_LABELS[cp.meal].toLowerCase() + ' · ' + dayTitle(cp.date).toLowerCase() + '.';
  renderMultiLeft();
  updateMultiOk();
}
function updateMultiOk() {
  const m = ui.multi; if (!m) return;
  if (m.mode === 'copy') {
    const n = mealItems(m.cp.date, m.cp.meal).filter((e, i) => !m.cp.off.has(i)).length, same = m.cp.date === m.date && m.cp.meal === m.meal;
    $('dm-ok').disabled = !n || same; $('dm-ok').textContent = same ? 'To ten sam posiłek' : (m.cp.move ? 'Przenieś' : 'Kopiuj') + (n ? ' (' + n + ')' : '');
  } else { const n = (m.rows || []).length; $('dm-ok').textContent = 'Dodaj' + (n ? ' (' + n + ')' : ''); $('dm-ok').disabled = !n; }
}
// "Kopiuj" only: what is left once the ticked items are copied (nothing added when copying a meal onto itself)
function renderMultiLeft() {
  const m = ui.multi, el = $('dm-left'); if (!m || !el) return;
  const cp = m.mode === 'copy' && m.cp, same = cp && cp.date === m.date && cp.meal === m.meal;
  el.innerHTML = !cp || m.target === 'recipe' ? ''
    : kcalLeftHTML(m.date, sumEntries(same ? [] : mealItems(cp.date, cp.meal).filter((e, i) => !cp.off.has(i)).map(e => ({ ...e, planned: false }))), { after: true });
  el.hidden = !el.innerHTML;
}
function parseMulti() {
  const history = recentProducts(null, 300);
  const rows = [], skipped = [];
  const picks = ui.multi.picks || (ui.multi.picks = {}), edits = ui.multi.edits || (ui.multi.edits = {});   // amounts set in the entry dialog, by item text
  const add = (it, m) => {
    const chosen = picks[it.raw] && (m.cands.find(c => prodKey(c) === picks[it.raw]) || (ui.multi.pickP || {})[picks[it.raw]]);   // pickP: found by search, not among the matches
    const p = chosen || m.p;
    const basic = p.basic ? p : m.basic, ed = edits[it.raw], grams = ed ? ed.grams : Math.max(1, Math.round(gramsFor(it, p, basic)));
    rows.push(scaleMultiRow({ p, item: it, basic, cands: m.cands, raw: it.raw, full: { grams, portion: ed ? ed.portion : portionFor(it, p, basic, grams) } }, multiF(ui.multi)));
  };
  for (const it of parseFoodList($('multi-text').value)) {
    const words = it.name.split(' ').filter(w => w.length > 1 && !FOOD_STOP.has(w));
    let m = matchFood(it.name, history);
    // "por cebula marchewka", "kromka chleba pszennego z masłem": nothing matches the whole phrase -> split it greedily into the
    // longest runs of words that each match one known product ("chleba pszennego" stays together), merging repeats of the same product.
    if (words.length > 1 && (!m || (m.tier !== 'all' && m.tier !== 'brand'))) {
      const parts = [];
      for (let i = 0; i < words.length;) {
        let found = null, len = 0;
        for (let j = words.length; j > i; j--) { const r = matchFood(words.slice(i, j).join(' '), history); if (r && r.tier === 'all') { found = r; len = j - i; break; } }
        if (!found) { parts.length = 0; break; }
        const prev = parts[parts.length - 1];
        if (prev && prodKey(prev.m.p) === prodKey(found.p)) prev.words.push(...words.slice(i, i + len));
        else parts.push({ m: found, words: words.slice(i, i + len) });
        i += len;
      }
      if (parts.length > 1) {
        parts.forEach((pt, k) => add({ ...it, raw: k ? pt.words.join(' ') : it.raw.split(' ').filter(t => !parts.slice(1).some(q => q.words.includes(t))).join(' ').replace(/(\s+(z|ze|i|oraz|w|na))+$/, ''), name: pt.words.join(' '),
          ...(k ? { qty: null, unit: null, grams: null } : {}) }, pt.m));
        continue;
      }
      if (parts.length === 1) m = parts[0].m;
    }
    if (!m) { skipped.push(it.raw); continue; }
    if (ui.multi.gone && ui.multi.gone.has(it.raw)) continue;   // deleted, not found in the text
    add(it, m);
  }
  ui.multi.rows = rows; ui.multi.skipped = skipped; ui.multi.open = null;
  renderMultiList();
}
function renderMultiList() {
  const m = ui.multi, rows = m.rows;
  $('dm-list').hidden = !rows.length;
  const tot = rows.reduce((a, r) => a + num(r.p.kcal, 0) * r.grams / 100, 0);
  $('dm-list').innerHTML = rows.length ? '<div class="im-head"><b>Do dodania' + (m.por ? ' · ' + porText(m.por) : '') + '</b><span class="muted small num">' + rows.length + ' poz.' + (blind() ? '' : ' · ' + fmt(tot) + ' kcal') + '</span></div>' +
    rows.map((r, i) => '<div class="dm-row">' + (r.cands.length > 1
        ? '<button type="button" class="nm alt-btn" data-action="multi-alt" data-i="' + i + '" aria-haspopup="dialog">' + (r.p.recipe ? '<span class="tag rcp-tag">przepis</span>' : '') + esc(r.p.name) + (r.p.brand ? ' <span class="muted small">' + esc(r.p.brand) + '</span>' : '') + ' <span class="caret" aria-hidden="true">▾</span><span class="sr-only"> (zmień produkt, ' + r.cands.length + ' pasujących)</span></button>'
        : '<span class="nm">' + (r.p.recipe ? '<span class="tag rcp-tag">przepis</span>' : '') + esc(r.p.name) + (r.p.brand ? ' <span class="muted small">' + esc(r.p.brand) + '</span>' : '') + '</span>') +
      '<button type="button" class="qb" data-action="multi-edit" data-i="' + i + '" aria-haspopup="dialog" aria-label="Zmień ilość: ' + esc(r.p.name) + '"><span class="qv">' + qtyHTML(r) + '</span>' +
        (blind() ? '' : '<span class="qk" aria-hidden="true">·</span><span class="qk">' + fmt(num(r.p.kcal, 0) * r.grams / 100) + mU('kcal') + '</span>') + '</button>' +
      '<button type="button" class="btn ghost sm x" data-action="multi-del" data-i="' + i + '" aria-label="Usuń ' + esc(r.p.name) + '">✕</button>' +
      '<span class="src">„' + esc(r.raw) + '”</span>' +
      '</div>').join('') : '';
  $('dm-skip').hidden = !m.skipped.length;
  $('dm-skip').textContent = m.skipped.length ? 'Pominięto (nie znaleziono): ' + m.skipped.join(', ') : '';
  $('dm-ok').disabled = !rows.length;
  renderPorBtn();
  $('dm-ok').textContent = 'Dodaj' + (rows.length ? ' (' + rows.length + ')' : '');
  renderMultiLeft();
}
// The row's amount button: the same entry dialog as for a Diary entry, opened over the sheet; saving changes only the row.
function editMultiRow(i) {
  const m = ui.multi, r = m && m.rows[i]; if (!r) return;
  const p = !r.p.recipe && !(r.p.units && r.p.units.length) && r.basic && r.basic.units ? { ...r.p, units: r.basic.units } : r.p;   // the piece weights the row was counted with
  openEntryDialog(p, { grams: r.grams, portion: r.portion || undefined, meal: m.meal, date: m.date }, { row: i });
}
/* An amount set by hand in the entry dialog goes into the typed list too ("jajko" -> "2 szt. jajko", "180 g skyr" -> "250 g skyr"),
   so re-parsing after the list is edited keeps it. The item's words are found in the text by their folded form (case, Polish
   letters, punctuation ignored); its quantity words are replaced by the new amount. A unit the parser does not know ("mała
   sztuka") is written as grams. The exact amount is also kept by the item's new text (m.edits), as is a picked product. */
function multiQtyText(grams, portion) {
  const n = v => String(Math.round(v * 100) / 100).replace('.', ',');
  if (portion) { const w = portionWord(portion, portion.n), f = fold(w).replace(/\.$/, '');
    if (UNIT_WORDS[f] || ['sztuka', 'sztuki', 'sztuk'].includes(f)) return n(portion.n) + ' ' + w; }
  return n(grams) + ' g';
}
function multiFind(text, words, from, to) {   // [start, end) of the words in text[from, to), or null
  let f = '';
  for (let k = 0; k < text.length; k++) {
    const c = text[k], d = (c === 'ł' || c === 'Ł' ? 'l' : c.toLowerCase().normalize('NFD')[0] || ' ');
    f += /[a-z0-9.%\/]/.test(d) ? d : c === ',' && /\d/.test(text[k - 1] || '') && /\d/.test(text[k + 1] || '') ? '.' : ' ';
  }
  const toks = String(words).split(' ').filter(Boolean); if (!toks.length) return null;
  const re = new RegExp('(?<![a-z0-9])' + toks.map(t => t.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '\\.?').join('\\s*') + '(?![a-z0-9])', 'g');
  re.lastIndex = from || 0;
  const mt = re.exec(f);
  return mt && mt.index + mt[0].length <= (to == null ? text.length : to) ? [mt.index, mt.index + mt[0].length] : null;
}
function multiSetQty(i, grams, portion) {
  const m = ui.multi, r = m.rows[i], ta = $('multi-text'), text = ta.value, f = multiF(m);
  if (f !== 1) { grams /= f; portion = scalePortion(portion, 1 / f); }   // set for the part that is added; the text and m.edits hold the whole
  const span = multiFind(text, r.raw), name = span && multiFind(text, r.item.name, span[0], span[1]);
  if (span && name) ta.value = text.slice(0, span[0]) + multiQtyText(grams, portion) + ' ' + text.slice(name[0], name[1]) + text.slice(span[1]);
  const pick = m.picks && m.picks[r.raw], nm = r.item.name;
  parseMulti();   // the item's new text…
  const nr = m.rows[i] && m.rows[i].item.name === nm ? m.rows[i] : m.rows.find(x => x.item.name === nm);
  if (nr) { if (pick) m.picks[nr.raw] = pick; m.edits[nr.raw] = { grams, portion }; }
  parseMulti();   // …with the picked product and the exact amount
}
// A deleted row goes out of the typed list as well (with its comma or "i"; a trailing "z" left by "chleb z masłem" too),
// so re-parsing after the list is edited does not bring it back. Not found in the text: remembered by its text (m.gone).
function multiDelete(i) {
  const m = ui.multi, r = m.rows[i]; if (!r) return;
  const ta = $('multi-text'), text = ta.value, span = multiFind(text, r.raw);
  if (span) {
    const SEP = /^\s*(?:[,;\n]|(?:i|oraz|plus)(?=\s))\s*/i, SEP_END = /\s*(?:[,;\n]|\s(?:i|oraz|plus))\s*$/i;
    let left = text.slice(0, span[0]), right = text.slice(span[1]);
    if (!right.trim() || SEP.test(right)) left = left.replace(/\s+(?:z|ze|w|na)\s*$/i, '');   // "chleb z" after "masłem" went
    if (SEP_END.test(left) && (SEP.test(right) || !right.trim())) left = left.replace(SEP_END, '');   // one separator stays
    else if (!left.trim() || SEP_END.test(left)) right = right.replace(SEP, '').replace(/^\s*(?:z|ze|w|na)\s+/i, '');   // "z masłem" after "kromka chleba" went
    ta.value = (left + (left && SEP.test(right) ? '' : left && right.trim() ? ' ' : '') + right).replace(/[ \t]{2,}/g, ' ').trim();
  }
  else (m.gone || (m.gone = new Set())).add(r.raw);
  parseMulti();
}
function openAlt(i) {
  const r = ui.multi.rows[i]; if (!r) return;
  ui.alt = { i, list: r.cands.slice() };
  $('da-title').textContent = '„' + r.raw + '”';
  $('da-search').value = '';
  renderAlt();
  openDialog($('dlg-alt'));
  $('da-list').scrollTop = 0;
}
function renderAlt() {
  const r = !ui.alt.entry && ui.multi && ui.multi.rows[ui.alt.i], cur = ui.alt.entry ? (ui.product ? prodKey(ui.product) : '') : r ? prodKey(r.p) : '';
  $('da-list').innerHTML = ui.alt.list.length ? ui.alt.list.map((c, j) => '<button type="button" class="res" role="option" aria-selected="' + (prodKey(c) === cur) + '" data-action="multi-pick" data-j="' + j + '">' +
    '<span class="rn">' + (c.recipe ? '<span class="tag rcp-tag">przepis</span>' : c.basic ? '<span class="tag basic">podst.</span>' : c.restaurant ? '<span class="tag basic">restauracja</span>' : '') + esc(c.name) + '</span>' + (blind() ? '' : '<span class="rk">' + fmt(c.kcal) + '<small>kcal / 100 g</small></span>') +
    '<span class="rb">' + (esc([c.brand, c.qty].filter(Boolean).join(' · ')) || '&nbsp;') + '</span></button>').join('') : '<div class="empty">Brak wyników.</div>';
}
function confirmMulti(ev) {
  ev.preventDefault();
  const m = ui.multi; if (!m) return;
  if (m.mode === 'copy') {
    const items = mealItems(m.cp.date, m.cp.meal).filter((e, i) => !m.cp.off.has(i));
    if (!items.length || (m.cp.date === m.date && m.cp.meal === m.meal)) return;
    const where = (d, meal) => MEAL_LABELS[meal].toLowerCase() + ' · ' + dayTitle(d).toLowerCase();
    const run = () => {
      const ids = copyEntries(items, m.date, m.meal), now = Date.now();
      if (m.cp.move) for (const e of items) { e.deleted = true; e.updatedAt = now; }   // "Przenieś": the items leave the source meal
      closeDialog($('dlg-multi'));
      ui.date = m.date; ui.view = 'diary'; ui.daySum = false; ui.multi = null;
      commit();
      { const el = document.querySelector('#day-meals .meal[data-meal="' + m.meal + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }
      const msg = (m.cp.move ? 'Przeniesiono ' : 'Skopiowano ') + ids.length + ' poz. → ' + MEAL_LABELS[m.meal].toLowerCase() + (m.date > todayKey() ? ' (plan)' : '');
      if (!m.cp.move) { flash(msg, ids, true); return; }
      flash(msg, () => {   // "Cofnij": the copies go, the items come back to the source meal
        const t = Date.now(), back = new Set(items.map(e => e.id));
        for (const e of state.entries) { if (ids.includes(e.id)) { e.deleted = true; e.updatedAt = t; } else if (back.has(e.id)) { e.deleted = false; e.updatedAt = t; } }
        commit();
      });
    };
    if (!m.cp.move) { run(); return; }
    askConfirm('Przenieść ' + items.length + ' poz.?', 'Pozycje trafią do: ' + where(m.date, m.meal) + ' i znikną z: ' + where(m.cp.date, m.cp.meal) + '.', 'Przenieś', run);
    return;
  }
  if (m.mode !== 'multi' || !m.rows.length) return;
  if (m.target === 'recipe') {
    const items = [];
    for (const r of m.rows) {
      if (r.p.recipe) { const f = r.p.total > 0 ? r.grams / r.p.total : 1; items.push(...r.p.recipe.items.map(i => recipeItem(i, i.grams * f))); }
      else items.push(recipeItem(r.p, r.grams, r.portion));
    }
    closeDialog($('dlg-multi')); ui.multi = null;
    draftAdd(items);
    return;
  }
  const now = Date.now();
  m.rows.forEach((r, i) => { const p = r.p;
    if (p.recipe) { addRecipeItems(p.recipe, m.date, m.meal, p.total > 0 ? r.grams / p.total : 1, now + i * 100); return; }
    state.entries.push({ id: uuid(), date: m.date, meal: m.meal, code: p.code || null, customId: p.customId || null, name: p.name, brand: p.brand || '', grams: r.grams,
    per100: { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) }, createdAt: now + i * 100, updatedAt: now + i * 100, deleted: false, ...planFlag(m.date), ...(r.portion ? { portion: r.portion } : {}) }); });
  closeDialog($('dlg-multi'));
  ui.date = m.date; ui.view = 'diary'; ui.daySum = false; ui.multi = null;
  commit();
  { const el = document.querySelector('#day-meals .meal[data-meal="' + m.meal + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }   // no toast: the entries show in the meal
}


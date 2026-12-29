/* ---------- Favourites (products and recipes; first in search and in multi-add matching) ---------- */
const liveFavs = () => (state.favorites || []).filter(f => !f.deleted);
const favKey = p => p.recipeId ? 'r:' + p.recipeId : p.code ? 'c:' + p.code : p.customId ? 'u:' + p.customId : 'n:' + fold(p.name) + '|' + fold(p.brand || '');
const isFav = p => liveFavs().some(f => f.id === favKey(p));
function favToProduct(f) {   // current data where we have it, else the stored snapshot
  if (f.recipeId) { const r = liveRecipes().find(x => x.id === f.recipeId); return r && r.items.length ? recipeAsProduct(r) : null; }
  if (f.code && BUILTIN_BY_CODE.has(f.code)) return BUILTIN_BY_CODE.get(f.code);
  if (f.customId) { const cp = state.customProducts.find(x => x.id === f.customId && !x.deleted); if (cp) return customToProduct(cp); }
  if (f.code && DB.ready && DB.byCode.has(f.code)) return rowToProduct(DB.byCode.get(f.code));
  return { code: f.code, customId: f.customId, name: f.name, brand: f.brand, qty: '', ...f.per100, serv: null };
}
function toggleFav(p) {
  const id = favKey(p), now = Date.now();
  if (!state.favorites) state.favorites = [];
  const f = state.favorites.find(x => x.id === id);
  if (f && !f.deleted) { f.deleted = true; f.updatedAt = now; commit(); return false; }
  const snap = { id, name: p.name, brand: p.brand || '', code: p.code || null, customId: p.customId || null, recipeId: p.recipeId || null,
    per100: p.recipeId ? { kcal: 0, p: 0, f: 0, c: 0 } : { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) }, updatedAt: now, deleted: false };
  if (f) Object.assign(f, snap); else state.favorites.push({ ...snap, createdAt: now });
  commit(); return true;
}
const STAR = on => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"' + (on ? ' fill="currentColor"' : '') + '/></svg>';
function searchFavs(q) {
  const tokens = fold(q).split(' ').filter(Boolean);
  return liveFavs().filter(f => { const n = fold(f.name + ' ' + (f.brand || '')); return tokens.every(t => n.includes(t)); });
}
/* ---------- Recipes (a saved list of entries, added all at once) ---------- */
const liveRecipes = () => (state.recipes || []).filter(r => !r.deleted).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
function recipeMeta(r) { return ((r.portions || 1) > 1 ? r.portions + ' ' + plPorcja(r.portions) + ' · ' : '') + r.items.length + ' poz.' + (r.items.length ? ' · ' + r.items.map(i => i.name).slice(0, 3).join(', ') + (r.items.length > 3 ? '…' : '') : ''); }
function recipeButton(r) {
  return '<button type="button" class="res" data-action="dm-recipe" data-id="' + esc(r.id) + '">' +
    '<span class="rn">' + (liveFavs().some(f => f.id === 'r:' + r.id) ? '<span class="fav-mark" title="ulubiony">★</span>' : '') + '<span class="tag rcp-tag">przepis</span>' + esc(r.name) + '</span>' +
    (blind() ? '' : '<span class="rk">' + fmt(sumEntries(r.items).kcal / (r.portions || 1)) + '<small>' + ((r.portions || 1) > 1 ? 'kcal / porcja' : 'kcal razem') + '</small></span>') +
    '<span class="rb">' + esc(recipeMeta(r)) + '</span></button>';
}
function searchRecipes(q) {
  const tokens = fold(q).split(' ').filter(Boolean);
  return tokens.length ? liveRecipes().filter(r => { const n = fold(r.name); return tokens.every(t => n.includes(t)); }) : [];
}
// A recipe as a pseudo-product for the multi-add list: per-100 g values of the whole recipe, one portion = its total weight.
// serv = one portion (the whole recipe divided by its number of portions); total = the whole recipe.
function recipeAsProduct(r) {
  const tot = r.items.reduce((a, i) => a + i.grams, 0), s = sumEntries(r.items), k = tot > 0 ? 100 / tot : 0, por = r.portions || 1;
  return { recipeId: r.id, recipe: r, code: null, customId: null, name: r.name, brand: '', qty: r.items.length + ' poz.' + (por > 1 ? ' · ' + por + ' porcji' : ''),
    kcal: s.kcal * k, p: s.p * k, f: s.f * k, c: s.c * k, serv: (tot || 100) / por, total: tot || 100, units: null };
}
const portionItems = r => { const f = 1 / (r.portions || 1); return r.items.map(i => ({ ...i, per100: { ...i.per100 }, grams: f === 1 ? i.grams : Math.max(1, Math.round(i.grams * f)), ...(i.portion ? { portion: scalePortion(i.portion, f) } : {}) })); };
const plPorcja = n => n === 1 ? 'porcja' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'porcje' : 'porcji';
function copyEntries(items, date, meal, forcePlan) {   // -> new ids; meal null keeps each entry's meal
  const now = Date.now(), ids = [];
  items.forEach((e, i) => { const id = uuid(); ids.push(id); state.entries.push({ id, date, meal: meal || e.meal, code: e.code || null, customId: e.customId || null, name: e.name, brand: e.brand || '',
    grams: e.grams, per100: { ...e.per100 }, createdAt: now + i, updatedAt: now + i, deleted: false, ...(forcePlan ? { planned: true } : planFlag(date)), ...(e.portion ? { portion: { ...e.portion } } : {}) }); });
  return ids;
}
// "Kopiuj z…" / "Kopiuj do…": the other meal on the same day. dir -1: the nearest earlier meal with entries (else a later one
// with entries, else the visible meal before); dir 1: the visible meal after (else the one before).
function otherMeal(date, meal, dir) {
  const c = mealCfg(), shown = MEALS.filter(x => c[x].on || x === meal), i = shown.indexOf(meal);
  const order = dir < 0 ? [...shown.slice(0, i).reverse(), ...shown.slice(i + 1)] : [...shown.slice(i + 1), ...shown.slice(0, i).reverse()];
  if (dir < 0) { const has = new Set(liveEntries(state, date).map(e => e.meal)), w = order.find(x => has.has(x)); if (w) return w; }
  return order[0] || meal;
}
// Default source day for "Kopiuj": the most recent of the previous 7 days that has this meal, else the day before.
function copySourceDay(date, meal) {
  for (let d = 1; d <= 7; d++) { const k = addDays(date, -d); if (eatenEntries(state, k).some(e => e.meal === meal)) return k; }
  return addDays(date, -1);
}
function addRecipeItems(r, date, meal, factor = 1, now = Date.now()) {
  const ids = [];
  r.items.forEach((e, i) => { const id = uuid(); ids.push(id); state.entries.push({ id, date, meal, code: e.code || null, customId: e.customId || null, name: e.name, brand: e.brand || '',
    grams: factor === 1 ? e.grams : Math.max(1, Math.round(e.grams * factor)), per100: { ...e.per100 }, createdAt: now + i, updatedAt: now + i, deleted: false, ...planFlag(date), ...(e.portion ? { portion: scalePortion(e.portion, factor) } : {}) }); });
  return ids;
}
function renderRecipes() {
  const d = ui.recipeDraft;
  $('recipe-editor').hidden = !d; $('recipes-content').hidden = !!d; $('recipes-head').hidden = !!d; $('custom-section').hidden = !!d;
  if (d) { renderRecipeEditor(); return; }
  productCache = []; renderCustomList();
  const list = liveRecipes();
  $('recipes-content').innerHTML = list.length ? list.map(r => {
    const sum = sumEntries(r.items);
    return '<div class="rcp"><div class="rcp-head"><span class="rn">' + esc(r.name) + '</span>' +
      (blind() ? '' : '<span class="rk">' + fmt(sum.kcal) + '<small>kcal · B ' + fmt(sum.p) + ' T ' + fmt(sum.f) + ' W ' + fmt(sum.c) + '</small></span>') +
      '<span class="rb">' + r.items.length + ' poz. · ' + fmt(r.items.reduce((a, i) => a + i.grams, 0)) + ' g' +
        ((r.portions || 1) > 1 ? ' · ' + r.portions + ' ' + plPorcja(r.portions) + (blind() ? '' : ', 1 porcja ≈ ' + fmt(sum.kcal / r.portions) + ' kcal') : '') + '</span></div>' +
      '<details><summary>Składniki</summary>' + r.items.map(e => '<div class="entry" style="cursor:default"><span class="en">' + esc(e.name) + '</span><span class="eg">' + esc(qtyLabel(e)) +
        (blind() ? '' : '<small>' + fmt(entryNutrition(e).kcal) + ' kcal</small>') + '</span><span class="eb">' + (esc(e.brand) || '&nbsp;') + '</span></div>').join('') + '</details>' +
      '<div class="row"><button type="button" class="btn primary" data-action="recipe-use" data-id="' + esc(r.id) + '">Dodaj do dziennika</button>' +
      '<button type="button" class="fav-btn" data-action="fav-recipe" data-id="' + esc(r.id) + '" aria-pressed="' + liveFavs().some(f => f.id === 'r:' + r.id) + '" title="Ulubiony">' + STAR(liveFavs().some(f => f.id === 'r:' + r.id)) + '</button>' +
      '<button type="button" class="btn ghost" data-action="recipe-edit" data-id="' + esc(r.id) + '">Edytuj</button></div></div>';
  }).join('') : '<div class="empty">Nie masz jeszcze przepisów. Kliknij „+ Nowy przepis” albo w Dzienniku przy posiłku ikonę książki („Zapisz jako przepis”). Potem dodasz cały przepis jednym kliknięciem, także z wyszukiwarki.</div>';
}
/* Inline recipe editor (Przepisy tab): name, items with editable grams, "+ Dodaj pozycje" opens the same add popup as the diary. */
const recipeItem = (p, grams, portion) => ({ code: p.code || null, customId: p.customId || null, name: p.name, brand: p.brand || '', grams: Math.max(1, Math.round(grams)),
  per100: p.per100 ? { ...p.per100 } : { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) } , ...(portion ? { portion } : {}) });
function openRecipeEditor(r) {
  ui.recipeDraft = r ? { id: r.id, name: r.name, portions: r.portions || 1, items: r.items.map(i => ({ ...i, per100: { ...i.per100 } })) } : { id: null, name: '', portions: 1, items: [] };
  ui.view = 'recipes'; render(); scrollTop();
  if (!r) $('rd-name').focus();
}
function draftAdd(items, label) {   // items already in recipe-item shape
  const d = ui.recipeDraft; if (!d || !items.length) return;
  d.items.push(...items);
  ui.view = 'recipes'; render();
  flash('Dodano do przepisu: ' + (label || items.length + ' poz.'));
}
function renderRecipeEditor() {
  const d = ui.recipeDraft, sum = sumEntries(d.items);
  const focused = document.activeElement && document.activeElement.id;
  $('recipe-editor').innerHTML = '<div class="de-head"><div class="eyebrow">' + (d.id ? 'Edycja przepisu' : 'Nowy przepis') + '</div></div>' +
    '<div class="rd-top"><label class="f" for="rd-name">Nazwa przepisu<input type="text" id="rd-name" maxlength="120" autocomplete="off" placeholder="np. Owsianka z borówkami" value="' + esc(d.name) + '"></label>' +
    '<label class="f" for="rd-portions">Porcje<input type="number" id="rd-portions" inputmode="numeric" min="1" max="50" step="1" value="' + (d.portions || 1) + '"></label></div>' +
    '<div class="in-meal"><div class="im-head"><b>Pozycje</b><span class="muted small num" id="rd-sum">' + rdSumText(d) + '</span></div>' +
    (d.items.length ? d.items.map((e, i) => {
      const units = rdUnits(e), sel = e.portion ? Math.max(0, units.findIndex(o => o.one === e.portion.one)) : 0;
      return '<div class="rd-item"><div class="rd-n"><span class="nm">' + esc(e.name) + (e.brand ? ' <span class="muted small">' + esc(e.brand) + '</span>' : '') + '</span>' +
        '<button type="button" class="rd-x" data-action="rd-del" data-i="' + i + '" aria-label="Usuń ' + esc(e.name) + '">✕</button></div>' +
        '<div class="rd-q"><input type="text" inputmode="decimal" data-rd-q="' + i + '" value="' + numIn(e.portion ? e.portion.n : e.grams) + '" aria-label="Ilość: ' + esc(e.name) + '">' +
        '<select class="unit-sel" data-rd-u="' + i + '" aria-label="Jednostka: ' + esc(e.name) + '"' + (units.length < 2 ? ' disabled' : '') + '>' + unitOptions(units, sel) + '</select>' +
        (blind() ? '' : '<span class="k" id="rd-k' + i + '">' + rdKcalText(e) + '</span>') + '</div>' +
        '<span class="src" id="rd-m' + i + '">' + rdMacroText(e) + '</span></div>';
    }).join('')
      : '<div class="im-empty">Brak pozycji. Dodaj je przyciskiem poniżej.</div>') + '</div>' +
    '<div class="row"><button type="button" class="btn" data-action="rd-add">+ Dodaj pozycje</button></div>' +
    '<div id="rd-msg" class="msg err" aria-live="polite"></div>' +
    '<div class="de-actions">' + (d.id ? '<button type="button" class="btn danger sm" data-action="rd-delete" data-arm-label="Usunąć?">Usuń przepis</button>' : '') +
    '<button type="button" class="btn ghost sm" data-action="rd-cancel">Anuluj</button><button type="button" class="btn primary sm" data-action="rd-save">Zapisz przepis</button></div>';
  if (focused === 'rd-name') $('rd-name').focus();
}
function rdSumText(d) { const s = sumEntries(d.items), por = d.portions || 1; return d.items.length + ' poz. · ' + fmt(d.items.reduce((a, i) => a + i.grams, 0)) + ' g' + (blind() ? '' : ' · ' + fmt(s.kcal) + ' kcal' + (por > 1 ? ' (1 porcja ≈ ' + fmt(s.kcal / por) + ')' : '')); }
// Units for a recipe item: the product's own (basic products, restaurant items), a serving (OFF), the item's portion or the last one used.
function rdUnits(e) {
  const b = e.code && BUILTIN_BY_CODE.get(e.code), serv = e.code && DB.ready && DB.byCode.has(e.code) ? DB.rows[DB.byCode.get(e.code)][DB.I.serv] || null : null;
  return unitsFor({ units: b ? b.units : null, serv }, e.portion || lastPortionOf(e));
}
const rdKcalText = e => (e.portion ? '= ' + fmt(e.grams) + ' g · ' : '') + fmt(entryNutrition(e).kcal) + ' kcal';
const rdMacroText = e => blind() ? '&nbsp;' : 'B ' + fmt(entryNutrition(e).p, 1) + ' · T ' + fmt(entryNutrition(e).f, 1) + ' · W ' + fmt(entryNutrition(e).c, 1);
function rdRefreshRow(d, i) {
  const e = d.items[i], k = $('rd-k' + i), m = $('rd-m' + i);
  if (k) k.textContent = rdKcalText(e); if (m) m.innerHTML = rdMacroText(e);
  $('rd-sum').textContent = rdSumText(d);
}
function saveRecipeDraft() {
  const d = ui.recipeDraft; if (!d) return;
  d.name = $('rd-name').value.trim();
  if (!d.name) { $('rd-msg').textContent = 'Podaj nazwę przepisu.'; $('rd-name').focus(); return; }
  if (!d.items.length) { $('rd-msg').textContent = 'Dodaj przynajmniej jedną pozycję.'; return; }
  const now = Date.now();
  if (!state.recipes) state.recipes = [];
  const x = d.id && state.recipes.find(y => y.id === d.id);
  d.portions = Math.max(1, Math.min(50, Math.round(num($('rd-portions').value, 1))));
  if (x) Object.assign(x, { name: d.name, portions: d.portions, items: d.items, updatedAt: now, deleted: false });
  else state.recipes.push({ id: uuid(), name: d.name, portions: d.portions, items: d.items, createdAt: now, updatedAt: now, deleted: false });
  ui.recipeDraft = null;
  commit(); scrollTop();
  flash('Zapisano przepis „' + d.name + '”.');
}
function openRecipeDialog(recipe, meal) {
  const items = recipe ? recipe.items : mealItems(ui.date, meal);
  if (!items.length) return;
  ui.recipeEdit = { id: recipe ? recipe.id : null, items: items.map(e => ({ code: e.code || null, customId: e.customId || null, name: e.name, brand: e.brand || '', grams: e.grams, per100: { ...e.per100 }, ...(e.portion ? { portion: { ...e.portion } } : {}) })) };
  $('dr-title').textContent = recipe ? 'Przepis' : 'Zapisz jako przepis';
  $('dr-eyebrow').textContent = recipe ? 'Edycja' : 'Z: ' + MEAL_LABELS[meal] + ' · ' + dayTitle(ui.date).toLowerCase();
  $('dr-name').value = recipe ? recipe.name : ''; $('dr-portions').value = recipe ? recipe.portions || 1 : 1;
  $('dr-msg').textContent = '';
  $('dr-delete').hidden = !recipe; disarm($('dr-delete'));
  const sum = sumEntries(items);
  $('dr-list').innerHTML = '<div class="im-head"><b>Pozycje</b><span class="muted small num">' + items.length + ' poz.' + (blind() ? '' : ' · ' + fmt(sum.kcal) + ' kcal') + '</span></div>' +
    items.map(e => '<div class="entry"><span class="en">' + esc(e.name) + '</span><span class="eg">' + esc(qtyLabel(e)) + (blind() ? '' : '<small>' + fmt(entryNutrition(e).kcal) + ' kcal</small>') + '</span><span class="eb">' + (esc(e.brand) || '&nbsp;') + '</span></div>').join('');
  openDialog($('dlg-recipe'));
  $('dr-name').focus();
}
function saveRecipe(ev) {
  ev.preventDefault();
  const r = ui.recipeEdit; if (!r) return;
  const name = $('dr-name').value.trim();
  if (!name) { $('dr-msg').textContent = 'Podaj nazwę przepisu.'; $('dr-name').focus(); return; }
  const now = Date.now();
  if (!state.recipes) state.recipes = [];
  const portions = Math.max(1, Math.min(50, Math.round(num($('dr-portions').value, 1))));
  if (r.id) { const x = state.recipes.find(y => y.id === r.id); if (x) { x.name = name; x.portions = portions; x.updatedAt = now; } }
  else state.recipes.push({ id: uuid(), name, portions, items: r.items, createdAt: now, updatedAt: now, deleted: false });
  closeDialog($('dlg-recipe'));
  ui.recipeEdit = null;
  commit();
  flash(r.id ? 'Zapisano przepis „' + name + '”.' : 'Zapisano przepis „' + name + '” (' + r.items.length + ' poz.). Znajdziesz go w zakładce Przepisy i w wyszukiwarce.');
}
function renderCustomList() {
  const list = state.customProducts.filter(p => !p.deleted).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const base = productCache.length;
  $('custom-list').innerHTML = list.length ? list.map((cp, i) => {
    productCache[base + i] = customToProduct(cp);
    return '<div class="row" style="flex-wrap:nowrap;gap:4px">' + productButton(productCache[base + i], base + i).replace('class="res"', 'class="res" style="flex:1;min-width:0"') +
      '<button type="button" class="btn ghost" style="min-height:40px;padding:0 10px" data-action="custom-edit" data-id="' + esc(cp.id) + '" aria-label="Edytuj ' + esc(cp.name) + '">Edytuj</button></div>';
  }).join('') : '<div class="muted small" style="padding:8px 0">Nie masz jeszcze własnych produktów.</div>';
}

function dayTotals(k) { return sumEntries(liveEntries(state, k)); }
function niceStep(maxV) {
  const raw = maxV / 4, pow = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * pow) return m * pow;
  return 10 * pow;
}
function tipDay(k) { const d = parseKey(k); return ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][d.getDay()] + ' ' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear(); }
// Goal per bar: g is one number or an array aligned with days (0 = no goal that day). The goal line is drawn as steps
// over the days that have a goal, labelled with the latest goal.
const goalOf = (g, i) => Array.isArray(g) ? g[i] || 0 : g || 0;
function goalLineSVG(g, n, padL, bw, y) {
  let d = '', last = 0;
  for (let i = 0; i < n; i++) {
    const v = goalOf(g, i); if (!(v > 0)) continue;
    const x0 = padL + bw * i, x1 = x0 + bw, yy = y(v).toFixed(1);
    d += (goalOf(g, i - 1) > 0 && i > 0 ? 'L' + x0.toFixed(1) + ' ' + yy : 'M' + x0.toFixed(1) + ' ' + yy) + 'L' + x1.toFixed(1) + ' ' + yy;
    last = i;
  }
  if (!d) return '';
  const lv = goalOf(g, last);
  const lx = Math.max(padL + 4, padL + bw * (last + 1) - 2);   // label right-aligned at the end of the line, above it
  // small label on a semi-transparent plate, so it stays readable over the bars without covering them
  const txt = 'cel ' + fmt(lv), tw = txt.length * 5.4 + 8, ty = y(lv) - 4;
  return '<path class="goal" d="' + d + '"/><g class="goal-tag"><rect x="' + (lx - tw + 2).toFixed(1) + '" y="' + (ty - 10).toFixed(1) + '" width="' + tw.toFixed(1) + '" height="13" rx="3"/>' +
    '<text x="' + (lx - 2).toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="end">' + txt + '</text></g>';
}
function barChart(days, key, g, unit, W, H, aria, needs, needsUnc, compact) {
  const padL = 40, padR = 8, padT = 14, padB = 26, end = todayKey();
  const gMax = Math.max(0, ...days.map((d, i) => goalOf(g, i)), ...(needs || []).map(v => v || 0));
  const maxV = Math.max(gMax * 1.15, ...days.map(d => d.t[key]), unit === 'kcal' ? 500 : 20);
  const step = niceStep(compact ? maxV * 2.2 : maxV), top = Math.ceil(maxV / step) * step;   // compact: 2–3 grid lines
  const y = v => padT + (H - padT - padB) * (1 - v / top);
  const bw = (W - padL - padR) / days.length;
  const tips = days.map((d, i) => { const gi = goalOf(g, i); return [+(padL + bw * i + bw / 2).toFixed(1), tipDay(d.k), d.n === 0 ? 'brak wpisów' : fmt(d.t[key]) + ' ' + unit + (gi > 0 ? ' · ' + fmt(d.t[key] / gi * 100) + '% celu ' + fmt(gi) : ' · bez celu') + (needs && needs[i] ? ' · spalanie ≈' + fmt(needs[i]) + (needsUnc && needsUnc[i] ? ' (niepewne)' : '') : ''), goalStatus(d.t[key], gi) || (d.n ? 'nogoal' : ''), d.k]; });
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '" data-sync="hist" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = 0; v <= top; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = 0; v <= top; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + '</text>';
  const tick = days.length <= 45 ? 7 : Math.ceil(days.length / 6 / 7) * 7;
  days.forEach((d, i) => { if ((days.length - 1 - i) % tick === 0) { const dd = parseKey(d.k); svg += '<text x="' + (padL + bw * i + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + dd.getDate() + '.' + String(dd.getMonth() + 1).padStart(2, '0') + '</text>'; } });
  svg += '</g>';
  days.forEach((d, i) => {
    const v = d.t[key];
    if (v <= 0) return;
    const cls = 'b ' + (goalStatus(v, goalOf(g, i)) || 'nogoal') + (d.k === end ? ' today' : '');
    svg += '<rect class="' + cls + '" x="' + (padL + bw * i + 2).toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + Math.max(1, bw - 4).toFixed(1) + '" height="' + Math.max(1, y(0) - y(v)).toFixed(1) + '"><title>' + d.k + ': ' + fmt(v) + ' ' + unit + '</title></rect>';
  });
  svg += goalLineSVG(g, days.length, padL, bw, y);
  if (needs) {   // energy needs: a line through the middle of each day (gaps where there is no estimate), dashed where uncertain
    const p = { s: '', u: '' }; let last = null, cls = null;
    needs.forEach((v, i) => {
      if (!(v > 0)) { last = null; return; }
      const pt = (padL + bw * i + bw / 2).toFixed(1) + ' ' + y(v).toFixed(1), c = needsUnc && needsUnc[i] ? 'u' : 's';
      if (last && c === cls) p[c] += 'L' + pt;
      else if (last) p[c] += 'M' + last + 'L' + pt;
      else p[c] += 'M' + pt;
      last = pt; cls = c;
    });
    if (p.s) svg += '<path class="needs-line" d="' + p.s + '"/>';
    if (p.u) svg += '<path class="needs-line unc" d="' + p.u + '"/>';
  }
  return svg + '</svg>';
}
// Per day stacked by meal (fixed meal order bottom-up, one categorical colour per meal, 2px surface gaps between segments).
// key: 'kcal' | 'p' | 'f' | 'c'; pct: each day as 100% (the meals' shares), without the goal line.
// focus: one meal drawn at the bottom of each bar and the only one in colour (the rest grey), to compare it day by day
function mealStackChart(days, g, W, H, aria, key = 'kcal', pct = false, focus = null) {
  const padL = 40, padR = 8, padT = 14, padB = 26, unit = key === 'kcal' ? 'kcal' : 'g';
  const val = (d, m) => (d.mm[m] && d.mm[m][key]) || 0, total = d => MEALS.reduce((a, m) => a + val(d, m), 0);
  const maxV = pct ? 100 : Math.max(Math.max(0, ...days.map((d, i) => goalOf(g, i))) * 1.25, ...days.map(total), key === 'kcal' ? 500 : 20);
  const step = pct ? 25 : niceStep(maxV), top = pct ? 100 : Math.ceil(maxV / step) * step;
  const y = v => padT + (H - padT - padB) * (1 - v / top);
  const bw = (W - padL - padR) / days.length;
  const tips = days.map((d, i) => { const t = total(d); return [+(padL + bw * i + bw / 2).toFixed(1), tipDay(d.k), d.n === 0 ? 'brak wpisów' : fmt(t) + ' ' + unit, '', d.k,
    MEALS.filter(m => val(d, m) > 0).reverse().map(m => [MEAL_LABELS[m], fmt(val(d, m)) + (key === 'kcal' ? '' : ' g') + (pct || key !== 'kcal' ? ' · ' + fmt(val(d, m) / t * 100) + '%' : ''), m])]; });
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '" data-sync="hist" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = 0; v <= top; v += step) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = 0; v <= top; v += step) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + (pct ? '%' : '') + '</text>';
  const tick = days.length <= 45 ? 7 : Math.ceil(days.length / 6 / 7) * 7;
  days.forEach((d, i) => { if ((days.length - 1 - i) % tick === 0) { const dd = parseKey(d.k); svg += '<text x="' + (padL + bw * i + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + dd.getDate() + '.' + String(dd.getMonth() + 1).padStart(2, '0') + '</text>'; } });
  svg += '</g>';
  const gap = bw >= 6 ? 2 : 1;
  days.forEach((d, i) => {
    const t = total(d); if (!(t > 0)) return;
    let acc = 0;
    for (const m of focus ? [focus, ...MEALS.filter(x => x !== focus)] : MEALS) {
      const raw = val(d, m); if (!(raw > 0)) continue;
      const v = pct ? raw / t * 100 : raw, end = pct ? 100 : t;
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const h = y0 - y1 - (acc < end - 1e-9 ? gap : 0);   // surface gap above every segment except the top one
      if (h <= 0.3) continue;
      svg += '<rect class="seg' + (focus && m !== focus ? ' dim' : '') + '" style="--mc:var(--meal-' + m + ')" x="' + (padL + bw * i + Math.min(2, bw * .15)).toFixed(1) + '" y="' + (y0 - h).toFixed(1) + '" width="' + Math.max(1, bw - 2 * Math.min(2, bw * .15)).toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
    }
  });
  if (!pct) svg += goalLineSVG(g, days.length, padL, bw, y);
  return svg + '</svg>';
}
// Energy from macronutrients: protein and carbs 4 kcal/g, fat 9 kcal/g; the shares add up to 100% of those three.
const MACRO_KCAL = { p: 4, f: 9, c: 4 }, MACRO_SER = [['p', 'Białko'], ['f', 'Tłuszcz'], ['c', 'Węglowodany']];
function macroShares(t) {
  const e = { p: MACRO_KCAL.p * (t.p || 0), f: MACRO_KCAL.f * (t.f || 0), c: MACRO_KCAL.c * (t.c || 0) }, s = e.p + e.f + e.c;
  return s > 0 ? { p: e.p / s * 100, f: e.f / s * 100, c: e.c / s * 100, e } : null;
}
// Each day a 100% bar split into protein / fat / carbs energy (bottom to top); dashed step lines at the boundaries of the
// split of the goal in force that day (gaps on days without a goal). Days without entries stay empty.
function macroShareChart(days, W, H, aria) {
  const padL = 40, padR = 8, padT = 14, padB = 26;
  const y = v => padT + (H - padT - padB) * (1 - v / 100), bw = (W - padL - padR) / days.length;
  const sh = days.map(d => d.n ? macroShares(d.t) : null), gs = days.map(d => d.goal && d.goal.kcal > 0 ? macroShares(d.goal) : null);
  const tips = days.map((d, i) => [+(padL + bw * i + bw / 2).toFixed(1), tipDay(d.k), !sh[i] ? 'brak wpisów' : fmt(sh[i].e.p + sh[i].e.f + sh[i].e.c) + ' kcal z makro' + (d.partial ? ' · ' + (dayPart(d.k) ? 'niepełny zapis' : 'dzień w toku') : ''), '', d.k,
    sh[i] ? MACRO_SER.slice().reverse().map(([k, nm]) => [nm, fmt(sh[i][k]) + '% · ' + fmt(d.t[k]) + ' g' + (gs[i] ? ' (cel ' + fmt(gs[i][k]) + '%)' : ''), '--m-' + k]) : []]);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '" data-sync="hist" data-tip="' + esc(JSON.stringify(tips)) + '" data-pt="' + padT + '" data-pb="' + (H - padB) + '"><g class="grid">';
  for (let v = 0; v <= 100; v += 25) svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>';
  svg += '</g><g class="axis">';
  for (let v = 0; v <= 100; v += 25) svg += '<text x="' + (padL - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + '%</text>';
  const tick = days.length <= 45 ? 7 : Math.ceil(days.length / 6 / 7) * 7;
  days.forEach((d, i) => { if ((days.length - 1 - i) % tick === 0) { const dd = parseKey(d.k); svg += '<text x="' + (padL + bw * i + bw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + dd.getDate() + '.' + String(dd.getMonth() + 1).padStart(2, '0') + '</text>'; } });
  svg += '</g>';
  const gap = bw >= 6 ? 2 : 1, inset = Math.min(2, bw * .15);
  days.forEach((d, i) => {
    const s = sh[i]; if (!s) return;
    let acc = 0;
    for (const [k] of MACRO_SER) {
      const v = s[k]; if (!(v > 0)) continue;
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const h = y0 - y1 - (acc < 100 - 1e-9 ? gap : 0);
      if (h <= 0.3) continue;
      svg += '<rect class="seg' + (d.partial ? ' dim' : '') + '" style="--mc:var(--m-' + k + ')" x="' + (padL + bw * i + inset).toFixed(1) + '" y="' + (y0 - h).toFixed(1) + '" width="' + Math.max(1, bw - 2 * inset).toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
    }
  });
  for (const b of [s => s.p, s => s.p + s.f]) {   // the two boundaries, as steps where the goal changes
    let p = '';
    gs.forEach((s, i) => { if (!s) return; const x0 = (padL + bw * i).toFixed(1), x1 = (padL + bw * (i + 1)).toFixed(1), yy = y(b(s)).toFixed(1);
      p += (i > 0 && gs[i - 1] ? 'L' : 'M') + x0 + ' ' + yy + 'L' + x1 + ' ' + yy; });
    if (p) svg += '<path class="goal" d="' + p + '"/>';
  }
  return svg + '</svg>';
}
// Calendar heatmap: rows = weekdays (Mon–Sun), columns = 12 weeks; the arrows move the window by 3 weeks, from the
// current week back to the first entry (independent of the History range). Colour = how the day kept that day's goal, as
// everywhere in the app: blue under, green within the tolerance, red over; under/over get stronger the further from the goal.
// No goal: grey. Days without entries: empty outlines; today in progress: dashed. Right: the weekday's average in these weeks.
const HEAT_WEEKS = 12, HEAT_STEP = 3;
function heatmapHTML(key, W, sel, offset) {   // offset: weeks back from the current week
  const unit = key === 'kcal' ? 'kcal' : 'g', today = todayKey(), gl = liveGoals(state);
  const byDate = new Map();
  for (const e of state.entries) { if (e.deleted) continue; const l = byDate.get(e.date); if (l) l.push(e); else byDate.set(e.date, [e]); }
  const firstK = [...byDate.keys()].sort()[0] || today, firstMon = mondayOf(firstK < today ? firstK : today);
  const maxOff = Math.max(0, daysBetween(firstMon, mondayOf(today)) / 7 + 1 - HEAT_WEEKS);
  const pg = Math.max(0, Math.min(maxOff, offset || 0));
  const start = addDays(mondayOf(today), -7 * (HEAT_WEEKS - 1 + pg));   // Monday of the first column
  const days = [];
  for (let i = 0; i < HEAT_WEEKS * 7; i++) {
    const k = addDays(start, i); if (k > today) break;
    const list = (byDate.get(k) || []).filter(e => !e.planned);
    days.push({ k, t: sumEntries(list), n: list.length, goal: goalAt(state, k, gl), partial: list.length > 0 && !dayDone(k) });
  }
  const labW = 24, avgW = 52, padT = 16;
  const cs = Math.max(12, Math.min(34, Math.floor((W - labW - avgW) / HEAT_WEEKS))), gap = 2, H = padT + cs * 7;
  const ok = d => d.n > 0 && !d.partial;
  const mix = (c, p) => 'color-mix(in srgb, var(--' + c + ') ' + Math.round(p) + '%, var(--soft))';
  // strength of under / over: 45% just past the tolerance, full at 50% away from the goal
  const fillOf = (v, gk) => { const st = goalStatus(v, gk); if (!st) return mix('nogoal', 85); if (st === 'ok') return mix('ok', 85);
    const dist = Math.abs(v / gk - 1); return mix(st, 45 + Math.min(1, dist / 0.5) * 55); };
  const sum = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0];
  let svg = '<svg class="heat" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kalendarz: ' + esc(unit) + ' na tle celu, ' + HEAT_WEEKS + ' tygodni">';
  ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].forEach((l, i) => { svg += '<text class="hl" x="0" y="' + (padT + cs * i + cs / 2 + 4).toFixed(1) + '">' + l + '</text>'; });
  let lastMon = -1;
  for (const d of days) {
    const off = daysBetween(start, d.k), wi = Math.floor(off / 7), wd = off % 7, x = labW + wi * cs, y = padT + wd * cs;
    const dd = parseKey(d.k);
    if (wd === 0 && dd.getMonth() !== lastMon && (wi === 0 || dd.getDate() <= 7)) { svg += '<text class="hl" x="' + x + '" y="10">' + MON[dd.getMonth()].slice(0, 3) + '</text>'; lastMon = dd.getMonth(); }
    const v = d.t[key], gk = d.goal ? d.goal[key] : 0;
    if (ok(d)) { sum[wd] += v; cnt[wd]++; }
    const tip = tipDay(d.k) + ': ' + (d.n ? fmt(v) + ' ' + unit + (gk > 0 ? ' (' + fmt(v / gk * 100) + '% celu)' : '') + (d.partial ? ', ' + partWord(d.k) : '') : 'brak wpisów');
    svg += '<rect class="hc' + (d.n ? '' : ' none') + (d.partial ? ' part' : '') + (d.k === sel ? ' sel' : '') + '" data-action="heat-day" data-date="' + d.k + '" x="' + (x + gap / 2) + '" y="' + (y + gap / 2) + '" width="' + (cs - gap) + '" height="' + (cs - gap) + '" rx="3"' +
      (d.n ? ' style="fill:' + fillOf(v, gk) + '"' : '') + '><title>' + esc(tip) + '</title></rect>';
    if (cs >= 18) svg += '<text class="hd' + (d.n ? '' : ' none') + '" x="' + (x + cs / 2) + '" y="' + (y + cs / 2 + 3.5) + '" text-anchor="middle">' + dd.getDate() + '</text>';
  }
  const ax = labW + HEAT_WEEKS * cs + 6;
  svg += '<text class="hl" x="' + ax + '" y="10">średnio</text>';
  for (let i = 0; i < 7; i++) svg += '<text class="ha" x="' + ax + '" y="' + (padT + cs * i + cs / 2 + 4).toFixed(1) + '">' + (cnt[i] ? fmt(sum[i] / cnt[i]) : '–') + '</text>';
  svg += '</svg>';
  const dm = k => { const x = parseKey(k); return x.getDate() + '.' + String(x.getMonth() + 1).padStart(2, '0') + (x.getFullYear() !== parseKey(today).getFullYear() ? '.' + x.getFullYear() : ''); };
  const nav = '<div class="heat-nav"><button type="button" class="btn sm" data-action="heat-page" data-p="' + Math.min(maxOff, pg + HEAT_STEP) + '"' + (pg >= maxOff ? ' disabled' : '') + ' aria-label="3 tygodnie wcześniej">‹</button>' +
    '<span>' + dm(start) + ' – ' + dm(days.length ? days[days.length - 1].k : start) + (pg ? '' : ' (do dziś)') + '</span>' +
    '<button type="button" class="btn sm" data-action="heat-page" data-p="' + Math.max(0, pg - HEAT_STEP) + '"' + (pg <= 0 ? ' disabled' : '') + ' aria-label="3 tygodnie później">›</button></div>';
  const sd = sel && days.find(d => d.k === sel), gk = sd && sd.goal ? sd.goal[key] : 0;
  const info = sd ? '<div class="heat-sel"><span><b>' + esc(tipDay(sd.k)) + '</b>: ' + (sd.n ? fmt(sd.t[key]) + ' ' + unit + (gk > 0 ? ' · ' + fmt(sd.t[key] / gk * 100) + '% celu' : '') + (sd.partial ? ' · ' + partWord(sd.k) : '') : 'brak wpisów') + '</span>' +
    '<button type="button" class="lnk" data-action="goto-day" data-date="' + sd.k + '">Zobacz dzień</button></div>' : '<div class="muted small">Dotknij dnia, żeby zobaczyć wartość.</div>';
  const sw = c => '<i style="background:' + c + '"></i>';
  const legend = '<div class="heat-leg">' + (tolPref() === 'below' ? '' : '<span>' + sw(mix('under', 45)) + sw(mix('under', 100)) + 'poniżej</span>') + '<span>' + sw(mix('ok', 85)) + 'w zakresie (' + tolLabel() + ')</span>' +
    '<span>' + sw(mix('over', 45)) + sw(mix('over', 100)) + 'powyżej</span>' + (days.some(d => d.n && !(d.goal && d.goal[key] > 0)) ? '<span>' + sw(mix('nogoal', 85)) + 'bez celu</span>' : '') +
    '<span class="muted">mocniejszy = dalej od celu · puste = brak wpisów</span></div>';
  return nav + '<div class="chart-wrap heat-wrap">' + svg + '</div>' + legend + info;
}

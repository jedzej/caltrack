/* ---------- Product DB ---------- */
async function loadDB() {
  const t0 = performance.now();
  try {
    if (DB_B64.length < 40) throw new Error('Plik nie zawiera bazy produktów. Uruchom build.py.');
    if (typeof DecompressionStream === 'undefined') throw new Error('Ta przeglądarka nie obsługuje DecompressionStream. Użyj aktualnego Chrome, Edge, Firefoksa lub Safari (16.4+).');
    const bin = atob(DB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const json = JSON.parse(await new Response(stream).text());
    const F = json.fields, ix = n => F.indexOf(n);
    const I = { code: ix('code'), name: ix('name'), brand: ix('brand'), qty: ix('qty'), kcal: ix('kcal'), p: ix('p'), f: ix('f'), c: ix('c'), serv: ix('serv'), g: ix('g'), sat: ix('sat'), sug: ix('sug'), salt: ix('salt'), fib: ix('fib') };
    const rows = json.rows;
    const normName = new Array(rows.length), normFull = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const n = fold(r[I.name]);
      normName[i] = n;
      normFull[i] = n + ' ' + fold(r[I.brand]);
      if (r[I.code]) DB.byCode.set(String(r[I.code]), i);
    }
    Object.assign(DB, { ready: true, rows, I, normName, normFull, generated: json.generated || '', sample: !!json.sample, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    DB.error = e && e.message || String(e);
    const b = $('banner-db'); b.querySelector('.bt').textContent = 'Nie udało się wczytać bazy produktów: ' + DB.error + ' Możesz nadal dodawać własne produkty.'; b.hidden = false;
    console.error(e);
  }
}
/* Built-in products with piece weights, searched first: basic products (generic foods, code prefix "b:") and
   restaurant items (a fast-food chain's dishes, code prefix "r:", brand = the chain; not marked as basic). */
function builtinProducts(src, prefix, flag) {
  const raw = src && src.rows || [], F = src && src.fields || [], ix = n => F.indexOf(n), col = (r, n) => ix(n) >= 0 ? r[ix(n)] : undefined;
  return raw.map(r => ({ code: prefix + col(r, 'id'), customId: null, name: col(r, 'name'), brand: col(r, 'brand') || '', qty: '', kcal: col(r, 'kcal'), p: col(r, 'p'), f: col(r, 'f'), c: col(r, 'c'), serv: null, [flag]: true,
    units: (col(r, 'units') || []).map(u => ({ one: u[0], few: u[1], many: u[2], g: u[3] })), forms: col(r, 'forms') || '', edible: col(r, 'edible') || '', norm: fold(col(r, 'name') + ' ' + (col(r, 'aliases') || '') + ' ' + (col(r, 'brand') || '')), nname: fold(col(r, 'name')) }));
}
const BASIC = builtinProducts(BASIC_RAW, 'b:', 'basic');
const RESTAURANT = builtinProducts(RESTAURANT_RAW, 'r:', 'restaurant');
// The words that name a chain: its brand and the aliases all its items share ("mcdonalds mak maczek")
(() => {
  const by = new Map();
  for (const r of RESTAURANT) { const w = new Set(fold(r.norm).split(' ')); by.set(r.brand, by.has(r.brand) ? new Set([...by.get(r.brand)].filter(x => w.has(x))) : w); }
  for (const r of RESTAURANT) r.brandNorm = (fold(r.brand) + ' ' + [...by.get(r.brand)].filter(x => !r.nname.split(' ').includes(x)).join(' ')).trim();
})();
// Words with one stem that name different foods ("oliwy" is olive oil, "oliwek" olives): a basic product may list the
// inflected forms of its word in "forms" (data/basic_pl.json). A typed word never fits a name word listed for another basic
// product, so "15 g oliwy" does not find "Oliwki" nor "15 oliwek" "Oliwa z oliwek" (whose first word is "oliwa").
const BASIC_FORMS = new Map();
for (const b of BASIC) for (const w of fold(b.forms).split(' ').filter(Boolean)) (BASIC_FORMS.get(w) || BASIC_FORMS.set(w, new Set()).get(w)).add(b.code);
const wordClash = (a, b) => { const x = BASIC_FORMS.get(a), y = BASIC_FORMS.get(b); return !!(x && y && ![...x].some(c => y.has(c))); };
const BUILTIN_BY_CODE = new Map([...BASIC, ...RESTAURANT].map(b => [b.code, b]));
function unitWord(u, n) {
  if (n !== Math.floor(n)) return u.few;
  if (n === 1) return u.one;
  const d = n % 10, h = n % 100;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? u.few : u.many;
}
function fmtCount(n) { return n === 0.5 ? '½' : fmt(n, n % 1 ? 1 : 0); }
function piecesOf(grams, u) {   // "2 szt." when grams is a clean multiple of half-units, else ''
  const n = Math.round(grams / u.g * 2) / 2;
  return n > 0 && Math.abs(n * u.g - grams) < 0.6 ? countText(fmtCount(n), u, n) : '';
}
const unitOfPortion = p => ({ one: p.one, few: p.few, many: p.many, g: p.g });
// amount as entered: "3 łyżki (45 g)", or grams
const qtyLabel = e => e.portion ? portionText(e.portion) + ' (' + fmt(e.grams) + ' g)' : fmt(e.grams) + ' g';
// the latest portion this product was logged with (same code / own product / name)
function lastPortionOf(p) {
  let best = null;
  for (const e of state.entries) {
    if (e.deleted || !e.portion) continue;
    if (p.code ? e.code !== p.code : p.customId ? e.customId !== p.customId : !(e.name === p.name && !e.code && !e.customId)) continue;
    if (!best || e.createdAt > best.createdAt) best = e;
  }
  return best ? best.portion : null;
}
// Units an amount of this product can be entered in: grams, its own units, a serving, and a unit it was logged with.
function unitsFor(product, portion) {
  const out = [{ one: 'g', few: 'g', many: 'g', g: 1 }], addU = u => { if (u && u.g > 0 && !out.some(o => o.one === u.one)) out.push({ one: u.one, few: u.few || u.one, many: u.many || u.few || u.one, g: u.g }); };
  (product.units || []).forEach(addU);
  if (product.serv) addU({ one: 'porcja', few: 'porcje', many: 'porcji', g: product.serv });
  if (portion) addU(unitOfPortion(portion));
  return out;
}
const unitOptions = (units, sel) => units.map((o, i) => '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + esc(o.one) + (i ? ' (' + fmt(o.g, o.g % 1 ? 1 : 0) + ' g)' : '') + '</option>').join('');
function entryProduct(e) {
  const b = e.code && BUILTIN_BY_CODE.get(e.code);
  return { code: e.code, customId: e.customId, name: e.name, brand: e.brand, qty: '', ...e.per100, basic: !!(b && b.basic), restaurant: !!(b && b.restaurant), edible: b ? b.edible : '', units: b ? b.units : e.portion ? [unitOfPortion(e.portion)] : null,
    serv: e.code && DB.byCode.has(e.code) ? DB.rows[DB.byCode.get(e.code)][DB.I.serv] || null : null };
}
function rowToProduct(i) {
  const r = DB.rows[i], I = DB.I;
  return { code: String(r[I.code]), customId: null, name: r[I.name], brand: r[I.brand] || '', qty: r[I.qty] || '', kcal: r[I.kcal], p: r[I.p], f: r[I.f], c: r[I.c], serv: r[I.serv] || null };
}
function customToProduct(cp) { return { code: null, customId: cp.id, name: cp.name, brand: '', qty: '', kcal: cp.kcal, p: cp.p, f: cp.f, c: cp.c, serv: null, custom: true }; }

function searchProducts(q, limit = 50) {
  const tokens = fold(q).split(' ').filter(Boolean);
  if (!tokens.length) return { items: [], total: 0 };
  const out = [];
  const digits = q.replace(/\s/g, '');
  if (/^\d{6,14}$/.test(digits) && DB.byCode.has(digits)) out.push({ p: rowToProduct(DB.byCode.get(digits)), s: -10, l: 0 });
  const t0 = tokens[0];
  const rank = (name) => name.startsWith(t0) ? 0 : (name.includes(' ' + t0) ? 1 : 2);
  for (const b of BASIC) if (tokens.every(t => b.norm.includes(t))) out.push({ p: b, s: rank(b.nname) - 8, l: b.nname.length });
  for (const b of RESTAURANT) if (tokens.every(t => b.norm.includes(t))) out.push({ p: b, s: rank(b.nname) - 7, l: b.nname.length });   // just behind basic products
  for (const cp of state.customProducts) {
    if (cp.deleted) continue;
    const n = fold(cp.name);
    if (tokens.every(t => n.includes(t))) out.push({ p: customToProduct(cp), s: rank(n) - 5, l: n.length });
  }
  let total = out.length;
  // Bucket by rank while scanning so a short query never loses prefix matches that sit late in the (alphabetical) DB.
  const buckets = [[], [], []];
  const nf = DB.normFull, nn = DB.normName;
  for (let i = 0; i < nf.length; i++) {
    const s = nf[i];
    let ok = true;
    for (let k = 0; k < tokens.length; k++) if (s.indexOf(tokens[k]) === -1) { ok = false; break; }
    if (!ok) continue;
    total++;
    buckets[rank(nn[i])].push(i);
  }
  const cand = [];
  for (const bk of buckets) {
    if (cand.length >= limit + 1) break;
    bk.sort((a, b) => nn[a].length - nn[b].length || a - b);
    for (let j = 0; j < bk.length && cand.length < limit + 1; j++) cand.push(bk[j]);
  }
  out.sort((a, b) => a.s - b.s || a.l - b.l);
  const items = out.map(o => o.p);
  for (const i of cand) { if (items.length >= limit) break; if (items[0] && items[0].code === String(DB.rows[i][DB.I.code]) && out[0] && out[0].s === -10) continue; items.push(rowToProduct(i)); }
  return { items: items.slice(0, limit), total };
}
function recentProducts(meal, limit = 12) {
  const seen = new Set(), out = [];
  const list = liveEntries(state).filter(e => !meal || e.meal === meal).sort((a, b) => b.createdAt - a.createdAt);
  for (const e of list) {
    const key = e.code ? 'c:' + e.code : e.customId ? 'u:' + e.customId : 'n:' + e.name;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ ...entryProduct(e), lastGrams: e.grams });
    if (out.length >= limit) break;
  }
  return out;
}


/* ---------- Diet: how well the diary fits a dietary pattern ---------- */
const DIET_BI = new Map(DIET_BUILTIN.trim().split(/[\n|]/).map(l => { const p = l.trim().split(' '); return [p[0], { g: p[1], v: p.length > 2 ? p.slice(2).map(Number) : null }]; }));
const parseComp = s => { const o = {}; for (const m of String(s || '').matchAll(/([A-Z])(\d*)/g)) if (FOOD_GROUPS[m[1]]) o[m[1]] = (o[m[1]] || 0) + (m[2] ? +m[2] : 100); return o; };
const dietGroupKeyOk = g => typeof g === 'string' && Object.prototype.hasOwnProperty.call(FOOD_GROUPS, g);
// The key a product is remembered by when the user corrects its group: its code, own-product id, else the name (without the brand)
const dietKey = e => e.code ? 'c:' + e.code : e.customId ? 'u:' + e.customId : 'n:' + fold(e.name);
// The groups of a product by its name -> { g, id } (id = the built-in product it is like) or null
function dietByName(name, brand) {
  const n = fold(name);
  for (const [re, c] of DIET_NAMES) if (re.test(n)) return c[0] === '=' ? { g: DIET_BI.get(c.slice(1)).g, id: c.slice(1) } : { g: c };
  return null;
}
// Bread stays bread however moist it is (pumpernickel has 180 kcal), and it is always salted, unlike dry or cooked pasta and groats.
const BREAD = /\b(chleb|bulk|bulecz|pieczyw|kajzer|bagiet|graham|pumpern|tost|rogal|tortill|ciabat|focacc|pita\b|baj?g(l|iel)|wafl|suchar)/;
// One group per 100 g of the product, in the units the recommendations use: grain as bread or dry, legumes cooked, dried fruit as fresh.
function dietAmount(k, kcal, name, fat) {
  if ((k === 'G' || k === 'W') && kcal < 200 && !BREAD.test(name || '')) return Math.round(kcal / 3.5);   // cooked pasta, rice, groats
  if (k === 'L' && kcal > 250 && !(fat > 8 && !/\bsoj/.test(name || '')) && !/hummus|falafel|past[ay]\b/.test(name || '')) return 250;   // dry beans, lentils, not spreads
  if (k === 'F' && kcal > 200) return 200;
  return 100;
}
// Where the name and the database's category disagree, the name is right for these pairs (category + name, checked on the database:
// sausages filed under meat, cottage cheese under cheese, pickles and olives under salty snacks); otherwise names of flavours mislead.
const DIET_NAME_WINS = new Set('KM SM IM CM RX MB YV YN HO OH PY GY IJ IV IC GN LN WM'.split(' '));
// The easily digestible diet (NFZ) goes by a list of products to avoid, not by amounts: which of its groups this product is in.
// Where the list depends on how the food was made (skin, seeds, hard-boiled eggs), the diary cannot tell and nothing is said.
function dietHeavy(e, x) {
  const n = fold(e.name), fat = num(e.per100 && e.per100.f, 0), g = x.g, m = x.main, has = k => g[k] || 0, out = [], food = m && m !== 'I';
  if (/^r:/.test(e.code || '') || (food && /smazon|smazak|panier|\bfryt|schabow|\bmielony\b|nugget|\bstrips|burger|kebab|gyros|hot ?dog|zapiekan|\bpizz|plack\w* ziemn|plac\w* po weg|de vol|racuch|paczek|paczki\b|faworki/.test(n) && !/ciasto na pizz|bulk\w* .*burger|bez panier/.test(n))) out.push('fry');
  if ((has('X') >= 15 && !(m === 'X' && fat <= 6 && !/kabanos|parow|kielb|salam|pasztet|konserw|wedzon/.test(n))) || (m === 'R' && fat > 10) || /wedzon|\bkaczk|\bges\b|\bw oleju|konserwa/.test(n) && 'XRDOHK'.includes(m || '-')) out.push('meat');
  if ((m === 'W' && !/jaglan|blyskaw|komos|quinoa|amarant/.test(n) && !(/owsian/.test(n) && !/gorsk|pelnozi|otreb/.test(n))) || /\b(musli|granol|crunchy|otreb)/.test(n)) out.push('whole');
  if (has('L') >= 20 && !/tofu|napoj|mleko/.test(n)) out.push('leg');
  if (has('N') >= 20 || (food && !'TZ'.includes(m) && /orzech|orzesz|migdal|pestkami|slonecznikiem/.test(n))) out.push('nuts');
  if (has('V') >= 20 && (/cebul|\bpor\b|\bpora\b|czosn|kapust|kapusn|bigos|golabk|kalafior|bruksel|rzodk|pieczark|grzyb|kurki|konserwow|korniszon|w occie|kimchi|puszk|puszce/.test(n) || (/papryk/.test(n) && !/pieczon/.test(n)) || (/\bogor/.test(n) && !/kiszon|ogorkow/.test(n)))) out.push('veg');
  if (m === 'F' && /cytryn|pomaran|mandaryn|klement|grejp|limon|sliw|wisni|czeres|winogr|porzecz|malin|jezyn|trusk|agrest|poziomk|\bfig[iay]|rodzyn|daktyl|suszon|syropie/.test(n)) out.push('fruit');
  if ((has('K') >= 15 && !/mo[zc]+arel/.test(n)) || (m === 'M' && has('M') >= 80 && ((fat > 2.5 && !/poltlust/.test(n)) || x.sug > 3)) || (m === 'B' && /smietan|smietank/.test(n))) out.push('cheese');
  if ((m === 'S' && !/biszkopt|kisiel|budyn|galaret|\bmiod|gorzk|szarlot|jablecz/.test(n)) || (m === 'Y' && !/kukuryd|suchar|pufulet/.test(n) || (m === 'Y' && fat > 10 && !/suchar/.test(n)))) out.push('sweet');
  if ((m === 'A' || m === 'C' || m === 'J' || /\b(kawa|espresso|americano|latte|cappuccino|cola|energy)\b|\bwoda gazow/.test(n)) && !/kompot|bezkof|zbozow/.test(n)) out.push('drink');
  return out;
}
// Everything the diets look at, per 100 g: { g: { letter: grams }, sat, sug (free), salt, fib, src }
// src: 'label' (the product database), 'typ' (typical values of a built-in product), 'est' (estimated from the group), null = not known.
// row: { g: groups from the database's category, sat, sug (total), salt, fib, guess: found by the name only } or null; user: a group chosen by the user.
// Curd and cottage cheese: part of M, but a portion of it is much smaller than one of milk or yoghurt (2 thick slices, about 80 g,
// against a glass, 240 g), so its grams are also kept as "m", which the dairy rules weigh on top of M.
const CURD = /twarog|twaroz|\bser bial|serek (wiejsk|ziarn)|cottage|\bruskie|\bleniwe|nalesnik\w* .*\bser/;
// Other parts of a group that weigh differently: s = seeds (2 spoons, about 15 g, are a portion; of nuts 43 g), p = nut butter (32 g),
// r = raw meat and fish, q = raw red meat: the limits are for cooked meat, about 70% of the raw weight. Meat is taken for raw unless the
// name says how it was made; the grams of a dish are of what is on the plate.
const COOKED = /pieczon|gotowan|duszon|smazon|grill|upiecz|ugotow|wedz|galaret|panier|strips|nugget|rozn[ay]|roast/;
function dietExtra(e, x) {
  const n = fold(e.name), g = x.g, o = {}, one = Object.keys(g).length === 1;
  if (g.M && CURD.test(n)) o.m = g.M;
  if (g.N && one) { if (/^(krem|maslo|pasta)\b.*(orze|arachid|migdal)|peanut butter|tahini/.test(n)) o.p = g.N; else if (/siemi|\blen\b|chia|sezam|slonecznik|pestki|nasion|konop|\bmak\b/.test(n)) o.s = g.N; }
  if (one && 'RDOH'.includes(x.main || '-') && !COOKED.test(n)) { o.r = g[x.main]; if (x.main === 'R') o.q = g.R; }
  return o;
}
// Typical salt and fibre of the built-in vegetable or fruit a product is named after ("Winogrona czerwone" -> winogrona), else null.
// Built-ins of two words need both; the word that comes first in the name decides ("Jabłko Granny Smith").
const DIET_STEMS = [...DIET_BI].filter(([, b]) => (b.g === 'V' || b.g === 'F') && b.v).map(([id, b]) => ({ b, re: id.split('-').map(w => new RegExp('\\b' + w.slice(0, Math.min(4, Math.max(3, w.length - 1))))) }));
function dietLike(main, name) {
  let best = null, at = 1e9, len = 0;
  for (const s of DIET_STEMS) { if (s.b.g !== main || !s.re.every(r => r.test(name))) continue; const i = name.search(s.re[0]); if (s.re.length > len || (s.re.length === len && i < at)) { best = s.b; at = i; len = s.re.length; } }
  return best && best.v;
}
// Salt of seasonings, which one estimate for "other" cannot give
const SALTY = [[/^sol\b/, 98], [/kostk\w* (rosol|bulion)|(rosol|bulion)\w* w kost/, 45], [/sos\w* sojow|\bsoy sauce/, 16], [/\bsos\w* rybn/, 22], [/\bmiso\b(?!.*zup)/, 9], [/ketchup|keczup|musztard/, 2], [/\bsos/, 1.5]];
function dietFood(e, row, user) { const x = dietFoodVals(e, row, user); x.heavy = dietHeavy(e, x); x.extra = dietExtra(e, x); return x; }
function dietFoodVals(e, row, user) {
  const per = e.per100 || {}, kcal = num(per.kcal, 0), fat = num(per.f, 0), carb = num(per.c, 0);
  const bi = e.code && /^[br]:/.test(e.code) ? DIET_BI.get(e.code.slice(2)) : null, byName = !bi && !user ? dietByName(e.name, e.brand) : null;
  // a dish known by name is better than the database's one group; else the database's category, then the name
  if (row && row.guess && byName && row.g && row.g !== byName.g) row = null;   // another food of that name (orange juice called "Pomarańcza")
  const nameWins = byName && row && (/\d/.test(byName.g) || DIET_NAME_WINS.has(row.g + byName.g[0]));
  const n0 = fold(e.name), plain = /^(?!.*(smak|wanil|owoc|trusk|malin|brzosk|jagod|borow|wisni|banan|mango|czekol|karmel|kawow|stracc|kokos|slodz|miod|deser|sernik|tiramis|szarlot)).*\b(mleko|kefir|maslank|jogurt|skyr|twarog|twaroz|serek|zsiadle|ricotta)/.test(n0);
  const g = user || (bi ? bi.g : row && row.g && !nameWins ? row.g : byName ? byName.g : '');
  if (!g) return kcal < 5 ? { g: { I: 100 }, main: 'I', sat: 0, sug: 0, salt: 0, fib: 0, src: 'est' } : { g: {}, main: null, sat: null, sug: null, salt: null, fib: null, src: null };
  const comp = parseComp(g === 'P' && kcal > 400 ? 'Y' : g), ks = Object.keys(comp), single = ks.length === 1, main = ks.slice().sort((a, b) => comp[b] - comp[a])[0];
  if (single && !/\d/.test(g)) comp[main] = dietAmount(main, kcal, n0, fat);
  const E = DIET_EST[main], cooked = (main === 'G' || main === 'W') && !BREAD.test(n0) && (kcal < 200 || kcal > 320), grain = cooked && !/musli|granol|crunch|platk\w* (kukur|sniad|czek)/.test(n0);   // no salt in dry or cooked grain, unlike bread
  let v = bi && !user ? bi.v : byName && byName.id && byName.g === g ? DIET_BI.get(byName.id).v : null, src = v ? 'typ' : 'est';
  if (v) v = [Math.min(v[0], fat), Math.min(v[1], carb), v[2], v[3]];
  else if (single) v = [fat * E[0], main === 'M' ? (plain ? 0 : Math.max(0, carb - 5)) : grain ? 0 : carb * E[1], cooked ? 0.02 : /wedz/.test(n0) && 'OH'.includes(main) ? 2.5 : /wedz|solon|kiszon|konserwow|zalew/.test(n0) && !/niesolon|bez sol/.test(n0) ? Math.max(E[2], 1.6) : E[2], E[3] * comp[main] / 100];
  if (v && src === 'est' && main === 'I') { const s = SALTY.find(([re]) => re.test(n0)); if (s) v[2] = s[1]; if (/ketchup|keczup/.test(n0)) v[1] = carb * 0.8; }
  const like = single && src === 'est' && comp[main] === 100 ? dietLike(main, n0) : null;
  if (like) { v[2] = Math.max(like[2], v[2] > 1 ? v[2] : 0); v[3] = like[3]; }
  if (!v) {
    const part = f => ks.reduce((t, k) => t + comp[k] / 100 * f(k), 0), sw = part(k => 'SCJ'.includes(k) ? 1 : 0);
    v = [fat * 0.33, Math.min(carb, 80 * sw), Math.max(0.7, part(k => k === 'G' || k === 'W' ? 0.7 : DIET_EST[k][2])), part(k => DIET_EST[k][3])];
  }
  const out = { g: comp, main, sat: v[0], sug: v[1], salt: v[2], fib: v[3], src };
  if (row) {   // the label's numbers, where it has them
    let n = 0; const has = x => x != null && x >= 0;
    if (has(row.sat) && row.sat <= fat + 0.5) { out.sat = row.sat; n++; }
    if (has(row.salt) && !(row.guess && (row.salt > 2 * Math.max(0.3, v[2]) || (v[2] >= 1 && row.salt < v[2] / 3))) && !(row.salt > 8 && 'XKRDGWMSEN'.includes(main))) {   // a product found by name only may be another kind of it; over 8 g is a typing error
      out.salt = row.salt; n++; }
    if (has(row.fib)) out.fib = row.fib;
    if (has(row.sug) && row.sug <= carb + 0.5) {   // labels give all sugars; those of fruit, vegetables and plain milk are not free sugars
      n++; out.sug = 'VFPLN'.includes(main) && row.sug < 25 + (main === 'F' ? 60 : 0) ? 0 : main === 'M' ? (plain ? 0 : Math.max(0, row.sug - 5)) : 'KRDOHE'.includes(main) && single || grain ? 0 : main === 'G' || main === 'W' ? Math.max(0, row.sug - 3.5) : single ? row.sug : Math.max(0, row.sug - 3);
    }
    if (n >= 2) out.src = 'label';
  }
  return out;
}
// The diary summed up for the diets. days: Set of the days that count; food(e): dietFood of the entry's product.
// -> null without days, else per day: { days, kcal, f, sat, sug, salt, fib, g: { letter: grams }, known, label (shares of kcal), foods: [...], vegDays, meals }
function dietStats(entries, days, food) {
  const n = days.size; if (!n) return null;
  const T = { kcal: 0, f: 0, sat: 0, sug: 0, salt: 0, fib: 0, nut: 0, known: 0, label: 0 }, g = {}, foods = new Map(), veg = new Map([...days].map(d => [d, 0])), meals = {}, heavy = {};
  for (const e of entries) {
    if (e.deleted || e.planned || !days.has(e.date)) continue;
    const x = food(e), u = num(e.grams, 0) / 100, kc = num(e.per100.kcal, 0) * u, id = dietKey(e);
    const o = foods.get(id) || { id, name: e.name, brand: e.brand || '', main: x.main, multi: Object.keys(x.g).length > 1, src: x.src, grams: 0, kcal: 0, f: 0, sat: 0, sug: 0, salt: 0, fib: 0, g: {}, heavy: x.heavy || [], days: new Set() };
    foods.set(id, o); o.grams += u * 100; o.kcal += kc; o.days.add(e.date); T.kcal += kc;
    const fat = num(e.per100.f, 0) * u; o.f += fat; T.f += fat;
    if (x.src) { T.known += kc; if (x.src !== 'est') T.label += kc; }
    for (const k of ['sat', 'sug', 'salt', 'fib']) if (x[k] != null) { o[k] += x[k] * u; T[k] += x[k] * u; }
    for (const k in x.g) { const v = x.g[k] * u; g[k] = (g[k] || 0) + v; o.g[k] = (o.g[k] || 0) + v; }
    for (const k in x.extra) { const v = x.extra[k] * u; g[k] = (g[k] || 0) + v; o.g[k] = (o.g[k] || 0) + v; }
    if (u * 100 >= 5) for (const k of x.heavy || []) (heavy[k] || (heavy[k] = new Set())).add(e.date);
    const vf = ((x.g.V || 0) + (x.g.F || 0)) * u, mk = e.date + e.meal; veg.set(e.date, veg.get(e.date) + vf); meals[mk] = (meals[mk] || 0) + vf;
  }
  for (const k in g) g[k] /= n;
  const byMeal = {};   // meal -> { n: times eaten, veg: times with 50 g or more of vegetables or fruit }
  for (const mk in meals) { const m = mk.slice(10), b = byMeal[m] || (byMeal[m] = { n: 0, veg: 0 }); b.n++; if (meals[mk] >= 50) b.veg++; }
  return { days: n, kcal: T.kcal / n, f: T.f / n, sat: T.sat / n, sug: T.sug / n, salt: T.salt / n, fib: T.fib / n, g, known: T.kcal ? T.known / T.kcal : 0, label: T.kcal ? T.label / T.kcal : 0,
    foods: [...foods.values()].map(o => ({ ...o, days: o.days.size })), heavy: Object.fromEntries(Object.entries(heavy).map(([k, s]) => [k, s.size])), mealsDay: Object.keys(meals).length / n, vegDays: [...veg.values()].filter(v => v < 100).length, byMeal };
}
// Rules: what = 'g' (group grams, w: letter -> weight), 'nut' (sat, sug, salt, fib, f) as grams, 'pct' (a nutrient's share of energy),
// 'ratio' (w / of), 'days' (days a week with a group of dietHeavy), 'meals' (meals a day). per = 1 a day, 7 a week. min / max = the target; own = the threshold is the app's, the source gives no number.
const VF = { V: 1, F: 1 }, FISH = { O: 1, H: 1 }, RED = { R: 1, X: 1, q: -0.3 };
const RAW = 'Surowe mięso liczy się jako 70% wagi. Za surowe aplikacja uznaje każde, które nie ma w nazwie „pieczone”, „gotowane” itp.';
const DIET_MIN_DAYS = 5, WHOLE_G = { G: 1, W: 1 };
const avoid = (id, label, note, ideas) => ({ id, label, what: 'days', max: 1, near: 2, per: 7, own: true, unitName: 'dni', note, ideas });
// Fat rules: total and saturated, as a share of energy
const fatR = (max, note, o) => ({ id: 'fat', label: 'Tłuszcz', what: 'pct', nut: 'f', kcal: 9, max, note, ...o }), satR = (max, note, o) => ({ id: 'sat', label: 'Tłuszcze nasycone', what: 'pct', nut: 'sat', kcal: 9, max, note, ...o });
const DIETS = {
  talerz: { name: 'Talerz Zdrowego Żywienia', short: 'Talerz', by: 'NIZP PZH, zalecenia dla Polski z 2020 r.', about: 'Ogólne zalecenia dla zdrowych dorosłych. Zastąpiły piramidę żywienia.', url: 'https://ncez.pzh.gov.pl/abc-zywienia/talerz-zdrowego-zywienia/', rules: () => [
    { id: 'vf', label: 'Warzywa i owoce', what: 'g', w: VF, min: 400, per: 1 }, { id: 'veg', label: 'Warzywa wśród warzyw i owoców', what: 'ratio', w: { V: 1 }, of: VF, min: 50, note: 'Zalecenie: z przewagą warzyw.' },
    { id: 'grain', label: 'Produkty zbożowe', what: 'g', w: { G: 1, W: 1 }, min: 90, per: 1 }, { id: 'whole', label: 'Pełne ziarno wśród zbóż', what: 'ratio', w: { W: 1 }, of: { G: 1, W: 1 }, min: 50, own: true, note: 'Zalecenie: najlepiej pełnoziarniste, bez liczby.' },
    { id: 'fish', label: 'Ryby', what: 'g', w: FISH, min: 200, per: 7, note: '2 porcje po 100–150 g w tygodniu.' }, { id: 'oily', label: 'W tym tłuste ryby morskie', what: 'g', w: { O: 1 }, min: 100, per: 7, note: 'Przynajmniej 1 porcja w tygodniu.' },
    { id: 'red', label: 'Czerwone mięso i wędliny', what: 'g', w: RED, max: 500, per: 7, note: 'Zalecenie: najwyżej 350–500 g w tygodniu, po obróbce. ' + RAW }, { id: 'nuts', label: 'Orzechy i pestki', what: 'g', w: { N: 1 }, min: 30, per: 1 },
    { id: 'eggs', label: 'Jajka', what: 'g', w: { E: 1 }, max: 7, per: 7, unit: 55, unitName: 'szt.', note: 'Liczone po 55 g, razem z jajkami w potrawach.' },
    fatR(35, 'Talerz zaleca niewielką ilość tłuszczu roślinnego, bez liczby. Próg jest z ogólnych zaleceń dla zdrowych: 20–35% energii (pacjent.gov.pl).', { own: true })] },
  who: { name: 'Zalecenia WHO', short: 'WHO', by: 'Światowa Organizacja Zdrowia, styczeń 2026', about: 'Zdrowa dieta dla dorosłych: głównie cukier, sól i tłuszcze.', url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet', rules: () => [
    { id: 'vf', label: 'Warzywa i owoce', what: 'g', w: VF, min: 400, per: 1 }, { id: 'fib', label: 'Błonnik', what: 'nut', nut: 'fib', min: 25, per: 1 }, { id: 'fat', label: 'Tłuszcz', what: 'pct', nut: 'f', kcal: 9, max: 30 },
    { id: 'sat', label: 'Tłuszcze nasycone', what: 'pct', nut: 'sat', kcal: 9, max: 10 }, { id: 'sug', label: 'Cukry wolne', what: 'pct', nut: 'sug', kcal: 4, max: 10, note: 'Cukier dodany oraz z miodu, syropów i soków. Cukier z owoców, warzyw i samego mleka się nie liczy.' },
    { id: 'salt', label: 'Sól', what: 'nut', nut: 'salt', max: 5, per: 1, low: true }] },
  // servings of the NHLBI table for 1600, 2000 and 2600 kcal, whichever is nearest; its household measures in grams are the app's
  dash: { name: 'DASH', short: 'DASH', by: 'NHLBI (USA); na niej opierają się plany Diety NFZ', about: 'Dieta przy nadciśnieniu i dla serca: dużo warzyw, owoców i nabiału, mało soli.', url: 'https://www.nhlbi.nih.gov/health/dash/following-dash', rules: kcal => {
    const i = kcal < 1800 ? 0 : kcal < 2300 ? 1 : 2, t = a => a[i], por = 'porcji';
    return [{ id: 'veg', label: 'Warzywa', what: 'g', w: { V: 1 }, min: t([3, 4, 5]), per: 1, unit: 80, unitName: por, note: 'Porcja: ok. 80 g.' }, { id: 'fruit', label: 'Owoce', what: 'g', w: { F: 1, J: 0.67 }, min: t([4, 4, 5]), per: 1, unit: 80, unitName: por, note: 'Porcja: ok. 80 g albo pół szklanki soku.' },
      { id: 'grain', label: 'Produkty zbożowe', what: 'g', w: { G: 1, W: 1 }, min: t([6, 6, 10]), per: 1, unit: 30, unitName: por, note: 'Porcja: kromka chleba albo ok. 30 g suchego produktu.' },
      { id: 'dairy', label: 'Nabiał', what: 'g', w: { M: 1, m: 2, K: 5.6 }, min: t([2, 2, 3]), per: 1, unit: 240, unitName: por, note: 'Porcja: szklanka mleka lub jogurtu albo ok. 43 g żółtego sera. Zalecany chudy. Twaróg (80 g) według polskiej wersji.' },
      { id: 'meat', label: 'Mięso, ryby i jajka', what: 'g', w: { D: 1, R: 1, X: 1, O: 1, H: 1, r: -0.3, E: 0.5 }, max: t([4, 6, 6]), per: 1, unit: 28, unitName: por, note: 'Porcja jest mała: ok. 28 g po obróbce (40 g surowego) albo 1 jajko. ' + RAW },
      { id: 'nuts', label: 'Orzechy, pestki i strączki', what: 'g', w: { N: 1, L: 0.48, s: 1.9, p: 0.34 }, min: t([3, 4, 7]), per: 7, unit: 43, unitName: por, note: 'Porcja: ok. 43 g orzechów, 2 łyżki pestek (ok. 15 g) albo ok. 90 g ugotowanych strączków.' },
      { id: 'fats', label: 'Dodane tłuszcze', what: 'g', w: { T: 1, Z: 1, B: 0.6 }, max: t([2, 3, 3]), per: 1, unit: 4.5, unitName: por, note: 'Porcja: łyżeczka oleju.' },
      fatR(27, 'Cel z badań nad DASH: 27% energii.'), satR(6, 'Cel z badań nad DASH: 6% energii. To ostry próg.'),
      { id: 'sweet', label: 'Słodycze i cukier', what: 'nut', nut: 'sug', max: t([3, 5, 14]), per: 7, unit: 12.5, unitName: por, note: 'Porcja: ok. 12,5 g cukru dodanego, czyli łyżka.' },
      { id: 'salt', label: 'Sól', what: 'nut', nut: 'salt', max: 5.8, per: 1, low: true, note: '2300 mg sodu. Jeszcze lepiej działa 1500 mg, czyli 3,8 g soli.' }];
  } },
  med: { name: 'Śródziemnomorska', short: 'Śródziemn.', by: 'NCEZ, zalecenia z 2024 r.', about: 'Warzywa, strączki, ryby, orzechy i oliwa, mało mięsa.', url: 'https://ncez.pzh.gov.pl/wp-content/uploads/2024/08/zalecenia_dietetycy_dieta-srodziemnomorska.pdf', rules: () => [
    { id: 'vf', label: 'Warzywa i owoce', what: 'g', w: VF, min: 400, per: 1 }, { id: 'veg', label: 'Warzywa wśród warzyw i owoców', what: 'ratio', w: { V: 1 }, of: VF, min: 75, note: 'Zalecenie: ¾ warzywa, ¼ owoce.' },
    { id: 'whole', label: 'Pełne ziarno wśród zbóż', what: 'ratio', w: { W: 1 }, of: { G: 1, W: 1 }, min: 50, own: true, note: 'Zalecenie: wybieraj pełnoziarniste, bez liczby.' },
    { id: 'leg', label: 'Strączki', what: 'g', w: { L: 1 }, min: 3, per: 7, unit: 90, unitName: 'porcji', note: 'Porcja: ok. 90 g ugotowanych (przyjęte przez aplikację).' }, { id: 'oily', label: 'Tłuste ryby', what: 'g', w: { O: 1 }, min: 2, per: 7, unit: 100, unitName: 'porcji', note: 'Porcja: 100 g.' },
    { id: 'lean', label: 'Chude ryby', what: 'g', w: { H: 1 }, min: 1, per: 7, unit: 100, unitName: 'porcji', note: 'Porcja: 100 g.' }, { id: 'nuts', label: 'Orzechy i pestki', what: 'g', w: { N: 1 }, min: 3, per: 7, unit: 30, unitName: 'porcji', note: 'Porcja: 30 g.' },
    { id: 'dairy', label: 'Mleko, jogurt, twaróg', what: 'g', w: { M: 1, m: 0.9, K: 5 }, min: 2, per: 1, unit: 150, unitName: 'porcji', note: 'Porcja: kubek jogurtu (150 g), ok. 80 g twarogu albo 30 g sera.' },
    { id: 'olive', label: 'Oliwa wśród dodanych tłuszczów', what: 'ratio', w: { Z: 1 }, of: { Z: 1, T: 1, B: 1 }, min: 50, own: true, note: 'Zalecenie: przede wszystkim oliwa, bez liczby.' },
    satR(10, 'Zalecenie: ograniczaj tłuste mięso, pełnotłusty nabiał i masło, bez liczby. Próg jest z zaleceń WHO. Tłuszczu ogółem źródło nie ogranicza, bo większość to oliwa, orzechy i ryby.', { own: true }),
    { id: 'red', label: 'Czerwone mięso i wędliny', what: 'g', w: RED, max: 350, per: 7, own: true, note: 'Zalecenie: „tak mało, jak to możliwe”. Próg to dolna granica z Talerza. ' + RAW }, { id: 'salt', label: 'Sól', what: 'nut', nut: 'salt', max: 5, per: 1, low: true }] },
  nadc: { name: 'Nadciśnienie tętnicze', short: 'Nadciśnienie', by: 'NCEZ, e-book z 2023 r.', about: 'Polska wersja DASH dla osób z nadciśnieniem albo wysokim prawidłowym ciśnieniem. Porcje są dla 2000 kcal, bo tylko takie podaje źródło.', warn: true, url: 'https://ncez.pzh.gov.pl/wp-content/uploads/2023/12/E-book-Zalecenia-zywieniowe-w-nadcisnieniu-tetniczym.pdf', rules: () => [
    { id: 'salt', label: 'Sól', what: 'nut', nut: 'salt', max: 5, per: 1, low: true, note: 'Najważniejsza zasada przy nadciśnieniu.' },
    { id: 'veg', label: 'Warzywa', what: 'g', w: { V: 1 }, min: 4, per: 1, unit: 80, unitName: 'porcji', note: 'Zalecenie: 4–5 porcji. Porcja: pół szklanki gotowanych, ok. 80 g.' }, { id: 'fruit', label: 'Owoce', what: 'g', w: { F: 1, J: 0.45 }, min: 4, per: 1, unit: 80, unitName: 'porcji', note: 'Zalecenie: 4–5 porcji. Porcja: średni owoc, pół szklanki drobnych (ok. 80 g) albo niepełna szklanka soku.' },
    { id: 'grain', label: 'Produkty zbożowe', what: 'g', w: WHOLE_G, min: 7, per: 1, unit: 30, unitName: 'porcji', note: 'Zalecenie: 7–8 porcji. Porcja: kromka chleba albo ok. 30 g suchego produktu.' }, { id: 'whole', label: 'Pełne ziarno wśród zbóż', what: 'ratio', w: { W: 1 }, of: WHOLE_G, min: 50, own: true, note: 'Zalecenie: zamieniaj oczyszczone na pełnoziarniste, bez liczby.' },
    { id: 'dairy', label: 'Mleko, jogurt, twaróg', what: 'g', w: { M: 1, m: 2 }, min: 2, per: 1, unit: 240, unitName: 'porcji', note: 'Zalecenie: 2–3 porcje, niskotłuszczowe. Porcja: szklanka mleka, jogurtu lub skyru (240 g) albo 2 grube plastry twarogu (ok. 80 g).' },
    { id: 'nuts', label: 'Orzechy, pestki i strączki', what: 'g', w: { N: 1, L: 0.48, s: 1.9, p: 0.34 }, min: 4, per: 7, unit: 43, unitName: 'porcji', note: 'Zalecenie: 4–5 porcji na tydzień. Porcja: ok. 43 g orzechów, 2 łyżki pestek (ok. 15 g) albo ok. 90 g ugotowanych strączków.' },
    { id: 'fish', label: 'Ryby', what: 'g', w: FISH, min: 200, per: 7, note: 'Zalecenie: przynajmniej 2 porcje tygodniowo, najlepiej tłuste morskie (po ok. 100 g).' },
    { id: 'meat', label: 'Mięso i ryby', what: 'g', w: { D: 1, R: 1, X: 1, O: 1, H: 1, r: -0.3 }, max: 2, per: 1, unit: 90, unitName: 'porcji', note: 'Najwyżej 2 porcje po ok. 90 g, chude. ' + RAW }, { id: 'red', label: 'Czerwone mięso i wędliny', what: 'g', w: RED, max: 350, per: 7, own: true, note: 'Zalecenie: ograniczaj, bez liczby. Próg to dolna granica z Talerza. ' + RAW },
    { id: 'fats', label: 'Dodane tłuszcze', what: 'g', w: { T: 1, Z: 1, B: 1 }, max: 3, per: 1, unit: 10, unitName: 'porcji', note: 'Zalecenie: 2–3 porcje, roślinne. Porcja: łyżka oleju (10 g).' },
    satR(10, 'Zalecenie: wybieraj tłuszcze roślinne zamiast nasyconych, bez liczby. Próg jest z zaleceń WHO, a w badaniach nad DASH było to 6%.', { own: true })] },
  lipid: { name: 'Zaburzenia lipidowe', short: 'Cholesterol', by: 'NCEZ, e-book z 2023 r.; udział tłuszczu: opis diet szpitalnych, gov.pl, 2023', about: 'Przy podwyższonym cholesterolu lub trójglicerydach: mniej tłuszczów nasyconych i cukru, więcej błonnika i tłustych ryb.', warn: true, url: 'https://ncez.pzh.gov.pl/wp-content/uploads/2023/12/Dieta-w-zaburzeniach-lipidowych.pdf', rules: () => [
    satR(7, 'E-book: ograniczaj, bez liczby. Próg 7% energii jest z diety szpitalnej dla osób z hiperlipidemią lub miażdżycą (gov.pl, 2023).'), fatR(30, 'Zalecenie: 20–30% energii (ta sama dieta szpitalna). Ważniejszy jest rodzaj tłuszczu niż ilość.'), { id: 'fib', label: 'Błonnik', what: 'nut', nut: 'fib', min: 25, per: 1, note: 'Zalecenie: 25–40 g dziennie.' },
    { id: 'sug', label: 'Cukry wolne', what: 'pct', nut: 'sug', kcal: 4, max: 10, note: 'Zalecenie: najwyżej 6–10% energii.' }, { id: 'oily', label: 'Tłuste ryby morskie', what: 'g', w: { O: 1 }, min: 2, per: 7, unit: 100, unitName: 'porcji', note: 'Zalecenie: 2 razy w tygodniu. Porcja: 100 g.' },
    { id: 'nuts', label: 'Orzechy i pestki', what: 'g', w: { N: 1 }, min: 30, per: 1, note: 'Zalecenie: mała garść dziennie (ok. 30 g), bez soli i cukru.' }, { id: 'fruit', label: 'Owoce', what: 'g', w: { F: 1 }, min: 2, per: 1, unit: 100, unitName: 'porcji', note: 'Zalecenie: 2–3 porcje. Porcja: ok. 100 g (przyjęte przez aplikację). Sok się nie liczy.' },
    { id: 'whole', label: 'Pełne ziarno wśród zbóż', what: 'ratio', w: { W: 1 }, of: WHOLE_G, min: 50, own: true, note: 'Zalecenie: wybieraj pełnoziarniste, bez liczby.' }, { id: 'leg', label: 'Strączki', what: 'g', w: { L: 1 }, min: 3, per: 7, unit: 90, unitName: 'porcji', own: true, note: 'Zalecenie: jak najczęściej. Próg 3 porcji (po ok. 90 g ugotowanych) jest z diety śródziemnomorskiej.' },
    { id: 'red', label: 'Czerwone mięso i wędliny', what: 'g', w: RED, max: 350, per: 7, own: true, note: 'Zalecenie: ograniczaj, zwłaszcza tłuste i przetworzone. Próg to dolna granica z Talerza. ' + RAW }, { id: 'salt', label: 'Sól', what: 'nut', nut: 'salt', max: 5, per: 1, low: true },
    { id: 'alc', label: 'Alkohol', what: 'g', w: { A: 1 }, max: 0, per: 7, note: 'Zalecenie: w ogóle, szczególnie przy wysokich trójglicerydach.' }] },
  lekko: { name: 'Lekkostrawna', short: 'Lekkostrawna', by: 'Diety NFZ, 2025; udział tłuszczu: opis diet szpitalnych, gov.pl, 2023', about: 'Głównie przy chorobach żołądka i jelit oraz po operacjach. To nie jest dieta odchudzająca. Aplikacja sprawdza, jak często jesz produkty z listy niezalecanych.', warn: true, url: 'https://diety.nfz.gov.pl/images/ebooki/dieta-lekkostrawna.pdf', rules: () => [
    fatR(30, 'Zalecenie: 20–30% energii (dieta łatwostrawna w szpitalach). W odmianie z ograniczeniem tłuszczu, zalecanej przez lekarza, 15–25%.'),
    satR(10, 'Zalecenie: jak najmniej, nie więcej niż 10% energii. W odmianie z ograniczeniem tłuszczu najwyżej 7%.'),
    avoid('fry', 'Smażone, panierowane, fast food', '', 'dania gotowane, duszone bez obsmażania albo pieczone w folii'), avoid('meat', 'Tłuste i wędzone mięso, wędliny, ryby', 'Bez chudych wędlin.', 'kurczak, indyk, schab albo gotowana szynka'),
    avoid('whole', 'Pełne ziarno i grube kasze', 'Tu odwrotnie niż w innych dietach: lepsze są jasne produkty.', 'jasne pieczywo, biały ryż, kasza jaglana, manna albo kuskus'), avoid('leg', 'Strączki', 'Tofu i napój sojowy są w porządku.', 'tofu naturalne'), avoid('nuts', 'Orzechy i pestki', '', ''),
    avoid('veg', 'Ciężkostrawne warzywa', 'Cebula, czosnek, por, kapusta, kalafior, brukselka, rzodkiewka, grzyby, papryka, surowy ogórek, warzywa konserwowe.', 'marchew, cukinia, dynia, burak, szpinak albo pomidor bez skórki'),
    avoid('fruit', 'Cytrusy, owoce pestkowe i suszone', 'Także winogrona, porzeczki, maliny i truskawki.', 'banan, brzoskwinia, borówki albo pieczone jabłko'), avoid('cheese', 'Sery i tłusty lub słodzony nabiał', '', 'chudy twaróg, jogurt naturalny do 2% albo mozzarella light'),
    avoid('sweet', 'Słodycze i słone przekąski', 'Biszkopty, kisiel, budyń, miód i gorzka czekolada są w porządku.', 'kisiel, budyń bez cukru albo biszkopty'), avoid('drink', 'Kawa, alkohol, soki, słodkie napoje', '', 'niegazowana woda, słaba herbata, kompot albo kawa zbożowa'),
    { id: 'meals', label: 'Posiłki', what: 'meals', min: 5, per: 1, unitName: 'posiłków', note: 'Zalecenie: 5–6 mniejszych posiłków.' }, { id: 'fib', label: 'Błonnik', what: 'nut', nut: 'fib', min: 25, per: 1, note: 'Tyle samo co u zdrowych (20 g po 65. roku życia), ale z delikatnych warzyw, dojrzałych owoców i jasnych zbóż.' }] }
};
// The day's fibre, saturated fat, free sugars and salt against the chosen diet's limits (WHO's where it has none) -> [{ id, label, val, target, isMin, state }].
// Limits given as a share of energy are turned into grams with the day's kcal goal, or with what was eaten when there is no goal.
function dayNutrients(st, id, kcalGoal) {
  const pick = DIETS[id].rules(kcalGoal || st.kcal), who = DIETS.who.rules();
  return [['fib', 'Błonnik'], ['sat', 'Tłuszcze nasycone'], ['sug', 'Cukry wolne'], ['salt', 'Sól']].map(([nut, label]) => {
    const own = pick.find(r => r.nut === nut && !r.unit), r = own || who.find(x => x.nut === nut), isMin = r.min != null, lim = isMin ? r.min : r.max;
    const target = r.what === 'pct' ? (kcalGoal || st.kcal) * lim / 100 / r.kcal : lim, val = st[nut];
    return { id: nut, label, val, target, isMin, who: !own, state: isMin ? (val >= target * 0.995 ? 'ok' : 'under') : val <= target * 1.005 ? 'ok' : 'over' };
  });
}
const dietW = (g, w) => Object.keys(w).reduce((t, k) => t + (g[k] || 0) * w[k], 0);
// How a diet's rules are kept -> [{ ...rule, val, target, state: 'ok' | 'near' | 'bad' | null (cannot tell), gap, top: [{ food, v, share }] }]
// near: up to r.near, else within 30% below a minimum or 20% above a maximum. With under 70% of the kcal recognised a rule is judged only when the
// unrecognised part cannot change it: a minimum already reached, a maximum already passed.
function evalDiet(id, st) {
  return DIETS[id].rules(st.kcal).map(r => {
    const per = r.per || 1, unit = r.unit || 1, raw = o => r.what === 'days' ? (o.heavy.includes(r.id) ? o.days : 0) : r.what === 'meals' ? 0 : r.what === 'nut' || r.what === 'pct' ? o[r.nut] : dietW(o.g, r.w);
    let val = r.what === 'days' ? (st.heavy[r.id] || 0) / st.days * 7 : r.what === 'meals' ? st.mealsDay : r.what === 'ratio' ? (dietW(st.g, r.of) > 0 ? raw(st) / dietW(st.g, r.of) * 100 : null) : r.what === 'pct' ? (st.kcal ? raw(st) * r.kcal / st.kcal * 100 : null) : raw(st) * per / unit;
    const isMin = r.min != null, target = isMin ? r.min : r.max; let state = null;
    if (val != null) {
      state = isMin ? (val >= target * 0.995 ? 'ok' : val >= target * 0.7 ? 'near' : 'bad') : (val <= target * 1.005 ? 'ok' : val <= (r.near || target * 1.2) ? 'near' : 'bad');
      if (st.known < 0.7 && r.what !== 'meals' && !(r.what === 'pct' && r.nut === 'f') && (r.what === 'ratio' || (isMin ? state !== 'ok' : state === 'ok'))) state = null;
    }
    const tot = st.foods.reduce((t, f) => t + raw(f), 0);
    const top = st.foods.map(f => ({ food: f, v: raw(f) / st.days * per / (r.what === 'pct' ? 1 : unit), share: tot ? raw(f) / tot : 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    return { ...r, isMin, val, target, state, gap: val == null ? 0 : isMin ? 1 - val / target : target ? val / target - 1 : val / 500, top };
  });
}

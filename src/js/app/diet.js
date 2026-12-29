/* ---------- Analizy → Dieta: the diary against a chosen dietary pattern (pure/diet.js) ---------- */
const dietPick = () => DIETS[prefGet('diet')] ? prefGet('diet') : 'talerz';
// The database's row of a product: by its code, else (an entry known only by name, e.g. imported) a product with the same words and similar kcal
let dietNames = null;
const dietWords = s => [...new Set(fold(s).replace(/\b\d+( \d+)? ?(g|kg|ml|l|szt)\b/g, ' ').split(' ').filter(Boolean))].sort().join(' ');
function dietRow(e) {
  if (!DB.ready || DB.I.g < 0) return null;
  let i = e.code ? DB.byCode.get(String(e.code)) : undefined; const guess = i === undefined;
  if (i === undefined && !e.code && !e.customId) {
    if (!dietNames) {
      dietNames = new Map();
      const add = (k, j) => { const a = dietNames.get(k); if (a) a.push(j); else dietNames.set(k, [j]); };
      DB.rows.forEach((r, j) => { const a = dietWords(r[DB.I.name]), b = dietWords(r[DB.I.name] + ' ' + (r[DB.I.brand] || '')); add(a, j); if (b !== a) add(b, j); });
    }
    const kc = num(e.per100.kcal, 0), near = j => Math.abs(DB.rows[j][DB.I.kcal] - kc) <= Math.max(8, kc * 0.1);
    i = (dietNames.get(dietWords(e.name)) || []).find(near);
    if (i === undefined && e.brand) i = (dietNames.get(dietWords(e.name + ' ' + e.brand)) || []).find(near);
  }
  if (i === undefined) return null;
  const r = DB.rows[i], I = DB.I;
  return { g: r[I.g] || '', sat: r[I.sat], sug: r[I.sug], salt: r[I.salt], fib: r[I.fib], guess };
}
function dietFoods() {   // -> { own: the user's corrections, food: entry -> its groups and nutrients }
  const own = new Map((state.foodGroups || []).filter(g => !g.deleted && dietGroupKeyOk(g.group)).map(g => [g.id.slice(2), g.group])), cache = new Map();
  const food = e => { const k = dietKey(e) + '|' + e.per100.kcal + '|' + e.per100.f + '|' + e.per100.c; let x = cache.get(k); if (!x) cache.set(k, x = dietFood(e, dietRow(e), own.get(dietKey(e)))); return x; };
  return { own, food };
}
function dietData(rg) {
  const { own, food } = dietFoods();
  const im = intakeByDay(), days = new Set();
  for (let k = rg.from; k <= rg.to; k = addDays(k, 1)) { const x = im.get(k); if (x && x.n > 0 && x.kcal > 0 && dayDone(k)) days.add(k); }
  return { st: dietStats(state.entries, days, food), own };
}
const DIET_STATE = { ok: ['ok', 'spełnione'], near: ['near', 'blisko'], bad: ['bad', 'do poprawy'], none: ['none', 'za mało danych'] };
const dietNum = v => fmt(v, v < 10 && Math.abs(v - Math.round(v)) >= 0.05 ? 1 : 0);
function dietVal(r, v) {
  if (v == null) return '–';
  if (r.what === 'pct') return fmt(v, v < 20 && Math.abs(v - Math.round(v)) >= 0.05 ? 1 : 0) + '%';
  if (r.what === 'ratio') return fmt(v) + '%';
  return r.unitName || r.what === 'nut' ? dietNum(v) : fmt(v >= 100 ? Math.round(v / 10) * 10 : v);
}
const dietUnit = r => (r.what === 'pct' ? ' energii' : r.what === 'ratio' ? '' : ' ' + (r.unitName || 'g') + (r.what === 'days' ? ' w tygodniu' : r.per === 7 ? ' na tydzień' : ' dziennie'));
const dietTarget = r => r.max === 0 ? 'wcale' : r.what === 'days' ? 'maks. ' + r.max + ' dzień w tygodniu' : (r.isMin ? 'min. ' : 'maks. ') + dietVal(r, r.target) + dietUnit(r);
// What would change the most: up to three of the rules not kept, the furthest first, in the words of the user's own products
function dietHints(rules, st) {
  const name = f => '<b>' + esc(f.name) + '</b>', list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' i ' + a[a.length - 1] : a[0] || '';
  const most = (w, n = 2) => st.foods.map(f => [f, dietW(f.g, w)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => name(x[0]));
  const IDEA = { fish: 'np. łosoś, śledź, makrela albo dorsz', oily: 'np. łosoś, śledź, makrela albo sardynki', lean: 'np. dorsz, mintaj albo morszczuk', nuts: 'garść to ok. 30 g', leg: 'np. ciecierzyca, soczewica albo fasola', fib: 'najwięcej mają strączki, pełne ziarno, warzywa i owoce',
    dairy: 'np. jogurt, kefir albo twaróg', fruit: 'np. jabłko, banan albo garść borówek', veg: 'najłatwiej dołożyć porcję do obiadu i kolacji', grain: 'np. pieczywo razowe, kasza albo płatki owsiane' };
  const open = rules.filter(r => r.state === 'bad' || r.state === 'near').sort((a, b) => (a.state === 'bad' ? 0 : 1) - (b.state === 'bad' ? 0 : 1) || b.gap - a.gap);
  const has = id => open.some(r => r.id === id), out = [];
  for (const r of open) {
    if (out.length === 3) break;
    if ((r.id === 'oily' && has('fish')) || (r.id === 'veg' && r.what === 'ratio' && has('vf'))) continue;   // the same advice twice
    let t = '';
    if (r.what === 'days') t = 'Pojawia się w ' + st.heavy[r.id] + ' z ' + st.days + ' dni. Najczęściej: ' + list(r.top.slice(0, 3).map(x => name(x.food))) + '.' + (r.ideas ? ' Zamiast tego: ' + r.ideas + '.' : '');
    else if (r.what === 'meals') t = 'Jesz średnio ' + dietNum(r.val) + ' razy dziennie. Lepiej częściej, ale mniejsze porcje.';
    else if (r.id === 'whole') { const a = most({ G: 1 }); t = 'Zamień część zbóż na pełnoziarniste. Teraz najwięcej jest z: ' + list(a) + '.'; }
    else if (r.id === 'olive') t = 'Zastąp część tłuszczu oliwą. Teraz najwięcej jest z: ' + list(most({ T: 1, B: 1 })) + '.';
    else if (r.id === 'veg' && r.what === 'ratio') t = 'Zamień część owoców na warzywa. Najwięcej owoców: ' + list(most({ F: 1 })) + '.';
    else if (r.isMin) {
      t = 'Brakuje ok. ' + dietVal(r, r.target - r.val) + dietUnit(r) + '.';
      if (r.id === 'vf') {
        const m = MEALS.filter(x => st.byMeal[x] && st.byMeal[x].n >= 3 && x !== 'drugie' && x !== 'podwieczorek').sort((a, b) => st.byMeal[a].veg / st.byMeal[a].n - st.byMeal[b].veg / st.byMeal[b].n)[0];
        if (st.vegDays) t += ' W ' + st.vegDays + ' z ' + st.days + ' dni było ich mniej niż 100 g.';
        if (m && st.byMeal[m].veg < st.byMeal[m].n * 0.8) t += ' Najrzadziej są tu: ' + MEAL_LABELS[m] + ' (' + st.byMeal[m].veg + ' z ' + st.byMeal[m].n + ').';
      }
      const eaten = r.top.slice(0, 3).filter(x => x.share > 0.05).map(x => name(x.food));
      if (eaten.length && r.id !== 'fib') t += ' Już jadasz: ' + list(eaten) + '.'; else if (IDEA[r.id]) t += ' ' + IDEA[r.id][0].toUpperCase() + IDEA[r.id].slice(1) + '.';
    } else t = (r.max === 0 ? 'Źródło zaleca nie pić wcale. ' : 'Za dużo o ' + (r.what === 'pct' ? dietNum(r.val - r.target) + ' pkt proc' : dietVal(r, r.val - r.target) + dietUnit(r)) + '. ') + 'Najwięcej wnoszą: ' + list(r.top.slice(0, 3).map(x => name(x.food) + ' (' + fmt(x.share * 100) + '%)')) + '.';
    out.push({ r, t });
  }
  return out;
}
const dietSelect = (f, own) => '<select class="diet-sel" data-diet-food="' + esc(f.id) + '" aria-label="Grupa produktu ' + esc(f.name) + '">' + (f.main && !own.has(f.id) ? '<option value="" selected>' + (f.multi ? 'Danie: kilka grup' : esc(FOOD_GROUPS[f.main])) + '</option>' : f.main ? '<option value="">Rozpoznaj sam</option>' : '<option value="" selected>Wybierz grupę</option>') +
  Object.entries(FOOD_GROUPS).map(([k, l]) => '<option value="' + k + '"' + (own.get(f.id) === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
function dietRuleHTML(r, st, own) {
  const s = DIET_STATE[r.state || 'none'], open = ui.dietOpen === r.id, full = r.isMin ? r.target : r.what === 'days' ? 7 : Math.max(r.target / 0.7, r.val || 0) || 1, w = r.val == null ? 0 : Math.min(100, r.val / full * 100), mark = r.target / full * 100;   // a maximum: the bar runs on past its mark
  let h = '<div class="diet-r ' + s[0] + '"><button type="button" data-action="diet-rule" data-id="' + r.id + '" aria-expanded="' + open + '"><span class="dr-h"><b>' + esc(r.label) + '</b><span class="dr-s">' + s[1] + '</span></span>' +
    '<span class="dr-v num"><b>' + (r.low ? 'ok. ' : '') + dietVal(r, r.val) + '</b><span class="muted">' + dietTarget(r) + (r.own ? '*' : '') + '</span></span><i class="dr-bar"><s style="width:' + w.toFixed(1) + '%"></s>' + (r.isMin || r.max === 0 ? '' : '<u style="left:' + mark.toFixed(1) + '%"></u>') + '</i></button>';
  if (open) {
    const u = r.what === 'pct' || r.what === 'nut' ? 'g' : r.what === 'ratio' ? 'g' : r.unitName || 'g', top = r.top.slice(0, 6);
    h += '<div class="dr-more">' + (r.note ? '<div class="muted small">' + esc(r.note) + '</div>' : '') + (r.own ? '<div class="muted small">* Źródło nie podaje liczby, więc próg wybrała aplikacja.</div>' : '') +
      (r.low ? '<div class="muted small">To sól z produktów. Tej dosypanej w kuchni nie ma w dzienniku, więc naprawdę jest jej więcej.</div>' : '') +
      (r.state ? '' : '<div class="muted small">Za mało rozpoznanych produktów, żeby to ocenić. Przypisz grupy na dole strony.</div>') +
      (top.length ? '<div class="muted small">Najwięcej z produktów. Jeśli grupa jest zła, zmień ją:</div>' + top.map(x => '<div class="dr-f"><span>' + esc(x.food.name) + (x.food.brand ? ' <span class="muted small">' + esc(x.food.brand) + '</span>' : '') + '<small class="muted num">' + (x.v < 0.05 ? '<0,1' : dietNum(x.v)) + ' ' + u + (r.per === 7 ? '/tydz.' : '/dzień') + (r.what === 'days' ? '' : ' · ' + fmt(x.share * 100) + '%') + '</small></span>' + dietSelect(x.food, own) + '</div>').join('')
        : r.what === 'meals' ? '' : '<div class="muted small">Nie ma takich produktów w tym okresie.</div>') + '</div>';
  }
  return h + '</div>';
}
function renderDietTab(rg) {
  const id = dietPick(), D = DIETS[id], el = $('an-dieta');
  let h = '<div class="diet-pick" role="group" aria-label="Dieta">' + Object.entries(DIETS).map(([k, d]) => '<button type="button" data-action="diet-pick" data-k="' + k + '" aria-pressed="' + (k === id) + '">' + esc(d.short) + '</button>').join('') + '</div>' +
    '<div class="macro-chart"><div class="mc-head"><b>' + esc(D.name) + '</b></div><div class="muted small">' + esc(D.about) + ' <a href="' + D.url + '" target="_blank" rel="noopener">Źródło: ' + esc(D.by) + '</a></div>' + (D.warn ? '<div class="small diet-warn">Przy chorobie cele ustala lekarz lub dietetyk. Tu zobaczysz tylko, jak dziennik ma się do ogólnych zaleceń.</div>' : '') + '</div>';
  if (!DB.ready && !DB.error) { el.innerHTML = h + '<div class="empty">Wczytuję bazę produktów…</div>'; return; }
  const { st, own } = dietData(rg);
  if (!st || st.days < DIET_MIN_DAYS) { el.innerHTML = h + '<div class="empty">Potrzeba co najmniej ' + DIET_MIN_DAYS + ' pełnych dni z wpisami w wybranym okresie' + (st ? ' (teraz: ' + st.days + ')' : '') + '. Bez tego zalecenia tygodniowe nic nie mówią.</div>'; return; }
  const rules = evalDiet(id, st), known = rules.filter(r => r.state), n = s => rules.filter(r => r.state === s).length, hints = dietHints(rules, st);
  h += '<div class="diet-sum"><div class="ds-n num"><b>' + n('ok') + '</b><span>z ' + known.length + ' zasad spełnionych</span></div><div class="ds-dots" aria-hidden="true">' + rules.map(r => '<i class="' + (r.state || 'none') + '"></i>').join('') + '</div>' +
    '<div class="muted small">Średnio z ' + st.days + ' ' + (st.days === 1 ? 'dnia' : 'dni') + ' z pełnym zapisem.' + (n('near') ? ' Blisko celu: ' + n('near') + '.' : '') + (rules.length > known.length ? ' Bez oceny: ' + (rules.length - known.length) + '.' : '') + (id === 'dash' && !blind() ? ' Porcje dla ' + (st.kcal < 1800 ? '1600' : st.kcal < 2300 ? '2000' : '2600') + ' kcal, bo jesz średnio ok. ' + fmt(Math.round(st.kcal / 50) * 50) + '.' : '') + '</div></div>';
  if (hints.length) h += '<div class="macro-chart"><div class="mc-head"><b>Co da najwięcej</b></div><ol class="diet-hints">' + hints.map(x => '<li class="' + x.r.state + '"><b>' + esc(x.r.label) + '</b><span>' + x.t + '</span></li>').join('') + '</ol></div>';
  else if (known.length) h += '<div class="diet-good">Wszystkie zasady, które da się ocenić, są spełnione.</div>';
  h += '<div class="macro-chart"><div class="mc-head"><b>Zasady</b><span class="muted small">dotknij, żeby zobaczyć produkty</span></div><div class="diet-rs">' + rules.map(r => dietRuleHTML(r, st, own)).join('') + '</div>' + (rules.some(r => r.own) ? '<div class="muted small">* Próg aplikacji: źródło mówi ogólnie, bez liczby.</div>' : '') + '</div>';
  const un = st.foods.filter(f => !f.main).sort((a, b) => b.kcal - a.kcal), mine = st.foods.filter(f => own.has(f.id));
  if (un.length) h += '<div class="macro-chart"><div class="mc-head"><b>Nierozpoznane produkty</b><span class="muted small">' + fmt((1 - st.known) * 100, 1 - st.known < 0.1 ? 1 : 0) + '% kalorii</span></div><div class="muted small">Wybierz grupę, a zaczną się liczyć.</div>' + un.slice(0, 8).map(f => '<div class="dr-f"><span>' + esc(f.name) + (f.brand ? ' <span class="muted small">' + esc(f.brand) + '</span>' : '') + '</span>' + dietSelect(f, own) + '</div>').join('') + (un.length > 8 ? '<div class="muted small">…i ' + (un.length - 8) + ' mniejszych.</div>' : '') + '</div>';
  if (mine.length) h += '<div class="macro-chart"><div class="mc-head"><b>Twoje poprawki</b></div>' + mine.map(f => '<div class="dr-f"><span>' + esc(f.name) + '</span>' + dietSelect(f, own) + '</div>').join('') + '</div>';
  h += '<div class="muted small">Skąd dane: grupy produktów z bazy i z nazw, w daniach typowe proporcje. Sól, cukier, tłuszcze nasycone i błonnik dla ' + fmt(st.label * 100) + '% kalorii z etykiet lub tabel typowych wartości, reszta to szacunek z grupy. To orientacja, nie porada lekarska.</div>';
  el.innerHTML = h;
}
// The day summary's table of fibre, saturated fat, free sugars and salt ('' for a day without entries)
function dayNutrientsHTML(k, kcalGoal) {
  const es = liveEntries(state, k).filter(e => !e.planned); if (!es.length) return '';
  const head = '<div class="dd-sec"><h3>Błonnik, cukry, sól</h3>';
  if (!DB.ready && !DB.error) return head + '<div class="muted small">Wczytuję bazę produktów…</div></div>';
  const st = dietStats(es, new Set([k]), dietFoods().food); if (!st || !(st.kcal > 0)) return '';
  const id = dietPick(), rows = dayNutrients(st, id, kcalGoal), g1 = v => fmt(v, v < 10 ? 1 : 0) + ' g', top = n => st.foods.filter(f => f[n] > 0).sort((a, b) => b[n] - a[n])[0];
  return head + '<table class="dd-mac dd-nut"><thead><tr><th></th><th>Zjedzone</th><th>Zalecane</th></tr></thead><tbody>' + rows.map(r => { const t = top(r.id);
    return '<tr><td>' + r.label + (t ? '<small>najwięcej: ' + esc(t.name) + '</small>' : '') + '</td><td class="' + r.state + '">ok. ' + g1(r.val) + '</td><td>' + (r.isMin ? 'min. ' : 'maks. ') + g1(r.target) + '</td></tr>'; }).join('') + '</tbody></table>' +
    '<div class="muted small">Limity: ' + (rows.every(r => r.who) ? 'WHO' : esc(DIETS[id].name) + (rows.some(r => r.who) && id !== 'who' ? ', a gdzie ich nie podaje, WHO' : '')) + ' (dietę wybierasz w Analizy → Dieta). ' +
    'Dla ' + fmt(st.label * 100) + '% kalorii dane są z etykiet lub tabel, reszta to szacunek' + (st.known < 0.995 ? ', a ' + fmt((1 - st.known) * 100) + '% kalorii jest nierozpoznane i się nie liczy' : '') + '. Cukry wolne: bez tych z owoców, warzyw i samego mleka. Sól bez dosypanej w kuchni.</div></div>';
}
function setFoodGroup(key, g) {
  const id = 'g:' + key, now = Date.now(), cur = (state.foodGroups || (state.foodGroups = [])).find(x => x.id === id);
  if (cur) Object.assign(cur, { group: g || cur.group, updatedAt: now, deleted: !g }); else if (g) state.foodGroups.push({ id, group: g, updatedAt: now, deleted: false });
  commit();
}
document.addEventListener('change', ev => { const el = ev.target; if (el.dataset && el.dataset.dietFood) setFoodGroup(el.dataset.dietFood, el.value); });

// ==PURE-START== (pure helpers; extracted by tests/merge.test.mjs, no DOM access here)
const MEALS = ['sniadanie', 'drugie', 'obiad', 'podwieczorek', 'kolacja'];
const MEAL_SHORT = { sniadanie: 'Śniad.', drugie: 'II śn.', obiad: 'Obiad', podwieczorek: 'Podw.', kolacja: 'Kolacja' };
const MEAL_LABELS = { sniadanie: 'Śniadanie', drugie: 'II śniadanie', obiad: 'Obiad', podwieczorek: 'Podwieczorek', kolacja: 'Kolacja' };
const DEFAULT_GOALS = { kcal: 2000, p: 120, f: 65, c: 230 };   // what older versions used as the goal until one was set (recognised, never suggested)
const NO_GOALS = { kcal: 0, p: 0, f: 0, c: 0 };   // a new (or wiped) state: no goal, "Tylko zliczanie"

function fold(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/ł/g, 'l').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
}
/* Free-text food list parser: "garść borówek, 100g skyra, 3 łyżki płatków owsianych"
   -> [{ raw, qty, unit, grams, name }]. unit is a folded unit key (e.g. 'lyzka', 'garsc', 'szt'); grams is set for weight/volume units. */
const QTY_WORDS = { jeden: 1, jedna: 1, jedno: 1, jednej: 1, jednego: 1, dwa: 2, dwie: 2, dwoch: 2, dwoma: 2, trzy: 3, trzech: 3, cztery: 4, czterech: 4, piec: 5, pieciu: 5,
  szesc: 6, siedem: 7, osiem: 8, dziewiec: 9, dziesiec: 10, pol: 0.5, polowa: 0.5, polowka: 0.5, polowe: 0.5, polowki: 0.5, poltora: 1.5, poltorej: 1.5, cwierc: 0.25,
  cala: 1, caly: 1, cale: 1, calej: 1, calego: 1 };
// ordinal denominators: "jedna trzecia" = 1/3, "dwie trzecie" = 2/3, "jedna druga" = 1/2
const FRACTION_WORDS = { druga: 2, drugie: 2, drugich: 2, trzecia: 3, trzecie: 3, trzecich: 3, czwarta: 4, czwarte: 4, czwartych: 4, piata: 5, piate: 5, piatych: 5,
  szosta: 6, szoste: 6, szostych: 6, osma: 8, osme: 8, osmych: 8 };
const WHOLE_WORDS = new Set(['cala', 'caly', 'cale', 'calej', 'calego', 'cala']);
const UNIT_WORDS = (() => {
  const m = {};
  const add = (key, words, mult) => words.split(' ').forEach(w => { m[w] = { key, mult: mult || 0 }; });
  add('g', 'g gr gram grama gramy gramow', 1); add('g', 'dag dkg deko dekagram dekagramy dekagramow', 10); add('g', 'kg kilo kilogram kilograma kilogramy kilogramow', 1000);
  add('g', 'ml mililitr mililitry mililitrow', 1); add('g', 'l litr litra litry litrow', 1000);
  add('lyzka', 'lyzka lyzki lyzek lyzke lyzkami'); add('lyzeczka', 'lyzeczka lyzeczki lyzeczek lyzeczke');
  add('garsc', 'garsc garsci garscie'); add('szklanka', 'szklanka szklanki szklanek szklanke');
  add('kromka', 'kromka kromki kromek kromke'); add('plaster', 'plaster plastry plastrow plastra plasterek plasterki plasterkow');
  add('szt', 'szt sztuka sztuki sztuk sztuke'); add('kostka', 'kostka kostki kostek kostke'); add('zabek', 'zabek zabki zabkow zabka');
  add('kubek', 'kubek kubki kubkow kubka'); add('puszka', 'puszka puszki puszek puszke'); add('opakowanie', 'opakowanie opakowania opakowan');
  add('kawalek', 'kawalek kawalki kawalkow kawalka'); add('porcja', 'porcja porcje porcji');
  add('talerz', 'talerz talerze talerzy talerzem'); add('kulka', 'kulka kulki kulek kulke'); add('galka', 'galka galki galek galke');
  add('butelka', 'butelka butelki butelek butelke'); add('kieliszek', 'kieliszek kieliszki kieliszkow kieliszka'); add('kufel', 'kufel kufle kufli kufla');
  add('arkusz', 'arkusz arkusze arkuszy');
  return m;
})();
/* Portions: an entry keeps the amount as entered ("3 łyżki") next to its grams. portion = { n, one, few, many, g }: count,
   the unit's Polish forms for 1 / 2–4 / 5+ and grams per unit; grams stays the source of truth for nutrition. */
const UNIT_FORMS = { lyzka: ['łyżka', 'łyżki', 'łyżek'], lyzeczka: ['łyżeczka', 'łyżeczki', 'łyżeczek'], garsc: ['garść', 'garście', 'garści'],
  szklanka: ['szklanka', 'szklanki', 'szklanek'], kromka: ['kromka', 'kromki', 'kromek'], plaster: ['plaster', 'plastry', 'plastrów'], szt: ['szt.', 'szt.', 'szt.'],
  kostka: ['kostka', 'kostki', 'kostek'], zabek: ['ząbek', 'ząbki', 'ząbków'], kubek: ['kubek', 'kubki', 'kubków'], puszka: ['puszka', 'puszki', 'puszek'],
  opakowanie: ['opakowanie', 'opakowania', 'opakowań'], kawalek: ['kawałek', 'kawałki', 'kawałków'], porcja: ['porcja', 'porcje', 'porcji'] };
// Polish forms of a unit name ("łyżka", "sztuka", "plasterek"…) via the parser's unit words; unknown names keep one form.
function unitForms(name) {
  const f = fold(name);
  if (f === 'sztuka' || f === 'sztuki' || f === 'sztuk') return ['sztuka', 'sztuki', 'sztuk'];
  const w = UNIT_WORDS[f];
  return w && UNIT_FORMS[w.key] ? UNIT_FORMS[w.key] : [String(name), String(name), String(name)];
}
/* A number typed with a unit that surely meant grams ("100" with "kromka" = 6 kg of bread): at least 10 units and, in this one
   entry, over 2000 kcal or over 3 kg. Fewer than 10 units is a count, taken as meant (2 pizze, 3 talerze zupy). */
const IMPLAUSIBLE_MIN_N = 10, IMPLAUSIBLE_KCAL = 2000, IMPLAUSIBLE_G = 3000;
function implausibleAmount(n, unitG, kcal100) {
  if (!(unitG > 1) || !(n >= IMPLAUSIBLE_MIN_N) || n > 10000) return false;
  const g = n * unitG;
  return g > IMPLAUSIBLE_G || g * (Number(kcal100) || 0) / 100 > IMPLAUSIBLE_KCAL;
}
function normPortion(p) {
  if (!p || typeof p !== 'object') return null;
  const n = num(p.n, 0), g = num(p.g, 0), one = String(p.one == null ? '' : p.one).trim().slice(0, 40);
  if (!(n > 0) || !(g > 0) || !one) return null;
  const forms = p.few ? [one, String(p.few).slice(0, 40), String(p.many || p.few).slice(0, 40)] : unitForms(one);
  return { n: Math.round(n * 1000) / 1000, one: forms[0], few: forms[1], many: forms[2], g: Math.round(g * 100) / 100 };
}
function portionWord(p, n) {
  if (n !== Math.floor(n)) return p.few;
  if (n === 1) return p.one;
  const d = n % 10, h = n % 100;
  return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? p.few : p.many;
}
// A count with its unit: "2 kromki"; a unit that starts with a digit is a size (pizza "32cm", burrito): "2x 32cm".
const countText = (nt, u, n) => /^\d/.test(u.one) ? nt + 'x ' + u.one : nt + ' ' + portionWord(u, n);
function portionText(p) {
  const n = p.n, nt = n === 0.5 ? '½' : String(Math.round(n * 100) / 100).replace('.', ',');
  if (/^\d/.test(p.one)) return countText(nt, p, n);
  const fixed = p.one === p.few && p.few === p.many && !/\.$/.test(p.one);   // unknown forms: "2 × mała sztuka"
  return n !== 1 && fixed ? nt + ' × ' + p.one : nt + ' ' + portionWord(p, n);
}
const scalePortion = (p, f) => p && f !== 1 ? { ...p, n: Math.round(p.n * f * 100) / 100 } : p;
function parseFoodList(text) {
  const norm = s => String(s).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/\s*\/\s*/g, '/').replace(/[^a-z0-9.%\/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const isQty = t => /^\d+(\.\d+)?$/.test(t) || /^\d+\/\d+$/.test(t) || t in QTY_WORDS;
  const qtyOf = t => /^\d+\/\d+$/.test(t) ? (+t.split('/')[1] ? t.split('/')[0] / t.split('/')[1] : null) : /^\d/.test(t) ? parseFloat(t) : QTY_WORDS[t];
  // "dwie i pół", "jeden i trzy czwarte", "2 i 1/2": a whole number and a fraction joined by "i" are one amount, not two items
  const whole = Object.keys(QTY_WORDS).filter(w => QTY_WORDS[w] >= 1 && Number.isInteger(QTY_WORDS[w])).join('|');
  const part = Object.keys(QTY_WORDS).filter(w => QTY_WORDS[w] < 1).join('|'), denom = Object.keys(FRACTION_WORDS).join('|');
  const qv = t => /^\d/.test(t) ? parseFloat(t) : QTY_WORDS[t];
  const folded = String(text || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d)\s*,\s*(\d)/g, '$1.$2')
    .replace(new RegExp('(?<![\\p{L}\\d.])(\\d+(?:\\.\\d+)?|' + whole + ')\\s+i\\s+(?:(' + part + ')|(\\d+|' + whole + ')\\s+(' + denom + ')|(\\d+)\\s*/\\s*(\\d+))(?![\\p{L}\\d])', 'gu'),
      (all, a, p, n, d, x, y) => {
        const f = p ? QTY_WORDS[p] : n ? qv(n) / FRACTION_WORDS[d] : +y ? x / y : 0;
        return f < 1 ? String(Math.round((qv(a) + f) * 1000) / 1000) : all;
      });
  const chunks = folded.split(/[,;\n]+|\s+(?:i|oraz|plus|a takze|a także)\s+/i);
  const out = [];
  for (const chunk of chunks) {
    const toks = norm(chunk).split(' ').filter(Boolean).map(t => t.replace(/\.$/, ''));
    if (!toks.length) continue;
    // Products first, amounts after each: "płatki owsiane 50 g mleko 200 ml banan 1". A chunk that starts with a name and
    // alternates name / amount up to an amount at the end pairs every name with the amount after it.
    const groups = [];
    for (let i = 0; i < toks.length;) {
      const t = toks[i], g = { q: false, toks: [] };
      if (isQty(t)) {
        g.q = true; g.toks.push(toks[i++]);
        if (toks[i] && FRACTION_WORDS[toks[i]]) g.toks.push(toks[i++]);
        while (toks[i] && WHOLE_WORDS.has(toks[i])) g.toks.push(toks[i++]);
        if (toks[i] && UNIT_WORDS[toks[i]]) g.toks.push(toks[i++]);
      } else if (UNIT_WORDS[t] && UNIT_WORDS[t].key !== 'g') { g.q = true; g.toks.push(toks[i++]); }
      else { const last = groups[groups.length - 1]; if (last && !last.q) { last.toks.push(toks[i++]); continue; } g.toks.push(toks[i++]); }
      groups.push(g);
    }
    if (groups.length >= 4 && !groups[0].q && groups.every((g, k) => g.q === (k % 2 === 1))) {
      for (let k = 0; k < groups.length; k += 2) {
        const seg = [...groups[k].toks, ...groups[k + 1].toks], q = groups[k + 1].toks;
        let qty = 1, unit = null, i = 0;
        if (isQty(q[0])) {
          qty = qtyOf(q[0]); i = 1;
          if (q[i] && FRACTION_WORDS[q[i]]) { qty = qty / FRACTION_WORDS[q[i]]; i++; }
          while (q[i] && WHOLE_WORDS.has(q[i])) i++;
        }
        if (q[i] && UNIT_WORDS[q[i]]) unit = UNIT_WORDS[q[i]];
        out.push({ raw: seg.join(' '), qty, unit: unit ? unit.key : null, grams: unit && unit.mult ? qty * unit.mult : null, name: groups[k].toks.join(' ') });
      }
      continue;
    }
    // split dictated runs without commas: a new item starts at a quantity (or a bare unit word) that follows a name word
    const segs = [[]];
    toks.forEach((t, i) => {
      const prev = toks[i - 1], prevIsQ = prev != null && (isQty(prev) || prev in FRACTION_WORDS);
      const startsNew = i > 0 && segs[segs.length - 1].length && !prevIsQ && (isQty(t) || (UNIT_WORDS[t] && UNIT_WORDS[t].key !== 'g' && !(prev in UNIT_WORDS)));
      if (startsNew) segs.push([]);
      segs[segs.length - 1].push(t);
    });
    for (const seg of segs) {
      let qty = null, unit = null, i = 0, j = seg.length;
      if (isQty(seg[0])) {
        qty = qtyOf(seg[0]); i = 1;
        if (seg[i] && FRACTION_WORDS[seg[i]]) { qty = qty / FRACTION_WORDS[seg[i]]; i++; }   // "jedna trzecia", "dwie trzecie"
        while (seg[i] && WHOLE_WORDS.has(seg[i])) i++;                                     // "jedna cała cebula"
        if (seg[i] && UNIT_WORDS[seg[i]]) { unit = UNIT_WORDS[seg[i]]; i++; }
      }
      else if (UNIT_WORDS[seg[0]] && UNIT_WORDS[seg[0]].key !== 'g') { qty = 1; unit = UNIT_WORDS[seg[0]]; i = 1; }   // "garść borówek"; a lone unit word attaches to the previous item
      if (qty == null && j - i >= 2) {   // trailing quantity: "płatki owsiane 3 łyżki", "jabłka 2"
        if (UNIT_WORDS[seg[j - 1]] && isQty(seg[j - 2])) { qty = qtyOf(seg[j - 2]); unit = UNIT_WORDS[seg[j - 1]]; j -= 2; }
        else if (isQty(seg[j - 1])) { qty = qtyOf(seg[j - 1]); j -= 1; }
      }
      const name = seg.slice(i, j).join(' ').trim();
      const item = { raw: seg.join(' '), qty, unit: unit ? unit.key : null, grams: unit && unit.mult ? qty * unit.mult : null, name };
      if (!name) {   // quantity without a name belongs to the previous item ("płatki 3 łyżki" dictated as two runs)
        const last = out[out.length - 1];
        if (last && last.qty == null) Object.assign(last, { qty: item.qty, unit: item.unit, grams: item.grams, raw: last.raw + ' ' + item.raw });
        continue;
      }
      out.push(item);
    }
  }
  return out;
}
// Least-squares line through [{x, y}] -> { slope, intercept, n, variance, sd } where variance is of the values around the line.
function linFit(pts) {
  const n = pts.length; if (n < 2) return null;
  const mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
  let sxx = 0, sxy = 0;
  for (const p of pts) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); }
  const slope = sxx ? sxy / sxx : 0, intercept = my - slope * mx;
  const ss = pts.reduce((a, p) => a + (p.y - (intercept + slope * p.x)) ** 2, 0);
  const variance = n > 2 ? ss / (n - 2) : 0;
  return { slope, intercept, n, variance, sd: Math.sqrt(variance), sxx };
}
// Weekly balance (Mon–Sun) of eaten kcal against the daily goal, counting only days with entries.
// days: [{ k: 'YYYY-MM-DD', kcal, n }] (consecutive). -> [{ from, to, logged, kcal, balance }] oldest first.
function weekBalance(days, goal) {
  const out = []; let cur = null;
  for (const d of days) {
    const wd = (parseKey(d.k).getDay() + 6) % 7;   // 0 = Monday
    const from = addDays(d.k, -wd);
    if (!cur || cur.from !== from) { cur = { from, to: addDays(from, 6), logged: 0, kcal: 0, balance: 0, goalDays: 0, goalSum: 0 }; out.push(cur); }
    if (d.n > 0) {
      cur.logged++; cur.kcal += d.kcal;
      const gd = d.g != null ? d.g : goal;   // per-day goal when the day carries one; days without a goal add nothing to the balance
      if (gd > 0) { cur.balance += d.kcal - gd; cur.goalDays++; cur.goalSum += gd; }
    }
  }
  return out;
}
// Energy needs from data: average eaten kcal minus the energy of the weight trend (7700 kcal per kg).
// intake: [{ k, kcal, n }], weights: [{ date, kg }] over the same period. Needs >= 7 logged days and >= 3 weigh-ins over >= 10 days.
function estimateTDEE(intake, weights) {
  const logged = intake.filter(d => d.n > 0);
  if (logged.length < 7 || weights.length < 3) return null;
  const xs = weights.map(w => parseKey(w.date).getTime() / 864e5);
  if (Math.max(...xs) - Math.min(...xs) < 10) return null;
  const fit = linFit(weights.map((w, i) => ({ x: xs[i], y: w.kg })));
  const avg = logged.reduce((a, d) => a + d.kcal, 0) / logged.length;
  return { intake: avg, kgPerWeek: fit.slope * 7, tdee: avg - fit.slope * 7700, days: logged.length, points: weights.length };
}
function foodStem(w, shrink = 0) {
  let b = w.length <= 3 ? w : w.length === 4 ? w.replace(/[aeiouy]$/, '') : w.slice(0, Math.max(4, w.length - (w.length >= 8 ? 3 : 2)));
  return b.slice(0, Math.max(3, b.length - shrink));
}
// A number for a form field: at most 2 decimals, a decimal comma, no thousands separator ('' for none).
const numIn = x => x == null || x === '' || !Number.isFinite(+x) ? '' : String(Math.round(+x * 100) / 100).replace('.', ',');
// BMI from kg and height in cm, and its WHO category
function bmiOf(kg, cm) { return cm > 0 ? kg / (cm / 100) ** 2 : null; }
const BMI_CATS = [[18.5, 'niedowaga', 'under'], [25, 'norma', 'ok'], [30, 'nadwaga', 'warn'], [Infinity, 'otyłość', 'over']];
function bmiCat(b) { return BMI_CATS.find(c => b < c[0]); }
function num(x, def) { const n = typeof x === 'number' ? x : parseFloat(String(x).replace(',', '.')); return Number.isFinite(n) ? n : def; }
const DEFAULT_MEAL_TIMES = { sniadanie: '07:00', drugie: '10:00', obiad: '13:00', podwieczorek: '16:00', kolacja: '20:00' };
function defaultMealCfg() { const o = {}; for (const m of MEALS) o[m] = { time: DEFAULT_MEAL_TIMES[m], on: true }; return o; }
function normMealCfg(c) {   // { meal: { time: 'HH:MM', on } } for every meal; at least one meal stays visible
  const o = defaultMealCfg();
  if (c && typeof c === 'object') for (const m of MEALS) {
    const x = c[m]; if (!x || typeof x !== 'object') continue;
    if (typeof x.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)) o[m].time = x.time;
    if (x.on === false) o[m].on = false;
  }
  if (!MEALS.some(m => o[m].on)) for (const m of MEALS) o[m].on = true;
  return o;
}
const hhmmToMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Current meal = the visible meal whose set time is closest to now (on a 24 h circle, so 23:30 is close to a 0:30 meal); a tie goes to the earlier meal.
function mealForTime(minutes, cfg) {
  const c = normMealCfg(cfg);
  let best = null, bd = Infinity;
  for (const m of MEALS) {
    if (!c[m].on) continue;
    const d0 = Math.abs(minutes - hhmmToMin(c[m].time)), d = Math.min(d0, 1440 - d0);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function dateKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function parseKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); }
function addDays(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }
function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 864e5); }
function entryNutrition(e) {
  const k = num(e.grams, 0) / 100, p = e.per100 || {};
  return { kcal: num(p.kcal, 0) * k, p: num(p.p, 0) * k, f: num(p.f, 0) * k, c: num(p.c, 0) * k };
}
function sumEntries(list) {
  const t = { kcal: 0, p: 0, f: 0, c: 0 };
  for (const e of list) { if (e.planned) continue; const n = entryNutrition(e); t.kcal += n.kcal; t.p += n.p; t.f += n.f; t.c += n.c; }   // planned (not yet eaten) entries don't count
  return t;
}
function liveEntries(state, date) { return state.entries.filter(e => !e.deleted && (date == null || e.date === date)); }
function eatenEntries(state, date) { return liveEntries(state, date).filter(e => !e.planned); }
const planFlag = date => date > todayKey() ? { planned: true } : {};   // entries for a future day are a plan until ticked off
function verdict(kcal, goal) {
  goal = num(goal, 0);
  if (!(goal > 0)) return { status: 'nogoal', ratio: 0, diff: 0 };
  const r = kcal / goal;
  if (r < 0.9) return { status: 'below', ratio: r, diff: Math.round(goal - kcal) };
  if (r <= 1.05) return { status: 'within', ratio: r, diff: Math.round(goal - kcal) };
  return { status: 'above', ratio: r, diff: Math.round(kcal - goal) };
}
function macroGramsFromPct(kcal, pp, fp, cp) {
  return { p: Math.round(kcal * pp / 100 / 4), f: Math.round(kcal * fp / 100 / 9), c: Math.round(kcal * cp / 100 / 4) };
}
function defaultState(deviceId) {
  return { schema: 1, deviceId: deviceId || '', settings: { goals: { ...NO_GOALS }, blindMode: false, driveClientId: '', meals: defaultMealCfg(), wgoal: normWGoal(null), bands: [], aiPrompts: [], updatedAt: 0 }, entries: [], goalLog: [], customProducts: [], weights: [], cycles: [], dayMarks: [], foodGroups: [], recipes: [], favorites: [], workouts: [], plans: [], exercises: [] };
}
function normalizeState(s) {
  if (!s || typeof s !== 'object') throw new Error('To nie jest obiekt danych CalTrack.');
  if (s.schema !== 1) throw new Error('Nieobsługiwana wersja danych (schema ' + s.schema + ').');
  if (!Array.isArray(s.entries)) throw new Error('Brak listy wpisów (entries).');
  const base = defaultState(s.deviceId);
  const st = s.settings && typeof s.settings === 'object' ? s.settings : {};
  const g = st.goals || {};
  base.settings = {
    goals: { kcal: num(g.kcal, 0), p: num(g.p, 0), f: num(g.f, 0), c: num(g.c, 0) },   // none saved: no goal
    blindMode: !!st.blindMode, driveClientId: typeof st.driveClientId === 'string' ? st.driveClientId : '', meals: normMealCfg(st.meals), wgoal: normWGoal(st.wgoal), bands: normBands(st.bands), aiPrompts: normAiPrompts(st.aiPrompts), ...(st.cycle ? { cycle: true } : {}), ...(num(st.height, 0) >= 100 && num(st.height, 0) <= 250 ? { height: Math.round(num(st.height, 0)) } : {}), ...(num(st.wipedAt, 0) > 0 ? { wipedAt: num(st.wipedAt, 0) } : {}), updatedAt: num(st.updatedAt, 0)
  };
  base.entries = s.entries.filter(e => e && typeof e.id === 'string' && typeof e.date === 'string').map(e => ({
    id: e.id, date: e.date, meal: MEALS.includes(e.meal) ? e.meal : 'kolacja', code: e.code || null, customId: e.customId || null,
    name: String(e.name || ''), brand: String(e.brand || ''), grams: num(e.grams, 0),
    per100: { kcal: num(e.per100 && e.per100.kcal, 0), p: num(e.per100 && e.per100.p, 0), f: num(e.per100 && e.per100.f, 0), c: num(e.per100 && e.per100.c, 0) },
    createdAt: num(e.createdAt, 0), updatedAt: num(e.updatedAt, 0), deleted: !!e.deleted, ...(e.planned ? { planned: true } : {}),
    ...(normPortion(e.portion) ? { portion: normPortion(e.portion) } : {})
  }));
  base.customProducts = (Array.isArray(s.customProducts) ? s.customProducts : []).filter(p => p && typeof p.id === 'string').map(p => ({
    id: p.id, name: String(p.name || ''), kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0),
    updatedAt: num(p.updatedAt, 0), deleted: !!p.deleted
  }));
  base.weights = (Array.isArray(s.weights) ? s.weights : []).filter(w => w && typeof w.id === 'string' && typeof w.date === 'string').map(w => ({
    id: w.id, date: w.date, kg: num(w.kg, 0), createdAt: num(w.createdAt, 0), updatedAt: num(w.updatedAt, 0), deleted: !!w.deleted
  }));
  // Menstrual cycles: one record per period start ('c:DATE'), only the date
  base.cycles = (Array.isArray(s.cycles) ? s.cycles : []).filter(c => c && typeof c.id === 'string' && typeof c.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.date)).map(c => ({
    id: c.id, date: c.date, createdAt: num(c.createdAt, 0), updatedAt: num(c.updatedAt, 0), deleted: !!c.deleted
  }));
  // Days marked by the user ('d:DATE'): part = not everything eaten was recorded, else confirmed as a whole day
  base.dayMarks = (Array.isArray(s.dayMarks) ? s.dayMarks : []).filter(d => d && typeof d.id === 'string' && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)).map(d => ({
    id: d.id, date: d.date, part: !!d.part, createdAt: num(d.createdAt, 0), updatedAt: num(d.updatedAt, 0), deleted: !!d.deleted
  }));
  // Food groups corrected by the user for the diets (Analizy → Dieta): 'g:' + dietKey of the product -> a letter of FOOD_GROUPS
  base.foodGroups = (Array.isArray(s.foodGroups) ? s.foodGroups : []).filter(g => g && typeof g.id === 'string' && g.id.startsWith('g:') && /^[A-Z]$/.test(g.group)).map(g => ({
    id: g.id, group: g.group, updatedAt: num(g.updatedAt, 0), deleted: !!g.deleted
  }));
  base.recipes = (Array.isArray(s.recipes) ? s.recipes : []).filter(r => r && typeof r.id === 'string').map(r => ({
    id: r.id, name: String(r.name || ''),
    items: (Array.isArray(r.items) ? r.items : []).filter(i => i && typeof i.name === 'string').map(i => ({
      code: i.code || null, customId: i.customId || null, name: String(i.name), brand: String(i.brand || ''), grams: num(i.grams, 0),
      per100: { kcal: num(i.per100 && i.per100.kcal, 0), p: num(i.per100 && i.per100.p, 0), f: num(i.per100 && i.per100.f, 0), c: num(i.per100 && i.per100.c, 0) },
      ...(normPortion(i.portion) ? { portion: normPortion(i.portion) } : {})
    })),
    portions: Math.max(1, Math.round(num(r.portions, 1))),
    createdAt: num(r.createdAt, 0), updatedAt: num(r.updatedAt, 0), deleted: !!r.deleted
  }));
  // Favourites: id = product key ("c:<code>", "u:<customId>", "n:<name|brand>", "r:<recipeId>") with a snapshot to show and add it
  base.favorites = (Array.isArray(s.favorites) ? s.favorites : []).filter(f => f && typeof f.id === 'string').map(f => ({
    id: f.id, name: String(f.name || ''), brand: String(f.brand || ''), code: f.code || null, customId: f.customId || null, recipeId: f.recipeId || null,
    per100: { kcal: num(f.per100 && f.per100.kcal, 0), p: num(f.per100 && f.per100.p, 0), f: num(f.per100 && f.per100.f, 0), c: num(f.per100 && f.per100.c, 0) },
    createdAt: num(f.createdAt, 0), updatedAt: num(f.updatedAt, 0), deleted: !!f.deleted
  }));
  base.goalLog = (Array.isArray(s.goalLog) ? s.goalLog : []).filter(g => g && typeof g.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.date)).map(normGoalRec);
  base.workouts = (Array.isArray(s.workouts) ? s.workouts : []).filter(w => w && typeof w.id === 'string' && typeof w.date === 'string').map(normWorkout);
  base.plans = flatPlans(Array.isArray(s.plans) ? s.plans : []).map(normPlan);
  base.exercises = (Array.isArray(s.exercises) ? s.exercises : []).filter(x => x && typeof x.id === 'string').map(normExercise);
  return base;
}
// Per-record last-writer-wins by updatedAt; on a tie a tombstone wins, otherwise the first argument wins.
function mergeRecords(a, b) {
  const map = new Map();
  for (const r of a || []) map.set(r.id, r);
  for (const r of b || []) {
    const cur = map.get(r.id);
    if (!cur) { map.set(r.id, r); continue; }
    const tc = cur.updatedAt || 0, tr = r.updatedAt || 0;
    if (tr > tc || (tr === tc && r.deleted && !cur.deleted)) map.set(r.id, r);
  }
  return [...map.values()].map(r => JSON.parse(JSON.stringify(r)))
    .sort((x, y) => ((x.createdAt || 0) - (y.createdAt || 0)) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}
// The data a report PDF carries (a JSON export cut down to [from, to]), so whoever gets the report can open it in their CalTrack
// ("Otwórz plik do podglądu") and see the same numbers. Kept: entries and weigh-ins from 63 days before `from` (the energy needs
// and weight averages look that far back), workouts in the range plus, from a year before it, the earlier sessions of the
// exercises done in the range (estimated 1RM, "better than before"), the goal records in the range and the one in force at its
// start, the plans, own exercises and own products those records point to. Deleted records, favourites, recipes, the device
// and the Drive setup are left out. A new object, `st` untouched.
const TRIM_LEAD = 63, TRIM_FIT_LEAD = 365;
function trimExport(st, from, to) {
  const live = a => (a || []).filter(x => x && !x.deleted), copy = x => JSON.parse(JSON.stringify(x));
  const lead = addDays(from, -TRIM_LEAD), fitLead = addDays(from, -TRIM_FIT_LEAD);
  const entries = live(st.entries).filter(e => e.date >= lead && e.date <= to);
  const weights = live(st.weights).filter(w => w.date >= lead && w.date <= to);
  const inRange = live(st.workouts).filter(w => w.date >= from && w.date <= to), done = new Set(inRange.flatMap(w => w.items.map(it => it.ex)));
  const before = live(st.workouts).filter(w => w.date >= fitLead && w.date < from).map(w => ({ ...w, items: w.items.filter(it => done.has(it.ex)) })).filter(w => w.items.length);
  const workouts = before.concat(inRange);
  const gl = live(st.goalLog).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0), start = gl.filter(g => g.date < from).pop();
  const goalLog = (start ? [start] : []).concat(gl.filter(g => g.date >= from && g.date <= to));
  const planIds = new Set(workouts.map(w => w.planId).filter(Boolean)), plans = live(st.plans).filter(p => planIds.has(p.id));
  const exIds = new Set(workouts.flatMap(w => w.items.map(it => it.ex)).concat(plans.flatMap(p => (p.items || []).map(it => it.ex))));
  const prodIds = new Set(entries.map(e => e.customId).filter(Boolean));
  const settings = { ...copy(st.settings || {}), driveClientId: '', blindMode: false, aiPrompts: [] };
  delete settings.wipedAt; delete settings.cycle;   // menstrual cycles stay private: not in a report's data
  const foodKeys = new Set(entries.map(e => 'g:' + dietKey(e)));
  const dayMarks = live(st.dayMarks).filter(d => d.date >= lead && d.date <= to);
  return copy({ schema: 1, deviceId: '', settings, entries, dayMarks, foodGroups: live(st.foodGroups).filter(g => foodKeys.has(g.id)), customProducts: live(st.customProducts).filter(p => prodIds.has(p.id)), weights, recipes: [], favorites: [],
    goalLog, workouts, plans, exercises: live(st.exercises).filter(x => exIds.has(x.id)) });
}
// One weight per day: the app saves a day's weigh-in as 'w:DATE', the Fitatu import as 'fitatu-w-DATE' (and other devices
// may hold either), so a day can have several live records. The newest change wins; sorted by date.
function dayWeights(weights) {
  const by = new Map();
  for (const w of weights || []) { if (w.deleted || !(w.kg > 0)) continue; const o = by.get(w.date); if (!o || (w.updatedAt || 0) > (o.updatedAt || 0)) by.set(w.date, w); }
  return [...by.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
// Finished days that look only partly recorded: under ODD_SHARE of the median kcal of the other days within 14 days (at least 7
// of them). days: [{ k, kcal, n }], n = 0 for a day not counted (no entries, marked, today going on); known: days already
// marked either way. -> [{ k, kcal, usual }]
const ODD_SHARE = 0.5;
function oddDays(days, known) {
  const c = days.filter(d => d.n > 0).sort((a, b) => a.k < b.k ? -1 : 1);
  return c.filter(d => !(known && known.has(d.k))).map(d => {
    const v = c.filter(x => x.k !== d.k && x.k >= addDays(d.k, -14) && x.k <= addDays(d.k, 14)).map(x => x.kcal).sort((a, b) => a - b), h = v.length >> 1;
    return { k: d.k, kcal: d.kcal, usual: v.length < 7 ? 0 : v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2 };
  }).filter(d => d.kcal < d.usual * ODD_SHARE);
}
// Period start days (live records, one per date), sorted.
function cycleStarts(cycles) { return [...new Set((cycles || []).filter(c => !c.deleted).map(c => c.date))].sort(); }
// Menstrual cycles from the period starts: each runs from a start to the day before the next one; the last one is open (in
// progress) up to today. Weight over a whole cycle covers every phase once, so the water retained before a period cancels out.
// starts: sorted dates; weights: [{ date, kg }] sorted (one per day); -> [{ a, b (exclusive end), len, done, avg, n, early }]
// with avg = mean of the weigh-ins in the cycle (null without any) and early = { avg, n } of its days 5–10 (the usually
// lowest, steadiest stretch, comparable between cycles before one ends), null without weigh-ins there.
const CYC_EARLY = [5, 10];
function cycleStats(starts, weights, today) {
  const out = [], mean = ws => ws.length ? ws.reduce((t, w) => t + w.kg, 0) / ws.length : null;
  starts.forEach((a, i) => {
    if (a > today) return;
    const nx = starts[i + 1], done = !!nx && nx <= today, b = done ? nx : addDays(today, 1);
    const ws = (weights || []).filter(w => w.date >= a && w.date < b);
    const ew = ws.filter(w => w.date >= addDays(a, CYC_EARLY[0] - 1) && w.date <= addDays(a, CYC_EARLY[1] - 1));
    out.push({ a, b, len: Math.round((parseKey(b) - parseKey(a)) / 864e5), done, avg: mean(ws), n: ws.length, early: ew.length ? { avg: mean(ew), n: ew.length } : null });
  });
  return out;
}
// The phase of the cycle in progress, estimated from the length of the recent cycles: the mean of the last 6 finished ones that
// look real (15–60 days; a longer one most likely misses a start), or the typical 28 days without any. The period is taken as
// days 1–5 and ovulation as about 14 days before the next period (± 1 day), so the luteal phase is the same 14 days whatever
// the cycle's length. -> null without a start up to today; { stale, day } when the last start is over 60 days back (a start not
// logged); else { start, day, len, used (finished cycles the length comes from, 0 = typical), min, max, phases: [{ k, from, to }]
// (k: m menstruation, f follicular, o ovulation, l luteal; days of the cycle, inclusive), cur (k of today), late (days past the
// expected length, 0 if not), next (expected next start), inDays (from today, negative when late) }.
const CYC_TYPICAL = 28, CYC_PERIOD = 5;
function cyclePhase(starts, today) {
  const past = (starts || []).filter(d => d <= today);
  if (!past.length) return null;
  const start = past[past.length - 1], day = Math.round((parseKey(today) - parseKey(start)) / 864e5) + 1;
  if (day > 60) return { stale: true, start, day };
  const lens = [];
  for (let i = 1; i < past.length; i++) lens.push(Math.round((parseKey(past[i]) - parseKey(past[i - 1])) / 864e5));
  const ok = lens.filter(n => n >= 15 && n <= 60).slice(-6);
  const len = ok.length ? Math.round(ok.reduce((t, n) => t + n, 0) / ok.length) : CYC_TYPICAL;
  const ov = Math.max(CYC_PERIOD + 3, len - 14);
  const phases = [{ k: 'm', from: 1, to: CYC_PERIOD }, { k: 'f', from: CYC_PERIOD + 1, to: ov - 2 }, { k: 'o', from: ov - 1, to: ov + 1 }, { k: 'l', from: ov + 2, to: len }].filter(p => p.to >= p.from);
  const late = Math.max(0, day - len), cur = late ? 'l' : (phases.find(p => day >= p.from && day <= p.to) || phases[phases.length - 1]).k;
  const next = addDays(start, len);
  return { start, day, len, used: ok.length, min: ok.length ? Math.min(...ok) : null, max: ok.length ? Math.max(...ok) : null, phases, cur, late, next, inDays: len - day + 1 };
}
// The cycle length the weight goal and the energy needs use on day k (cyclePhase's estimate from the cycles up to k), or null
// when cycles are not tracked then: no start up to k, or the last one over 60 days back (no longer logged).
function cycLenAt(starts, k) { const p = cyclePhase(starts, k); return p && !p.stale ? p.len : null; }
const RECORD_KEYS = ['entries', 'customProducts', 'weights', 'cycles', 'dayMarks', 'foodGroups', 'recipes', 'favorites', 'goalLog', 'workouts', 'plans', 'exercises'];
// "Wyczyść wszystko" removes every record and keeps only settings.wipedAt: merging (Google Drive, other devices) then drops
// any record not changed after it, so the old data does not come back from the Drive file.
function importForWipe(local, incoming, now) {   // an import after a wipe: the file's records are new to this device
  const wipe = (local.settings && local.settings.wipedAt) || 0; if (!wipe) return;
  for (const k of RECORD_KEYS) { const mine = new Set((local[k] || []).map(x => x.id)); for (const x of incoming[k] || []) if (!mine.has(x.id) && (x.updatedAt || 0) <= wipe) x.updatedAt = now; }
}
function mergeStates(a, b) {
  if (!a) return b ? JSON.parse(JSON.stringify(b)) : null;
  if (!b) return JSON.parse(JSON.stringify(a));
  const sa = a.settings || {}, sb = b.settings || {};
  const settings = JSON.parse(JSON.stringify((sb.updatedAt || 0) > (sa.updatedAt || 0) ? sb : sa));
  const wipe = Math.max(sa.wipedAt || 0, sb.wipedAt || 0);   // the latest wipe on any device
  if (wipe) settings.wipedAt = wipe;
  const out = { schema: 1, deviceId: a.deviceId || b.deviceId || '', settings };
  for (const k of RECORD_KEYS) out[k] = mergeRecords(a[k], b[k]).filter(x => !wipe || (x.updatedAt || 0) > wipe);
  return out;
}
function plNum(x, dec) { return (Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec).replace('.', ','); }
function toCSV(state) {
  const q = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['data', 'posiłek', 'produkt', 'marka', 'gramy', 'kcal', 'białko_g', 'tłuszcz_g', 'węglowodany_g', 'ilość'].join(';')];
  const list = eatenEntries(state).slice().sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : MEALS.indexOf(x.meal) - MEALS.indexOf(y.meal) || x.createdAt - y.createdAt);
  for (const e of list) {
    const n = entryNutrition(e);
    lines.push([e.date, MEAL_LABELS[e.meal] || e.meal, q(e.name), q(e.brand), plNum(e.grams, Number.isInteger(e.grams) ? 0 : 1), plNum(n.kcal, 0), plNum(n.p, 1), plNum(n.f, 1), plNum(n.c, 1), q(normPortion(e.portion) ? portionText(normPortion(e.portion)) : '')].join(';'));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

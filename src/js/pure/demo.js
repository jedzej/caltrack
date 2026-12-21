/* ---------- Demo data: 12 weeks of a made-up person, generated on the fly (nothing is stored) ---------- */
// demoState(variant, today, nowMin) -> a full CalTrack state ending today. Deterministic for a given variant and day.
// The weight follows the intake (7700 kcal/kg, plus a little water and daily scatter); the calorie goal comes from the app's
// own autoGoal, recalculated after each weigh-in like in the app. variant: 'cut' | 'bulk' | 'keep'. 'keep' is a woman who tracks
// her menstrual cycle: cycles of 27–31 days, the water she retains before a period in her weigh-ins, a bigger appetite then.
const DEMO_VARIANTS = [['cut', 'Redukcja', 'chudnie ok. 0,5 kg na tydzień'], ['bulk', 'Masa', 'tyje ok. 0,25 kg na tydzień'], ['keep', 'Utrzymanie', 'trzyma wagę w przedziale, śledzi cykl']];
// [name, brand, kcal, p, f, c] per 100 g
const DEMO_FOODS = {
  sniadanie: [['Owsianka na mleku z owocami', '', 115, 4.5, 3, 18], ['Jajecznica z 3 jaj na maśle', '', 190, 13, 15, 1], ['Kanapki z szynką i serem', '', 235, 12, 9, 26],
    ['Skyr naturalny', 'Piątnica', 63, 11, 0, 4], ['Granola z jogurtem', '', 210, 7, 8, 28], ['Twarożek ze szczypiorkiem', 'Bieluch', 130, 10, 7, 4]],
  drugie: [['Banan', '', 97, 1, 0.3, 23], ['Jabłko', '', 52, 0.3, 0.2, 14], ['Baton proteinowy', 'Olimp', 360, 30, 12, 35], ['Jogurt grecki', 'Fage', 97, 9, 5, 4],
    ['Kajzerka z masłem', '', 330, 8, 12, 48]],
  obiad: [['Pierś z kurczaka pieczona', '', 125, 24, 3, 0], ['Ryż biały gotowany', '', 130, 2.7, 0.3, 28], ['Makaron pełnoziarnisty gotowany', '', 150, 6, 1, 29],
    ['Ziemniaki gotowane', '', 77, 2, 0.1, 17], ['Łosoś pieczony', '', 200, 21, 13, 0], ['Brokuły gotowane', '', 35, 2.4, 0.4, 7], ['Kotlet schabowy', '', 280, 20, 18, 10],
    ['Spaghetti bolognese', '', 160, 8, 6, 19]],
  podwieczorek: [['Orzechy włoskie', '', 650, 15, 65, 14], ['Gorzka czekolada', 'Wawel', 560, 8, 40, 38], ['Shake białkowy na wodzie', 'Olimp', 380, 75, 6, 8],
    ['Serek wiejski', 'Piątnica', 97, 11, 5, 2]],
  kolacja: [['Chleb żytni', '', 240, 7, 1.5, 48], ['Ser żółty gouda', '', 356, 25, 27, 2], ['Pizza margherita', '', 260, 11, 10, 31], ['Sałatka z tuńczykiem', '', 120, 11, 6, 5],
    ['Tortilla z kurczakiem', '', 210, 13, 8, 22], ['Twaróg półtłusty', 'Mlekovita', 133, 18, 5, 4]]
};
const DEMO_TREATS = ['Pizza margherita', 'Kotlet schabowy', 'Gorzka czekolada', 'Kajzerka z masłem'];   // eaten in bigger portions: days off the plan
// Training plans: [name, weekday (0 = Sunday), [[exercise, sets, rmin, rmax, start kg]]]
const DEMO_PLANS = {
  cut: [['FBW A', 1, [['przysiad', 3, 5, 8, 100], ['wyc-sztanga-plaska', 3, 5, 8, 85], ['wiosl-sztanga', 3, 8, 10, 70], ['wznosy-bok', 3, 12, 15, 10], ['allahy', 3, 12, 15, 35]]],
    ['FBW B', 3, [['martwy', 3, 4, 6, 140], ['ohp', 3, 6, 8, 50], ['sciaganie-drazka', 3, 8, 12, 65], ['wykroki-hantle', 3, 10, 12, 16], ['prost-linka', 3, 10, 15, 25]]],
    ['FBW A', 5, null]],
  bulk: [['Góra A', 1, [['wyc-sztanga-plaska', 4, 6, 8, 70], ['wiosl-sztanga', 4, 6, 10, 60], ['ohp', 3, 6, 8, 40], ['ugin-sztanga', 3, 8, 12, 27.5], ['prost-linka', 3, 10, 15, 20]]],
    ['Dół A', 2, [['przysiad', 4, 5, 8, 80], ['rdl', 3, 8, 10, 70], ['suwnica', 3, 10, 12, 140], ['wspiecia-stojac', 4, 10, 15, 60]]],
    ['Góra B', 4, [['wyc-hantle-skos', 3, 8, 10, 24], ['podciag-nachwyt', 3, 5, 10, 0], ['wyc-hantli-glowa', 3, 8, 12, 18], ['mlotki', 3, 10, 12, 14], ['wznosy-bok', 3, 12, 15, 8]]],
    ['Dół B', 5, [['martwy', 3, 4, 6, 110], ['hip-thrust', 3, 8, 12, 90], ['ugin-nog-lezac', 3, 10, 12, 40], ['allahy', 3, 12, 15, 30]]]],
  keep: [['Push', 1, [['wyc-hantle-plaska', 3, 8, 12, 22], ['wyc-hantli-glowa', 3, 8, 12, 14], ['wznosy-bok', 3, 12, 15, 6], ['prost-linka', 3, 10, 15, 17.5]]],
    ['Pull', 3, [['sciaganie-drazka', 3, 8, 12, 50], ['wiosl-wyciag', 3, 10, 12, 45], ['face-pull', 3, 12, 15, 15], ['ugin-hantle', 3, 10, 12, 10]]],
    ['Nogi', 5, [['przysiad', 3, 6, 10, 60], ['hip-thrust', 3, 8, 12, 70], ['ugin-nog-siedzac', 3, 10, 12, 30], ['nogi-zwis', 3, 10, 15, null]]],
    ['Kardio', 6, [['bieznia', 1, null, null, null]]]]
};
const DEMO_PERSON = {   // tissue: start weight, burn: daily needs = burn + 22 × kg, gain: kg/week of the plan
  cut: { kg: 93, height: 182, burn: 650, wg: { min: 84, max: 87, rate: 0.5, gain: 0.25, p: 170, f: 70 }, prog: 0.002 },
  bulk: { kg: 72, height: 178, burn: 800, wg: { min: 77, max: 80, rate: 0.5, gain: 0.25, p: 150, f: 80 }, prog: 0.012 },
  keep: { kg: 67.5, height: 168, burn: 620, wg: { min: 66, max: 69, rate: 0.5, gain: 0.2, p: 120, f: 65 }, prog: 0.006, cycle: true }
};
const DEMO_DAYS = 84;
function demoState(variant, today, nowMin) {
  const P = DEMO_PERSON[variant] || DEMO_PERSON.cut, plans = DEMO_PLANS[variant] || DEMO_PLANS.cut;
  let seed = { cut: 4242, bulk: 777, keep: 1312 }[variant] || 4242;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const at = (k, h) => new Date(k + 'T' + String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round((h % 1) * 60) % 60).padStart(2, '0') + ':00').getTime();
  const dow = k => new Date(k + 'T12:00:00').getDay();
  const wg = normWGoal({ on: true, mode: 'c', ...P.wg });
  const start = addDays(today, -(DEMO_DAYS - 1)), burn = kg => P.burn + 22 * kg;
  const MEAL_H = { sniadanie: 7.5, drugie: 11, obiad: 14.5, podwieczorek: 17, kolacja: 19.5 }, SHARE = { sniadanie: 0.25, drugie: 0.1, obiad: 0.35, podwieczorek: 0.1, kolacja: 0.2 };
  let tissue = P.kg, water = 0, goal = null;
  const days = [], weights = [], entries = [], goalLog = [];
  // menstrual cycle (P.cycle): period starts from before the 12 weeks up to today, with their own random numbers (the rest of the
  // data stays as without it); cycWater(k): the water held on day k: rising through the luteal phase to a peak at the period,
  // gone by its 4th day, a small bump at ovulation; luteal(k): the days of a slightly bigger appetite (+4 %)
  const starts = [], amps = [];
  if (P.cycle) {
    let cs = 9001; const crnd = () => { cs = (cs * 1103515245 + 12345) % 2147483648; return cs / 2147483648; };
    for (let k = addDays(start, -(12 + Math.floor(crnd() * 6))); k <= today; k = addDays(k, 27 + Math.floor(crnd() * 5))) { starts.push(k); amps.push(0.6 + crnd() * 0.6); }
  }
  const cycAt = k => { let i = starts.length - 1; while (i >= 0 && starts[i] > k) i--; return i < 0 ? null : { i, day: Math.round((parseKey(k) - parseKey(starts[i])) / 864e5) + 1, len: i + 1 < starts.length ? Math.round((parseKey(starts[i + 1]) - parseKey(starts[i])) / 864e5) : 29 }; };
  const cycWater = k => {
    const c = cycAt(k); if (!c) return 0;
    const a = amps[c.i], ov = c.len - 14, prevA = c.i > 0 ? amps[c.i - 1] : a;
    if (c.day <= 3) return prevA * [0.9, 0.55, 0.2][c.day - 1];   // the previous cycle's water leaving
    if (Math.abs(c.day - ov) <= 1) return 0.25;
    return c.day > ov + 1 ? a * (c.day - ov - 1) / (c.len - ov - 1) : 0;
  };
  const luteal = k => { const c = cycAt(k); return !!c && c.day > c.len - 12; };
  for (let i = 63; i > 0; i--) days.push({ k: addDays(start, -i), kcal: 0, n: 0 });   // nothing logged before: tracking starts on day 1
  const eat = (k, m, kcal, treatOk) => {   // a meal of 1–2 products, grams to match its kcal; returns the kcal eaten (treats: more)
    const opts = DEMO_FOODS[m].filter(p => treatOk || !DEMO_TREATS.includes(p[0]));
    const picks = [pick(opts)]; if (rnd() < 0.55) { const p2 = pick(opts); if (p2 !== picks[0]) picks.push(p2); }
    let total = 0;
    picks.forEach((p, i) => {
      const kc = kcal / picks.length * (DEMO_TREATS.includes(p[0]) ? 1.7 : 1), t = at(k, MEAL_H[m] + i * 0.1 + rnd() * 0.5);
      total += kc;
      entries.push({ id: 'demo-e-' + k + '-' + m + i, date: k, meal: m, code: null, customId: null, name: p[0], brand: p[1], grams: Math.max(5, Math.round(kc / p[2] * 100 / 5) * 5),
        per100: { kcal: p[2], p: p[3], f: p[4], c: p[5] }, createdAt: t, updatedAt: t, deleted: false });
    });
    return total;
  };
  for (let i = 0; i < DEMO_DAYS; i++) {
    const k = addDays(start, i), d = dow(k), weekend = d === 0 || d === 6;
    if (i === 0 || rnd() > (weekend ? 0.3 : 0.08) || k === today) {   // weigh-ins: most mornings, fewer at weekends
      const kg = Math.round((tissue + water + cycWater(k) + gauss() * 0.3) * 10) / 10, t = at(k, 7 + rnd());
      weights.push({ id: 'demo-w-' + k, date: k, kg, createdAt: t, updatedAt: t, deleted: false });
    }
    // the calorie goal: recalculated after each weigh-in, as the app does (none for the first 14 days: needs unknown)
    const r = autoGoal(wg, days.filter(x => x.k >= addDays(k, -77)).concat([{ k, kcal: 0, n: 0 }]), weights, k, P.cycle ? cycLenAt(starts, k) : null);
    if (!r.err && (!goal || Math.abs(r.kcal - goal.kcal) >= 50)) {
      goal = { kcal: r.kcal, p: r.p, f: r.f, c: r.c };
      goalLog.push({ id: 'g:' + k, date: k, none: false, ...goal, source: 'auto', meta: r.meta, createdAt: at(k, 7.5), updatedAt: at(k, 7.5), deleted: false });
    } else if (r.err && !goalLog.length) goalLog.push({ id: 'g:' + k, date: k, none: true, kcal: 0, p: 0, f: 0, c: 0, source: 'auto', meta: { pending: true, min: wg.min, max: wg.max }, createdAt: at(k, 7.5), updatedAt: at(k, 7.5), deleted: false });
    const need = burn(tissue);
    if (k === today) {   // today: the meals so far
      const t = goal ? goal.kcal : need;
      MEALS.forEach(m => { if (nowMin >= MEAL_H[m] * 60 || m === 'sniadanie') eat(k, m, t * SHARE[m], false); });
      break;
    }
    // intake: around the goal (around the needs before there is one), more at weekends, now and then a heavier day
    const base = goal ? goal.kcal : need + (variant === 'bulk' ? -100 : 50);
    const plan = Math.round(base * (weekend ? 1.05 : 1) * (luteal(k) ? 1.04 : 1) + gauss() * 80), treat = rnd() < (weekend ? 0.35 : 0.1);
    if (rnd() < (d === 0 ? 0.15 : 0.03)) { days.push({ k, kcal: 0, n: 0 }); tissue += (plan - need) / 7700; continue; }   // ate, but did not log it
    let eaten = 0, left = plan;
    MEALS.forEach((m, mi) => {
      if (m === 'drugie' && rnd() < 0.25) return;   // second breakfast skipped now and then
      const share = mi === MEALS.length - 1 ? left : Math.round(plan * SHARE[m] * (0.8 + rnd() * 0.4) * (weekend && m === 'kolacja' ? 1.25 : 1));
      left -= share; if (share > 0) eaten += eat(k, m, share, treat);
    });
    eaten = Math.round(eaten);
    days.push({ k, kcal: eaten, n: 1 });
    tissue += (eaten - need) / 7700;
    water += (0.0012 * (eaten - need) - water) / 4;
  }
  // training plans and workouts (none today: the session is still ahead)
  const planRecs = [], byName = {};
  plans.forEach(([name, , items]) => {
    if (!items || byName[name]) return;
    const id = 'demo-plan-' + planRecs.length;
    byName[name] = { id, items };
    planRecs.push({ id, name, items: items.map(([ex, sets, rmin, rmax, kg]) => ({ ex: 'e:' + ex, sets, rmin, rmax, kg, rest: ex === 'bieznia' ? null : sets >= 4 ? 150 : 90, optional: false })),
      createdAt: at(start, 20), updatedAt: at(start, 20), deleted: false });
  });
  const workouts = [];
  for (let i = 0; i < DEMO_DAYS - 1; i++) {
    const k = addDays(start, i), slot = plans.find(p => p[1] === dow(k));
    if (!slot || rnd() < 0.1) continue;   // a missed session now and then
    const pl = byName[slot[0]], wk = i / 7, t0 = at(k, 17.5 + rnd());
    let t = t0;
    const items = pl.items.map(([ex, nSets, rmin, rmax, kg0], j) => {
      if (ex === 'bieznia') { const km = Math.round((4 + rnd() * 2 + wk * 0.05) * 10) / 10; t += km * 360e3; return { id: 'it' + j, ex: 'e:' + ex, rest: null, target: null, optional: false, sets: [{ type: 'n', km, sec: Math.round(km * (370 - wk * 1.5)), done: true }] }; }
      const kg = kg0 == null ? null : Math.round(kg0 * (1 + P.prog * wk) / 2.5) * 2.5;
      const warm = kg >= 40 ? [{ type: 'w', kg: Math.round(kg * 0.5 / 2.5) * 2.5, reps: 10, done: true }] : [];
      const sets = warm.concat(Array.from({ length: nSets }, (_, s) => ({ type: 'n', kg, reps: Math.max(1, Math.min(rmax, rmax - s - Math.floor(rnd() * (rmax - rmin + 1)))), done: true })));
      t += sets.length * 150e3;
      return { id: 'it' + j, ex: 'e:' + ex, rest: nSets >= 4 ? 150 : 90, target: { sets: nSets, rmin, rmax, kg: null }, optional: false, sets };
    });
    workouts.push({ id: 'demo-wk-' + k, date: k, name: slot[0], startedAt: t0, endedAt: t + 300e3, planId: pl.id, dayId: null, items, createdAt: t0, updatedAt: t0, deleted: false });
  }
  const favs = [['Skyr naturalny', 'Piątnica'], ['Banan', ''], ['Pierś z kurczaka pieczona', '']].map(([n, b]) => {
    const p = Object.values(DEMO_FOODS).flat().find(x => x[0] === n);
    return { id: 'n:' + fold(n) + '|' + fold(b), name: n, brand: b, code: null, customId: null, recipeId: null, per100: { kcal: p[2], p: p[3], f: p[4], c: p[5] }, createdAt: at(start, 12), updatedAt: at(start, 12), deleted: false };
  });
  const last = goalLog.filter(g => !g.none).pop();
  return normalizeState({ schema: 1, deviceId: 'demo', settings: { goals: last ? { kcal: last.kcal, p: last.p, f: last.f, c: last.c } : { ...DEFAULT_GOALS }, blindMode: false, driveClientId: '',
    wgoal: wg, height: P.height, ...(P.cycle ? { cycle: true } : {}), updatedAt: at(start, 8) }, entries, goalLog, customProducts: [], weights,
    cycles: starts.map(k => ({ id: 'c:' + k, date: k, createdAt: at(k, 8), updatedAt: at(k, 8), deleted: false })), recipes: [], favorites: favs, workouts, plans: planRecs, exercises: [] });
}

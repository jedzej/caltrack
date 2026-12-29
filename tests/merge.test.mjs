// Run: node tests/merge.test.mjs
// Extracts the pure-helper block (src/js/pure/*.js, as src/index.html includes them) and tests mergeStates & friends.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const src = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const html = src('index.html').replace(/^\/\*@include (\S+)\*\/\n/gm, (_, p) => src(p));
const m = html.match(/\/\/ ==PURE-START==[^\n]*\n([\s\S]*?)\/\/ ==PURE-END==/);
assert.ok(m, 'pure block not found');
const lib = new Function(m[1] + '\nreturn { dayNutrients, dietFood, dietStats, evalDiet, dietByName, dietKey, DIETS, DIET_BUILTIN, DIET_NAMES, FOOD_GROUPS, parseComp, oddDays, mealSizes, cycLenAt, parseKey, cyclePhase, cycleStarts, cycleStats, mergeStates, mergeRecords, normalizeState, defaultState, trimExport, verdict, fold, toCSV, entryNutrition, sumEntries, macroGramsFromPct, mealForTime, normMealCfg, addDays, parseFoodList, foodStem, linFit, weekBalance, estimateTDEE, normPortion, portionText, scalePortion, e1rm, weightForReps, parseReps, prevSetFor, planDiff, planItemsFromWorkout, workoutStats, exerciseSessions, bestSet, workoutRecords, workoutsCSV, EX_BUILTIN, goalAt, unchosenStartGoal, unchosenStartGoal, autoGoal, normWGoal, GOAL_START, needsFor, needsSmart, trackingStart, intakeShift, importForWipe, dayWeights, qrEncode, qrDataCodewords, parseDuration, durText, cardioPace, cardioProfile, distText, aiReport, normAiPrompts, AI_DIRS, implausibleAmount, bmiOf, bmiCat, rangeRecords, balanceSeries, balanceVerdict, exLastDone, groupCounts, groupGrid, topFoods, planWeekdays, streaks, planDayProfile, foodEffects, demoState, DEMO_VARIANTS };')();
const { parseFoodList, foodStem, linFit, weekBalance, estimateTDEE } = lib;
const { trimExport } = lib;
const { mergeStates, normalizeState, defaultState, verdict, fold, toCSV, sumEntries, macroGramsFromPct, mealForTime, normMealCfg, addDays } = lib;

const { e1rm, weightForReps, parseReps, prevSetFor, planDiff, planItemsFromWorkout, workoutStats, exerciseSessions, bestSet, workoutRecords, workoutsCSV, EX_BUILTIN } = lib;
const { goalAt, autoGoal, normWGoal, GOAL_START, needsFor, needsSmart, trackingStart, intakeShift, importForWipe, dayWeights, qrEncode, qrDataCodewords, parseDuration, durText, cardioPace, cardioProfile, distText } = lib;
const { aiReport, normAiPrompts, AI_DIRS, implausibleAmount } = lib;
const { cycLenAt, cyclePhase, cycleStarts, cycleStats, parseKey } = lib;
const { oddDays, mealSizes } = lib;
const { dietFood, dietStats, evalDiet, dietByName, dietKey, DIETS, DIET_BUILTIN, DIET_NAMES, FOOD_GROUPS, parseComp } = lib;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const entry = (id, updatedAt, extra = {}) => ({ id, date: '2026-11-28', meal: 'obiad', code: null, customId: null, name: 'P' + id, brand: '', grams: 100, per100: { kcal: 100, p: 1, f: 1, c: 1 }, createdAt: 1, updatedAt, deleted: false, ...extra });
const st = (entries, settingsAt = 0, goals = { kcal: 2000, p: 120, f: 65, c: 230 }, dev = 'A') => ({ ...defaultState(dev), entries, settings: { goals, blindMode: false, driveClientId: '', updatedAt: settingsAt } });

test('balanceVerdict: the balance against the planned one, in words', () => {
  const v = lib.balanceVerdict;
  assert.equal(v(-900, -500, 'under'), 'Za duży deficyt');
  assert.equal(v(-200, -500, 'over'), 'Za mały deficyt');
  assert.equal(v(-480, -500, 'ok'), 'Deficyt zgodny z celem');
  assert.equal(v(600, 300, 'over'), 'Za duża nadwyżka');
  assert.equal(v(50, 300, 'under'), 'Za mała nadwyżka');
  assert.equal(v(310, 300, 'ok'), 'Nadwyżka zgodna z celem');
  assert.equal(v(200, -500, 'over'), 'Nadwyżka zamiast deficytu');
  assert.equal(v(-200, 300, 'under'), 'Deficyt zamiast nadwyżki');
  assert.equal(v(-300, 0, 'under'), 'Za duży deficyt');
  assert.equal(v(300, 0, 'over'), 'Za duża nadwyżka');
  assert.equal(v(20, -30, 'ok'), 'Bilans zgodny z celem');
  assert.equal(v(150, -30, 'over'), 'Za duża nadwyżka');   // about maintenance
  assert.equal(v(-90, 20, 'under'), 'Za duży deficyt');
});

test('exLastDone: exercises by when they were last done', () => {
  const w = (id, date, items, extra = {}) => ({ id, date, startedAt: 1, items: items.map(([ex, done]) => ({ ex, sets: [{ done }] })), ...extra });
  const r = lib.exLastDone({ workouts: [w('1', '2026-12-01', [['a', true], ['b', true]]), w('2', '2026-12-10', [['c', true], ['b', false]]), w('3', '2026-12-12', [['d', true]], { deleted: true })] });
  assert.deepEqual([...r.keys()], ['c', 'a', 'b']);
  assert.equal(r.get('c'), 0);
});

test('implausibleAmount: a number in a unit that surely meant grams', () => {
  assert.equal(implausibleAmount(100, 60, 240), true);    // 100 kromek chleba: 6 kg, 14 400 kcal
  assert.equal(implausibleAmount(10, 60, 240), false);    // 10 kromek: 600 g, 1440 kcal
  assert.equal(implausibleAmount(20, 60, 240), true);     // 20 kromek: 2880 kcal
  assert.equal(implausibleAmount(9, 850, 270), false);    // under 10: a count, taken as meant
  assert.equal(implausibleAmount(12, 300, 40), true);     // 12 talerzy zupy: 3.6 kg
  assert.equal(implausibleAmount(10, 250, 1), false);     // 10 kubków herbaty: 2.5 kg, 25 kcal
  assert.equal(implausibleAmount(30, 4, 145), false);     // 30 oliwek
  assert.equal(implausibleAmount(150, 1, 500), false);    // grams
});

test('recipes: normalized, merged per record, old states without recipes still load', () => {
  const r = (id, updatedAt, extra = {}) => ({ id, name: 'R' + id, items: [{ name: 'Skyr', brand: '', grams: 150, code: null, customId: null, per100: { kcal: 60, p: 11, f: 0, c: 4 } }], createdAt: 1, updatedAt, deleted: false, ...extra });
  const a = normalizeState({ ...st([]), recipes: [r('x', 1), r('y', 1)] });
  const b = normalizeState({ ...st([]), recipes: [r('x', 5, { name: 'nowa', deleted: true })] });
  assert.equal(a.recipes[0].items[0].grams, 150);
  const m = mergeStates(a, b);
  assert.deepEqual(m.recipes.map(x => [x.id, x.deleted]).sort(), [['x', true], ['y', false]]);
  const old = st([]); delete old.recipes;
  assert.deepEqual(normalizeState(old).recipes, []);
});
test('planned entries: kept by normalize, skipped by sums and CSV', () => {
  const s = normalizeState({ ...st([entry('a', 1, { grams: 100 }), entry('b', 1, { grams: 100, planned: true })]) });
  assert.equal(s.entries.find(e => e.id === 'b').planned, true);
  assert.equal(s.entries.find(e => e.id === 'a').planned, undefined);
  assert.equal(sumEntries(s.entries).kcal, 100);
  assert.equal(toCSV(s).trim().split('\r\n').length, 2);
});
test('favorites and recipe portions: normalized and merged', () => {
  const fav = (id, u, extra = {}) => ({ id, name: 'X', per100: { kcal: 50 }, updatedAt: u, ...extra });
  const a = normalizeState({ ...st([]), favorites: [fav('c:1', 1)], recipes: [{ id: 'r', name: 'R', items: [], portions: 4 }] });
  const b = normalizeState({ ...st([]), favorites: [fav('c:1', 5, { deleted: true }), fav('r:r', 2, { recipeId: 'r' })] });
  assert.equal(a.recipes[0].portions, 4);
  assert.equal(normalizeState({ ...st([]), recipes: [{ id: 'r', name: 'R', items: [] }] }).recipes[0].portions, 1);
  const m = mergeStates(a, b);
  assert.deepEqual(m.favorites.map(f => [f.id, f.deleted]).sort(), [['c:1', true], ['r:r', false]]);
});
test('weekBalance groups Monday–Sunday and counts logged days only', () => {
  const days = []; for (let i = 0; i < 9; i++) days.push({ k: addDays('2026-11-23', i), kcal: i === 2 ? 0 : 1800, n: i === 2 ? 0 : 1 });   // 23.11 is a Monday
  const w = weekBalance(days, 2000);
  assert.equal(w.length, 2); assert.equal(w[0].from, '2026-11-23'); assert.equal(w[0].to, '2026-11-29');
  assert.equal(w[0].logged, 6); assert.equal(w[0].balance, -1200); assert.equal(w[1].logged, 2);
});
test('estimateTDEE: intake minus the weight trend energy', () => {
  const intake = []; for (let i = 0; i < 14; i++) intake.push({ k: addDays('2026-11-01', i), kcal: 2000, n: 1 });
  const weights = [0, 7, 14].map(i => ({ date: addDays('2026-11-01', i), kg: 80 - i / 14 }));   // -0.5 kg / week
  const r = estimateTDEE(intake, weights);
  assert.ok(Math.abs(r.kgPerWeek + 0.5) < 1e-9); assert.ok(Math.abs(r.tdee - 2550) < 1e-6);
  assert.equal(estimateTDEE(intake.slice(0, 5), weights), null);
});
test('union of ids', () => {
  const r = mergeStates(st([entry('a', 1)]), st([entry('b', 1)], 0, undefined, 'B'));
  assert.deepEqual(r.entries.map(e => e.id).sort(), ['a', 'b']);
  assert.equal(r.deviceId, 'A');
});
test('last writer wins by updatedAt (both directions)', () => {
  const older = st([entry('a', 1, { grams: 50 })]), newer = st([entry('a', 5, { grams: 250 })]);
  assert.equal(mergeStates(older, newer).entries[0].grams, 250);
  assert.equal(mergeStates(newer, older).entries[0].grams, 250);
});
test('tombstone wins when newer, and on a tie', () => {
  const live = st([entry('a', 3)]), dead = st([entry('a', 4, { deleted: true })]);
  assert.equal(mergeStates(live, dead).entries[0].deleted, true);
  assert.equal(mergeStates(dead, live).entries[0].deleted, true);
  const tieDead = st([entry('a', 3, { deleted: true })]);
  assert.equal(mergeStates(live, tieDead).entries[0].deleted, true);
  assert.equal(mergeStates(tieDead, live).entries[0].deleted, true);
});
test('edit after delete resurrects (newer wins)', () => {
  const dead = st([entry('a', 4, { deleted: true })]), edited = st([entry('a', 9, { grams: 70 })]);
  const r = mergeStates(dead, edited).entries[0];
  assert.equal(r.deleted, false); assert.equal(r.grams, 70);
});
test('settings by settings.updatedAt', () => {
  const a = st([], 10, { kcal: 1800, p: 1, f: 1, c: 1 }), b = st([], 20, { kcal: 2500, p: 2, f: 2, c: 2 });
  assert.equal(mergeStates(a, b).settings.goals.kcal, 2500);
  assert.equal(mergeStates(b, a).settings.goals.kcal, 2500);
});
test('custom products merged like entries', () => {
  const a = { ...st([]), customProducts: [{ id: 'x', name: 'Stary', kcal: 1, p: 0, f: 0, c: 0, updatedAt: 1, deleted: false }] };
  const b = { ...st([]), customProducts: [{ id: 'x', name: 'Nowy', kcal: 2, p: 0, f: 0, c: 0, updatedAt: 2, deleted: false }, { id: 'y', name: 'Y', kcal: 3, p: 0, f: 0, c: 0, updatedAt: 1, deleted: false }] };
  const r = mergeStates(a, b);
  assert.equal(r.customProducts.length, 2);
  assert.equal(r.customProducts.find(p => p.id === 'x').name, 'Nowy');
});
test('pure: inputs not mutated, idempotent, commutative on records', () => {
  const a = st([entry('a', 1), entry('c', 7, { deleted: true })]), b = st([entry('a', 2, { grams: 9 }), entry('b', 1)]);
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  const ab = mergeStates(a, b), ba = mergeStates(b, a);
  assert.equal(JSON.stringify(a), ja); assert.equal(JSON.stringify(b), jb);
  assert.deepEqual(ab.entries, ba.entries);
  assert.deepEqual(mergeStates(ab, ab), ab);
  assert.deepEqual(mergeStates(ab, b).entries, ab.entries);
});
test('null handling', () => {
  const a = st([entry('a', 1)]);
  assert.deepEqual(mergeStates(a, null), a);
  assert.deepEqual(mergeStates(null, a), a);
});
test('normalizeState validates and fills defaults', () => {
  assert.throws(() => normalizeState({ schema: 2, entries: [] }));
  assert.throws(() => normalizeState({ schema: 1 }));
  const n = normalizeState({ schema: 1, entries: [{ id: 'q', date: '2026-01-01', grams: '120', per100: { kcal: 50 } }] });
  assert.equal(n.entries[0].grams, 120); assert.equal(n.entries[0].meal, 'kolacja'); assert.equal(n.settings.goals.kcal, 0);   // no goal saved: none, not a made-up 2000
});
test('verdict thresholds', () => {
  assert.equal(verdict(1700, 2000).status, 'below'); assert.equal(verdict(1700, 2000).diff, 300);
  assert.equal(verdict(1800, 2000).status, 'within'); assert.equal(verdict(2100, 2000).status, 'within');
  assert.equal(verdict(2200, 2000).status, 'above'); assert.equal(verdict(2200, 2000).diff, 200);
  assert.equal(verdict(100, 0).status, 'nogoal');
});
test('fold removes Polish diacritics', () => {
  assert.equal(fold('Żółć Łódź ĄĘŚ'), 'zolc lodz aes');
  assert.equal(fold('  Masło-extra '), 'maslo extra');
});
test('nutrition math, macro helper, meals, dates', () => {
  const t = sumEntries([entry('a', 1, { grams: 150 }), entry('b', 1, { grams: 50, deleted: false })]);
  assert.equal(t.kcal, 200);
  assert.deepEqual(macroGramsFromPct(2000, 25, 30, 45), { p: 125, f: 67, c: 225 });
  const at = (h, m = 0, cfg) => mealForTime(h * 60 + m, cfg);   // defaults 7:00 / 10:00 / 13:00 / 16:00 / 20:00, nearest wins
  assert.equal(at(7), 'sniadanie'); assert.equal(at(8, 29), 'sniadanie'); assert.equal(at(8, 31), 'drugie'); assert.equal(at(11, 31), 'obiad');
  assert.equal(at(14, 31), 'podwieczorek'); assert.equal(at(18, 1), 'kolacja'); assert.equal(at(23, 59), 'kolacja'); assert.equal(at(2), 'sniadanie');
  const noSecond = normMealCfg({ drugie: { time: '10:00', on: false }, obiad: { time: '14:30', on: true } });
  assert.equal(at(9, 30, noSecond), 'sniadanie'); assert.equal(at(11, 0, noSecond), 'obiad');
  assert.equal(normMealCfg({ obiad: { time: '25:00' } }).obiad.time, '13:00');
  const allOff = {}; for (const k of ['sniadanie', 'drugie', 'obiad', 'podwieczorek', 'kolacja']) allOff[k] = { on: false };
  assert.ok(Object.values(normMealCfg(allOff)).every(x => x.on), 'never hides every meal');
  assert.equal(addDays('2026-03-31', 1), '2026-04-01'); assert.equal(addDays('2026-01-01', -1), '2025-12-31');
});
test('CSV: BOM, semicolons, decimal comma, deleted skipped', () => {
  const s = st([entry('a', 1, { grams: 33, name: 'Ser; "gouda"' }), entry('b', 1, { deleted: true })]);
  const csv = toCSV(s);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1], '2026-11-28;Obiad;"Ser; ""gouda""";;33;33;0,3;0,3;0,3;');
  const s2 = st([entry('c', 1, { grams: 45, portion: { n: 3, one: 'łyżka', g: 15 } })]);
  assert.equal(toCSV(s2).trim().split('\r\n')[1].split(';').pop(), '3 łyżki');
});
test('portions: kept by normalize (forms from the unit name), plural forms, unknown units, scaling', () => {
  const s = normalizeState(st([entry('a', 1, { grams: 45, portion: { n: 3, one: 'łyżka', g: 15 } }), entry('b', 1, { portion: { n: 0, one: 'x', g: 1 } }), entry('c', 1)]));
  assert.deepEqual(s.entries[0].portion, { n: 3, one: 'łyżka', few: 'łyżki', many: 'łyżek', g: 15 });
  assert.equal(s.entries[1].portion, undefined); assert.equal(s.entries[2].portion, undefined);
  const { normPortion, portionText, scalePortion } = lib;
  const t = (n, one, few) => portionText(normPortion({ n, one, g: 10, ...(few ? { few, many: few } : {}) }));
  assert.equal(t(1, 'łyżka'), '1 łyżka'); assert.equal(t(3, 'łyżka'), '3 łyżki'); assert.equal(t(5, 'łyżeczka'), '5 łyżeczek'); assert.equal(t(0.5, 'szklanka'), '½ szklanki');
  assert.equal(t(2.5, 'sztuka'), '2,5 sztuki'); assert.equal(t(12, 'plasterek'), '12 plastrów'); assert.equal(t(22, 'kromka'), '22 kromki');
  assert.equal(t(2, 'mała sztuka'), '2 × mała sztuka'); assert.equal(t(1, 'mała sztuka'), '1 mała sztuka'); assert.equal(t(3, 'szt.', 'szt.'), '3 szt.');
  assert.equal(t(2, '32cm', '32cm'), '2x 32cm'); assert.equal(t(1, '32cm', '32cm'), '1x 32cm'); assert.equal(t(0.5, '32cm', '32cm'), '½x 32cm');
  assert.equal(scalePortion(normPortion({ n: 2, one: 'łyżka', g: 15 }), 0.5).n, 1);
});
test('CSV: formula-like names are neutralised for Excel', () => {
  const csv = toCSV(st([entry('a', 1, { name: '=HYPERLINK("x")', brand: '+48' })]));
  assert.equal(csv.trim().split('\r\n')[1].split(';').slice(2, 4).join(';'), `"'=HYPERLINK(""x"")";'+48`);
});
test('settings: a device that only stored a client ID (updatedAt 0) does not override synced goals', () => {
  const local = st([], 0); local.settings.driveClientId = 'cid';
  const remote = st([], 500, { kcal: 1600, p: 100, f: 50, c: 180 });
  assert.equal(mergeStates(local, remote).settings.goals.kcal, 1600);
});

test('CSV keeps fractional grams', () => {
  const csv = toCSV(st([entry('a', 1, { grams: 12.5 })]));
  assert.match(csv.split('\r\n')[1], /;12,5;13;/);
});
test('weights merge per record (last writer wins, tombstones)', () => {
  const w = (id, kg, at, extra = {}) => ({ id, date: id.slice(2), kg, createdAt: 1, updatedAt: at, deleted: false, ...extra });
  const a = { ...st([]), weights: [w('w:2026-11-27', 80, 1), w('w:2026-11-28', 79.5, 5)] };
  const b = { ...st([]), weights: [w('w:2026-11-28', 79.8, 3), w('w:2026-11-26', 81, 2, { deleted: true })] };
  const r = mergeStates(a, b);
  assert.equal(r.weights.length, 3);
  assert.equal(r.weights.find(x => x.id === 'w:2026-11-28').kg, 79.5);
  assert.equal(r.weights.find(x => x.id === 'w:2026-11-26').deleted, true);
});
test('normalizeState keeps weights and tolerates their absence', () => {
  assert.deepEqual(normalizeState({ schema: 1, entries: [] }).weights, []);
  const n = normalizeState({ schema: 1, entries: [], weights: [{ id: 'w:2026-11-28', date: '2026-11-28', kg: '78.4', updatedAt: 2 }, { bad: 1 }] });
  assert.equal(n.weights.length, 1); assert.equal(n.weights[0].kg, 78.4);
});
test('parseFoodList: commas, units, Polish quantities', () => {
  const r = parseFoodList('garść borówek, 100g skyra, 3  łyżki płatków owsianych');
  assert.deepEqual(r.map(x => [x.qty, x.unit, x.grams, x.name]), [[1, 'garsc', null, 'borowek'], [100, 'g', 100, 'skyra'], [3, 'lyzka', null, 'platkow owsianych']]);
  const d = parseFoodList('dwa jajka i pół bułki oraz 1,5 szklanki mleka; banan');
  assert.deepEqual(d.map(x => [x.qty, x.unit, x.name]), [[2, null, 'jajka'], [0.5, null, 'bulki'], [1.5, 'szklanka', 'mleka'], [null, null, 'banan']]);
  assert.equal(parseFoodList('0,5 kg ziemniaków')[0].grams, 500);
});
test('parseFoodList: dictation without commas and trailing quantities', () => {
  const r = parseFoodList('garść borówek 100 g skyra 3 łyżki płatków owsianych');
  assert.deepEqual(r.map(x => [x.qty, x.unit, x.name]), [[1, 'garsc', 'borowek'], [100, 'g', 'skyra'], [3, 'lyzka', 'platkow owsianych']]);
  const t = parseFoodList('płatki owsiane 3 łyżki, jabłka 2');
  assert.deepEqual(t.map(x => [x.qty, x.unit, x.name]), [[3, 'lyzka', 'platki owsiane'], [2, null, 'jablka']]);
  assert.equal(parseFoodList('kromka chleba z masłem')[0].name, 'chleba z maslem');
  assert.deepEqual(parseFoodList('sok pomarańczowy szklanka').map(x => [x.qty, x.unit, x.name]), [[1, 'szklanka', 'sok pomaranczowy']]);
});
test('parseFoodList: a whole number and a fraction joined by "i"', () => {
  const q = t => parseFoodList(t).map(x => [x.qty, x.unit, x.name]);
  assert.deepEqual(q('dwie i pół szklanki mleka'), [[2.5, 'szklanka', 'mleka']]);
  assert.deepEqual(q('jedna i trzy czwarte łyżki cukru'), [[1.75, 'lyzka', 'cukru']]);
  assert.deepEqual(q('jeden i pół banana'), [[1.5, null, 'banana']]);
  assert.deepEqual(q('2 i 1/2 kromki chleba'), [[2.5, 'kromka', 'chleba']]);
  assert.deepEqual(q('dwa jajka i pół bułki'), [[2, null, 'jajka'], [0.5, null, 'bulki']]);   // "i" between two items still splits
});
test('parseFoodList: products first, each followed by its amount', () => {
  const r = parseFoodList('płatki owsiane 50g mleko 200 ml banan 1');
  assert.deepEqual(r.map(x => [x.qty, x.unit, x.grams, x.name]), [[50, 'g', 50, 'platki owsiane'], [200, 'g', 200, 'mleko'], [1, null, null, 'banan']]);
  const t = parseFoodList('jajko 2 szt chleb pół kromki masło łyżka');
  assert.deepEqual(t.map(x => [x.qty, x.unit, x.name]), [[2, 'szt', 'jajko'], [0.5, 'kromka', 'chleb'], [1, 'lyzka', 'maslo']]);
  assert.deepEqual(parseFoodList('jabłko banan 2 jajka').map(x => [x.qty, x.name]), [[null, 'jablko banan'], [2, 'jajka']]);   // ends on a name: amounts first
});
test('parseFoodList: fractions and whole pieces', () => {
  const q = txt => parseFoodList(txt).map(x => [x.qty == null ? null : Math.round(x.qty * 1000) / 1000, x.unit, x.name]);
  assert.deepEqual(q('jedna trzecia cebuli'), [[0.333, null, 'cebuli']]);
  assert.deepEqual(q('jedna druga banana'), [[0.5, null, 'banana']]);
  assert.deepEqual(q('jedna cała cebula'), [[1, null, 'cebula']]);
  assert.deepEqual(q('połowa banana'), [[0.5, null, 'banana']]);
  assert.deepEqual(q('dwie trzecie szklanki mleka'), [[0.667, 'szklanka', 'mleka']]);
  assert.deepEqual(q('1/4 arbuza, cała papryka'), [[0.25, null, 'arbuza'], [1, null, 'papryka']]);
  assert.deepEqual(q('por cebula marchewka'), [[null, null, 'por cebula marchewka']]);   // split into items happens at matching time
});
test('foodStem handles Polish inflection prefixes', () => {
  assert.equal(foodStem('borowek'), 'borow'); assert.equal(foodStem('skyra'), 'skyr'); assert.equal(foodStem('owsianych'), 'owsian');
  assert.equal(foodStem('sera'), 'ser'); assert.equal(foodStem('jajek', 1), 'jaj');
});
test('linFit: slope and residual variance', () => {
  const f = linFit([{ x: 0, y: 80 }, { x: 7, y: 79.5 }, { x: 14, y: 79 }]);
  assert.ok(Math.abs(f.slope * 7 + 0.5) < 1e-9); assert.ok(f.variance < 1e-9);
  const g = linFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 2 }, { x: 3, y: 4 }]);
  assert.ok(Math.abs(g.slope - 0.8) < 1e-9); assert.ok(Math.abs(g.variance - 0.9) < 1e-9);
  assert.equal(linFit([{ x: 0, y: 1 }]), null);
});

// ---------- training ----------
const set = (kg, reps, extra = {}) => ({ type: 'n', kg, reps, sec: null, km: null, done: true, ...extra });
const wo = (id, date, items, extra = {}) => ({ id, date, name: 'T' + id, startedAt: Date.parse(date + 'T10:00:00'), endedAt: Date.parse(date + 'T11:00:00'), planId: null, dayId: null, items, createdAt: 1, updatedAt: 1, deleted: false, ...extra });
test('training: workouts, plans and exercises survive normalize and merge; old states load', () => {
  const a = normalizeState({ ...st([]), workouts: [wo('w1', '2026-11-20', [{ id: 'i', ex: 'e:przysiad', sets: [set(100, 5), { kg: '102,5', reps: '3', type: 'zly' }] }])], plans: [{ id: 'p', name: 'P', items: [{ ex: 'e:ohp', sets: 4, rmin: 6, rmax: 8, kg: '40', optional: 1 }] }], exercises: [{ id: 'x:1', name: 'Moje', group: 'nope', type: 'r' }] });
  assert.equal(a.workouts[0].items[0].sets[1].kg, 102.5);
  assert.equal(a.workouts[0].items[0].sets[1].type, 'n');
  assert.deepEqual(a.plans[0].items[0], { ex: 'e:ohp', sets: 4, rmin: 6, rmax: 8, kg: 40, rest: null, optional: true });
  assert.equal(a.exercises[0].group, 'klatka');
  const b = normalizeState({ ...st([]), workouts: [{ ...a.workouts[0], updatedAt: 9, deleted: true }] });
  const m = mergeStates(a, b);
  assert.equal(m.workouts[0].deleted, true); assert.equal(m.plans.length, 1); assert.equal(m.exercises.length, 1);
  assert.deepEqual(normalizeState(st([])).workouts, []);
});
test('training: old multi-day plans are split into one plan per day', () => {
  const s1 = normalizeState({ ...st([]), plans: [{ id: 'p', name: 'PPL', days: [{ id: 'a', name: 'Push', items: [{ ex: 'e:ohp', sets: 3 }] }, { id: 'b', name: 'Pull', items: [{ ex: 'e:martwy', sets: 2 }] }] }, { id: 'q', name: 'Solo', days: [{ id: 'x', name: 'A', items: [] }] }] });
  assert.deepEqual(s1.plans.map(p => [p.id, p.name, p.items.length]), [['p', 'PPL · Push', 1], ['p:b', 'PPL · Pull', 1], ['q', 'Solo', 0]]);
});
test('training: e1RM and rep targets', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.ok(Math.abs(e1rm(100, 10) - 133.333) < 0.01);
  assert.equal(e1rm(100, 20), e1rm(100, 12));   // capped
  assert.ok(Math.abs(weightForReps(e1rm(80, 8), 8) - 80) < 1e-9);
  assert.deepEqual(parseReps('8-12'), { rmin: 8, rmax: 12 }); assert.deepEqual(parseReps(' 12 – 8 '), { rmin: 8, rmax: 12 });
  assert.deepEqual(parseReps('10'), { rmin: 10, rmax: 10 }); assert.deepEqual(parseReps('abc'), { rmin: null, rmax: null });
  assert.deepEqual(parseReps(''), { rmin: null, rmax: null });
});
test('training: sessions, stats, best set, records, CSV', () => {
  const s0 = normalizeState({ ...st([]), workouts: [
    wo('a', '2026-11-10', [{ id: '1', ex: 'e:ohp', sets: [set(20, 10, { type: 'w' }), set(40, 8), set(40, 7)] }], { planId: 'p', dayId: 'd1' }),
    wo('b', '2026-11-14', [{ id: '2', ex: 'e:ohp', sets: [set(42.5, 8), set(42.5, 6, { done: false })] }], { planId: 'p', dayId: 'd2' }),
    wo('c', '2026-11-12', [{ id: '3', ex: 'e:deska', sets: [{ type: 'n', sec: 60, done: true }] }])
  ] });
  const ss = exerciseSessions(s0, 'e:ohp');
  assert.deepEqual(ss.map(x => x.w.id), ['b', 'a']);
  assert.equal(ss[0].sets.length, 1);   // undone sets skipped
  assert.equal(exerciseSessions(s0, 'e:ohp', 'b')[0].w.id, 'a');
  const st0 = workoutStats(s0.workouts[0]);
  assert.equal(st0.sets, 3); assert.equal(st0.volume, 40 * 8 + 40 * 7); assert.equal(st0.dur, 3600000);   // warm-up not in volume
  assert.equal(bestSet(s0.workouts[0].items[0].sets, 'wr').reps, 8);
  const recs = workoutRecords(s0, s0.workouts[1], () => 'wr');
  assert.deepEqual(recs.map(r => r.kind).sort(), ['1RM', 'kg']);
  assert.deepEqual(workoutRecords(s0, s0.workouts[0], () => 'wr'), []);   // first time: no record
  const csv = workoutsCSV(s0, id => id).trim().split('\r\n');
  assert.equal(csv.length, 1 + 3 + 1 + 1);
  assert.ok(csv[2].includes('rozgrzewka') === false && csv[1].includes('rozgrzewka'));
  assert.ok(csv.some(l => l.includes('42,50') || l.includes('42,5')));
});
test('training: last-time sets line up by kind (warm-ups with warm-ups), k marks working-set order', () => {
  const prev = [set(20, 10, { type: 'w' }), set(60, 8), set(60, 8), set(60, 6)];
  const cur = [{ type: 'w' }, { type: 'n' }, { type: 'n' }].map(x => ({ ...x, done: false }));
  assert.equal(prevSetFor(prev, cur, 0).set.kg, 20); assert.equal(prevSetFor(prev, cur, 0).k, null);
  assert.equal(prevSetFor(prev, cur, 2).set.reps, 8); assert.equal(prevSetFor(prev, cur, 2).k, 1);
  assert.equal(prevSetFor(prev, [{ type: 'n' }, { type: 'w' }], 1).set.kg, 20);
  assert.equal(prevSetFor([set(60, 8)], [{ type: 'n' }, { type: 'n' }], 1).set, null);
});
test('training: plan diff ignores order, set counts and skipped optional exercises; rebuilt items keep plan settings', () => {
  const plan = { items: [{ ex: 'a', sets: 3, rmin: 8, rmax: 12, kg: 50, rest: 90, optional: false }, { ex: 'b', sets: 3, optional: false }, { ex: 'c', sets: 2, optional: true }] };
  const it = (ex, sets) => ({ id: ex, ex, rest: 60, sets });
  const same = { items: [it('b', [set(10, 10)]), it('a', [set(50, 8), set(50, 8), set(50, 8), set(50, 8)])] };
  assert.deepEqual(planDiff(plan, same), { added: [], missing: [] });
  const changed = { items: [it('a', [set(20, 5, { type: 'w' }), set(50, 10)]), it('d', [set(30, 12), set(30, 10)]), it('b', [set(5, 5, { type: 'w' })])] };
  assert.deepEqual(planDiff(plan, changed), { added: ['d'], missing: ['b'] });
  const items = planItemsFromWorkout(plan, changed);
  assert.deepEqual(items.map(i => i.ex), ['a', 'd', 'c']);   // b dropped (only warm-ups), c kept (optional)
  assert.equal(items[0].kg, 50); assert.equal(items[0].sets, 3);
  assert.deepEqual([items[1].sets, items[1].rmin, items[1].rmax, items[1].rest], [2, 10, 12, 60]);
});
test('training: built-in exercise ids are unique and every row is complete', () => {
  const ids = new Set(EX_BUILTIN.map(x => x.id));
  assert.equal(ids.size, EX_BUILTIN.length);
  for (const x of EX_BUILTIN) assert.ok(x.name && x.group && x.equip && ['wr', 'r', 'ba', 'bo', 't', 'c'].includes(x.type), x.id);
});

// ---------- goals per day ----------
test('goals: each day uses the record in force; no log falls back to settings; "none" means no goal; merged per record', () => {
  const base = { ...st([]), settings: { goals: { kcal: 2000, p: 120, f: 65, c: 230 }, updatedAt: 0 } };
  assert.equal(goalAt(normalizeState(base), '2026-01-01').kcal, 2000);
  const s1 = normalizeState({ ...base, goalLog: [
    { date: GOAL_START, kcal: 2000, p: 120, f: 65, c: 230 }, { date: '2026-11-10', kcal: 1800, p: 150, f: 60, c: 165, source: 'auto', meta: { why: 'cut' } },
    { date: '2026-11-20', none: true }, { date: '2026-11-25', kcal: 2200, p: 150, f: 70, c: 250, deleted: true }, { date: 'zła data', kcal: 1 }] });
  assert.equal(s1.goalLog.length, 4); assert.equal(s1.goalLog[1].id, 'g:2026-11-10');
  assert.equal(goalAt(s1, '2026-11-09').kcal, 2000);
  assert.equal(goalAt(s1, '2026-11-10').kcal, 1800); assert.equal(goalAt(s1, '2026-11-10').source, 'auto');
  assert.equal(goalAt(s1, '2026-11-20'), null); assert.equal(goalAt(s1, '2026-11-30'), null);   // deleted record ignored
  const s2 = normalizeState({ ...base, goalLog: [{ date: '2026-11-20', kcal: 2500, p: 1, f: 1, c: 1, updatedAt: 9 }] });
  const m = mergeStates(s1, s2);
  assert.equal(goalAt(m, '2026-11-21').kcal, 2500);
  assert.equal(normalizeState(st([])).settings.wgoal.on, false);
  // before the first record there was no goal
  const s3 = normalizeState({ ...base, goalLog: [{ date: '2026-02-07', kcal: 2280, p: 1, f: 1, c: 1 }] });
  assert.equal(goalAt(s3, '2026-01-20'), null); assert.equal(goalAt(s3, '2026-02-07').kcal, 2280);
  // the default goal an older version stored "from the beginning" together with the first goal: never chosen
  const D = { kcal: 2000, p: 120, f: 65, c: 230 }, rec = (date, g, at) => ({ date, ...g, source: 'manual', createdAt: at, updatedAt: at });
  assert.ok(lib.unchosenStartGoal(normalizeState({ ...base, goalLog: [rec(GOAL_START, D, 1000), rec('2026-03-01', { kcal: 1800, p: 1, f: 1, c: 1 }, 1500)] })));
  assert.equal(lib.unchosenStartGoal(normalizeState({ ...base, goalLog: [rec(GOAL_START, D, 1000), rec('2026-03-01', { kcal: 1800, p: 1, f: 1, c: 1 }, 9e9)] })), null);   // saved later: chosen
  assert.equal(lib.unchosenStartGoal(normalizeState({ ...base, goalLog: [rec(GOAL_START, { ...D, kcal: 2100 }, 1000), rec('2026-03-01', D, 1000)] })), null);   // not the default
});
test('weekBalance: per-day goals, days without a goal add nothing', () => {
  const days = ['2026-11-23', '2026-11-24', '2026-11-25'].map((k, i) => ({ k, kcal: 2000, n: 1, g: [1800, 2200, 0][i] }));
  const w = weekBalance(days, 0)[0];
  assert.equal(w.logged, 3); assert.equal(w.balance, 0); assert.equal(w.goalDays, 2); assert.equal(w.goalSum, 4000);
});
test('needsFor: 14-day intake, 14-day weight averages two windows apart, a new value every day', () => {
  const days = []; for (let k = '2026-10-01'; k < '2026-12-01'; k = addDays(k, 1)) days.push({ k, kcal: 2500, n: 1 });
  // weight falls 0.05 kg a day (0.35 kg/week): averages 14 days apart differ by 0.7 kg -> 0.35 kg/week -> 2500 + 0.35 * 1100
  const weights = []; let i = 0; for (let k = '2026-10-15'; k <= '2026-11-30'; k = addDays(k, 1), i++) weights.push({ date: k, kg: 90 - 0.05 * i });
  const r = needsFor(days, weights, '2026-11-30');
  assert.equal(r.method, 'avg14'); assert.ok(Math.abs(r.dKg + 0.35) < 1e-9); assert.equal(Math.round(r.tdee), 2885); assert.deepEqual(r.low, []);
  assert.equal(Math.round(needsFor(days, weights, '2026-11-29').tdee), 2885);   // every day has its own value
  // the intake window is the 14 days before k: a change 3 days ago moves the estimate a little, not a whole week at once
  const days2 = days.map(d => d.k >= '2026-11-27' ? { ...d, kcal: 1800 } : d);
  assert.equal(Math.round(needsFor(days2, weights, '2026-11-30').tdee), Math.round(2500 - 3 * 700 / 14 + 385));
  // no weigh-ins in the earlier window: trend through the last 4 weeks (two points are enough), flagged as low data
  const few = needsFor(days, [{ date: '2026-11-23', kg: 82.4 }, { date: '2026-11-30', kg: 82.0 }], '2026-11-30');
  // two weigh-ins 0.4 kg apart are within day-to-day noise: the measured trend counts only a little
  assert.equal(few.method, 'trend'); assert.ok(Math.abs(few.measured + 0.4) < 1e-9); assert.ok(few.dKg < 0 && few.dKg > -0.1); assert.ok(few.tdee > 2500 && few.tdee < 2620); assert.ok(few.low.length >= 2);
  assert.ok(needsFor(days, [{ date: '2026-11-10', kg: 83 }], '2026-11-30').err);   // nothing in the last 14 days
  assert.ok(needsFor(days, [{ date: '2026-11-30', kg: 83 }], '2026-11-30').err);   // one point, no earlier window
  assert.ok(needsFor(days.map(d => ({ ...d, n: 0 })), weights, '2026-11-30').err);   // no meals
  const swing = needsFor(days, [{ date: '2026-11-29', kg: 85 }, { date: '2026-11-30', kg: 82 }], '2026-11-30');
  assert.equal(swing.dKg, -1.5); assert.ok(swing.low.some(x => x.includes('ograniczona')));
});
test('autoGoal: the average weigh-in of the last 7 days decides cut / keep / bulk; macros from the chosen nutrient', () => {
  const today = '2026-11-30';
  const days = []; for (let k = '2026-11-01'; k < today; k = addDays(k, 1)) days.push({ k, kcal: 2500, n: 1 });
  const weights = []; let i = 0; for (let k = '2026-10-15'; k <= today; k = addDays(k, 1), i++) weights.push({ date: k, kg: Math.round((90 - 0.05 * i) * 100) / 100 });
  const last7 = weights.filter(w => w.date > addDays(today, -7)), kgNow = Math.round(last7.reduce((s, w) => s + w.kg, 0) / last7.length * 10) / 10;   // 87.85 -> 87.9
  const wg = normWGoal({ on: true, min: 78, max: 80, rate: 0.5, mode: 'c', p: 160, f: 70 });
  const r = autoGoal(wg, days, weights, today), tdee = Math.round(needsFor(days, weights, today).tdee);
  assert.equal(r.meta.tdee, tdee); assert.equal(r.meta.why, 'cut'); assert.equal(r.meta.kg, kgNow); assert.equal(r.meta.kgN, 7);
  assert.equal(r.kcal, Math.round((tdee - 550) / 10) * 10); assert.equal(r.p, 160); assert.equal(r.f, 70); assert.equal(r.c, Math.round((r.kcal - 640 - 630) / 4));
  assert.equal(r.meta.wDate, today);   // the weigh-in the goal was worked out from
  assert.ok(!autoGoal(wg, days, weights.filter(w => w.date < '2026-11-30'), today).err);   // yesterday's weigh-in is recent enough
  const noWeighIn = autoGoal(wg, days, weights.filter(w => w.date <= '2026-11-23'), today);   // none in the last 7 days
  assert.ok(noWeighIn.err); assert.equal(noWeighIn.needWeight, true);
  assert.equal(normWGoal({ rate: 0.33 }).rate, 0.3); assert.equal(normWGoal({ rate: '0,7' }).rate, 0.7); assert.equal(normWGoal({ rate: 3 }).rate, 1.5); assert.equal(normWGoal({}).rate, 0.5);
  assert.equal(normWGoal({ rate: 0.7 }).gain, 0.2); assert.equal(normWGoal({ rate: 0.7, gain: '0,3' }).gain, 0.3);   // older records have no gain rate
  const keep = autoGoal({ ...wg, min: 87, max: 89 }, days, weights, today);
  assert.equal(keep.meta.why, 'keep'); assert.equal(keep.kcal, Math.round(tdee / 10) * 10);   // near the middle (88): the needs
  assert.equal(keep.meta.rate, 0); assert.equal(keep.meta.toward, undefined);
  // inside the range but off its middle: a light deficit / surplus towards it, up to a quarter of the set pace at the edge
  const kgAvg = last7.reduce((s, w) => s + w.kg, 0) / last7.length;
  const upper = autoGoal({ ...wg, min: 86, max: 88.5 }, days, weights, today);   // mid 87.25, dead zone ±0.3125
  const upRate = Math.round(0.5 * 0.25 * (kgAvg - 87.25 - 0.3125) / (1.25 - 0.3125) * 1000) / 1000;
  assert.equal(upper.meta.why, 'keep'); assert.equal(upper.meta.toward, 'cut'); assert.equal(upper.meta.rate, upRate);
  assert.equal(upper.kcal, Math.round((tdee - upRate * 1100) / 10) * 10); assert.ok(upper.kcal < Math.round(tdee / 10) * 10);
  const lower = autoGoal({ ...wg, min: 87.5, max: 90 }, days, weights, today);   // mid 88.75: below it, the gain pace (0.2)
  const loRate = Math.round(0.2 * 0.25 * (88.75 - kgAvg - 0.3125) / (1.25 - 0.3125) * 1000) / 1000;
  assert.equal(lower.meta.toward, 'bulk'); assert.equal(lower.meta.rate, loRate); assert.equal(lower.kcal, Math.round((tdee + loRate * 1100) / 10) * 10);
  const narrow = autoGoal({ ...wg, min: 87.7, max: 88.1 }, days, weights, today);   // dead zone 0.2 = the whole half-width
  assert.equal(narrow.kcal, Math.round(tdee / 10) * 10); assert.equal(narrow.meta.toward, undefined);
  const bulk = autoGoal({ ...wg, min: 90, max: 92, mode: 'f', c: 300 }, days, weights, today);
  assert.equal(bulk.meta.why, 'bulk'); assert.equal(bulk.c, 300); assert.equal(bulk.kcal, Math.round((tdee + 220) / 10) * 10); assert.equal(bulk.meta.rate, 0.2);   // the gain rate (default 0.2), not the cut rate assert.equal(bulk.f, Math.round((bulk.kcal - 640 - 1200) / 9));
  assert.ok(autoGoal({ ...wg, max: null }, days, weights, today).err);
  // one low morning inside the range does not flip a cut to keep: the 7-day average stays above it
  const dip = autoGoal({ ...wg, min: 86, max: 87.5 }, days, [...weights.slice(0, -1), { date: today, kg: 87 }], today);
  assert.equal(dip.meta.why, 'cut');
  const low = autoGoal({ ...wg, rate: 1 }, days.map(d => ({ ...d, kcal: 1000 })), weights, today);
  assert.ok(low.kcal >= 1200 - 5);   // floor
});
test('BMI: value, WHO category, height kept in synced settings only when plausible', () => {
  const { bmiOf, bmiCat, normalizeState, defaultState } = lib;
  assert.equal(Math.round(bmiOf(80, 180) * 10) / 10, 24.7); assert.equal(bmiOf(80, null), null);
  assert.equal(bmiCat(18.4)[1], 'niedowaga'); assert.equal(bmiCat(18.5)[1], 'norma'); assert.equal(bmiCat(25)[1], 'nadwaga'); assert.equal(bmiCat(30)[1], 'otyłość');
  const st = defaultState('d');
  assert.equal(normalizeState({ ...st, settings: { ...st.settings, height: '180,4' } }).settings.height, 180);
  assert.equal(normalizeState({ ...st, settings: { ...st.settings, height: 18 } }).settings.height, undefined);
});
test('Analizy: workouts and sets per muscle group and by day, skipping warm-ups; records beat the best before the range', () => {
  const { rangeRecords } = lib;
  const group = { sq: 'uda-przod', bp: 'klatka', run: 'kardio' }, type = { sq: 'wr', bp: 'wr', run: 'c' };
  const S = (kg, reps, t) => ({ type: t || 'n', kg, reps, done: true });
  const W = (date, items) => ({ id: date, date, endedAt: 1, startedAt: 0, deleted: false, items: items.map(([ex, sets]) => ({ ex, sets })) });
  const ws = [
    W('2026-11-02', [['sq', [S(100, 5), S(100, 5)]]]),   // before the range: the best squat so far
    W('2026-11-30', [['sq', [S(60, 10, 'w'), S(110, 5), S(110, 5), S(110, 5), { type: 'n', kg: 120, reps: 5, done: false }]], ['bp', [S(80, 5), S(80, 5)]], ['run', [{ type: 'n', sec: 1800, km: 5, done: true }]]]),
    W('2026-12-07', [['bp', [S(75, 5)]]])
  ];
  const gc = lib.groupCounts(ws, ex => group[ex], '2026-11-30', '2026-12-13'), by = g => gc.find(x => x.g === g);
  assert.deepEqual([by('uda-przod').workouts, by('uda-przod').sets], [1, 3]);   // the warm-up and the set not done do not count
  assert.deepEqual([by('klatka').workouts, by('klatka').sets], [2, 3]); assert.equal(by('plecy').sets, 0); assert.ok(!gc.some(x => x.g === 'kardio'));
  const grid = lib.groupGrid(ws, ex => group[ex], '2026-11-30', '2026-12-07');
  assert.equal(grid.days.length, 8); assert.deepEqual(grid.rows.map(r => r.g), ['klatka', 'uda-przod', 'kardio']);   // EX_GROUPS order, only groups with sets
  assert.deepEqual(grid.rows[0].by, { '2026-11-30': 2, '2026-12-07': 1 });
  const rec = rangeRecords(ws, ex => type[ex], '2026-11-30', '2026-12-13');
  assert.deepEqual(rec.map(r => [r.ex, r.date]), [['sq', '2026-11-30']]);   // the bench press has nothing before the range to beat
  assert.ok(rec[0].e1rm > rec[0].prev);
});
test('Analizy: energy balance per day, planned, summed and in kg', () => {
  const b = lib.balanceSeries([{ k: 'a', kcal: 2000, counted: true }, { k: 'b', kcal: 2600, counted: true }, { k: 'c', kcal: 0, counted: false }, { k: 'd', kcal: 1800, counted: true }],
    [2500, 2500, 2500, null], [2000, 2000, 2000, 2000]);
  assert.deepEqual(b.map(x => x.bal), [-500, 100, null, null]); assert.deepEqual(b.map(x => x.plan), [-500, -500, -500, null]);
  assert.deepEqual(b.map(x => x.cum), [-500, -400, -400, -400]); assert.equal(b[1].kg, -400 / 7700);
});
test('Analizy: top foods with shares, the plan per weekday, regularity and streaks', () => {
  const { topFoods, planWeekdays, streaks } = lib;
  const E = (date, name, kcal, p, extra) => ({ id: date + name, date, name, brand: '', grams: 100, per100: { kcal, p, f: 0, c: 0 }, ...extra });
  const es = [E('2026-12-01', 'Ryż', 300, 6), E('2026-12-02', 'ryż ', 300, 6), E('2026-12-02', 'Kurczak', 200, 40), E('2026-12-02', 'Pizza', 900, 30, { planned: true }),
    E('2026-12-03', 'Chleb', 250, 8, { code: '590' }), E('2026-12-04', 'Chleb żytni', 250, 8, { code: '590' }), E('2026-11-01', 'Stare', 999, 9)];
  const t = topFoods(es, '2026-12-01', '2026-12-31', 'kcal');
  assert.deepEqual(t.map(x => [x.name, x.kcal, x.n, x.days]), [['Ryż', 600, 2, 2], ['Chleb', 500, 2, 2], ['Kurczak', 200, 1, 1]]);   // planned and out-of-range skipped; same name or code merged
  assert.ok(Math.abs(t.reduce((s, x) => s + x.kcalShare, 0) - 1) < 1e-9); assert.equal(topFoods(es, '2026-12-01', '2026-12-31', 'p')[0].name, 'Kurczak');
  const mc = [E('2026-12-01', 'Masło', 740, 1, { per100: { kcal: 740, p: 1, f: 80, c: 1 } }), E('2026-12-01', 'Ryż', 350, 7, { per100: { kcal: 350, p: 7, f: 0, c: 79 } })];
  const top = by => { const x = topFoods(mc, '2026-12-01', '2026-12-31', by)[0]; return [x.name, x[by], x[by + 'Share']]; };
  assert.deepEqual(top('f'), ['Masło', 80, 1]); assert.deepEqual(top('c'), ['Ryż', 79, 79 / 80]);
  const w = planWeekdays(new Map([['2026-12-07', 'ok'], ['2026-12-14', 'over'], ['2026-12-12', 'under'], ['2026-12-13', 'ok'], ['2026-12-21', 'ok']]));   // Mondays, Sat, Sun
  assert.deepEqual([w[0].ok, w[0].over, w[5].under, w[6].ok, w[2].ok], [2, 1, 1, 1, 0]);
  const s = streaks(new Set(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06']), new Set(['2026-12-01']), '2026-12-01', '2026-12-07', '2026-12-07');
  assert.equal(s.best, 3); assert.equal(s.cur, 3); assert.equal(s.total, 7); assert.equal(s.logged, 5 / 6); assert.equal(s.weighed, 1 / 6);   // today has nothing yet: not counted, the run up to yesterday
  assert.equal(streaks(new Set(), new Set(['2026-12-07']), '2026-12-07', '2026-12-07', '2026-12-07').weighed, 1);   // weighed today: today counts for weigh-ins
});
test('Analizy: what each product does to a day (ridge regression, bootstrap)', () => {
  const E = (date, name, kcal) => ({ id: date + name, date, name, brand: '', grams: 100, per100: { kcal, p: 0, f: 0, c: 0 } });
  // 70 days: noise ±150; pizza (900 kcal) on 8 days and those days end +1300 (it pulls more food along); twaróg on most days,
  // no effect; skyr on 12 days, days −250 though it has 150 kcal (it replaces other food); piwo always with pizza on 4 of its days
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const devs = [], es = [];
  for (let i = 0; i < 70; i++) {
    const k = addDays('2026-09-01', i), pizza = i % 9 === 3, skyr = i % 6 === 1, piwo = pizza && i % 2 === 1;
    devs.push({ k, dev: Math.round((rnd() - 0.5) * 300) + (pizza ? 1300 : 0) + (skyr ? -250 : 0) });
    if (i % 4) es.push(E(k, 'Twaróg', 200)); if (pizza) es.push(E(k, 'Pizza', 900)); if (skyr) es.push(E(k, 'Skyr', 150)); if (piwo) es.push(E(k, 'Piwo', 250));
  }
  const r = lib.foodEffects(es, devs, 3), by = n => r.foods.find(f => f.name === n);
  assert.equal(r.n, 70); assert.equal(by('Pizza').days, 8); assert.equal(by('Pizza').kcal, 900);
  assert.ok(by('Pizza').effect > 700 && by('Pizza').conf >= 0.95, 'pizza: ' + by('Pizza').effect);
  assert.equal(by('Pizza').own, 'more');
  assert.ok(Math.abs(by('Twaróg').effect) < 120, 'twaróg near 0: ' + by('Twaróg').effect);
  assert.ok(by('Skyr').effect < -100 && by('Skyr').own === 'less', 'skyr: ' + by('Skyr').effect);
  assert.ok(Math.abs(by('Piwo').effect) < by('Pizza').effect / 2, 'piwo shares little of the blame: ' + by('Piwo').effect); assert.equal(by('Piwo').with, 'Pizza'); assert.equal(by('Pizza').with, null);
  assert.deepEqual(lib.foodEffects(es, devs, 3).foods.map(f => f.conf), r.foods.map(f => f.conf));   // seeded: the same every time
  assert.equal(lib.foodEffects(es, devs.slice(0, 4), 3).foods.length, 0);   // too few days
});
test('Analizy: meals and macros on days on the plan vs off it', () => {
  const E = (date, meal, kcal, p, f, c) => ({ id: date + meal, date, meal, name: 'x', grams: 100, per100: { kcal, p, f, c } });
  const es = [E('d1', 'sniadanie', 400, 20, 10, 50), E('d1', 'obiad', 600, 40, 20, 60), E('d2', 'obiad', 800, 40, 20, 80), E('d3', 'kolacja', 1500, 30, 90, 120), E('d9', 'obiad', 999, 1, 1, 1)];
  const r = lib.planDayProfile(es, new Map([['d1', 'ok'], ['d2', 'ok'], ['d3', 'over']]));
  assert.equal(r.ok.n, 2); assert.equal(r.ok.meals.sniadanie, 200); assert.equal(r.ok.meals.obiad, 700); assert.equal(r.ok.meals.kolacja, 0);
  assert.equal(r.off.n, 1); assert.equal(r.off.meals.kolacja, 1500); assert.equal(r.ok.p, 50);
  assert.ok(Math.abs(r.off.share.f - 810 / (120 + 810 + 480)) < 1e-9); assert.ok(Math.abs(r.ok.share.p + r.ok.share.f + r.ok.share.c - 1) < 1e-9);
});
test('cardio: durations, distances and pace in each activity\'s units', () => {
  assert.equal(parseDuration('30'), 1800); assert.equal(parseDuration('30:15'), 1815); assert.equal(parseDuration('1:05:00'), 3900);
  assert.equal(parseDuration('7,5'), 450); assert.equal(parseDuration('abc'), null); assert.equal(parseDuration(''), null);
  assert.equal(durText(1815), '30:15'); assert.equal(durText(3900), '1:05:00');
  const run = cardioProfile('e:bieg'), bike = cardioProfile('e:rower'), row = cardioProfile('e:wioslarz'), swim = cardioProfile('e:plywanie');
  assert.equal(cardioPace(1800, 6, run), '5:00 /km');
  assert.equal(cardioPace(3600, 25, bike), '25,0 km/h');
  assert.equal(cardioPace(480, 2, row), '2:00 /500 m');
  assert.equal(cardioPace(1200, 1, swim), '2:00 /100 m');
  assert.equal(cardioPace(1800, null, run), '');
  assert.equal(distText(2, row), (2000).toLocaleString('pl-PL') + ' m'); assert.equal(distText(5.25, run), '5,25 km');
  const step = cardioProfile('e:stepper');   // floors, kept in set.fl
  assert.equal(step.dist, 'fl'); assert.equal(cardioPace(600, 30, step), '3,0 piętra/min');
  assert.equal(distText(1, step), '1 piętro'); assert.equal(distText(22, step), '22 piętra'); assert.equal(distText(25, step), '25 pięter'); assert.equal(distText(12, step), '12 pięter');
  assert.equal(cardioProfile('x:own', 'fl').dist, 'fl'); assert.equal(cardioProfile('e:stepper', 'km').pace, 'minkm');   // a custom exercise's own unit wins
  assert.equal(EX_BUILTIN.find(x => x.id === 'e:stepper').unit, 'fl');
  // floors: stats, best set, records and CSV
  const fx = id => id === 'e:stepper' ? 'c' : 'wr';
  const w1 = normalizeState({ schema: 1, entries: [], workouts: [{ id: 'a', date: '2026-11-01', name: 'S', endedAt: 1, items: [{ ex: 'e:stepper', sets: [{ sec: 600, fl: 30, done: true }] }] },
    { id: 'b', date: '2026-11-02', name: 'S', endedAt: 1, items: [{ ex: 'e:stepper', sets: [{ sec: 600, fl: 40, done: true }] }] }] });
  assert.equal(workoutStats(w1.workouts[1], fx).fl, 40); assert.equal(workoutStats(w1.workouts[1], fx).km, 0);
  assert.deepEqual(workoutRecords(w1, w1.workouts[1], fx), [{ ex: 'e:stepper', kind: 'fl', value: 40 }]);
  assert.ok(workoutsCSV(w1, () => 'Stepper').includes(';600;;40'));
  assert.ok(!('fl' in normalizeState({ schema: 1, entries: [], workouts: [{ id: 'c', date: '2026-11-03', items: [{ ex: 'e:bieg', sets: [{ sec: 1, km: 1 }] }] }] }).workouts[0].items[0].sets[0]));
});
test('autoGoal: no kcal goal while the needs are uncertain (first 14 days of tracking)', () => {
  const today = '2026-12-02', wg = normWGoal({ on: true, min: 80, max: 85, rate: 0.5, mode: 'c', p: 160, f: 80 });
  const days = []; for (let k = addDays(today, -63); k <= today; k = addDays(k, 1)) days.push(k >= '2026-12-01' ? { k, kcal: 2800, n: 5, e: 5 } : { k, kcal: 0, n: 0, e: 0 });
  const r = autoGoal(wg, days, [{ date: '2026-12-01', kg: 89.8 }, { date: today, kg: 90.3 }], today);
  assert.ok(r.err); assert.ok(r.uncertain); assert.equal(r.kcal, undefined);
});
test('needsFor: a noisy short trend is damped by its uncertainty, a clear long one is not', () => {
  const days = []; for (let k = '2026-11-01'; k <= '2026-11-30'; k = addDays(k, 1)) days.push({ k, kcal: 2800, n: 5 });
  // stable weight, 8 noisy weigh-ins (±0.3 kg): the fitted slope (0.4 kg/week, about its own uncertainty) is mostly noise
  const noisy = [89.8, 90.4, 89.7, 90.3, 90.0, 90.6, 89.9, 90.5].map((kg, i) => ({ date: addDays('2026-11-23', i), kg }));
  const r = needsFor(days, noisy, '2026-11-30');
  assert.equal(r.method, 'trend'); assert.ok(Math.abs(r.measured - 0.4) < 1e-9);
  assert.ok(r.dKg > 0 && r.dKg < r.measured * 0.6);   // counts a good deal less
  assert.ok(r.tdee > 2800 - 0.4 * 1100 + 150);   // undamped it would read ~2360 kcal
  // a clear 0.5 kg/week loss over 4 weeks of daily weigh-ins (small scatter) is kept almost fully
  const clear = []; for (let i = 0; i < 28; i++) clear.push({ date: addDays('2026-11-03', i), kg: Math.round((92 - i * 0.5 / 7 + (i % 3 - 1) * 0.2) * 10) / 10 });
  const c = needsFor(days, clear, '2026-11-30');
  assert.ok(c.dKg < -0.45 && c.dKg > -0.55);
});
test('needsSmart: start of tracking is uncertain, a cut holds the needs from before it for 14 days', () => {
  const K = '2026-11-30', span = (from, to, kcal) => { const o = []; for (let k = from; k <= to; k = addDays(k, 1)) o.push({ k, kcal, n: 3, e: 3 }); return o; };
  const empty = (from, to) => span(from, to, 0).map(d => ({ ...d, n: 0, e: 0 }));
  // steady 2800 kcal for long, then 2100 kcal from 11-20; weight flat before, then 2.5 kg of water in the first week
  const days = [...span(addDays(K, -63), '2026-11-19', 2800), ...span('2026-11-20', addDays(K, -1), 2100), { k: K, kcal: 0, n: 0, e: 0 }];
  const weights = [];
  for (let k = addDays(K, -63); k <= K; k = addDays(k, 1)) weights.push({ date: k, kg: k < '2026-11-20' ? 85 : 85 - Math.min(2.5, daysBetweenT('2026-11-20', k) * 0.4) });
  function daysBetweenT(a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); }
  assert.equal(intakeShift(days, K), '2026-11-20');
  assert.ok(needsFor(days, weights, K).tdee > 2900);   // the plain estimate reads the water as fat (true needs: 2800)
  const r = needsSmart(days, weights, K);
  assert.equal(r.held, '2026-11-20'); assert.equal(Math.round(r.tdee), 2800); assert.ok(!r.uncertain);
  // 21 days later the weight change counts from a week after the cut: flat weight at 2100 kcal -> needs 2100
  const K2 = addDays(K, 7), days2 = [...days.slice(0, -1), ...span(K, addDays(K2, -1), 2100)];
  const r2 = needsSmart(days2, weights.concat(span(addDays(K, 1), K2, 0).map(d => ({ date: d.k, kg: 82.5 }))), K2);
  assert.ok(!r2.held && r2.shift === '2026-11-20'); assert.equal(Math.round(r2.tdee), 2100);
  // tracking started 5 days ago after a long break: uncertain, even without an estimate
  const fresh = [...empty(addDays(K, -63), addDays(K, -6)), ...span(addDays(K, -5), addDays(K, -1), 2000), { k: K, kcal: 500, n: 0, e: 1 }];
  assert.equal(trackingStart(fresh, K), addDays(K, -5));
  assert.equal(needsSmart(fresh, weights, K).uncertain, addDays(K, -5));
  assert.equal(trackingStart(days, K), null);
  // today is the very first day: uncertain already (its entries count though the day is not finished)
  assert.equal(needsSmart([...empty(addDays(K, -63), addDays(K, -1)), { k: K, kcal: 500, n: 0, e: 1 }], weights, K).uncertain, K);
});
test('needsSmart: unrecorded holidays do not lower the needs', () => {
  const K0 = '2026-11-01', dd = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5), TRUE = 2500;
  // 2100 kcal a day recorded, true needs 2500; Dec 24-28 nothing (or only breakfast) recorded: +1 kg of fat and +1.5 kg of water, gone in 6 days
  const make = marked => { const days = [], weights = []; let fat = 85;
    for (let k = K0; k <= '2027-02-20'; k = addDays(k, 1)) {
      const hol = k >= '2026-12-24' && k <= '2026-12-28', since = dd('2026-12-28', k);
      const water = hol ? 0.3 * (dd('2026-12-24', k)) : since > 0 && since <= 6 ? 1.5 * (1 - since / 6) : 0;
      weights.push({ date: k, kg: fat + water + (dd(K0, k) % 3 - 1) * 0.2 });
      fat += hol ? 0.2 : (2100 - TRUE) / 7700;
      days.push(hol ? { k, kcal: marked ? 400 : 0, n: 0, e: marked ? 1 : 0 } : { k, kcal: 2100, n: 4, e: 4 });
    }
    return { days, weights }; };
  const at = (x, k, f) => f(x.days.filter(d => d.k >= addDays(k, -63) && d.k <= k), x.weights.filter(w => w.date <= k), k);
  for (const marked of [false, true]) {
    const x = make(marked); let plain = 0;
    for (let k = '2026-12-20'; k <= '2027-02-20'; k = addDays(k, 1)) {
      const r = at(x, k, needsSmart); assert.ok(!r.err && Math.abs(r.tdee - TRUE) < 160, k + ': ' + Math.round(r.tdee));
      plain = Math.max(plain, Math.abs(at(x, k, needsFor).tdee - TRUE));
    }
    assert.ok(plain > 500, 'plain ' + plain);   // without the correction the holiday weight reads as far lower needs
    const h = at(x, '2027-01-02', needsSmart); assert.deepEqual([h.held, h.gap.a, h.gap.b], ['2026-12-24', '2026-12-24', '2026-12-28']);
    const after = at(x, '2027-01-14', needsSmart); assert.ok(!after.held && after.gap);
  }
  // two unrecorded days (a weekend) hold nothing
  const w = make(false); w.days.forEach(d => { if (d.k >= '2026-12-24' && d.k <= '2026-12-28') Object.assign(d, d.k < '2026-12-26' ? {} : { kcal: 2100, n: 4, e: 4 }); });
  assert.ok(!at(w, '2027-01-02', needsSmart).gap);
});
test('oddDays: a finished day far under the usual is asked about, unless it was marked', () => {
  const days = []; for (let i = 0; i < 20; i++) days.push({ k: addDays('2026-12-01', i), kcal: 2000 + i * 10, n: 3 });
  days[5].kcal = 400; days[9].kcal = 1300; days[12] = { ...days[12], kcal: 100, n: 0 };
  assert.deepEqual(oddDays(days).map(d => [d.k, d.kcal]), [['2026-12-06', 400]]);
  assert.equal(oddDays(days, new Set(['2026-12-06'])).length, 0);
  assert.equal(oddDays(days.slice(0, 7)).length, 0);   // too few days to tell what is usual
});
test('dayMarks: normalized, merged per record, kept in a report', () => {
  const d = (date, updatedAt, part, extra = {}) => ({ id: 'd:' + date, date, part, createdAt: 1, updatedAt, deleted: false, ...extra });
  const a = normalizeState({ ...st([]), dayMarks: [d('2026-11-10', 1, true), { id: 'x', date: 'zła' }] }), b = normalizeState({ ...st([]), dayMarks: [d('2026-11-10', 2, false), d('2026-12-24', 1, true)] });
  assert.equal(a.dayMarks.length, 1); assert.equal(normalizeState(st([])).dayMarks.length, 0);
  const m = mergeStates(a, b); assert.deepEqual(m.dayMarks.map(x => [x.date, x.part]), [['2026-11-10', false], ['2026-12-24', true]]);
  assert.deepEqual(trimExport(m, '2026-12-01', '2026-12-31').dayMarks.map(x => x.date), ['2026-11-10', '2026-12-24']);
});
test('mealSizes: kcal or a macro per meal; a meal without the macro counts as 0', () => {
  const E = (date, p, kcal) => entry(date + p, 1, { date, per100: { kcal, p, f: 0, c: 0 } }), es = [E('2026-12-01', 30, 500), E('2026-12-02', 0, 300)];
  assert.equal(mealSizes(es, '2026-12-01', '2026-12-31').obiad.mean, 400);
  const p = mealSizes(es, '2026-12-01', '2026-12-31', null, 'p').obiad; assert.deepEqual([p.n, p.mean, p.min, p.max], [2, 15, 0, 30]);
  assert.equal(mealSizes(es, '2026-12-01', '2026-12-31', new Set(['2026-12-02'])).obiad.n, 1);
});
const P = (name, kcal, p, f, c, extra = {}) => ({ name, brand: '', code: null, customId: null, per100: { kcal, p, f, c }, ...extra });
test('diet: every built-in product has groups, the name rules point at existing ones', () => {
  const ids = new Map(DIET_BUILTIN.trim().split(/[\n|]/).map(l => { const x = l.trim().split(' '); return [x[0], x]; }));
  for (const f of ['basic_pl', 'restaurants_pl']) { const d = JSON.parse(readFileSync(new URL('../data/' + f + '.json', import.meta.url), 'utf8')), F = k => d.fields.indexOf(k);
    for (const r of d.rows) { const x = ids.get(r[0]); assert.ok(x, 'no groups: ' + r[0]); if (x.length > 2) { assert.equal(x.length, 6, r[0]); assert.ok(+x[2] <= r[F('f')] + 0.05, 'sat > fat ' + r[0]); assert.ok(+x[3] <= r[F('c')] + 0.5, 'sugar > carbs ' + r[0]); } } }
  for (const [re, c] of DIET_NAMES) { assert.ok(re instanceof RegExp); if (c[0] === '=') assert.ok(ids.has(c.slice(1)), c); else assert.ok(Object.keys(parseComp(c)).length, c); }
});
test('diet: products recognised by name', () => {
  const m = n => { const r = dietByName(n); if (!r) return null; const c = parseComp(r.g); return Object.keys(c).sort((a, b) => c[b] - c[a])[0]; };
  const T = { 'Pierś z kurczaka': 'D', 'Szynka z piersi kurczaka': 'X', 'Kiełbasa śląska': 'X', 'Bułka z dynią': 'G', 'Chleb żytni': 'W', 'Chleb pszenno żytni': 'G', 'Makaron pełnoziarnisty': 'W', 'Oliwa z oliwek': 'Z', 'Oliwki zielone': 'V', 'Masło orzechowe': 'N', 'Masło': 'B', 'Serek wiejski': 'M', 'Ser żółty': 'K',
    'Sernik': 'S', 'Herbatniki': 'S', 'Herbata zielona': 'I', 'Mutti Drobno Siekane Pomidory w Puszce': 'V', 'Fasolka szparagowa': 'V', 'Fasola czerwona': 'L', 'Czekolada z orzechami': 'S', 'Łosoś wędzony': 'O', 'Filet z dorsza': 'H', 'Piwo bezalkoholowe': 'I', 'Piwo jasne': 'A', 'Sok pomidorowy': 'V', 'Sok jabłkowy': 'J', 'Bigos': 'V', 'Zxqw': null };
  for (const n in T) assert.equal(m(n), T[n], n);
});
test('diet: amounts and sugar as the recommendations count them', () => {
  const g = (e, row, u) => dietFood(e, row || null, u);
  assert.ok(Math.abs(g(P('Ryż biały gotowany', 130, 2.7, 0.3, 28)).g.G - 37) < 5);          // cooked → dry
  assert.equal(g(P('Soczewica czerwona', 340, 24, 1, 57)).g.L, 250);                       // dry → cooked
  assert.equal(g(P('Jabłko', 52, 0.3, 0.2, 14)).sug, 0); assert.equal(g(P('Cukier', 400, 0, 0, 100)).sug, 70);
  const yo = g(P('Jogurt truskawkowy', 90, 3, 2.5, 14, { code: '1' }), { g: 'M', sat: 1.6, sug: 13, salt: 0.1, fib: 0 }); assert.equal(yo.sug, 8); assert.equal(yo.src, 'label');
  assert.equal(g(P('Kiełbasa', 300, 13, 27, 1, { code: '2' }), { g: 'R' }).main, 'X');      // the name corrects the database's category
  assert.equal(g(P('Żelki o smaku jabłka', 340, 5, 0, 78, { code: '3' }), { g: 'S' }).main, 'S');
  assert.equal(g(P('Zxqw', 200, 1, 1, 40)).src, null); assert.equal(g(P('Zxqw', 200, 1, 1, 40), null, 'V').main, 'V');
});
test('diet: rules judged from the diary, only full days, unknown food is not a failure', () => {
  const day = (d, list) => list.map(([p, grams], i) => ({ ...p, id: d + i, date: d, meal: 'obiad', grams, deleted: false })), D = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
  const veg = P('Pomidor', 20, 1, 0.2, 4), fish = P('Łosoś', 200, 20, 13, 0), ham = P('Szynka', 110, 20, 3, 1), x = P('Zxqw', 300, 5, 5, 50), food = e => dietFood(e, null);
  const es = D.flatMap((d, i) => day(d, [[veg, 450], [ham, 100], ...(i === 0 ? [[fish, 210]] : [])])).concat(day('2026-12-08', [[ham, 5000]]));
  const st = dietStats(es, new Set(D), food), R = id => Object.fromEntries(evalDiet(id, st).map(r => [r.id, r])), t = R('talerz');
  assert.equal(st.days, 7); assert.equal(Math.round(t.vf.val), 450); assert.equal(t.vf.state, 'ok');
  assert.equal(Math.round(t.fish.val), 210); assert.equal(t.fish.state, 'ok'); assert.equal(Math.round(t.red.val), 700); assert.equal(t.red.state, 'bad'); assert.equal(t.red.top[0].food.name, 'Szynka'); assert.equal(t.nuts.state, 'bad');
  assert.equal(Math.round(R('med').oily.val * 10), 21);
  const u = Object.fromEntries(evalDiet('talerz', dietStats(es.concat(D.flatMap(d => day(d, [[x, 1000]]))), new Set(D), food)).map(r => [r.id, r]));
  assert.equal(u.nuts.state, null); assert.equal(u.eggs.state, null); assert.equal(u.vf.state, 'ok'); assert.equal(u.red.state, 'bad');   // what is already certain stays
  assert.equal(dietStats(es, new Set(), food), null);
  for (const id in DIETS) for (const k of [1500, 2000, 2800]) for (const r of DIETS[id].rules(k)) assert.ok((r.min != null) !== (r.max != null) && r.label, id + r.id);
});
test('diet: easily digestible goes by the list of products to avoid', () => {
  const h = (n, kcal, f, extra) => dietFood(P(n, kcal, 5, f, 4, extra), null).heavy;
  const T = [['Kapusta kiszona', 20, 0, 'veg'], ['Papryka czerwona', 30, 0, 'veg'], ['Fasola czerwona', 110, 1, 'leg'], ['Orzechy włoskie', 650, 65, 'nuts'], ['Chleb żytni razowy', 230, 1, 'whole'], ['Kiełbasa śląska', 300, 27, 'meat'], ['Łosoś wędzony', 180, 10, 'meat'], ['Frytki', 290, 14, 'fry'], ['Pomarańcza', 47, 0, 'fruit'],
    ['Ser żółty', 350, 27, 'cheese'], ['Mleko 3,2%', 60, 3.2, 'cheese'], ['Czekolada mleczna', 540, 30, 'sweet'], ['Kawa czarna', 2, 0, 'drink'], ['Piwo jasne', 43, 0, 'drink']];
  for (const [n, k, f, w] of T) assert.ok(h(n, k, f).includes(w), n + ': ' + h(n, k, f));
  for (const [n, k, f] of [['Marchew', 35, 0], ['Banan', 97, 0], ['Bułka pszenna', 280, 2], ['Pierś z kurczaka', 110, 2], ['Szynka gotowana', 110, 3], ['Kasza jaglana', 350, 3], ['Tofu naturalne', 120, 7], ['Twaróg chudy', 90, 0.5], ['Ogórek kiszony', 12, 0], ['Oliwa z oliwek', 900, 100], ['Herbata', 1, 0], ['Zupa ogórkowa', 40, 1.5]]) assert.deepEqual(h(n, k, f), [], n);
  const es = ['01', '02', '03', '04', '05', '06', '07'].flatMap((d, i) => [{ ...P('Banan', 97, 1, 0, 23), id: 'a' + i, date: '2026-12-' + d, meal: 'obiad', grams: 100 }].concat(i < 3 ? [{ ...P('Piwo jasne', 43, 0, 0, 4), id: 'b' + i, date: '2026-12-' + d, meal: 'kolacja', grams: 500 }] : []));
  const st = dietStats(es, new Set(es.map(e => e.date)), e => dietFood(e, null)), L = Object.fromEntries(evalDiet('lekko', st).map(r => [r.id, r])), C = Object.fromEntries(evalDiet('lipid', st).map(r => [r.id, r]));
  assert.equal(L.drink.val, 3); assert.equal(L.drink.state, 'bad'); assert.equal(L.leg.state, 'ok'); assert.equal(L.meals.state, 'bad'); assert.equal(C.alc.state, 'bad'); assert.ok(isFinite(C.alc.gap));
});
test('diet: a portion of curd cheese is 80 g, of skyr or milk a glass', () => {
  const v = (n, grams, id = 'nadc') => { const es = ['01', '02', '03', '04', '05'].map(d => ({ ...P(n, 95, 17, 0.5, 4), id: d, date: '2026-12-' + d, meal: 'obiad', grams })); return evalDiet(id, dietStats(es, new Set(es.map(e => e.date)), e => dietFood(e, null))).find(r => r.id === 'dairy').val; };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.06, a + ' ' + b);
  near(v('Twaróg chudy', 160), 2); near(v('Serek wiejski', 80), 1); near(v('Skyr naturalny', 240), 1); near(v('Skyr tiramisu', 240), 1); near(v('Twaróg chudy', 80, 'dash'), 1); near(v('Twaróg chudy', 80, 'med'), 1);
});
test('diet: amounts and values checked against real products', () => {
  const near = (a, b, d = 0.06) => assert.ok(Math.abs(a - b) <= d, a + ' ' + b), row = o => ({ g: '', sat: null, sug: null, salt: null, fib: null, guess: true, ...o });
  const pump = dietFood(P('Pumpernikiel', 177, 4.4, 1.1, 32.6), null); assert.equal(pump.g.W, 100); near(pump.salt, 1.1);
  assert.equal(dietFood(P('Ryż gotowany biały', 145, 3, 0.3, 32), null).g.G, 41); assert.equal(dietFood(P('Hummus', 286, 8, 20, 15), null).g.L, 100); assert.equal(dietFood(P('Soczewica zielona', 317, 24, 1, 50), null).g.L, 250);
  assert.equal(dietFood(P('Jogurt naturalny', 60, 4.3, 2, 6.2), null).sug, 0); assert.ok(dietFood(P('Serek waniliowy', 137, 7, 6, 14), null).sug > 5); assert.equal(dietFood(P('Makaron', 351, 14, 1, 70), null).sug, 0);
  near(dietFood(P('Sos sojowy', 60, 10, 0, 5), null).salt, 16); near(dietFood(P('Kapusta kiszona', 18, 1, 0, 3), row({ salt: 0.04 })).salt, 1.6, 0.2); near(dietFood(P('Winogrona czerwone', 69, 0.7, 0.2, 18), null).fib, 1); near(dietFood(P('Jabłko Granny Smith', 58, 0, 0, 13), null).fib, 2.2);
  assert.equal(dietFood(P('Chipsy paprykowe', 520, 6, 30, 52), row({ g: 'P', guess: false })).main, 'Y'); assert.equal(dietFood(P('Bursztyn', 383, 27, 30, 1), null).main, 'K');
  const rule = (diet, id, n, grams, ...per) => { const es = ['01', '02', '03', '04', '05', '06', '07'].map(d => ({ ...P(n, ...per), id: d, date: '2026-12-' + d, meal: 'obiad', grams })); return evalDiet(diet, dietStats(es, new Set(es.map(e => e.date)), e => dietFood(e, null))).find(r => r.id === id).val; };
  near(rule('talerz', 'red', 'Schab', 100, 142, 21, 6, 0), 490, 1); near(rule('talerz', 'red', 'Schab pieczony', 100, 142, 21, 6, 0), 700, 1); near(rule('talerz', 'red', 'Szynka', 100, 110, 20, 3, 1), 700, 1);
  near(rule('nadc', 'meat', 'Pierś z kurczaka', 129, 98, 21, 1, 0), 1); near(rule('nadc', 'nuts', 'Siemię lniane', 15, 511, 20, 40, 3), 7, 0.1); near(rule('nadc', 'nuts', 'Orzechy włoskie', 43, 654, 15, 65, 7), 7, 0.1);
});
test('diet: easily digestible also limits the share of fat', () => {
  const es = ['01', '02', '03', '04', '05'].map(d => ({ ...P('Kurczak', 200, 20, 10, 0), id: d, date: '2026-12-' + d, meal: 'obiad', grams: 100 })), r = evalDiet('lekko', dietStats(es, new Set(es.map(e => e.date)), e => dietFood(e, null))).find(r => r.id === 'fat');
  assert.equal(Math.round(r.val), 45); assert.equal(r.state, 'bad');
});
test('diet: limits of fat and saturated fat in every diet', () => {
  const m = {}; for (const id in DIETS) { const r = DIETS[id].rules(2000), g = k => (r.find(x => x.id === k) || {}).max; m[id] = [g('fat'), g('sat')]; assert.equal(new Set(r.map(x => x.id)).size, r.length); }
  assert.deepEqual(m, { talerz: [35, undefined], who: [30, 10], dash: [27, 6], med: [undefined, 10], nadc: [undefined, 10], lipid: [30, 7], lekko: [30, 10] });
});
test('dayNutrients: limits of the chosen diet, else of WHO, in grams for the day', () => {
  const es = [{ ...P('Ser żółty', 350, 25, 27, 0), id: 'a', date: '2026-12-01', meal: 'obiad', grams: 100 }], st = dietStats(es, new Set(['2026-12-01']), e => dietFood(e, null)), by = (d, k) => Object.fromEntries(lib.dayNutrients(st, d, k).map(r => [r.id, r]));
  const w = by('who', 1800); assert.equal(w.sat.target, 20); assert.equal(w.sug.target, 45); assert.equal(w.fib.state, 'under'); assert.equal(w.sat.state, 'ok'); assert.equal(w.salt.state, 'ok');
  assert.equal(by('lipid', 1800).sat.target, 14); assert.equal(by('lipid', 1800).sat.state, 'over'); assert.equal(by('dash', 1800).salt.target, 5.8);
  assert.equal(by('dash', 1800).sug.who, true); assert.equal(by('talerz', 0).sat.target.toFixed(1), (35 / 9).toFixed(1));
});
test('foodGroups: corrections normalized, merged, only those used go to a report', () => {
  const g = (k, group, updatedAt, deleted = false) => ({ id: 'g:' + k, group, updatedAt, deleted }), e = entry('1', 1, { name: 'Bigos domowy', date: '2026-11-28' });
  const a = normalizeState({ ...st([e]), foodGroups: [g(dietKey(e), 'V', 1), g('n:inne', 'S', 1), g('n:zle', 'XX', 1), { id: 'zle' }] }), b = normalizeState({ ...st([]), foodGroups: [g(dietKey(e), 'X', 2)] });
  assert.equal(a.foodGroups.length, 2); assert.equal(mergeStates(a, b).foodGroups.find(x => x.id === 'g:n:bigos domowy').group, 'X');
  assert.deepEqual(trimExport(a, '2026-11-01', '2026-11-30').foodGroups.map(x => x.id), ['g:n:bigos domowy']);
});
test('wipe: records removed, old data does not come back from a merge, an import after it does', () => {
  const S = (entries, extra = {}) => normalizeState({ ...st(entries), ...extra });
  const wiped = S([entry('new', 300)], { settings: { goals: { kcal: 2000, p: 1, f: 1, c: 1 }, wipedAt: 200, updatedAt: 200 } });
  assert.equal(wiped.settings.wipedAt, 200);   // kept by normalizeState
  const drive = S([entry('a', 5), entry('b', 150, { deleted: true }), entry('c', 250)]);   // the Drive file / another device
  const m = mergeStates(wiped, drive);
  assert.deepEqual(m.entries.map(e => e.id).sort(), ['c', 'new']);   // a, b (older than the wipe) are gone, tombstones too
  assert.equal(m.settings.wipedAt, 200);
  assert.equal(mergeStates(drive, wiped).settings.wipedAt, 200);   // whichever settings win, the wipe survives
  // importing a backup after the wipe: its records are new to this device
  const file = S([entry('a', 5), entry('b', 5)]);
  importForWipe(wiped, file, 1000);
  assert.deepEqual(mergeStates(wiped, file).entries.filter(e => !e.deleted).map(e => e.id).sort(), ['a', 'b', 'new']);
  // no wipe: nothing filtered, a newer local deletion still wins
  const noWipe = S([entry('a', 100, { deleted: true })]), f2 = S([entry('a', 5)]);
  importForWipe(noWipe, f2, 1000);
  assert.equal(mergeStates(noWipe, f2).entries[0].deleted, true);
});
test('weights: one per day, the newest change wins (app and Fitatu ids for the same day)', () => {
  const w = (id, date, kg, u, del = false) => ({ id, date, kg, createdAt: 1, updatedAt: u, deleted: del });
  const ws = [w('fitatu-w-2026-11-20', '2026-11-20', 80, 10), w('w:2026-11-20', '2026-11-20', 79.5, 20), w('w:2026-11-19', '2026-11-19', 80.2, 5),
    w('fitatu-w-2026-11-18', '2026-11-18', 81, 10), w('w:2026-11-18', '2026-11-18', 70, 30, true)];
  assert.deepEqual(dayWeights(ws).map(x => [x.date, x.kg]), [['2026-11-18', 81], ['2026-11-19', 80.2], ['2026-11-20', 79.5]]);
});
test('qrEncode: size per version, finder patterns, capacity limits', () => {
  const q1 = qrEncode('HELLO');
  assert.equal(q1.ver, 1); assert.equal(q1.size, 21);
  for (const [x, y] of [[0, 0], [6, 0], [0, 6], [20, 0], [0, 20], [3, 3]]) assert.equal(q1.dark(x, y), true);   // finder corners and centres
  assert.equal(q1.dark(1, 1), false); assert.equal(q1.dark(7, 7), false);   // finder ring, separator
  assert.equal(qrDataCodewords(1, 'L'), 19); assert.equal(qrDataCodewords(40, 'L'), 2956); assert.equal(qrDataCodewords(40, 'M'), 2334);
  const big = qrEncode('x'.repeat(2953)); assert.equal(big.ver, 40); assert.equal(big.size, 177);
  assert.equal(qrEncode('x'.repeat(2954)), null);
  const url = qrEncode('https://example.org/caltrack/#share=' + 'A'.repeat(600)); assert.ok(url.ver > 10 && url.ver < 25);
});
test('training: band sets keep their colour; assisted: lighter band (or none) wins, resisted: heavier band wins', () => {
  const b = (band, reps) => ({ type: 'n', band, reps, done: true });
  const st = normalizeState({ ...defaultState('A'), workouts: [{ id: 'w', date: '2026-12-01', items: [{ ex: 'e:podciag-guma', sets: [b('niebieska', 8), b('zla', 5)] }] }] });
  const sets = st.workouts[0].items[0].sets;
  assert.equal(sets[0].band, 'niebieska'); assert.ok(!('band' in sets[1]));   // unknown colours dropped
  assert.equal(bestSet([b('niebieska', 10), b('zolta', 6)], 'ba').band, 'zolta');
  assert.equal(bestSet([b('niebieska', 10), b(undefined, 3)], 'ba').band, undefined);
  assert.equal(bestSet([b('niebieska', 10), b('zolta', 20)], 'bo').band, 'niebieska');
  assert.ok(EX_BUILTIN.some(x => x.id === 'e:triceps-guma' && x.type === 'bo') && EX_BUILTIN.some(x => x.id === 'e:face-pull-guma'));
});
test('training: own bands sync in settings (sanitised), sets keep their keys', () => {
  const st = normalizeState({ ...defaultState('A'), settings: { bands: [{ k: 'c:abc123', name: ' różowa <b>15</b> ', color: '#E05297' }, { k: 'zly', name: 'x' }, { k: 'c:abc123', name: 'dup' }] },
    workouts: [{ id: 'w', date: '2026-12-01', items: [{ ex: 'e:triceps-guma', sets: [{ band: 'c:abc123', reps: 10, done: true }] }] }] });
  assert.deepEqual(st.settings.bands, [{ k: 'c:abc123', name: 'różowa b15/b', color: '#e05297' }]);
  assert.equal(st.workouts[0].items[0].sets[0].band, 'c:abc123');
  assert.deepEqual(normalizeState(st).settings.bands, st.settings.bands);
});
test('Analiza AI: the Markdown file has the context, task and only the data chosen; saved prompts sync in settings', () => {
  const s = normalizeState({ ...defaultState('A'),
    settings: { aiPrompts: [{ id: 'p1', name: ' Nogi ', text: ' Porównaj tygodnie ' }, { id: 'p2', name: 'pusty', text: '  ' }, { id: 'p1', name: 'dup', text: 'x' }] },
    entries: [entry('a', 1, { date: '2026-12-01', meal: 'sniadanie', name: 'Owsianka', grams: 80, portion: { u: 'g', n: 80 } }), entry('b', 1, { date: '2026-12-01', meal: 'obiad', planned: true }), entry('c', 1, { date: '2026-11-01' })],
    weights: [{ id: 'w1', date: '2026-11-30', kg: 80 }, { id: 'w2', date: '2026-12-01', kg: 79 }],
    workouts: [{ id: 'w', date: '2026-12-02', name: 'Góra', startedAt: 0, endedAt: 3600000, items: [
      { ex: 'e:wyc-sztanga-plaska', sets: [{ type: 'w', kg: 40, reps: 10, done: true }, { kg: 80, reps: 8, done: true }, { kg: 85, reps: 5, done: false }] },
      { ex: 'e:podciag-guma', sets: [{ band: 'czerwona', reps: 8, done: true }, { band: 'none', reps: 3, type: 'f', done: true }] }] }],
    plans: [{ id: 'pl', name: 'Push', items: [{ ex: 'e:wyc-sztanga-plaska', sets: 4, rmin: 6, rmax: 8, kg: 80, rest: 150 }] }] });
  assert.deepEqual(s.settings.aiPrompts, [{ id: 'p1', name: 'Nogi', text: 'Porównaj tygodnie' }]);
  assert.deepEqual(normalizeState(s).settings.aiPrompts, s.settings.aiPrompts);
  const all = { meals: true, weights: true, goals: true, workouts: true, plans: true };
  const { md, counts } = aiReport(s, { from: '2026-11-30', to: '2026-12-02', scopes: all, task: { title: 'T', text: 'Zrób to' }, today: '2026-12-02', bandOrder: ['zolta', 'czerwona'] });
  for (const h of ['## Kontekst (instrukcja systemowa)', '## Zadanie', '**T**', 'Zrób to', '## Jak czytać dane', '## Cele', '## Dzień po dniu', '## Posiłki', '## Treningi', '## Plany treningowe', 'Moje gumy od najlżejszej do najmocniejszej: żółta, czerwona.'])
    assert.ok(md.includes(h), h);
  assert.ok(md.includes('- Owsianka, 80 g: 80 kcal, B 0.8'), 'entry line');
  assert.ok(!md.includes('Pb'), 'planned entry left out');
  assert.ok(md.includes('analitykiem dietetyczno-treningowym') && md.includes('[niepotwierdzone]'));   // the role, and guesses marked as such
  const ean = aiReport(normalizeState({ ...defaultState('A'), entries: [entry('e', 1, { date: '2026-12-01', code: '5900864784724', name: 'Jogurt' })] }), { from: '2026-12-01', to: '2026-12-01', scopes: { meals: true }, task: { text: 'x' } }).md;
  assert.ok(ean.includes('- Jogurt [EAN 5900864784724], 100 g'), 'barcode for Open Food Facts');
  assert.ok(!md.includes('2026-11-01'), 'outside the range');
  assert.ok(md.includes('| 2026-11-30 | pn | – | – | – | – | brak zapisu |'), 'an empty day says so');
  assert.ok(md.includes('R 40×10 · 80×8, 1RM ≈ 101 kg'), 'warm-up mark, not-done set dropped, e1RM');
  assert.ok(md.includes('Podciąganie z asystą gumy (plecy, guma, asysta): czerwona×8 · bez gumy×3 U'), 'bands');
  assert.ok(md.includes('Serie robocze: 3, objętość 640 kg.'), 'work sets without the warm-up');
  assert.ok(md.includes(': 4 × 6–8, start 80 kg, przerwa 2:30'), 'plan item');
  assert.deepEqual([counts.entries, counts.weights, counts.workouts, counts.plans, counts.days], [1, 2, 1, 1, 3]);
  const only = aiReport(s, { from: '2026-11-30', to: '2026-12-02', scopes: { workouts: true }, task: { text: 'x' } }).md;
  for (const h of ['## Posiłki', '## Cele', '## Plany', 'waga', 'Owsianka']) assert.ok(!only.includes(h), 'not chosen: ' + h);
  assert.ok(AI_DIRS.length >= 5 && AI_DIRS.length <= 8);
});
// A simulated person following the automatic goal for 330 days: true needs 600 + 22 kcal per kg, eats the goal ±120 kcal
// (sd), weighs in every morning (±0.35 kg of noise, plus water and glycogen that follow the diet: ~1 kg per 650 kcal of
// deficit), 3 weeks of usual eating before the weight goal is switched on; a new goal is taken when it differs by 50 kcal or
// more (as runAutoGoal). Seeded, so the same every run. The thresholds leave room around what the algorithm does now
// (in brackets: the worst of seeds 1–3); they catch a change that stops it reaching the range, keeping it there, steering it
// to the middle (the old "only the needs inside the range" ends 1.0 / 0.6 kg off it) or estimating the needs.
function simulateGoal({ kg0, wg, days: N = 330, seed }) {
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  wg = normWGoal(wg);
  const burn = kg => 600 + 22 * kg, base = Math.round(burn(kg0) / 10) * 10, start = '2026-01-01';
  let tissue = kg0, water = 0, goal = null, changes = 0;
  const days = [], weights = [], log = [];
  for (let i = 0; i < N; i++) {
    const k = addDays(start, i);
    weights.push({ date: k, kg: Math.round((tissue + water + gauss() * 0.35) * 10) / 10 });
    if (i >= 21) {
      const r = autoGoal(wg, days.filter(d => d.k >= addDays(k, -63)).concat([{ k, kcal: 0, n: 0, e: 0 }]), weights, k);
      if (!r.err && (goal == null || Math.abs(r.kcal - goal) >= 50)) { if (goal != null) changes++; goal = r.kcal; }
    }
    const target = goal ?? base, intake = Math.round(target + gauss() * 120);
    days.push({ k, kcal: intake, n: 1, e: 1 });
    tissue += (intake - burn(tissue)) / 7700;
    water += (0.0015 * (target - base) - water) / 4;
    const l7 = weights.slice(-7);
    log.push({ avg: l7.reduce((s, w) => s + w.kg, 0) / l7.length, goal: target, burn: burn(tissue) });
  }
  return { log, changes };
}
test('autoGoal simulation: a cut and a bulk reach the range, stay in it near its middle, the goal near the true needs', () => {
  const scen = [
    { name: 'cut', kg0: 92, wg: { on: true, min: 80, max: 83, rate: 0.5, gain: 0.25, mode: 'c', p: 160, f: 70 }, enterBy: 175 },   // (149)
    { name: 'bulk', kg0: 71, wg: { on: true, min: 74, max: 76, rate: 0.5, gain: 0.25, mode: 'c', p: 140, f: 70 }, enterBy: 120 }   // (84)
  ];
  for (const s of scen) {
    const mid = (s.wg.min + s.wg.max) / 2, half = (s.wg.max - s.wg.min) / 2, offs = [];
    for (const seed of [1, 2, 3]) {
      const { log, changes } = simulateGoal({ kg0: s.kg0, wg: s.wg, seed }), at = s.name + ' seed ' + seed + ': ';
      const enter = log.findIndex(d => d.avg >= s.wg.min && d.avg <= s.wg.max);
      assert.ok(enter >= 0 && enter <= s.enterBy, at + 'the 7-day average reaches the range by day ' + s.enterBy + ' (day ' + enter + ')');
      const tail = log.slice(-120);   // the last 4 months: settled
      assert.ok(tail.every(d => d.avg >= s.wg.min - 0.3 && d.avg <= s.wg.max + 0.3), at + 'stays in the range (±0.3 kg)');
      offs.push(Math.abs(tail.reduce((t, d) => t + d.avg, 0) / tail.length - mid));
      const err = tail.reduce((t, d) => t + Math.abs(d.goal - d.burn), 0) / tail.length;
      assert.ok(err < 130, at + 'the goal is on average within 130 kcal of the true needs (' + Math.round(err) + ', now ≤ 94)');
      assert.ok(Math.min(...log.slice(21).map(d => d.goal)) >= 1200, at + 'never below the 1200 kcal floor');
      assert.ok(changes <= 140, at + 'the goal changes at most 140 times in 330 days (' + changes + ', now ≤ 122)');
    }
    const off = offs.reduce((t, x) => t + x, 0) / offs.length;
    assert.ok(off < 0.45 * half, s.name + ': on average ' + off.toFixed(2) + ' kg from the middle, under ' + (0.45 * half).toFixed(2) + ' (now 0.50 / 0.14)');
  }
});
test('demoState: 12 weeks ending today, deterministic, valid exercises, weight moving the way of the variant', () => {
  const { demoState, DEMO_VARIANTS, EX_BUILTIN, goalAt, sumEntries } = lib, today = '2026-12-12', ids = new Set(EX_BUILTIN.map(x => x.id));
  for (const [v] of DEMO_VARIANTS) {
    const s = demoState(v, today, 13 * 60);
    assert.deepEqual(JSON.parse(JSON.stringify(demoState(v, today, 13 * 60))), JSON.parse(JSON.stringify(s)), v + ': same data every time');
    assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))), s, v + ': already normalized');
    const dates = [...s.entries, ...s.weights, ...s.workouts].map(x => x.date).sort();
    assert.equal(dates[0], addDays(today, -83)); assert.equal(dates.at(-1), today);
    assert.ok(s.entries.some(e => e.date === today && e.meal === 'sniadanie'), v + ': breakfast logged today');
    assert.ok(!s.workouts.some(w => w.date === today), v + ': no workout today yet');
    for (const w of s.workouts) for (const it of w.items) assert.ok(ids.has(it.ex), v + ': unknown exercise ' + it.ex);
    for (const w of s.workouts) assert.ok(s.plans.some(p => p.id === w.planId), v + ': workout from a plan');
    assert.ok(s.workouts.length >= 28, v + ': ' + s.workouts.length + ' workouts');
    // the kcal goal: none the first 14 days, then from autoGoal; most logged days within ±5 % of it
    assert.ok(goalAt(s, addDays(today, -80)) == null || goalAt(s, addDays(today, -80)).none);
    assert.ok(goalAt(s, today).kcal > 1500);
    const by = {}; for (const e of s.entries) (by[e.date] ||= []).push(e);
    const days = Object.keys(by).filter(k => k < today && goalAt(s, k) && !goalAt(s, k).none);
    const ok = days.filter(k => Math.abs(sumEntries(by[k]).kcal / goalAt(s, k).kcal - 1) <= 0.05).length;
    assert.ok(ok / days.length > 0.5 && ok / days.length < 0.9, v + ': ' + ok + '/' + days.length + ' days on the plan');
    const avg = ws => ws.reduce((t, w) => t + w.kg, 0) / ws.length, d = avg(s.weights.slice(-7)) - avg(s.weights.slice(0, 7));
    if (v === 'cut') assert.ok(d < -2.5, 'cut: ' + d.toFixed(1) + ' kg');
    if (v === 'bulk') assert.ok(d > 2, 'bulk: ' + d.toFixed(1) + ' kg');
    if (v !== 'keep') assert.equal(s.cycles.length, 0, v + ': no cycles');
    if (v === 'keep') {   // a woman tracking her cycle: starts every 27–31 days up to today, weight higher before a period
      assert.equal(s.settings.cycle, true);
      const st = cycleStarts(s.cycles), lens = st.slice(1).map((k, i) => Math.round((parseKey(k) - parseKey(st[i])) / 864e5));
      assert.ok(st.length >= 3 && st[0] < addDays(today, -83) && st.at(-1) <= today, st.join(' '));
      assert.ok(lens.every(n => n >= 27 && n <= 31), lens.join(' '));
      const done = cycleStats(st, s.weights, today).filter(c => c.done && c.early), wOf = k => (s.weights.find(w => w.date === k) || {}).kg;
      const pre = st.slice(1).flatMap(k => [-3, -2, -1].map(n => wOf(addDays(k, n)))).filter(Boolean), early = done.map(c => c.early.avg);
      assert.ok(avg(pre.map(kg => ({ kg }))) - early.reduce((t, x) => t + x, 0) / early.length > 0.5, 'keep: heavier before a period');
    }
    if (v === 'keep') { assert.ok(Math.abs(d) < 1.5, 'keep: ' + d.toFixed(1) + ' kg'); const last = avg(s.weights.slice(-7)); assert.ok(last >= s.settings.wgoal.min - 0.5 && last <= s.settings.wgoal.max + 0.5); }
  }
});
test('trimExport: a report period with the lead-in needed for its numbers, nothing deleted, device data dropped', () => {
  const from = '2026-11-01', to = '2026-11-28';
  const e = (id, date, extra = {}) => ({ ...entry(id, 1, extra), date });
  const wk = (id, date, ex, extra = {}) => ({ id, date, name: 'T', items: [{ id: id + 'i', ex, sets: [{ type: 'n', kg: 50, reps: 5, done: true }] }], startedAt: 1, endedAt: 2, createdAt: 1, updatedAt: 1, ...extra });
  const s = normalizeState({ ...st([e('a', '2026-08-01'), e('b', '2026-09-01', { customId: 'u1' }), e('c', '2026-11-10'), e('d', '2026-11-29'), e('x', '2026-11-12', { deleted: true })]),
    settings: { goals: { kcal: 2000, p: 120, f: 65, c: 230 }, driveClientId: 'secret', blindMode: true, aiPrompts: [{ id: 'p', name: 'n', text: 't' }], updatedAt: 1, height: 180 },
    customProducts: [{ id: 'u1', name: 'Mój', kcal: 100, updatedAt: 1 }, { id: 'u2', name: 'Inny', kcal: 50, updatedAt: 1 }],
    weights: [{ id: 'w1', date: '2026-08-20', kg: 80, updatedAt: 1 }, { id: 'w2', date: '2026-09-15', kg: 79, updatedAt: 1 }, { id: 'w3', date: '2026-11-20', kg: 78, updatedAt: 1 }],
    goalLog: [{ date: '2026-07-01', kcal: 2100 }, { date: '2026-10-01', kcal: 2000 }, { date: '2026-11-15', kcal: 1900 }, { date: '2026-12-01', kcal: 1800 }],
    workouts: [wk('o1', '2025-10-01', 'bench'), wk('o2', '2026-06-01', 'bench'), wk('o3', '2026-06-02', 'squat'), wk('o4', '2026-11-05', 'bench', { planId: 'pl1' }), wk('o5', '2026-11-06', 'my-ex'), wk('o6', '2026-11-07', 'bench', { deleted: true })],
    plans: [{ id: 'pl1', name: 'A', items: [{ ex: 'bench' }] }, { id: 'pl2', name: 'B', items: [{ ex: 'row' }] }],
    exercises: [{ id: 'my-ex', name: 'Moje', group: 'plecy', type: 'wr' }, { id: 'other', name: 'Inne', group: 'plecy', type: 'wr' }],
    favorites: [{ id: 'f1', name: 'x' }] });
  const t = trimExport(s, from, to);
  assert.deepEqual(t.entries.map(x => x.id), ['b', 'c']);           // 63 days before Nov 1 = Aug 30; Aug 1 and Nov 29 out, deleted out
  assert.deepEqual(t.weights.map(x => x.id), ['w2', 'w3']);
  assert.deepEqual(t.goalLog.map(g => g.date), ['2026-10-01', '2026-11-15']);   // the one in force on Nov 1 and the range
  assert.deepEqual(t.workouts.map(w => w.id).sort(), ['o2', 'o4', 'o5']);        // earlier bench within a year; squat not done in the range
  assert.deepEqual(t.plans.map(p => p.id), ['pl1']);
  assert.deepEqual(t.exercises.map(x => x.id), ['my-ex']);
  assert.deepEqual(t.customProducts.map(x => x.id), ['u1']);
  assert.equal(t.favorites.length, 0);
  assert.equal(t.settings.driveClientId, ''); assert.equal(t.settings.blindMode, false); assert.equal(t.settings.aiPrompts.length, 0); assert.equal(t.settings.height, 180);
  const back = normalizeState(JSON.parse(JSON.stringify(t)));
  assert.equal(back.entries.length, 2); assert.equal(goalAt(back, '2026-11-01').kcal, 2000);
  assert.equal(s.entries.length, 5);   // the source is untouched
});
test('cycles: normalized, merged per record, wiped with the rest, left out of a report', () => {
  const c = (date, updatedAt, extra = {}) => ({ id: 'c:' + date, date, createdAt: 1, updatedAt, deleted: false, ...extra });
  const a = normalizeState({ ...st([]), settings: { ...st([]).settings, cycle: true }, cycles: [c('2026-11-01', 1), c('2026-11-29', 1), { id: 'x', date: 'zła' }] });
  assert.equal(a.cycles.length, 2); assert.equal(a.settings.cycle, true);
  assert.equal(normalizeState(st([])).cycles.length, 0); assert.equal('cycle' in normalizeState(st([])).settings, false);
  const b = normalizeState({ ...st([]), cycles: [c('2026-11-29', 5, { deleted: true }), c('2026-12-27', 2)] });
  const m = mergeStates(a, b);
  assert.deepEqual(cycleStarts(m.cycles), ['2026-11-01', '2026-12-27']);
  const w = mergeStates(m, { ...defaultState('B'), settings: { ...defaultState('B').settings, wipedAt: 10, updatedAt: 10 } });
  assert.equal(w.cycles.length, 0);
  const t = trimExport(a, '2026-11-01', '2026-11-30');
  assert.equal(t.cycles, undefined); assert.equal(t.settings.cycle, undefined);
});

test('cycleStats: whole-cycle means, the open cycle up to today, days 5–10', () => {
  const ws = [];
  for (let d = '2026-10-01'; d <= '2026-12-10'; d = addDays(d, 1)) ws.push({ date: d, kg: 70 + (d.endsWith('05') || d.endsWith('06') ? -1 : 0) });
  const r = cycleStats(['2026-10-03', '2026-10-31', '2026-11-30', '2027-01-01'], ws, '2026-12-10');
  assert.equal(r.length, 3);   // a start after today is left out
  assert.deepEqual(r.map(c => [c.a, c.b, c.len, c.done]), [['2026-10-03', '2026-10-31', 28, true], ['2026-10-31', '2026-11-30', 30, true], ['2026-11-30', '2026-12-11', 11, false]]);
  assert.equal(r[0].n, 28); assert.ok(Math.abs(r[0].avg - (70 * 28 - 2) / 28) < 1e-9);
  assert.deepEqual([r[0].early.n, r[0].early.avg], [6, 70]);   // 7–12 Oct: none of the -1 days
  assert.ok(Math.abs(r[1].early.avg - (70 * 6 - 2) / 6) < 1e-9);   // 4–9 Nov: 5 and 6 Nov
  assert.equal(cycleStats(['2026-12-01'], [], '2026-12-02')[0].avg, null);
  assert.equal(cycleStats(['2026-12-01'], [], '2026-12-02')[0].early, null);
});
test('cyclePhase: day, phase and next period from the recent cycles', () => {
  assert.equal(cyclePhase([], '2026-12-10'), null);
  assert.equal(cyclePhase(['2026-12-20'], '2026-12-10'), null);
  // one start only: the typical 28 days; ovulation on day 14 (13–15), luteal 16–28
  let p = cyclePhase(['2026-12-01'], '2026-12-10');
  assert.deepEqual([p.day, p.len, p.used, p.cur, p.next, p.inDays, p.late], [10, 28, 0, 'f', '2026-12-29', 19, 0]);
  assert.deepEqual(p.phases, [{ k: 'm', from: 1, to: 5 }, { k: 'f', from: 6, to: 12 }, { k: 'o', from: 13, to: 15 }, { k: 'l', from: 16, to: 28 }]);
  assert.equal(cyclePhase(['2026-12-01'], '2026-12-03').cur, 'm');
  assert.equal(cyclePhase(['2026-12-01'], '2026-12-14').cur, 'o');
  // 30- and 32-day cycles (and a 70-day gap left out): 31 days, ovulation on day 17
  p = cyclePhase(['2026-07-01', '2026-09-09', '2026-10-09', '2026-11-10'], '2026-11-30');
  assert.deepEqual([p.len, p.used, p.min, p.max, p.day, p.cur], [31, 2, 30, 32, 21, 'l']);
  assert.deepEqual(p.phases.find(x => x.k === 'o'), { k: 'o', from: 16, to: 18 });
  // past the expected length: late, still luteal; long ago: stale
  p = cyclePhase(['2026-11-01'], '2026-12-02');
  assert.deepEqual([p.day, p.late, p.cur, p.inDays], [32, 4, 'l', -3]);
  assert.deepEqual(cyclePhase(['2026-09-01'], '2026-12-02'), { stale: true, start: '2026-09-01', day: 93 });
});

test('cycles: the weight goal and the needs go by whole cycles, so period water does not swing them', () => {
  // steady 2200 kcal at true needs 2200 (no change of tissue), 28-day cycles, up to +1.2 kg of water before each period
  const today = '2026-12-20', starts = [], days = [], weights = [];
  for (let k = '2026-08-01'; k <= today; k = addDays(k, 28)) starts.push(k);
  const water = k => { const a = starts.filter(x => x <= k).pop(), d = Math.round((parseKey(k) - parseKey(a)) / 864e5) + 1; return d <= 3 ? [1, 0.6, 0.2][d - 1] : d > 16 ? 1.2 * (d - 16) / 12 : 0; };
  for (let k = addDays(today, -90); k <= today; k = addDays(k, 1)) { days.push({ k, kcal: 2200, n: 1 }); weights.push({ date: k, kg: 68 + water(k) }); }
  assert.equal(cycLenAt(starts, today), 28); assert.equal(cycLenAt([], today), null); assert.equal(cycLenAt(['2026-09-01'], today), null);   // stale
  const ks = []; for (let k = addDays(today, -27); k <= today; k = addDays(k, 1)) ks.push(k);
  const spread = cl => { const v = ks.map(k => needsSmart(days.filter(d => d.k <= k), weights.filter(w => w.date <= k), k, cl).tdee); return Math.max(...v) - Math.min(...v); };
  assert.ok(spread(null) > 300, 'half-cycle windows: ' + Math.round(spread(null)));
  assert.ok(spread(28) < 60, 'cycle windows: ' + Math.round(spread(28)));
  const r = needsFor(days, weights, today, null, 28);
  assert.equal(r.method, 'avgCycle'); assert.equal(r.cl, 28); assert.ok(Math.abs(r.tdee - 2200) < 60);
  // the premenstrual days push the 7-day average over the top of 66–69: cut without cycles, keep with them
  const wg = normWGoal({ on: true, min: 66, max: 68.5, rate: 0.5, gain: 0.2, mode: 'c', p: 120, f: 65 });
  const pre = addDays(starts.filter(x => x <= today).pop(), -1), win = days.filter(d => d.k <= pre), ww = weights.filter(w => w.date <= pre);
  assert.equal(autoGoal(wg, win, ww, pre).meta.why, 'cut');
  const g = autoGoal(wg, win, ww, pre, 28);
  assert.equal(g.meta.why, 'keep'); assert.equal(g.meta.cl, 28); assert.equal(g.meta.kgN, 28);
});

console.log(`\n${passed} tests passed`);

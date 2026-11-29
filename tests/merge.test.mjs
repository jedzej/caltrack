// Run: node tests/merge.test.mjs
// Extracts the pure-helper block from src/template.html and tests mergeStates & friends.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../src/template.html', import.meta.url), 'utf8');
const m = html.match(/\/\/ ==PURE-START==[^\n]*\n([\s\S]*?)\/\/ ==PURE-END==/);
assert.ok(m, 'pure block not found');
const lib = new Function(m[1] + '\nreturn { mergeStates, mergeRecords, normalizeState, defaultState, verdict, fold, toCSV, entryNutrition, sumEntries, macroGramsFromPct, mealForTime, normMealCfg, addDays, parseFoodList, foodStem, linFit, weekBalance, estimateTDEE };')();
const { parseFoodList, foodStem, linFit, weekBalance, estimateTDEE } = lib;
const { mergeStates, normalizeState, defaultState, verdict, fold, toCSV, sumEntries, macroGramsFromPct, mealForTime, normMealCfg, addDays } = lib;

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const entry = (id, updatedAt, extra = {}) => ({ id, date: '2026-11-28', meal: 'obiad', code: null, customId: null, name: 'P' + id, brand: '', grams: 100, per100: { kcal: 100, p: 1, f: 1, c: 1 }, createdAt: 1, updatedAt, deleted: false, ...extra });
const st = (entries, settingsAt = 0, goals = { kcal: 2000, p: 120, f: 65, c: 230 }, dev = 'A') => ({ ...defaultState(dev), entries, settings: { goals, blindMode: false, driveClientId: '', updatedAt: settingsAt } });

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
  assert.equal(n.entries[0].grams, 120); assert.equal(n.entries[0].meal, 'kolacja'); assert.equal(n.settings.goals.kcal, 2000);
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
  assert.equal(lines[1], '2026-11-28;Obiad;"Ser; ""gouda""";;33;33;0,3;0,3;0,3');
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
console.log(`\n${passed} tests passed`);

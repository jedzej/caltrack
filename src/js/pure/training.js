/* ---------- Training (ĆWICZ) ---------- */
// Muscle groups and equipment used by the exercise picker filters.
const EX_GROUPS = [['klatka', 'Klatka'], ['plecy', 'Plecy'], ['barki', 'Barki'], ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['przedramiona', 'Przedramiona'],
  ['uda-przod', 'Uda przód'], ['uda-tyl', 'Uda tył'], ['posladki', 'Pośladki'], ['lydki', 'Łydki'], ['brzuch', 'Brzuch'], ['kardio', 'Kardio']];
const EX_EQUIP = [['maszyna', 'Maszyny'], ['sztanga', 'Sztanga'], ['hantle', 'Hantle'], ['kettle', 'Kettle'], ['masa', 'Masa własna'], ['guma', 'Gumy']];
// Tracking types: wr = kg × reps, r = reps (+ optional added kg), t = time (s), c = cardio (min + km),
// ba / bo = resistance band colour × reps: ba the band assists (a lighter band is progress), bo it resists (a heavier one is).
const EX_TYPES = [['wr', 'Ciężar × powtórzenia'], ['r', 'Powtórzenia (masa ciała, opcjonalnie + kg)'], ['ba', 'Guma z asystą × powtórzenia (np. podciąganie)'], ['bo', 'Guma (opór) × powtórzenia'], ['t', 'Czas (np. deska)'], ['c', 'Kardio: czas i dystans']];
const isBand = t => t === 'ba' || t === 'bo';
// Resistance bands: [key, name, colour]. Default order: lightest first, as in most sets (brands differ: the order and the bands
// you own are set in Ustawienia → Trening and handed to setBandOrder).
const BANDS = [['zolta', 'żółta', '#f2cf1d'], ['pomaranczowa', 'pomarańczowa', '#f2892a'], ['czerwona', 'czerwona', '#d93a3a'], ['zielona', 'zielona', '#3aa655'],
  ['turkusowa', 'turkusowa', '#19bdb4'], ['niebieska', 'niebieska', '#2f6fdb'], ['fioletowa', 'fioletowa', '#8a4fd1'], ['czarna', 'czarna', '#1d1f21'], ['szara', 'szara', '#8d9297']];
const BAND_L = Object.fromEntries(BANDS.map(b => [b[0], b[1]])), BAND_C = Object.fromEntries(BANDS.map(b => [b[0], b[2]]));
// Your own bands (name + colour, synced in settings.bands): keys 'c:…'. A set keeps such a key even where the band is not known yet.
const CUSTOM_BAND_RE = /^c:[a-z0-9]{4,16}$/;
let customBands = [];
const isBandKey = k => !!BAND_L[k] || CUSTOM_BAND_RE.test(k);
function normBands(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(b => b && CUSTOM_BAND_RE.test(b.k) && !seen.has(b.k) && seen.add(b.k))
    .map(b => ({ k: b.k, name: String(b.name || '').replace(/[<>&"']/g, '').trim().slice(0, 30) || 'guma', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color.toLowerCase() : '#888888' }));
}
function setCustomBands(list) {
  for (const b of customBands) { delete BAND_L[b.k]; delete BAND_C[b.k]; }
  customBands = normBands(list);
  for (const b of customBands) { BAND_L[b.k] = b.name; BAND_C[b.k] = b.color; }
}
const allBands = () => BANDS.concat(customBands.map(b => [b.k, b.name, b.color]));
let bandOrder = BANDS.map(b => b[0]);
function setBandOrder(keys) { const k = (keys || []).filter(isBandKey); bandOrder = k.length ? k : BANDS.map(b => b[0]); }
// band 'none': chosen "bez gumy" (kept, so last time's band is not filled in again). 0 = lightest of your bands; a band you no longer list ranks after yours (in the default order); no band: -1
function bandRank(k) {
  if (!isBandKey(k)) return -1;
  const i = bandOrder.indexOf(k), j = BANDS.findIndex(b => b[0] === k);
  return i >= 0 ? i : bandOrder.length + (j >= 0 ? j : BANDS.length);
}
// How good a band set is: assisted - no band beats any band, a lighter band beats a heavier one; resisted - the heavier band wins; then reps.
function bandScore(s, type) {
  const r = bandRank(s.band), top = BANDS.length * 2;
  return (type === 'ba' ? (r < 0 ? top + 1 : top - r) : r + 1) * 1000 + (s.reps || 0);
}
const SET_TYPES = ['w', 'n', 'f', 'd'];   // warm-up (rozgrzewka), normal (robocza), to failure (do upadku), drop set — in menu order
// Built-in exercises: [id, name, group, equipment, type]
const EX_RAW = [
  ['wyc-sztanga-plaska', 'Wyciskanie sztangi na ławce płaskiej', 'klatka', 'sztanga', 'wr'],
  ['wyc-sztanga-skos', 'Wyciskanie sztangi na skosie dodatnim', 'klatka', 'sztanga', 'wr'],
  ['wyc-sztanga-ujemny', 'Wyciskanie sztangi na skosie ujemnym', 'klatka', 'sztanga', 'wr'],
  ['wyc-hantle-plaska', 'Wyciskanie hantli na ławce płaskiej', 'klatka', 'hantle', 'wr'],
  ['wyc-hantle-skos', 'Wyciskanie hantli na skosie dodatnim', 'klatka', 'hantle', 'wr'],
  ['rozpietki-hantle', 'Rozpiętki z hantlami', 'klatka', 'hantle', 'wr'],
  ['pullover', 'Przenoszenie hantla za głowę (pullover)', 'klatka', 'hantle', 'wr'],
  ['butterfly', 'Rozpiętki na maszynie (butterfly)', 'klatka', 'maszyna', 'wr'],
  ['krzyzowanie-linek', 'Krzyżowanie linek wyciągu', 'klatka', 'maszyna', 'wr'],
  ['wyc-maszyna-klatka', 'Wyciskanie na maszynie (klatka)', 'klatka', 'maszyna', 'wr'],
  ['wyc-smith', 'Wyciskanie na suwnicy Smitha', 'klatka', 'maszyna', 'wr'],
  ['pompki', 'Pompki', 'klatka', 'masa', 'r'],
  ['dipy', 'Pompki na poręczach (dipy)', 'klatka', 'masa', 'r'],
  ['martwy', 'Martwy ciąg klasyczny', 'plecy', 'sztanga', 'wr'],
  ['wiosl-sztanga', 'Wiosłowanie sztangą w opadzie', 'plecy', 'sztanga', 'wr'],
  ['wiosl-t', 'Wiosłowanie sztangą T', 'plecy', 'sztanga', 'wr'],
  ['szrugsy-sztanga', 'Szrugsy ze sztangą', 'plecy', 'sztanga', 'wr'],
  ['wiosl-hantel', 'Wiosłowanie hantlem jednorącz', 'plecy', 'hantle', 'wr'],
  ['szrugsy-hantle', 'Szrugsy z hantlami', 'plecy', 'hantle', 'wr'],
  ['sciaganie-drazka', 'Ściąganie drążka wyciągu górnego', 'plecy', 'maszyna', 'wr'],
  ['sciaganie-waskie', 'Ściąganie wyciągu górnego wąskim uchwytem', 'plecy', 'maszyna', 'wr'],
  ['wiosl-wyciag', 'Wiosłowanie na wyciągu dolnym siedząc', 'plecy', 'maszyna', 'wr'],
  ['wiosl-maszyna', 'Wiosłowanie na maszynie', 'plecy', 'maszyna', 'wr'],
  ['sciaganie-proste', 'Ściąganie linki prostymi rękami', 'plecy', 'maszyna', 'wr'],
  ['podciag-asysta', 'Podciąganie z asystą (maszyna)', 'plecy', 'maszyna', 'wr'],
  ['podciag-nachwyt', 'Podciąganie nachwytem', 'plecy', 'masa', 'r'],
  ['podciag-podchwyt', 'Podciąganie podchwytem', 'plecy', 'masa', 'r'],
  ['prostowanie-tulowia', 'Prostowanie tułowia na ławce rzymskiej', 'plecy', 'masa', 'r'],
  ['ohp', 'Wyciskanie żołnierskie (OHP)', 'barki', 'sztanga', 'wr'],
  ['podciag-sztangi', 'Podciąganie sztangi wzdłuż tułowia', 'barki', 'sztanga', 'wr'],
  ['wyc-hantli-glowa', 'Wyciskanie hantli nad głowę siedząc', 'barki', 'hantle', 'wr'],
  ['arnoldki', 'Arnoldki', 'barki', 'hantle', 'wr'],
  ['wznosy-bok', 'Wznosy hantli bokiem', 'barki', 'hantle', 'wr'],
  ['wznosy-przod', 'Wznosy hantli w przód', 'barki', 'hantle', 'wr'],
  ['rozpietki-opad', 'Odwrotne rozpiętki w opadzie', 'barki', 'hantle', 'wr'],
  ['reverse-pec-deck', 'Odwrotne rozpiętki na maszynie', 'barki', 'maszyna', 'wr'],
  ['face-pull', 'Przyciąganie linki do twarzy (face pull)', 'barki', 'maszyna', 'wr'],
  ['wznosy-wyciag', 'Wznosy bokiem na wyciągu', 'barki', 'maszyna', 'wr'],
  ['wyc-maszyna-barki', 'Wyciskanie na maszynie (barki)', 'barki', 'maszyna', 'wr'],
  ['ugin-sztanga', 'Uginanie ramion ze sztangą stojąc', 'biceps', 'sztanga', 'wr'],
  ['ugin-lamana', 'Uginanie ramion ze sztangą łamaną', 'biceps', 'sztanga', 'wr'],
  ['modlitewnik', 'Uginanie na modlitewniku', 'biceps', 'sztanga', 'wr'],
  ['ugin-hantle', 'Uginanie ramion z hantlami', 'biceps', 'hantle', 'wr'],
  ['mlotki', 'Uginanie młotkowe (młotki)', 'biceps', 'hantle', 'wr'],
  ['ugin-skos', 'Uginanie z hantlami na ławce skośnej', 'biceps', 'hantle', 'wr'],
  ['ugin-koncentryczne', 'Uginanie koncentryczne', 'biceps', 'hantle', 'wr'],
  ['ugin-wyciag', 'Uginanie ramion na wyciągu', 'biceps', 'maszyna', 'wr'],
  ['ugin-maszyna', 'Uginanie ramion na maszynie', 'biceps', 'maszyna', 'wr'],
  ['francuskie-sztanga', 'Wyciskanie francuskie sztangą łamaną leżąc', 'triceps', 'sztanga', 'wr'],
  ['wyc-waskie', 'Wyciskanie sztangi wąsko', 'triceps', 'sztanga', 'wr'],
  ['francuskie-hantla', 'Wyciskanie francuskie hantlem nad głową', 'triceps', 'hantle', 'wr'],
  ['kickback', 'Prostowanie ramienia z hantlem w opadzie', 'triceps', 'hantle', 'wr'],
  ['prost-linka', 'Prostowanie ramion na wyciągu (linka)', 'triceps', 'maszyna', 'wr'],
  ['prost-drazek', 'Prostowanie ramion na wyciągu (drążek)', 'triceps', 'maszyna', 'wr'],
  ['prost-glowa-linka', 'Prostowanie ramion nad głową z linką', 'triceps', 'maszyna', 'wr'],
  ['dipy-maszyna', 'Dipy na maszynie', 'triceps', 'maszyna', 'wr'],
  ['dipy-lawka', 'Pompki tyłem na ławce', 'triceps', 'masa', 'r'],
  ['pompki-diament', 'Pompki diamentowe', 'triceps', 'masa', 'r'],
  ['nadgarstki', 'Uginanie nadgarstków ze sztangą', 'przedramiona', 'sztanga', 'wr'],
  ['farmer', 'Spacer farmera', 'przedramiona', 'hantle', 'wr'],
  ['zwis', 'Zwis na drążku', 'przedramiona', 'masa', 't'],
  ['przysiad', 'Przysiad ze sztangą', 'uda-przod', 'sztanga', 'wr'],
  ['przysiad-przedni', 'Przysiad przedni', 'uda-przod', 'sztanga', 'wr'],
  ['wykroki-sztanga', 'Wykroki ze sztangą', 'uda-przod', 'sztanga', 'wr'],
  ['goblet', 'Przysiad goblet', 'uda-przod', 'hantle', 'wr'],
  ['bulgarski', 'Przysiad bułgarski', 'uda-przod', 'hantle', 'wr'],
  ['wykroki-hantle', 'Wykroki z hantlami', 'uda-przod', 'hantle', 'wr'],
  ['wejscia-skrzynia', 'Wejścia na skrzynię z hantlami', 'uda-przod', 'hantle', 'wr'],
  ['suwnica', 'Wypychanie na suwnicy (leg press)', 'uda-przod', 'maszyna', 'wr'],
  ['prost-nog', 'Prostowanie nóg na maszynie', 'uda-przod', 'maszyna', 'wr'],
  ['hack', 'Przysiad hack na maszynie', 'uda-przod', 'maszyna', 'wr'],
  ['przysiad-smith', 'Przysiad na suwnicy Smitha', 'uda-przod', 'maszyna', 'wr'],
  ['przysiad-bw', 'Przysiad bez obciążenia', 'uda-przod', 'masa', 'r'],
  ['rdl', 'Martwy ciąg rumuński', 'uda-tyl', 'sztanga', 'wr'],
  ['martwy-proste', 'Martwy ciąg na prostych nogach', 'uda-tyl', 'sztanga', 'wr'],
  ['good-morning', 'Skłony ze sztangą (good morning)', 'uda-tyl', 'sztanga', 'wr'],
  ['rdl-hantle', 'Martwy ciąg rumuński z hantlami', 'uda-tyl', 'hantle', 'wr'],
  ['ugin-nog-lezac', 'Uginanie nóg leżąc na maszynie', 'uda-tyl', 'maszyna', 'wr'],
  ['ugin-nog-siedzac', 'Uginanie nóg siedząc na maszynie', 'uda-tyl', 'maszyna', 'wr'],
  ['nordic', 'Nordic curl', 'uda-tyl', 'masa', 'r'],
  ['hip-thrust', 'Hip thrust ze sztangą', 'posladki', 'sztanga', 'wr'],
  ['sumo', 'Martwy ciąg sumo', 'posladki', 'sztanga', 'wr'],
  ['hip-thrust-maszyna', 'Hip thrust na maszynie', 'posladki', 'maszyna', 'wr'],
  ['odwodzenie', 'Odwodzenie nóg na maszynie', 'posladki', 'maszyna', 'wr'],
  ['przywodzenie', 'Przywodzenie nóg na maszynie', 'posladki', 'maszyna', 'wr'],
  ['wykop-wyciag', 'Wykop nogi w tył na wyciągu', 'posladki', 'maszyna', 'wr'],
  ['most', 'Most biodrowy', 'posladki', 'masa', 'r'],
  ['wspiecia-stojac', 'Wspięcia na palce stojąc (maszyna)', 'lydki', 'maszyna', 'wr'],
  ['wspiecia-siedzac', 'Wspięcia na palce siedząc (maszyna)', 'lydki', 'maszyna', 'wr'],
  ['wspiecia-suwnica', 'Wspięcia na palce na suwnicy', 'lydki', 'maszyna', 'wr'],
  ['wspiecia-hantle', 'Wspięcia na palce z hantlami', 'lydki', 'hantle', 'wr'],
  ['spiecia-maszyna', 'Spięcia brzucha na maszynie', 'brzuch', 'maszyna', 'wr'],
  ['allahy', 'Spięcia brzucha z linką klęcząc (allahy)', 'brzuch', 'maszyna', 'wr'],
  ['deska', 'Deska (plank)', 'brzuch', 'masa', 't'],
  ['deska-bok', 'Deska bokiem', 'brzuch', 'masa', 't'],
  ['brzuszki', 'Brzuszki', 'brzuch', 'masa', 'r'],
  ['nogi-zwis', 'Unoszenie nóg w zwisie', 'brzuch', 'masa', 'r'],
  ['nogi-lezac', 'Unoszenie nóg leżąc', 'brzuch', 'masa', 'r'],
  ['russian-twist', 'Russian twist', 'brzuch', 'masa', 'r'],
  ['kolko', 'Rolowanie kółkiem (ab wheel)', 'brzuch', 'masa', 'r'],
  ['dead-bug', 'Dead bug', 'brzuch', 'masa', 'r'],
  ['wznosy-bok-rzymska', 'Wznosy tułowia bokiem na ławce rzymskiej', 'brzuch', 'masa', 'r'],
  ['brzuszki-skosne', 'Brzuszki skośne (rowerek)', 'brzuch', 'masa', 'r'],
  ['nogi-zwis-skos', 'Unoszenie nóg w zwisie na skos', 'brzuch', 'masa', 'r'],
  ['skrety-maszyna', 'Skręty tułowia na maszynie', 'brzuch', 'maszyna', 'wr'],
  ['drwal-wyciag', 'Drwal na wyciągu (wood chop)', 'brzuch', 'maszyna', 'wr'],
  ['sklony-bok-wyciag', 'Skłony boczne na wyciągu dolnym', 'brzuch', 'maszyna', 'wr'],
  ['pallof', 'Pallof press na wyciągu', 'brzuch', 'maszyna', 'wr'],
  ['sklony-bok-hantel', 'Skłony boczne z hantlem', 'brzuch', 'hantle', 'wr'],
  ['russian-twist-hantel', 'Russian twist z hantlem', 'brzuch', 'hantle', 'wr'],
  ['landmine-skrety', 'Skręty z gryfem w landmine', 'brzuch', 'sztanga', 'wr'],
  ['kb-swing', 'Swing kettlebell', 'posladki', 'kettle', 'wr'],
  ['kb-deadlift', 'Martwy ciąg z kettlebell', 'uda-tyl', 'kettle', 'wr'],
  ['kb-sl-rdl', 'Martwy ciąg jednonóż z kettlebell', 'uda-tyl', 'kettle', 'wr'],
  ['kb-goblet', 'Przysiad goblet z kettlebell', 'uda-przod', 'kettle', 'wr'],
  ['kb-lunge', 'Wykroki z kettlebell', 'uda-przod', 'kettle', 'wr'],
  ['kb-thruster', 'Thruster z kettlebell', 'uda-przod', 'kettle', 'wr'],
  ['kb-press', 'Wyciskanie kettlebell nad głowę', 'barki', 'kettle', 'wr'],
  ['kb-clean-press', 'Zarzut i wyciskanie kettlebell', 'barki', 'kettle', 'wr'],
  ['kb-snatch', 'Rwanie kettlebell (snatch)', 'barki', 'kettle', 'wr'],
  ['kb-high-pull', 'Podciąganie kettlebell do brody (high pull)', 'barki', 'kettle', 'wr'],
  ['kb-halo', 'Halo z kettlebell', 'barki', 'kettle', 'wr'],
  ['kb-row', 'Wiosłowanie kettlebell', 'plecy', 'kettle', 'wr'],
  ['kb-floor-press', 'Wyciskanie kettlebell leżąc na podłodze', 'klatka', 'kettle', 'wr'],
  ['kb-curl', 'Uginanie ramion z kettlebell', 'biceps', 'kettle', 'wr'],
  ['kb-overhead-ext', 'Wyciskanie francuskie z kettlebell', 'triceps', 'kettle', 'wr'],
  ['kb-farmer', 'Spacer farmera z kettlebell', 'przedramiona', 'kettle', 'wr'],
  ['kb-tgu', 'Turkish get-up', 'brzuch', 'kettle', 'wr'],
  ['kb-windmill', 'Wiatrak z kettlebell (windmill)', 'brzuch', 'kettle', 'wr'],
  ['kb-russian-twist', 'Russian twist z kettlebell', 'brzuch', 'kettle', 'wr'],
  ['bieznia', 'Bieżnia', 'kardio', 'maszyna', 'c'],
  ['rower-stac', 'Rower stacjonarny', 'kardio', 'maszyna', 'c'],
  ['orbitrek', 'Orbitrek', 'kardio', 'maszyna', 'c'],
  ['wioslarz', 'Ergometr wioślarski', 'kardio', 'maszyna', 'c'],
  ['stepper', 'Schody (stepper)', 'kardio', 'maszyna', 'c'],
  ['schody', 'Wchodzenie po schodach', 'kardio', 'masa', 'c'],
  ['bieg', 'Bieg na zewnątrz', 'kardio', 'masa', 'c'],
  ['rower', 'Rower na zewnątrz', 'kardio', 'masa', 'c'],
  ['marsz', 'Spacer / marsz', 'kardio', 'masa', 'c'],
  ['plywanie', 'Pływanie', 'kardio', 'masa', 'c'],
  ['skakanka', 'Skakanka', 'kardio', 'masa', 't'],
  ['burpees', 'Burpees', 'kardio', 'masa', 'r'],
  // Resistance bands: assisted (ba) and resisted (bo)
  ['podciag-guma', 'Podciąganie z asystą gumy', 'plecy', 'guma', 'ba'],
  ['dipy-guma', 'Dipy z asystą gumy', 'klatka', 'guma', 'ba'],
  ['nordic-guma', 'Nordic curl z asystą gumy', 'uda-tyl', 'guma', 'ba'],
  ['pistol-guma', 'Przysiad na jednej nodze (pistol) z asystą gumy', 'uda-przod', 'guma', 'ba'],
  ['triceps-guma', 'Prostowanie przedramion z gumą (triceps)', 'triceps', 'guma', 'bo'],
  ['face-pull-guma', 'Face pull z gumą', 'barki', 'guma', 'bo'],
  ['pull-apart', 'Rozciąganie gumy przed sobą (pull-apart)', 'barki', 'guma', 'bo'],
  ['rotacja-zew-guma', 'Rotacja zewnętrzna ramienia z gumą', 'barki', 'guma', 'bo'],
  ['biceps-guma', 'Uginanie ramion z gumą', 'biceps', 'guma', 'bo'],
  ['wiosl-guma', 'Wiosłowanie z gumą', 'plecy', 'guma', 'bo'],
  ['sciaganie-guma', 'Ściąganie gumy prostymi ramionami', 'plecy', 'guma', 'bo'],
  ['pompki-guma', 'Pompki z gumą (opór)', 'klatka', 'guma', 'bo'],
  ['pallof-guma', 'Pallof press z gumą', 'brzuch', 'guma', 'bo'],
  ['monster-walk', 'Chód boczny z minibandem (monster walk)', 'posladki', 'guma', 'bo'],
  ['odwodzenie-guma', 'Odwodzenie nóg z minibandem', 'posladki', 'guma', 'bo'],
  ['most-guma', 'Most biodrowy z minibandem', 'posladki', 'guma', 'bo']
];
// Cardio is logged as one activity (time + amount), not sets. The unit of the amount and the pace people use for it:
// km and min/km (running, walking), km and km/h (bikes, machines), metres and time per 500 m (rowing) or per 100 m (swimming),
// floors and floors per minute (stairs, stepper). Distance is kept in set.km (metres too), floors in set.fl.
const CARDIO_UNITS = { km: { dist: 'km', pace: 'minkm', label: 'km, tempo min/km (bieg, marsz)' }, kmh: { dist: 'km', pace: 'kmh', label: 'km, prędkość km/h (rower, orbitrek)' },
  m500: { dist: 'm', pace: '500', label: 'metry, czas na 500 m (wioślarz)' }, m100: { dist: 'm', pace: '100', label: 'metry, czas na 100 m (pływanie)' },
  fl: { dist: 'fl', pace: 'flmin', label: 'piętra, piętra na minutę (schody, stepper)' } };
const CARDIO_PROFILE = { 'e:wioslarz': 'm500', 'e:plywanie': 'm100', 'e:rower': 'kmh', 'e:rower-stac': 'kmh', 'e:orbitrek': 'kmh', 'e:stepper': 'fl', 'e:schody': 'fl' };
// unit: the exercise's own unit (custom exercises); else the built-in one for exId; else km.
const cardioProfile = (exId, unit) => CARDIO_UNITS[unit] || CARDIO_UNITS[CARDIO_PROFILE[exId]] || CARDIO_UNITS.km;
const cAmt = (s, prof) => prof.dist === 'fl' ? s.fl : s.km;   // the set's amount in the activity's unit
const cAny = s => (s.km || 0) + (s.fl || 0);   // amount for comparisons within one exercise (it uses one of the two)
// "30" -> 30 min, "30:15" -> mm:ss, "1:05:00" -> h:mm:ss; seconds or null
function parseDuration(text) {
  const t = String(text == null ? '' : text).trim().replace(',', '.');
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t) * 60);
  const m = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(t);
  if (!m) return null;
  return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
}
function durText(sec) {
  sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), ss = String(sec % 60).padStart(2, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
}
// Pace text for time (s) over distance (km) in the activity's unit, or '' when either is missing.
function cardioPace(sec, km, prof) {
  if (!(sec > 0) || !(km > 0)) return '';
  if (prof.pace === 'kmh') return (Math.round(km / (sec / 3600) * 10) / 10).toFixed(1).replace('.', ',') + ' km/h';
  if (prof.pace === 'flmin') return (Math.round(km / (sec / 60) * 10) / 10).toFixed(1).replace('.', ',') + ' piętra/min';
  const per = prof.pace === '500' ? sec / (km * 2) : prof.pace === '100' ? sec / (km * 10) : sec / km;
  return durText(per) + (prof.pace === '500' ? ' /500 m' : prof.pace === '100' ? ' /100 m' : ' /km');
}
const plFloors = n => n === 1 ? 'piętro' : !Number.isInteger(n) ? 'piętra' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'piętra' : 'pięter';
const distText = (km, prof) => km == null ? '' : prof.dist === 'fl' ? String(Math.round(km * 10) / 10).replace('.', ',') + ' ' + plFloors(Math.round(km * 10) / 10) : prof.dist === 'm' ? Math.round(km * 1000).toLocaleString('pl-PL') + ' m' : (Math.round(km * 100) / 100).toString().replace('.', ',') + ' km';
const EX_BUILTIN = EX_RAW.map(r => ({ id: 'e:' + r[0], name: r[1], group: r[2], equip: r[3], type: r[4], ...(r[4] === 'c' ? { unit: CARDIO_PROFILE['e:' + r[0]] || 'km' } : {}), builtin: true }));
const numOrNull = x => x == null || x === '' ? null : (n => Number.isFinite(n) ? n : null)(typeof x === 'number' ? x : parseFloat(String(x).replace(',', '.')));
function normSet(s) {
  s = s && typeof s === 'object' ? s : {};
  return { type: SET_TYPES.includes(s.type) ? s.type : 'n', kg: numOrNull(s.kg), reps: numOrNull(s.reps), sec: numOrNull(s.sec), km: numOrNull(s.km), ...(s.fl != null ? { fl: numOrNull(s.fl) } : {}), ...(isBandKey(s.band) || s.band === 'none' ? { band: s.band } : {}), done: !!s.done };
}
function normTarget(t) {
  if (!t || typeof t !== 'object') return null;
  return { sets: Math.max(1, Math.min(20, Math.round(num(t.sets, 3)))), rmin: numOrNull(t.rmin), rmax: numOrNull(t.rmax), kg: numOrNull(t.kg) };
}
function normWorkout(w) {
  return {
    id: w.id, date: w.date, name: String(w.name || ''), startedAt: num(w.startedAt, 0), endedAt: num(w.endedAt, 0), planId: w.planId || null, dayId: w.dayId || null,
    items: (Array.isArray(w.items) ? w.items : []).filter(i => i && typeof i.ex === 'string').map(i => ({
      id: typeof i.id === 'string' ? i.id : String(Math.random()).slice(2), ex: i.ex, rest: numOrNull(i.rest), target: normTarget(i.target), optional: !!i.optional,
      sets: (Array.isArray(i.sets) ? i.sets : []).map(normSet)
    })),
    createdAt: num(w.createdAt, 0), updatedAt: num(w.updatedAt, 0), deleted: !!w.deleted
  };
}
// A plan is one training day: a list of exercises with sets, rep range, optional start weight, rest and an "optional" flag.
function normPlanItem(i) {
  return { ex: i.ex, sets: normTarget(i).sets, rmin: numOrNull(i.rmin), rmax: numOrNull(i.rmax), kg: numOrNull(i.kg), rest: numOrNull(i.rest), optional: !!i.optional };
}
function normPlan(p) {
  return {
    id: p.id, name: String(p.name || ''),
    items: (Array.isArray(p.items) ? p.items : []).filter(i => i && typeof i.ex === 'string').map(normPlanItem),
    createdAt: num(p.createdAt, 0), updatedAt: num(p.updatedAt, 0), deleted: !!p.deleted
  };
}
// Older plans had several days: split them into one plan per day (the first day keeps the plan id).
function flatPlans(list) {
  const out = [];
  for (const p of list) {
    if (!p || typeof p.id !== 'string') continue;
    if (Array.isArray(p.items) || !Array.isArray(p.days)) { out.push(p); continue; }
    const days = p.days.filter(d => d && typeof d.id === 'string');
    days.forEach((d, i) => out.push({ ...p, id: i ? p.id + ':' + d.id : p.id, name: days.length > 1 ? (p.name || 'Plan') + ' · ' + (d.name || i + 1) : p.name, items: d.items }));
  }
  return out;
}
function normExercise(x) {
  const type = EX_TYPES.some(g => g[0] === x.type) ? x.type : 'wr';
  return {
    id: x.id, name: String(x.name || ''), group: EX_GROUPS.some(g => g[0] === x.group) ? x.group : 'klatka', equip: EX_EQUIP.some(g => g[0] === x.equip) ? x.equip : 'maszyna',
    type, ...(type === 'c' ? { unit: CARDIO_UNITS[x.unit] ? x.unit : 'km' } : {}), createdAt: num(x.createdAt, 0), updatedAt: num(x.updatedAt, 0), deleted: !!x.deleted
  };
}
// "8-12" / "8–12" / "10" -> { rmin, rmax }; anything else -> nulls
function parseReps(text) {
  const m = /^\s*(\d{1,3})\s*(?:[-–—]\s*(\d{1,3}))?\s*$/.exec(String(text == null ? '' : text));
  if (!m) return { rmin: null, rmax: null };
  const a = +m[1], b = m[2] ? +m[2] : a;
  return { rmin: Math.min(a, b), rmax: Math.max(a, b) };
}
const repsText = (rmin, rmax) => rmin == null ? '' : rmin === rmax || rmax == null ? String(rmin) : rmin + '–' + rmax;
// Estimated one-rep max (Epley). Unreliable above ~12 reps, so those sets are capped at 12 for the estimate.
function e1rm(kg, reps) {
  if (!(kg > 0) || !(reps > 0)) return 0;
  return reps === 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}
function weightForReps(oneRm, reps) { return reps <= 1 ? oneRm : oneRm / (1 + reps / 30); }
// Share of body weight moved in a bodyweight exercise (approximate, from studies): pull-ups and dips lift the whole body, push-ups about 64%.
// Other built-in bodyweight exercises (crunches, planks…) get no body-weight analysis; a custom one does once a set has extra kg.
const BW_SHARE = { 'e:podciag-nachwyt': 1, 'e:podciag-podchwyt': 1, 'e:dipy': 1, 'e:pompki': 0.64, 'e:pompki-diament': 0.64 };
function bwShare(ex, sets) {
  if (!ex || ex.type !== 'r') return 0;
  if (BW_SHARE[ex.id]) return BW_SHARE[ex.id];
  return !ex.builtin && (sets || []).some(s => s.kg > 0) ? 1 : 0;
}
// Body weight on day k: the average of the weigh-ins in the 7 days up to k, else the closest weigh-in (before or after).
// ws: dayWeights() list, sorted by date. null without any weigh-in.
function bodyWeightAt(ws, k) {
  if (!ws || !ws.length) return null;
  const from = addDays(k, -6), win = ws.filter(w => w.date >= from && w.date <= k);
  if (win.length) return win.reduce((t, w) => t + w.kg, 0) / win.length;
  let best = null, bd = Infinity;
  for (const w of ws) { const d = Math.abs(daysBetween(w.date, k)); if (d < bd) { bd = d; best = w; } }
  return best.kg;
}
// A bodyweight set converted with body weight bw (share: of it moved): e1rm = estimated 1RM of the whole load (body + extra kg),
// reps = the reps that load is worth with no extra weight (Epley both ways, not capped: a set of 20 counts as 20).
function bwSetCalc(s, bw, share) {
  const body = bw * share, load = body + (s.kg || 0);
  if (!(body > 0) || !(load > 0) || !(s.reps > 0)) return null;
  const e = load * (1 + s.reps / 30);
  return { load, e1rm: e, reps: Math.max(0, 30 * e / body - 30), ratio: e / bw };
}
const roundTo = (x, step) => Math.round(x / step) * step;
const workSets = sets => sets.filter(s => s.done && s.type !== 'w');
// The set that best represents the session: highest e1RM (kg × reps), most reps (bodyweight), longest time, longest distance (cardio).
function bestSet(sets, type) {
  let best = null, bv = -1;
  for (const s of sets) {
    if (!s.done) continue;
    const v = type === 'wr' ? e1rm(s.kg, s.reps) : type === 'r' ? (s.reps || 0) * 1000 + (s.kg || 0) : isBand(type) ? bandScore(s, type) : type === 't' ? s.sec || 0 : cAny(s) * 1e4 + (s.sec || 0);
    if (v > bv) { bv = v; best = s; }
  }
  return best;
}
const setVolume = s => s.done && s.type !== 'w' && s.kg > 0 && s.reps > 0 ? s.kg * s.reps : 0;
// typeOf (optional): exercise id -> type; cardio activities are then counted apart from sets (cardio, km).
function workoutStats(w, typeOf) {
  let sets = 0, volume = 0, cardio = 0, km = 0, fl = 0, cardioSec = 0;
  for (const it of w.items) {
    const c = typeOf && typeOf(it.ex) === 'c';
    for (const s of it.sets) if (s.done) { if (c) { cardio++; km += s.km || 0; fl += s.fl || 0; cardioSec += s.sec || 0; } else { sets++; volume += setVolume(s); } }
  }
  return { sets, volume, cardio, km, fl, cardioSec, exercises: w.items.filter(i => i.sets.some(s => s.done)).length, dur: w.endedAt && w.startedAt ? Math.max(0, w.endedAt - w.startedAt) : 0 };
}
const liveWorkouts = st => (st.workouts || []).filter(w => !w.deleted);
const workoutOrder = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.startedAt || b.createdAt) - (a.startedAt || a.createdAt);
// Exercises with a done set -> their place by when they were last done (0 = the latest).
function exLastDone(st) {
  const out = new Map();
  for (const w of liveWorkouts(st).slice().sort(workoutOrder)) for (const it of w.items) if (!out.has(it.ex) && it.sets.some(s => s.done)) out.set(it.ex, out.size);
  return out;
}
// Sessions of one exercise, newest first: [{ w, date, sets }] (only sessions with done sets).
function exerciseSessions(st, exId, excludeWorkoutId) {
  const out = [];
  for (const w of liveWorkouts(st).slice().sort(workoutOrder)) {
    if (w.id === excludeWorkoutId) continue;
    for (const it of w.items) {
      if (it.ex !== exId) continue;
      const sets = it.sets.filter(s => s.done);
      if (sets.length) out.push({ w, date: w.date, sets, item: it });
    }
  }
  return out;
}
// The set from last time that lines up with sets[i]: warm-ups pair with warm-ups and working sets with working sets, by order.
// k = index among working sets (null for a warm-up), used to tell sets within the plan from extra ones.
function prevSetFor(prevSets, sets, i) {
  const warm = s => s.type === 'w', isW = warm(sets[i]);
  const k = sets.slice(0, i).filter(s => warm(s) === isW).length;
  const set = (prevSets || []).filter(s => warm(s) === isW)[k] || null;
  return { set, k: isW ? null : k };
}
// Exercises that differ between a finished workout and its plan (order and set counts are ignored, so are skipped optional ones).
function planDiff(plan, w) {
  const done = w.items.filter(it => workSets(it.sets).length).map(it => it.ex);
  const inPlan = plan.items.map(i => i.ex);
  return { added: done.filter((ex, i) => !inPlan.includes(ex) && done.indexOf(ex) === i), missing: plan.items.filter(i => !i.optional && !done.includes(i.ex)).map(i => i.ex) };
}
// Plan items rebuilt from a workout: plan settings kept for exercises already in the plan, new ones taken from the workout,
// skipped optional exercises kept at the end, skipped required ones dropped.
function planItemsFromWorkout(plan, w) {
  const out = [], seen = new Set();
  for (const it of w.items) {
    const ws = workSets(it.sets);
    if (!ws.length || seen.has(it.ex)) continue;
    seen.add(it.ex);
    const cur = plan && plan.items.find(i => i.ex === it.ex);
    if (cur) { out.push({ ...cur }); continue; }
    const reps = ws.map(s => s.reps).filter(r => r > 0);
    out.push(normPlanItem({ ex: it.ex, sets: ws.length, rmin: reps.length ? Math.min(...reps) : null, rmax: reps.length ? Math.max(...reps) : null, rest: it.rest }));
  }
  if (plan) for (const i of plan.items) if (i.optional && !seen.has(i.ex)) out.push({ ...i });
  return out;
}
// Personal records set in workout w (compared with everything before it): [{ ex, kind, value }]
function workoutRecords(st, w, exType) {
  const out = [];
  for (const it of w.items) {
    const type = exType(it.ex), b = bestSet(it.sets, type);
    if (!b) continue;
    const prior = liveWorkouts(st).filter(o => o.id !== w.id && (o.date < w.date || (o.date === w.date && (o.startedAt || 0) < (w.startedAt || 0))));
    const prev = [];
    for (const o of prior) for (const pi of o.items) if (pi.ex === it.ex) prev.push(...pi.sets.filter(s => s.done));
    if (!prev.length) continue;   // first time: nothing to beat
    if (type === 'wr') {
      const e = e1rm(b.kg, b.reps), pe = Math.max(...prev.map(s => e1rm(s.kg, s.reps)));
      if (e > pe + 1e-9) out.push({ ex: it.ex, kind: '1RM', value: e });
      const mk = Math.max(...it.sets.filter(s => s.done).map(s => s.kg || 0)), pk = Math.max(...prev.map(s => s.kg || 0));
      if (mk > pk) out.push({ ex: it.ex, kind: 'kg', value: mk });
    } else if (type === 'r') { const pr = Math.max(...prev.map(s => s.reps || 0)); if ((b.reps || 0) > pr) out.push({ ex: it.ex, kind: 'reps', value: b.reps }); }
    else if (isBand(type)) { const pb = Math.max(...prev.map(s => bandScore(s, type))); if (bandScore(b, type) > pb) out.push({ ex: it.ex, kind: 'band', value: b.reps, band: b.band || null }); }
    else if (type === 't') { const pt = Math.max(...prev.map(s => s.sec || 0)); if ((b.sec || 0) > pt) out.push({ ex: it.ex, kind: 'sec', value: b.sec }); }
    else { const pd = Math.max(...prev.map(cAny)); if (cAny(b) > pd) out.push({ ex: it.ex, kind: b.fl != null ? 'fl' : 'km', value: cAny(b) }); }
  }
  return out;
}
function workoutsCSV(st, exName) {
  const q = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const n = (x, d) => x == null ? '' : plNum(x, d);
  const lines = [['data', 'trening', 'ćwiczenie', 'seria', 'typ', 'kg', 'powtórzenia', 'czas_s', 'km', 'piętra', 'guma'].join(';')];
  const TYPE = { n: 'robocza', w: 'rozgrzewka', d: 'drop set', f: 'do upadku' };
  for (const w of liveWorkouts(st).filter(w => w.endedAt).sort((a, b) => -workoutOrder(a, b)))
    for (const it of w.items) it.sets.filter(s => s.done).forEach((s, i) =>
      lines.push([w.date, q(w.name), q(exName(it.ex)), i + 1, TYPE[s.type], n(s.kg, s.kg % 1 ? 2 : 0), n(s.reps, 0), n(s.sec, 0), n(s.km, 2), n(s.fl, s.fl % 1 ? 1 : 0), BAND_L[s.band] || (s.band === 'none' ? 'bez gumy' : '')].join(';')));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

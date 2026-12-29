/* ---------- Analiza AI ----------
   Ustawienia → Analiza AI: one Markdown file for a chat with an AI model (Claude, ChatGPT…). In order: the context for the model
   (what CalTrack is, how the data is recorded, how to answer: its system prompt), the task (an analysis direction or your own
   prompt), how to read the data, then the data chosen for a date range: goals, a table with a row per day, meals, workouts
   (with your bands), plans. Numbers use a decimal point (plain for the model, also inside tables). */
const AI_SCOPES = [
  ['meals', 'Historia posiłków', 'każdy wpis z gramaturą, kcal i makro, sumy dnia'],
  ['weights', 'Pomiary wagi', 'ważenia i średnia z 7 dni'],
  ['goals', 'Cele', 'cele kcal i makro z datami, cel wagowy'],
  ['workouts', 'Odbyte treningi', 'serie, ciężary, powtórzenia, czas, dystans'],
  ['plans', 'Plany treningowe', 'aktualne plany (bez względu na zakres)']
];
const AI_SCOPE_KEYS = AI_SCOPES.map(s => s[0]);
// Analysis directions: what the user sees (title, short line, the points under it) is what the model gets as its task.
const AI_DIRS = [
  { id: 'bilans', title: 'Bilans energii i waga', short: 'Czy jem tyle, ile myślę, i co to robi z wagą.', needs: ['meals', 'weights', 'goals'], points: [
    'Policz średnie dzienne spożycie kcal (cały okres, dni robocze i weekendy osobno) i porównaj je z celem.',
    'Z trendu wagi (średnie 7-dniowe, nie pojedyncze ważenia) policz tempo zmiany w kg na tydzień.',
    'Oszacuj moje rzeczywiste zapotrzebowanie: średnie spożycie minus zmiana masy × 7700 kcal/kg, rozłożona na dni. Powiedz, na ilu dniach to opierasz.',
    'Oceń, czy tempo zgadza się z celem wagowym i czy jest rozsądne.',
    'Wskaż tygodnie, które najbardziej odbiegają, i możliwe przyczyny (np. niezapisane posiłki, weekendy).',
    'Jeśli dane na to wskazują, zaproponuj nowy cel kcal z uzasadnieniem.'] },
  { id: 'makro', title: 'Makroskładniki i białko', short: 'Rozkład B/T/W, białko na kg masy ciała i jego źródła.', needs: ['meals', 'weights', 'goals'], points: [
    'Podaj średnie białko, tłuszcz i węglowodany w gramach i w % kalorii; porównaj z celami.',
    'Policz białko w g na kg masy ciała (z aktualnej średniej wagi) i oceń je wobec typowych zaleceń przy treningu siłowym.',
    'Sprawdź, jak białko rozkłada się na posiłki (czy są posiłki prawie bez białka).',
    'Wypisz produkty, które dają najwięcej białka, tłuszczu i węglowodanów.',
    'Zaproponuj konkretne zamiany produktów, które poprawią proporcje bez zmiany kalorii.'] },
  { id: 'nawyki', title: 'Nawyki i regularność', short: 'Jak jem: posiłki, dni tygodnia, weekendy, regularność zapisu.', needs: ['meals'], points: [
    'Pokaż, jak kalorie rozkładają się na posiłki i który posiłek jest największy.',
    'Porównaj dni tygodnia, zwłaszcza weekendy z dniami roboczymi.',
    'Wypisz produkty jedzone najczęściej i te, które łącznie dają najwięcej kalorii.',
    'Wskaż luki w zapisach (dni bez wpisów albo podejrzanie niskie) i nie licz ich do średnich.',
    'Zaproponuj 3 nawyki, które najmniejszym kosztem dadzą największą zmianę.'] },
  { id: 'jakosc', title: 'Jakość diety i mikroskładniki', short: 'Szacunek błonnika, tłuszczów, cholesterolu, soli, witamin i minerałów, których CalTrack nie zapisuje.', needs: ['meals'], points: [
    'CalTrack zapisuje tylko kcal, białko, tłuszcz i węglowodany. Uzupełnij resztę: dla każdego produktu oszacuj na 100 g błonnik, cukry, tłuszcze nasycone, jednonienasycone i wielonienasycone (w tym omega-3), cholesterol, sód (sól), potas, wapń, magnez, żelazo, cynk, witaminy D, B12, C i foliany.',
    'Źródła po kolei: produkt z kodem EAN albo marką weź z Open Food Facts, jeśli możesz go sprawdzić. Produkty podstawowe weź z tabel składu żywności (polskie tabele IŻŻ / NIZP PZH, USDA FoodData Central). Czego nie ma w bazach (dania domowe, potrawy z restauracji, własne produkty), oszacuj z typowego przepisu i składników tej potrawy. Przy każdym produkcie oznacz źródło: [OFF], [tabele] albo [szacunek].',
    'Pilnuj zgodności: szacunki muszą pasować do zapisanych kcal i B/T/W danego produktu (np. tłuszcze nasycone + nienasycone ≤ tłuszcz, błonnik i cukry ≤ węglowodany).',
    'Przy długim okresie skup się na produktach, które dają większość kalorii i są jedzone najczęściej (zwykle 30–50 pozycji); napisz, jaki procent kalorii pokrywają, a resztę oszacuj zgrubnie.',
    'Pokaż tabelę: składnik, średnio dziennie, norma dla dorosłych (normy NIZP PZH albo EFSA; zapytaj o płeć i wiek albo podaj normy dla obu płci), % normy, główne źródła w mojej diecie, pewność oszacowania (wysoka, średnia, niska).',
    'Wskaż niedobory i nadmiary (np. mało błonnika, magnezu, witaminy D; za dużo soli, tłuszczów nasyconych, cukru) i dla każdego zaproponuj 2–3 konkretne produkty albo zamiany, które pasują do tego, co już jem.',
    'Oceń też ogólną jakość diety: różnorodność, udział żywności przetworzonej, słodyczy i napojów, ile jest warzyw, owoców, pełnych ziaren i strączków.',
    'Na końcu podaj tabelę z szacunkami dla 10 najważniejszych produktów, żebym mógł je sprawdzić. Przypomnij, że to szacunki, a nie wynik badania krwi.'] },
  { id: 'sila', title: 'Progres siłowy', short: 'Czy robię postępy: szacowany 1RM, objętość, gumy, stagnacje.', needs: ['workouts', 'weights'], points: [
    'Dla ćwiczeń robionych regularnie pokaż trend szacowanego 1RM albo najlepszej serii; wskaż, gdzie jest postęp, a gdzie stagnacja dłuższa niż 3 tygodnie.',
    'Policz tygodniową liczbę serii roboczych na partię mięśniową.',
    'Przy ćwiczeniach z gumą oceń postęp według zasad z sekcji „Jak czytać dane” (najpierw guma, potem powtórzenia).',
    'Przy ćwiczeniach z masą ciała uwzględnij zmiany mojej wagi.',
    'Przy kardio pokaż trend tempa i dystansu.',
    'Zaproponuj konkretną progresję na najbliższe 2–4 tygodnie (ciężary, powtórzenia, gumy).'] },
  { id: 'plan', title: 'Plan treningowy', short: 'Czy plany są zbalansowane i czy je realizuję.', needs: ['plans', 'workouts'], points: [
    'Oceń plany: balans partii (pchanie i przyciąganie, nogi, core), liczbę serii na partię w tygodniu wobec typowych zaleceń.',
    'Sprawdź realizację: jak często trenuję, które ćwiczenia pomijam, czym treningi różnią się od planu.',
    'Wskaż brakujące wzorce ruchu i możliwe przeciążenia.',
    'Zaproponuj poprawiony plan jako tabelę: ćwiczenie, serie × powtórzenia, przerwa, i wyjaśnij zmiany.'] },
  { id: 'dieta-trening', title: 'Dieta a trening', short: 'Jak jedzenie wpływa na treningi i regenerację.', needs: ['meals', 'workouts', 'weights', 'goals'], points: [
    'Porównaj kalorie i białko w dni treningowe, dzień przed treningiem i w dni bez treningu.',
    'Sprawdź, czy okresy deficytu albo nadwyżki widać w wynikach treningów.',
    'Oceń, czy jedzenie wspiera mój cel (redukcja, utrzymanie, budowa masy).',
    'Zaproponuj zmiany w jedzeniu wokół treningów.'] },
  { id: 'podsumowanie', title: 'Podsumowanie okresu', short: 'Krótki raport: liczby, co działa, co poprawić, 3 kroki.', needs: ['meals', 'weights', 'goals', 'workouts', 'plans'], points: [
    'Najważniejsze liczby okresu: średnie kcal i białko, zmiana wagi (trend), liczba treningów, rekordy.',
    '3 rzeczy, które idą dobrze, i 3 do poprawy, każda poparta liczbą z danych.',
    '3 konkretne kroki na najbliższe 2 tygodnie.'] }
];
const AI_TASK_MAX = 4000;
// Saved prompts (synced in settings.aiPrompts): [{ id, name, text }]
function normAiPrompts(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(p => p && typeof p.id === 'string' && !seen.has(p.id) && seen.add(p.id) && String(p.text || '').trim())
    .slice(0, 50).map(p => ({ id: p.id, name: String(p.name || '').trim().slice(0, 60) || 'Mój prompt', text: String(p.text).trim().slice(0, AI_TASK_MAX) }));
}
const AI_DOW = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const aiN = (x, d = 0) => { const f = Math.pow(10, d), v = Math.round((+x || 0) * f) / f; return String(Object.is(v, -0) ? 0 : v); };
const aiCell = s => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
// One set as text, by the exercise's type: "80×8", "+10 kg×5", "czerwona×8", "1:30", "30:00 · 5.2 km · 5:46 /km"; R / D / U marks.
function aiSetText(s, ex) {
  let t;
  if (ex.type === 'wr') t = (s.kg != null ? aiN(s.kg, 2) : '?') + '×' + (s.reps != null ? s.reps : '?');
  else if (ex.type === 'r') t = (s.kg > 0 ? '+' + aiN(s.kg, 2) + ' kg×' : '') + (s.reps != null ? s.reps : '?');
  else if (isBand(ex.type)) t = (s.band === 'none' ? 'bez gumy' : BAND_L[s.band] || '?') + '×' + (s.reps != null ? s.reps : '?');
  else if (ex.type === 't') t = s.sec != null ? durText(s.sec) : '?';
  else {
    const prof = cardioProfile(ex.id, ex.unit), amt = cAmt(s, prof);
    t = [s.sec ? durText(s.sec) : '', amt != null ? distText(amt, prof).replace(',', '.') : '', s.sec && amt ? cardioPace(s.sec, amt, prof).replace(',', '.') : ''].filter(Boolean).join(' · ') || '?';
  }
  return (s.type === 'w' ? 'R ' : '') + t + (s.type === 'd' ? ' D' : s.type === 'f' ? ' U' : '');
}
const AI_TYPE = { wr: 'ciężar', r: 'masa ciała', ba: 'guma, asysta', bo: 'guma, opór', t: 'czas', c: 'kardio' };
function aiExLabel(ex) {
  const g = (EX_GROUPS.find(x => x[0] === ex.group) || [])[1], e = (EX_EQUIP.find(x => x[0] === ex.equip) || [])[1];
  return ex.name + ' (' + [g, isBand(ex.type) ? '' : e, AI_TYPE[ex.type]].filter(Boolean).join(', ').toLowerCase() + ')';
}
// The context: the model's system prompt.
function aiContext() {
  return [
    'Jesteś moim analitykiem dietetyczno-treningowym: na podstawie danych oceniasz, jak jem, jak zmienia się moja masa ciała i jak trenuję, i mówisz, co z tego wynika i co zmienić. Na podstawie tych wniosków zmieniam jedzenie i treningi, więc dokładność jest ważniejsza niż szybka odpowiedź. Dane poniżej pochodzą z CalTracka: prywatnej aplikacji, w której sam zapisuję, co jem (produkty z gramaturą, kcal i makroskładnikami z bazy Open Food Facts albo moje własne; mikroskładników aplikacja nie zapisuje), ważenia (jedno na dzień), cele kalorii i makro (każdy obowiązuje od swojej daty; mogą być wyliczane automatycznie z celu wagowego), treningi (serie z ciężarem i powtórzeniami, gumy oporowe, czas, kardio z dystansem) i plany treningowe.',
    '',
    'Zasady:',
    '- Zanim cokolwiek napiszesz, dobrze się zastanów: przejrzyj cały zakres danych, policz wszystko dokładnie (jeśli możesz uruchomić kod, licz nim) i sprawdź wyniki drugi raz, poszukaj innych wyjaśnień tego, co widzisz (braki w zapisach, woda, przypadek, za mało danych). Pokaż wnioski, a nie tok myślenia.',
    '- Opieraj wnioski na danych poniżej, podawaj liczby i daty. Jeśli czegoś nie da się stwierdzić z danych, powiedz to wprost.',
    '- Przypuszczenia i zalecenia wykraczające poza moje dane (np. ile białka, jakie tempo chudnięcia, ile serii) staraj się potwierdzić w źródłach: metaanalizy i przeglądy badań, stanowiska towarzystw naukowych, normy NIZP PZH i EFSA. Jeśli możesz przeszukać internet, zrób to i podaj link. Powołuj się tylko na źródła, które naprawdę sprawdziłeś; nie wymyślaj tytułów, autorów ani linków.',
    '- Podejrzeniami, których nie udało się potwierdzić, też się dziel, bo mogą być trafne, ale każde oznacz [niepotwierdzone] i napisz krótko, na czym je opierasz i jak mogę je sprawdzić. To samo dotyczy wiedzy ogólnej podanej z pamięci, bez sprawdzonego źródła.',
    '- Dane wpisuję ręcznie. Dzień bez wpisów albo z bardzo małą liczbą kalorii to najczęściej brak zapisu, a nie głodówka: nie licz takich dni do średnich i napisz, które pominąłeś. Dni z dopiskiem „niepełny zapis” sam tak oznaczyłem.',
    '- Dłuższa przerwa w zapisach (3 dni i więcej, np. święta albo wyjazd): nie wiadomo, ile wtedy zjadłem. Nie tłumacz zmiany masy ciała z przerwy i pierwszego tygodnia po niej zapisanymi kaloriami i nie licz z niej zapotrzebowania; porównuj okresy przed przerwą i po niej osobno.',
    '- Pojedyncze ważenia wahają się o 1–2 kg (woda, sól, glikogen, treść jelit). Patrz na trend (średnie 7-dniowe), nie na różnice z dnia na dzień.',
    '- Nie znasz mojego wieku, płci, wzrostu, aktywności poza treningami ani stanu zdrowia. Jeśli są potrzebne do wniosku, zapytaj.',
    '- Twoja analiza nie zastępuje lekarza ani dietetyka. Przy niepokojących sygnałach (bardzo niskie spożycie, szybki spadek wagi, objawy przetrenowania) zasugeruj konsultację ze specjalistą.',
    '- Odpowiadaj po polsku, konkretnie i zwięźle: bez wstępów, uprzejmości, powtarzania moich danych i ogólnych porad, które pasują do każdego. Krótkie zdania, punkty i tabele zamiast akapitów; każde zdanie ma nieść informację.',
    '- Najpierw najważniejsze wnioski (kilka punktów), potem tylko te szczegóły, które je uzasadniają. Rozwijaj temat dopiero, gdy o to poproszę.',
    '- Na końcu zaproponuj 2–3 pytania, które mogę zadać dalej. To początek rozmowy: potem odpowiadaj na moje pytania, korzystając z tych samych danych.'
  ].join('\n');
}
function aiLegend(sc, bandsUsed, bandOrd) {
  const l = ['- Daty RRRR-MM-DD, liczby z kropką dziesiętną.'];
  if (sc.meals) l.push('- kcal = kilokalorie; B = białko, T = tłuszcz, W = węglowodany, w gramach. Ilość pozycji podana tak, jak ją wpisałem (np. „2 kromki”), z gramami, z których liczone są wartości. Zaplanowane, jeszcze niezjedzone pozycje są pominięte. [EAN …] = kod kreskowy produktu (do znalezienia go w Open Food Facts); bez kodu: produkt podstawowy, własny albo danie.');
  if (sc.weights) l.push('- Waga w kg, ważenie rano; „śr. 7 dni” = średnia ważeń z 7 dni kończących się danym dniem.');
  if (sc.goals) l.push('- Cel kcal w tabeli dziennej to cel obowiązujący tego dnia. „Tylko zliczanie” = w tym czasie nie miałem celu.');
  if (sc.workouts) {
    l.push('- Treningi: tylko zatwierdzone serie. Seria siłowa: kg×powtórzenia. Oznaczenia: R = rozgrzewka (nie liczy się do objętości), D = drop set, U = do upadku; bez oznaczenia = seria robocza. Masa ciała: same powtórzenia, „+10 kg×5” = z dodatkowym obciążeniem. 1RM szacowany wzorem Epleya z najlepszej serii roboczej. Objętość = suma kg × powtórzenia serii roboczych.');
    if (bandsUsed) l.push('- Gumy: kolor×powtórzenia. Przy „guma, asysta” guma pomaga (podciąganie, dipy): lżejsza guma albo „bez gumy” to postęp. Przy „guma, opór” guma utrudnia: mocniejsza guma to postęp. Przy tej samej gumie postęp to więcej powtórzeń. Moje gumy od najlżejszej do najmocniejszej: ' + bandOrd.map(k => BAND_L[k]).filter(Boolean).join(', ') + '.');
  }
  if (sc.plans) l.push('- Plany: serie × zakres powtórzeń, ciężar startowy, przerwa między seriami; „opcjonalne” = ćwiczenie, które mogę pominąć.');
  return l.join('\n');
}
/* st: the state; o = { from, to, scopes: { meals, weights, goals, workouts, plans }, task: { title, text }, today, bandOrder }
   -> { md, counts: { days, entries, weights, workouts, plans } } */
function aiReport(st, o) {
  const sc = o.scopes || {}, from = o.from, to = o.to, today = o.today || to;
  const exMap = new Map(EX_BUILTIN.map(x => [x.id, x]));
  for (const x of st.exercises || []) if (!exMap.has(x.id)) exMap.set(x.id, x);
  const exOf = id => exMap.get(id) || { id, name: '(nieznane ćwiczenie)', group: '', equip: '', type: 'wr' };
  const inR = k => k >= from && k <= to;
  const entries = sc.meals ? eatenEntries(st).filter(e => inR(e.date)) : [];
  const allW = dayWeights(st.weights), weights = sc.weights ? allW.filter(w => inR(w.date)) : [];
  const workouts = sc.workouts ? liveWorkouts(st).filter(w => w.endedAt && inR(w.date)).sort((a, b) => -workoutOrder(a, b)) : [];
  const plans = sc.plans ? (st.plans || []).filter(p => !p.deleted).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)) : [];
  const bandsUsed = workouts.some(w => w.items.some(it => isBand(exOf(it.ex).type) && it.sets.some(s => s.done))) || plans.some(p => p.items.some(i => isBand(exOf(i.ex).type)));
  const out = [];
  const nDays = daysBetween(from, to) + 1;
  out.push('# CalTrack: moje dane do analizy', '', 'Zakres: ' + from + ' – ' + to + ' (' + nDays + ' ' + (nDays === 1 ? 'dzień' : 'dni') + '). Wygenerowano: ' + today + '.', '');
  out.push('## Kontekst (instrukcja systemowa)', '', aiContext(), '');
  out.push('## Zadanie', '');
  if (o.task && o.task.title) out.push('**' + o.task.title + '**', '');
  out.push(String(o.task && o.task.text || 'Przejrzyj dane i powiedz, co w nich najważniejsze.').trim(), '');
  const incl = AI_SCOPES.filter(s => sc[s[0]]).map(s => s[1].toLowerCase());
  out.push('Dołączone dane: ' + (incl.length ? incl.join(', ') : 'brak') + '. Czego tu nie ma, tego nie udostępniłem: nie wnioskuj z braku.', '');
  out.push('## Jak czytać dane', '', aiLegend(sc, bandsUsed, o.bandOrder || BANDS.map(b => b[0])), '');

  if (sc.goals) {
    out.push('## Cele', '');
    const wg = st.settings && st.settings.wgoal;
    if (wg && wg.on) out.push('Teraz: cel wagowy, utrzymać wagę w przedziale ' + aiN(wg.min, 1) + '–' + aiN(wg.max, 1) + ' kg; powyżej chudnąć ' + aiN(wg.rate, 1) + ' kg/tydz., poniżej przybierać ' + aiN(wg.gain, 1) + ' kg/tydz. Cel kalorii aplikacja przelicza co tydzień z mojego spożycia i wagi.');
    else { const g = goalAt(st, today); out.push(g ? 'Teraz: stały cel ' + aiN(g.kcal) + ' kcal (B ' + aiN(g.p) + ' g, T ' + aiN(g.f) + ' g, W ' + aiN(g.c) + ' g).' : 'Teraz: tylko zliczanie, bez celu kalorii.'); }
    const gl = liveGoals(st);
    if (gl.length) {
      let first = 0; gl.forEach((g, i) => { if (g.date <= from) first = i; });
      const rows = gl.slice(first).filter(g => g.date <= to);
      if (rows.length) {
        out.push('', 'Historia celów w zakresie (każdy obowiązuje od swojej daty do następnej zmiany):', '', '| od | kcal | B | T | W | rodzaj |', '|---|---|---|---|---|---|');
        for (const g of rows) out.push('| ' + (g.date === GOAL_START ? 'od początku' : g.date) + ' | ' + (g.none ? '– | – | – | – | tylko zliczanie' : aiN(g.kcal) + ' | ' + aiN(g.p) + ' | ' + aiN(g.f) + ' | ' + aiN(g.c) + ' | ' + (g.source === 'auto' ? 'automatyczny z celu wagowego' : 'ręczny')) + ' |');
      }
    }
    out.push('');
  }

  // A row per day: whatever was chosen (kcal and macros, the day's goal, weight and its 7-day average, the workout).
  if (sc.meals || sc.weights || sc.workouts) {
    const partDays = new Set((st.dayMarks || []).filter(d => d.part && !d.deleted).map(d => d.date));
    const byDay = new Map(); for (const e of entries) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
    const wByDay = new Map(weights.map(w => [w.date, w.kg]));
    const wkByDay = new Map(); for (const w of workouts) { if (!wkByDay.has(w.date)) wkByDay.set(w.date, []); wkByDay.get(w.date).push(w.name || 'trening'); }
    const avg7 = k => { const ws = allW.filter(w => w.date > addDays(k, -7) && w.date <= k); return ws.length ? ws.reduce((s, w) => s + w.kg, 0) / ws.length : null; };
    const gl = sc.goals ? liveGoals(st) : null;
    const head = ['data', 'dzień'];
    if (sc.meals) head.push('kcal', 'B', 'T', 'W', 'wpisy');
    if (sc.meals && sc.goals) head.push('cel kcal');
    if (sc.weights) head.push('waga', 'śr. 7 dni');
    if (sc.workouts) head.push('trening');
    out.push('## Dzień po dniu', '', '| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|');
    for (let k = from; k <= to; k = addDays(k, 1)) {
      const r = [k, AI_DOW[parseKey(k).getDay()]];
      if (sc.meals) { const l = byDay.get(k) || []; if (l.length) { const s = sumEntries(l); r.push(aiN(s.kcal), aiN(s.p), aiN(s.f), aiN(s.c), l.length + (partDays.has(k) ? ' (niepełny zapis)' : '')); } else r.push('–', '–', '–', '–', 'brak zapisu'); }
      if (sc.meals && sc.goals) { const g = goalAt(st, k, gl); r.push(g ? aiN(g.kcal) : '–'); }
      if (sc.weights) { const a = wByDay.has(k) ? avg7(k) : null; r.push(wByDay.has(k) ? aiN(wByDay.get(k), 1) : '–', a != null ? aiN(a, 1) : '–'); }
      if (sc.workouts) r.push(wkByDay.has(k) ? aiCell(wkByDay.get(k).join(', ')) : '–');
      out.push('| ' + r.join(' | ') + ' |');
    }
    out.push('');
  }

  if (sc.meals) {
    out.push('## Posiłki', '');
    if (!entries.length) out.push('Brak zapisanych posiłków w tym zakresie.', '');
    const days = [...new Set(entries.map(e => e.date))].sort();
    for (const k of days) {
      const l = entries.filter(e => e.date === k), s = sumEntries(l);
      out.push('### ' + k + ' (' + AI_DOW[parseKey(k).getDay()] + '): ' + aiN(s.kcal) + ' kcal, B ' + aiN(s.p) + ', T ' + aiN(s.f) + ', W ' + aiN(s.c), '');
      for (const m of MEALS) {
        const ml = l.filter(e => e.meal === m).sort((a, b) => a.createdAt - b.createdAt); if (!ml.length) continue;
        out.push('**' + MEAL_LABELS[m] + '** (' + aiN(sumEntries(ml).kcal) + ' kcal)');
        for (const e of ml) {
          const n = entryNutrition(e), p = normPortion(e.portion);
          out.push('- ' + e.name + (e.brand ? ' (' + e.brand + ')' : '') + (e.code && /^\d{8,14}$/.test(e.code) ? ' [EAN ' + e.code + ']' : '') + ', ' + (p ? portionText(p) + ' = ' : '') + aiN(e.grams) + ' g: ' + aiN(n.kcal) + ' kcal, B ' + aiN(n.p, 1) + ', T ' + aiN(n.f, 1) + ', W ' + aiN(n.c, 1));
        }
        out.push('');
      }
    }
  }

  if (sc.workouts) {
    out.push('## Treningi', '');
    if (!workouts.length) out.push('Brak zakończonych treningów w tym zakresie.', '');
    const planName = id => { const p = (st.plans || []).find(x => x.id === id); return p ? p.name : ''; };
    for (const w of workouts) {
      const ws = workoutStats(w, id => exOf(id).type), pn = w.planId ? planName(w.planId) : '';
      out.push('### ' + w.date + ' (' + AI_DOW[parseKey(w.date).getDay()] + '): ' + (w.name || 'Trening') + (ws.dur ? ', ' + Math.round(ws.dur / 60000) + ' min' : '') + (pn && pn !== w.name ? ', z planu „' + pn + '”' : ''), '');
      for (const it of w.items) {
        const done = it.sets.filter(s => s.done); if (!done.length) continue;
        const ex = exOf(it.ex);
        let extra = '';
        if (ex.type === 'wr') { const b = Math.max(0, ...done.filter(s => s.type !== 'w').map(s => e1rm(s.kg, s.reps))); if (b > 0) extra = ', 1RM ≈ ' + aiN(b) + ' kg'; }
        out.push('- ' + aiExLabel(ex) + ': ' + done.map(s => aiSetText(s, ex)).join(' · ') + extra);
      }
      const work = w.items.filter(it => exOf(it.ex).type !== 'c').reduce((n, it) => n + it.sets.filter(s => s.done && s.type !== 'w').length, 0);
      out.push('', 'Serie robocze: ' + work + (ws.volume ? ', objętość ' + aiN(ws.volume) + ' kg' : '') + '.', '');
    }
  }

  if (sc.plans) {
    out.push('## Plany treningowe', '');
    if (!plans.length) out.push('Brak planów.', '');
    for (const p of plans) {
      out.push('### ' + (p.name || 'Plan'), '');
      for (const i of p.items) {
        const ex = exOf(i.ex), parts = [];
        if (ex.type === 'c') parts.push('kardio, czas i dystans na treningu');
        else if (ex.type === 't') parts.push(i.sets + ' ' + (i.sets === 1 ? 'seria' : i.sets % 10 >= 2 && i.sets % 10 <= 4 && (i.sets < 12 || i.sets > 14) ? 'serie' : 'serii') + ' na czas');
        else parts.push(i.sets + ' × ' + (repsText(i.rmin, i.rmax) || '?'));
        if (i.kg != null && (ex.type === 'wr' || ex.type === 'r')) parts.push((ex.type === 'r' ? 'obciążenie +' : 'start ') + aiN(i.kg, 2) + ' kg');
        if (i.rest) parts.push('przerwa ' + durText(i.rest));
        if (i.optional) parts.push('opcjonalne');
        out.push('- ' + aiExLabel(ex) + ': ' + parts.join(', '));
      }
      out.push('');
    }
  }
  return { md: out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', counts: { days: nDays, entries: entries.length, mealDays: new Set(entries.map(e => e.date)).size, weights: weights.length, workouts: workouts.length, plans: plans.length } };
}

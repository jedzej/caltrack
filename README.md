# CalTrack

**Aplikacja online:** https://jedzej.github.io/caltrack/ (GitHub Pages z gałęzi `gh-pages`, publikacja: `scripts/deploy_pages.sh`; można ją zainstalować jako PWA).

Licznik kalorii w jednym pliku HTML. Cała baza polskich produktów z [Open Food Facts](https://world.openfoodfacts.org)
(tylko produkty z poprawnie uzupełnionymi kaloriami, białkiem, tłuszczem i węglowodanami) jest wkompilowana w plik,
więc wyszukiwanie działa bez internetu i bez serwera.

- **Dziennik**: dni z nawigacją, wpisy pogrupowane w posiłki (Śniadanie, II śniadanie, Obiad, Podwieczorek, Kolacja). W Ustawieniach → Posiłki można ukryć posiłki i ustawić ich pory (domyślnie 7:00, 10:00, 13:00, 16:00, 20:00); przy dodawaniu domyślny jest posiłek o porze najbliższej aktualnej godzinie. Ukryty posiłek pokazuje się w Dzienniku tylko, jeśli ma wpisy, suma kcal i makro na tle celów.
- **Lista / dyktowanie** (okno dodawania → „Dodaj wiele”): wpisz lub podyktuj kilka produktów naraz, np. „garść borówek, 100 g skyra, 3 łyżki płatków owsianych”. Parser rozpoznaje ilości (cyfry, „dwie”, „pół”…), jednostki (g, kg, ml, łyżka, łyżeczka, garść, szklanka, kromka, plaster, sztuka…) i odmianę nazw; dopasowuje najpierw Twoje produkty z historii i produkty podstawowe, potem bazę OFF. Rozumie ułamki („jedna trzecia cebuli”, „połowa banana”, „1/4 arbuza”), a ciąg samych nazw („por cebula marchewka”) rozbija na osobne pozycje po 1 sztuce. Czego nie znajdzie, pomija. Przed dodaniem można poprawić gramy, usunąć pozycję albo kliknąć nazwę i wybrać inny pasujący produkt. Działa offline, bez modelu AI.
- **Kopiuj z / Kopiuj do / Udostępnij** (przy każdym posiłku w Dzienniku): kopiowanie posiłku między dniami i posiłkami; „Udostępnij” tworzy link (`#share=…`, dane posiłku zakodowane w linku, bez serwera). Kto go otworzy, wybiera dzień i posiłek i zatwierdza dodanie. Link można też wkleić w wyszukiwarkę okna dodawania (przydatne w zainstalowanej PWA na iOS, która ma osobne dane niż Safari).
- **Przepisy**: przy posiłku w Dzienniku ikona książki „Zapisz jako przepis” zapisuje wszystkie jego pozycje pod nazwą. W zakładce Przepisy: „+ Nowy przepis” i „Edytuj” (nazwa, pozycje, gramy, usuwanie pozycji; „+ Dodaj pozycje” otwiera to samo okno dodawania co Dziennik), składniki, kcal i „Dodaj do dziennika”. Przepisy są też na górze wyników w oknie dodawania („Wyszukaj produkt” i „Dodaj wiele”) (kolejność: przepisy, produkty podstawowe, baza OFF). Przepis ma liczbę porcji; wybranie przepisu dodaje jedną porcję (wszystkie pozycje przeskalowane); w „Dodaj wiele” ilość skaluje cały przepis („pół owsianki”, „2 owsianki”, „125 g owsianki”). Synchronizowane razem z resztą danych.
- **Ulubione**: gwiazdka w oknie gramatury i na kartach przepisów. Ulubione są pierwsze w wyszukiwaniu (bez wpisanego tekstu: lista ulubionych) i w „Dodaj wiele” (kolejność: przepisy, ulubione, produkty podstawowe, baza OFF). Synchronizowane.
- **Jak wczoraj**: pusty posiłek w Dzienniku podpowiada ten sam posiłek z ostatniego z 7 poprzednich dni; kliknięcie kopiuje wszystkie pozycje (z „Cofnij”).
- **Plan**: wpisy dodane na przyszły dzień są zaplanowane (oznaczone „plan”, nie wliczają się do sum, w dolnym pasku „plan +X”). Odhaczasz je przyciskiem „✓ Zjedzone” przy posiłku albo w oknie wpisu. „Zaplanuj jutro jak dziś” kopiuje cały dzień jako plan na następny dzień.
- **Okno dodawania** (przycisk „Dodaj” przypięty w Dzienniku nad dolnym menu albo „+ Dodaj” przy posiłku; osobnego ekranu Dodaj nie ma): od góry: dzień, posiłek i sposób dodawania: „Dodaj wiele” (lista/dyktowanie) | „Wyszukaj produkt” (wyszukiwarka z przepisami i ostatnio używanymi) | „Skanuj etykietę” (kamera w tym samym oknie; nieznany kod przełącza na wyszukiwanie, „Skanuj dalej” wraca do tego samego dnia i posiłku). Ostatnio używany tryb (lista lub wyszukiwanie) jest zapamiętywany.
- **Wyszukiwanie**: produkty podstawowe (np. jabłko, chleb pszenno-żytni, pierś z kurczaka) na początku wyników, z podpowiedziami ilości w sztukach (1 szt., 2 kromki, 1 łyżka…); wyszukiwanie bez polskich znaków (np. `zolty ser` znajdzie „Ser żółty”), po kilku słowach, marce albo kodzie kreskowym; ostatnio używane produkty. Własne produkty („Moje produkty”) tworzy się i edytuje w zakładce Przepisy albo przyciskiem „Dodaj … jako własny produkt”, gdy wyszukiwanie nic nie znajdzie.
- **Cele**: kcal oraz gramy białka, tłuszczu i węglowodanów, z przelicznikiem z procentów kalorii. Cel obowiązuje od wybranego dnia („Obowiązuje od”) do następnej zmiany, więc zmiana celu nie zmienia ocen dni wcześniejszych: dziennik, kalendarz, historia (schodkowa linia celu), bilans tygodniowy i „Sprawdź cel” biorą cel z danego dnia. Pierwsza zmiana zapisuje dotychczasowy cel jako obowiązujący „od początku”. Historia celów w Ustawieniach: edycja (wartości i data) i usuwanie (dni przechodzą wtedy na cel obowiązujący wcześniej). Ustawienia → Cele mają trzy tryby: „Tylko zliczanie” (od wybranego dnia tylko sumy, bez porównań z celem), „Cel kcal” (stały cel ustawiany ręcznie) i „Cel wagowy” (niżej). Ustawienia są podzielone na zakładki: Cele, Posiłki, Trening, Wygląd, Synchronizacja, Dane.
- **Cel wagowy** (Ustawienia → Cele → „Cel wagowy”): przedział wagi od–do, tempo (0,1–1,5 kg/tydz., co 0,1) i co reguluje kalorie: węglowodany (białko i tłuszcz stałe) albo tłuszcz (białko i węglowodany stałe). Po pierwszym ważeniu w nowym tygodniu (od poniedziałku; bez niego cel się nie zmienia, a Pomiar przypomina o ważeniu) aplikacja liczy zapotrzebowanie: średnio zjedzone kcal z zeszłego tygodnia (bez wpisów: z 4 tygodni) minus energia zmiany wagi (7700 kcal/kg): różnica średnich tygodniowych albo, przy mniejszej liczbie ważeń, trend; wystarczy jedno ważenie z zeszłego tygodnia. Zmiana jest ograniczona do ±1,5 kg/tydz. Przy małej liczbie danych cel jest liczony, ale oznaczony jako orientacyjny („Mało danych: …”). Waga z tego ważenia powyżej przedziału: cel = zapotrzebowanie − deficyt dla tempa; poniżej: + nadwyżka; w przedziale: utrzymanie. Nowy cel (min. 1200 kcal) trafia do historii celów jako „auto”, z opisem wyliczenia; „Przelicz teraz” liczy od razu. Stan celu wagowego widać też w zakładce Pomiar.
- **Tryb w ciemno**: przez cały dzień tylko dodajesz produkty, bez żadnych liczb. Przycisk „Sprawdź cel” pokazuje werdykt: poniżej celu (< 90%), w celu (90–105%) lub powyżej celu (> 105%), a na życzenie szczegóły.
- **Ustawienia**: okrągły przycisk z zębatką w nagłówku (dotyczą i jedzenia, i ćwiczeń); dolne menu ma 4 pozycje danego trybu. Na wąskich ekranach stan synchronizacji to sama kolorowa kropka obok.
- **Zapotrzebowanie (spalanie)**: jedno wyliczenie w celu wagowym, Dzienniku i Historii: na każdy tydzień z poprzedniego tygodnia (średnio zjedzone kcal minus energia zmiany wagi, 7700 kcal/kg; wystarczy jedno ważenie z zeszłego tygodnia). W tygodniu z celem „auto” brana jest dokładnie wartość, z której policzono cel. Dziennik: pod datą „Spalasz ok. X kcal dziennie”, cel jako różnica od spalania (−deficyt / +nadwyżka) i pasek zjedzonych kcal z zaznaczonym celem oraz „dziś”/„bilans” dnia. Historia: na wykresie kalorii linia zapotrzebowania obok słupków spożycia i linii celu (z legendą i wartością w podpowiedzi dnia).
- **Historia**: dzisiejszy dzień liczy się do średnich, bilansu tygodniowego i szacowanego zapotrzebowania dopiero po dodaniu czegoś do ostatniego widocznego posiłku (zwykle kolacji); wcześniej jest oznaczony „w trakcie”. Wykresy kalorii i makro względem celu oraz wykres skumulowany kalorii z podziałem na posiłki i bilans tygodniowy (pn–nd) względem celu (ukryte w trybie w ciemno). Kursor jest wspólny dla wszystkich wykresów; kliknięcie (lub puszczenie palca) przypina go i pokazuje „Zobacz dzień”, który otwiera ten dzień w Dzienniku.
- **Pomiar**: waga ciała (jeden pomiar na dzień), zmiana od poprzedniego pomiaru i z 30 dni, wykres z 90 dni; synchronizowana i eksportowana razem z resztą danych.
- **JEDZ | ĆWICZ** (przełącznik w nagłówku): część ĆWICZ to dziennik treningów z własnym dolnym menu (Trening, Plany, Ćwiczenia, Historia; Ustawienia są wspólne).
  - **Trening**: pusty trening (ćwiczenia dodajesz na bieżąco) albo trening z planu. Każda seria: ciężar × powtórzenia (masa własna: powtórzenia + opcjonalne obciążenie, deska: czas). Kardio nie ma serii: to jedna aktywność z czasem (minuty i sekundy), dystansem i wyliczonym tempem w jednostkach tej aktywności: bieg / marsz / bieżnia km i min/km, rower / orbitrek / stepper km i km/h, wioślarz metry i czas na 500 m, pływanie metry i czas na 100 m; bez przerwy i bez „+ Seria”. Kolumna „Poprzednio” pokazuje odpowiadającą serię z ostatniego razu (rozgrzewki z rozgrzewkami, robocze z roboczymi; kliknięcie ją wpisuje). Trening z planu ma tyle serii roboczych, ile jest w planie (plus rozgrzewki z ostatniego razu); serie zrobione ostatnio ponad plan są oznaczone „+” i pokazane jako blade wiersze, które można dodać. Puste pola mają podpowiedź (poprzednia seria tego treningu, ostatni raz, ciężar startowy z planu), więc „✓” zatwierdza serię jednym kliknięciem. Aplikacja sama nie podnosi ciężaru. Kliknięcie wartości otwiera okno z dużymi przyciskami −/+ i szybkimi wartościami. Rodzaj serii zmienia kliknięcie numeru: robocza, R (rozgrzewka, nie liczy się do objętości ani do planu), D (drop set), U (do upadku). „Zakończ trening” pomija niezaznaczone serie i nieruszone ćwiczenia opcjonalne, pokazuje nowe rekordy, a gdy ćwiczenia różnią się od planu (dodane albo pominięte), pokazuje różnicę i pyta: zaktualizować plan, utworzyć nowy czy zostawić. Liczba serii w planie nigdy nie zmienia się sama.
  - **Przerwa**: po odhaczeniu serii startuje odliczanie (domyślnie 1:30, osobno dla każdego ćwiczenia, kardio bez przerwy), pasek nad menu z −15/+15/Pomiń, przy dłuższych przerwach krótkie piknięcia na 3, 2, 1 s, na końcu dzwonek i wibracja (Ustawienia → Trening, tam też „Testuj sygnał”). Na iPhonie dźwięk gra przy wyłączonym wyciszeniu, miesza się z muzyką, a wibracji iOS nie obsługuje. Licznik działa na znaczniku czasu, więc przetrwa przełączenie aplikacji i odświeżenie; na iOS sygnał zabrzmi dopiero po powrocie do aplikacji.
  - **Plany**: plan to jeden dzień treningowy: ćwiczenia z liczbą serii, zakresem powtórzeń (np. 8–12), opcjonalnym ciężarem startowym, przerwą i oznaczeniem „opcjonalne”. „Udostępnij” tworzy link (`#plan=…`, plan zakodowany w linku, razem z definicjami własnych ćwiczeń); kto go otworzy, może dopasować liczbę serii i ciężary i zapisać plan u siebie. Trening z historii można zapisać jako plan albo powtórzyć. Starsze plany z kilkoma dniami są dzielone na osobne plany.
  - **Ćwiczenia**: ~145 ćwiczeń po polsku (w tym z kettlebell) z filtrami partia (lub kardio; ikony: sylwetka z zaznaczoną na kolor partią) → sprzęt z ikonami (maszyny / sztanga / hantle / kettle / masa własna) i wyszukiwaniem; własne ćwiczenia. Analiza ćwiczenia: najlepsza seria (top set) i szacowany 1RM (wzór Epleya), rekordy, ostatni trening, tabela szacowanego ciężaru na 1–15 powtórzeń obok faktycznych rekordów, wykres postępu i historia serii.
  - **Historia**: treningi według miesięcy i podsumowanie tygodnia (treningi, serie, objętość względem poprzedniego tygodnia). Treningi, plany i własne ćwiczenia synchronizują się z Dyskiem Google i są w eksporcie JSON; osobny eksport CSV treningów.
- **Dane**: zapis w przeglądarce (IndexedDB, awaryjnie localStorage), opcjonalna synchronizacja z Google Drive, eksport JSON/CSV, import JSON.

## Pliki

| Ścieżka | Co to jest |
|---|---|
| `scripts/fetch_off.py` | pobiera i filtruje dane z Open Food Facts → `data/products_pl.json` |
| `data/products_pl.json` | baza produktów (format opisany niżej) |
| `data/basic_pl.json` | ~140 produktów podstawowych (pieczywo, warzywa, owoce, mięso, mąki, nabiał…) z wagą sztuki / kromki / łyżki; w wyszukiwarce zawsze na górze |
| `data/sample.json` | ~30 przykładowych produktów, używane gdy brak prawdziwej bazy |
| `src/template.html` | cała aplikacja (HTML + CSS + JS, bez frameworków) z miejscem na bazę |
| `build.py` | wkleja bazę (gzip + base64) do szablonu i zapisuje `dist/` |
| `dist/caltrack.html` | gotowa aplikacja, samodzielny dokument HTML |
| `dist/caltrack-artifact.html` | ta sama aplikacja jako fragment do artefaktu claude.ai |
| `tests/merge.test.mjs` | testy funkcji scalania danych i innych czystych funkcji |

## Przebudowa danych i aplikacji

Wymagany tylko Python 3 (biblioteka standardowa).

```bash
python3 -I scripts/fetch_off.py      # pobiera eksport OFF (~1,5 GB, raz), filtruje polskie produkty
python3 build.py                     # buduje dist/caltrack.html i dist/caltrack-artifact.html
node tests/merge.test.mjs            # testy (Node 18+)
```

`build.py` bez `data/products_pl.json` użyje `data/sample.json` i wypisze ostrzeżenie. Wypisuje też rozmiary plików
(limit 15 MB; obecna baza to ok. 1 MB).

Format bazy (`data/products_pl.json`, wartości na 100 g/ml):

```json
{"generated":"…","source":"Open Food Facts (https://world.openfoodfacts.org), ODbL",
 "fields":["code","name","brand","qty","kcal","p","f","c","serv"],
 "rows":[["5900512300108","Masło ekstra","Mlekovita","200 g",748,0.7,82.5,0.7,null]]}
```

## Uruchomienie lokalnie

```bash
cd dist
python3 -m http.server 8000
# otwórz http://localhost:8000/caltrack.html
```

Plik można też otworzyć bezpośrednio (`file://…/caltrack.html`) albo wkleić jako artefakt claude.ai.
Wszystko poza synchronizacją z Google Drive działa wtedy normalnie (patrz niżej).

Aplikację można też wrzucić na dowolny statyczny hosting (np. GitHub Pages), to jeden plik.

## Synchronizacja z Google Drive (opcjonalna)

Aplikacja zapisuje dane w pliku `caltrack-data.json` na Twoim Dysku Google. Używa zakresu `drive.file`,
czyli widzi wyłącznie pliki, które sama utworzyła. Synchronizacja scala dane rekord po rekordzie
(nowsza zmiana wygrywa, usunięcia są zapamiętywane), więc możesz używać aplikacji na kilku urządzeniach.

Instrukcja konfiguracji (Google Cloud, OAuth Client ID, adres do wpisania w *Authorized JavaScript origins*)
jest w samej aplikacji: **Ustawienia → Synchronizacja z Google Drive → „Jak połączyć z Google Drive”**.
Aplikacja pokazuje tam od razu właściwy adres dla otwartej kopii.

Client ID możesz też wpisać na stałe w `src/template.html` (`const DEFAULT_CLIENT_ID = '…'`) i przebudować.

Jak działa synchronizacja:
- przy starcie aplikacji (ciche odnowienie tokenu; jeśli się nie uda, pojawia się „Zaloguj ponownie”, bez wyskakujących okien),
- po powrocie do karty/okna,
- 3 sekundy po każdej zmianie,
- ręcznie przyciskiem „Synchronizuj teraz”.

Stan widać w nagłówku: Lokalnie / Synchronizacja… / Zsynchronizowano HH:MM / Offline / Zaloguj ponownie / Błąd synchronizacji.
„Rozłącz” unieważnia token i zapomina plik; dane w przeglądarce i plik na Dysku zostają.

**Ograniczenia:** logowanie Google nie działa z `file://` ani wewnątrz artefaktu claude.ai (sandbox blokuje okno
logowania i połączenia z Google). Do synchronizacji otwórz `dist/caltrack.html` przez http(s) z originu
dodanego w Google Cloud. Token Google ważny jest ok. godzinę. Aplikacja odnawia go po cichu tylko raz, przy starcie; gdy token
wygaśnie później (albo przeglądarka zablokuje ciche odnowienie), w nagłówku pojawia się „Zaloguj ponownie”
i wystarczy jedno kliknięcie. Aplikacja nigdy sama nie otwiera okien logowania.

## Telefon, skaner kodów i instalacja (PWA)

- **Skaner kodów** (okno dodawania → „Skanuj etykietę”): podgląd z kamery na żywo działa tylko przez `https://` albo na `localhost`.
  Przez zwykłe `http://192.168.x.x` kamera jest zablokowana, ale działa „Zrób zdjęcie kodu”.
  Dekodowanie: natywny `BarcodeDetector` (Chrome/Android), w innych przeglądarkach biblioteka ZXing ładowana z CDN (wymaga internetu przy pierwszym skanie).
- **Lokalny https dla telefonu:** `python3 -I scripts/serve_https.py` → `https://<IP-komputera>:8443/caltrack.html`.
  Certyfikat jest samopodpisany (folder `.cert/`), telefon pokaże ostrzeżenie: „Zaawansowane → Przejdź do strony”. Kamera wtedy działa.
- **PWA:** build tworzy w `dist/` także `manifest.webmanifest`, `sw.js` i `icons/`. Wrzucaj na hosting cały folder `dist/`.
  Instalacja („Dodaj do ekranu głównego”) i praca offline wymagają **zaufanego** https (np. GitHub Pages, Netlify) albo `localhost`;
  przy certyfikacie samopodpisanym przeglądarki nie rejestrują service workera.

## Bez synchronizacji

Dane zostają w tej przeglądarce (IndexedDB). W **Ustawienia → Dane**:
- **Eksportuj dane (JSON)**: pełna kopia (wpisy, własne produkty, cele),
- **Eksportuj dziennik (CSV)**: separator `;`, przecinek dziesiętny, UTF-8 z BOM (otwiera się poprawnie w polskim Excelu),
- **Pokaż/Kopiuj JSON**: to samo w polu tekstowym z kopiowaniem (dla artefaktu claude.ai, który blokuje pobieranie plików),
- **Importuj z pliku** lub wklej JSON: dane są scalane, nic nie jest nadpisywane w ciemno.

W trybie prywatnym lub przy zablokowanych danych witryny aplikacja działa tylko w pamięci i pokazuje ostrzeżenie.

## Licencja danych

Dane produktów: © współtwórcy Open Food Facts, licencja [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
Wartości odżywcze wpisują użytkownicy OFF i mogą zawierać błędy, sprawdzaj etykietę.

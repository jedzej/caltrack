# CalTrack

**Aplikacja online:** https://jedzej.github.io/caltrack/ (GitHub Pages z gałęzi `gh-pages`, publikacja: `scripts/deploy_pages.sh`; można ją zainstalować jako PWA).

Licznik kalorii w jednym pliku HTML. Cała baza polskich produktów z [Open Food Facts](https://world.openfoodfacts.org)
(tylko produkty z poprawnie uzupełnionymi kaloriami, białkiem, tłuszczem i węglowodanami) jest wkompilowana w plik,
więc wyszukiwanie działa bez internetu i bez serwera.

- **Dziennik**: dni z nawigacją, wpisy pogrupowane w posiłki (Śniadanie, II śniadanie, Obiad, Podwieczorek, Kolacja). W Ustawieniach → Posiłki można ukryć posiłki i ustawić ich pory (domyślnie 7:00, 10:00, 13:00, 16:00, 20:00); przy dodawaniu domyślny jest posiłek o porze najbliższej aktualnej godzinie. Ukryty posiłek pokazuje się w Dzienniku tylko, jeśli ma wpisy, suma kcal i makro na tle celów.
- **Lista / dyktowanie** (okno dodawania → „Lista”): wpisz lub podyktuj kilka produktów naraz, np. „garść borówek, 100 g skyra, 3 łyżki płatków owsianych”. Parser rozpoznaje ilości (cyfry, „dwie”, „pół”…), jednostki (g, kg, ml, łyżka, łyżeczka, garść, szklanka, kromka, plaster, sztuka…) i odmianę nazw; dopasowuje najpierw Twoje produkty z historii i produkty podstawowe, potem bazę OFF. Rozumie ułamki („jedna trzecia cebuli”, „połowa banana”, „1/4 arbuza”), a ciąg samych nazw („por cebula marchewka”) rozbija na osobne pozycje po 1 sztuce. Czego nie znajdzie, pomija. Przed dodaniem można zmienić ilość (przycisk z ilością i kcal otwiera to samo okno wpisu co pozycja w Dzienniku; nowa ilość trafia też do wpisanego tekstu, np. „jajko” → „2 szt. jajko”, więc dalsza edycja listy jej nie kasuje), usunąć pozycję (znika też z wpisanego tekstu, razem z przecinkiem albo „i”) albo kliknąć nazwę i wybrać inny pasujący produkt. Działa offline, bez modelu AI.
- **Kopiuj z / Kopiuj do / Udostępnij** (ikony z lewej pod każdym posiłkiem w Dzienniku, „+ Dodaj” z prawej): kopiowanie posiłku między dniami i posiłkami; „Udostępnij” pokazuje na cały ekran duży kod QR z linkiem do posiłku (`#share=…`, dane posiłku zakodowane w linku, bez serwera): pokazujesz telefon drugiej osobie, a ona skanuje kod w CalTracku (Dodaj → Skanuj kod). Pod kodem, po „albo”, „Udostępnij jako PDF”: jednostronicowy PDF z kartą posiłku dla ludzi (dzień, posiłek, pozycje z gramami i kcal, suma; ładny podgląd w komunikatorach) i ukrytymi danymi dla aplikacji (JSON w osobnym strumieniu: dzień, posiłek, pozycje z gramami i wartościami na 100 g), wysyłany przez systemowe menu udostępniania (bez niego plik się pobiera); druga osoba dodaje go w Dodaj → Z pliku. Kto otworzy link albo zeskanuje kod, wybiera dzień i posiłek, może zmienić gramy pozycji albo usunąć część z nich (jak w „Lista”) i zatwierdza dodanie. Skaner rozpoznaje też kody QR z udostępnionym planem i treningiem. Link można też wkleić w wyszukiwarkę okna dodawania (przydatne w zainstalowanej PWA na iOS, która ma osobne dane niż Safari).
- **Przepisy**: przy posiłku w Dzienniku ikona książki „Zapisz jako przepis” zapisuje wszystkie jego pozycje pod nazwą. W zakładce Przepisy: „+ Nowy przepis” i „Edytuj” (nazwa, pozycje, gramy, usuwanie pozycji; „+ Dodaj pozycje” otwiera to samo okno dodawania co Dziennik), składniki, kcal i „Dodaj do dziennika”. Przepisy są też na górze wyników w oknie dodawania („Znajdź” i „Lista”) (kolejność: przepisy, produkty podstawowe, baza OFF). Przepis ma liczbę porcji; wybranie przepisu dodaje jedną porcję (wszystkie pozycje przeskalowane); w „Lista” ilość skaluje cały przepis („pół owsianki”, „2 owsianki”, „125 g owsianki”). Synchronizowane razem z resztą danych.
- **Ulubione**: gwiazdka w oknie gramatury i na kartach przepisów. Ulubione są pierwsze w wyszukiwaniu (bez wpisanego tekstu: lista ulubionych) i w „Lista” (kolejność: przepisy, ulubione, produkty podstawowe, baza OFF). Synchronizowane.
- **Jak wczoraj**: pusty posiłek w Dzienniku podpowiada ten sam posiłek z ostatniego z 7 poprzednich dni; kliknięcie kopiuje wszystkie pozycje (z „Cofnij”).
- **Plan**: wpisy dodane na przyszły dzień są zaplanowane (oznaczone „plan”, nie wliczają się do sum, w dolnym pasku „plan +X”). Odhaczasz je przyciskiem „✓ Zjedzone” przy posiłku albo w oknie wpisu.
- **Okno dodawania** (przycisk „Dodaj” przypięty w Dzienniku nad dolnym menu albo „+ Dodaj” przy posiłku; osobnego ekranu Dodaj nie ma): od góry: dzień, posiłek i sposób dodawania: „Lista” (lista/dyktowanie) | „Znajdź” (wyszukiwarka z przepisami i ostatnio używanymi) | „Skaner” (kamera w tym samym oknie; nieznany kod przełącza na wyszukiwanie, „Skanuj dalej” wraca do tego samego dnia i posiłku). Okno zawsze otwiera się na „Lista”.
- **Porcje w oryginalnych jednostkach**: wpis pamięta, jak go wpisano („3 łyżki”, „2 kromki”, „½ szklanki”, „1 opakowanie”), obok gramów, z których liczone są kalorie. W oknie wpisu i w edytorze przepisu jednostkę wybierasz z listy (g, jednostki produktu, porcja, jednostka użyta ostatnio; przy produkcie tylko w gramach lista jest nieaktywna); zmiana jednostki przelicza ilość (w oknie wpisu tylko wtedy, gdy ilości nie wpisano ręcznie: wpisana liczba zostaje, np. 100 kromek → 100 g), a następnym razem ten produkt otwiera się w ostatnio użytej jednostce. „Lista” zapisuje porcję z tekstu (ilości w g/ml zostają w gramach). Dziennik pokazuje ilość tuż za nazwą (porcję, a gramy tylko przy wpisach w gramach), pod nią kcal, B, T, W z małymi, przygaszonymi jednostkami; kopiowanie, przepisy i linki udostępniania ją zachowują, eksport CSV ma kolumnę „ilość”. Ręczna zmiana gramów usuwa porcję.
- **Wyszukiwanie**: produkty podstawowe (np. jabłko, chleb pszenno-żytni, pierś z kurczaka) na początku wyników, z podpowiedziami ilości w sztukach (1 szt., 2 kromki, 1 łyżka…); wyszukiwanie bez polskich znaków (np. `zolty ser` znajdzie „Ser żółty”), po kilku słowach, marce albo kodzie kreskowym; ostatnio używane produkty. Własne produkty („Moje produkty”) tworzy się i edytuje w zakładce Przepisy albo przyciskiem „Dodaj … jako własny produkt”, gdy wyszukiwanie nic nie znajdzie.
- **Cele**: kcal oraz gramy białka, tłuszczu i węglowodanów, z przelicznikiem z procentów kalorii. Cel obowiązuje od wybranego dnia („Obowiązuje od”) do następnej zmiany, więc zmiana celu nie zmienia ocen dni wcześniejszych: dziennik, kalendarz, historia (schodkowa linia celu, kalendarz) i „Sprawdź cel” biorą cel z danego dnia. Pierwsza zmiana zapisuje dotychczasowy cel jako obowiązujący „od początku”. Historia celów w Ustawieniach → Cele pod przyciskiem „Pokaż historię celów” (okno): edycja (wartości i data) i usuwanie (dni przechodzą wtedy na cel obowiązujący wcześniej). Ustawienia → Cele mają trzy tryby: „Tylko zliczanie” (od wybranego dnia tylko sumy, bez porównań z celem), „Cel kcal” (stały cel ustawiany ręcznie) i „Cel wagowy” (niżej). Ustawienia są podzielone na zakładki (pasek z ikonami): Cele, Posiłki, Trening, Wygląd (motyw, „Ukryj kalorie”), Dane, Analiza AI, Info (baza produktów, licencja, zapis lokalny, wersja aplikacji, układ ekranu); w Danych kolejno: Import („Importuj z pliku”, wklejenie JSON-a rozwijane pod nim), Eksport i Synchronizacja z Google Drive.
- **Cel wagowy** (Ustawienia → Cele → „Cel wagowy”; pełny opis działania w oknie pod linkiem „Jak osiągam cel wagowy”): „Utrzymuj wagę w przedziale”: dolny i górny limit (co najmniej 1 kg różnicy, inaczej zapis pokazuje błąd), „Tempo redukcji” (domyślnie 0,5 kg/tydz.) i „Tempo zwiększania” (domyślnie 0,2 kg/tydz.; zapisane wcześniej cele wagowe dostają 0,2, a ich dotychczasowe tempo zostaje tempem redukcji), oba 0,1–1,5 kg/tydz., co 0,1, oraz „Rozkład makroskładników”: gramy białka, tłuszczu i węglowodanów w kolumnie; tłuszcz i węglowodany mają przełącznik „auto” (włączony zawsze przy jednym z nich): makro z „auto” dostaje resztę kalorii, jego pole jest wyłączone i pokazuje wyliczone gramy, a pod makro widać cel kalorii, jaki wyszedłby teraz (zapotrzebowanie i deficyt / nadwyżka), albo powód, dla którego nie da się go jeszcze policzyć. Wyłączenie „auto” przenosi je na drugie makro, a to pierwsze zostaje z wyliczonymi gramami do edycji. Cel kalorii jest przeliczany po każdym ważeniu (najnowszym; wpisanie zaległego, wcześniejszego ważenia niczego nie przelicza), przy otwarciu aplikacji i o północy, jeśli najnowsze ważenie nie zostało jeszcze użyte, a zmienia się tylko, gdy nowe wyliczenie różni się od obowiązującego celu o co najmniej 50 kcal (zapisanie celu wagowego i „Przelicz teraz” zmieniają go zawsze): aplikacja bierze zapotrzebowanie z tego dnia (patrz „Zapotrzebowanie”) i średnią ważeń z ostatnich 7 dni. Bez ważenia z ostatnich 7 dni cel się nie zmienia, a Pomiar przypomina o ważeniu. Wpisanie zaległego ważenia z wcześniejszego dnia niczego nie przelicza. Przy małej liczbie danych cel jest liczony, ale oznaczony jako orientacyjny („Mało danych: …”); w pierwszych 14 dniach śledzenia (zapotrzebowanie nieznane) celu kalorii nie ma wcale. Średnia ważeń z 7 dni powyżej przedziału: cel = zapotrzebowanie − deficyt dla tempa redukcji; poniżej: + nadwyżka dla tempa zwiększania; w przedziale: utrzymanie. Nowy cel (min. 1200 kcal) trafia do historii celów jako „auto”, z opisem wyliczenia. Dopóki cel wagowy nie wyliczył żadnego celu (brak ważenia w tym tygodniu albo nieznane zapotrzebowanie), nie obowiązuje stary cel ręczny ani domyślny: od dnia włączenia jest tylko zliczanie, w historii celów „cel wagowy: kalorie po wyliczeniu zapotrzebowania”, a dolny pasek Dziennika i Podsumowanie dnia podpowiadają: „Cel wagowy: zbieram dane. Jedz jak zwykle, waż się codziennie rano i zapisuj wszystko, co jesz” (Podsumowanie i Pomiar mówią też, na co cel czeka); „Przelicz teraz” liczy od razu. Stan celu wagowego widać też w zakładce Pomiar: pod kafelkami jedna ramka: „Cel wagowy: od–do kg”, „Do osiągnięcia celu: −/+X kg” i „Szacunkowo osiągniesz cel za N tygodni (data)”, liczona od średniej ważeń z 7 dni do najbliższej granicy przedziału przy planowanym tempie (redukcji albo zwiększania); w przedziale „Jesteś w przedziale celu wagowego”.
- **Ukryj kalorie** (Ustawienia → Wygląd; w Dzienniku „Kalorie ukryte”): przez cały dzień tylko dodajesz produkty, bez żadnych liczb. Przycisk „Sprawdź cel” pokazuje werdykt: poniżej celu (< 90%), w celu (90–105%) lub powyżej celu (> 105%), a na życzenie szczegóły.
- **Analiza AI** (Ustawienia → Analiza AI): plik Markdown do rozmowy o swoich danych w aplikacji Claude, ChatGPT czy innym czacie. Dane do udostępnienia (pola wyboru: historia posiłków, pomiary wagi, cele, odbyte treningi, plany treningowe) i zakres czasu (od–do albo 2 / 4 / 8 / 12 tygodni, rok). Co przeanalizować: 8 kierunków (bilans energii i waga, makroskładniki i białko, nawyki i regularność, jakość diety i mikroskładniki (szacunek błonnika, tłuszczów nasyconych i nienasyconych, cholesterolu, soli, minerałów i witamin z Open Food Facts po kodzie EAN, z tabel składu żywności albo z typowego składu potrawy, z oznaczeniem źródła i pewności), progres siłowy, plan treningowy, dieta a trening, podsumowanie okresu), każdy z krótkim opisem, a pod zaznaczonym punkty, które dostaje model, i potrzebne dane; gdy któregoś z nich nie zaznaczono w „Dane do udostępnienia”, pod kierunkiem jest ostrzeżenie (nic nie zaznacza się samo). Do tego „Własny prompt”, który można zapisać pod nazwą (zapisane prompty: edycja, usuwanie, synchronizowane w ustawieniach). Plik zaczyna się od kontekstu dla modelu (instrukcja systemowa: czym jest CalTrack, jak zapisywane są dane, dni bez zapisu to nie głodówka, trend wagi zamiast pojedynczych ważeń, odpowiedzi po polsku, celne i zwięzłe, bez wstępów i ogólników, potem rozmowa), dalej zadanie, legenda danych i dane: cele, tabela dzień po dniu (kcal, B/T/W, cel, waga i średnia 7 dni, trening), posiłki z pozycjami (z kodem EAN produktu), treningi (serie, R/D/U, gumy, szacowany 1RM, objętość), plany. „Udostępnij do czatu z AI” (arkusz udostępniania systemu; bez niego plik się pobiera), „Kopiuj do schowka”, „Pobierz plik .md”; pod wyborem liczba dni, wpisów, treningów i przybliżony rozmiar w tokenach.
- **Ustawienia**: okrągły przycisk z zębatką w nagłówku (dotyczą i jedzenia, i ćwiczeń); dolne menu ma 4 pozycje danego trybu. Na wąskich ekranach stan synchronizacji to sama kolorowa kropka obok.
- **Zapotrzebowanie (spalanie)**: jedno wyliczenie w celu wagowym, Dzienniku i Historii, liczone na każdy dzień (gładka seria): średnio zjedzone kcal z 14 poprzednich dni (niedokończony dzisiejszy dzień pominięty) minus energia zmiany wagi (7700 kcal/kg), gdzie zmiana to średnia waga z ostatnich 14 dni wobec średniej z 14 dni wcześniej (bez wcześniejszych ważeń: trend z 4 tygodni). Zmiana wagi jest tłumiona według własnej niepewności (rozrzut ważeń wokół linii trendu): przy kilku ważeniach dzienne wahania wody i soli wyglądają jak trend (0,4 kg wahań przez 8 dni to ±0,4 kg/tydz., czyli ±470 kcal/dzień), więc zmiana mała względem niepewności liczy się słabo, a wyraźna prawie w całości. Zmiana ograniczona do ±1,5 kg/tydz.; przy małej liczbie danych wynik jest oznaczony jako orientacyjny. Korekty na wodę i glikogen: po wyraźnej zmianie spożycia (średnia z kolejnych dni o ≥15% niższa lub wyższa niż z 14 dni wcześniej, np. start redukcji) przez 14 dni pokazywane jest zapotrzebowanie sprzed zmiany, a potem, do 35. dnia, zmiana wagi to trend z ważeń od tygodnia po zmianie; tak samo od 14. do 35. dnia po rozpoczęciu śledzenia (lub powrocie po co najmniej 14 dniach przerwy). Pierwsze 14 dni śledzenia to okres niepewności: linia zapotrzebowania jest przerywana, a bilans w Dzienniku pokazuje „? nieznany”. Dotknięcie kafelków celów w Dzienniku pokazuje „Podsumowanie dnia” w miejscu listy posiłków, przycisku „Dodaj” i dolnego paska z kcal i makro (pasek dnia z kalendarzem zostaje u góry, gestem w lewo/prawo zmienia się dzień, przypięty na dole w miejscu paska przycisk „Wróć do dziennika” wraca do listy; dzisiejszy niedokończony dzień ma wyraźną ramkę „Dzień jeszcze trwa”): najpierw „Cele kalorii i makroskładników” (zjedzone, plan (tylko gdy coś jest zaplanowane), cel, zostało), potem „Bilans”: zapotrzebowanie, bilans dnia i spodziewane tempo zmiany masy, każde według celu (ustalony plan) i według spożycia (tyle zjedzone tego dnia), z opisem deficyt / nadwyżka (7700 kcal ≈ 1 kg). Bez celu pozycje „cel” są pominięte, a bez zapotrzebowania (np. w pierwszych 14 dniach śledzenia) cała sekcja Bilans to krótka informacja. Dziennik: pod paskiem każdego kafelka celu (kalorie, B, T, W) widelec i ile zostało do zjedzenia (bez znaku; przekreślony widelec i 0, gdy nic nie zostało), w kolorze paska (niebieski poniżej, zielony w granicach tolerancji, czerwony powyżej). Linijka „Zostało dziś: X kcal · B · T · W g” jest tuż nad przyciskami w oknie dodawania, a gdy coś dodajesz: „Po dodaniu zostanie…” (w „Kopiuj” liczone z zaznaczonych pozycji). Okno wpisu ma na dole małą tabelkę kcal / B / T / W: na 100 g i dla wybranej porcji. Piąty kafelek „Bilans” obok Kalorie/B/T/W = zjedzone minus spalanie (−deficyt / +nadwyżka; szczegóły w podpowiedzi). Historia: na wykresie kalorii linia zapotrzebowania obok słupków spożycia i linii celu (z legendą i wartością w podpowiedzi dnia). Pod nim ten sam wykres wagi co w Pomiarze (pomiary, średnia z 7 dni, średnie tygodniowe, przedział celu wagowego, trend) dla okresu Historii. Pomiar ma sekcje „Wpisz wagę” i „Historia pomiarów”.
- **Pomiar**: przy włączonym celu wagowym wykres wagi pokazuje korytarz celu (pas od–do), a skala osi Y zawsze go obejmuje.
- **Historia**: dzisiejszy dzień liczy się do średnich, bilansu tygodniowego i szacowanego zapotrzebowania dopiero po dodaniu czegoś do ostatniego widocznego posiłku (zwykle kolacji); wcześniej jest oznaczony „w trakcie”. Wykresy kalorii i makro względem celu oraz wykres „wg posiłków”: kalorie albo białko, tłuszcz lub węglowodany z podziałem na posiłki, w kcal/gramach albo jako udział posiłków w dniu (%, przy legendzie średni udział z okresu), żeby widać było, jak zmieniał się rozkład makro między posiłkami; przy makro albo % pod spodem mały wykres sumy kalorii dnia (wspólny kursor), żeby widać, jak to się przekłada na dobowe spożycie. Kalendarz: heatmapa kcal / B / T / W (wiersze pn–nd, 12 tygodni naraz, strzałki ‹ › przesuwają o 3 tygodnie, od bieżącego tygodnia wstecz do pierwszego wpisu, niezależnie od zakresu Historii; w komórkach numer dnia) w kolorach celu dnia: niebieski poniżej, zielony w zakresie, czerwony powyżej, mocniejszy im dalej od celu, szary bez celu, puste pola = brak wpisów; obok średnia dla każdego dnia tygodnia z widocznych tygodni; dotknięcie dnia pokazuje wartość, % celu i „Zobacz dzień” (całość niewidoczna przy włączonym „Ukryj kalorie”). Kursor jest wspólny dla wszystkich wykresów; kliknięcie (lub puszczenie palca) przypina go i pokazuje „Zobacz dzień”, który otwiera ten dzień w Dzienniku.
- **Pomiar**: waga ciała (jeden pomiar na dzień), zmiana od poprzedniego pomiaru i z 30 dni, wykres z 90 dni; synchronizowana i eksportowana razem z resztą danych.
- **JEDZ | ĆWICZ** (przełącznik w nagłówku; każde dotknięcie przełącza na drugi tryb, niezależnie od tego, w którą połowę trafisz): część ĆWICZ to dziennik treningów z własnym dolnym menu (Trening, Plany, Ćwiczenia, Historia; Ustawienia są wspólne).
  - **Trening**: na starcie „Pusty trening” (ćwiczenia dodajesz na bieżąco), „Skanuj, żeby dołączyć” (kod QR z trwającego treningu drugiej osoby: od razu startuje ten sam trening, te same ćwiczenia i liczba serii roboczych, ciężary z Twojej historii), plany jako przyciski (nazwa, partie z ikonami i liczba ćwiczeń; dotknięcie pokazuje listę ćwiczeń bez serii z „Rozpocznij” i „Udostępnij”) oraz wszystkie treningi z bieżącego i ubiegłego tygodnia (od poniedziałku ubiegłego tygodnia do dziś) w tej samej formie przycisków (nazwa, dzień, partie; dotknięcie pokazuje ćwiczenia z „Powtórz” i „Szczegóły”); te z ubiegłego tygodnia już powtórzone w tym tygodniu (ten sam plan albo te same ćwiczenia) są oznaczone „✓ w tym tygodniu”. Gdy trwa trening, w nagłówku obok przełącznika JEDZ | ĆWICZ jest pulsująca ikona z hantlem i czasem treningu (na wąskich ekranach zamiast napisu CalTrack); widać ją na każdej zakładce, a jej dotknięcie wraca do trwającego treningu. Trwający trening ma „Udostępnij”: pełnoekranowy kod QR (jak przy posiłku, link `#join=…`) do pokazania osobie, z którą ćwiczysz; link otwarty zwykłym aparatem pokazuje ćwiczenia i „Dołącz”. Każda seria: ciężar × powtórzenia (masa własna: powtórzenia + opcjonalne obciążenie, deska: czas, ćwiczenia z gumą: kolor gumy × powtórzenia). Gumy: z asystą (podciąganie, dipy, nordic curl, pistol: lżejsza guma albo „bez gumy” to postęp) i jako opór (prostowanie przedramion na triceps, face pull, pull-apart, rotacja zewnętrzna, uginanie, wiosłowanie, ściąganie prostymi ramionami, pompki, Pallof press, monster walk, odwodzenie, most biodrowy: mocniejsza guma to postęp); w wierszu serii kolor gumy, a jego dotknięcie otwiera wybór koloru. Ustawienia → Trening → „Twoje gumy”: posiadane kolory ułożone od najlżejszej (domyślnie żółta, pomarańczowa, czerwona, zielona, turkusowa, niebieska, fioletowa, czarna, szara; pierwsza oznaczona „najsłabsza”, ostatnia „najmocniejsza”) i „+ Własna guma” z nazwą i dowolnym kolorem (własne gumy synchronizują się z ustawieniami, kolejność jest ustawieniem urządzenia). W wierszu serii pole „Guma” to pasek w kolorze gumy; jego dotknięcie wybiera tylko kolor. Analiza ćwiczenia z gumą: najlepsza seria, rekord powtórzeń na każdej gumie i wykres „Poziom gumy”: wiersz na każdą gumę (od najsłabszej do najmocniejszej, przy asyście „bez gumy” na górze), w każdym treningu punkt dla każdej użytej gumy (najlepsza seria na niej), w kolorze gumy z liczbą powtórzeń, bez linii między treningami. Kardio nie ma serii: to jedna aktywność z czasem (minuty i sekundy), dystansem i wyliczonym tempem w jednostkach tej aktywności: bieg / marsz / bieżnia km i min/km, rower / orbitrek km i km/h, wioślarz metry i czas na 500 m, pływanie metry i czas na 100 m, stepper i wchodzenie po schodach piętra i piętra na minutę (własne ćwiczenie kardio ma do wyboru jedną z tych jednostek); bez przerwy i bez „+ Seria”. Kolumna „Poprzednio” pokazuje odpowiadającą serię z ostatniego razu (rozgrzewki z rozgrzewkami, robocze z roboczymi; kliknięcie ją wpisuje). Trening z planu ma tyle serii roboczych, ile jest w planie (plus rozgrzewki z ostatniego razu); serie zrobione ostatnio ponad plan są oznaczone „+” i pokazane jako blade wiersze, które można dodać. Puste pola mają podpowiedź (poprzednia seria tego treningu, ostatni raz, ciężar startowy z planu), więc „✓” zatwierdza serię jednym kliknięciem. Aplikacja sama nie podnosi ciężaru. Kliknięcie wartości otwiera okno z dużymi przyciskami −/+ i szybkimi wartościami. Kliknięcie numeru serii otwiera menu: rodzaj serii (robocza, R rozgrzewka, która nie liczy się do objętości ani do planu, D drop set, U do upadku) i „Usuń serię”; ikona kosza na końcu wiersza usuwa serię od razu (w obu przypadkach z „Cofnij”). Strzałka w nagłówku ćwiczenia zwija je w trakcie treningu (zostaje nazwa i ile serii zrobiono, np. „✓ 2/4 serii”), ponowne dotknięcie rozwija. „Zakończ trening” pomija niezaznaczone serie i nieruszone ćwiczenia opcjonalne, pokazuje nowe rekordy, a gdy ćwiczenia różnią się od planu (dodane albo pominięte), pokazuje różnicę i pyta: zaktualizować plan, utworzyć nowy czy zostawić. Liczba serii w planie nigdy nie zmienia się sama.
  - **Przerwa**: po odhaczeniu serii startuje odliczanie (domyślnie 1:30, osobno dla każdego ćwiczenia, kardio bez przerwy), pasek nad menu z −15/+15/Pomiń, przy dłuższych przerwach krótkie piknięcia na 3, 2, 1 s, na końcu dzwonek i wibracja (Ustawienia → Trening, tam też „Testuj sygnał”). Na iPhonie dźwięk gra przy wyłączonym wyciszeniu, miesza się z muzyką, a wibracji iOS nie obsługuje. Licznik działa na znaczniku czasu, więc przetrwa przełączenie aplikacji i odświeżenie; na iOS sygnał zabrzmi dopiero po powrocie do aplikacji.
  - **Plany**: plan to jeden dzień treningowy: ćwiczenia z liczbą serii, zakresem powtórzeń (np. 8–12), opcjonalnym ciężarem startowym, przerwą i oznaczeniem „opcjonalne”. „Udostępnij” pokazuje pełnoekranowy kod QR (jak przy posiłku) z linkiem (`#plan=…`, plan zakodowany w linku, razem z definicjami własnych ćwiczeń), pod nim „Udostępnij jako PDF” (karta planu i dane dla aplikacji, jak przy posiłku; trening w toku tak samo); odbiera się go przyciskiem „Importuj plan” w zakładce Plany: skanując kod albo przyciskiem „Z pliku PDF” pod aparatem. Kto go otworzy, może dopasować liczbę serii i ciężary i zapisać plan u siebie. Trening z historii można zapisać jako plan albo powtórzyć. Starsze plany z kilkoma dniami są dzielone na osobne plany.
  - **Ćwiczenia**: ~160 ćwiczeń po polsku (w tym z kettlebell i z gumami oporowymi) z filtrami partia (lub kardio; ikony: sylwetka z zaznaczoną na kolor partią) → sprzęt z ikonami (maszyny / sztanga / hantle / kettle / masa własna / gumy) i wyszukiwaniem; własne ćwiczenia. Analiza ćwiczenia: najlepsza seria (top set) i szacowany 1RM (wzór Epleya), rekordy, ostatni trening, tabela szacowanego ciężaru na 1–15 powtórzeń obok faktycznych rekordów, wykres postępu, wykres względem masy ciała (szacowany 1RM ÷ średnia waga z 7 dni do dnia treningu) i historia serii. Podciąganie, dipy i pompki (64% masy ciała) oraz własne ćwiczenia z masą ciała, w których dodano kilogramy: szacowany 1RM całego obciążenia (masa ciała + dodatkowe kg) i powtórzenia bez obciążenia (seria z kilogramami przeliczona wzorem Epleya na powtórzenia z samą masą ciała).
  - **Historia**: treningi według miesięcy i podsumowanie tygodnia (treningi, serie, objętość względem poprzedniego tygodnia). Treningi, plany i własne ćwiczenia synchronizują się z Dyskiem Google i są w eksporcie JSON; osobny eksport CSV treningów.
- **Dane**: zapis w przeglądarce (IndexedDB, awaryjnie localStorage), opcjonalna synchronizacja z Google Drive, eksport JSON/CSV, import JSON.

## Pliki

| Ścieżka | Co to jest |
|---|---|
| `scripts/fetch_open_food_facts_db.py` | pobiera i filtruje dane z Open Food Facts → `data/products_pl.json` (`--refresh`: pobiera najnowszy eksport, nawet gdy jest zapisany) |
| `scripts/fitatu_export.py` | pobiera dziennik i wagę prosto z Fitatu (biblioteka `fitatu-api`, bez Premium) → plik do importu w CalTracku |
| `scripts/fitatu_to_caltrack.py` | to samo z plików CSV wyeksportowanych z Fitatu (+ opcjonalnie JSON z wagami) |
| `scripts/hevy_to_caltrack.py` | treningi z eksportu CSV z Hevy → plik do importu w CalTracku (treningi + własne ćwiczenia) |
| `data/products_pl.json` | baza produktów (format opisany niżej) |
| `data/basic_pl.json` | ~140 produktów podstawowych (pieczywo, warzywa, owoce, mięso, mąki, nabiał…) z wagą sztuki / kromki / łyżki; w wyszukiwarce zawsze na górze |
| `data/sample.json` | ~30 przykładowych produktów, używane gdy brak prawdziwej bazy |
| `src/index.html` | szkielet aplikacji: HTML i linie `/*@include ścieżka*/`, które `build.py` zastępuje plikami z `src/` |
| `src/styles/*.css` | style (podstawy, Dziennik, widoki i okna, ĆWICZ) |
| `src/js/config.js` | stałe i miejsca na bazę produktów i wersję |
| `src/js/pure/*.js` | czyste funkcje bez DOM (scalanie stanu, treningi, cele, kod QR), testowane w `tests/` |
| `src/js/app/*.js` | reszta aplikacji, po jednym pliku na obszar (Dziennik, przepisy, skaner, synchronizacja, trening, zdarzenia…) |
| `build.py` | skleja `src/` w jeden plik, wkleja bazę (gzip + base64) i zapisuje `dist/` |
| `dist/caltrack.html` | gotowa aplikacja, samodzielny dokument HTML |
| `dist/caltrack-artifact.html` | ta sama aplikacja jako fragment do artefaktu claude.ai |
| `tests/merge.test.mjs` | testy funkcji scalania danych i innych czystych funkcji |

## Przebudowa danych i aplikacji

Wymagany tylko Python 3 (biblioteka standardowa).

```bash
python3 -I scripts/fetch_open_food_facts_db.py             # pobiera eksport OFF (~1,5 GB, raz), filtruje polskie produkty
python3 -I scripts/fetch_open_food_facts_db.py --refresh   # to samo z najnowszym eksportem (aktualizacja bazy)
python3 build.py                                           # buduje dist/caltrack.html i dist/caltrack-artifact.html
node tests/merge.test.mjs                                  # testy (Node 18+)
```

`build.py` bez `data/products_pl.json` użyje `data/sample.json` i wypisze ostrzeżenie. Wypisuje też rozmiary plików
(limit 15 MB; obecna baza to ok. 1 MB).

Format bazy (`data/products_pl.json`, wartości na 100 g/ml):

```json
{"generated":"…","source":"Open Food Facts (https://world.openfoodfacts.org), ODbL",
 "fields":["code","name","brand","qty","kcal","p","f","c","serv"],
 "rows":[["5900512300108","Masło ekstra","Mlekovita","200 g",748,0.7,82.5,0.7,null]]}
```

## Import z Fitatu

```bash
pip install fitatu-api        # nieoficjalna biblioteka Fitatu (Python 3.11+)
fitatu-api login              # e-mail i hasło -> ~/.fitatu/session.json (konta Apple/Facebook: fitatu-api import-session)
python3 -I scripts/fitatu_export.py -o fitatu.json          # cała historia; zakres: --from 2026-10-01 --to 2026-11-30
```

Plik importujesz w aplikacji: Ustawienia → Dane → Importuj z pliku. Dziennik jest czytany dzień po dniu (bez Fitatu Premium),
waga z historii pomiarów. Bez `--from`/`--to` eksportuje całą historię: od założenia konta (albo najstarszego ważenia) do dziś, przy czym dni z wpisami wyszukuje z dziennego podsumowania kalorii i pobiera tylko je. Posiłki nazywa tak jak eksport CSV z Fitatu (obecne nazwy posiłków, także dla starych dni); `--only-eaten` pomija pozycje nieodhaczone jako zjedzone,
`--no-weights` pomija wagę. Ilości wpisane w Fitatu w jednostkach („2,5 sztuki”, „3 łyżki”, „1 opakowanie”) trafiają do CalTracka jako porcje, nie same gramy (tak samo z CSV, z kolumny „Miara użyteczna”). Identyfikatory wpisów są takie same jak przy imporcie z CSV (`fitatu_to_caltrack.py`), więc
ponowny lub nakładający się import scala dane zamiast je dublować; ponowny import dopisuje porcje do wcześniej zaimportowanych wpisów, nie nadpisując zmian zrobionych w CalTracku.

## Import z Hevy

Eksport: hevy.com → Settings → Export Data → „Export Workout Data” (albo w aplikacji: Profil → Ustawienia → Export & Import Data); powstaje `workouts.csv`.

```bash
python3 -I scripts/hevy_to_caltrack.py workouts.csv -o caltrack-hevy.json
```

Plik importujesz w Ustawienia → Dane → Importuj z pliku. Ćwiczenia z Hevy są dopasowane do wbudowanych (tabela `EXERCISES` w skrypcie), pozostałe trafiają do własnych ćwiczeń; skrypt wypisuje te bez dopasowania (partia i sprzęt są wtedy zgadywane). Eksport z polskiej wersji Hevy (daty „16 lis 2026”, polskie nazwy ćwiczeń, tabela `PL_TITLES`) też jest obsługiwany. Rodzaje serii przechodzą 1:1 (rozgrzewka, drop set, do upadku), funty i mile są przeliczane. Identyfikatory treningów pochodzą z godziny startu i nazwy, więc ponowny import scala dane. Nie przechodzą: RPE, notatki, superserie, opis treningu, a eksport Hevy nie zawiera pięter ze steppera (tylko czas).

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

Client ID możesz też wpisać na stałe w `src/js/config.js` (`const DEFAULT_CLIENT_ID = '…'`) i przebudować.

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

- **Skaner kodów** (okno dodawania → „Skaner”): podgląd z kamery na żywo działa tylko przez `https://` albo na `localhost`.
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

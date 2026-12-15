# 9. Błędy i usterki wykryte w fazie testowania

## 9.1 Sprawdzone scenariusze

Wyniki potwierdzono 17 listopada 2026 r. w lokalnym środowisku z PostgreSQL
i RabbitMQ uruchomionymi przez Docker Compose. Testy API korzystały z osobnej
bazy testowej. Playwright uruchomił Chrome i połączył się z działającym API,
menu i kontami demonstracyjnymi.

| ID | Co sprawdzono | Wynik |
|---|---|---|
| T-01 | Rejestrację, logowanie, wylogowanie, ciasteczko HttpOnly, CSRF i odrzucenie próby nadania sobie roli | Testy API zakończone powodzeniem |
| T-02 | Cenę naliczaną przez serwer, walidację ilości, daty i aktywności dania oraz brak zapisów po odrzuceniu zamówienia | Testy API zakończone powodzeniem |
| T-03 | Dostęp do własnych zamówień, brak dostępu do zamówień innego klienta i odczyt przez menedżera | Testy API zakończone powodzeniem |
| T-04 | Wpis outbox po złożeniu zamówienia, zachowanie po symulowanym odrzuceniu publikacji i ponowienie | Testy API zakończone powodzeniem |
| T-05 | Rejestrację, zamówienie dwóch porcji, odświeżenie potwierdzenia i odszukanie zamówienia w panelu menedżera | Test Playwright zakończony powodzeniem |
| T-06 | Filtrowanie menu, układ przy różnych szerokościach i fokus klawiatury | Test mobilny przy 390 px przeszedł. Sprawdzono brak przewijania poziomego przy 390, 1280, 1536 i 1920 px oraz widoczny fokus po użyciu klawisza Tab przy 1920 px. |
| T-07 | Publikację zdarzeń do działającego brokera | Wpis zamówienia z testu przeglądarkowego otrzymał znacznik publikacji. W nowej kolejce magazynu były trzy komunikaty, w tym zdarzenia z danych demonstracyjnych. |
| T-08 | Walidację OpenAPI i budowę interfejsu z wygenerowanymi typami | Schemat bez ostrzeżeń, kontrola TypeScript i budowa zakończone powodzeniem |
| T-09 | Dostęp administratora do panelu Django | W Chrome zalogowano się kontem demonstracyjnym i otwarto listę dań. |
| T-10 | Automatyczne sprawdzenie całego repozytorium w GitHub Actions | Uruchomienie z 20 listopada 2026 r.: ruff, kontrola TypeScript, ESLint, Prettier, budowa frontendu, 25 testów API Zamówień, 21 testów API Zasobów i 5 scenariuszy Playwright zakończone powodzeniem. |
| T-11 | Przyjęcie dostawy po utracie odpowiedzi | Pierwszy zapis zwrócił `201`. Po utracie odpowiedzi i odświeżeniu karty przeglądarka wysłała ten sam UUID i te same dane. Serwer zwrócił `200`. W historii był jeden wpis, a zapas wzrósł o 2,5 kg. |
| T-12 | Zapis receptury, uzupełnienie braku i ponowienie rezerwacji | Zamówienie dwóch porcji czekało na brakujący 1 kg. Po przyjęciu 1 kg i ponowieniu magazyn pokazał udaną rezerwację, a RabbitMQ przekazał wynik do zamówienia klienta. |
| T-13 | Odczyt magazynu przez menedżera i utrata sesji | Menedżer odczytał historię i recepturę. Formularze zapisu były dostępne magazynierowi. Po wylogowaniu dane historii zniknęły i pojawił się ekran logowania. |

Od 20 listopada testy uruchamiają się automatycznie przy każdym wysłaniu zmian do
repozytorium (plik `.github/workflows/check.yml`), więc wynik jest widoczny przy
każdym commicie na GitHubie.

24 listopada w izolowanym środowisku z PostgreSQL, RabbitMQ i Chrome przeszło
25 testów Zamówień, 21 testów Zasobów i 11 scenariuszy Playwright. Sprawdzono
formularz przyjęcia przy 390, 1280 i 1920 px oraz w emulacji skali 125% przy
1536 px. Formularz receptury obejrzano również w układzie mobilnym.

26 listopada po uruchomieniu Realizacji przeszło 25 testów Zamówień,
21 testów Zasobów, 4 testy Realizacji i 12 scenariuszy Playwright w przebiegu
z Chrome. Środowisko miało osobny PostgreSQL i RabbitMQ. Testy Realizacji
sprawdziły powtórną dostawę zdarzenia, anulowanie przed i po zdarzeniu
gotowości oraz odrzucenie nieprawidłowych danych. Playwright potwierdził
dostęp do sesji dla kuchni i kierowcy, odrzucenie magazyniera i wymaganie
logowania. Walidacja OpenAPI Realizacji i budowa frontendu przeszły.

Po etapie 23 przeszło 30 testów Zamówień, 21 testów Zasobów, 8 testów
Realizacji i 13 scenariuszy Playwright z Chrome na osobnym PostgreSQL
i RabbitMQ. Sprawdzono migrację istniejących rezerwacji, filtrowanie listy
i sumy porcji ponad jedną stronę oraz konflikt równoczesnego anulowania
i rozpoczęcia produkcji. W scenariuszu integracyjnym klient zobaczył
stany do spakowania, a dwukrotne żądanie przygotowania pomniejszyło
zapas fizyczny o ilość z rezerwacji tylko raz.

### Odbiór etapów 24–26, 27 listopada 2026

Polecenie `node scripts/test-e2e.mjs --backend` z `PW_BROWSER_CHANNEL=chrome`
uruchomiło trzy API i trzy procesy zdarzeń z osobnymi bazami PostgreSQL i brokerem
RabbitMQ. Testy działały na świeżych danych demonstracyjnych. Przeszły 33 testy
Zamówień, 21 Zasobów, 11 Realizacji i 17 scenariuszy Playwright. Kontrole Django
dla trzech serwisów potwierdziły zgodność modeli i migracji. Wygenerowane opisy
OpenAPI trzech serwisów były zgodne z plikami w repozytorium. Przeszły Ruff,
TypeScript, ESLint, Prettier i budowa produkcyjna frontendu.

| Wymaganie | Próba i obserwowany wynik |
|---|---|
| FR-20 | Po rezerwacji kuchnia zobaczyła zamówienie na wybrany dzień i porcje według dań. Test API obejmuje sumę z więcej niż jednej strony. |
| FR-21 | Kuchnia rozpoczęła przygotowanie i spakowała posiłek. Test wyścigu z anulowaniem dopuścił jedną operację. Powtórne przyjęcie zdarzenia przygotowania rozliczyło zapas raz. |
| FR-22 (częściowo) | Menedżer wybrał aktywnego kierowcę. Testy API odrzuciły nieaktualny przydział i zmianę po zakończeniu dostawy. Przydział według stref pozostaje w dalszym rozwoju. |
| FR-23 | W dwóch osobnych przebiegach kierowca zapisał doręczenie i nieudaną dostawę. Menedżer zobaczył odpowiedni licznik. Drugi zalogowany kierowca otrzymał 404 przy odczycie kontaktu i próbie zapisu wyniku. |
| FR-24 | Klient zobaczył spakowanie, przydział i końcowy wynik. Test konsumenta dostarczył wynik przed przydziałem i powtórzył komunikat. Końcowy status klienta pozostał poprawny. |

W Chrome sprawdzono panel kuchni i przydział przy 1280 px oraz dane kontaktowe,
odnośnik telefoniczny i oba przyciski wyniku przy 375 px. Otwarta dostawa mieściła
się na ekranie telefonu bez przewijania w poziomie. Scenariusz magazynu objął brak
składników, uzupełnienie i ponowienie rezerwacji.

W tym przebiegu nie mierzono obciążenia, nie odtwarzano bazy ani nie zmieniano
skalowania systemowego interfejsu. Wyniki funkcjonalne dotyczą lokalnego środowiska testowego.

### Przebieg po poprawce U-17, 3 grudnia 2026

Po poprawce podsumowania zamówień GitHub Actions sprawdził zmianę najpierw na
osobnej gałęzi, a potem na gałęzi głównej. W obu przebiegach przeszły
34 testy Zamówień, 21 Zasobów, 11 Realizacji i 17 scenariuszy Playwright.
Nowy test API składa dwa zamówienia, anuluje jedno i sprawdza podsumowanie
menedżera bez filtra oraz z filtrem daty dostawy.

### Weryfikacja terminu dostawy

[GitHub Actions dla wersji 1e1c998](https://github.com/makskosciolek/catering-management-system/actions/runs/49396963989)
potwierdził 35 testów Zamówień, 21 Zasobów, 11 Realizacji i 17 scenariuszy
Playwright. API przyjmuje ostatni dozwolony dzień, a późniejszą datę odrzuca
bez zapisu zamówienia i zdarzenia.

### Weryfikacja listy zakupów

W lokalnym przebiegu na osobnych bazach i kolejce przeszło 35 testów Zamówień,
30 Zasobów, 11 Realizacji i 18 scenariuszy Playwright. Sprawdzono także Ruff,
TypeScript, ESLint, Prettier, budowę frontendu i zgodność migracji.

| Próba | Wynik |
|---|---|
| 5 kg na zamówienia, 3 kg wolne, 1 kg minimum | Do kupienia 3 kg. Po doliczeniu 4 kg z wcześniejszego dnia wynik to 7 kg. |
| Brak receptury i jej uzupełnienie | API zgłasza brak raz dla dania. Po uzupełnieniu przelicza wszystkie porcje bez ponowienia rezerwacji. |
| Dwie porcje po 0,5 kg, minimum 1 kg, brak zapasu | Menedżer widzi 2 kg. Po przyjęciu 1 kg i ponowieniu rezerwacji zostaje 1 kg do kupienia na minimum. |
| Ograniczenia dostępu | Menedżer i administrator mają odczyt. Klient, magazynier, kuchnia i kierowca otrzymują 403. |
| Widok w Chrome | Sprawdzono klawiaturę, długą nazwę, ładowanie, brak receptury, pusty wynik, błąd i ponowienie. Strona mieściła się w 390, 1280 i 1920 px oraz przy emulacji 1536 px ze skalą 1,25. |

### Próba techniczna instalacji lokalnej

Na czystych wolumenach uruchomiono dziewięć kontenerów. Oba scenariusze
Playwright od koszyka po wynik dostawy przeszły przez Nginx. Sprawdzono
również otwarcie widoku zakupów po odświeżeniu, pliki panelu Django i Swaggera
oraz odpowiedź 404 na próbę wejścia z przeglądarki do `/internal/`.
Po zatrzymaniu, uruchomieniu i ponownym wczytaniu danych demo pozostały
cztery zamówienia, cztery rezerwacje i dwie dostawy z dotychczasowymi wynikami.
Wyniki kolejnej instalacji i czas startu opisuje [protokół techniczny](../proby/instalacja.md).

### Próba kopii i odtworzenia

Przed wykonaniem [kopii](../instalacja.md#5-kopia-trzech-baz) sprawdzono,
że wszystkie trzy usługi opublikowały swoje zdarzenia. Trzy kolejki robocze
i trzy kolejki wiadomości odrzuconych były puste. Po wstrzymaniu zapisów
wyeksportowano bazy, po czym skrypt wznowił pracę aplikacji.

Kopię odtworzono w osobnym projekcie z nowymi wolumenami na tym samym
komputerze. Liczby wierszy i skróty zawartości 15 tabel Zamówień, 17 tabel
Zasobów i 12 tabel Realizacji zgadzały się przed uruchomieniem aplikacji
i po nim. Menedżer w oddzielnych sesjach Chrome otrzymał z obu instalacji
te same dane dla czterech zamówień, czterech rezerwacji, jedenastu składników,
listy zakupów i dwóch dostaw. Skrypt odrzucił archiwum z błędną sumą kontrolną
przed uruchomieniem kontenerów.

## 9.2 Rejestr usterek

| ID | Okoliczności | Objaw i skutek |
|---|---|---|
| U-01 | Pierwsze uruchomienie Docker Compose z już otwartego PowerShell | Docker CLI był dostępny po pełnej ścieżce, ale nie znalazł programu `docker-credential-desktop`. Nie można było pobrać obrazów. |
| U-02 | Walidacja OpenAPI dla listy zamówień | Generator nie rozpoznał typu parametru `delivery_date` opisanego klasą pola serializatora. Walidacja zgłosiła ostrzeżenie. |
| U-03 | Oględziny menu przy szerokości 390 px | Rysunek talerza znalazł się częściowo pod nagłówkiem. Pogarszał czytelność nagłówka na wąskim ekranie. |
| U-04 | Ponowne uruchomienie instalacji przy działającym Vite na Windowsie | `npm ci` nie mógł podmienić używanego pliku `esbuild.exe`. Instalator kończył się po częściowym wykonaniu. |
| U-05 | Uruchomienie Zamówień na istniejącym wolumenie z niezgodnym schematem bazy | Zapis zamówienia kończył się błędem 500. Tabela zawierała dodatkową obowiązkową kolumnę, której aplikacja nie wypełniała. |
| U-06 | Przegląd reguł składania zamówienia pod kątem procesu w kuchni | Klient mógł złożyć zamówienie z dostawą na bieżący dzień albo na jutro późnym wieczorem. Kuchnia planuje produkcję dzień wcześniej, więc takie zamówienie nie zostałoby przygotowane na czas. |
| U-07 | Przegląd walidacji formularzy zamówienia i profilu | Pole telefonu przyjmowało dowolny tekst, np. „zadzwonić do recepcji” albo „123”. Kierowca nie mógłby skontaktować się z klientem przy dostawie. |
| U-08 | Przegląd obsługi błędów sieci przy składaniu zamówienia | Gdy serwer zapisał zamówienie, ale odpowiedź nie dotarła do przeglądarki, klient widział błąd i mógł kliknąć ponownie. Drugie żądanie tworzyło drugie zamówienie, nowe zdarzenie i drugą rezerwację składników. |
| U-09 | Wycofanie dania z menu, gdy klient ma je w koszyku | Pozycja znikała z koszyka i z wysyłanego zamówienia, ale licznik porcji w nawigacji nadal ją uwzględniał. Klient mógł złożyć niepełne zamówienie, nie wiedząc o tym. |
| U-10 | Porównanie wymagania FR-06 z działaniem wyszukiwarki | Wymaganie i API przewidują wyszukiwanie po alergenach, ale wyszukiwarka w menu sprawdzała tylko nazwę i opis dania. Wpisanie np. „gluten” nie zwracało dań z tym alergenem. |
| U-11 | Konto pracownika utworzone w panelu Django z wielkimi literami w adresie | Panel zapisywał adres w podanej postaci, a logowanie porównuje adres zapisany małymi literami. Pracownik nie mógł zalogować się w aplikacji. Dodatkowo rejestracja przyjmowała adres dłuższy niż 254 znaki, który baza odrzucała błędem serwera. |
| U-12 | Uruchomienie testów w GitHub Actions po zmianie odświeżania panelu zamówień | Aby zmniejszyć liczbę żądań, lista i szczegóły zamówień odświeżały się co 30 sekund, gdy żadne zamówienie nie czekało na magazyn. Test „po utracie sesji panel ukrywa zapisane dane” wykazał, że po wylogowaniu w innym miejscu dane zamówień pozostawały widoczne do 30 sekund, zamiast zniknąć po kilku sekundach. |
| U-13 | Pierwszy pełny przebieg po dodaniu testów magazynu | Wszystkie przeglądarki testowe logowały się z jednego adresu. Po dziesięciu logowaniach w ciągu minuty serwer zwrócił `429`. Dwa scenariusze zakończyły się na ekranie logowania. |
| U-14 | Oględziny formularza przyjęcia w Chrome przy szerokości 390 px | Pola składnika i ilości dzieliły jeden wiersz. Pole wyboru przycinało nazwę dłuższego składnika. |
| U-15 | Sprawdzenie schematu dostaw po wygenerowaniu OpenAPI | Odczyt przydzielonej dostawy zwracał pusty wynik przed doręczeniem, a typ odczytu dopuszczał wyłącznie wyniki końcowe. |
| U-16 | Oględziny kart kuchni i kierowcy w Chrome | Pojedyncza porcja miała etykietę „1 porcji”, a jednostronicowa lista wyświetlała dwa nieaktywne przyciski nawigacji. |
| U-17 | Przegląd kodu podsumowania Zamówień po dodaniu anulowania | Liczniki „Zamówienia” i „Porcje” w panelu menedżera uwzględniały zamówienia anulowane. Na wybrany dzień pokazywały więcej porcji, niż kuchnia miała przygotować. |
| U-18 | Porównanie koszyka z regułą serwera | Kalendarz pozwalał wybrać datę późniejszą niż dopuszczał serwer. Klient dowiadywał się o limicie po próbie wysłania formularza. |
| U-19 | Pierwsza próba wykonania kopii na Windowsie | PowerShell odnalazł dwa pliki o nazwie Docker. Połączenie ścieżek w jedną uniemożliwiło uruchomienie eksportu. Usługi wznowiły pracę, ale kopia była niekompletna. |

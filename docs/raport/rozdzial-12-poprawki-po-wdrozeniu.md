# 12. Edycje kodu na podstawie wyników wdrożenia i utrzymania

## 12.1 Przyczyna usterki W-01

[Próba zatrzymania usług](rozdzial-11-bledy-po-wdrozeniu.md) wykazała, że
wszystkie trzy procesy obsługi zdarzeń kończą pracę z kodem 137.
[Skrypt startowy](../../infra/backend/start.sh) uruchamia polecenie Django
`publish_events --consume` jako proces główny kontenera. Poprzednia wersja
nasłuchiwała wiadomości w pętli bez warunku zakończenia i bez własnej
obsługi SIGTERM. Po wyczerpaniu czasu na zatrzymanie Docker wymuszał
zakończenie procesu sygnałem SIGKILL.

## 12.2 Zmiana w obsłudze zdarzeń

W wersji `59fb96d` zmieniono [wspólne polecenie usług](../../backend/packages/core/src/cateringhub_core/worker.py).
W trybie odbioru sygnał SIGTERM ustawia znacznik zatrzymania.
Obsługa sygnału nie przerywa transakcji ani nie zamyka kanału w trakcie
wykonywania operacji.

| Moment otrzymania sygnału | Zachowanie procesu |
|---|---|
| Obsługa wiadomości | Po poprawnym zapisie wyniku proces potwierdza odbiór wiadomości i wychodzi z pętli. |
| Publikowanie zdarzenia | Po zakończeniu publikacji proces pomija kolejny odczyt kanału. |
| Brak połączenia z RabbitMQ | Po stwierdzeniu żądania zatrzymania proces kończy pracę bez kolejnej próby połączenia. |

Po wyjściu z pętli zamyka się połączenie z brokerem. Polecenie przywraca
poprzednią obsługę sygnału także w razie wyjątku. Tryby `--once` i
`--replay-order` zachowały dotychczasowe działanie. Poprawka nie zmieniła
schematu baz, kontraktów API ani formatu zdarzeń.

## 12.3 Testy regresji

[Pięć testów](../../backend/services/orders/tests/test_worker.py) sprawdza
zatrzymanie w trakcie odbioru, publikacji i błędu połączenia, przywrócenie
obsługi sygnału po wyjątku oraz oba polecenia jednorazowe. Testy wywołują
funkcję obsługi sygnału w kontrolowanych warunkach. Rzeczywiste sygnały
Dockera sprawdzono w instalacji próbnej.

W odizolowanym środowisku przeszło 40 testów Zamówień, w tym pięć nowych,
30 testów Zasobów, 11 Realizacji oraz 18 scenariuszy Playwright. Sprawdzono
również Ruff, TypeScript, ESLint, Prettier, budowę aplikacji webowej
i zgodność modeli z migracjami we wszystkich trzech usługach.

## 12.4 Ponowne wdrożenie i wycofanie zmiany

15 grudnia 2026 r. na tej samej instalacji próbnej zachowano poprzednie obrazy
backendu i aplikacji webowej. [Skrypt próby](../../tests/pilot/redeploy.ps1)
sprawdził sumy kontrolne plików kopii, zbudował obrazy, uruchomił poprawioną
aplikację, przywrócił poprzednią wersję i ponownie uruchomił poprawioną.
Wolumeny PostgreSQL i RabbitMQ pozostały te same. Wycofanie samych obrazów
było możliwe, ponieważ poprawka nie wymagała migracji.

| Kontrola | Przed zmianą | Po aktualizacji | Po wycofaniu | Po ponownym wdrożeniu |
|---|---|---|---|---|
| Aplikacja | `e13b193` | `59fb96d` | `e13b193` | `59fb96d` |
| API odpowiadające przez Nginx | 3 | 3 | 3 | 3 |
| Kolejki robocze z odbiorcą | 3 | 3 | 3 | 3 |
| Tabele zgodne z kopią | 44 | 44 | 44 | 44 |

Porównano liczby wierszy i skróty zawartości 15 tabel Zamówień, 17 Zasobów
i 12 Realizacji. W sześciu kontenerach backendu sprawdzono identyfikator obrazu.
Przy pierwszym porównaniu obrazów web identyfikatory różniły się mimo tych
samych warstw i konfiguracji. Dlatego dla Nginx test porównuje warstwy
systemu plików i konfigurację obrazu. Po zmianie testu powtórzono pełny cykl.

## 12.5 Wynik weryfikacji W-01

| Kryterium | Przed poprawką | Po poprawce |
|---|---|---|
| Kody zakończenia trzech procesów obsługi zdarzeń | 137, 137, 137 | 0, 0, 0 |
| Sygnały zarejestrowane przez Docker | SIGTERM, następnie SIGKILL | Tylko SIGTERM |
| Czas zatrzymania dziewięciu usług | 4969 ms | 2543 ms |
| Zgodność tabel po restarcie | 44 z 44 | 44 z 44 |
| Kolejki robocze z odbiorcą po restarcie | 3 z 3 | 3 z 3 |

Przy osobnym zatrzymaniu odbiorca Zasobów również zwrócił kod 0.
Zamówienie przyjęte w czasie przerwy po wznowieniu pracy uzyskało jedną
rezerwację. Trzy scenariusze obejmujące dzień pracy, układ ekranów i awarie
przeszły w instalacji próbnej. Po ich zakończeniu nie było zaległych zdarzeń
ani wiadomości w kolejkach roboczych i kolejkach odrzuceń. Przy końcowym
wyłączeniu wszystkie dziewięć kontenerów ponownie zwróciło 0.

Usterkę W-01 zamknięto po spełnieniu kryteriów z rozdziału 11.
Czasy zatrzymania dotyczą pojedynczych prób. O wyniku weryfikacji decydowały
kody zakończenia, brak wymuszonego przerwania i poprawne wznowienie pracy.
[Polecenia i wyniki powtórzonych prób](../proby/ponowne-wdrozenie.md)
obejmują też pomiary czasu odpowiedzi po zmianie.

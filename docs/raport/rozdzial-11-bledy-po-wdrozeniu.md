# 11. Błędy wykryte po wdrożeniu

## 11.1 Cel i warunki próby

15 grudnia 2026 r. sprawdzono, czy po instalacji SmakBox można przyjąć
zamówienie, ustalić braki w magazynie, przygotować posiłki i zapisać wynik
dostawy. Druga część próby obejmowała przerwy w komunikacji, zatrzymanie
usług, odtworzenie danych oraz pomiar czasu odpowiedzi.

Użyto aplikacji w wersji `e13b193` i skryptów instalacyjnych z wersji
`73735e2`. Na jednym komputerze z Windows 11 uruchomiono projekt Docker
Compose `cateringhub-trial` z osobną konfiguracją, siecią i pustymi wolumenami.
Nginx udostępniał aplikację na porcie 8082 tylko na tym komputerze.
Próby wykonano na fikcyjnych danych. Scenariusze i polecenia zebrano
w wersji `e0e703c`.

## 11.2 Instalacja i przebieg dnia pracy

Uruchomienie dziewięciu kontenerów wraz z migracjami zajęło 21,44 s.
Wczytanie danych demonstracyjnych trwało 7,07 s. Wszystkie trzy API
odpowiadały. Każda kolejka robocza miała odbiorcę. Podczas instalacji
Docker korzystał z pobranych wcześniej obrazów i warstw budowania.
Konfigurację komputera i sposób pomiaru podaje [protokół instalacji](../proby/instalacja.md).

W [próbie dnia pracy](../proby/dzien-pracy.md) Playwright użył siedmiu
sesji Chrome. Administrator utworzył konto magazyniera i dodał danie.
Magazynier zapisał recepturę po 0,5 kg marchwi na porcję i minimum 1 kg.
Klient zamówił dwie porcje. Przy pustym magazynie menedżer zobaczył
2 kg do kupienia. Po przyjęciu 3 kg i ponowieniu rezerwacji marchew
zniknęła z listy zakupów.

| Przebieg | Wynik |
|---|---|
| Przygotowanie, zmiana kierowcy i doręczenie | Kuchnia zużyła 1 kg. Po zmianie przydziału pierwszy kierowca utracił dostęp do kontaktu klienta. Drugi zapisał doręczenie. |
| Anulowanie po rezerwacji | Zwolniono rezerwację. W magazynie pozostały 2 kg. |
| Przygotowanie i nieudana dostawa | Klient zobaczył wynik, a stan marchwi wyniósł 1 kg. Menedżer odnotował jedno doręczenie i jedną nieudaną dostawę. |

## 11.3 Odporność i wydajność

| Sprawdzenie | Wynik przed poprawką |
|---|---|
| Przerwa w działaniu RabbitMQ lub odbiorcy Zasobów (NFR-04) | Zamówienie czekało na obsługę. Po wznowieniu pracy powstała jedna rezerwacja. |
| Niedostępne API Zamówień (NFR-02) | Zasoby i Realizacja zwróciły HTTP 503 przy braku możliwości potwierdzenia sesji. Po wznowieniu pracy zwróciły HTTP 200. |
| Równoczesne zamówienia i ponowna publikacja zdarzeń (NFR-06) | Dwie porcje wymagały łącznie 0,44 kg pomidorów. Po anulowaniu obu zamówień stan magazynu zgadzał się z początkowym. |
| Czas odpowiedzi (NFR-07) | Przy 1, 10 i 25 wirtualnych użytkownikach odnotowano 432 poprawne odczyty. Najwyższy 95. percentyl wyniósł 91,12 ms dla menu, 82,14 ms dla zamówień i 104,19 ms dla zakupów. |
| Widoki menedżera (NFR-10) | Pięć ekranów mieściło się w oknie przy czterech ustawieniach szerokości, w tym przy 390 px. |
| Restart i odtworzenie kopii | Zgodność 44 tabel w trzech bazach po obu próbach. Podczas zatrzymania usług wykryto usterkę W-01. |

Pomiar odczytów dotyczył jednej sesji menedżera i małego zbioru danych.
Nie określa maksymalnej liczby klientów ani dostępności w ciągu miesiąca.
[Protokół odporności i wydajności](../proby/odpornosc.md) zawiera wyniki
poszczególnych serii, zużycie zasobów oraz sposób powtórzenia prób.

## 11.4 Rejestr błędów po wdrożeniu

### W-01. Wymuszone zamknięcie procesów obsługi zdarzeń

| Pole | Ustalenie |
|---|---|
| Data i miejsce | 15 grudnia 2026 r., lokalna instalacja SmakBox, wersja aplikacji `e13b193` |
| Jak odtworzyć | Uruchomić instalację próbną, zaczekać na trzech odbiorców i wykonać `pwsh -File tests/pilot/restart.ps1`. Sprawdzić kody zakończenia kontenerów. |
| Oczekiwany wynik | Po żądaniu zatrzymania proces kończy bieżącą operację, zamyka połączenie z brokerem i zwraca kod 0. |
| Wynik próby | Procesy Zamówień, Zasobów i Realizacji po sygnale SIGTERM otrzymały SIGKILL. Każdy zwrócił kod 137. Pozostałe sześć kontenerów zwróciło 0. |
| Powtarzalność | Osobne zatrzymanie odbiorcy Zasobów również zakończyło się kodem 137. Docker w próbie pełnego restartu nie zgłosił braku pamięci. |
| Skutek i ryzyko | Zatrzymanie projektu trwało 4969 ms. Wymuszone zakończenie może przerwać pracę między zapisem wyniku a potwierdzeniem wiadomości. Wtedy broker może dostarczyć ją ponownie. W próbie po restarcie nie wykryto zmian danych. |
| Warunek zamknięcia usterki | Trzy procesy kończą pracę z kodem 0, po starcie wracają odbiorcy, a zawartość tabel pozostaje zgodna. Należy też ponowić próbę przerwy w obsłudze zamówień. |

Przyczynę, zmianę w kodzie i wynik ponownego wdrożenia opisano
w [rozdziale 12](rozdzial-12-poprawki-po-wdrozeniu.md).

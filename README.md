# CateringHub – system wspomagający działalność firmy kateringowej

Projekt realizowany w ramach przedmiotu **Inżynieria Oprogramowania 2026/2027**.

Temat: **Tworzenie oprogramowania dla firmy kateringowej**

## Opis

CateringHub to aplikacja webowa wspierająca pracę firmy kateringowej: od przyjęcia
zamówienia od klienta, przez planowanie produkcji w kuchni i organizację dostaw,
aż po analizę statystyk i prognozowanie zapotrzebowania na zasoby.

Produkt jest projektowany jako platforma w modelu **SaaS**, z której mogą korzystać
różne firmy kateringowe bez utrzymywania własnej infrastruktury IT.

### Główne funkcje produktu

| Mikroserwis | Zakres | Stan w tej wersji |
|---|---|---|
| Zamówienia (`orders`) | Konta, menu, koszyk, zamówienia, historia klienta i statystyki sprzedaży | Działają obsługa zamówień, publikacja zdarzeń oraz liczniki zamówień i porcji. Wartość sprzedaży i popularność dań są planowane. |
| Zasoby (`inventory`) | Przyjęcia składników, receptury, rezerwacje i planowanie zapotrzebowania | Panel obsługuje składniki, przyjęcia, receptury, ponowienia rezerwacji i [listę zakupów](docs/inventory.md#3-lista-zakupów). Serwis rezerwuje składniki na podstawie zdarzeń zamówień. |
| Realizacja (`fulfillment`) | Lista produkcyjna kuchni, przydział i obsługa dostaw oraz wskaźniki ich wykonania | API obsługuje produkcję, ręczny przydział i wynik dostawy. Klient widzi postęp aż do zakończenia dostawy. |

### Role użytkowników

| Rola | Zakres dostępu |
|---|---|
| Klient | Menu, składanie i przegląd własnych zamówień, edycja profilu |
| Magazynier | Stany i historia przyjęć, dodawanie składników, zapisywanie przyjęć i receptur oraz ponawianie rezerwacji. |
| Pracownik kuchni | Lista produkcyjna, zmiana statusu przygotowania zamówień |
| Kierowca | Przydzielone dostawy, zmiana statusu dostawy |
| Menedżer | Przegląda zamówienia, podsumowanie i dane Zasobów. Przydziela kierowców i sprawdza wyniki dostaw dla wybranego dnia. |
| Administrator | Zarządza kontami, rolami i menu w panelu Django. Ma dostęp do odczytu i zapisu w panelu Magazyn. |

Prototyp obsługuje jedną fikcyjną firmę, SmakBox. Po zalogowaniu kuchnia trafia
do planu produkcji, a kierowca do własnych dostaw. Menedżer przechodzi z panelu
zamówień do zakładki **Dostawy**, wybiera dzień i przydziela spakowane zamówienia.

## Technologie

- **Backend:** Python, Django, Django REST Framework
- **Frontend:** React, TypeScript, Vite
- **Baza danych:** PostgreSQL
- **Kolejka komunikatów i zdarzenia:** RabbitMQ
- **Konteneryzacja:** Docker, Docker Compose
- **Kontrola wersji:** Git, GitHub

## Wersja do prób na jednym komputerze

Przy uruchomionym Docker Desktop wykonaj w PowerShell 7.2 lub nowszym
`pwsh -File scripts/pilot.ps1 start`. Aby wczytać dane demonstracyjne, wykonaj
`pwsh -File scripts/pilot.ps1 demo`. Otwórz [SmakBox](http://127.0.0.1:8080).
[Instrukcja instalacji](docs/instalacja.md) opisuje osobną konfigurację, kontrolę
stanu i zatrzymanie bez utraty danych. Opisuje także [diagnostykę](docs/instalacja.md#4-diagnostyka),
[kopię trzech baz](docs/instalacja.md#5-kopia-trzech-baz) oraz [odtworzenie w osobnym projekcie](docs/instalacja.md#6-sprawdzenie-odtworzenia).

## Uruchomienie lokalne

Na Windows potrzebujesz PowerShell 7, uruchomionego Docker Desktop, `uv`
i Node.js 24 z npm. W katalogu repozytorium wykonaj:

```powershell
pwsh -File scripts/setup.ps1
pwsh -File scripts/dev.ps1
```

Pierwsze polecenie przygotowuje lokalny plik `.env`, uruchamia PostgreSQL
i RabbitMQ, instaluje zależności, stosuje migracje i ładuje fikcyjne dane.
Drugie uruchamia API i proces obsługi zdarzeń trzech serwisów oraz Vite. Otwórz
[CateringHub](http://localhost:5173/). Na ekranie logowania przyciski
z nazwami ról uzupełniają dane demonstracyjne klienta, menedżera, magazyniera,
kuchni lub kierowcy.

W zakładce **Magazyn** widać zapas fizyczny, ilość zarezerwowaną, dostępny
zapas i próg minimalny. Można wyświetlić tylko składniki poniżej minimum
i przejrzeć wyniki rezerwacji. Menedżer i administrator przechodzą z rezerwacji
do szczegółów zamówienia.

Magazynier może dodać składnik w widoku stanów. W zakładce **Przyjęcia** zapisuje
dostawę i widzi historię, a w zakładce **Receptury** ustala ilości na porcję.
Po uzupełnieniu zapasu lub receptury wybiera **Ponów rezerwację** przy zamówieniu
z brakiem. Szczegóły przebiegu opisano w [instrukcji Zasobów](docs/inventory.md).

Złóż zamówienie jako klient, a następnie odszukaj je w panelu menedżera po
adresie e-mail. Nowe zamówienie czeka na wynik z Zasobów. Szczegóły zamówienia
pokazują po chwili „Składniki zarezerwowane” albo „Brak składników lub receptury”.
Termin dostawy można wybrać najwyżej 30 dni naprzód (`ORDER_MAX_DAYS_AHEAD`).
Klient może anulować zamówienie do godziny granicznej, dopóki kuchnia nie
rozpoczęła produkcji. Zasoby zwalniają wtedy zarezerwowane składniki.
Jeśli odpowiedź po złożeniu zamówienia zaginie, koszyk pozwala sprawdzić
zapis przed kolejną próbą.

[Opis API Zamówień](http://localhost:5173/api/orders/v1/docs/),
[opis API Zasobów](http://localhost:5173/api/inventory/v1/docs/),
[opis API Realizacji](http://localhost:5173/api/fulfillment/v1/docs/) i
[panel Django](http://localhost:8001/api/orders/admin/) działają po uruchomieniu
aplikacji. Polecenie `seed_demo` tworzy też lokalne konta
`kuchnia@smakbox.example` i `kierowca@smakbox.example` z tym samym hasłem co
pozostałe konta demonstracyjne. Drugie konto `kierowca2@smakbox.example` pozwala
sprawdzić zmianę przydziału i prywatność danych dostawy. Punkt `/api/fulfillment/v1/session/` zwraca
aktualną rolę zalogowanego pracownika uprawnionego do Realizacji.

W API Realizacji wybierz datę dostawy przez `production/?delivery_date=RRRR-MM-DD`.
`production/summary/` z tym samym parametrem zlicza porcje z całego dnia.
Kuchnia używa operacji `start/`, `prepare/` i `pack/` dla wybranego zamówienia.
Żądania zapisu wymagają nagłówka `X-CSRFToken` z `/api/orders/v1/auth/csrf/`.
Po przygotowaniu Zasoby rozliczają składniki, a klient widzi postęp w zamówieniu.

Pod `/api/fulfillment/v1/deliveries/` menedżer wybiera datę dostawy i widzi
spakowane zamówienia. `drivers/` zwraca aktywnych kierowców. Operacja
`{order_id}/assign/` przyjmuje `driver_id`. Przy zmianie przydziału wymaga
także dotychczasowego `previous_driver_id`. Kierowca widzi wyłącznie swoje
dostawy. Otwiera `{order_id}/contact/` i zapisuje przez `{order_id}/result/`
wynik `delivered` lub `failed`. Po zapisaniu wyniku kontakt zostaje zamknięty.
`summary/?delivery_date=RRRR-MM-DD` zestawia wyniki według planowanej daty.
Dzień faktycznego doręczenia jest liczony w strefie Europe/Warsaw.

Ctrl+C zatrzymuje procesy aplikacji. Logi znajdziesz w `.artifacts/dev/`.
Jeśli chcesz zatrzymać też PostgreSQL i RabbitMQ, użyj `docker compose stop`.
Przy aktualizacji istniejącego środowiska zatrzymaj procesy z `scripts/dev.ps1`
i uruchom ponownie `scripts/setup.ps1`. Migracja przekazuje do Realizacji także
wcześniej zarezerwowane zamówienia z aktualną lub przyszłą datą dostawy.
Postępowanie ze starszym wolumenem brokera i ponawianie publikacji opisano w
[instrukcji Zasobów](docs/inventory.md#4-odzyskiwanie-zdarzeń).

Jeśli uruchamiasz kilka środowisk demonstracyjnych na jednym komputerze,
użyj dla każdego oddzielnego projektu Compose. W jego `.env` ustaw unikalną nazwę
`COMPOSE_PROJECT_NAME` oraz wolne porty `POSTGRES_PORT`, `RABBITMQ_PORT`
i `RABBITMQ_MANAGEMENT_PORT`. Przykładowe porty drugiego środowiska to odpowiednio
`55433`, `5673` i `15673`. API i Vite używają stałych portów `8001`, `8002`,
`8003` i `5173`, więc przed uruchomieniem drugiego środowiska zatrzymaj poprzedni `dev.ps1`.
Przy pierwszym uruchomieniu możesz ustawić nazwę i porty w zmiennych
środowiskowych PowerShella przed uruchomieniem obu skryptów w tym samym terminalu.

## Sprawdzenie zmian

Po konfiguracji uruchom z katalogu repozytorium:

```powershell
$env:UV_CACHE_DIR = Join-Path (Get-Location) '.cache/uv'
uv run --project backend --locked ruff check backend
uv run --project backend --locked --env-file .env --package cateringhub-orders python -m pytest --tb=no -c backend/services/orders/pyproject.toml backend/services/orders/tests
uv run --project backend --locked --env-file .env --package cateringhub-inventory python -m pytest --tb=no -c backend/services/inventory/pyproject.toml backend/services/inventory/tests
uv run --project backend --locked --env-file .env --package cateringhub-fulfillment python -m pytest --tb=no -c backend/services/fulfillment/pyproject.toml backend/services/fulfillment/tests
npm.cmd --prefix frontend run check
npm.cmd --prefix frontend run build
```

Testy przeglądarkowe można uruchomić na osobnych kontenerach i świeżych
danych. Potrzebne są zainstalowane zależności projektu i działający Docker.
Z katalogu repozytorium uruchom:

```powershell
npm.cmd --prefix frontend exec -- playwright install chromium
npm.cmd --prefix frontend run test:e2e:isolated
```

Zamiast instalować Chromium można wskazać zainstalowany Chrome przez
`$env:PW_BROWSER_CHANNEL = 'chrome'`. Polecenie `node scripts/test-e2e.mjs --backend`
dodaje testy backendu w tym samym środowisku. GitHub Actions używa tej wersji.

## Struktura repozytorium

```
cateringhub/
├── backend/
│   ├── packages/core/ # ustawienia bazy i uwierzytelnianie współdzielone przez API
│   └── services/
│       ├── orders/    # konta, menu, zamówienia
│       ├── inventory/ # składniki, przyjęcia, receptury i rezerwacje
│       └── fulfillment/ # produkcja i dostawy
├── frontend/       # aplikacja kliencka i panel pracowników (React + TypeScript)
├── infra/          # skrypty inicjalizujące bazy danych
├── scripts/        # skrypty uruchamiające środowisko lokalne
├── compose.yaml    # PostgreSQL i RabbitMQ do pracy nad kodem
├── compose.pilot.yaml  # pełna aplikacja na jednym komputerze
└── docs/
    ├── api/        # specyfikacja OpenAPI
    ├── raport/     # kolejne rozdziały i wersje raportu z projektu
    └── diagramy/   # diagramy UML, ERD, architektury
```

## Harmonogram

| Etap | Termin | Zakres |
|---|---|---|
| Raport 1 | 01.12.2026 | Rozdziały 1–10, implementacja i testy procesu od zamówienia do wyniku dostawy |
| Raport 2 | 15.12.2026 | Rozdziały 1–14, pakiet Compose, pilotaż, poprawki i instrukcja użytkownika |
| Raport 3 | 12.01.2027 | Rozdziały 1–17: utrzymanie, aktualizacje, planowanie i kontrola, wnioski |
| Obrona | do 25.01.2027 | Prezentacja i obrona decyzji projektowych |

## Postęp prac

- [x] Utworzenie repozytorium i struktury projektu
- [x] Analiza biznesowa: cel, problem, założenia, zakres produktu (rozdziały 1–4)
- [x] Specyfikacja wymagań oprogramowania (rozdział 5)
- [x] Projekt architektury systemu (rozdział 6)
- [x] Wybór technologii i narzędzi (rozdział 7)
- [x] Serwis zamówień: konta, menu, zamówienia, publikacja zdarzeń
- [x] Aplikacja webowa: menu, koszyk, logowanie, historia i panel zamówień
- [x] Dokumentacja implementacji, testy i poprawki (rozdziały 8–10)
- [x] Serwis Zasobów: ewidencja składników, przyjęcia dostaw i odczyt stanów przez API
- [x] Receptury, rezerwacje i wymiana zdarzeń między Zasobami i Zamówieniami
- [x] Podgląd stanów i rezerwacji w panelu Magazyn
- [x] Formularze składników, przyjęć i receptur oraz ponawianie rezerwacji w panelu
- [x] API, baza i proces zdarzeń Realizacji
- [x] API listy produkcyjnej, postęp kuchni i rozliczenie zapasu po przygotowaniu
- [x] API przydziału, kontaktu kierowcy i zapisu wyniku dostawy
- [x] Widoki kuchni, przydziału i własnych dostaw kierowcy
- [ ] Wdrożenie

[Spis rozdziałów raportu](docs/raport/README.md) ·
[Architektura produktu i diagramy](docs/raport/rozdzial-06-architektura.md)

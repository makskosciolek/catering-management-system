# 13. Oprogramowanie

Kod źródłowy, konfiguracja wdrożenia, testy i dokumentacja znajdują się
w repozytorium
[github.com/makskosciolek/catering-management-system](https://github.com/makskosciolek/catering-management-system).
Każda zmiana wysłana do repozytorium przechodzi automatyczne sprawdzenie
w GitHub Actions: analizę kodu, budowę aplikacji webowej, testy API trzech
serwisów i scenariusze Playwright.

## 13.1 Zawartość repozytorium

| Katalog lub plik | Zawartość |
|---|---|
| `backend/services/orders` | Serwis Zamówień: konta, menu, zamówienia, podsumowania |
| `backend/services/inventory` | Serwis Zasobów: składniki, przyjęcia, receptury, rezerwacje, lista zakupów |
| `backend/services/fulfillment` | Serwis Realizacji: lista produkcyjna, przydział i wynik dostaw |
| `backend/packages/core` | Wspólna biblioteka: uwierzytelnianie, zdarzenia, obsługa kolejek |
| `frontend` | Aplikacja webowa React z testami Playwright |
| `Dockerfile`, `compose.pilot.yaml`, `infra/` | Obrazy usług, konfiguracja Nginx i instalacja w Docker Compose |
| `scripts/` | Uruchamianie środowiska deweloperskiego, instalacja pilotażowa, kopia i odtworzenie baz |
| `docs/` | Raport, diagramy, opisy API w OpenAPI i [instrukcja instalacji](../instalacja.md) |

## 13.2 Wersja instalacyjna

Wersja przeznaczona dla firmy działa w Docker Compose jako projekt
`cateringhub-pilot`. Składa się z dziewięciu kontenerów we wspólnej sieci.

| Kontener | Rola |
|---|---|
| `web` | Nginx: aplikacja webowa, kierowanie żądań do trzech API, pliki statyczne |
| `orders-api`, `inventory-api`, `fulfillment-api` | Serwisy Django uruchomione przez Gunicorn |
| `orders-worker`, `inventory-worker`, `fulfillment-worker` | Publikowanie i odbiór zdarzeń każdego serwisu |
| `postgres` | Trzy osobne bazy z osobnymi kontami |
| `rabbitmq` | Broker zdarzeń z kolejkami roboczymi i kolejkami wiadomości odrzuconych |

Usługi Django korzystają z jednego obrazu, a zmienna `SERVICE` wybiera
serwis. Na zewnątrz publikowany jest tylko port Nginx na adresie lokalnym
komputera (domyślnie 8080). Adresy wewnętrzne API są zablokowane na serwerze
WWW. Hasła i klucze powstają losowo przy pierwszym uruchomieniu i trafiają
do pliku `.env.pilot`, który nie jest zapisywany w repozytorium.

## 13.3 Instalacja i uruchomienie

Wymagany jest PowerShell 7.2 lub nowszy oraz Docker Desktop z kontenerami
Linux. W katalogu repozytorium wystarczą trzy polecenia:

```powershell
pwsh -File scripts/pilot.ps1 start
pwsh -File scripts/pilot.ps1 demo
pwsh -File scripts/pilot.ps1 status
```

`start` buduje obrazy, uruchamia bazy i broker, wykonuje migracje
i sprawdza odpowiedzi trzech API oraz odbiorców kolejek. `demo` jest
opcjonalne i zakłada fikcyjne konta, menu, magazyn i przykładowe zamówienia.
`status` pokazuje stan kontenerów. Aplikacja jest dostępna pod adresem
`http://127.0.0.1:8080`. Polecenia `logs`, `diagnostics` i `stop` służą
do kontroli i zatrzymania instalacji bez utraty danych.

## 13.4 Kopia i odtworzenie danych

Polecenie `pwsh -File scripts/backup.ps1` wstrzymuje zapisy, czeka na
obsłużenie zdarzeń i zapisuje kopię trzech baz razem z plikiem kontrolnym
`manifest.json`. Polecenie `scripts/restore.ps1` odtwarza kopię w osobnym
projekcie z nowymi wolumenami i porównuje zawartość tabel. Przebieg próby
opisano w rozdziale 9, a szczegóły obsługi w
[instrukcji instalacji](../instalacja.md#5-kopia-trzech-baz).

## 13.5 Środowisko programistyczne

Do pracy nad kodem służy osobne środowisko uruchamiane skryptami
`scripts/setup.ps1` i `scripts/dev.ps1`. Bazy i broker działają w nim
w kontenerach, a serwisy i serwer Vite bezpośrednio na komputerze. Testy
całości uruchamia `node scripts/test-e2e.mjs --backend`, tak samo jak
w GitHub Actions.

## 13.6 Ograniczenia obecnej wersji

- Instalacja pracuje po HTTP na adresie lokalnym komputera. Udostępnienie
  w sieci wymaga certyfikatu TLS i bezpiecznych ciasteczek.
- Jedna instalacja obsługuje jedną firmę. Obsługa wielu firm w modelu SaaS
  pozostaje w planie rozwoju.
- Dane demonstracyjne mają znane hasło i służą wyłącznie do prezentacji.

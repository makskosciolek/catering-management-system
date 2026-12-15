# Dzień pracy SmakBox

## 1. Sposób wykonania

Test korzysta z dziewięciu kontenerów [instalacji próbnej](instalacja.md) na
porcie 8082, danych demonstracyjnych i siedmiu oddzielnych sesji Chrome.
Wymaga Docker CLI, Node.js 24 i zależności frontendu. W katalogu repozytorium
wykonaj poniższe polecenia. Jeśli do testów jest już zainstalowany Playwright,
możesz pominąć instalację pakietów.

```powershell
npm.cmd --prefix frontend ci
$env:PW_BROWSER_CHANNEL = 'chrome'
npm.cmd --prefix frontend run test:e2e -- -c tests/pilot/config.ts day.pilot.ts
```

[Scenariusz](../../frontend/tests/pilot/day.pilot.ts) używa daty końcowej
z kalendarza zamówień. Każde uruchomienie tworzy konto magazyniera, danie,
składnik i trzy zamówienia z dwiema porcjami. Dane zostają w projekcie
próbnym do kolejnych kontroli. Test porównuje przyrost liczników. Zrzuty
z ostatniego przebiegu są lokalnie w `.artifacts/trial/browser`.

## 2. Przebieg 15 grudnia 2026 r.

| Czynność | Zaobserwowany wynik |
|---|---|
| Administrator zapisał pracownika i krem z marchwi w panelu Django. | Nowe konto zalogowało się jako magazynier. Klient znalazł danie w menu. |
| Magazynier ustawił minimum 1 kg i recepturę po 0,5 kg na porcję. Klient zamówił dwie porcje. | Przy pustym stanie klient zobaczył brak, a menedżer zobaczył 2 kg do kupienia. |
| Magazynier przyjął 3 kg na potrzeby dwóch dostaw i ponowił rezerwację. | Zarezerwowano 1 kg. Składnik zniknął z zakupów. |
| Kuchnia przygotowała i spakowała zamówienie. Menedżer zmienił kierowcę. | Pozostały 2 kg i zero rezerwacji. Poprzedni kierowca przed zmianą otrzymał kontakt, a po niej HTTP 404. Nowy kierowca potwierdził doręczenie. |
| Klient anulował kolejne zamówienie po rezerwacji. | Rezerwacja zniknęła, a fizyczny stan nadal wynosił 2 kg. |
| Kuchnia przygotowała trzecie zamówienie. Kierowca zgłosił nieudaną dostawę. | Klient zobaczył wynik. Menedżer widział jedno doręczenie i jedną nieudaną dostawę. Został 1 kg bez rezerwacji. |

Pierwsze dane do formularza konta zawierały hasło zbyt podobne do adresu
poczty. Django prawidłowo odmówiło zapisu. Po zmianie generatora danych pełny
scenariusz przeszedł w 51,3 s, a powtórzenie na zachowanych danych w 51,1 s. To czas automatycznej próby z przyspieszonym
przebiegiem dostawy, bez oczekiwania na faktyczną datę realizacji.

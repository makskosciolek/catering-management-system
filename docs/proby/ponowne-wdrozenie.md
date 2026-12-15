# Powtórzenie prób po zmianie obsługi SIGTERM

## 1. Aktualizacja i powrót do poprzedniego obrazu

Próba wymaga działającej [instalacji na porcie 8082](instalacja.md) z poprzednią
wersją backendu, poprawionego kodu w katalogu repozytorium i kopii zgodnej
z aktualnymi danymi. W opisanym przebiegu zastosowano skrypty instalacyjne
`73735e2` oraz poprawkę `59fb96d`. Przed wykonaniem kopii zakończ pracę
w sesjach aplikacji. Do zakończenia testu aktualizacji nie wprowadzaj danych.
Skrypt zakłada zgodność schematu baz i formatu zdarzeń w obu wersjach.

```powershell
pwsh -File scripts/backup.ps1 -Trial
if ($LASTEXITCODE) { throw 'Nie wykonano kopii.' }
$copy = Get-ChildItem .artifacts/trial/backups -Recurse -Filter manifest.json |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
pwsh -File tests/pilot/redeploy.ps1 -BackupPath $copy.Directory.FullName
if ($LASTEXITCODE) { throw 'Sprawdź wynik zmiany obrazów.' }
pwsh -File tests/pilot/restart.ps1
if ($LASTEXITCODE) { throw 'Sprawdź kody zakończenia usług oraz zgodność danych.' }
```

[Próba aktualizacji](../../tests/pilot/redeploy.ps1) nadaje poprzednim obrazom
osobne nazwy i wypisuje ich wspólny prefiks. Po zmianie wersji sprawdza
obrazy, stan API, obecność odbiorców i dane. Następnie uruchamia poprzednie
obrazy na tych samych wolumenach. Na koniec wraca do wersji z poprawką.
Poprzednie obrazy i kopia pozostają lokalnie. Odtworzenie baz w oddzielnym
projekcie opisuje [protokół odporności](odpornosc.md).

## 2. Próby po ponownym wdrożeniu

Po potwierdzeniu zgodności tabel wykonaj ponownie pomiar k6 oraz trzy
scenariusze Playwright. Wymagania podano w [opisie dnia pracy](dzien-pracy.md).
Testy przeglądarkowe zmieniają dane. Przed kolejną próbą aktualizacji
wykonaj nową kopię.

```powershell
node tests/pilot/load.mjs
$env:PW_BROWSER_CHANNEL = 'chrome'
npm.cmd --prefix frontend run test:e2e -- -c tests/pilot/config.ts
pwsh -File scripts/pilot.ps1 diagnostics -Trial
```

## 3. Wynik z 15 grudnia 2026 r.

Przed aktualizacją, po zmianie wersji, po wycofaniu i po ponownym wdrożeniu
zgadzało się 44 z 44 tabel. Trzy API odpowiadały i każda kolejka robocza
miała odbiorcę. Po ponownym wdrożeniu wszystkie dziewięć usług zakończyło
pracę z kodem 0. Poniżej zestawiono wpisy z `docker events` i `docker inspect`
dla trzech procesów odbioru.

| Proces | Ostatni sygnał przed poprawką | Kod | Ostatni sygnał po poprawce | Kod |
|---|---|---:|---|---:|
| `orders-worker` | SIGKILL | 137 | SIGTERM | 0 |
| `inventory-worker` | SIGKILL | 137 | SIGTERM | 0 |
| `fulfillment-worker` | SIGKILL | 137 | SIGTERM | 0 |

Po restarcie, przed wprowadzeniem kolejnych zamówień, powtórzono
[pomiar wydajności](odpornosc.md) na tym samym zbiorze danych.
Podano średnią i 95. percentyl w milisekundach. Uzyskano 432 poprawne
odpowiedzi. Przy każdym obciążeniu zebrano pięć próbek zużycia zasobów.

| Użytkownicy | Menu, średnia / p95 | Zamówienia, średnia / p95 | Zakupy, średnia / p95 | Średnie CPU | Najwyższe odczytane zużycie pamięci |
|---:|---:|---:|---:|---:|---:|
| 1 | 12,95 / 14,07 | 33,50 / 61,46 | 36,78 / 54,52 | 90,65% | 793,86 MiB |
| 10 | 16,37 / 33,80 | 26,25 / 52,31 | 65,53 / 105,37 | 44,34% | 754,12 MiB |
| 25 | 24,83 / 78,88 | 30,90 / 92,17 | 53,14 / 97,15 | 102,74% | 733,45 MiB |

W Chrome przeszły dzień pracy (54,3 s), kontrola układu pięciu ekranów
(2,7 s) i przerwy w komunikacji (38,5 s). Podczas osobnej próby wyłączenia
odbiorcy Zasobów kod zmienił się ze 137 na 0. Po wznowieniu pracy zamówienie
miało jedną rezerwację w pierwszej próbie. Anulowanie przywróciło stan
składników. W diagnostyce każda usługa miała zero zdarzeń oczekujących na
wysłanie, a wszystkie sześć kolejek było pustych. Każda z trzech kolejek
roboczych miała jednego odbiorcę.

Zatrzymanie poleceniem `pwsh -File scripts/pilot.ps1 stop -Trial` zakończyło
pracę wszystkich dziewięciu usług z kodem 0. Wnioski i porównanie obu wersji
zawiera [rozdział 12](../raport/rozdzial-12-poprawki-po-wdrozeniu.md).

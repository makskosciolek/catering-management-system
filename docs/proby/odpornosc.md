# Odporność i wydajność instalacji SmakBox

## 1. Warunki i powtórzenie prób

15 grudnia 2026 r. na [instalacji próbnej](instalacja.md) sprawdzono usługi
po wykonaniu [scenariusza dnia pracy](dzien-pracy.md). W czasie prób pozostałe
sesje były zamknięte. Poniższe polecenia należy uruchamiać kolejno w katalogu
repozytorium. Scenariusz awarii na krótko wyłącza wybrane usługi i pozostawia
cztery anulowane zamówienia. Pomiar k6 wymaga obrazu `grafana/k6:1.4.2`.

```powershell
$env:PW_BROWSER_CHANNEL = 'chrome'
npm.cmd --prefix frontend run test:e2e -- -c tests/pilot/config.ts outages.pilot.ts
node tests/pilot/load.mjs
pwsh -File tests/pilot/restart.ps1
pwsh -File scripts/backup.ps1 -Trial
$copy = Get-ChildItem .artifacts/trial/backups -Recurse -Filter manifest.json |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
pwsh -File scripts/restore.ps1 -Trial -BackupPath $copy.Directory.FullName -Port 8083
```

Po sprawdzeniu kopii należy zatrzymać odtworzony projekt poleceniem
wypisanym przez skrypt odtwarzania. Na działającej instalacji na porcie 8082
można następnie powtórzyć kontrolę ekranów.

```powershell
npm.cmd --prefix frontend run test:e2e -- -c tests/pilot/config.ts layout.pilot.ts
```

## 2. Przerwy w pracy i powtórzone zdarzenia

[Scenariusz awarii](../../frontend/tests/pilot/outages.pilot.ts) wywoływał
API przez Nginx. Dla każdej przerwy sprawdzał również stan po wznowieniu pracy.

| Warunek | W trakcie próby | Po zakończeniu |
|---|---|---|
| Zatrzymany RabbitMQ | HTTP 201, zamówienie przyjęte, jedno niewysłane zdarzenie w bazie Zamówień, brak rezerwacji | Rezerwacja w pierwszej próbie. Anulowanie przywróciło stan magazynu. |
| Zatrzymany odbiorca Zasobów | Zamówienie przyjęte bez rezerwacji. Komunikat czekał w kolejce Zasobów. | Po uruchomieniu odbiorcy powstała jedna rezerwacja. Po anulowaniu stan wrócił do wartości początkowych. |
| Wyłączone API Zamówień | Odczyt składników i sprawdzenie sesji Realizacji zwróciły HTTP 503. | Oba żądania zwróciły HTTP 200 bez ponownego logowania. |
| Dwóch klientów jednocześnie zamówiło po jednej porcji kremu z pomidorów | Łączna rezerwacja pomidorów wzrosła o 0,44 kg. Ponownie opublikowano zdarzenia jednego zamówienia z tymi samymi identyfikatorami. | Po anulowaniu obu zamówień każda rezerwacja miała jedną próbę i status anulowania. Dane składników były takie jak przed zamówieniami. |

## 3. Zatrzymanie usług i kopia danych

[Skrypt restartu](../../tests/pilot/restart.ps1) porównuje liczby wierszy
i skróty SHA-256 zawartości tabel. Przy zatrzymaniu całego projektu w wersji
`e13b193` trzy procesy obsługi zdarzeń zakończyły się kodem 137.
Docker wysłał kolejno sygnały 15 i 9. Dla wszystkich kontenerów
`OOMKilled=false`. Pozostałe sześć usług zwróciło 0. Zatrzymanie trwało
4969 ms. Przy osobnym zatrzymaniu odbiorcy Zasobów także odnotowano kod 137.

Po restarcie i po odtworzeniu kopii w odrębnym projekcie na porcie 8083
zgadzało się 15 tabel Zamówień, 17 Zasobów i 12 Realizacji. Przy odtwarzaniu
porównano dane przed uruchomieniem aplikacji oraz po nim. Wszystkie trzy
API odpowiadały. Próba dotyczyła baz bez trwających zapisów.

## 4. Czas odpowiedzi i zasoby

[Skrypt pomiarowy](../../tests/pilot/load.mjs) uruchamiał k6 w przestrzeni
sieciowej kontenera Nginx. [Każdy wirtualny użytkownik](../../tests/pilot/requests.js)
cztery razy pobrał menu, pierwszą stronę zamówień i listę zakupów do ostatniego
dozwolonego dnia dostawy. Po każdym odczycie czekał 0,8 s. W obrębie serii
użytkownicy korzystali z jednej sesji menedżera. Logowanie i ustalenie daty
pominięto w statystykach. Sprawdzano HTTP 200 i obecność tablicy wyników.

W tabeli podano średnią i 95. percentyl czasu żądania HTTP w milisekundach.
Liczba odczytów w kolumnie drugiej dotyczy każdego z trzech zasobów osobno.

| Użytkownicy | Odczyty na zasób | Menu, średnia / p95 | Zamówienia, średnia / p95 | Zakupy, średnia / p95 | Błędy łącznie |
|---:|---:|---:|---:|---:|---:|
| 1 | 4 | 13,42 / 14,82 | 21,05 / 22,79 | 29,65 / 31,49 | 0 |
| 10 | 40 | 16,55 / 36,26 | 35,35 / 82,14 | 35,76 / 50,00 | 0 |
| 25 | 100 | 26,20 / 91,12 | 31,91 / 67,93 | 51,27 / 104,19 | 0 |

Dla każdej serii zebrano pięć próbek `docker stats`. Zsumowano zużycie
dziewięciu kontenerów aplikacji bez generatora obciążenia. W tej skali
100% CPU odpowiada jednemu procesorowi logicznemu.

| Użytkownicy | Średnie CPU | Najwyższe odczytane CPU | Najwyższe odczytane zużycie pamięci |
|---:|---:|---:|---:|
| 1 | 85,74% | 389,42% | 936,34 MiB |
| 10 | 49,30% | 59,14% | 905,45 MiB |
| 25 | 120,90% | 237,31% | 867,70 MiB |

W 432 odczytach nie wykryto błędów. Dla menu i zamówień średnia oraz p95
pozostały poniżej 500 ms z wymagania NFR-07. Statystyki nie rozstrzygają,
czy każde żądanie zmieściło się w tym czasie. Krótkie serie na jednym
komputerze, zwłaszcza cztery odczyty przy jednym użytkowniku, nie wystarczą
do oszacowania pojemności systemu. Dane ostatniej próby pozostają lokalnie
w plikach `.artifacts/trial/load-*.json`.

## 5. Ekrany menedżera

[Test w Chrome](../../frontend/tests/pilot/layout.pilot.ts) otworzył zamówienia,
magazyn, zakupy, kuchnię i dostawy. W 20 kombinacjach widoku i szerokości
strona mieściła się w oknie bez poziomego przewijania. Sprawdzono szerokości
390, 1280 i 1920 px oraz 1536 px ze współczynnikiem 1,25 emulowanym w Chrome.
Skalowanie systemowe Windows pozostało bez zmian.

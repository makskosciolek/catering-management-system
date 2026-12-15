# Uruchomienie lokalne SmakBox

## 1. Start na jednym komputerze

Potrzebujesz PowerShell 7.2 lub nowszego, Docker Desktop z kontenerami Linux
i Docker Compose obsługującego `--wait` oraz `start_interval`. Sprawdzono Compose
5.7.1. Pierwsze budowanie pobiera obrazy i pakiety z internetu. Python, Node
i serwery baz działają w kontenerach.

W katalogu repozytorium wykonaj kolejno poniższe polecenia.

```powershell
pwsh -File scripts/pilot.ps1 start
pwsh -File scripts/pilot.ps1 demo
pwsh -File scripts/pilot.ps1 status
```

1. `start` przy pierwszym uruchomieniu tworzy `.env.pilot` z losowymi kluczami
   i hasłami. Zachowaj go osobno w bezpiecznym miejscu. Nie dodawaj go do Git.
   Przy istniejących danych brak konfiguracji zatrzymuje uruchomienie.
2. Skrypt buduje obrazy, uruchamia PostgreSQL i RabbitMQ oraz stosuje migracje
   każdej usługi przed startem jej API. Sprawdza odpowiedzi trzech API przez
   Nginx oraz obecność odbiorców na trzech kolejkach.
3. Opcjonalne `demo` zakłada fikcyjne konta, menu, magazyn i przykładowe
   zamówienia. Najpierw wczytuje receptury. Tryb debugowania jest włączony tylko
   w dwóch jednorazowych poleceniach bez opublikowanych portów. Konta mają
   znane hasło demonstracyjne, dlatego używaj wyłącznie fikcyjnych danych.
4. W `status` sprawdź dziewięć uruchomionych kontenerów. Otwórz
   [SmakBox](http://127.0.0.1:8080/login), wybierz **Dane menedżera** i zaloguj się.
   Wybierz **Magazyn**, a następnie **Lista zakupów**. Zmiany wprowadzane przez
   inną rolę sprawdzaj w osobnym profilu przeglądarki.

Projekt `cateringhub-pilot` ma własną sieć i wolumeny `postgres_data`
oraz `rabbitmq_data`. Tylko Nginx publikuje port na adresie zwrotnym komputera.
Jeżeli 8080 jest zajęty, dodaj np. `-Port 8090` do poleceń i zmień adres
w przeglądarce. Nie wystawiaj tej konfiguracji HTTP do sieci.
Użyj oddzielnego profilu przeglądarki, jeśli na tym samym adresie IP
korzystasz równolegle z wersji deweloperskiej. Ciasteczka są wspólne dla portów.

```powershell
pwsh -File scripts/pilot.ps1 logs
pwsh -File scripts/pilot.ps1 stop
pwsh -File scripts/pilot.ps1 start
```

`stop` zachowuje dane. Procesy obsługi zdarzeń po sygnale SIGTERM kończą
bieżącą operację i zamykają połączenie z RabbitMQ. Przed kolejnym startem
możesz sprawdzić w `status`, czy każdy proces `worker` zakończył się kodem 0.
Jeżeli pojawił się kod 137, sprawdź logi oraz przyczynę wymuszonego zamknięcia
w Dockerze. Po uruchomieniu wykonaj `diagnostics` i sprawdź kolejki.

Kolejny start nie wymaga `demo`. Gdy API nie odpowiada, sprawdź `status` i `logs`.
Przy błędzie uwierzytelnienia bazy lub brokera sprawdź zgodność `.env.pilot`
z wolumenami. Zmiana hasła w pliku nie zmienia go w uruchomionej bazie.

### 1.1 Oddzielna instalacja do prób

Dodaj `-Trial` do poleceń `pilot.ps1`, `backup.ps1` i `restore.ps1`, aby
korzystać z projektu `cateringhub-trial` z własnymi obrazami, wolumenami
i plikiem `.env.trial`. Domyślny adres próby to `http://127.0.0.1:8082`.
Kopie powstają w `.artifacts/trial/backups`. Odtworzenie nadal używa nowego
projektu i domyślnie portu 8081. Nie mieszaj konfiguracji tych instalacji.
[Protokół i sposób pomiaru](proby/instalacja.md) zawierają pełny zestaw poleceń.

## 2. Obraz usług Django

Z katalogu repozytorium zbuduj obraz poleceniem
`docker build --target backend -t cateringhub-pilot-backend:local .`.
Wymaga Dockera z kontenerami Linux. Zależności aplikacji i Gunicorn pochodzą
z pliku `backend/uv.lock`. Obraz uruchamia proces bez praw administratora.
Pliki środowiska pozostają na komputerze.

Zmienna `SERVICE` wybiera `orders`, `inventory` albo `fulfillment`.
Domyślne polecenie `api` uruchamia Gunicorn na wewnętrznym porcie 8000.
`worker` uruchamia publikowanie i odbiór zdarzeń. `manage` przekazuje
pozostałe argumenty do polecenia Django wybranej usługi.

Poniższy test konfiguracji korzysta z przykładowych wartości i nie wymaga bazy.
Do uruchomienia usług z danymi potrzebne są osobne hasła.

```powershell
docker run --rm --env-file .env.example -e DJANGO_DEBUG=false -e SERVICE=orders cateringhub-pilot-backend:local manage check
```

## 3. Serwer WWW

Obraz `docker build --target web -t cateringhub-pilot-web:local .` powstaje
z plików React zbudowanych przez `npm ci` i `npm run build` oraz zasobów Django
zebranych przez `collectstatic`. Konfigurację sprawdza polecenie
`docker run --rm cateringhub-pilot-web:local nginx -t`.

Nginx obsługuje aplikację na porcie 8080. Ścieżki `/api/orders/`,
`/api/inventory/` i `/api/fulfillment/` prowadzą do odpowiednich usług w sieci
Dockera. Pliki Swaggera i panelu administratora są dostępne także przy wyłączonym
trybie debugowania. Adresy `/internal/` są zablokowane na serwerze WWW.
Odświeżenie widoku, na przykład `/warehouse/purchase-plan`, otwiera tę samą
stronę aplikacji.

## 4. Diagnostyka

Uruchom `pwsh -File scripts/pilot.ps1 diagnostics`. Skrypt sprawdza każdą
usługę i jej bazę przez `health/`, odczytuje liczbę nieopublikowanych zdarzeń
w bazach i pokazuje kolejki. Przy innym porcie przekaż również `-Port`.

| Objaw | Co sprawdzić |
|---|---|
| Brak odpowiedzi API | W `status` sprawdź stan kontenera i PostgreSQL. W `logs` sprawdź migracje oraz połączenie z bazą. |
| Zamówienie czeka na wynik | Sprawdź `Pending` w usłudze wysyłającej oraz pola `messages_ready` i `messages_unacknowledged` w kolejce odbiorcy. Liczby powinny maleć po obsłużeniu zdarzeń. |
| Brak odbiorcy | Każda z trzech kolejek roboczych powinna mieć jednego konsumenta. Przy zerze sprawdź odpowiedni proces `worker` i połączenie z RabbitMQ. |
| Wiadomości w `.dead` | Sprawdź przyczynę odrzucenia w logu odbiorcy i zgodność wersji kontraktu. Zachowaj wiadomości do wyjaśnienia. Kopia wymaga pustych kolejek. |

Jeżeli po naprawie połączenia i opróżnieniu kolejek nadal brakuje zdarzenia,
porównaj identyfikator zamówienia z logami nadawcy i odbiorcy. Gdy Zasoby
mają rezerwację, a w Zamówieniach brakuje jej wyniku, można powtórzyć publikację
zdarzeń tego zamówienia z Zasobów. Wskaż rzeczywisty UUID zamówienia.

```powershell
$orderId = Read-Host 'UUID zamówienia'
docker compose --env-file .env.pilot -f compose.pilot.yaml run --rm --no-deps inventory-api manage publish_events --replay-order $orderId
```

Dla brakującego zdarzenia z Zamówień lub Realizacji wybierz odpowiednio
`orders-api` albo `fulfillment-api`. Powtórzenie zachowuje identyfikatory
zdarzeń. Sprawdź efekt na konkretnym zamówieniu oraz ponownie wykonaj diagnostykę.

## 5. Kopia trzech baz

Kopię wykonuj przy uruchomionym projekcie, po zakończeniu pracy użytkowników.
Zaplanuj przerwę. Na czas kopiowania nie uruchamiaj ręcznie importu,
migracji ani ponownej publikacji zdarzeń.

```powershell
pwsh -File scripts/backup.ps1
```

1. Skrypt sprawdza API i odbiorców, blokuje równoległą kopię, zatrzymuje
   serwer WWW i API. Procesy zdarzeń kończą pracę z oczekującymi wiadomościami.
2. Po opróżnieniu kolejek i tabel zdarzeń do publikacji zatrzymuje procesy
   zdarzeń i ponawia kontrolę. W razie zaległości przerywa operację.
3. `pg_dump` zapisuje `orders.dump`, `inventory.dump` i `fulfillment.dump`
   w nowym katalogu pod `.artifacts/backups/` z czasem UTC w nazwie.
   Plik `manifest.json` zawiera sumy SHA256 archiwów, liczby wierszy i skróty
   zawartości tabel. Katalog bez tego pliku jest niekompletny.
4. Skrypt wznawia pracę także po błędzie eksportu. Sprawdź końcowy komunikat
   i wykonaj diagnostykę. Po przerwaniu zasilania użyj polecenia `start`.

Skopiuj cały ukończony katalog na oddzielny, chroniony nośnik. Przechowuj
oddzielnie `.env.pilot` i wersję kodu odpowiadającą kopii. Archiwa zawierają
dane aplikacji, w tym konta i adresy. Nie są szyfrowane przez skrypt.
Wolumen RabbitMQ nie wchodzi do kopii. Trwałe informacje o wysłanych
i obsłużonych zdarzeniach zachowują bazy, a nowy broker startuje z pustymi
kolejkami.

## 6. Sprawdzenie odtworzenia

Użyj zaufanej kopii i tej samej wersji obrazów oraz konfiguracji. Na komputerze
bez obrazów zbuduj je zgodnie z punktami 2 i 3. Podaj ścieżkę wypisaną przez
skrypt kopii. Domyślny port próby to 8081, można użyć `-Port 8091`.

```powershell
$directory = Read-Host 'Katalog zawierający manifest.json'
pwsh -File scripts/restore.ps1 -BackupPath $directory
```

Skrypt sprawdza kompletność i sumy plików przed uruchomieniem kontenerów.
Tworzy projekt o losowej nazwie `cateringhub-restore-…` z nowymi wolumenami.
`pg_restore` wczytuje dane przed uruchomieniem API i procesów zdarzeń.
Skrypt porównuje zawartość wszystkich tabel przed startem i po nim, sprawdza
trzy API oraz kolejki. W razie błędu zatrzymuje projekt odtworzeniowy.
Dane pierwotnej instalacji pozostają na miejscu.

Otwórz [odtworzoną aplikację](http://127.0.0.1:8081) w oddzielnym profilu
przeglądarki. Sprawdź znane zamówienie, jego rezerwację, stan magazynu
i wynik dostawy. Zatrzymaj próbę poleceniem wypisanym przez skrypt.
Zachowuje ono wolumeny. Aby ponownie uruchomić tę kopię, w podanym
poleceniu zastąp `stop` przez `start --wait`. Nie używaj `demo` przy odtwarzaniu.

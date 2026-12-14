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

`stop` zachowuje dane. Kolejny start nie wymaga `demo`. Gdy API nie odpowiada,
sprawdź `status` i `logs`. Przy błędzie uwierzytelnienia bazy lub brokera
sprawdź zgodność `.env.pilot` z wolumenami. Zmiana hasła w pliku nie zmienia
go w uruchomionej bazie.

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

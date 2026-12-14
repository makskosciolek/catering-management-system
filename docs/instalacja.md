# Uruchomienie lokalne SmakBox

## 1. Obraz usług Django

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

## 2. Serwer WWW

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

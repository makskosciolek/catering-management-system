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

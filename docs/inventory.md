# Zasoby

## 1. Co działa

Zasoby działają jako osobny proces Django na porcie `8002` i używają bazy
`inventory`. Zasoby sprawdzają podpis tokenu JWT i pobierają aktualną rolę
przez API Zamówień (`ORDERS_API_URL`). Dezaktywacja konta i zmiana roli działają
od następnego żądania. Jeśli Zamówienia są niedostępne, operacje chronione
zwracają `503`. Magazynier i administrator mają odczyt i zapis. Menedżer
ma dostęp do odczytu.

| Metoda i ścieżka pod `/api/inventory/v1/` | Działanie |
|---|---|
| `GET purchase-plan/?through=RRRR-MM-DD` | Wylicza zakupy dla menedżera i administratora. |
| `GET health/` | Sprawdza połączenie z bazą. |
| `GET ingredients/` | Zwraca składniki, stan fizyczny, stan dostępny i informację o zejściu poniżej progu. |
| `POST ingredients/` | Dodaje składnik z jednostką `kg`, `l` lub `pcs` i opcjonalnym progiem minimalnym. |
| `GET receipts/` | Zwraca historię przyjęć z pozycjami, od najnowszego. |
| `POST receipts/` | Zapisuje dostawcę i pozycje przyjęcia oraz zwiększa stan składników w jednej transakcji. |
| `GET recipes/{meal_id}/`, `PUT recipes/{meal_id}/` | Odczytuje lub zastępuje recepturę z ilościami na porcję. Identyfikator dania pochodzi z menu Zamówień. |
| `GET reservations/`, `GET reservations/{order_id}/` | Pokazuje stan rezerwacji, brakujące składniki i brakujące receptury. |
| `POST reservations/{order_id}/retry/` | Ponawia rezerwację po uzupełnieniu składników lub receptur. |

Przy zapisaniu dostawy klient API przekazuje UUID w polu `id`. Pierwszy zapis
zwraca `201`. Powtórzenie tych samych danych przez to samo konto zwraca `200`
bez ponownego zwiększenia stanu. Użycie tego samego UUID z innymi danymi lub
przez inne konto zwraca `409`.

Zasoby odbierają `order.submitted` z RabbitMQ. Dla wszystkich dań z zamówienia
sumują składniki z receptur i rezerwują zapas, gdy można przygotować całość.
Potwierdzenie odbioru następuje po zapisaniu wyniku, identyfikatora zdarzenia
i zdarzenia zwrotnego w jednej transakcji. Ponowne doręczenie nie zmienia
rezerwacji. Zamówienia odbierają `stock.reserved` lub `stock.shortage` i
pokazują klientowi aktualny wynik. Po przyjęciu dostawy lub zapisaniu brakującej
receptury magazynier może ponowić rezerwację przez API.

Zdarzenie `order.cancelled` zwalnia rezerwację. Jeśli dotrze przed zdarzeniem
utworzenia zamówienia, magazyn zapisuje anulowanie i później pomija rezerwację.
Po `order.prepared` Zasoby pomniejszają stan fizyczny i zarezerwowany o ilości
zapisane w rezerwacji. Ponowne doręczenie nie zmienia stanu drugi raz.

## 2. Jak sprawdzić

Uruchom `scripts/setup.ps1` i `scripts/dev.ps1` zgodnie z [README](../README.md).
Zaloguj się przyciskiem **Dane magazyniera**, aby otworzyć
[panel Magazyn](http://localhost:5173/warehouse). Panel pokazuje stany składników,
progi minimum i wyniki rezerwacji razem z brakującymi składnikami lub recepturami.
Rozwinięcie rezerwacji pokazuje także ilości zwolnione po anulowaniu oraz ilości
zużyte po przygotowaniu. Menedżer i administrator otwierają **Magazyn** z menu
i mogą przejść stamtąd do szczegółów zamówienia.

Magazynier i administrator wykonują operacje zapisu w panelu.

1. W widoku **Stan i rezerwacje** wybierz **Dodaj składnik**. Podaj nazwę,
   jednostkę i próg minimum.
2. W zakładce **Przyjęcia** podaj dostawcę oraz ilości przyjętych składników.
   Po zapisie dostawa pojawia się w historii, a dostępny zapas rośnie.
3. W zakładce **Receptury** wybierz danie i zapisz ilości składników na jedną
   porcję. Z pozycji z brakującą recepturą można od razu otworzyć właściwe danie.
4. Po pokryciu braków wybierz **Ponów rezerwację**. Wynik pojawia się w panelu
   i wraca przez RabbitMQ do zamówienia klienta.

Jeśli odpowiedź po zapisie dostawy zaginie, przycisk **Ponów zapis przyjęcia**
wysyła te same dane z tym samym identyfikatorem. Próba jest dostępna także po
odświeżeniu bieżącej karty przez to samo konto. Zapas rośnie tylko raz.
Menedżer może odczytać historię przyjęć i receptury.

Do bezpośredniego sprawdzenia API użyj konta `magazyn@smakbox.example` z hasłem ze
[skryptu demonstracyjnego](../backend/services/orders/src/cateringhub_orders/sales/management/commands/seed_demo.py).
Polecenia niżej korzystają ze wspólnego adresu Vite dla obu API.

```powershell
$base = 'http://127.0.0.1:5173/api'
$auth = "$base/orders/v1/auth"
$stock = "$base/inventory/v1"
$csrf = Invoke-RestMethod "$auth/csrf/" -SessionVariable session
$headers = @{ 'X-CSRFToken' = $csrf.csrfToken }
$credentials = @{ email = 'magazyn@smakbox.example'; password = Read-Host 'Hasło konta demo' } | ConvertTo-Json
Invoke-RestMethod "$auth/login/" -Method Post -WebSession $session -Headers $headers -ContentType 'application/json' -Body $credentials
Invoke-RestMethod "$stock/ingredients/" -WebSession $session
```

Pełny opis pól i odpowiedzi jest w [specyfikacji OpenAPI](api/inventory.openapi.yaml)
i [Swagger UI](http://localhost:5173/api/inventory/v1/docs/). Przy żądaniach
`POST` i `PUT` przekaż ciasteczka z logowania i nagłówek `X-CSRFToken`.

## 3. Lista zakupów

Menedżer i administrator otwierają **Magazyn** i wybierają **Lista zakupów**.
Domyślnie widzą dostawy do jutra według czasu w Warszawie. Zmiana daty
przelicza listę, a otwarta karta odświeża dane co pięć sekund. Zapytanie
`GET /api/inventory/v1/purchase-plan/?through=2026-11-17` obejmuje również
wcześniejsze niezrealizowane zamówienia. Brak lub błąd daty oznacza odpowiedź
400. Odczyt nie zmienia rezerwacji i nie wysyła zamówienia do dostawcy.

1. Zasoby uwzględniają wszystkie rezerwacje ze statusem `shortage` do podanej
   daty włącznie. Rezerwacja obejmuje całe zamówienie albo nic, dlatego trzeba
   przeliczyć wszystkie jego pozycje według bieżących receptur. Zapisane przy
   ostatniej próbie braki mogą być już nieaktualne.
2. Dla każdego składnika sumujemy ilość na porcję pomnożoną przez liczbę porcji.
   Jeśli brakuje receptury, wynik jest niepełny. Odpowiedź zawiera identyfikatory
   pominiętych dań w `missing_recipes` i obliczenia dla znanych receptur.
3. Wolny zapas to stan fizyczny pomniejszony o wszystkie ważne rezerwacje,
   również późniejsze. Zamówień pokrytych rezerwacją, anulowanych i zużytych
   składników nie doliczamy ponownie.
4. Ilość do kupienia to `max(0, potrzeba + minimum − wolny zapas)`. Minimum
   uwzględniamy raz na składnik, także przy zerowym popycie. Lista `lines`
   zawiera wyłącznie dodatnie wyniki w jednostkach magazynu. Przy każdej
   pozycji widać potrzebę, minimum, wolny zapas i jedną ilość do kupienia.

Przy zapotrzebowaniu 5 kg, wolnym zapasie 3 kg i minimum 1 kg trzeba kupić
3 kg. Jeżeli wcześniejsze zamówienie wymaga jeszcze 4 kg, wynik wzrasta do
7 kg. Zmiana daty, przyjęcie lub poprawka receptury wpływają na kolejny odczyt.
Zmiany z innych usług są widoczne po obsłużeniu zdarzeń przez Zasoby.

## 4. Odzyskiwanie zdarzeń

Nowe środowiska używają stałej nazwy węzła RabbitMQ `rabbit@rabbitmq`.
Przy aktualizacji starszego środowiska `scripts/setup.ps1` próbuje zachować
nazwę z istniejącego kontenera lub wolumenu. Jeśli wolumen zawiera katalogi
kilku węzłów, przed startem ustal właściwy katalog `mnesia/rabbit@NAZWA`
i zapisz jego nazwę bez prefiksu `rabbit@` jako `RABBITMQ_NODE_HOSTNAME` w `.env`.

Jeśli po utracie kolejki konkretne zamówienie pozostało bez wyniku, sprawdź
logi procesów i stan obu usług. Z katalogu repozytorium można ponownie
opublikować zdarzenia tego zamówienia z outboxa jednego z serwisów:

```powershell
$orderId = 'UUID zamówienia'
uv run --project backend --locked --env-file .env --package cateringhub-orders python backend/services/orders/manage.py publish_events --replay-order $orderId
uv run --project backend --locked --env-file .env --package cateringhub-inventory python backend/services/inventory/manage.py publish_events --replay-order $orderId
```

Wybierz serwis, z którego brakuje zdarzenia. Ponowienie zachowuje oryginalne
identyfikatory. Jeśli brakuje wyniku w Zamówieniach, a rezerwacja istnieje
w Zasobach, ponów wynik z outboxa Zasobów. Zdarzenie bez trasy jest odkładane
na 30 sekund. Proces obsługuje w tym czasie pozostałe wpisy i wiadomości.

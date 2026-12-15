# Protokół instalacji SmakBox

## 1. Zakres i warunki

15 grudnia 2026 r. uruchomiono lokalnie aplikację z wersji `e13b193`.
Do skryptów dodano wariant `-Trial`, aby odseparować próbę od wcześniejszej
instalacji. Użyto nowej konfiguracji, sieci, bazy i brokera. Docker miał
już pobrane obrazy oraz warstwy budowania. Pomiar nie obejmuje instalacji
Dockera ani czasu pobierania zależności na nowym komputerze.

| Element | Konfiguracja |
|---|---|
| System | Windows 11 Home 10.0.26300, PowerShell 7.6.9 |
| Procesor i pamięć | AMD Ryzen 7 5800X, 32 GB RAM |
| Docker | Engine 29.9.3, Compose 5.7.1, Linux, 16 procesorów logicznych i 15,6 GiB pamięci widocznej w Dockerze |
| Projekt | `cateringhub-trial`, tylko Nginx publikuje port 127.0.0.1:8082 |
| Dane | Fikcyjne konta, menu, magazyn i zamówienia z polecenia `demo` |

## 2. Przebieg i wynik

W katalogu repozytorium wykonano cztery polecenia w osobnych procesach
PowerShell. Czas mierzono od wywołania do zakończenia procesu.

```powershell
foreach ($action in 'start','demo','status','diagnostics') {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    pwsh -NoProfile -File scripts/pilot.ps1 $action -Trial
    if ($LASTEXITCODE) { throw $action }
    Write-Output "$action $($timer.Elapsed.TotalSeconds) s"
}
```

| Polecenie | Czas | Wynik |
|---|---:|---|
| `start` | 21,44 s | Migracje zakończone. Trzy API i trzy procesy odbioru zdarzeń gotowe. |
| `demo` | 7,07 s | Załadowano magazyn, następnie menu, konta i zamówienia. |
| `status` | 1,06 s | Wszystkie dziewięć kontenerów działało. |
| `diagnostics` | 2,99 s | Po jednym odbiorcy na kolejkę roboczą. Brak wiadomości oczekujących i odrzuconych oraz zaległych zdarzeń w bazach. |

Uruchomienie z danymi zajęło 28,51 s. Nie była potrzebna ręczna korekta
konfiguracji. Zakończenie próby poleceniem `pwsh -File scripts/pilot.ps1 stop -Trial`
zachowuje dane. Kolejny start korzysta z istniejących wolumenów.

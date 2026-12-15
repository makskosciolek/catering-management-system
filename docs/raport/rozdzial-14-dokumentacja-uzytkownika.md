# 14. Dokumentacja użytkownika

Rozdział opisuje codzienną obsługę aplikacji z podziałem na role. Nazwy
przycisków i komunikatów odpowiadają wersji instalacyjnej z rozdziału 13.
Uruchomienie i zatrzymanie aplikacji opisuje
[instrukcja instalacji](../instalacja.md).

## 14.1 Pierwsze kroki

Aplikacja działa w przeglądarce. W instalacji na jednym komputerze jest
dostępna pod adresem `http://127.0.0.1:8080`. Menu można przeglądać bez
logowania. Pozostałe ekrany wymagają konta.

1. Wybierz **Zaloguj się** w prawym górnym rogu.
2. Podaj adres e-mail i hasło.
3. Po zalogowaniu otworzy się ekran właściwy dla Twojej roli.

| Rola | Ekran po zalogowaniu | Dostępne zakładki |
|---|---|---|
| Klient | Menu | Menu, Zamówienia, Mój profil |
| Magazynier | Magazyn | Magazyn, Kuchnia (podgląd), Mój profil |
| Pracownik kuchni | Kuchnia | Kuchnia, Mój profil |
| Kierowca | Dostawy | Dostawy, Mój profil |
| Menedżer | Zamówienia | Zamówienia, Magazyn (podgląd), Kuchnia, Dostawy, Mój profil |
| Administrator | Zamówienia | Zamówienia, Magazyn, Kuchnia, Dostawy, Mój profil oraz osobny panel administracyjny |

W zakładce **Mój profil** można zmienić imię, nazwisko i telefon. Zmiany
zatwierdza przycisk **Zapisz profil**. Adres e-mail jest tylko do odczytu,
a rolę zmienia administrator. Ikona w prawym górnym rogu wylogowuje z konta.

W wersji z danymi demonstracyjnymi ekran logowania ma przyciski **Dane klienta**,
**Dane magazyniera**, **Dane menedżera**, **Dane kuchni** i **Dane kierowcy**.
Uzupełniają one formularz danymi fikcyjnego konta. Następnie trzeba wybrać
**Zaloguj się**.

## 14.2 Klient

### Założenie konta

Na ekranie logowania wybierz **Zarejestruj się**. Podaj imię, nazwisko, adres
e-mail i hasło, a następnie wybierz **Utwórz konto**. Hasło musi mieć co najmniej
8 znaków i nie może być popularne, złożone z samych cyfr ani podobne do Twoich
danych. Po rejestracji aplikacja od razu loguje na nowe konto.

### Złożenie zamówienia

![Menu i koszyk klienta](../ekrany/01-menu-i-koszyk.png)

1. W zakładce **Menu** wybierz kategorię albo wpisz nazwę dania lub alergen
   w polu wyszukiwania. Wyszukiwarka pokazuje dania zawierające podany alergen.
2. Przyciskiem **Dodaj** włóż danie do koszyka. Liczbę porcji zmienisz
   przyciskami plus i minus w koszyku.
3. Podaj termin i adres dostawy oraz telefon kontaktowy (od 9 do 15 cyfr).
   Uwagi są opcjonalne.
4. Wybierz **Złóż zamówienie**. Otworzą się szczegóły z numerem zamówienia,
   np. `CH-962E2D21`, i komunikatem „Zamówienie zostało zapisane.”

Zamówienie na jutro można złożyć do godziny 18:00. Później najbliższym terminem
jest pojutrze. Najpóźniejszy termin przypada 30 dni od dziś. Odświeżenie strony
lub wylogowanie opróżnia koszyk.

Jeżeli połączenie zostanie przerwane podczas zapisu, w koszyku pojawi się
przycisk **Sprawdź, czy zamówienie zostało zapisane**. Użyj go przed ponowną
próbą.

### Śledzenie i anulowanie

W zakładce **Zamówienia** widać własne zamówienia. Można je wyszukać po adresie
lub terminie dostawy. Status odświeża się sam co kilka sekund.

| Status | Znaczenie |
|---|---|
| Oczekuje na magazyn | Zamówienie przyjęte, trwa sprawdzanie składników. |
| Składniki zarezerwowane | Magazyn odłożył składniki dla tego zamówienia. |
| Brak składników lub receptury | Magazyn musi uzupełnić zapas lub recepturę. Zamówienie pozostaje przyjęte. |
| W przygotowaniu | Kuchnia rozpoczęła pracę. |
| Przygotowane, Spakowane | Posiłki są gotowe i czekają na kierowcę. |
| U kierowcy | Dostawa ma przydzielonego kierowcę. |
| Doręczone, Dostawa nieudana | Kierowca zapisał wynik dostawy. |
| Anulowane | Klient zrezygnował z zamówienia. |

Aby zrezygnować, otwórz szczegóły zamówienia, wybierz **Anuluj zamówienie**
i potwierdź. Jest to możliwe do godziny 18:00 w dniu poprzedzającym dostawę,
o ile kuchnia nie rozpoczęła przygotowania. Później przycisk znika.
Zamówienia nie można edytować. Aby je zmienić, anuluj je i złóż nowe.

## 14.3 Magazynier

![Stan magazynu i rezerwacje](../ekrany/03-magazyn.png)

Zakładka **Stan i rezerwacje** pokazuje dla każdego składnika ilość w magazynie,
ilość odłożoną dla zamówień i ilość dostępną. Pole **Tylko poniżej minimum**
zawęża listę do składników wymagających uzupełnienia.

| Zadanie | Sposób wykonania |
|---|---|
| Nowy składnik | Pod tabelą stanów rozwiń **Dodaj składnik**. Podaj nazwę, jednostkę i minimum, a następnie wybierz **Zapisz składnik**. |
| Przyjęcie dostawy | W zakładce **Przyjęcia** podaj dostawcę, składniki i ilości. Kolejne wiersze dodaje **Dodaj pozycję**. Zatwierdź przyciskiem **Zapisz przyjęcie**. |
| Receptura dania | W zakładce **Receptury** wybierz danie i podaj ilości na jedną porcję. Zatwierdź przyciskiem **Zapisz recepturę**. |
| Zamówienie z brakiem | Przy rezerwacji sprawdź, czego brakuje. Uzupełnij zapas lub recepturę, a potem wybierz **Ponów rezerwację**. |

System rezerwuje składniki dla całego zamówienia albo wcale. Po oznaczeniu
zamówienia przez kuchnię jako przygotowane sam odejmuje zużyte ilości ze stanu.

Przed zapisaniem przyjęcia sprawdź ilości, ponieważ panel nie pozwala poprawić
ani usunąć zapisanego przyjęcia lub składnika. Jeżeli po błędzie połączenia
pojawi się **Ponów zapis przyjęcia**, użyj tego przycisku. Ta sama dostawa nie
zostanie doliczona drugi raz.

## 14.4 Pracownik kuchni

![Plan produkcji kuchni](../ekrany/04-kuchnia.png)

Ekran otwiera się z dzisiejszą datą. Wybierz w polu **Termin dostawy** dzień,
na który przygotowujesz posiłki. Sekcja **Porcje według dań** podaje łączną
liczbę porcji, a poniżej znajdują się zamówienia z zarezerwowanymi składnikami.

Przy każdym zamówieniu wybieraj kolejno:

1. **Rozpocznij przygotowanie** przed rozpoczęciem pracy. Od tej chwili klient
   nie może anulować zamówienia. Przez chwilę może być widoczny napis
   „Oczekiwanie na potwierdzenie”.
2. **Oznacz jako przygotowane** po ugotowaniu. Składniki znikają ze stanu magazynu.
3. **Oznacz jako spakowane**, gdy zamówienie może odebrać kierowca.

Tych kroków nie można cofnąć w panelu.

## 14.5 Kierowca

![Dostawy przydzielone kierowcy](../ekrany/05-dostawy-kierowcy.png)

Zakładka **Dostawy** pokazuje wyłącznie dostawy przydzielone zalogowanemu
kierowcy w wybranym dniu. Ekran można obsługiwać na telefonie, jeżeli firma
udostępniła aplikację w sieci.

1. Wybierz **Pokaż adres i telefon**. Dotknięcie numeru rozpoczyna połączenie.
2. Po przekazaniu posiłków wybierz **Potwierdź doręczenie**.
3. Jeżeli dostawa się nie powiodła, wybierz **Zgłoś nieudaną dostawę**
   i potwierdź.

Wyniku nie można zmienić. Po jego zapisaniu adres i telefon klienta przestają
być dostępne. Jeżeli menedżer przekaże dostawę innej osobie, zniknie ona z listy.

## 14.6 Menedżer

![Panel zamówień menedżera](../ekrany/02-panel-zamowien.png)

**Zamówienia.** Panel pokazuje zamówienia wszystkich klientów. Można je wyszukać
po kliencie, adresie e-mail lub adresie dostawy i ograniczyć do jednego dnia.
Liczniki zamówień i porcji uwzględniają filtry i pomijają zamówienia anulowane.
Numer zamówienia otwiera szczegóły.

**Zakupy.** W zakładce **Magazyn** wybierz **Lista zakupów** i wskaż ostatni
dzień dostaw. Kolumna **Do kupienia** uwzględnia zamówienia bez rezerwacji,
wolny zapas i minimum. Komunikat „Lista jest niepełna.” oznacza, że wymienione
dania nie mają receptury. Uzupełnia ją magazynier. Lista nie wysyła zamówienia
do dostawcy.

**Dostawy.** Wybierz dzień. Przy spakowanym zamówieniu wskaż kierowcę i wybierz
**Przydziel**. Do czasu zapisania wyniku możesz użyć **Zmień kierowcę**.
Sekcja **Wyniki dnia** podaje liczbę dostaw do przydziału, u kierowców,
doręczonych i nieudanych. Pokazuje też, ile doręczono przed terminem,
w terminie i po terminie.

Menedżer może również oznaczać postęp w zakładce **Kuchnia**. Stany, przyjęcia
i receptury może tylko przeglądać.

## 14.7 Administrator

Administrator ma w aplikacji te same ekrany co menedżer, a w magazynie także
uprawnienia do zapisu. Kontami i menu zarządza w panelu administracyjnym pod
adresem `http://127.0.0.1:8080/api/orders/admin/`. Część nazw w tym panelu jest
po angielsku.

| Zadanie | Sposób wykonania |
|---|---|
| Konto pracownika | Przy **Users** wybierz **Dodaj**. Podaj e-mail, hasło i rolę w polu **Role**, a następnie wybierz **Zapisz**. Imię i nazwisko uzupełnisz w edycji konta. |
| Konto administratora | Wybierz rolę **Administrator** i zaznacz **W zespole**. Po zapisaniu zaznacz w edycji konta **Status superużytkownika**. |
| Nowe hasło | Otwórz konto i wybierz **Zresetuj hasło**. Użytkownik nie może sam odzyskać hasła w aplikacji. |
| Odejście pracownika | Otwórz konto, odznacz **Aktywny** i zapisz. Nie usuwaj konta. |
| Nowe danie | Przy **Meals** wybierz **Dodaj**. Podaj nazwę, cenę, kategorię i alergeny. Poproś magazyniera o recepturę, ponieważ bez niej zamówienia otrzymają status braku. |
| Wycofanie dania | Otwórz danie, odznacz **Aktywne** i zapisz. Danie zniknie z menu, ale pozostanie w historii zamówień. |

Pole **W zespole** daje dostęp do panelu administracyjnego. Dla magazyniera,
kuchni, kierowcy i menedżera pozostaw je puste.

## 14.8 Najczęstsze problemy

| Komunikat lub sytuacja | Co zrobić |
|---|---|
| „Nieprawidłowy e-mail lub hasło.” | Sprawdź dane. Jeśli nie pamiętasz hasła, zwróć się do administratora. |
| „Konto z tym adresem już istnieje.” | Zaloguj się na istniejące konto. |
| „Usuń z koszyka dania wycofane z menu, aby złożyć zamówienie.” | Wybierz **Usuń niedostępne** i złóż zamówienie ponownie. |
| „Najwcześniejszy możliwy termin dostawy to…” | Minęła godzina 18:00 lub wybrano zbyt bliski dzień. Wybierz podaną datę albo późniejszą. |
| „Produkcja ruszyła. Zamówienia nie można już anulować.” | Skontaktuj się z firmą. |
| „Przydział zmienił się. Odśwież listę dostaw.” | Ktoś zmienił kierowcę w tym samym czasie. Sprawdź aktualny przydział i ponów zmianę. |
| Kuchnia lub kierowca nie widzi zamówienia | Sprawdź wybrany dzień. W kuchni zamówienie wymaga rezerwacji składników, a u kierowcy przydziału. |
| „Aplikacja jest chwilowo niedostępna. Spróbuj ponownie.” | Odczekaj chwilę i wybierz **Ponów**. Jeśli problem wraca, osoba obsługująca instalację powinna sprawdzić [diagnostykę](../instalacja.md#4-diagnostyka). |

## 14.9 Przykładowy przebieg zamówienia

| Krok | Rola | Czynność | Status u klienta |
|---|---|---|---|
| 1 | Klient | Składa zamówienie | Oczekuje na magazyn, po chwili Składniki zarezerwowane |
| 2 | Kuchnia | Rozpoczyna przygotowanie | W przygotowaniu |
| 3 | Kuchnia | Oznacza posiłki jako przygotowane i spakowane | Przygotowane, następnie Spakowane |
| 4 | Menedżer | Przydziela kierowcę | U kierowcy |
| 5 | Kierowca | Potwierdza doręczenie | Doręczone |

Ten przebieg wraz z brakiem składników, anulowaniem i nieudaną dostawą
sprawdzono w [próbie dnia pracy](../proby/dzien-pracy.md) opisanej w rozdziale 11.

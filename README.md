# FORMA — aplikacja do pomiarów z wagi Xiaomi S400

Wersja webowa (PWA) zbudowana według mockupu „Waga S400 – mockup aplikacji Android”.
Działa w przeglądarce i instaluje się na Androidzie jak zwykła aplikacja (Chrome › ⋮ › „Zainstaluj aplikację”).
Nie wymaga budowania ani zależności: czysty HTML, CSS i JavaScript (moduły ES).

## Uruchomienie na komputerze

```powershell
pwsh -File serve.ps1
```

Potem otwórz http://localhost:8080/.

## Źródła danych (Ustawienia › Źródło danych)

| Tryb | Co robi |
|---|---|
| **Demo** | Dane przykładowe z mockupu, liczone od dzisiejszej daty. Scenariusze: normalny, pomiar częściowy, bramka offline, brak danych. |
| **Plik .xlsx** | Wczytuje plik pobrany z arkusza (Plik › Pobierz › Microsoft Excel). Plik jest czytany tylko w przeglądarce. |
| **Apps Script** | Pobiera arkusz na żywo przez `apps-script/Odczyt.gs`, odświeża co 5/15/60 min i przy powrocie do aplikacji. |

### Podłączenie arkusza przez Apps Script

Adres wdrożenia jest wpisany w `web/js/store.js` (`SHEET_URL`). Bez hasła skrypt zwraca tylko „odmowa”.

1. Na każdym urządzeniu: otwórz aplikację i wpisz hasło raz — urządzenie je zapamięta.
2. Zmiana hasła: Ustawienia › Zaawansowane › **Nowe hasło** › **Pokaż skrót nowego hasła**.
   Wklej skrót w `READ_TOKEN_HASH` w `Odczyt.gs` (projekt Apps Script obok `Kod.gs`, który obsługuje pomiary, heartbeat i przekazuje odczyt do `readForma_`).
3. Wdróż › Zarządzaj wdrożeniami › edytuj obecne wdrożenie › Wersja: **Nowa wersja** › Wdróż.
   Adres `…/exec` się nie zmienia, więc ESP32 dalej zapisuje bez zmian.

Aplikacja wysyła `SHA-256('forma:' + hasło)`, a skrypt trzyma tylko skrót tej wartości. Po 30 błędnych
próbach w ciągu godziny kolejne nieprawidłowe próby otrzymują komunikat o blokadzie.
Od wersji 8 prywatnego skryptu osoby z dostępem do aplikacji mogą odczytywać dane, przypisywać
lub pomijać oczekujące pomiary i dodawać wpisy ręczne. ESP32 używa oddzielnego tokenu.

### Potwierdzanie pomiarów

Od wersji s400-4 bramka przekazuje pomiary profilu 0 do osobnej zakładki „Do potwierdzenia”.
Oczekujące wpisy nie zasilają wykresów. Po wybraniu „To mój pomiar” i potwierdzeniu wpis trafia
do zakładki „Pomiary” z pierwotną datą, godziną i dostępnymi odczytami. „Pomiń” pozostawia
wpis poza historią. Decyzje dotyczą wszystkich urządzeń. Profil 1 trafia bezpośrednio do historii.

W zakładkach Historia i Pomiary wybierz „+ Dodaj”, aby uzupełnić brak z pamięci wagi.
Wpisz czas w Polsce i masę w kg. Tętno i impedancje można zostawić puste. Identyczną masę
w tej samej minucie system traktuje przy ręcznym wpisie jako jeden pomiar. Zapis wymaga internetu.
Starsze wdrożenia bez pola reviewVersion nadal działają w trybie odczytu.

## Co aplikacja liczy

- Seria dzienna: najwcześniejszy poprawny pomiar dnia (ważenie poranne). Pomiary „niepełny pomiar”, „profil unknown” i wykluczone nie wchodzą do średnich.
- Średnie 7 i 30 dni (z porównaniem do poprzedniego okresu), średnia krocząca na wykresach (7 dni; dla zakresu „Rok” 30 dni).
- Tempo z regresji liniowej (kg/tydz.), prognoza dojścia do celu, wykrywanie stagnacji (średnia 7-dniowa w przedziale < 0,2 kg przez co najmniej 10 dni).
- Skład ciała: wartości z arkusza; gdy ich brak, aplikacja liczy je tym samym modelem co arkusz
  (Bodymiscale 2026.10.5, tryb Xiaomi Home S400), z wynikiem identycznym jak formuły w arkuszu.
- BMI, masa beztłuszczowa, woda w litrach, spoczynkowy wydatek energii (Mifflin–St Jeor). Wzrost, data urodzenia i płeć pochodzą z zakładki „Profil”.

Cel (masa docelowa, start) ustawiasz w aplikacji; zapisuje się lokalnie na urządzeniu.

## Bramka, obwody i treningi

Bramka wysyła kontakt po uruchomieniu i co 6 godzin bez potwierdzonego zapisu. Brak kontaktu przez 18 godzin jest widoczny w zakładce Bramka. Czas przyjęcia nadaje Google. Wspólny skoroszyt zawiera zakładki Pomiary, Profil, Bramka, Obwody i Serie GymRun. Widok Trendy pokazuje liczbę dni treningowych, serie i talię w wybranym okresie. Błędne przypisanie ważenia można skorygować w Historii. Opcja lokalna dotyczy przeglądarki. Korekta wspólna otwiera zakładkę Pomiary. Zaznaczenie pola „Wyklucz z analiz” jest widoczne na urządzeniach po odświeżeniu i obowiązuje mentora.

Testy regresji uruchom poleceniem `node tests/audit.mjs`.

## Struktura

```
web/
  index.html, manifest.webmanifest, sw.js   powłoka PWA (działa offline)
  css/app.css                               kolory i wymiary z mockupu, tryb jasny/ciemny
  js/app.js                                 stan, routing, ekrany: Pulpit, Historia, Trendy, Skład, Bramka, Ustawienia
  js/calc.js                                obliczenia (średnie, tempo, stagnacja, prognoza, BMI, BMR, model Xiaomi)
  js/data.js                                Apps Script, import .xlsx, mapowanie kolumn arkusza
  js/charts.js, demo.js, store.js, icons.js, util.js
apps-script/Odczyt.gs                       punkt odczytu arkusza (POST z hasłem)
serve.ps1                                   lokalny serwer
```

## Na telefon

Folder `web/` jest publikowany na GitHub Pages przez `.github/workflows/pages.yml` przy każdym `git push`
na gałąź `main`. Repozytorium zawiera wyłącznie kod — dane, cel i hasło (jako skrót) zostają w przeglądarce telefonu.
Na telefonie: otwórz adres strony w Chrome › ⋮ › „Zainstaluj aplikację”.

## Dalej: natywny Android (Flutter)

Natywna aplikacja ma sens, gdy dojdą źródła dostępne tylko z Androida, np. Health Connect (trening, sen, kroki).
Logika z `js/calc.js` i format odpowiedzi `Odczyt.gs` przenoszą się 1:1 do Darta. Potrzebne: Flutter SDK i Android Studio.

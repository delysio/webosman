<p align="center">
  <img src="img/bosman_logo.png" alt="Bosman - 8" height="64">
</p>

<h1 align="center">BosmanDiskManager</h1>

<p align="center">
  <strong>Przeglądarkowy menedżer obrazów dyskietek CP/M 2.2 dla polskiego mikrokomputera Bosman 8</strong><br>
  Polski (domyślny) · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://mega.atari.org.pl/bosman"><strong>Wersja online: mega.atari.org.pl/bosman</strong></a>
</p>

---

**BosmanDiskManager** to w pełni działająca po stronie klienta (100% w przeglądarce, bez wysyłania plików na serwer) aplikacja webowa służąca do tworzenia, przeglądania, edycji i konwersji obrazów dyskietek systemu **CP/M 2.2** dla mikrokomputera **Bosman 8** (obsługiwane formaty obrazów: `.img`, Gotek `.hfe` oraz Amstrad/CPCEMU `.dsk`).

Aplikację można przetestować od razu online pod adresem: **[https://mega.atari.org.pl/bosman](https://mega.atari.org.pl/bosman)**.

---

## Spis treści

- [Najważniejsze możliwości](#najważniejsze-możliwości)
- [Obsługiwane formaty dyskietek (200 / 400 / 800 KB)](#obsługiwane-formaty-dyskietek-200--400--800-kb)
- [Obsługiwane kontenery obrazów (`.img`, `.hfe`, `.dsk`)](#obsługiwane-kontenery-obrazów-img-hfe-dsk)
- [Zarządzanie plikami i systemem CP/M 2.2](#zarządzanie-plikami-i-systemem-cpm-22)
- [Struktura projektu](#struktura-projektu)
- [Uruchomienie lokalne](#uruchomienie-lokalne)
- [Zgodność ze sprzętem i emulatorem](#zgodność-ze-sprzętem-i-emulatorem)
- [Podziękowania](#podziękowania)
- [Licencja](#licencja)
- [Autorzy](#autorzy)

---

## Najważniejsze możliwości

- **Tworzenie pustych obrazów dyskietek** w trzech oficjalnych wariantach pojemności Bosmana 8: **200 KB**, **400 KB** oraz **800 KB**.
- **Wczytywanie obrazów** w formatach `.img`, `.hfe` (Gotek HxC v1) oraz `.dsk` (Standard CPCEMU oraz Extended CPC DSK) z automatycznym rozpoznawaniem geometrii i formatu.
- **Konwersja między formatami** — dowolny wczytany lub zmodyfikowany obraz można zapisać jako `.img`, `.hfe` lub `.dsk`.
- **Pełna obsługa drag & drop**:
  - upuszczenie pojedynczego pliku `.img`, `.hfe` lub `.dsk` otwiera obraz dysku,
  - upuszczenie jednego lub wielu zwykłych plików dodaje je do aktualnie otwartego obrazu.
- **Dodawanie, usuwanie, zmiana nazwy (`REN`) i eksportowanie plików** z poziomu czytelnej tabeli z zaznaczaniem pojedynczym, zaznaczaniem całego wiersza oraz opcją zaznaczenia wszystkich plików (`#check-all`).
- **Eksport do archiwum `.zip`** — pakowanie wybranych plików (lub całej zawartości dysku) do pojedynczego pliku `.zip` bezpośrednio w przeglądarce (z podziałem na katalogi `U1/`–`U15/` dla obszarów innych niż `U0`).
- **Podgląd zawartości plików (Tekst oraz Hex / ASCII)** — wbudowane okno podglądu z automatycznym wyborem trybu dla plików tekstowych/binarnych, czyszczeniem 7. bitu (WordStar) oraz dekodowaniem polskich znaków Bosman-8.
- **Automatyczna sanityzacja nazw `8.3`** pod wymagania CP/M 2.2 (transliteracja polskich znaków diakrytycznych, usuwanie spacji i znaków zabronionych).
- **Obsługa wieloextentowych plików CP/M** (pliki powyżej 16 KB / 32 KB oraz powyżej 256 bloków w formacie 800 KB), w tym plików pofragmentowanych utworzonych bezpośrednio pod CP/M.
- **Obsługa i edycja atrybutów CP/M (`R/O`, `SYS`, `ARC`)** oraz pełne zarządzanie obszarami użytkowników CP/M (**`U0–U15`**: dodawanie do wybranego obszaru, przenoszenie między obszarami i filtrowanie widoku).
- **Wizualna mapa bloków alokacji** — interaktywna siatka bloków dysku (`200` lub `400` bloków) z podświetlaniem wybranego pliku, wskazaniem obszaru katalogu, kolizji bloków oraz szczegółami adresu (`offset`, cylinder/strona/sektor).
- **Walidator spójności obrazu** — diagnostyka katalogu CP/M (kolizje bloków *cross-linked*, bloki poza zakresem, nieciągłe extenty, błędne rekordy) oraz weryfikacja sektorów i sum CRC-16 w obrazach `.hfe`.
- **Bezpieczny eksport plików binarnych i tekstowych** — automatyczne usuwanie końcowego wypełnienia EOF (`0x1A`) wyłącznie dla plików tekstowych, z zachowaniem pełnej integralności plików binarnych (np. `.COM`, `.BIN`, `.OVR`).
- **Panel statystyk dysku** w czasie rzeczywistym: typ i pojemność obrazu, zajęte i wolne miejsce, liczba użytych wpisów katalogu (`used / max`) oraz pasek postępu ze zmianą koloru powyżej 90% zapełnienia.

---

## Obsługiwane formaty dyskietek (200 / 400 / 800 KB)

Menedżer odwzorowuje parametry DPB z ROM-u mikrokomputera Bosman 8 (zależne od zworek konfiguracyjnych stacji dyskietek):

| Parametr | 200 KB (SS/DD) | 400 KB (DS/DD) | 800 KB (DS/HD) |
|---|---|---|---|
| Geometria (ścieżki × strony × sektory) | `40 × 1 × 5` | `40 × 2 × 5` | `80 × 2 × 5` |
| Rozmiar sektora fizycznego | `1024 B` | `1024 B` | `1024 B` |
| Numery sektorów na ścieżce | `17–21` (`0x11–0x15`) | `33–37` (`0x21–0x25`) | `49–53` (`0x31–0x35`) |
| Całkowity rozmiar pliku `.img` | `204 800 B` | `409 600 B` | `819 200 B` |
| Rozmiar bloku alokacji CP/M | `1024 B` | `2048 B` | `2048 B` |
| Liczba wszystkich bloków | `200` | `200` | `400` |
| Bloki katalogu | `2` | `2` | `3` |
| Maks. liczba wpisów katalogowych | `64` | `128` | `192` |
| Przestrzeń użytkowa | `202 752 B` | `405 504 B` | `813 056 B` |
| Maska extentów (`EXM`) | `0` | `1` | `0` |
| Wskaźniki bloków we wpisie | 8-bitowe (16/wpis) | 8-bitowe (16/wpis) | 16-bitowe LE (8/wpis) |

---

## Obsługiwane kontenery obrazów (`.img`, `.hfe`, `.dsk`)

### 1. Surowy obraz sektorowy (`.img`)
- Układ sektorów w kolejności ścieżek logicznych (`cylinder`, `strona`, `sektor`), zgodny z formatem wykorzystywanym przez emulator `bosman8` / `b8disk` oraz narzędzia `cpmtools`.
- Obsługiwane rozmiary wejściowe: `204 800 B`, `409 600 B` oraz `819 200 B`.

### 2. Gotek HxC Floppy Emulator (`.hfe`, rewizja 0 / HFE v1)
- **Odczyt (dekodowanie MFM)**:
  - sprawdzanie nagłówka `HXCPICFE` oraz wersji formatu (`0`),
  - de-interleaving danych strony `0` (oraz strony `1` dla formatów dwustronnych) z 512-bajtowych bloków HFE,
  - detekcja znaczników synchronizacji MFM (`3 × 0x4489`), pól ID (`0xFE`) i pól danych (`0xFB`) z weryfikacją sum kontrolnych **CRC-16 CCITT**,
  - automatyczne rozpoznanie formatu (`200` / `400` / `800 KB`) na podstawie numeru pierwszego sektora ścieżki `0` (`17`, `33` lub `49`).
- **Zapis (kodowanie MFM)**:
  - generowanie kompletnych plików HFE v1 (`250 kbps`, `300 RPM`, interfejs `GENERIC_SHUGART_DD_FLOPPYMODE`),
  - fizyczny przeplot sektorów `[0, 2, 4, 1, 3]` (np. `17, 19, 21, 18, 20` dla 200 KB) z poprawnymi przerwami Gap1/Gap2/Gap3 i sumami CRC-16 CCITT.

### 3. CPCEMU Disk-File (`.dsk`)
- **Odczyt**: obsługa zarówno formatu **Standard** (`MV - CPCEMU Disk-File`), jak i **Extended** (`EXTENDED CPC DSK File`), z sortowaniem ścieżek według numeru ścieżki i głowicy, sortowaniem sektorów według ID oraz prawidłowym pomijaniem niesformatowanych ścieżek w Extended DSK bez przesuwania dalszych danych.
- **Zapis**: generowanie standardowych plików `MV - CPCEMU Disk-File` dla geometrii `200`, `400` i `800 KB`.

---

## Zarządzanie plikami i systemem CP/M 2.2

- **Sanityzacja nazw plików (`BosmanFilename`)**:
  - konwersja na wielkie litery oraz obcięcie do formatu `8.3`,
  - zamiana polskich znaków diakrytycznych na odpowiedniki ASCII (`ą→A`, `ć→C`, `ę→E`, `ł→L`, `ń→N`, `ó→O`, `ś→S`, `ź→Z`, `ż→Z`),
  - usuwanie spacji i znaków niedozwolonych w CP/M (`< > . , ; : = ? * [ ] | / \ "`).
- **Atrybuty i użytkownicy CP/M**:
  - odczyt i zapis flag atrybutów zapisanych w 7. bicie rozszerzenia: **`R/O`** (tylko do odczytu), **`SYS`** (systemowy), **`ARC`** (archiwum),
  - możliwość kliknięcia i przełączenia dowolnego atrybutu bezpośrednio w tabeli plików,
  - wyświetlanie i zmiana przypisanego obszaru użytkownika CP/M (**`U0`–`U15`**) poprzez odznakę w tabeli oraz dodawanie plików bezpośrednio do wybranego obszaru i filtrowanie listy,
  - bezpieczne pomijanie nieużywanych i specjalnych wpisów katalogowych (`0xE5` oraz bajt użytkownika `> 31`).
- **Eksport plików (`getExportBytes`)**:
  - dla plików binarnych (`.COM`, `.BIN`, `.OVL`, `.OVR`, `.SYS`, `.TER`, `.EXE`, `.REL`, `.IRL`, `.PRL`, `.SPR`, `.DAT`, `.IMG`, `.HFE`, `.DSK` oraz plików o binarnej zawartości) zachowywane są wszystkie 128-bajtowe rekordy bez usuwania ewentualnych bajtów `0x1A` na końcu pliku (np. rozkaz `LD A,(DE)` w Z80),
  - dla plików tekstowych (`.TXT`, `.PAS`, `.BAS`, `.ASM`, `.MAC`, `.SUB`, `.DOC`, `.HLP`, `.MSG`, `.LOG`, `.PRN`, `.HEX`, `.LST`, `.C`, `.H`, `.MD`, `.CFG`, `.BAT`, `.INI` oraz plików tekstowych bez rozszerzenia) usuwane jest końcowe wypełnienie CP/M EOF (`0x1A`).
- **Kontrola spójności**:
  - blokada duplikatu nazwy w obrębie tego samego obszaru użytkownika (`U0–U15`) przy dodawaniu, zmianie nazwy i zmianie użytkownika,
  - weryfikacja wolnego miejsca na dane i wolnych wpisów w katalogu przed dodaniem pliku,
  - ciągłe przepakowanie bloków alokacji przy zapisie obrazu (`getBytes()`).

---

## Struktura projektu

```text
WEBosman/
├── index.html                  # Główny interfejs aplikacji (Bootstrap 5, Bootstrap Icons, SweetAlert2, FileSaver.js)
├── LICENSE                     # Licencja MIT
├── css/
│   └── style.css               # Arkusz stylów (szaro-czarna stylistyka Bosman 8)
├── img/
│   ├── bosman.png              # Grafika komputera Bosman 8
│   └── bosman_logo.png         # Logo nagłówka użyte w aplikacji i README
└── js/
    ├── bosmanDisk.js           # Logika systemu plików CP/M 2.2 (200/400/800 KB), nazwy, atrybuty, obszary U0–U15, bezpieczny eksport
    ├── hfeFileBosman.js        # Enkoder, dekoder i inspektor MFM dla formatu Gotek HFE v1
    ├── dskFileBosman.js        # Parser i generator obrazów Standard/Extended DSK
    ├── diskTools.js            # Podgląd tekst/hex (PL Bosman-8), generator archiwów ZIP, walidator spójności CP/M/HFE
    └── app.js                  # Warstwa UI, modale podglądu/mapy/walidatora, drag & drop, odczyt i zapis plików w przeglądarce
```

---

## Uruchomienie lokalne

Aplikacja składa się wyłącznie ze statycznych plików HTML, CSS i JavaScript — nie wymaga procesu budowania ani backendu.

1. Sklonuj repozytorium lub skopiuj pliki do katalogu serwera WWW (np. Apache / Nginx) albo uruchom prosty serwer lokalny:
   ```sh
   python -m http.server 8080
   ```
2. Otwórz w przeglądarce adres `http://localhost:8080` (zależności frontendowe — Bootstrap 5, jQuery 3.7.1, FileSaver.js, SweetAlert2, Google Fonts — ładowane są z CDN).

---

## Zgodność ze sprzętem i emulatorem

Zapisywane przez menedżera obrazy `.img` i `.hfe` (w formatach `200`, `400` i `800 KB`) zostały zweryfikowane bezpośrednio przy użyciu:
- prawdziwego komputera **Bosman 8** z emulatorem stacji **Gotek (HxC)**,
- emulatora **[bosman-8-emulator](https://github.com/tapiau/bosman-8-emulator)** (`bosman8` oraz narzędzia CLI `b8disk`), w tym poprzez uruchamianie wygenerowanych obrazów z programami `.COM` i `MBASIC.COM` w emulowanym systemie CP/M 2.2.

---

## Podziękowania

Szczególne podziękowania za pracę nad dokumentacją, oprogramowaniem i narzędziami dla mikrokomputera Bosman 8:

- **Zbigniew „zibi” Jarosik ([tapiau](https://github.com/tapiau/bosman-8-emulator))** — autor emulatora **[bosman-8-emulator](https://github.com/tapiau/bosman-8-emulator)** oraz narzędzia `b8disk`, wykorzystanych do weryfikacji formatów `.img`/`.hfe` i testów w emulowanym systemie CP/M 2.2.
- **Maciej Grzeszczuk ([krap / fhkd.pl](https://fhkd.pl/))** — za zebranie materiałów, parametrów konfiguracji Gotek/HxC i `cpmtools` oraz zachowanie oprogramowania dla komputera Bosman 8 (w tym w repozytorium [czeslawsender/bosman-8](https://github.com/czeslawsender/bosman-8)).

---

## Licencja

Projekt jest udostępniany na licencji **[MIT](LICENSE)** — maksymalnie permisywnej licencji spójnej z użytymi bibliotekami (Bootstrap 5, Bootstrap Icons, jQuery, FileSaver.js, SweetAlert2 — MIT; czcionka Inter — SIL Open Font License 1.1) oraz referencyjnym emulatorem `bosman-8-emulator` (MIT).

---

## Autorzy

- **Wersja Web:** dely / blowjobb / ng
- **Demo online:** [https://mega.atari.org.pl/bosman](https://mega.atari.org.pl/bosman)

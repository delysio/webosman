<p align="center">
  <img src="img/bosman_logo.png" alt="Bosman - 8" height="64">
</p>

<h1 align="center">BosmanDiskManager</h1>

<p align="center">
  <strong>Browser-based CP/M 2.2 floppy disk image manager for the Polish Bosman 8 microcomputer</strong><br>
  <a href="README.md">Polski (domyślny)</a> · English
</p>

<p align="center">
  <a href="https://mega.atari.org.pl/bosman"><strong>Live online demo: mega.atari.org.pl/bosman</strong></a>
</p>

---

**BosmanDiskManager** is a 100% client-side web application (runs completely in the browser with no server-side uploads) for creating, inspecting, editing, and converting **CP/M 2.2** floppy disk images for the **Bosman 8** microcomputer (`.img`, Gotek `.hfe`, and Amstrad/CPCEMU `.dsk`).

You can test the application online right away at: **[https://mega.atari.org.pl/bosman](https://mega.atari.org.pl/bosman)**.

---

## Table of Contents

- [Key Features](#key-features)
- [Supported Floppy Formats (200 / 400 / 800 KB)](#supported-floppy-formats-200--400--800-kb)
- [Supported Image Containers (`.img`, `.hfe`, `.dsk`)](#supported-image-containers-img-hfe-dsk)
- [CP/M 2.2 File & Directory Management](#cpm-22-file--directory-management)
- [Project Structure](#project-structure)
- [Running Locally](#running-locally)
- [Hardware & Emulator Compatibility](#hardware--emulator-compatibility)
- [Acknowledgments](#acknowledgments)
- [License](#license)
- [Credits](#credits)

---

## Key Features

- **Create blank disk images** in all three official Bosman 8 capacities: **200 KB**, **400 KB**, and **800 KB**.
- **Open disk images** in `.img`, `.hfe` (Gotek HxC v1), and `.dsk` (Standard CPCEMU and Extended CPC DSK) formats with automatic geometry and format detection.
- **Cross-format conversion** — export any opened or modified disk image to `.img`, `.hfe`, or `.dsk`.
- **Full Drag & Drop support**:
  - dropping a single `.img`, `.hfe`, or `.dsk` file opens the disk image,
  - dropping one or more regular files adds them to the currently open image.
- **Add, remove, rename (`REN`), and export files** from an interactive file table with individual checkboxes, row-click selection, and a select-all toggle (`#check-all`).
- **Export as `.zip` archive** — package selected files (or the entire disk image) into a single `.zip` download directly in the browser (organizing non-zero user areas into `U1/`–`U15/` folders).
- **Built-in File Preview (Text & Hex/ASCII)** — modal viewer with automatic text/binary mode selection, 7-bit cleanup (WordStar), and Bosman-8 Polish character decoding.
- **Automatic CP/M `8.3` filename sanitization** (Polish diacritic transliteration, stripping spaces and CP/M-forbidden punctuation).
- **Full multi-extent CP/M file support** (files larger than 16 KB / 32 KB and block indices > 255 on 800 KB disks), including fragmented files written directly under CP/M.
- **CP/M file attributes (`R/O`, `SYS`, `ARC`)** and full CP/M user area management (**`U0–U15`**: add files to a chosen user area, move files between user areas, and filter the file list).
- **Visual block allocation map** — interactive grid of all `200` or `400` disk blocks with per-file highlighting, directory/conflict visualization, and byte-offset/cylinder/side/sector inspection.
- **Disk & HFE consistency validator** — inspects CP/M directory structure (cross-linked blocks, out-of-range blocks, extent gaps, invalid record counts) as well as `.hfe` sector and CRC-16 integrity.
- **Safe binary and text export** — strips trailing CP/M EOF (`0x1A`) padding only for text files while keeping full binary records intact (preventing corruption of `.COM`, `.BIN`, `.OVR`, etc. ending with `0x1A`).
- **Live disk usage panel**: image type & format, used/free space, directory entry counter (`used / max`), and a capacity progress bar with a `>90%` warning color state.

---

## Supported Floppy Formats (200 / 400 / 800 KB)

The manager implements the exact CP/M DPB parameters used by the Bosman 8 ROM (corresponding to the drive configuration jumpers):

| Parameter | 200 KB (SS/DD) | 400 KB (DS/DD) | 800 KB (DS/HD) |
|---|---|---|---|
| Geometry (tracks × sides × sectors) | `40 × 1 × 5` | `40 × 2 × 5` | `80 × 2 × 5` |
| Physical sector size | `1024 B` | `1024 B` | `1024 B` |
| Sector IDs per track | `17–21` (`0x11–0x15`) | `33–37` (`0x21–0x25`) | `49–53` (`0x31–0x35`) |
| Raw `.img` file size | `204,800 B` | `409,600 B` | `819,200 B` |
| CP/M allocation block size | `1024 B` | `2048 B` | `2048 B` |
| Total blocks | `200` | `200` | `400` |
| Directory blocks | `2` | `2` | `3` |
| Max directory entries | `64` | `128` | `192` |
| User data space | `202,752 B` | `405,504 B` | `813,056 B` |
| Extent mask (`EXM`) | `0` | `1` | `0` |
| Block pointers per entry | 8-bit (16/entry) | 8-bit (16/entry) | 16-bit LE (8/entry) |

---

## Supported Image Containers (`.img`, `.hfe`, `.dsk`)

### 1. Raw Sector Image (`.img`)
- Track-major sector order (`cylinder`, `side`, `sector`), matching the raw layout used by `bosman8` / `b8disk` and `cpmtools`.
- Accepted image sizes: `204,800 B`, `409,600 B`, and `819,200 B`.

### 2. Gotek HxC Floppy Emulator (`.hfe`, Revision 0 / HFE v1)
- **Reading (MFM decoding)**:
  - validates `HXCPICFE` magic and format revision (`0`),
  - de-interleaves side `0` (and side `1` for double-sided formats) from 512-byte HFE blocks,
  - scans `3 × 0x4489` MFM sync marks, IDAM (`0xFE`), and DAM (`0xFB`) fields with **CRC-16 CCITT** verification,
  - auto-detects the Bosman 8 format (`200` / `400` / `800 KB`) from track `0` sector IDs (`17`, `33`, or `49`).
- **Writing (MFM encoding)**:
  - produces standard HFE v1 files (`250 kbps`, `300 RPM`, `GENERIC_SHUGART_DD_FLOPPYMODE`),
  - writes sectors using physical interleave `[0, 2, 4, 1, 3]` (e.g. `17, 19, 21, 18, 20` for 200 KB) with Gap1/Gap2/Gap3 timing and CRC-16 CCITT checksums.

### 3. CPCEMU Disk-File (`.dsk`)
- **Reading**: supports both **Standard** (`MV - CPCEMU Disk-File`) and **Extended** (`EXTENDED CPC DSK File`) formats, sorting tracks by `(trackNumber, headNumber)`, sorting sectors by sector ID, and preserving track positions when Extended DSK contains unformatted (`0`-size) tracks.
- **Writing**: generates standard `MV - CPCEMU Disk-File` images for `200`, `400`, and `800 KB` geometries.

---

## CP/M 2.2 File & Directory Management

- **Filename Sanitization (`BosmanFilename`)**:
  - normalizes names to uppercase `8.3` format,
  - transliterates Polish diacritics to ASCII (`ą→A`, `ć→C`, `ę→E`, `ł→L`, `ń→N`, `ó→O`, `ś→S`, `ź→Z`, `ż→Z`),
  - strips spaces and CP/M-disallowed characters (`< > . , ; : = ? * [ ] | / \ "`).
- **CP/M Attributes & User Areas**:
  - reads and writes bit-7 extension flags: **`R/O`** (Read-Only), **`SYS`** (System), **`ARC`** (Archive),
  - allows toggling attributes directly by clicking the badge pills in the file table,
  - displays and allows changing each file's CP/M user area (**`U0`–`U15`**) via its badge in the table, adding files directly to a chosen user area, and filtering the list by user,
  - ignores deleted/unused (`0xE5`) and special (`user > 31`) directory entries.
- **Safe File Export (`getExportBytes`)**:
  - preserves all 128-byte CP/M records for binary extensions (`.COM`, `.BIN`, `.OVL`, `.OVR`, `.SYS`, `.TER`, `.EXE`, `.REL`, `.IRL`, `.PRL`, `.SPR`, `.DAT`, `.IMG`, `.HFE`, `.DSK`) and binary payloads so trailing `0x1A` bytes (such as Z80 `LD A,(DE)`) are never stripped,
  - strips trailing CP/M EOF (`0x1A`) padding for text extensions (`.TXT`, `.PAS`, `.BAS`, `.ASM`, `.MAC`, `.SUB`, `.DOC`, `.HLP`, `.MSG`, `.LOG`, `.PRN`, `.HEX`, `.LST`, `.C`, `.H`, `.MD`, `.CFG`, `.BAT`, `.INI`) and extensionless text files.
- **Integrity Checks**:
  - prevents duplicate filenames within the same user area (`U0–U15`) when adding, renaming, or moving between user areas,
  - checks available data space and free directory entries before adding files,
  - repacks allocation blocks contiguously when generating output images (`getBytes()`).

---

## Project Structure

```text
WEBosman/
├── index.html                  # Main web UI (Bootstrap 5, Bootstrap Icons, SweetAlert2, FileSaver.js)
├── LICENSE                     # MIT License
├── css/
│   └── style.css               # Bosman 8 gray & black theme stylesheet
├── img/
│   ├── bosman.png              # Bosman 8 computer image
│   └── bosman_logo.png         # Header logo used in the UI and README
└── js/
    ├── bosmanDisk.js           # CP/M 2.2 filesystem engine (200/400/800 KB), sanitization, attributes, U0–U15, safe export
    ├── hfeFileBosman.js        # Gotek HFE v1 MFM encoder, decoder, and sector inspector
    ├── dskFileBosman.js        # Standard & Extended DSK parser and generator
    ├── diskTools.js            # Text/Hex viewer (Bosman-8 PL), zero-dependency ZIP builder, CP/M & HFE validator
    └── app.js                  # UI controller, preview/map/validator modals, drag & drop, FileReader & FileSaver integration
```

---

## Running Locally

The project consists solely of static HTML, CSS, and JavaScript files — no build step or backend server is required.

1. Clone the repository or copy the files to any web server (Apache, Nginx, etc.) or start a local static server:
   ```sh
   python -m http.server 8080
   ```
2. Open `http://localhost:8080` in your browser (frontend libraries — Bootstrap 5, jQuery 3.7.1, FileSaver.js, SweetAlert2, Google Fonts — are loaded via CDN).

---

## Hardware & Emulator Compatibility

Disk images (`.img` and `.hfe` in `200`, `400`, and `800 KB` formats) created and edited by **BosmanDiskManager** have been verified with:
- real **Bosman 8** hardware using a **Gotek (HxC)** floppy emulator,
- **[bosman-8-emulator](https://github.com/tapiau/bosman-8-emulator)** (`bosman8` and `b8disk` CLI), including booting generated images and running `.COM` binaries and `MBASIC.COM` inside CP/M 2.2.

---

## Acknowledgments

Special thanks for documenting, preserving, and building tooling for the Bosman 8 microcomputer:

- **Zbigniew "zibi" Jarosik ([tapiau](https://github.com/tapiau/bosman-8-emulator))** — author of **[bosman-8-emulator](https://github.com/tapiau/bosman-8-emulator)** and the `b8disk` CLI utility, used to verify `.img`/`.hfe` compatibility and run CP/M 2.2 end-to-end tests.
- **Maciej Grzeszczuk ([krap / fhkd.pl](https://fhkd.pl/))** — for gathering documentation, Gotek/HxC and `cpmtools` disk parameters, and preserving Bosman 8 software (including via [czeslawsender/bosman-8](https://github.com/czeslawsender/bosman-8)).

---

## License

This project is released under the **[MIT License](LICENSE)** — a maximally permissive license compatible with all frontend dependencies used by the application (Bootstrap 5, Bootstrap Icons, jQuery, FileSaver.js, SweetAlert2 under MIT; Inter font under SIL Open Font License 1.1) and the `bosman-8-emulator` reference project (MIT).

---

## Credits

- **Web version:** dely / blowjobb / ng
- **Online demo:** [https://mega.atari.org.pl/bosman](https://mega.atari.org.pl/bosman)

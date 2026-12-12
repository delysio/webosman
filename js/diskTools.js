class BosmanFileViewer {
    static get BOSMAN_POLISH_7BIT() {
        return {
            0x40: 'ę', 0x5B: 'ź', 0x5C: 'Ł', 0x5D: 'ń', 0x5E: 'ś',
            0x60: 'ą', 0x7B: 'ó', 0x7C: 'ł', 0x7D: 'ż', 0x7E: 'ć'
        };
    }

    static get BOSMAN_TERM_PL() {
        return {
            0x01: 'ę', 0x02: 'ź', 0x03: 'ł', 0x04: 'ń', 0x05: 'ś',
            0x06: 'ą', 0x07: 'ó', 0x0B: 'ż', 0x0C: 'ć'
        };
    }

    static isTextFile(file) {
        if (!file) return false;
        const ext = (file.extension || '').toUpperCase().trim();
        if (StaticMethodsBosman.BINARY_EXTENSIONS.has(ext)) return false;
        if (StaticMethodsBosman.TEXT_EXTENSIONS.has(ext)) return true;
        return StaticMethodsBosman.looksLikeText(file.fileData);
    }

    static isAsciiLetter(code) {
        return (code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A);
    }

    static decodeText(bytes, { stripEof = true, stripHighBit = true, bosmanPolish = false } = {}) {
        const src = bytes || new Uint8Array(0);
        let len = src.length;
        if (stripEof) {
            while (len > 0 && src[len - 1] === StaticMethodsBosman.EOF) {
                len--;
            }
        }

        const clean = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            clean[i] = stripHighBit ? (src[i] & 0x7F) : src[i];
        }

        const pl7 = BosmanFileViewer.BOSMAN_POLISH_7BIT;
        const termPl = BosmanFileViewer.BOSMAN_TERM_PL;
        let out = '';

        for (let i = 0; i < len; i++) {
            const b = clean[i];
            if (b === 0x0D) {
                if (i + 1 < len && clean[i + 1] === 0x0A) {
                    out += '\n';
                    i++;
                } else {
                    out += '\n';
                }
                continue;
            }
            if (b === 0x0A || b === 0x09) {
                out += String.fromCharCode(b);
                continue;
            }
            if (bosmanPolish && termPl[b]) {
                out += termPl[b];
                continue;
            }
            if (bosmanPolish && pl7[b]) {
                const prev = i > 0 ? clean[i - 1] : 0;
                const next = i + 1 < len ? clean[i + 1] : 0;
                if (BosmanFileViewer.isAsciiLetter(prev) || BosmanFileViewer.isAsciiLetter(next) || pl7[prev] || pl7[next]) {
                    out += pl7[b];
                    continue;
                }
            }
            if (b >= 0x20 && b <= 0x7E) {
                out += String.fromCharCode(b);
            } else if (!stripHighBit && b >= 0x80) {
                out += String.fromCharCode(b);
            } else {
                out += '.';
            }
        }
        return out;
    }

    static formatHexDump(bytes, { bytesPerLine = 16, maxBytes = 65536 } = {}) {
        const src = bytes || new Uint8Array(0);
        if (src.length === 0) {
            return '(pusty plik — 0 B)';
        }
        const limit = Math.min(src.length, maxBytes);
        const lines = [];

        for (let offset = 0; offset < limit; offset += bytesPerLine) {
            const addr = offset.toString(16).toUpperCase().padStart(8, '0');
            const hexParts = [];
            let ascii = '';

            for (let j = 0; j < bytesPerLine; j++) {
                if (j === 8) hexParts.push('');
                if (offset + j < limit) {
                    const b = src[offset + j];
                    hexParts.push(b.toString(16).toUpperCase().padStart(2, '0'));
                    ascii += (b >= 0x20 && b <= 0x7E) ? String.fromCharCode(b) : '.';
                } else {
                    hexParts.push('  ');
                    ascii += ' ';
                }
            }
            lines.push(`${addr}: ${hexParts.join(' ')}  |${ascii}|`);
        }

        if (src.length > limit) {
            lines.push(`... (wyświetlono pierwsze ${limit} z ${src.length} B)`);
        }
        return lines.join('\n');
    }
}

class ZipArchive {
    static get CRC32_TABLE() {
        if (!ZipArchive._crcTable) {
            const table = new Uint32Array(256);
            for (let n = 0; n < 256; n++) {
                let c = n;
                for (let k = 0; k < 8; k++) {
                    c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
                }
                table[n] = c >>> 0;
            }
            ZipArchive._crcTable = table;
        }
        return ZipArchive._crcTable;
    }

    static crc32(bytes) {
        const table = ZipArchive.CRC32_TABLE;
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) {
            crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
        }
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    static writeUint16LE(buf, offset, val) {
        buf[offset] = val & 0xFF;
        buf[offset + 1] = (val >>> 8) & 0xFF;
    }

    static writeUint32LE(buf, offset, val) {
        buf[offset] = val & 0xFF;
        buf[offset + 1] = (val >>> 8) & 0xFF;
        buf[offset + 2] = (val >>> 16) & 0xFF;
        buf[offset + 3] = (val >>> 24) & 0xFF;
    }

    static build(entries) {
        const encoder = new TextEncoder();
        const localChunks = [];
        const centralChunks = [];
        let offset = 0;
        let centralSize = 0;

        for (const entry of entries) {
            const nameBytes = encoder.encode(entry.name);
            const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
            const crc = ZipArchive.crc32(data);

            const lfh = new Uint8Array(30 + nameBytes.length);
            ZipArchive.writeUint32LE(lfh, 0, 0x04034B50);
            ZipArchive.writeUint16LE(lfh, 4, 20);      // version needed
            ZipArchive.writeUint16LE(lfh, 6, 0x0800);  // UTF-8 filename flag
            ZipArchive.writeUint16LE(lfh, 8, 0);       // compression: Store
            ZipArchive.writeUint16LE(lfh, 10, 0);      // mod time
            ZipArchive.writeUint16LE(lfh, 12, 0x5421); // mod date
            ZipArchive.writeUint32LE(lfh, 14, crc);
            ZipArchive.writeUint32LE(lfh, 18, data.length);
            ZipArchive.writeUint32LE(lfh, 22, data.length);
            ZipArchive.writeUint16LE(lfh, 26, nameBytes.length);
            ZipArchive.writeUint16LE(lfh, 28, 0);
            lfh.set(nameBytes, 30);

            localChunks.push(lfh, data);

            const cdfh = new Uint8Array(46 + nameBytes.length);
            ZipArchive.writeUint32LE(cdfh, 0, 0x02014B50);
            ZipArchive.writeUint16LE(cdfh, 4, 20);
            ZipArchive.writeUint16LE(cdfh, 6, 20);
            ZipArchive.writeUint16LE(cdfh, 8, 0x0800);
            ZipArchive.writeUint16LE(cdfh, 10, 0);
            ZipArchive.writeUint16LE(cdfh, 12, 0);
            ZipArchive.writeUint16LE(cdfh, 14, 0x5421);
            ZipArchive.writeUint32LE(cdfh, 16, crc);
            ZipArchive.writeUint32LE(cdfh, 20, data.length);
            ZipArchive.writeUint32LE(cdfh, 24, data.length);
            ZipArchive.writeUint16LE(cdfh, 28, nameBytes.length);
            ZipArchive.writeUint16LE(cdfh, 30, 0);
            ZipArchive.writeUint16LE(cdfh, 32, 0);
            ZipArchive.writeUint16LE(cdfh, 34, 0);
            ZipArchive.writeUint16LE(cdfh, 36, 0);
            ZipArchive.writeUint32LE(cdfh, 38, 0);
            ZipArchive.writeUint32LE(cdfh, 42, offset);
            cdfh.set(nameBytes, 46);

            centralChunks.push(cdfh);
            offset += lfh.length + data.length;
            centralSize += cdfh.length;
        }

        const eocd = new Uint8Array(22);
        ZipArchive.writeUint32LE(eocd, 0, 0x06054B50);
        ZipArchive.writeUint16LE(eocd, 4, 0);
        ZipArchive.writeUint16LE(eocd, 6, 0);
        ZipArchive.writeUint16LE(eocd, 8, entries.length);
        ZipArchive.writeUint16LE(eocd, 10, entries.length);
        ZipArchive.writeUint32LE(eocd, 12, centralSize);
        ZipArchive.writeUint32LE(eocd, 16, offset);
        ZipArchive.writeUint16LE(eocd, 20, 0);

        const totalLen = offset + centralSize + eocd.length;
        const out = new Uint8Array(totalLen);
        let pos = 0;
        for (const c of localChunks) {
            out.set(c, pos);
            pos += c.length;
        }
        for (const c of centralChunks) {
            out.set(c, pos);
            pos += c.length;
        }
        out.set(eocd, pos);
        return out;
    }

    static exportDiskFiles(disk, indices) {
        const usedNames = new Set();
        const entries = [];
        for (const idx of indices) {
            const file = disk.files[idx];
            if (!file) continue;
            const baseName = file.bosmanFileName.toString();
            let zipName = file.owner > 0 ? `U${file.owner}/${baseName}` : baseName;
            if (usedNames.has(zipName)) {
                zipName = `U${file.owner}_${idx}_${baseName}`;
            }
            usedNames.add(zipName);
            entries.push({
                name: zipName,
                data: file.getExportBytes()
            });
        }
        return ZipArchive.build(entries);
    }
}

class BosmanValidator {
    static validateRawImage(rawBytes, formatOverride = null) {
        const errors = [];
        const warnings = [];
        const format = formatOverride || StaticMethodsBosman.getFormatBySize(rawBytes ? rawBytes.length : 0);

        if (!rawBytes || !format) {
            return {
                valid: false,
                errors: [`Nieprawidłowy rozmiar obrazu (${rawBytes ? rawBytes.length : 0} B).`],
                warnings: [],
                stats: { activeEntries: 0, filesCount: 0, usedBlocks: 0, freeBlocks: 0, crossLinkedBlocks: 0 }
            };
        }

        const dirSize = format.maxDirEntries * 32;
        const blockOwners = new Map();
        const seenExtents = new Set();
        const fileGroups = new Map();
        let activeEntries = 0;

        for (let slot = 0; slot < format.maxDirEntries; slot++) {
            const offset = slot * 32;
            const buf = rawBytes.slice(offset, offset + 32);
            const owner = buf[0];
            if (owner === 0xE5) continue;
            if (owner > 15) {
                warnings.push(`Wpis katalogowy #${slot}: nietypowy bajt użytkownika/etykiety (${owner}).`);
                continue;
            }

            activeEntries++;
            const entry = new CpmDiskDirectoryEntryBosman(buf, format);
            const fullName = entry.toString();

            if (!BosmanFilename.isValidCpmName(fullName)) {
                warnings.push(`Wpis #${slot} (U${owner}:${fullName}): nazwa zawiera znaki niestandardowe dla CP/M 8.3.`);
            }

            if (entry.recordCount > 128) {
                errors.push(`Wpis #${slot} (U${owner}:${fullName}): nieprawidłowa liczba rekordów (${entry.recordCount} > 128).`);
            }

            const extKey = `${owner}:${fullName}#${entry.extent}`;
            if (seenExtents.has(extKey)) {
                errors.push(`Duplikat extentu ${entry.extent} dla pliku U${owner}:${fullName} (wpis #${slot}).`);
            }
            seenExtents.add(extKey);

            const fileKey = `${owner}:${fullName}`;
            if (!fileGroups.has(fileKey)) fileGroups.set(fileKey, []);
            fileGroups.get(fileKey).push({ slot, entry });

            if (entry.recordCount > 0 && entry.allocation.length === 0) {
                errors.push(`Wpis #${slot} (U${owner}:${fullName}): liczba rekordów = ${entry.recordCount}, ale brak bloków alokacji.`);
            }

            for (const alloc of entry.allocation) {
                if (alloc < format.dirBlocks) {
                    errors.push(`Wpis #${slot} (U${owner}:${fullName}): blok ${alloc} koliduje z obszarem katalogu (0–${format.dirBlocks - 1}).`);
                    continue;
                }
                if (alloc >= format.totalBlocks) {
                    errors.push(`Wpis #${slot} (U${owner}:${fullName}): blok alokacji ${alloc} poza zakresem dysku (maks. ${format.totalBlocks - 1}).`);
                    continue;
                }
                if (!blockOwners.has(alloc)) blockOwners.set(alloc, []);
                blockOwners.get(alloc).push(`U${owner}:${fullName} (wpis #${slot})`);
            }
        }

        let crossLinkedBlocks = 0;
        for (const [blk, owners] of blockOwners.entries()) {
            if (owners.length > 1) {
                crossLinkedBlocks++;
                errors.push(`Kolizja bloku #${blk} (cross-linked) pomiędzy: ${owners.join(', ')}.`);
            }
        }

        const step = format.exm + 1;
        for (const [fileKey, list] of fileGroups.entries()) {
            list.sort((a, b) => a.entry.extent - b.entry.extent);
            for (let i = 0; i < list.length; i++) {
                const ext = list[i].entry.extent;
                const minExpected = i * step;
                if ((i === 0 && ext >= step) || ext < minExpected || (i > 0 && ext - list[i - 1].entry.extent > step)) {
                    warnings.push(`Plik ${fileKey}: nieciągła numeracja extentów (znaleziono extent ${ext}).`);
                    break;
                }
            }
        }

        const usedBlocks = blockOwners.size;
        const freeBlocks = format.totalBlocks - format.dirBlocks - usedBlocks;

        return {
            valid: errors.length === 0,
            errors,
            warnings,
            stats: {
                format: format.label,
                activeEntries,
                maxDirEntries: format.maxDirEntries,
                filesCount: fileGroups.size,
                usedBlocks,
                freeBlocks,
                crossLinkedBlocks
            }
        };
    }

    static validateDisk(disk, hfeReport = null) {
        if (!disk) {
            return {
                valid: false,
                errors: ['Brak otwartego obrazu dysku.'],
                warnings: [],
                stats: null
            };
        }

        const errors = [];
        const warnings = [];

        if (disk.freeSpace < 0) {
            errors.push(`Przekroczona pojemność dysku (wolne miejsce: ${disk.freeSpace} B).`);
        }
        if (disk.usedDirEntries > disk.MAX_DIR_ENTRIES) {
            errors.push(`Przekroczono limit wpisów katalogu (${disk.usedDirEntries} / ${disk.MAX_DIR_ENTRIES}).`);
        }

        let bytesToInspect = null;
        if (!disk.isModified && disk.rawBytes) {
            bytesToInspect = disk.rawBytes;
        } else {
            try {
                bytesToInspect = disk.getBytes();
            } catch (err) {
                errors.push(err.message);
            }
        }

        let rawReport = { valid: true, errors: [], warnings: [], stats: {} };
        if (bytesToInspect) {
            rawReport = BosmanValidator.validateRawImage(bytesToInspect, disk.format);
            errors.push(...rawReport.errors);
            warnings.push(...rawReport.warnings);
        }

        if (hfeReport) {
            errors.push(...hfeReport.errors);
            warnings.push(...hfeReport.warnings);
        }

        return {
            valid: errors.length === 0,
            errors,
            warnings,
            stats: {
                ...rawReport.stats,
                hfeSectors: hfeReport ? `${hfeReport.sectorsValid} / ${hfeReport.sectorsTotal}` : null
            }
        };
    }
}

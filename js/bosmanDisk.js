const BOSMAN_FORMATS = {
    '200': {
        key: '200',
        label: '200 KB (SS/DD)',
        diskSize: 204800,       // 40 tracks * 1 side * 5 sectors * 1024 bytes
        tracks: 40,
        sides: 1,
        sectorsPerTrack: 5,
        sectorSize: 1024,
        sectorIdStart: 17,      // 0x11..0x15
        blockSize: 1024,
        totalBlocks: 200,
        dirBlocks: 2,
        maxDirEntries: 64,
        totalSpace: 202752,     // 198 user blocks * 1024 bytes
        exm: 0,
        widePointers: false
    },
    '400': {
        key: '400',
        label: '400 KB (DS/DD)',
        diskSize: 409600,       // 40 tracks * 2 sides * 5 sectors * 1024 bytes
        tracks: 40,
        sides: 2,
        sectorsPerTrack: 5,
        sectorSize: 1024,
        sectorIdStart: 33,      // 0x21..0x25
        blockSize: 2048,
        totalBlocks: 200,
        dirBlocks: 2,
        maxDirEntries: 128,
        totalSpace: 405504,     // 198 user blocks * 2048 bytes
        exm: 1,
        widePointers: false
    },
    '800': {
        key: '800',
        label: '800 KB (DS/HD)',
        diskSize: 819200,       // 80 tracks * 2 sides * 5 sectors * 1024 bytes
        tracks: 80,
        sides: 2,
        sectorsPerTrack: 5,
        sectorSize: 1024,
        sectorIdStart: 49,      // 0x31..0x35
        blockSize: 2048,
        totalBlocks: 400,
        dirBlocks: 3,
        maxDirEntries: 192,
        totalSpace: 813056,     // 397 user blocks * 2048 bytes
        exm: 0,
        widePointers: true
    }
};

const BOSMAN_CONSTANTS = {
    DISK_SIZE: 204800,
    TRACKS: 40,
    SECTORS_PER_TRACK: 5,
    SECTOR_SIZE: 1024,
    SECTOR_ID_START: 17,
    BLOCK_SIZE: 1024,
    TOTAL_BLOCKS: 200,
    DIR_BLOCKS: 2,
    MAX_DIR_ENTRIES: 64,
    TOTAL_SPACE: 202752,
    BASE_OFFSET: 0x0000,
    EOF: 0x1A
};

class StaticMethodsBosman {
    static get EOF() { return BOSMAN_CONSTANTS.EOF; }

    static get BINARY_EXTENSIONS() {
        return new Set(['COM', 'EXE', 'OVL', 'OVR', 'BIN', 'TER', 'SYS', 'REL', 'IRL', 'PRL', 'SPR', 'DAT', 'IMG', 'HFE', 'DSK']);
    }

    static get TEXT_EXTENSIONS() {
        return new Set(['TXT', 'PAS', 'BAS', 'ASM', 'MAC', 'SUB', 'DOC', 'HLP', 'MSG', 'LOG', 'PRN', 'HEX', 'LST', 'C', 'H', 'MD', 'CFG', 'BAT', 'INI']);
    }

    static getFormatByKey(key) {
        return BOSMAN_FORMATS[String(key)] || null;
    }

    static getFormatBySize(byteLength) {
        return Object.values(BOSMAN_FORMATS).find(f => f.diskSize === byteLength) || null;
    }

    static getFormatByFirstSector(firstSectorId) {
        return Object.values(BOSMAN_FORMATS).find(f => f.sectorIdStart === firstSectorId) || null;
    }

    static getFormatByGeometry(tracks, sides) {
        return Object.values(BOSMAN_FORMATS).find(f => f.tracks === tracks && f.sides === sides) || null;
    }

    static ptrsPerEntry(format = BOSMAN_FORMATS['200']) {
        return format.widePointers ? 8 : 16;
    }

    static entryCapacity(format = BOSMAN_FORMATS['200']) {
        return StaticMethodsBosman.ptrsPerEntry(format) * format.blockSize;
    }

    static blockCount(length, blockSize = BOSMAN_CONSTANTS.BLOCK_SIZE) {
        return Math.floor((length + blockSize - 1) / blockSize);
    }

    static entryCount(length, format = BOSMAN_FORMATS['200']) {
        const cap = StaticMethodsBosman.entryCapacity(format);
        return Math.max(1, Math.floor((length + cap - 1) / cap));
    }

    static chunkCount(length) {
        return Math.floor((length + 127) / 128);
    }

    static alignData(data) {
        const chunks = StaticMethodsBosman.chunkCount(data.length);
        const result = new Uint8Array(chunks * 128);
        result.fill(StaticMethodsBosman.EOF);
        result.set(data, 0);
        return result;
    }

    static looksLikeText(bytes) {
        let lastIndex = bytes.length - 1;
        while (lastIndex >= 0 && bytes[lastIndex] === StaticMethodsBosman.EOF) {
            lastIndex--;
        }
        if (lastIndex < 0) return true;
        for (let i = 0; i <= lastIndex; i++) {
            const b = bytes[i];
            const isCtrlOk = b === 0x08 || b === 0x09 || b === 0x0A || b === 0x0C || b === 0x0D || b === 0x1B;
            const isAsciiPrint = b >= 0x20 && b <= 0x7E;
            const isWordStarHigh = b >= 0x80 && b <= 0xFE;
            if (!isCtrlOk && !isAsciiPrint && !isWordStarHigh) {
                return false;
            }
        }
        return true;
    }

    /**
     * Strips trailing CP/M EOF (0x1A) padding for text files while keeping binary files intact.
     */
    static stripCpmEof(data, extension = '') {
        const ext = (extension || '').toUpperCase().trim();
        if (StaticMethodsBosman.BINARY_EXTENSIONS.has(ext)) {
            return data;
        }
        if (!StaticMethodsBosman.TEXT_EXTENSIONS.has(ext) && !StaticMethodsBosman.looksLikeText(data)) {
            return data;
        }
        let lastIndex = data.length - 1;
        while (lastIndex >= 0 && data[lastIndex] === StaticMethodsBosman.EOF) {
            lastIndex--;
        }
        return data.slice(0, lastIndex + 1);
    }

    static readString(bytes, offset, length) {
        let str = "";
        for (let i = 0; i < length; i++) {
            const charCode = bytes[offset + i] & 0x7F;
            if (charCode > 0) {
                str += String.fromCharCode(charCode);
            }
        }
        return str;
    }
}

class BosmanFilename {
    static sanitizePart(raw, maxLen) {
        const polishMap = {
            'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N', 'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
            'ą': 'A', 'ć': 'C', 'ę': 'E', 'ł': 'L', 'ń': 'N', 'ó': 'O', 'ś': 'S', 'ź': 'Z', 'ż': 'Z'
        };
        const forbidden = new Set(['<', '>', '.', ',', ';', ':', '=', '?', '*', '[', ']', '|', '/', '\\', '"']);
        let out = '';
        for (const ch of (raw || '')) {
            const mapped = polishMap[ch] || ch.toUpperCase();
            const code = mapped.charCodeAt(0);
            if (code >= 0x21 && code <= 0x7E && !forbidden.has(mapped)) {
                out += mapped;
                if (out.length >= maxLen) break;
            }
        }
        return out;
    }

    static isValidCpmName(filename) {
        if (!filename || typeof filename !== 'string') return false;
        const up = filename.toUpperCase();
        const dotIdx = up.lastIndexOf('.');
        const base = dotIdx >= 0 ? up.slice(0, dotIdx) : up;
        const ext = dotIdx >= 0 ? up.slice(dotIdx + 1) : '';
        if (base.length === 0 || base.length > 8 || ext.length > 3) return false;
        const forbidden = new Set(['<', '>', '.', ',', ';', ':', '=', '?', '*', '[', ']', '|', '/', '\\']);
        const isOk = (s) => {
            for (const c of s) {
                const code = c.charCodeAt(0);
                if (code < 0x21 || code > 0x7E || forbidden.has(c)) return false;
            }
            return true;
        };
        return isOk(base) && isOk(ext);
    }

    constructor(filename, extension = null, sanitize = true) {
        let rawName = filename || "";
        let rawExt = extension || "";
        if (extension === null) {
            const parts = rawName.split('.');
            rawName = parts[0] || "";
            rawExt = parts.length > 1 ? parts.slice(1).join('') : "";
        }
        if (sanitize) {
            this.filename = BosmanFilename.sanitizePart(rawName, 8) || "UNKNOWN";
            this.extension = BosmanFilename.sanitizePart(rawExt, 3);
        } else {
            this.filename = rawName.substring(0, 8).toUpperCase().trim() || "UNKNOWN";
            this.extension = rawExt.substring(0, 3).toUpperCase().trim();
        }
    }

    getBytes() {
        const result = new Uint8Array(11);
        result.fill(0x20);
        for (let i = 0; i < this.filename.length; i++) {
            result[i] = this.filename.charCodeAt(i) & 0x7F;
        }
        for (let i = 0; i < this.extension.length; i++) {
            result[8 + i] = this.extension.charCodeAt(i) & 0x7F;
        }
        return result;
    }

    toString() {
        return `${this.filename}${this.extension ? '.' + this.extension : ''}`;
    }

    equals(other) {
        if (!other) return false;
        return this.filename === other.filename && this.extension === other.extension;
    }
}

class CpmDiskDirectoryEntryBosman {
    constructor(data, format = BOSMAN_FORMATS['200']) {
        this.owner = data[0];
        this.filename = StaticMethodsBosman.readString(data, 1, 8).trim();
        this.extension = StaticMethodsBosman.readString(data, 9, 3).trim();
        this.attrs = {
            ro: Boolean(data[9] & 0x80),
            sys: Boolean(data[10] & 0x80),
            arc: Boolean(data[11] & 0x80)
        };
        this.extent = ((data[14] & 0x3F) << 5) | (data[12] & 0x1F);
        this.recordCount = data[15];
        this.allocation = [];

        if (format.widePointers) {
            for (let i = 0; i < 8; i++) {
                const u = data[16 + (i * 2)] | (data[17 + (i * 2)] << 8);
                if (u > 0) this.allocation.push(u);
            }
        } else {
            for (let i = 0; i < 16; i++) {
                const u = data[16 + i];
                if (u > 0) this.allocation.push(u);
            }
        }
    }

    toString() {
        return `${this.filename}${this.extension ? '.' + this.extension : ''}`;
    }
}

class BosmanDiskFile {
    constructor(data, owner, filenameStr, format = BOSMAN_FORMATS['200'], attrs = null, sanitizeName = true) {
        this.owner = owner;
        this.format = format;
        this.bosmanFileName = new BosmanFilename(filenameStr, null, sanitizeName);
        this.attrs = {
            ro: Boolean(attrs && attrs.ro),
            sys: Boolean(attrs && attrs.sys),
            arc: Boolean(attrs && attrs.arc)
        };
        this.sourceBlocks = [];
        this.fileData = StaticMethodsBosman.alignData(new Uint8Array(data));
    }

    get filename() { return this.bosmanFileName.filename; }
    get extension() { return this.bosmanFileName.extension; }
    get entryCount() { return StaticMethodsBosman.entryCount(this.fileData.length, this.format); }
    get chunkCount() { return StaticMethodsBosman.chunkCount(this.fileData.length); }
    get byteCount() { return StaticMethodsBosman.blockCount(this.fileData.length, this.format.blockSize) * this.format.blockSize; }
    get blockCount() { return StaticMethodsBosman.blockCount(this.fileData.length, this.format.blockSize); }

    getExportBytes() {
        return StaticMethodsBosman.stripCpmEof(this.fileData, this.extension);
    }

    getEntryBytes(offsetObj) {
        const format = this.format;
        const cap = StaticMethodsBosman.entryCapacity(format);
        const count = this.entryCount;

        const result = new Uint8Array(count * 32);
        result.fill(0x00);
        const nameBytes = this.bosmanFileName.getBytes();
        if (this.attrs.ro) nameBytes[8] |= 0x80;
        if (this.attrs.sys) nameBytes[9] |= 0x80;
        if (this.attrs.arc) nameBytes[10] |= 0x80;

        for (let k = 0; k < count; k++) {
            const start = k * cap;
            const len = Math.min(cap, Math.max(0, this.fileData.length - start));
            const records = StaticMethodsBosman.chunkCount(len);

            let extNo;
            let rc;
            if (records === 0) {
                extNo = k * (format.exm + 1);
                rc = 0;
            } else {
                const base = k * (format.exm + 1);
                const full = Math.floor((records - 1) / 128);
                extNo = base + full;
                rc = records - full * 128;
            }

            const entryBase = k * 32;
            result[entryBase] = this.owner;
            result.set(nameBytes, entryBase + 1);
            result[entryBase + 12] = extNo & 0x1F;
            result[entryBase + 14] = (extNo >> 5) & 0x3F;
            result[entryBase + 15] = rc;

            const blocksHere = StaticMethodsBosman.blockCount(len, format.blockSize);
            for (let j = 0; j < blocksHere; j++) {
                const blk = offsetObj.offset++;
                if (format.widePointers) {
                    result[entryBase + 16 + (j * 2)] = blk & 0xFF;
                    result[entryBase + 17 + (j * 2)] = (blk >> 8) & 0xFF;
                } else {
                    result[entryBase + 16 + j] = blk & 0xFF;
                }
            }
        }

        return result;
    }

    static getFromCpmEntry(entry, bytes, allEntries, format = BOSMAN_FORMATS['200']) {
        const blockSize = format.blockSize;
        const cap = StaticMethodsBosman.entryCapacity(format);
        const entries = allEntries
            .filter(x => x.toString() === entry.toString() && x.owner === entry.owner)
            .sort((a, b) => a.extent - b.extent);

        if (entries.length === 0) return null;

        const attrs = {
            ro: entries.some(e => e.attrs && e.attrs.ro),
            sys: entries.some(e => e.attrs && e.attrs.sys),
            arc: entries.some(e => e.attrs && e.attrs.arc)
        };

        let out = [];
        const sourceBlocks = [];
        for (const cpmEntry of entries) {
            const entryIndex = Math.floor(cpmEntry.extent / (format.exm + 1));
            const start = entryIndex * cap;
            const end = (cpmEntry.extent * 16384) + (cpmEntry.recordCount * 128);
            const len = Math.min(cap, Math.max(0, end - start));

            while (out.length < start) {
                out.push(BOSMAN_CONSTANTS.EOF);
            }
            if (out.length > start) {
                out.length = start;
            }

            const entryBytes = new Uint8Array(len);
            entryBytes.fill(BOSMAN_CONSTANTS.EOF);
            let written = 0;

            for (const alloc of cpmEntry.allocation) {
                if (written >= len) break;
                const address = (alloc * blockSize) + BOSMAN_CONSTANTS.BASE_OFFSET;
                if (alloc >= format.totalBlocks || address + blockSize > bytes.length) {
                    throw new Error(`Nieprawidłowy blok alokacji (${alloc}) w pliku ${entry.toString()}`);
                }
                sourceBlocks.push(alloc);
                const take = Math.min(blockSize, len - written);
                entryBytes.set(bytes.slice(address, address + take), written);
                written += take;
            }

            for (let i = 0; i < entryBytes.length; i++) {
                out.push(entryBytes[i]);
            }
        }

        const diskFile = new BosmanDiskFile(new Uint8Array(out), entry.owner, entry.toString(), format, attrs, false);
        diskFile.sourceBlocks = sourceBlocks;
        return diskFile;
    }
}

class BosmanDisk {
    constructor(bytesOrFormat = null) {
        let format = BOSMAN_FORMATS['200'];
        let bytes = null;

        if (typeof bytesOrFormat === 'string') {
            format = StaticMethodsBosman.getFormatByKey(bytesOrFormat) || BOSMAN_FORMATS['200'];
        } else if (bytesOrFormat !== null && typeof bytesOrFormat === 'object' && typeof bytesOrFormat.diskSize === 'number') {
            format = bytesOrFormat;
        } else if (bytesOrFormat !== null) {
            bytes = bytesOrFormat;
            const detected = StaticMethodsBosman.getFormatBySize(bytes.length);
            if (!detected) {
                throw new Error(`Nieprawidłowy rozmiar obrazu (${bytes.length} B). Oczekiwano 204800 B (200 KB), 409600 B (400 KB) lub 819200 B (800 KB).`);
            }
            format = detected;
        }

        this.format = format;
        this.TOTAL_SPACE = format.totalSpace;
        this.MAX_DIR_ENTRIES = format.maxDirEntries;
        this.files = [];
        this.spaceChangedCallbacks = [];
        this.rawBytes = null;
        this.isModified = false;

        if (bytes !== null) {
            this.rawBytes = new Uint8Array(bytes);
            this.parseBytes(bytes);
        }
    }

    get usedSpace() {
        return this.files.reduce((acc, file) => acc + file.byteCount, 0);
    }

    get freeSpace() {
        return this.TOTAL_SPACE - this.usedSpace;
    }

    get usedDirEntries() {
        return this.files.reduce((acc, file) => acc + file.entryCount, 0);
    }

    onSpaceChanged(cb) {
        this.spaceChangedCallbacks.push(cb);
    }

    triggerSpaceChanged() {
        this.spaceChangedCallbacks.forEach(cb => cb());
    }

    parseBytes(bytes) {
        this.readDirectory(bytes);
    }

    readDirectory(bytes) {
        const dirSize = this.format.maxDirEntries * 32;
        const entries = [];

        for (let offset = BOSMAN_CONSTANTS.BASE_OFFSET; offset < BOSMAN_CONSTANTS.BASE_OFFSET + dirSize; offset += 32) {
            if (offset + 32 > bytes.length) break;
            const buffer = bytes.slice(offset, offset + 32);

            // 0xE5 or user > 31 indicates unused/deleted/label CP/M directory entry
            if (buffer[0] === 0xE5 || buffer[0] > 31) continue;

            entries.push(new CpmDiskDirectoryEntryBosman(buffer, this.format));
        }

        if (entries.length === 0) return;

        entries.sort((a, b) => {
            if (a.owner !== b.owner) return a.owner - b.owner;
            if (a.filename !== b.filename) return a.filename.localeCompare(b.filename);
            if (a.extension !== b.extension) return a.extension.localeCompare(b.extension);
            return a.extent - b.extent;
        });

        const done = new Set();
        for (const entry of entries) {
            const key = entry.toString() + "_" + entry.owner;
            if (done.has(key)) continue;

            const file = BosmanDiskFile.getFromCpmEntry(entry, bytes, entries, this.format);
            if (file) {
                this.files.push(file);
            }
            done.add(key);
        }
    }

    removeItems(indices) {
        const sorted = [...indices].sort((a, b) => b - a);
        for (const idx of sorted) {
            if (idx >= 0 && idx < this.files.length) {
                this.files.splice(idx, 1);
            }
        }
        this.isModified = true;
        this.triggerSpaceChanged();
    }

    toggleAttr(index, attrName) {
        if (index < 0 || index >= this.files.length) return;
        if (attrName !== 'ro' && attrName !== 'sys' && attrName !== 'arc') return;
        this.files[index].attrs[attrName] = !this.files[index].attrs[attrName];
        this.isModified = true;
    }

    renameFile(index, newName) {
        if (index < 0 || index >= this.files.length) {
            throw new Error("Nieprawidłowy indeks pliku");
        }
        const targetFile = this.files[index];
        const fn = new BosmanFilename(newName);
        if (this.files.some((f, idx) => idx !== index && f.owner === targetFile.owner && f.bosmanFileName.equals(fn))) {
            throw new Error(`Plik: ${fn.toString()} już istnieje dla użytkownika U${targetFile.owner}`);
        }
        targetFile.bosmanFileName = fn;
        this.isModified = true;
        this.triggerSpaceChanged();
    }

    setFileOwner(index, newOwner) {
        if (index < 0 || index >= this.files.length) {
            throw new Error("Nieprawidłowy indeks pliku");
        }
        const ownerNum = Number(newOwner);
        if (!Number.isInteger(ownerNum) || ownerNum < 0 || ownerNum > 15) {
            throw new Error("Numer użytkownika CP/M musi być liczbą z zakresu 0–15");
        }
        const targetFile = this.files[index];
        if (this.files.some((f, idx) => idx !== index && f.owner === ownerNum && f.bosmanFileName.equals(targetFile.bosmanFileName))) {
            throw new Error(`Plik: ${targetFile.bosmanFileName.toString()} już istnieje dla użytkownika U${ownerNum}`);
        }
        targetFile.owner = ownerNum;
        this.isModified = true;
        this.triggerSpaceChanged();
    }

    getFileBlocks(index) {
        if (index < 0 || index >= this.files.length) return [];
        const file = this.files[index];
        if (!this.isModified && this.rawBytes !== null) {
            return [...file.sourceBlocks];
        }
        let cursor = this.format.dirBlocks;
        for (let i = 0; i < index; i++) {
            cursor += this.files[i].blockCount;
        }
        const blocks = [];
        for (let b = 0; b < file.blockCount; b++) {
            blocks.push(cursor + b);
        }
        return blocks;
    }

    getBlockAllocationMap() {
        const totalBlocks = this.format.totalBlocks;
        const dirBlocks = this.format.dirBlocks;
        const blocks = Array.from({ length: totalBlocks }, (_, idx) => ({
            block: idx,
            status: idx < dirBlocks ? 'dir' : 'free',
            files: []
        }));

        const isProjected = this.isModified || this.rawBytes === null;
        this.files.forEach((file, index) => {
            const fileBlocks = this.getFileBlocks(index);
            for (const blk of fileBlocks) {
                if (blk < 0 || blk >= totalBlocks) continue;
                const cell = blocks[blk];
                cell.files.push({
                    index,
                    name: file.bosmanFileName.toString(),
                    owner: file.owner
                });
                if (blk < dirBlocks || cell.files.length > 1) {
                    cell.status = 'conflict';
                } else {
                    cell.status = 'used';
                }
            }
        });

        return {
            blocks,
            dirBlocks,
            totalBlocks,
            blockSize: this.format.blockSize,
            isProjected
        };
    }

    addFile(name, bytes, attrs = null, owner = 0) {
        const ownerNum = Number(owner);
        if (!Number.isInteger(ownerNum) || ownerNum < 0 || ownerNum > 15) {
            throw new Error("Numer użytkownika CP/M musi być liczbą z zakresu 0–15");
        }

        const byteCount = StaticMethodsBosman.blockCount(bytes.length, this.format.blockSize) * this.format.blockSize;
        if (byteCount > this.freeSpace) {
            throw new Error("Brak miejsca na dysku");
        }

        const alignedLen = StaticMethodsBosman.chunkCount(bytes.length) * 128;
        const neededEntries = StaticMethodsBosman.entryCount(alignedLen, this.format);
        if (this.usedDirEntries + neededEntries > this.format.maxDirEntries) {
            throw new Error(`Brak wolnych wpisów w katalogu (maks. ${this.format.maxDirEntries})`);
        }

        const fn = new BosmanFilename(name);
        if (this.files.some(f => f.bosmanFileName.equals(fn) && f.owner === ownerNum)) {
            throw new Error(`Plik: ${fn.toString()} już istnieje dla użytkownika U${ownerNum}`);
        }

        this.files.push(new BosmanDiskFile(bytes, ownerNum, name, this.format, attrs, true));
        this.isModified = true;
        this.triggerSpaceChanged();
    }

    getBytes() {
        const result = new Uint8Array(this.format.diskSize);
        result.fill(0xE5);

        const offsetObj = { offset: this.format.dirBlocks };
        const byteConcat = this.files.map(file => file.getEntryBytes(offsetObj));
        const dirLen = byteConcat.reduce((acc, curr) => acc + curr.length, 0);
        if (dirLen > this.format.maxDirEntries * 32) {
            throw new Error(`Przekroczono maksymalną liczbę wpisów katalogu (${this.format.maxDirEntries})`);
        }

        const directory = new Uint8Array(dirLen);
        let dirOffset = 0;
        for (const entry of byteConcat) {
            directory.set(entry, dirOffset);
            dirOffset += entry.length;
        }

        result.set(directory, BOSMAN_CONSTANTS.BASE_OFFSET);

        let blockOffset = this.format.dirBlocks;
        for (const file of this.files) {
            const targetAddress = (blockOffset * this.format.blockSize) + BOSMAN_CONSTANTS.BASE_OFFSET;
            if (targetAddress + file.fileData.length <= result.length) {
                result.set(file.fileData, targetAddress);
            }
            blockOffset += file.blockCount;
        }

        return result;
    }
}

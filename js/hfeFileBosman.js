class HfeFileBosman {
    static crc16Ccitt(bytes) {
        let crc = 0xFFFF;
        for (let i = 0; i < bytes.length; i++) {
            crc ^= (bytes[i] << 8);
            for (let b = 0; b < 8; b++) {
                if (crc & 0x8000) {
                    crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    crc = (crc << 1) & 0xFFFF;
                }
            }
        }
        return crc;
    }

    static extractSideStream(bytes, trackByteOffset, trackLen, side) {
        const sideTotal = Math.floor(trackLen / 2);
        const sideBytes = new Uint8Array(sideTotal);
        let outPos = 0;
        for (let pos = 0; pos < trackLen && outPos < sideTotal; pos += 512) {
            const srcStart = trackByteOffset + pos + (side * 256);
            const take = Math.min(256, sideTotal - outPos);
            if (srcStart + take > bytes.length) break;
            sideBytes.set(bytes.subarray(srcStart, srcStart + take), outPos);
            outPos += take;
        }
        return sideBytes;
    }

    static parseHfeInternal(buffer, throwOnError = true) {
        const bytes = new Uint8Array(buffer);
        const fail = (msg) => {
            if (throwOnError) throw new Error(msg);
            return {
                imgBytes: null,
                report: { ok: false, format: null, tracks: 0, sides: 0, bitrate: 0, rpm: 0, sectorsTotal: 0, sectorsValid: 0, errors: [msg], warnings: [] }
            };
        };

        if (bytes.length < 1024) {
            return throwOnError ? null : fail("Plik HFE jest za mały (< 1024 B)");
        }

        const decoder = new TextDecoder('ascii');
        const magic = decoder.decode(bytes.slice(0, 8));
        if (magic !== "HXCPICFE") {
            return throwOnError ? null : fail("Nieprawidłowy nagłówek HFE (oczekiwano HXCPICFE)");
        }

        const formatRevision = bytes[8];
        if (formatRevision !== 0) {
            return fail(`Nieobsługiwana wersja formatu HFE (${formatRevision})`);
        }

        const numTracks = bytes[9];
        const numSides = bytes[10];
        const bitrate = bytes[12] | (bytes[13] << 8);
        const rpm = bytes[14] | (bytes[15] << 8);
        if (numTracks < 40 || (numSides !== 1 && numSides !== 2)) {
            return fail(`Nieprawidłowa geometria HFE (${numTracks} ścieżek, ${numSides} stron)`);
        }

        const trackListOffsetBlocks = bytes[18] | (bytes[19] << 8);
        const lutOffset = trackListOffsetBlocks * 512;
        if (lutOffset + numTracks * 4 > bytes.length) {
            return fail("Uszkodzona tablica ścieżek w pliku HFE");
        }

        // Detect Bosman format from track 0 side 0 sector IDs (17=200KB, 33=400KB, 49=800KB)
        const t0Offset = (bytes[lutOffset] | (bytes[lutOffset + 1] << 8)) * 512;
        const t0Len = bytes[lutOffset + 2] | (bytes[lutOffset + 3] << 8);
        if (t0Offset + t0Len > bytes.length) {
            return fail("Ścieżka 0 wykracza poza rozmiar pliku HFE");
        }
        const t0Side0 = HfeFileBosman.extractSideStream(bytes, t0Offset, t0Len, 0);
        const t0Sectors = HfeFileBosman.decodeMfmTrackSectors(t0Side0);
        const firstSectorId = t0Sectors.size > 0 ? Math.min(...t0Sectors.keys()) : null;

        const format = (firstSectorId !== null && StaticMethodsBosman.getFormatByFirstSector(firstSectorId))
            || StaticMethodsBosman.getFormatByGeometry(numTracks >= 80 ? 80 : 40, numSides >= 2 ? 2 : 1)
            || BOSMAN_FORMATS['200'];

        if (numTracks < format.tracks || numSides < format.sides) {
            return fail(`Plik HFE (${numTracks} ścieżek, ${numSides} stron) nie pasuje do formatu ${format.label}`);
        }

        const imgBytes = new Uint8Array(format.diskSize);
        imgBytes.fill(0xE5);

        const errors = [];
        const warnings = [];
        if (rpm === 0) {
            warnings.push("Nagłówek HFE ma pole floppyRPM = 0 (domyślne dla niektórych konwerterów HxC)");
        }
        const sectorsTotal = format.tracks * format.sides * format.sectorsPerTrack;
        let sectorsValid = 0;

        for (let t = 0; t < format.tracks; t++) {
            const entryOffset = lutOffset + t * 4;
            const trackBlockOffset = bytes[entryOffset] | (bytes[entryOffset + 1] << 8);
            const trackLen = bytes[entryOffset + 2] | (bytes[entryOffset + 3] << 8);
            const trackByteOffset = trackBlockOffset * 512;

            if (trackByteOffset + trackLen > bytes.length) {
                const msg = `Ścieżka ${t} wykracza poza rozmiar pliku HFE`;
                if (throwOnError) throw new Error(msg);
                errors.push(msg);
                continue;
            }

            for (let side = 0; side < format.sides; side++) {
                const sideBytes = (t === 0 && side === 0)
                    ? t0Side0
                    : HfeFileBosman.extractSideStream(bytes, trackByteOffset, trackLen, side);
                const sectors = (t === 0 && side === 0)
                    ? t0Sectors
                    : HfeFileBosman.decodeMfmTrackSectors(sideBytes);

                for (let s = 0; s < format.sectorsPerTrack; s++) {
                    const sectorId = format.sectorIdStart + s;
                    const secData = sectors.get(sectorId);
                    if (!secData || secData.length !== format.sectorSize) {
                        const msg = `Brak lub uszkodzony sektor ${sectorId} na ścieżce ${t} (strona ${side}) w pliku HFE`;
                        if (throwOnError) throw new Error(msg);
                        errors.push(msg);
                        continue;
                    }
                    sectorsValid++;
                    const targetOffset = ((t * format.sides + side) * format.sectorsPerTrack + s) * format.sectorSize;
                    imgBytes.set(secData, targetOffset);
                }
            }
        }

        return {
            imgBytes,
            report: {
                ok: errors.length === 0,
                format: format.key,
                tracks: numTracks,
                sides: numSides,
                bitrate,
                rpm,
                sectorsTotal,
                sectorsValid,
                errors,
                warnings
            }
        };
    }

    static getBytesFromHfe(buffer) {
        const res = HfeFileBosman.parseHfeInternal(buffer, true);
        return res ? res.imgBytes : null;
    }

    static inspectHfe(buffer) {
        return HfeFileBosman.parseHfeInternal(buffer, false).report;
    }

    static decodeMfmTrackSectors(sideBytes) {
        const sectors = new Map();
        const totalBits = sideBytes.length * 8;

        const getBit = (bitIdx) => {
            const byteIdx = bitIdx >> 3;
            const bitPos = bitIdx & 7; // LSB-first in HFE
            return (sideBytes[byteIdx] >> bitPos) & 1;
        };

        const readMfmByte = (startBit) => {
            let val = 0;
            for (let b = 0; b < 8; b++) {
                // MFM pair: clock bit at +0, data bit at +1
                val = (val << 1) | getBit(startBit + b * 2 + 1);
            }
            return val;
        };

        let shift = 0;
        let lastId = null;
        let bitIdx = 0;

        while (bitIdx < totalBits) {
            shift = ((shift << 1) | getBit(bitIdx)) & 0xFFFF;
            bitIdx++;

            if (shift === 0x4489) {
                if (bitIdx + 32 + 16 > totalBits) break;

                let sync2 = 0;
                for (let k = 0; k < 16; k++) sync2 = ((sync2 << 1) | getBit(bitIdx + k)) & 0xFFFF;
                if (sync2 !== 0x4489) continue;

                let sync3 = 0;
                for (let k = 16; k < 32; k++) sync3 = ((sync3 << 1) | getBit(bitIdx + k)) & 0xFFFF;
                if (sync3 !== 0x4489) continue;

                const markPos = bitIdx + 32;
                const mark = readMfmByte(markPos);

                if (mark === 0xFE) {
                    if (markPos + 16 + 6 * 16 > totalBits) break;
                    const idBuf = new Uint8Array(10);
                    idBuf[0] = 0xA1;
                    idBuf[1] = 0xA1;
                    idBuf[2] = 0xA1;
                    idBuf[3] = 0xFE;
                    for (let i = 0; i < 6; i++) {
                        idBuf[4 + i] = readMfmByte(markPos + 16 + i * 16);
                    }
                    const calcCrc = HfeFileBosman.crc16Ccitt(idBuf.slice(0, 8));
                    const storedCrc = (idBuf[8] << 8) | idBuf[9];
                    if (calcCrc === storedCrc) {
                        lastId = {
                            c: idBuf[4],
                            h: idBuf[5],
                            r: idBuf[6],
                            n: idBuf[7]
                        };
                    }
                    bitIdx = markPos + 16 + 6 * 16;
                    shift = 0;
                } else if (mark === 0xFB && lastId !== null) {
                    const secLen = 128 << lastId.n;
                    if (markPos + 16 + (secLen + 2) * 16 > totalBits) break;

                    const dataWithHeader = new Uint8Array(4 + secLen);
                    dataWithHeader[0] = 0xA1;
                    dataWithHeader[1] = 0xA1;
                    dataWithHeader[2] = 0xA1;
                    dataWithHeader[3] = 0xFB;
                    for (let i = 0; i < secLen; i++) {
                        dataWithHeader[4 + i] = readMfmByte(markPos + 16 + i * 16);
                    }
                    const crcHi = readMfmByte(markPos + 16 + secLen * 16);
                    const crcLo = readMfmByte(markPos + 16 + (secLen + 1) * 16);
                    const storedCrc = (crcHi << 8) | crcLo;
                    const calcCrc = HfeFileBosman.crc16Ccitt(dataWithHeader);

                    if (calcCrc === storedCrc) {
                        sectors.set(lastId.r, dataWithHeader.slice(4));
                    }
                    lastId = null;
                    bitIdx = markPos + 16 + (secLen + 2) * 16;
                    shift = 0;
                }
            }
        }

        return sectors;
    }

    static encodeMfmTrack(trackNum, sideNum, trackImgBytes, sectorIdStart = BOSMAN_CONSTANTS.SECTOR_ID_START) {
        const mfmSideBytesLen = 12504;
        const mfmBytes = new Uint8Array(mfmSideBytesLen);
        let bitPos = 0;
        let prevDataBit = 0;

        const emitBit = (bit) => {
            if (bitPos >= mfmSideBytesLen * 8) return;
            if (bit) {
                mfmBytes[bitPos >> 3] |= (1 << (bitPos & 7)); // LSB-first
            }
            bitPos++;
        };

        const emitMfmByte = (val, isSyncA1 = false) => {
            if (isSyncA1) {
                const word = 0x4489;
                for (let b = 15; b >= 0; b--) {
                    emitBit((word >> b) & 1);
                }
                prevDataBit = 1;
                return;
            }
            for (let b = 7; b >= 0; b--) {
                const d = (val >> b) & 1;
                const c = (prevDataBit === 0 && d === 0) ? 1 : 0;
                emitBit(c);
                emitBit(d);
                prevDataBit = d;
            }
        };

        for (let i = 0; i < 60; i++) emitMfmByte(0x4E);

        // Interleave matching Bosman 8 HxC pack: physical order +0, +2, +4, +1, +3
        const sectorOrder = [0, 2, 4, 1, 3];
        for (const sIdx of sectorOrder) {
            const sectorId = sectorIdStart + sIdx;
            const secData = trackImgBytes.slice(
                sIdx * BOSMAN_CONSTANTS.SECTOR_SIZE,
                (sIdx + 1) * BOSMAN_CONSTANTS.SECTOR_SIZE
            );

            for (let i = 0; i < 12; i++) emitMfmByte(0x00);

            const idamHeader = new Uint8Array([0xA1, 0xA1, 0xA1, 0xFE, trackNum, sideNum, sectorId, 3]);
            const idCrc = HfeFileBosman.crc16Ccitt(idamHeader);
            for (let i = 0; i < 3; i++) emitMfmByte(0xA1, true);
            for (let i = 3; i < idamHeader.length; i++) emitMfmByte(idamHeader[i]);
            emitMfmByte((idCrc >> 8) & 0xFF);
            emitMfmByte(idCrc & 0xFF);

            for (let i = 0; i < 22; i++) emitMfmByte(0x4E);
            for (let i = 0; i < 12; i++) emitMfmByte(0x00);

            const damData = new Uint8Array(4 + BOSMAN_CONSTANTS.SECTOR_SIZE);
            damData[0] = 0xA1;
            damData[1] = 0xA1;
            damData[2] = 0xA1;
            damData[3] = 0xFB;
            damData.set(secData, 4);
            const dataCrc = HfeFileBosman.crc16Ccitt(damData);

            for (let i = 0; i < 3; i++) emitMfmByte(0xA1, true);
            emitMfmByte(0xFB);
            for (let i = 0; i < secData.length; i++) emitMfmByte(secData[i]);
            emitMfmByte((dataCrc >> 8) & 0xFF);
            emitMfmByte(dataCrc & 0xFF);

            for (let i = 0; i < 80; i++) emitMfmByte(0x4E);
        }

        while (bitPos < mfmSideBytesLen * 8) {
            emitMfmByte(0x4E);
        }

        return mfmBytes;
    }

    static generateHfeFromImg(imgBytes) {
        if (!imgBytes) return null;
        const format = StaticMethodsBosman.getFormatBySize(imgBytes.length);
        if (!format) return null;

        const blocksPerTrack = 49; // ceil(25008 / 512)
        const trackLenBytes = 25008;
        const totalSize = 512 + 512 + (format.tracks * blocksPerTrack * 512);
        const hfe = new Uint8Array(totalSize);
        hfe.fill(0xFF);

        // HFE v1 Header (512 bytes)
        const encoder = new TextEncoder();
        hfe.set(encoder.encode("HXCPICFE"), 0);
        hfe[8] = 0;                             // formatrevision
        hfe[9] = format.tracks;                 // number_of_track (40 or 80)
        hfe[10] = format.sides;                 // number_of_side (1 or 2)
        hfe[11] = 0;                            // track_encoding = ISOIBM_MFM_ENCODING
        hfe[12] = 250 & 0xFF;                   // bitrate = 250 kbps (LSB)
        hfe[13] = (250 >> 8) & 0xFF;            // bitrate (MSB)
        hfe[14] = 300 & 0xFF;                   // floppyRPM = 300 RPM (LSB)
        hfe[15] = (300 >> 8) & 0xFF;            // floppyRPM (MSB)
        hfe[16] = 7;                            // floppyinterfacemode = GENERIC_SHUGART_DD_FLOPPYMODE
        hfe[17] = 1;                            // dnu
        hfe[18] = 1;                            // track_list_offset = 1 (byte 512)
        hfe[19] = 0;
        hfe[20] = 0xFF;                         // write_allowed
        hfe[21] = 0xFF;                         // single_step

        const trackBytesPerSide = format.sectorsPerTrack * format.sectorSize; // 5120

        for (let t = 0; t < format.tracks; t++) {
            const trackBlockOffset = 2 + (t * blocksPerTrack);
            const lutEntry = 512 + (t * 4);
            hfe[lutEntry] = trackBlockOffset & 0xFF;
            hfe[lutEntry + 1] = (trackBlockOffset >> 8) & 0xFF;
            hfe[lutEntry + 2] = trackLenBytes & 0xFF;
            hfe[lutEntry + 3] = (trackLenBytes >> 8) & 0xFF;

            const trackOutOffset = trackBlockOffset * 512;
            const trackOutRegion = hfe.subarray(trackOutOffset, trackOutOffset + blocksPerTrack * 512);
            trackOutRegion.fill(0x00);

            for (let side = 0; side < format.sides; side++) {
                const imgStart = (t * format.sides + side) * trackBytesPerSide;
                const trackImg = imgBytes.slice(imgStart, imgStart + trackBytesPerSide);
                const sideMfm = HfeFileBosman.encodeMfmTrack(t, side, trackImg, format.sectorIdStart);

                for (let chunkIdx = 0; chunkIdx < blocksPerTrack; chunkIdx++) {
                    const srcStart = chunkIdx * 256;
                    const dstStart = chunkIdx * 512 + (side * 256);
                    if (srcStart < sideMfm.length) {
                        const slice = sideMfm.subarray(srcStart, Math.min(srcStart + 256, sideMfm.length));
                        trackOutRegion.set(slice, dstStart);
                    }
                }
            }
        }

        return hfe;
    }
}

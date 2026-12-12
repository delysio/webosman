class DskFileBosman {
    static getBytesFromDsk(buffer) {
        const bytes = new Uint8Array(buffer);
        if (bytes.length < 0x100) return null;

        const decoder = new TextDecoder('ascii');
        const id = decoder.decode(bytes.slice(0, 21));
        const isStandard = id === "MV - CPCEMU Disk-File";
        const isExtended = id === "EXTENDED CPC DSK File";
        if (!isStandard && !isExtended) {
            return null;
        }

        const trackCount = bytes[0x30];
        const headCount = bytes[0x31];
        const stdTrackSize = bytes[0x32] | (bytes[0x33] << 8);

        const format = StaticMethodsBosman.getFormatByGeometry(trackCount, headCount)
            || BOSMAN_FORMATS['200'];

        let pointer = 0x0100;
        const tracks = [];

        for (let i = 0; i < trackCount * headCount; i++) {
            if (isExtended && bytes[0x34 + i] === 0) {
                continue;
            }
            if (pointer + 0x100 > bytes.length) break;

            const trackHeader = bytes.slice(pointer, pointer + 256);
            const trackNumber = trackHeader[0x10];
            const headNumber = trackHeader[0x11];
            const sectorSizeParam = trackHeader[0x14];
            const sectorCount = trackHeader[0x15];

            const sectors = [];
            let sectorPointer = pointer + 0x100;
            const defaultDataLength = 0x80 << sectorSizeParam;

            for (let j = 0; j < sectorCount; j++) {
                const infoOffset = 0x18 + (j * 8);
                const sectorId = trackHeader[infoOffset + 2];
                const extDataLength = trackHeader[infoOffset + 6] | (trackHeader[infoOffset + 7] << 8);
                const dataLength = (isExtended && extDataLength > 0) ? extDataLength : defaultDataLength;

                const sectorData = bytes.slice(sectorPointer, sectorPointer + dataLength);
                sectors.push({
                    id: sectorId,
                    data: sectorData
                });
                sectorPointer += dataLength;
            }

            tracks.push({
                trackNumber,
                headNumber,
                sectors
            });

            if (isExtended) {
                pointer += bytes[0x34 + i] * 256;
            } else {
                pointer += stdTrackSize > 0 ? stdTrackSize : (sectorPointer - pointer);
            }
        }

        const imgBytes = new Uint8Array(format.diskSize);
        imgBytes.fill(0xE5);
        const trackBytes = format.sectorsPerTrack * format.sectorSize;

        for (const track of tracks) {
            if (track.trackNumber >= format.tracks || track.headNumber >= format.sides) {
                continue;
            }
            let imgPointer = (track.trackNumber * format.sides + track.headNumber) * trackBytes;
            track.sectors.sort((a, b) => a.id - b.id);

            for (const sector of track.sectors) {
                if (imgPointer + sector.data.length <= imgBytes.length) {
                    imgBytes.set(sector.data, imgPointer);
                }
                imgPointer += sector.data.length;
            }
        }

        return imgBytes;
    }

    static generateDskFromImg(imgBytes) {
        if (!imgBytes) return null;
        const format = StaticMethodsBosman.getFormatBySize(imgBytes.length);
        if (!format) return null;

        const trackSize = 0x1500; // 256 header + 5 * 1024 = 5376 bytes
        const totalLogicalTracks = format.tracks * format.sides;
        const dskBytes = new Uint8Array(0x100 + totalLogicalTracks * trackSize);
        dskBytes.fill(0);

        const encoder = new TextEncoder();
        dskBytes.set(encoder.encode("MV - CPCEMU Disk-File\r\n"), 0);
        dskBytes.set(encoder.encode("Disk-Info\r\n"), 23);
        dskBytes.set(encoder.encode("Bosman 8 Disk"), 34);

        dskBytes[48] = format.tracks;
        dskBytes[49] = format.sides;
        dskBytes[50] = trackSize & 0xFF;
        dskBytes[51] = (trackSize >> 8) & 0xFF;

        const trackInfoStr = encoder.encode("Track-Info\r\n");
        const imgTrackBytes = format.sectorsPerTrack * format.sectorSize;

        let idx = 0;
        for (let t = 0; t < format.tracks; t++) {
            for (let side = 0; side < format.sides; side++) {
                const trackBase = 0x100 + (idx * trackSize);
                dskBytes.set(trackInfoStr, trackBase);

                dskBytes[trackBase + 0x10] = t;    // Track Number
                dskBytes[trackBase + 0x11] = side; // Head Number
                dskBytes[trackBase + 0x14] = 0x03; // Sector Length (3 = 1024)
                dskBytes[trackBase + 0x15] = format.sectorsPerTrack;
                dskBytes[trackBase + 0x16] = 0x4E; // Gap3 Length
                dskBytes[trackBase + 0x17] = 0xE5; // Filler Byte

                const infoOffset = trackBase + 0x18;
                for (let j = 0; j < format.sectorsPerTrack; j++) {
                    dskBytes[infoOffset + (j * 8)] = t;
                    dskBytes[infoOffset + (j * 8) + 1] = side;
                    dskBytes[infoOffset + (j * 8) + 2] = format.sectorIdStart + j;
                    dskBytes[infoOffset + (j * 8) + 3] = 0x03;
                }

                const imgOffset = idx * imgTrackBytes;
                dskBytes.set(imgBytes.slice(imgOffset, imgOffset + imgTrackBytes), trackBase + 0x100);
                idx++;
            }
        }

        return dskBytes;
    }
}

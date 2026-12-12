$(document).ready(function () {
    let currentDisk = null;
    let currentType = null; // 'IMG', 'HFE', or 'DSK'
    let currentFileName = null;
    let currentHfeReport = null;

    let previewFileIndex = -1;
    let previewMode = 'text';

    // Format bytes
    function formatBytes(bytes, decimals = 2) {
        if (!+bytes) return '0 B';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    // SweetAlert Toast config (Bosman 8 Gray & Black)
    const Toast = Swal.mixin({
        toast: true,
        position: 'bottom-end',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
        background: '#dcdfe2',
        color: '#111111'
    });

    function showErrorAlert(title, text) {
        Swal.fire({
            icon: 'error',
            title: title,
            text: text,
            confirmButtonColor: '#1c1c1c',
            background: '#dcdfe2',
            color: '#111111'
        });
    }

    function showModalById(id) {
        const el = document.getElementById(id);
        if (typeof bootstrap !== 'undefined' && bootstrap.Modal && el) {
            bootstrap.Modal.getOrCreateInstance(el).show();
        }
    }

    function getExportBaseName() {
        if (!currentFileName || currentFileName === 'Nowy') {
            return 'bosman_disk';
        }
        return currentFileName.replace(/\.(img|hfe|dsk)$/i, '');
    }

    function updateUserFilterOptions() {
        const sel = $('#select-filter-user');
        const prev = sel.val() || 'all';
        sel.empty();
        sel.append('<option value="all">Wszyscy (U0–U15)</option>');
        if (!currentDisk) {
            sel.val('all').prop('disabled', true);
            return;
        }
        const owners = [...new Set(currentDisk.files.map(f => f.owner))].sort((a, b) => a - b);
        for (const u of owners) {
            sel.append(`<option value="${u}">U${u}</option>`);
        }
        const nextVal = (prev !== 'all' && owners.includes(parseInt(prev))) ? prev : 'all';
        sel.val(nextVal).prop('disabled', false);
    }

    // Update UI based on current disk
    function updateUI() {
        if (!currentDisk) {
            $('#info-type').text('-');
            $('#info-used').text('0 B');
            $('#info-free').text(`${BOSMAN_CONSTANTS.TOTAL_SPACE} B`);
            $('#info-entries').text(`0 / ${BOSMAN_CONSTANTS.MAX_DIR_ENTRIES}`);
            $('#progress-space').css('width', '0%').attr('aria-valuenow', 0);
            $('#current-file-name').hide().text('');

            $('#btn-add-files').prop('disabled', true);
            $('#btn-remove-files').prop('disabled', true);
            $('#btn-export-files').prop('disabled', true);
            $('#btn-export-zip').prop('disabled', true);
            $('#btn-save').prop('disabled', true);
            $('#btn-save-hfe').prop('disabled', true);
            $('#btn-save-dsk').prop('disabled', true);
            $('#btn-disk-map').prop('disabled', true);
            $('#btn-validate').prop('disabled', true);
            $('#check-all').prop('disabled', true);

            updateUserFilterOptions();
            renderFiles();
            return;
        }

        const fmtLabel = currentDisk.format ? ` (${currentDisk.format.key} KB)` : '';
        $('#info-type').text(`${currentType}${fmtLabel}`);
        $('#info-used').text(formatBytes(currentDisk.usedSpace));
        $('#info-entries').text(`${currentDisk.usedDirEntries} / ${currentDisk.MAX_DIR_ENTRIES}`);
        $('#current-file-name').text(currentFileName || '').toggle(Boolean(currentFileName));

        const free = currentDisk.freeSpace;
        $('#info-free').text(formatBytes(free));
        if (free < 0) {
            $('#info-free').removeClass('text-success').addClass('text-danger');
        } else {
            $('#info-free').removeClass('text-danger').addClass('text-success');
        }

        const percent = (currentDisk.usedSpace / currentDisk.TOTAL_SPACE) * 100;
        $('#progress-space').css('width', `${Math.min(percent, 100)}%`).attr('aria-valuenow', percent);

        if (percent > 90) {
            $('#progress-space').removeClass('bg-primary').addClass('bg-danger');
        } else {
            $('#progress-space').removeClass('bg-danger').addClass('bg-primary');
        }

        $('#btn-add-files').prop('disabled', false);
        $('#btn-remove-files').prop('disabled', false);
        $('#btn-export-files').prop('disabled', false);
        $('#btn-export-zip').prop('disabled', false);
        $('#btn-save').prop('disabled', false);
        $('#btn-save-hfe').prop('disabled', false);
        $('#btn-save-dsk').prop('disabled', false);
        $('#btn-disk-map').prop('disabled', false);
        $('#btn-validate').prop('disabled', false);
        $('#check-all').prop('disabled', false);

        updateUserFilterOptions();
        renderFiles();
    }

    function renderAttrBadges(file, index) {
        const defs = [
            { key: 'ro', label: 'R/O', active: file.attrs && file.attrs.ro },
            { key: 'sys', label: 'SYS', active: file.attrs && file.attrs.sys },
            { key: 'arc', label: 'ARC', active: file.attrs && file.attrs.arc }
        ];
        const parts = [
            `<span class="badge ${file.owner > 0 ? 'bg-dark text-light' : 'bg-secondary'} user-badge me-1" role="button" data-index="${index}" title="Zmień obszar CP/M (U0–U15)" style="cursor:pointer;">U${file.owner}</span>`
        ];
        for (const d of defs) {
            const cls = d.active ? 'bg-dark text-light' : 'bg-light text-muted border';
            parts.push(
                `<span class="badge ${cls} attr-toggle me-1" role="button" data-index="${index}" data-attr="${d.key}" style="cursor:pointer;">${d.label}</span>`
            );
        }
        return parts.join('');
    }

    function renderFiles() {
        const tbody = $('#file-list-body');
        tbody.empty();
        $('#check-all').prop('checked', false).prop('indeterminate', false);

        const filterVal = $('#select-filter-user').val() || 'all';
        const visibleItems = currentDisk
            ? currentDisk.files
                .map((file, index) => ({ file, index }))
                .filter(item => filterVal === 'all' || item.file.owner === parseInt(filterVal))
            : [];

        if (!currentDisk || visibleItems.length === 0) {
            $('#file-count-badge').text('0 plików');
            tbody.append(`
                <tr id="empty-state">
                    <td colspan="6" class="text-center text-muted py-3 empty-row">
                        <i class="bi bi-hdd-network display-4 d-block mb-3 opacity-50"></i>
                        Brak plików na obrazie dysku.
                    </td>
                </tr>
            `);
            return;
        }

        $('#file-count-badge').text(`${visibleItems.length} plik(ów)`);

        visibleItems.forEach(({ file, index }) => {
            const tr = $('<tr>').data('index', index);
            tr.append(`
                <td class="text-center align-middle" style="width: 40px;" onclick="event.stopPropagation()">
                    <input class="form-check-input file-checkbox" type="checkbox" value="${index}">
                </td>
            `);
            tr.append(`<td><i class="bi bi-file-earmark me-2 text-primary"></i>${file.filename}</td>`);
            tr.append(`<td>${file.extension}</td>`);
            tr.append(`<td onclick="event.stopPropagation()">${renderAttrBadges(file, index)}</td>`);
            tr.append(`<td class="text-end">${file.byteCount}</td>`);
            tr.append(`
                <td class="text-end pe-3 text-nowrap" onclick="event.stopPropagation()">
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2 me-1 btn-preview" data-index="${index}" title="Podgląd pliku">
                        <i class="bi bi-eye"></i>
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-primary py-0 px-2 btn-rename" data-index="${index}" title="Zmień nazwę">
                        <i class="bi bi-pencil"></i>
                    </button>
                </td>
            `);

            tr.on('click', function () {
                const cb = $(this).find('.file-checkbox');
                cb.prop('checked', !cb.prop('checked'));
                checkCheckAllState();
            });

            tbody.append(tr);
        });

        $('.file-checkbox').on('change', function (e) {
            e.stopPropagation();
            checkCheckAllState();
        });

        $('.attr-toggle').on('click', function (e) {
            e.stopPropagation();
            const idx = parseInt($(this).data('index'));
            const attr = $(this).data('attr');
            if (currentDisk) {
                currentDisk.toggleAttr(idx, attr);
                renderFiles();
            }
        });

        $('.user-badge').on('click', function (e) {
            e.stopPropagation();
            if (!currentDisk) return;
            const idx = parseInt($(this).data('index'));
            const file = currentDisk.files[idx];
            if (!file) return;
            Swal.fire({
                title: `Obszar użytkownika dla ${file.bosmanFileName.toString()}`,
                input: 'number',
                inputValue: file.owner,
                inputAttributes: { min: 0, max: 15, step: 1 },
                showCancelButton: true,
                confirmButtonColor: '#1c1c1c',
                cancelButtonColor: '#5c636a',
                confirmButtonText: 'Zapisz',
                cancelButtonText: 'Anuluj',
                background: '#dcdfe2',
                color: '#111111'
            }).then((result) => {
                if (result.isConfirmed) {
                    try {
                        currentDisk.setFileOwner(idx, parseInt(result.value));
                        Toast.fire({ icon: 'success', title: 'Zmieniono obszar użytkownika' });
                    } catch (err) {
                        showErrorAlert('Błąd zmiany użytkownika', err.message);
                    }
                }
            });
        });

        $('.btn-preview').on('click', function (e) {
            e.stopPropagation();
            const idx = parseInt($(this).data('index'));
            openFilePreview(idx);
        });

        $('.btn-rename').on('click', function (e) {
            e.stopPropagation();
            if (!currentDisk) return;
            const idx = parseInt($(this).data('index'));
            const file = currentDisk.files[idx];
            if (!file) return;
            Swal.fire({
                title: 'Zmiana nazwy pliku (8.3)',
                input: 'text',
                inputValue: file.bosmanFileName.toString(),
                showCancelButton: true,
                confirmButtonColor: '#1c1c1c',
                cancelButtonColor: '#5c636a',
                confirmButtonText: 'Zmień',
                cancelButtonText: 'Anuluj',
                background: '#dcdfe2',
                color: '#111111'
            }).then((result) => {
                if (result.isConfirmed) {
                    try {
                        currentDisk.renameFile(idx, result.value);
                        Toast.fire({ icon: 'success', title: 'Zmieniono nazwę pliku' });
                    } catch (err) {
                        showErrorAlert('Błąd zmiany nazwy', err.message);
                    }
                }
            });
        });
    }

    function renderPreviewContent() {
        if (!currentDisk || previewFileIndex < 0 || previewFileIndex >= currentDisk.files.length) return;
        const file = currentDisk.files[previewFileIndex];
        const blocks = currentDisk.getFileBlocks(previewFileIndex);
        $('#preview-title').text(`Podgląd: U${file.owner}:${file.bosmanFileName.toString()}`);
        $('#preview-meta').text(
            `Rekordy: ${file.chunkCount} × 128 B | Bloki (${blocks.length}): ${blocks.join(', ') || 'brak'} | Rozmiar na dysku: ${file.byteCount} B`
        );

        if (previewMode === 'text') {
            $('#btn-preview-mode-text').removeClass('btn-outline-primary').addClass('btn-primary');
            $('#btn-preview-mode-hex').removeClass('btn-primary').addClass('btn-outline-primary');
            $('#preview-text-options').show();
            const stripHighBit = Boolean($('#chk-preview-bit7').prop('checked'));
            const bosmanPolish = Boolean($('#chk-preview-polish').prop('checked'));
            $('#preview-content').text(BosmanFileViewer.decodeText(file.fileData, { stripEof: true, stripHighBit, bosmanPolish }));
        } else {
            $('#btn-preview-mode-hex').removeClass('btn-outline-primary').addClass('btn-primary');
            $('#btn-preview-mode-text').removeClass('btn-primary').addClass('btn-outline-primary');
            $('#preview-text-options').hide();
            $('#preview-content').text(BosmanFileViewer.formatHexDump(file.fileData));
        }
    }

    function openFilePreview(idx) {
        if (!currentDisk || idx < 0 || idx >= currentDisk.files.length) return;
        previewFileIndex = idx;
        const file = currentDisk.files[idx];
        previewMode = BosmanFileViewer.isTextFile(file) ? 'text' : 'hex';
        renderPreviewContent();
        showModalById('modal-preview');
    }

    $('#btn-preview-mode-text').on('click', () => {
        previewMode = 'text';
        renderPreviewContent();
    });

    $('#btn-preview-mode-hex').on('click', () => {
        previewMode = 'hex';
        renderPreviewContent();
    });

    $('#chk-preview-bit7, #chk-preview-polish').on('change', () => {
        renderPreviewContent();
    });

    function renderDiskMap(highlightIndex = -1) {
        if (!currentDisk) return;
        const map = currentDisk.getBlockAllocationMap();
        const fmt = currentDisk.format;
        const usedCount = map.blocks.filter(b => b.status === 'used' || b.status === 'conflict').length;
        const freeCount = map.blocks.filter(b => b.status === 'free').length;

        $('#disk-map-subtitle').text(
            `Format ${fmt.label} · Bloki: ${map.totalBlocks} × ${map.blockSize} B (katalog: 0–${map.dirBlocks - 1}, zajęte: ${usedCount}, wolne: ${freeCount})` +
            (map.isProjected ? ' · Układ po zapisie' : ' · Fizyczna alokacja z obrazu')
        );

        const sel = $('#select-map-highlight');
        sel.empty();
        sel.append('<option value="-1">Podświetl plik: (brak)</option>');
        currentDisk.files.forEach((f, idx) => {
            sel.append(`<option value="${idx}">U${f.owner}:${f.bosmanFileName.toString()}</option>`);
        });
        sel.val(String(highlightIndex));

        const grid = $('#disk-map-grid');
        grid.empty();

        const statusClassMap = {
            dir: 'block-dir',
            used: 'block-used',
            free: 'block-free',
            conflict: 'block-conflict'
        };

        map.blocks.forEach((cell) => {
            const isHighlighted = highlightIndex >= 0 && cell.files.some(f => f.index === highlightIndex);
            const cls = `block-cell ${statusClassMap[cell.status]}${isHighlighted ? ' block-highlight' : ''}`;
            const byteAddr = cell.block * map.blockSize;
            const sectorIndex = Math.floor(byteAddr / fmt.sectorSize);
            const logicalTrack = Math.floor(sectorIndex / fmt.sectorsPerTrack);
            const cylinder = Math.floor(logicalTrack / fmt.sides);
            const side = logicalTrack % fmt.sides;
            const sectorId = fmt.sectorIdStart + (sectorIndex % fmt.sectorsPerTrack);
            const ownersText = cell.files.length > 0
                ? cell.files.map(f => `U${f.owner}:${f.name}`).join(', ')
                : (cell.status === 'dir' ? 'Katalog CP/M' : 'Wolny');

            const titleText = `Blok #${cell.block} (offset 0x${byteAddr.toString(16).toUpperCase()}, T${cylinder}/S${side}/R${sectorId}): ${ownersText}`;
            const div = $(`<div class="${cls}" title="${titleText}">${cell.block}</div>`);
            div.on('click', () => {
                $('#disk-map-details').text(titleText);
            });
            grid.append(div);
        });

        $('#disk-map-details').text('Najedź lub kliknij blok na mapie, aby zobaczyć szczegóły alokacji.');
    }

    $('#btn-disk-map').on('click', () => {
        if (!currentDisk) return;
        renderDiskMap(-1);
        showModalById('modal-disk-map');
    });

    $('#select-map-highlight').on('change', function () {
        const idx = parseInt($(this).val());
        renderDiskMap(Number.isNaN(idx) ? -1 : idx);
    });

    $('#btn-validate').on('click', () => {
        if (!currentDisk) return;
        const report = BosmanValidator.validateDisk(currentDisk, currentHfeReport);
        const body = $('#validator-body');
        body.empty();

        const badgeClass = report.valid ? 'alert-success' : 'alert-danger';
        const statusTitle = report.valid
            ? (report.warnings.length > 0 ? 'Obraz poprawny (z ostrzeżeniami)' : 'Obraz w pełni poprawny')
            : `Wykryto błędy spójności (${report.errors.length})`;

        const statsHtml = report.stats ? `
            <div class="row g-2 mb-3 small">
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Format: <strong>${report.stats.format}</strong></div></div>
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Wpisy: <strong>${report.stats.activeEntries} / ${report.stats.maxDirEntries}</strong></div></div>
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Pliki: <strong>${report.stats.filesCount}</strong></div></div>
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Zajęte bloki: <strong>${report.stats.usedBlocks}</strong></div></div>
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Wolne bloki: <strong>${report.stats.freeBlocks}</strong></div></div>
                <div class="col-6 col-md-4"><div class="p-2 rounded bg-light border">Kolizje bloków: <strong>${report.stats.crossLinkedBlocks}</strong></div></div>
                ${report.stats.hfeSectors ? `<div class="col-12"><div class="p-2 rounded bg-light border">Sektory HFE (CRC OK): <strong>${report.stats.hfeSectors}</strong></div></div>` : ''}
            </div>
        ` : '';

        const errorsHtml = report.errors.length > 0
            ? `<h6 class="fw-bold text-danger">Błędy (${report.errors.length})</h6><ul class="small text-danger mb-3">${report.errors.map(e => `<li>${e}</li>`).join('')}</ul>`
            : '';

        const warningsHtml = report.warnings.length > 0
            ? `<h6 class="fw-bold text-dark">Ostrzeżenia (${report.warnings.length})</h6><ul class="small text-muted mb-0">${report.warnings.map(w => `<li>${w}</li>`).join('')}</ul>`
            : '<p class="small text-muted mb-0">Brak ostrzeżeń i błędów strukturalnych.</p>';

        body.append(`<div class="alert ${badgeClass} fw-semibold mb-3">${statusTitle}</div>`);
        body.append(statsHtml);
        body.append(errorsHtml);
        body.append(warningsHtml);
        showModalById('modal-validator');
    });

    function checkCheckAllState() {
        const total = $('.file-checkbox').length;
        const checked = $('.file-checkbox:checked').length;
        $('#check-all').prop('checked', total > 0 && total === checked);
        $('#check-all').prop('indeterminate', checked > 0 && checked < total);
    }

    $('#check-all').on('change', function () {
        const checked = $(this).prop('checked');
        $('.file-checkbox').prop('checked', checked);
    });

    $('#select-filter-user').on('change', function () {
        renderFiles();
    });

    function isDiskImageFile(filename) {
        const lower = filename.toLowerCase();
        return lower.endsWith('.img') || lower.endsWith('.hfe') || lower.endsWith('.dsk');
    }

    // File loading handler
    function openDiskFile(file) {
        if (!file) return;

        const ext = file.name.split('.').pop().toLowerCase();
        if (ext !== 'img' && ext !== 'hfe' && ext !== 'dsk') {
            showErrorAlert('Błąd', 'Obsługiwane są tylko pliki .img, .hfe i .dsk');
            return;
        }

        const reader = new FileReader();
        reader.onload = function (e) {
            const buffer = e.target.result;
            try {
                let imgBytes = null;
                let hfeReport = null;
                if (ext === 'hfe') {
                    hfeReport = HfeFileBosman.inspectHfe(buffer);
                    imgBytes = HfeFileBosman.getBytesFromHfe(buffer);
                    if (!imgBytes) throw new Error("Nieprawidłowy plik HFE");
                } else if (ext === 'dsk') {
                    imgBytes = DskFileBosman.getBytesFromDsk(buffer);
                    if (!imgBytes) throw new Error("Nieprawidłowy plik DSK");
                } else {
                    imgBytes = new Uint8Array(buffer);
                }

                currentDisk = new BosmanDisk(imgBytes);
                currentDisk.onSpaceChanged(updateUI);
                currentType = ext.toUpperCase();
                currentFileName = file.name;
                currentHfeReport = hfeReport;

                Toast.fire({ icon: 'success', title: 'Pomyślnie wczytano obraz' });
                updateUI();
            } catch (err) {
                showErrorAlert('Błąd wczytywania', err.message);
            }
        };
        reader.readAsArrayBuffer(file);
    }

    // Event Handlers
    $('#btn-new').on('click', () => {
        const formatKey = $('#select-new-format').val() || '200';
        currentDisk = new BosmanDisk(formatKey);
        currentDisk.onSpaceChanged(updateUI);
        currentType = 'IMG';
        currentFileName = 'Nowy';
        currentHfeReport = null;
        Toast.fire({ icon: 'success', title: `Utworzono nowy pusty obraz (${currentDisk.format.key} KB)` });
        updateUI();
    });

    $('#btn-open').on('click', () => {
        $('#input-open-disk').val('').click();
    });

    $('#input-open-disk').on('change', function (e) {
        if (e.target.files.length > 0) {
            openDiskFile(e.target.files[0]);
        }
    });

    $('#btn-add-files').on('click', () => {
        $('#input-add-files').val('').click();
    });

    function addRegularFiles(files) {
        const owner = parseInt($('#select-add-user').val() || '0');
        let processed = 0;
        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = function (evt) {
                const bytes = new Uint8Array(evt.target.result);
                try {
                    currentDisk.addFile(file.name, bytes, null, owner);
                } catch (err) {
                    Toast.fire({ icon: 'error', title: err.message });
                }
                processed++;
                if (processed === files.length) {
                    updateUI();
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    $('#input-add-files').on('change', function (e) {
        if (!currentDisk) return;
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        addRegularFiles(files);
    });

    function getSelectedIndices() {
        return $('.file-checkbox:checked').map(function () {
            return parseInt($(this).val());
        }).get();
    }

    $('#btn-remove-files').on('click', () => {
        if (!currentDisk) return;
        const checked = getSelectedIndices();

        if (checked.length === 0) {
            Toast.fire({ icon: 'warning', title: 'Nie wybrano plików do usunięcia' });
            return;
        }

        Swal.fire({
            title: 'Jesteś pewien?',
            text: `Czy na pewno chcesz usunąć ${checked.length} plik(ów)?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#b02a37',
            cancelButtonColor: '#5c636a',
            confirmButtonText: 'Tak, usuń!',
            cancelButtonText: 'Anuluj',
            background: '#dcdfe2',
            color: '#111111'
        }).then((result) => {
            if (result.isConfirmed) {
                currentDisk.removeItems(checked);
                Toast.fire({ icon: 'success', title: 'Usunięto pliki' });
            }
        });
    });

    $('#btn-export-files').on('click', () => {
        if (!currentDisk) return;
        const checked = getSelectedIndices();

        if (checked.length === 0) {
            Toast.fire({ icon: 'warning', title: 'Nie wybrano plików do eksportu' });
            return;
        }

        checked.forEach(idx => {
            const file = currentDisk.files[idx];
            const exportData = file.getExportBytes();

            const blob = new Blob([exportData], { type: "application/octet-stream" });
            saveAs(blob, file.bosmanFileName.toString());
        });

        Toast.fire({ icon: 'success', title: `Wyeksportowano ${checked.length} plik(ów)` });
    });

    $('#btn-export-zip').on('click', () => {
        if (!currentDisk) return;
        const checked = getSelectedIndices();
        const indices = checked.length > 0 ? checked : currentDisk.files.map((_, idx) => idx);

        if (indices.length === 0) {
            Toast.fire({ icon: 'warning', title: 'Brak plików do spakowania w ZIP' });
            return;
        }

        const zipBytes = ZipArchive.exportDiskFiles(currentDisk, indices);
        const blob = new Blob([zipBytes], { type: "application/zip" });
        saveAs(blob, `${getExportBaseName()}.zip`);
        Toast.fire({ icon: 'success', title: `Spakowano ${indices.length} plik(ów) do ZIP` });
    });

    $('#btn-save').on('click', () => {
        if (!currentDisk) return;
        try {
            const bytes = currentDisk.getBytes();
            const blob = new Blob([bytes], { type: "application/octet-stream" });
            saveAs(blob, `${getExportBaseName()}.img`);
        } catch (err) {
            showErrorAlert('Błąd zapisu', err.message);
        }
    });

    $('#btn-save-hfe').on('click', () => {
        if (!currentDisk) return;
        try {
            const imgBytes = currentDisk.getBytes();
            const hfeBytes = HfeFileBosman.generateHfeFromImg(imgBytes);
            if (!hfeBytes) {
                showErrorAlert('Błąd', 'Błąd konwersji do formatu HFE.');
                return;
            }
            const blob = new Blob([hfeBytes], { type: "application/octet-stream" });
            saveAs(blob, `${getExportBaseName()}.hfe`);
        } catch (err) {
            showErrorAlert('Błąd zapisu HFE', err.message);
        }
    });

    $('#btn-save-dsk').on('click', () => {
        if (!currentDisk) return;
        try {
            const imgBytes = currentDisk.getBytes();
            const dskBytes = DskFileBosman.generateDskFromImg(imgBytes);
            if (!dskBytes) {
                showErrorAlert('Błąd', 'Błąd konwersji do formatu DSK.');
                return;
            }
            const blob = new Blob([dskBytes], { type: "application/octet-stream" });
            saveAs(blob, `${getExportBaseName()}.dsk`);
        } catch (err) {
            showErrorAlert('Błąd zapisu DSK', err.message);
        }
    });

    // Drag and Drop support
    const dropzone = $('#dropzone');
    const overlay = $('.dropzone-overlay');

    $(document).on('dragover', function (e) {
        e.preventDefault();
        e.stopPropagation();
    });

    $(document).on('dragenter', function (e) {
        e.preventDefault();
        e.stopPropagation();
    });

    dropzone.on('dragover', function (e) {
        e.preventDefault();
        e.stopPropagation();
        overlay.removeClass('d-none');
        dropzone.addClass('dragover');
    });

    dropzone.on('dragleave', function (e) {
        e.preventDefault();
        e.stopPropagation();
        overlay.addClass('d-none');
        dropzone.removeClass('dragover');
    });

    dropzone.on('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        overlay.addClass('d-none');
        dropzone.removeClass('dragover');

        const files = e.originalEvent.dataTransfer.files;
        if (files.length === 0) return;

        if (files.length === 1 && isDiskImageFile(files[0].name)) {
            openDiskFile(files[0]);
        } else if (currentDisk) {
            addRegularFiles(Array.from(files));
        } else {
            Swal.fire({
                icon: 'info',
                title: 'Wymagany otwarty obraz',
                text: 'Otwórz lub utwórz najpierw obraz, by dodawać do niego pliki.',
                confirmButtonColor: '#1c1c1c',
                background: '#dcdfe2',
                color: '#111111'
            });
        }
    });

    updateUI();
});

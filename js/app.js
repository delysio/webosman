$(document).ready(function () {
    let currentDisk = null;
    let currentType = null; // 'IMG', 'HFE', or 'DSK'
    let currentFileName = null;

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

    function getExportBaseName() {
        if (!currentFileName || currentFileName === 'Nowy') {
            return 'bosman_disk';
        }
        return currentFileName.replace(/\.(img|hfe|dsk)$/i, '');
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
            $('#btn-save').prop('disabled', true);
            $('#btn-save-hfe').prop('disabled', true);
            $('#btn-save-dsk').prop('disabled', true);
            $('#check-all').prop('disabled', true);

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
        $('#btn-save').prop('disabled', false);
        $('#btn-save-hfe').prop('disabled', false);
        $('#btn-save-dsk').prop('disabled', false);
        $('#check-all').prop('disabled', false);

        renderFiles();
    }

    function renderAttrBadges(file, index) {
        const defs = [
            { key: 'ro', label: 'R/O', active: file.attrs && file.attrs.ro },
            { key: 'sys', label: 'SYS', active: file.attrs && file.attrs.sys },
            { key: 'arc', label: 'ARC', active: file.attrs && file.attrs.arc }
        ];
        const parts = [];
        if (file.owner > 0) {
            parts.push(`<span class="badge bg-secondary me-1" title="Użytkownik CP/M ${file.owner}">U${file.owner}</span>`);
        }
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

        if (!currentDisk || currentDisk.files.length === 0) {
            $('#file-count-badge').text('0 plików');
            tbody.append(`
                <tr id="empty-state">
                    <td colspan="5" class="text-center text-muted py-3 empty-row">
                        <i class="bi bi-hdd-network display-4 d-block mb-3 opacity-50"></i>
                        Brak plików na obrazie dysku.
                    </td>
                </tr>
            `);
            return;
        }

        $('#file-count-badge').text(`${currentDisk.files.length} plik(ów)`);

        currentDisk.files.forEach((file, index) => {
            const tr = $('<tr>').data('index', index);
            tr.append(`
                <td class="text-center align-middle" style="width: 40px;" onclick="event.stopPropagation()">
                    <input class="form-check-input file-checkbox" type="checkbox" value="${index}">
                </td>
            `);
            tr.append(`<td><i class="bi bi-file-earmark me-2 text-primary"></i>${file.filename}</td>`);
            tr.append(`<td>${file.extension}</td>`);
            tr.append(`<td onclick="event.stopPropagation()">${renderAttrBadges(file, index)}</td>`);
            tr.append(`<td class="text-end pe-4">${file.byteCount}</td>`);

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
    }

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
                if (ext === 'hfe') {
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
        let processed = 0;
        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = function (evt) {
                const bytes = new Uint8Array(evt.target.result);
                try {
                    currentDisk.addFile(file.name, bytes);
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

    $('#btn-remove-files').on('click', () => {
        if (!currentDisk) return;
        const checked = $('.file-checkbox:checked').map(function () {
            return parseInt($(this).val());
        }).get();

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
        const checked = $('.file-checkbox:checked').map(function () {
            return parseInt($(this).val());
        }).get();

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

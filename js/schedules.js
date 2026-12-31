const KANTIN_LOKASI_MAP = {
    "BLOK A": ["ARAS BAWAH", "RONDA BLOK"],
    "BLOK B": ["ARAS BAWAH", "RONDA BLOK"],
    "BLOK C": ["ARAS BAWAH", "TINGKAT 1", "TINGKAT 2", "TINGKAT 3"],
    "BLOK D": ["ARAS BAWAH", "RONDA BLOK"],
    "MAKMAL KOMPUTER & DEWAN TERBUKA": ["-"],
    "TEMPAT DUDUK SEKITAR MAKMAL SAINS & GELANGGANG PINGPONG": ["-"],
    "KANTIN": ["DALAM KANTIN", "LALUAN BESAR", "LALUAN KECIL"],
    "TANGGA BLOK": [
        "A (depan kedai buku)",
        "B (depan makmal sains BLOK B)",
        "C (hujung BLOK C)",
        "BC (tangki air)",
        "D (BLOK D)",
        "TANGGA KANTIN"
    ],
    "KOPERASI": ["-"]
};

const DAYS_ORDER = ["Isnin", "Selasa", "Rabu", "Khamis", "Jumaat"];

function updateKantinLokasiOptions() {
    const tempatSelect = document.getElementById("kantinTempat");
    const lokasiSelect = document.getElementById("kantinLokasi");
    if (!tempatSelect || !lokasiSelect) return;

    const tempat = tempatSelect.value;
    const options = KANTIN_LOKASI_MAP[tempat] || ["-"];
    lokasiSelect.innerHTML = options
        .map(loc => `<option value="${loc}">${loc}</option>`)
        .join("");
}

function getPagarDuty(row) {
    return String(row?.place ?? row?.duty ?? row?.tugas ?? "").trim();
}

function getKantinDuty(row) {
    return String(row?.duty ?? row?.syif ?? row?.shift ?? "").trim();
}

function getKantinPlace(row) {
    return String(row?.place ?? row?.tempat ?? "").trim();
}

function getKantinLocation(row) {
    return String(row?.location ?? row?.lokasi ?? "-").trim() || "-";
}

function getMajlisDuty(row) {
    return String(row?.duty ?? row?.role ?? row?.peranan ?? "").trim();
}

function isMeaningfulPagarRow(r) {
    if (!r || typeof r !== "object") return false;
    return Boolean(
        String(r.name ?? r.nama ?? "").trim() ||
        String(r.day ?? r.hari ?? "").trim() ||
        getPagarDuty(r)
    );
}

function isMeaningfulKantinRow(r) {
    if (!r || typeof r !== "object") return false;
    return Boolean(
        String(r.name ?? r.nama ?? "").trim() ||
        String(r.day ?? r.hari ?? "").trim() ||
        getKantinPlace(r) ||
        getKantinDuty(r)
    );
}

function isMeaningfulMajlisRow(r) {
    if (!r || typeof r !== "object") return false;
    return Boolean(
        String(r.title ?? r.tajuk ?? "").trim() ||
        String(r.date ?? r.tarikh ?? "").trim() ||
        String(r.location ?? r.lokasi ?? "").trim() ||
        String(r.name ?? r.nama ?? "").trim() ||
        getMajlisDuty(r)
    );
}

function populatePrefectDatalist() {
    const dl = document.getElementById("prefectNamesList");
    if (!dl) return;
    const names = [...new Set(
        (db.users || [])
            .filter(u => isStudentOrMt(u))
            .map(u => String(u.name || "").trim())
            .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "ms"));

    dl.innerHTML = names.map(n => `<option value="${n.replace(/"/g, "&quot;")}"></option>`).join("");
}

function renderSchedules() {
    populatePrefectDatalist();
    renderPagarTable();
    renderKantinTable();
    renderMajlisTable();
}

function renderPagarTable() {
    const tbody = document.getElementById("pagarTableBody");
    if (!tbody) return;

    const canEdit = canEditSchedules();
    const rows = (Array.isArray(db.pagar) ? db.pagar : []).filter(isMeaningfulPagarRow);

    tbody.innerHTML = rows.map((r, idx) => {
        const day = String(r.day || "").trim();
        const duty = getPagarDuty(r);
        const actionTd = canEdit
            ? `<td class="p-3 text-right">
                <button type="button" onclick="deleteScheduleRow('${SHEETS.PAGAR}', ${idx})"
                    class="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer">
                    Padam
                </button>
               </td>`
            : "";

        return `
            <tr>
                <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                <td class="p-3">${day}</td>
                <td class="p-3">${duty}</td>
                ${actionTd}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${canEdit ? 4 : 3}" class="p-4 text-center text-slate-400">Tiada rekod Jadual Pagi</td></tr>`;
}

function renderKantinTable() {
    const tbody = document.getElementById("kantinTableBody");
    if (!tbody) return;

    const canEdit = canEditSchedules();
    const rows = (Array.isArray(db.kantin) ? db.kantin : []).filter(isMeaningfulKantinRow);

    tbody.innerHTML = rows.map((r, idx) => {
        const day = String(r.day || "").trim();
        const duty = getKantinDuty(r);
        const place = getKantinPlace(r);
        const location = getKantinLocation(r);
        const actionTd = canEdit
            ? `<td class="p-3 text-right">
                <button type="button" onclick="deleteScheduleRow('${SHEETS.KANTIN}', ${idx})"
                    class="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer">
                    Padam
                </button>
               </td>`
            : "";

        return `
            <tr>
                <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                <td class="p-3">${day}</td>
                <td class="p-3">${duty || "-"}</td>
                <td class="p-3">${place}</td>
                <td class="p-3">${location}</td>
                ${actionTd}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${canEdit ? 6 : 5}" class="p-4 text-center text-slate-400">Tiada rekod Jadual Rehat</td></tr>`;
}

function renderMajlisTable() {
    const tbody = document.getElementById("majlisTableBody");
    if (!tbody) return;

    const canEdit = canEditSchedules();
    const rows = (Array.isArray(db.majlis) ? db.majlis : []).filter(isMeaningfulMajlisRow);

    tbody.innerHTML = rows.map((r, idx) => {
        const duty = getMajlisDuty(r);
        const actionTd = canEdit
            ? `<td class="p-3 text-right">
                <button type="button" onclick="deleteScheduleRow('${SHEETS.MAJLIS}', ${idx})"
                    class="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer">
                    Padam
                </button>
               </td>`
            : "";

        return `
            <tr>
                <td class="p-3 font-bold text-slate-900">${r.title || ""}</td>
                <td class="p-3">${r.date || ""}</td>
                <td class="p-3">${r.location || ""}</td>
                <td class="p-3">${r.name || ""}</td>
                <td class="p-3">${duty}</td>
                ${actionTd}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${canEdit ? 6 : 5}" class="p-4 text-center text-slate-400">Tiada rekod Jadual Majlis</td></tr>`;
}

async function addPagar(e) {
    e.preventDefault();
    if (!canEditSchedules()) return;

    const name = document.getElementById("pagarName").value.trim().slice(0, 150);
    const day = document.getElementById("pagarDay").value.trim();
    const place = document.getElementById("pagarTugas").value.trim();
    if (!name || !day || !place) return;

    try {
        await postSheet({
            sheet: SHEETS.PAGAR,
            action: "add",
            name,
            day,
            place
        }, { holdUntilModal: true });

        document.getElementById("pagarForm").reset();
        await refreshAllData();
        openModuleModal("Berjaya", "Rekod Jadual Pagi telah ditambah.");
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal menambah rekod Jadual Pagi.");
    }
}

async function addKantin(e) {
    e.preventDefault();
    if (!canEditSchedules()) return;

    const name = document.getElementById("kantinName").value.trim().slice(0, 150);
    const day = document.getElementById("kantinDay").value.trim();
    const duty = document.getElementById("kantinSyif").value.trim();
    const place = document.getElementById("kantinTempat").value.trim();
    const location = document.getElementById("kantinLokasi").value.trim() || "-";
    const time = duty === "Rehat 1" ? "09:40 - 10:00" : (duty === "Rehat 2" ? "10:20 - 10:40" : "-");

    if (!name || !day || !place) return;

    try {
        await postSheet({
            sheet: SHEETS.KANTIN,
            action: "add",
            name,
            day,
            time,
            duty,
            place,
            location
        }, { holdUntilModal: true });

        document.getElementById("kantinForm").reset();
        updateKantinLokasiOptions();
        await refreshAllData();
        openModuleModal("Berjaya", "Rekod Jadual Rehat telah ditambah.");
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal menambah rekod Jadual Rehat.");
    }
}

async function addMajlis(e) {
    e.preventDefault();
    if (!canEditSchedules()) return;

    const title = document.getElementById("majlisTitle").value.trim().slice(0, 150);
    const date = document.getElementById("majlisDate").value.trim();
    const location = document.getElementById("majlisLocation").value.trim().slice(0, 150);
    const name = document.getElementById("majlisName").value.trim().slice(0, 150);
    const duty = document.getElementById("majlisRole").value.trim().slice(0, 150);

    if (!title || !date || !location || !name || !duty) return;

    try {
        await postSheet({
            sheet: SHEETS.MAJLIS,
            action: "add",
            title,
            date,
            location,
            name,
            duty
        }, { holdUntilModal: true });

        document.getElementById("majlisForm").reset();
        await refreshAllData();
        openModuleModal("Berjaya", "Rekod Jadual Majlis telah ditambah.");
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal menambah rekod Jadual Majlis.");
    }
}

function buildScheduleMatchPayload(sheetName, row) {
    if (!row || typeof row !== "object") return null;

    if (sheetName === SHEETS.PAGAR) {
        return {
            name: String(row.name || "").trim(),
            day: String(row.day || "").trim(),
            place: getPagarDuty(row)
        };
    }

    if (sheetName === SHEETS.KANTIN) {
        return {
            name: String(row.name || "").trim(),
            day: String(row.day || "").trim(),
            duty: getKantinDuty(row),
            place: getKantinPlace(row)
        };
    }

    if (sheetName === SHEETS.MAJLIS) {
        return {
            title: String(row.title || "").trim(),
            date: String(row.date || "").trim(),
            location: String(row.location || "").trim(),
            name: String(row.name || "").trim(),
            duty: getMajlisDuty(row)
        };
    }

    return null;
}

async function deleteScheduleRow(sheetName, rowIndex) {
    if (!canEditSchedules()) return;

    const sourceList = sheetName === SHEETS.PAGAR
        ? (db.pagar || []).filter(isMeaningfulPagarRow)
        : (sheetName === SHEETS.KANTIN
            ? (db.kantin || []).filter(isMeaningfulKantinRow)
            : (db.majlis || []).filter(isMeaningfulMajlisRow));

    const targetRow = sourceList[rowIndex];
    const match = buildScheduleMatchPayload(sheetName, targetRow);

    try {
        await postSheet({
            sheet: sheetName,
            action: match ? "deleteRow" : "delete",
            match: match || undefined,
            index: rowIndex
        }, { holdUntilModal: true });

        await refreshAllData();
        openModuleModal("Dipadamkan", "Rekod telah dipadamkan.");
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal memadamkan rekod.");
    }
}

/* Pic 1 layout: TUGAS | ISNIN | SELASA | RABU | KHAMIS | JUMAAT */
function buildPagiPrintSheet(pagiRows, templateRows) {
    const header = ["TUGAS", "ISNIN", "SELASA", "RABU", "KHAMIS", "JUMAAT"];
    const defaultDuties = [
        "PENGACARA MAJLIS PERHIMPUNAN",
        "BENDERA",
        "BACAAN DOA",
        "BACAAN IKRAR",
        "LAUNGAN KASIH & ANTIBULI & TAHUN INI",
        "SIAR RAYA",
        "TANDAS PEREMPUAN & TANDAS LELAKI",
        "LORONG PEMERIKSAAN",
        "I LOVE SERAYA",
        "BUKIT",
        "RONDA",
        "BARISAN MURID",
        "MURID LEWAT",
        "PAGAR",
        "TUGAS-TUGAS KHAS"
    ];

    const grouped = {};
    defaultDuties.forEach(d => {
        grouped[d] = { Isnin: [], Selasa: [], Rabu: [], Khamis: [], Jumaat: [] };
    });

    if (Array.isArray(templateRows) && templateRows.length) {
        templateRows.forEach(r => {
            const label = String(r.TUGAS ?? r.tugas ?? r.A ?? "").trim();
            if (label && !grouped[label]) {
                grouped[label] = { Isnin: [], Selasa: [], Rabu: [], Khamis: [], Jumaat: [] };
            }
        });
    }

    (pagiRows || []).filter(isMeaningfulPagarRow).forEach(r => {
        const duty = getPagarDuty(r).toUpperCase();
        const dayKey = DAYS_ORDER.find(d => d.toLowerCase() === String(r.day || "").trim().toLowerCase());
        const name = String(r.name || "").trim();
        if (!duty || !dayKey || !name) return;

        let matchedDuty = Object.keys(grouped).find(k => k.toUpperCase() === duty);
        if (!matchedDuty) {
            matchedDuty = duty;
            grouped[matchedDuty] = { Isnin: [], Selasa: [], Rabu: [], Khamis: [], Jumaat: [] };
        }
        grouped[matchedDuty][dayKey].push(name);
    });

    const aoa = [header];
    Object.keys(grouped).forEach(duty => {
        const maxRows = Math.max(
            1,
            ...DAYS_ORDER.map(d => grouped[duty][d].length)
        );
        for (let i = 0; i < maxRows; i += 1) {
            const dutyCell = i === 0 ? duty : "";
            const dayCells = DAYS_ORDER.map(d => grouped[duty][d][i] || "");
            aoa.push([dutyCell, ...dayCells]);
        }
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [
        { wch: 42 },
        { wch: 22 },
        { wch: 22 },
        { wch: 22 },
        { wch: 22 },
        { wch: 22 }
    ];
    return ws;
}

/* Pic 2 layout: TEMPAT | (Sub-lokasi/Syif) | ISNIN | SELASA | RABU | KHAMIS | JUMAAT */
function buildRehatPrintSheet(kantinRows, templateRows) {
    const header = ["TEMPAT", "", "ISNIN", "SELASA", "RABU", "KHAMIS", "JUMAAT"];
    const structure = [
        { place: "BLOK A", loc: "ARAS BAWAH", rows: 1 },
        { place: "BLOK A", loc: "RONDA BLOK", rows: 1 },
        { place: "BLOK B", loc: "ARAS BAWAH", rows: 2 },
        { place: "BLOK B", loc: "RONDA BLOK", rows: 2 },
        { place: "BLOK C", loc: "ARAS BAWAH", rows: 1 },
        { place: "BLOK C", loc: "TINGKAT 1", rows: 1 },
        { place: "BLOK C", loc: "TINGKAT 2", rows: 1 },
        { place: "BLOK C", loc: "TINGKAT 3", rows: 1 },
        { place: "BLOK D", loc: "ARAS BAWAH", rows: 1 },
        { place: "BLOK D", loc: "RONDA BLOK", rows: 1 },
        { place: "MAKMAL KOMPUTER & DEWAN TERBUKA", loc: "", rows: 1 },
        { place: "TEMPAT DUDUK SEKITAR MAKMAL SAINS & GELANGGANG PINGPONG", loc: "", rows: 1 },
        { place: "KANTIN", loc: "DALAM KANTIN", rows: 4 },
        { place: "KANTIN", loc: "LALUAN BESAR", rows: 3 },
        { place: "KANTIN", loc: "LALUAN KECIL", rows: 3 },
        { place: "TANGGA BLOK", loc: "A (depan kedai buku)", rows: 1 },
        { place: "TANGGA BLOK", loc: "B (depan makmal sains BLOK B)", rows: 1 },
        { place: "TANGGA BLOK", loc: "C (hujung BLOK C)", rows: 2 },
        { place: "TANGGA BLOK", loc: "BC (tangki air)", rows: 2 },
        { place: "TANGGA BLOK", loc: "D (BLOK D)", rows: 1 },
        { place: "TANGGA BLOK", loc: "TANGGA KANTIN", rows: 1 },
        { place: "KOPERASI", loc: "", rows: 2 }
    ];

    const buckets = structure.map(item => ({
        ...item,
        days: { Isnin: [], Selasa: [], Rabu: [], Khamis: [], Jumaat: [] }
    }));

    (kantinRows || []).filter(isMeaningfulKantinRow).forEach(r => {
        const place = getKantinPlace(r).toUpperCase();
        const loc = getKantinLocation(r);
        const duty = getKantinDuty(r);
        const dayKey = DAYS_ORDER.find(d => d.toLowerCase() === String(r.day || "").trim().toLowerCase());
        const name = String(r.name || "").trim();
        if (!place || !dayKey || !name) return;

        const label = duty && duty !== "-" ? `${name} (${duty})` : name;
        let target = buckets.find(
            b => b.place.toUpperCase() === place &&
                 (!b.loc || b.loc.toLowerCase() === loc.toLowerCase() || loc === "-")
        );
        if (!target) {
            target = buckets.find(b => b.place.toUpperCase() === place);
        }
        if (target) {
            target.days[dayKey].push(label);
        }
    });

    const aoa = [header];
    let lastShownPlace = "";

    buckets.forEach(b => {
        const totalRows = Math.max(
            b.rows,
            ...DAYS_ORDER.map(d => b.days[d].length)
        );
        for (let i = 0; i < totalRows; i += 1) {
            const placeCell = (i === 0 && b.place !== lastShownPlace) ? b.place : "";
            if (placeCell) lastShownPlace = b.place;
            const locCell = i === 0 ? b.loc : "";
            const dayCells = DAYS_ORDER.map(d => b.days[d][i] || "");
            aoa.push([placeCell, locCell, ...dayCells]);
        }
    });

    if (Array.isArray(templateRows) && templateRows.length && aoa.length === 1) {
        templateRows.forEach(r => aoa.push(Object.values(r)));
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [
        { wch: 28 },
        { wch: 30 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 }
    ];
    return ws;
}

async function exportKantinXlsx() {
    if (typeof XLSX === "undefined") {
        openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
        return;
    }

    beginActionLoading("Sedang menyediakan fail...");
    try {
        const [kantinData, pagiData, rehatTpl, pagiTpl] = await Promise.all([
            fetchSheet(SHEETS.KANTIN),
            fetchSheet(SHEETS.PAGAR),
            fetchSheet(SHEETS.REHAT_PRINT).catch(() => []),
            fetchSheet(SHEETS.PAGI_PRINT).catch(() => [])
        ]);

        const wb = XLSX.utils.book_new();
        const wsRehat = buildRehatPrintSheet(kantinData, rehatTpl);
        const wsPagi = buildPagiPrintSheet(pagiData, pagiTpl);

        XLSX.utils.book_append_sheet(wb, wsRehat, SHEETS.REHAT_PRINT);
        XLSX.utils.book_append_sheet(wb, wsPagi, SHEETS.PAGI_PRINT);

        XLSX.writeFile(wb, `Jadual_Rehat_Dan_Pagi_${getTodayDateString()}.xlsx`);
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Eksport", "Gagal menyediakan fail XLSX Jadual Rehat.");
    } finally {
        endActionLoading();
    }
}

async function exportPagiXlsx() {
    beginActionLoading("Sedang menyediakan fail...");
    try {
        if (APPS_SCRIPT_URL) {
            const url = `${APPS_SCRIPT_URL}?action=exportPagiXlsx`;
            const res = await fetch(url, { method: "GET", cache: "no-store" });
            if (res.ok) {
                const json = await res.json();
                if (json && json.ok && json.url) {
                    window.open(json.url, "_blank", "noopener,noreferrer");
                    return;
                }
            }
        }

        if (typeof XLSX === "undefined") {
            openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
            return;
        }

        const [pagiData, pagiTpl] = await Promise.all([
            fetchSheet(SHEETS.PAGAR),
            fetchSheet(SHEETS.PAGI_PRINT).catch(() => [])
        ]);

        const wb = XLSX.utils.book_new();
        const wsPagi = buildPagiPrintSheet(pagiData, pagiTpl);
        XLSX.utils.book_append_sheet(wb, wsPagi, SHEETS.PAGI_PRINT);
        XLSX.writeFile(wb, `Jadual_Pagi_${getTodayDateString()}.xlsx`);
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Eksport", "Gagal menyediakan fail XLSX Jadual Pagi.");
    } finally {
        endActionLoading();
    }
}

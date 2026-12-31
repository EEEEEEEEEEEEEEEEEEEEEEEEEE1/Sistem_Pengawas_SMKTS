function getAttendanceClass(row) {
    return String(row?.className ?? row?.classname ?? "").trim();
}

function getAttendanceNote(row) {
    return String(row?.note ?? row?.nota ?? "").trim();
}

function getMeritClass(row) {
    return String(row?.className ?? row?.classname ?? "").trim();
}

function getMeritDate(row) {
    return String(row?.datelast ?? row?.date ?? "").trim();
}

function getMeritTime(row) {
    const raw = row?.timeLast ?? row?.time ?? "";
    return formatTime24hHMS(raw);
}

function getLogTimestamp(row) {
    const d = String(row?.date || "").trim();
    const t = getMeritTime(row) || "00:00:00";
    const parsed = new Date(`${d} ${t}`);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

function sortAttendanceRows(rows, sortBy = "status") {
    const copy = [...(Array.isArray(rows) ? rows : [])];
    const statusRank = st => {
        const s = String(st || "N/A").trim().toLowerCase();
        if (s === "tidak hadir") return 0;
        if (s === "n/a") return 1;
        if (s === "hadir") return 2;
        return 3;
    };

    copy.sort((a, b) => {
        if (sortBy === "status") {
            const diff = statusRank(a.status) - statusRank(b.status);
            if (diff !== 0) return diff;
            return String(a.name || "").localeCompare(String(b.name || ""), "ms");
        }
        if (sortBy === "className") {
            return getAttendanceClass(a).localeCompare(getAttendanceClass(b), "ms");
        }
        if (sortBy === "merit_desc") {
            return Number(b.points || 0) - Number(a.points || 0);
        }
        if (sortBy === "merit_asc") {
            return Number(a.points || 0) - Number(b.points || 0);
        }
        return String(a.name || "").localeCompare(String(b.name || ""), "ms");
    });

    return copy;
}

function openSelfAttendanceModal() {
    if (!currentUser || !isStudentOrMt(currentUser)) return;
    if (!canSelfCheckIn()) {
        openModuleModal(
            "Kehadiran Terkunci",
            `Status kehadiran anda hari ini sudah direkodkan (${getOwnAttendanceStatus()}).`
        );
        return;
    }
    openAttendanceModalForUser(currentUser.id, currentUser.name);
}

function openAttendanceModalForUser(userId, userName) {
    selectedAttendanceUser = { id: userId, name: userName };
    const titleEl = document.getElementById("attendanceModalTitle");
    if (titleEl) titleEl.textContent = `Tandakan Kehadiran — ${userName || userId}`;
    showAttendanceChoiceStep();
    document.getElementById("attendanceModal")?.classList.remove("hidden");
}

function closeAttendanceModal() {
    selectedAttendanceUser = null;
    document.getElementById("attendanceModal")?.classList.add("hidden");
}

function showAttendanceChoiceStep() {
    document.getElementById("attendanceChoiceStep")?.classList.remove("hidden");
    document.getElementById("attendanceNoteStep")?.classList.add("hidden");
    const noteInput = document.getElementById("attendanceNoteInput");
    if (noteInput) noteInput.value = "";
    const countEl = document.getElementById("attendanceNoteCount");
    if (countEl) countEl.textContent = "0 / 150";
}

function showAbsentNoteStep() {
    document.getElementById("attendanceChoiceStep")?.classList.add("hidden");
    document.getElementById("attendanceNoteStep")?.classList.remove("hidden");
    document.getElementById("attendanceNoteInput")?.focus();
}

async function saveAbsentAttendance() {
    const note = (document.getElementById("attendanceNoteInput")?.value || "").trim().slice(0, 150);
    if (!note) {
        openModuleModal("Catatan Diperlukan", "Sila nyatakan sebab tidak hadir.");
        return;
    }
    await submitAttendanceStatus("Tidak Hadir", note);
}

async function submitAttendanceStatus(status, note = "") {
    if (!selectedAttendanceUser) return;
    const target = { ...selectedAttendanceUser };

    try {
        await postSheet({
            sheet: SHEETS.ATTENDANCE,
            action: "updateAttendance",
            id: target.id,
            name: target.name,
            status,
            note
        }, { holdUntilModal: true });

        closeAttendanceModal();
        await refreshAllData();
        openModuleModal("Kehadiran Disimpan", `Kehadiran ${target.name} dikemaskini kepada "${status}".`);
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal menyimpan kehadiran.");
    }
}

async function handleMeritUpdateSubmit(e) {
    e.preventDefault();
    if (!isTeacher()) return;

    const queryName = (document.getElementById("meritSearchInput")?.value || "").trim();
    const actionMode = document.getElementById("meritActionSelect")?.value || "-";
    const rawPts = (document.getElementById("meritPointsNumber")?.value || "").trim();
    const reason = (document.getElementById("meritReasonInput")?.value || "").trim().slice(0, 150);

    if (!queryName) {
        openModuleModal("Nama Diperlukan", "Sila pilih atau masukkan nama pengawas.");
        return;
    }
    if (actionMode === "-" || !rawPts) {
        openModuleModal("Input Tidak Lengkap", "Sila pilih tindakan (menambah/menolak) dan masukkan nombor mata.");
        return;
    }

    const absPoints = Math.abs(Number(rawPts));
    if (!absPoints) {
        openModuleModal("Mata Tidak Sah", "Sila masukkan nombor lebih besar daripada 0.");
        return;
    }

    const targetUser = (db.users || []).find(
        u => String(u.name || "").trim().toLowerCase() === queryName.toLowerCase()
    );
    if (!targetUser) {
        openModuleModal("Pengguna Tidak Dijumpai", `Tiada pengawas bernama "${queryName}" ditemui.`);
        return;
    }

    const signedPoints = actionMode === "menolak" ? -absPoints : absPoints;
    const nowDate = getTodayDateString();
    const nowTime = getNow24hHMS();

    try {
        await postSheet({
            sheet: SHEETS.MERIT_LOGS,
            action: "addMerit",
            id: targetUser.id,
            name: targetUser.name,
            className: targetUser.className || "",
            classname: targetUser.className || "",
            points: signedPoints,
            reason,
            date: nowDate,
            time: nowTime,
            datelast: nowDate,
            timeLast: nowTime
        }, { holdUntilModal: true });

        document.getElementById("meritActionSelect").value = "-";
        document.getElementById("meritPointsNumber").value = "";
        document.getElementById("meritReasonInput").value = "";
        document.getElementById("meritReasonCount").textContent = "0 / 150";

        await refreshAllData();
        openModuleModal("Merit Dikemaskini", `Merit ${targetUser.name} (${signedPoints > 0 ? "+" : ""}${signedPoints}) telah direkodkan.`);
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal mengemaskini merit.");
    }
}

function renderAttendanceAndMerit() {
    if (currentUser) {
        applyRoleUI();
    }

    const tbody = document.getElementById("attendanceTableBody");
    const teacher = isTeacher();
    const query = (document.getElementById("attendanceSearchInput")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("attendanceStatusFilter")?.value || "ALL";
    const sortBy = document.getElementById("attendanceSortSelect")?.value || "status";

    const rows = Array.isArray(db.attendance) ? db.attendance : [];
    const filteredAtt = sortAttendanceRows(
        rows.filter(r => {
            const st = String(r.status || "N/A").trim();
            const matchesStatus = statusFilter === "ALL" || st.toLowerCase() === statusFilter.toLowerCase();
            const matchesQuery =
                !query ||
                String(r.name || "").toLowerCase().includes(query) ||
                getAttendanceClass(r).toLowerCase().includes(query) ||
                getAttendanceNote(r).toLowerCase().includes(query);
            return matchesStatus && matchesQuery;
        }),
        sortBy
    );

    if (tbody) {
        tbody.innerHTML = filteredAtt.map(r => {
            const st = String(r.status || "N/A").trim() || "N/A";
            const badgeClass = st.toLowerCase() === "hadir"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : (st.toLowerCase() === "tidak hadir"
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-slate-100 text-slate-600 border-slate-200");

            const actionTd = teacher
                ? `<td class="p-3 text-right">
                    <button type="button" onclick="openAttendanceModalForUser('${String(r.id || "").replace(/'/g, "\\'")}', '${String(r.name || "").replace(/'/g, "\\'")}')"
                        class="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer">
                        Kemaskini
                    </button>
                   </td>`
                : "";

            return `
                <tr>
                    <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                    <td class="p-3">${getAttendanceClass(r)}</td>
                    <td class="p-3"><span class="border px-2 py-0.5 rounded font-bold ${badgeClass}">${st}</span></td>
                    <td class="p-3">${getAttendanceNote(r)}</td>
                    ${actionTd}
                </tr>
            `;
        }).join("") || `<tr><td colspan="${teacher ? 5 : 4}" class="p-4 text-center text-slate-400">Tiada rekod kehadiran</td></tr>`;
    }

    const meritQuery = (document.getElementById("meritSearchInput")?.value || "").trim().toLowerCase();
    const meritSort = document.getElementById("meritSortSelect")?.value || "name";

    const currentRows = (Array.isArray(db.meritCurrent) ? db.meritCurrent : []).filter(r => {
        if (!teacher && currentUser) {
            const sameId = String(r.id || "").trim() === String(currentUser.id || "").trim();
            const sameName = String(r.name || "").trim().toLowerCase() === String(currentUser.name || "").trim().toLowerCase();
            if (!sameId && !sameName) return false;
        }
        if (!meritQuery) return true;
        return String(r.name || "").toLowerCase().includes(meritQuery) || getMeritClass(r).toLowerCase().includes(meritQuery);
    });

    const sortedMerit = sortAttendanceRows(currentRows, meritSort);
    const meritTbody = document.getElementById("meritCurrentTableBody");
    if (meritTbody) {
        meritTbody.innerHTML = sortedMerit.map(r => `
            <tr>
                <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                <td class="p-3">${getMeritClass(r)}</td>
                <td class="p-3 font-extrabold text-indigo-700">${r.points ?? 0}</td>
                <td class="p-3">${getMeritDate(r)}</td>
                <td class="p-3 font-mono">${getMeritTime(r)}</td>
            </tr>
        `).join("") || `<tr><td colspan="5" class="p-4 text-center text-slate-400">Tiada rekod merit</td></tr>`;
    }

    const logRows = (Array.isArray(db.meritLogs) ? db.meritLogs : [])
        .filter(r => {
            if (!teacher && currentUser) {
                const sameId = String(r.id || "").trim() === String(currentUser.id || "").trim();
                const sameName = String(r.name || "").trim().toLowerCase() === String(currentUser.name || "").trim().toLowerCase();
                if (!sameId && !sameName) return false;
            }
            if (!meritQuery) return true;
            return String(r.name || "").toLowerCase().includes(meritQuery) || getMeritClass(r).toLowerCase().includes(meritQuery);
        })
        .sort((a, b) => getLogTimestamp(b) - getLogTimestamp(a));

    const totalPages = Math.max(1, Math.ceil(logRows.length / MERIT_LOG_PAGE_SIZE));
    meritLogCurrentPage = Math.min(Math.max(1, meritLogCurrentPage), totalPages);
    const startIdx = (meritLogCurrentPage - 1) * MERIT_LOG_PAGE_SIZE;
    const pagedLogs = logRows.slice(startIdx, startIdx + MERIT_LOG_PAGE_SIZE);

    const pageInfo = document.getElementById("meritLogPageInfo");
    if (pageInfo) pageInfo.textContent = `Halaman ${meritLogCurrentPage} / ${totalPages}`;

    const logsTbody = document.getElementById("meritLogsTableBody");
    if (logsTbody) {
        logsTbody.innerHTML = pagedLogs.map(r => {
            const pts = Number(r.points || 0);
            const ptsLabel = pts > 0 ? `+${pts}` : `${pts}`;
            return `
                <tr>
                    <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                    <td class="p-3">${getMeritClass(r)}</td>
                    <td class="p-3 font-bold ${pts >= 0 ? "text-emerald-700" : "text-rose-700"}">${ptsLabel}</td>
                    <td class="p-3">${r.reason || ""}</td>
                    <td class="p-3">${r.date || ""}</td>
                    <td class="p-3 font-mono">${formatTime24hHMS(r.time || "")}</td>
                </tr>
            `;
        }).join("") || `<tr><td colspan="6" class="p-4 text-center text-slate-400">Tiada log merit</td></tr>`;
    }

    const pagerEl = document.getElementById("meritLogPaginationControls");
    if (pagerEl) {
        pagerEl.innerHTML = `
            <button type="button" onclick="changeMeritLogPage(-1)" ${meritLogCurrentPage <= 1 ? "disabled" : ""}
                class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer">
                Sebelumnya
            </button>
            <button type="button" onclick="changeMeritLogPage(1)" ${meritLogCurrentPage >= totalPages ? "disabled" : ""}
                class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer">
                Seterusnya
            </button>
        `;
    }
}

function changeMeritLogPage(delta) {
    meritLogCurrentPage += delta;
    renderAttendanceAndMerit();
}

/* Pic 3 layout: Row 1 title, Row 3 headers [id, Nama, Nama Kelas, Status, Nota], Row 4+ data */
async function exportAttendanceXlsx() {
    if (typeof XLSX === "undefined") {
        openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
        return;
    }

    beginActionLoading("Sedang menyediakan fail...");
    try {
        const [attData, printTpl] = await Promise.all([
            fetchSheet(SHEETS.ATTENDANCE),
            fetchSheet(SHEETS.ATTENDANCE_PRINT).catch(() => [])
        ]);

        const dateStr = getTodayDateString();
        const timeStr = getNow24hHMS();
        const titleText = `Kehadiran pengawas SMKTS pada ${dateStr} ${timeStr}`;

        const rows = sortAttendanceRows(Array.isArray(attData) ? attData : [], "name");
        const aoa = [
            [titleText, "", "", "", ""],
            ["", "", "", "", ""],
            ["id", "Nama", "Nama Kelas", "Status", "Nota"]
        ];

        rows.forEach(r => {
            aoa.push([
                String(r.id || "").trim(),
                String(r.name || "").trim(),
                getAttendanceClass(r),
                String(r.status || "N/A").trim() || "N/A",
                getAttendanceNote(r)
            ]);
        });

        if (rows.length === 0 && Array.isArray(printTpl) && printTpl.length) {
            printTpl.forEach(r => aoa.push(Object.values(r)));
        }

        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];
        ws["!cols"] = [
            { wch: 12 },
            { wch: 24 },
            { wch: 20 },
            { wch: 16 },
            { wch: 32 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, SHEETS.ATTENDANCE_PRINT);
        XLSX.writeFile(wb, `Kehadiran_Pengawas_${dateStr}.xlsx`);
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Eksport", "Gagal menyediakan fail XLSX kehadiran.");
    } finally {
        endActionLoading();
    }
}

async function exportMeritXlsx() {
    if (!isTeacher()) return;
    if (typeof XLSX === "undefined") {
        openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
        return;
    }

    beginActionLoading("Sedang menyediakan fail...");
    try {
        const meritData = await fetchSheet(SHEETS.MERIT_CURRENT);
        const rows = (Array.isArray(meritData) ? meritData : []).map(r => ({
            id: String(r.id || "").trim(),
            name: String(r.name || "").trim(),
            className: getMeritClass(r),
            points: Number(r.points ?? 0),
            datelast: getMeritDate(r),
            timeLast: getMeritTime(r)
        }));

        const ws = XLSX.utils.json_to_sheet(rows, {
            header: ["id", "name", "className", "points", "datelast", "timeLast"]
        });
        ws["!cols"] = [
            { wch: 12 },
            { wch: 26 },
            { wch: 18 },
            { wch: 12 },
            { wch: 16 },
            { wch: 14 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, SHEETS.MERIT_CURRENT);
        XLSX.writeFile(wb, `Merit_Terkini_${getTodayDateString()}.xlsx`);
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Eksport", "Gagal mengeksport merit XLSX.");
    } finally {
        endActionLoading();
    }
}

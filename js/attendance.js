const MERIT_LOG_PAGE_SIZE = 5;
const MERIT_LOG_MAX_PAGES = 10;
const MERIT_LOG_MAX_ROWS = MERIT_LOG_PAGE_SIZE * MERIT_LOG_MAX_PAGES;
let meritLogCurrentPage = 1;

function escapeCsvCell(value) {
    let str = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(str)) {
        str = "'" + str;
    }
    return `"${str.replace(/"/g, '""')}"`;
}

function getAttendanceStatusRank(statusVal) {
    const s = String(statusVal || "N/A").trim().toUpperCase();
    if (s.includes("TIDAK")) return 0; // Tidak Hadir first
    if (s === "N/A" || !s) return 1;  // N/A second
    return 2;                         // Hadir last
}

function sortAttendanceRows(rows, mode) {
    const copy = [...rows];
    if (mode === "name" || mode === "className") {
        const key = mode === "className" ? "className" : "name";
        return copy.sort((a, b) =>
            String(a[key] || "").localeCompare(String(b[key] || ""), "ms", { sensitivity: "base" })
        );
    }
    // Default: status (Tidak Hadir -> N/A -> Hadir), tie-breaker by name
    return copy.sort((a, b) => {
        const rankDiff = getAttendanceStatusRank(a.status) - getAttendanceStatusRank(b.status);
        if (rankDiff !== 0) return rankDiff;
        return String(a.name || "").localeCompare(String(b.name || ""), "ms", { sensitivity: "base" });
    });
}

function sortMeritCurrentRows(rows, mode) {
    const copy = [...rows];
    if (mode === "merit_desc") {
        return copy.sort((a, b) => Number(b.points || 0) - Number(a.points || 0));
    }
    if (mode === "merit_asc") {
        return copy.sort((a, b) => Number(a.points || 0) - Number(b.points || 0));
    }
    const key = mode === "className" ? "className" : "name";
    return copy.sort((a, b) =>
        String(a[key] || "").localeCompare(String(b[key] || ""), "ms", { sensitivity: "base" })
    );
}

function getLogTimestamp(logRow) {
    const datePart = String(logRow.date || "").trim();
    const timePart = formatTime24hHMS(logRow.time || "00:00:00");
    const ts = Date.parse(`${datePart}T${timePart}`);
    return Number.isNaN(ts) ? 0 : ts;
}

function setMeritLogPage(pageNum) {
    meritLogCurrentPage = Math.max(1, Number(pageNum) || 1);
    renderAttendanceAndMerit();
}

function openSelfAttendanceModal() {
    if (!currentUser || !isStudentOrMt(currentUser)) return;
    if (!canSelfCheckIn()) {
        openModuleModal(
            "Kehadiran Terkunci",
            `Status kehadiran anda sudah disemak (${getOwnAttendanceStatus()}). Sila minta kebenaran guru (admin) secara bersemuka untuk menukarnya.`
        );
        return;
    }
    openAttendanceModal(currentUser);
}

function openTeacherAttendanceModal(userId) {
    if (!isTeacher()) return;
    const target = (db.attendance || []).find(r => String(r.id) === String(userId))
        || (db.users || []).find(u => String(u.id) === String(userId));
    if (!target) return;
    openAttendanceModal(target);
}

function openAttendanceModal(user) {
    selectedAttendanceUser = user;
    document.getElementById("attendanceModalTitle").textContent = `Kehadiran: ${user.name || ""}`;
    document.getElementById("attendanceNoteInput").value = "";
    document.getElementById("attendanceNoteCount").textContent = "0 / 150";
    showAttendanceChoiceStep();
    document.getElementById("attendanceModal").classList.remove("hidden");
}

function closeAttendanceModal() {
    document.getElementById("attendanceModal").classList.add("hidden");
}

function showAttendanceChoiceStep() {
    document.getElementById("attendanceChoiceStep").classList.remove("hidden");
    document.getElementById("attendanceNoteStep").classList.add("hidden");
}

function showAbsentNoteStep() {
    document.getElementById("attendanceChoiceStep").classList.add("hidden");
    document.getElementById("attendanceNoteStep").classList.remove("hidden");
    document.getElementById("attendanceNoteInput").focus();
}

async function saveAbsentAttendance() {
    const note = document.getElementById("attendanceNoteInput").value.trim().slice(0, 150);
    await submitAttendanceStatus("Tidak Hadir", note);
}

async function submitAttendanceStatus(status, note) {
    if (!selectedAttendanceUser) return;

    const payload = {
        sheet: SHEETS.ATTENDANCE,
        action: "markAttendance",
        id: selectedAttendanceUser.id,
        name: selectedAttendanceUser.name,
        className: selectedAttendanceUser.className || "",
        status,
        note: note || ""
    };

    try {
        await postSheet(payload, { holdUntilModal: true });
        closeAttendanceModal();
        await refreshAllData();
        applyRoleUI();
        openModuleModal(
            "Kehadiran Disimpan",
            `Status kehadiran untuk ${selectedAttendanceUser.name} telah disimpan sebagai "${status}"${note ? ` (${note})` : ""}.`
        );
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal menyimpan kehadiran ke Google Sheets.");
    }
}

async function handleMeritUpdateSubmit(e) {
    e.preventDefault();
    if (!isTeacher()) return;

    const direction = document.getElementById("meritActionSelect").value;
    if (direction === "-") {
        openModuleModal("Pilihan Tidak Sah", 'Sila pilih "menambah" atau "menolak" sebelum kemaskini.');
        return;
    }

    const nameQuery = document.getElementById("meritSearchInput").value.trim().toLowerCase();
    const numStr = document.getElementById("meritPointsNumber").value.replace(/[^\d]/g, "");
    const amount = Number(numStr);
    const reason = document.getElementById("meritReasonInput").value.trim().slice(0, 150);

    if (!nameQuery || !amount) {
        openModuleModal("Input Tidak Lengkap", "Sila masukkan nama pengawas yang sah dan nombor mata.");
        return;
    }

    const target = (db.users || []).find(
        u => isStudentOrMt(u) && String(u.name || "").trim().toLowerCase() === nameQuery
    );
    if (!target) {
        openModuleModal("Nama Tidak Dijumpai", "Sila pilih nama pengawas yang tepat dalam kotak carian.");
        return;
    }

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = getNow24hHMS();
    const signPrefix = direction === "menambah" ? "+" : "-";
    const signedAmount = direction === "menambah" ? amount : -amount;

    try {
        await postSheet({
            sheet: SHEETS.MERIT_LOGS,
            action: "updateMerit",
            id: target.id,
            name: target.name,
            className: target.className || "",
            direction,
            points: signedAmount,
            reason,
            date: dateStr,
            time: timeStr
        }, { holdUntilModal: true });

        document.getElementById("meritPointsNumber").value = "";
        document.getElementById("meritReasonInput").value = "";
        document.getElementById("meritReasonCount").textContent = "0 / 150";
        document.getElementById("meritActionSelect").value = "-";
        meritLogCurrentPage = 1;
        await refreshAllData();
        openModuleModal("Merit Dikemaskini", `Merit untuk ${target.name} berjaya dikemaskini (${signPrefix}${amount}).`);
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal mengemaskini merit.");
    }
}

function openReasonModal(reasonText) {
    openModuleModal("Sebab Merit", reasonText || "Tiada sebab dinyatakan.");
}

function renderAttendanceAndMerit() {
    applyRoleUI();

    const attendanceRows = Array.isArray(db.attendance) ? db.attendance : [];
    const meritCurrentRows = Array.isArray(db.meritCurrent) ? db.meritCurrent : [];
    const meritLogsRows = Array.isArray(db.meritLogs) ? db.meritLogs : [];
    const teacherAccess = isTeacher();

    const attQuery = (document.getElementById("attendanceSearchInput")?.value || "").trim().toLowerCase();
    const attStatus = document.getElementById("attendanceStatusFilter")?.value || "ALL";
    const attSort = document.getElementById("attendanceSortSelect")?.value || "status";

    const filteredAttendance = sortAttendanceRows(
        attendanceRows.filter(r => {
            const status = String(r.status || "N/A").trim() || "N/A";
            const matchesStatus = attStatus === "ALL" || status.toLowerCase() === attStatus.toLowerCase();
            const matchesQuery =
                !attQuery ||
                String(r.name || "").toLowerCase().includes(attQuery) ||
                String(r.className || "").toLowerCase().includes(attQuery) ||
                String(r.note || "").toLowerCase().includes(attQuery) ||
                status.toLowerCase().includes(attQuery);
            return matchesStatus && matchesQuery;
        }),
        attSort
    );

    document.getElementById("attendanceTableBody").innerHTML = filteredAttendance.map(r => {
        const status = String(r.status || "N/A").trim() || "N/A";
        const upper = status.toUpperCase();
        const badgeClass = upper === "N/A"
            ? "bg-slate-100 text-slate-700 border border-slate-300"
            : upper.includes("TIDAK")
                ? "bg-rose-50 text-rose-700 border border-rose-200"
                : "bg-emerald-50 text-emerald-700 border border-emerald-200";

        return `
            <tr>
                <td class="p-3 font-bold text-slate-900">${r.name || ""}</td>
                <td class="p-3">${r.className || ""}</td>
                <td class="p-3"><span class="px-2 py-0.5 rounded font-bold ${badgeClass}">${status}</span></td>
                <td class="p-3 text-slate-600">${r.note || ""}</td>
                ${teacherAccess ? `<td class="p-3 text-right"><button type="button" onclick="openTeacherAttendanceModal('${String(r.id).replace(/'/g, "\\'")}')" class="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1 rounded-lg font-bold cursor-pointer">Update</button></td>` : ""}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${teacherAccess ? 5 : 4}" class="p-4 text-center text-slate-400">Tiada rekod kehadiran</td></tr>`;

    const meritQuery = (document.getElementById("meritSearchInput")?.value || "").trim().toLowerCase();
    const meritSort = document.getElementById("meritSortSelect")?.value || "name";

    const visibleCurrent = sortMeritCurrentRows(
        teacherAccess
            ? meritCurrentRows.filter(m => !meritQuery || String(m.name || "").toLowerCase().includes(meritQuery))
            : meritCurrentRows.filter(m => String(m.id || "").trim() === String(currentUser?.id || "").trim()),
        meritSort
    );

    // Log Merit: latest on top, capped at 50 rows (10 pages * 5 rows), paginated 5 per page
    const sortedCappedLogs = (teacherAccess
        ? meritLogsRows.filter(l => !meritQuery || String(l.name || "").toLowerCase().includes(meritQuery))
        : meritLogsRows.filter(l => String(l.id || "").trim() === String(currentUser?.id || "").trim())
    )
        .sort((a, b) => getLogTimestamp(b) - getLogTimestamp(a))
        .slice(0, MERIT_LOG_MAX_ROWS);

    const totalPages = Math.min(
        MERIT_LOG_MAX_PAGES,
        Math.max(1, Math.ceil(sortedCappedLogs.length / MERIT_LOG_PAGE_SIZE))
    );
    if (meritLogCurrentPage > totalPages) {
        meritLogCurrentPage = totalPages;
    }

    const startIdx = (meritLogCurrentPage - 1) * MERIT_LOG_PAGE_SIZE;
    const pageLogs = sortedCappedLogs.slice(startIdx, startIdx + MERIT_LOG_PAGE_SIZE);

    document.getElementById("meritCurrentTableBody").innerHTML = visibleCurrent.map(m => `
        <tr>
            <td class="p-3 font-bold text-slate-900">${m.name || ""}</td>
            <td class="p-3">${m.className || ""}</td>
            <td class="p-3 font-bold text-emerald-700">${m.points ?? ""}</td>
            <td class="p-3">${formatDateDDMMYYYY(m.dateLast)}</td>
            <td class="p-3">${formatTime24hHMS(m.timeLast)}</td>
        </tr>
    `).join("") || `<tr><td colspan="5" class="p-4 text-center text-slate-400">Tiada rekod merit terkini</td></tr>`;

    document.getElementById("meritLogsTableBody").innerHTML = pageLogs.map(l => {
        const reasonText = String(l.reason || "");
        const encodedReason = encodeURIComponent(reasonText);
        return `
            <tr>
                <td class="p-3 font-bold text-slate-900">${l.name || ""}</td>
                <td class="p-3">${l.className || ""}</td>
                <td class="p-3 font-bold">${l.points ?? ""}</td>
                <td class="p-3">
                    <button type="button" onclick="openReasonModal(decodeURIComponent('${encodedReason}'))"
                        class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer">
                        Lihat Sebab
                    </button>
                </td>
                <td class="p-3">${formatDateDDMMYYYY(l.date)}</td>
                <td class="p-3">${formatTime24hHMS(l.time)}</td>
            </tr>
        `;
    }).join("") || `<tr><td colspan="6" class="p-4 text-center text-slate-400">Tiada log merit</td></tr>`;

    const pageInfoEl = document.getElementById("meritLogPageInfo");
    if (pageInfoEl) {
        pageInfoEl.textContent = `Halaman ${meritLogCurrentPage} / ${totalPages} (Maks 10 halaman)`;
    }

    const paginationEl = document.getElementById("meritLogPaginationControls");
    if (paginationEl) {
        const pageButtons = Array.from({ length: totalPages }, (_, i) => i + 1)
            .map(p => `
                <button type="button" onclick="setMeritLogPage(${p})"
                    class="px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${p === meritLogCurrentPage ? "bg-indigo-600 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}">
                    ${p}
                </button>
            `).join("");

        paginationEl.innerHTML = `
            <button type="button" onclick="setMeritLogPage(${meritLogCurrentPage - 1})" ${meritLogCurrentPage <= 1 ? "disabled" : ""}
                class="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer">
                Sebelumnya
            </button>
            <div class="flex flex-wrap items-center gap-1">${pageButtons}</div>
            <button type="button" onclick="setMeritLogPage(${meritLogCurrentPage + 1})" ${meritLogCurrentPage >= totalPages ? "disabled" : ""}
                class="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer">
                Seterusnya
            </button>
        `;
    }
}

function exportMeritCsv() {
    if (!isTeacher()) {
        openModuleModal("Akses Ditolak", "Hanya guru boleh mengeksport rekod merit pengawas.");
        return;
    }

    const meritCurrentRows = Array.isArray(db.meritCurrent) ? db.meritCurrent : [];
    const dateStr = new Date().toISOString().slice(0, 10);
    const rows = [
        ["name", "className", "points", "dateLast", "timeLast"],
        ...meritCurrentRows.map(r => [r.name, r.className, r.points, r.dateLast || dateStr, formatTime24hHMS(r.timeLast)])
    ];

    const csv = rows
        .map(row => row.map(escapeCsvCell).join(","))
        .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Merit_Pengawas_${dateStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

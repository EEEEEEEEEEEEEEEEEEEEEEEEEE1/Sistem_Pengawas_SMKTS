function formatDateDDMMYYYY(value) {
    if (!value) return "";
    const raw = String(value).trim();

    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (dateOnlyMatch) {
        return `${dateOnlyMatch[3]}-${dateOnlyMatch[2]}-${dateOnlyMatch[1]}`;
    }

    const parsedDate = new Date(raw);
    if (Number.isNaN(parsedDate.getTime())) return raw;

    const dd = String(parsedDate.getDate()).padStart(2, "0");
    const mm = String(parsedDate.getMonth() + 1).padStart(2, "0");
    const yyyy = parsedDate.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
}

function getDateTimestamp(value) {
    if (!value) return Number.MAX_SAFE_INTEGER;
    const raw = String(value).trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    const parsed = dateOnlyMatch
        ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
        : new Date(raw);
    return Number.isNaN(parsed.getTime()) ? Number.MAX_SAFE_INTEGER : parsed.getTime();
}

function isCurrentUserName(nameVal) {
    if (!currentUser || !isStudentOrMt(currentUser)) return false;
    return String(nameVal || "").trim().toLowerCase() === String(currentUser.name || "").trim().toLowerCase();
}

function isValidPrefectOrMtName(inputName) {
    const target = String(inputName || "").trim().toLowerCase();
    if (!target) return false;
    return (Array.isArray(db.users) ? db.users : []).some(
        u => isStudentOrMt(u) && String(u.name || "").trim().toLowerCase() === target
    );
}

function populatePrefectDatalist() {
    const listEl = document.getElementById("prefectNamesList");
    if (!listEl) return;
    const names = (Array.isArray(db.users) ? db.users : [])
        .filter(u => isStudentOrMt(u))
        .map(u => String(u.name || "").trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

    listEl.innerHTML = [...new Set(names)].map(n => `<option value="${n}"></option>`).join("");
}

function renderSchedules() {
    populatePrefectDatalist();
    const editable = canEditSchedules();

    // Kantin
    const kantinRows = [...(Array.isArray(db.kantin) ? db.kantin : [])].sort((a, b) => {
        return (isCurrentUserName(b.name) ? 1 : 0) - (isCurrentUserName(a.name) ? 1 : 0);
    });

    document.getElementById("kantinTableBody").innerHTML = kantinRows.map(item => {
        const mine = isCurrentUserName(item.name);
        const syifVal = item.syif ?? item.shift ?? "";
        return `
            <tr class="${mine ? "bg-amber-50/90" : ""}">
                <td class="p-3 font-bold ${mine ? "text-amber-900" : "text-slate-900"}">${item.name || ""}${mine ? ` <span class="ml-1 text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded">Anda</span>` : ""}</td>
                <td class="p-3">${item.day || ""}</td>
                <td class="p-3">${syifVal}</td>
                <td class="p-3"><span class="bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded font-bold">${item.station || ""}</span></td>
                ${editable ? `<td class="p-3 text-right"><button type="button" onclick="deleteScheduleRow('${SHEETS.KANTIN}', ${JSON.stringify(item).replace(/"/g, "&quot;")})" class="text-rose-600 hover:underline font-bold cursor-pointer">Padam</button></td>` : ""}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${editable ? 5 : 4}" class="p-4 text-center text-slate-400">Tiada rekod Kantin</td></tr>`;

    // Pagar
    const pagarRows = [...(Array.isArray(db.pagar) ? db.pagar : [])].sort((a, b) => {
        return (isCurrentUserName(b.name) ? 1 : 0) - (isCurrentUserName(a.name) ? 1 : 0);
    });

    document.getElementById("pagarTableBody").innerHTML = pagarRows.map(item => {
        const mine = isCurrentUserName(item.name);
        const syifVal = item.syif ?? item.shift ?? "";
        return `
            <tr class="${mine ? "bg-amber-50/90" : ""}">
                <td class="p-3 font-bold ${mine ? "text-amber-900" : "text-slate-900"}">${item.name || ""}${mine ? ` <span class="ml-1 text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded">Anda</span>` : ""}</td>
                <td class="p-3">${item.day || ""}</td>
                <td class="p-3"><span class="bg-pink-50 text-pink-800 border border-pink-200 px-2 py-0.5 rounded font-bold">${item.gate || ""}</span></td>
                <td class="p-3">${syifVal}</td>
                ${editable ? `<td class="p-3 text-right"><button type="button" onclick="deleteScheduleRow('${SHEETS.PAGAR}', ${JSON.stringify(item).replace(/"/g, "&quot;")})" class="text-rose-600 hover:underline font-bold cursor-pointer">Padam</button></td>` : ""}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${editable ? 5 : 4}" class="p-4 text-center text-slate-400">Tiada rekod Pagar</td></tr>`;

    // Majlis (dd-mm-yyyy only, sorted by date ascending)
    const majlisRows = [...(Array.isArray(db.majlis) ? db.majlis : [])].sort((a, b) => {
        const mineDiff = (isCurrentUserName(b.name) ? 1 : 0) - (isCurrentUserName(a.name) ? 1 : 0);
        if (mineDiff !== 0) return mineDiff;
        return getDateTimestamp(a.date) - getDateTimestamp(b.date);
    });

    document.getElementById("majlisTableBody").innerHTML = majlisRows.map(item => {
        const mine = isCurrentUserName(item.name);
        return `
            <tr class="${mine ? "bg-amber-50/90" : ""}">
                <td class="p-3 font-bold text-slate-900">${item.title || ""}</td>
                <td class="p-3 font-semibold text-indigo-700">${formatDateDDMMYYYY(item.date)}</td>
                <td class="p-3">${item.location || ""}</td>
                <td class="p-3 font-bold ${mine ? "text-amber-900" : "text-slate-800"}">${item.name || ""}${mine ? ` <span class="ml-1 text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded">Anda</span>` : ""}</td>
                <td class="p-3"><span class="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-bold">${item.role || ""}</span></td>
                ${editable ? `<td class="p-3 text-right"><button type="button" onclick="deleteScheduleRow('${SHEETS.MAJLIS}', ${JSON.stringify(item).replace(/"/g, "&quot;")})" class="text-rose-600 hover:underline font-bold cursor-pointer">Padam</button></td>` : ""}
            </tr>
        `;
    }).join("") || `<tr><td colspan="${editable ? 6 : 5}" class="p-4 text-center text-slate-400">Tiada rekod Majlis</td></tr>`;
}

async function addKantin(e) {
    e.preventDefault();
    const name = document.getElementById("kantinName").value.trim();
    if (!isValidPrefectOrMtName(name)) {
        openModuleModal("Nama Tidak Dijumpai", `Nama "${name}" tiada dalam senarai Prefect/MT.`);
        return;
    }

    const row = [
        name,
        document.getElementById("kantinDay").value.trim(),
        document.getElementById("kantinSyif").value.trim(),
        document.getElementById("kantinStation").value.trim()
    ];
    await postSheet({ sheet: SHEETS.KANTIN, action: "add", row }, { holdUntilModal: true });
    e.target.reset();
    await refreshAllData();
    openModuleModal("Berjaya Ditambah", `Rekod Kantin untuk ${name} telah disimpan.`);
}

async function addPagar(e) {
    e.preventDefault();
    const name = document.getElementById("pagarName").value.trim();
    if (!isValidPrefectOrMtName(name)) {
        openModuleModal("Nama Tidak Dijumpai", `Nama "${name}" tiada dalam senarai Prefect/MT.`);
        return;
    }

    const row = [
        name,
        document.getElementById("pagarDay").value.trim(),
        document.getElementById("pagarGate").value.trim(),
        document.getElementById("pagarSyif").value.trim()
    ];
    await postSheet({ sheet: SHEETS.PAGAR, action: "add", row }, { holdUntilModal: true });
    e.target.reset();
    await refreshAllData();
    openModuleModal("Berjaya Ditambah", `Rekod Pagar untuk ${name} telah disimpan.`);
}

async function addMajlis(e) {
    e.preventDefault();
    const name = document.getElementById("majlisName").value.trim();
    if (!isValidPrefectOrMtName(name)) {
        openModuleModal("Nama Tidak Dijumpai", `Nama "${name}" tiada dalam senarai Prefect/MT.`);
        return;
    }

    const row = [
        document.getElementById("majlisTitle").value.trim(),
        document.getElementById("majlisDate").value.trim(),
        document.getElementById("majlisLocation").value.trim(),
        name,
        document.getElementById("majlisRole").value.trim()
    ];
    await postSheet({ sheet: SHEETS.MAJLIS, action: "add", row }, { holdUntilModal: true });
    e.target.reset();
    await refreshAllData();
    openModuleModal("Berjaya Ditambah", `Rekod Majlis untuk ${name} telah disimpan.`);
}

async function deleteScheduleRow(sheetName, matchRow) {
    if (!canEditSchedules()) return;
    if (!confirm(`Padam rekod ini daripada ${sheetName}?`)) return;
    await postSheet({ sheet: sheetName, action: "deleteRow", match: matchRow }, { holdUntilModal: true });
    await refreshAllData();
    openModuleModal("Dipadamkan", `Rekod telah dipadamkan daripada ${sheetName}.`);
}

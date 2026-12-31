let pendingImportedUsers = [];

function getUserClass(u) {
    return String(u?.className ?? u?.classname ?? "").trim();
}

function normalizeImportedTier(rawTier) {
    const t = String(rawTier || "").trim();
    if (!t) return "";
    const lower = t.toLowerCase();
    if (lower === "prefect") return "Prefect";
    if (lower.includes("mt") || lower.includes("majlis tertinggi")) return "MT (Majlis Tertinggi)";
    if (lower === "teacher" || lower === "guru") return "Teacher";
    return t;
}

function openMobileDrawer() {
    syncMobileDrawerItems();
    const backdrop = document.getElementById("mobileDrawerBackdrop");
    const drawer = document.getElementById("mobileNavDrawer");
    if (backdrop) backdrop.classList.remove("hidden");
    if (drawer) drawer.classList.add("open");
}

function closeMobileDrawer() {
    const backdrop = document.getElementById("mobileDrawerBackdrop");
    const drawer = document.getElementById("mobileNavDrawer");
    if (drawer) drawer.classList.remove("open");
    if (backdrop) backdrop.classList.add("hidden");
}

function syncMobileDrawerItems() {
    const desktopCard = document.getElementById("desktopNavCard");
    const mobileContainer = document.getElementById("mobileNavContainer");
    if (!desktopCard || !mobileContainer) return;

    mobileContainer.innerHTML = "";
    const buttons = desktopCard.querySelectorAll("button");
    buttons.forEach(origBtn => {
        const clone = origBtn.cloneNode(true);
        clone.removeAttribute("id");
        clone.addEventListener("click", () => {
            closeMobileDrawer();
            if (clone.dataset.tab) {
                switchTab(clone.dataset.tab);
            } else {
                openProfileModal();
            }
        });
        mobileContainer.appendChild(clone);
    });
}

async function exportUserTemplateXlsx() {
    if (!isTeacher()) {
        openModuleModal("Akses Ditolak", "Hanya guru boleh mengeksport templat pengguna.");
        return;
    }
    if (typeof XLSX === "undefined") {
        openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
        return;
    }

    beginActionLoading("Sedang menyediakan fail...");
    try {
        const templateRows = await fetchSheet(SHEETS.USER_TEMPLATE);
        const headers = ["id", "password", "name", "className", "tier"];

        const rowsForSheet = Array.isArray(templateRows) && templateRows.length
            ? templateRows.map(r => ({
                id: String(r.id ?? "").trim(),
                password: String(r.password ?? "").trim(),
                name: String(r.name ?? "").trim(),
                className: String(r.className ?? r.classname ?? "").trim(),
                tier: String(r.tier ?? "").trim()
            }))
            : [{ id: "", password: "", name: "", className: "", tier: "" }];

        const ws = XLSX.utils.json_to_sheet(rowsForSheet, { header: headers });
        ws["!cols"] = [
            { wch: 14 },
            { wch: 18 },
            { wch: 28 },
            { wch: 16 },
            { wch: 24 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, SHEETS.USER_TEMPLATE);
        XLSX.writeFile(wb, "userTemplate.xlsx");
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Eksport", "Gagal mengeksport templat XLSX daripada Google Sheets.");
    } finally {
        endActionLoading();
    }
}

function resetImportUsersModalState() {
    pendingImportedUsers = [];
    const fileInput = document.getElementById("importUsersFileInput");
    const fileLabel = document.getElementById("importUsersFileName");
    const previewBox = document.getElementById("importUsersPreviewBox");
    const previewList = document.getElementById("importUsersPreviewList");
    const submitBtn = document.getElementById("importUsersSubmitBtn");

    if (fileInput) fileInput.value = "";
    if (fileLabel) fileLabel.textContent = "Tiada fail dipilih";
    if (previewBox) previewBox.classList.add("hidden");
    if (previewList) previewList.innerHTML = "";
    if (submitBtn) submitBtn.disabled = true;
}

function openCreateUserModal() {
    if (!isTeacher()) {
        openModuleModal("Akses Ditolak", "Hanya guru (admin) boleh menambah pengguna.");
        return;
    }
    resetImportUsersModalState();
    document.getElementById("createUserModal")?.classList.remove("hidden");
}

function closeCreateUserModal() {
    resetImportUsersModalState();
    document.getElementById("createUserModal")?.classList.add("hidden");
}

function handleUserTemplateFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) {
        resetImportUsersModalState();
        return;
    }
    if (typeof XLSX === "undefined") {
        openModuleModal("Ralat Pustaka", "Pustaka SheetJS (XLSX) tidak dimuatkan.");
        return;
    }

    document.getElementById("importUsersFileName").textContent = file.name;

    const reader = new FileReader();
    reader.onload = evt => {
        try {
            const data = new Uint8Array(evt.target.result);
            const workbook = XLSX.read(data, { type: "array" });
            const firstSheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[firstSheetName];
            const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

            const existingIds = new Set(
                (db.users || []).map(u => String(u.id || "").trim().toLowerCase())
            );
            const batchIds = new Set();

            const valid = [];
            let skippedCount = 0;

            rawRows.forEach(row => {
                const id = String(row.id ?? row.ID ?? "").trim().slice(0, 150);
                const password = String(row.password ?? row.Password ?? row.katalaluan ?? "").trim().slice(0, 150);
                const name = String(row.name ?? row.Name ?? row.nama ?? "").trim().slice(0, 150);
                const className = String(row.className ?? row.classname ?? row.kelas ?? "").trim().slice(0, 150);
                const tier = normalizeImportedTier(row.tier ?? row.Tier ?? row.pangkat);

                const idKey = id.toLowerCase();
                if (!id || !password || !name || !tier || existingIds.has(idKey) || batchIds.has(idKey)) {
                    if (id || password || name || className || tier) skippedCount += 1;
                    return;
                }

                batchIds.add(idKey);
                valid.push({ id, password, name, className, tier });
            });

            pendingImportedUsers = valid;

            const previewBox = document.getElementById("importUsersPreviewBox");
            const summaryEl = document.getElementById("importUsersSummary");
            const skippedEl = document.getElementById("importUsersSkipped");
            const listEl = document.getElementById("importUsersPreviewList");
            const submitBtn = document.getElementById("importUsersSubmitBtn");

            if (summaryEl) summaryEl.textContent = `${valid.length} pengguna sah sedia ditambah`;
            if (skippedEl) {
                skippedEl.textContent = skippedCount > 0 ? `${skippedCount} baris diabaikan (kosong/duplikat/tidak sah)` : "";
            }
            if (listEl) {
                listEl.innerHTML = valid.map(u =>
                    `<li class="py-1.5 flex items-center justify-between gap-2">
                        <span class="font-bold text-slate-900 truncate">${u.name} <span class="font-mono text-slate-500">(${u.id})</span></span>
                        <span class="text-purple-700 font-semibold shrink-0">${u.className || "-"} • ${u.tier}</span>
                    </li>`
                ).join("") || `<li class="py-2 text-center text-slate-400">Tiada baris baharu yang sah ditemui</li>`;
            }

            if (previewBox) previewBox.classList.remove("hidden");
            if (submitBtn) submitBtn.disabled = valid.length === 0;
        } catch (err) {
            console.error(err);
            resetImportUsersModalState();
            openModuleModal("Ralat Fail", "Gagal membaca fail yang dipilih. Pastikan format fail sah.");
        }
    };
    reader.readAsArrayBuffer(file);
}

async function handleCreateUserSubmit(e) {
    e.preventDefault();
    if (!isTeacher()) return;

    if (!Array.isArray(pendingImportedUsers) || pendingImportedUsers.length === 0) {
        openModuleModal("Tiada Data", "Sila pilih fail yang mengandungi sekurang-kurangnya satu pengguna baharu yang sah.");
        return;
    }

    const usersToAdd = [...pendingImportedUsers];
    beginActionLoading(`Sedang menambah ${usersToAdd.length} pengguna...`);

    try {
        for (const u of usersToAdd) {
            await postSheet({
                sheet: SHEETS.USERS,
                action: "createUser",
                id: u.id,
                password: u.password,
                name: u.name,
                className: u.className,
                classname: u.className,
                tier: u.tier
            });
        }

        closeCreateUserModal();
        await refreshAllData();
        openModuleModal("Import Berjaya", `${usersToAdd.length} pengguna baharu berjaya ditambah.`);
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Import", "Sebahagian atau semua pengguna gagal ditambah. Sila semak data dan cuba lagi.");
    } finally {
        endActionLoading();
    }
}

function openModuleModal(title, body) {
    if (typeof releaseModalLoadingHold === "function") {
        releaseModalLoadingHold();
    }
    const loader = document.getElementById("actionLoadingView");
    if (loader) loader.classList.add("hidden");

    document.getElementById("modalTitle").innerText = title;
    document.getElementById("modalBody").innerText = body;
    document.getElementById("moduleModal").classList.remove("hidden");
    document.dispatchEvent(new CustomEvent("infomodal:opened", { detail: { title } }));
}

function closeModuleModal() {
    document.getElementById("moduleModal").classList.add("hidden");
}

function openProfileModal() {
    if (!currentUser) return;
    openModuleModal(
        "Profil Pengguna",
        `ID: ${currentUser.id || "-"}\nKatalaluan: ${currentUser.password || "-"}\nNama: ${currentUser.name || "-"}\nKelas: ${getUserClass(currentUser) || "-"}\nTier: ${currentUser.tier || "-"}`
    );
}

function renderUtama() {
    const container = document.getElementById("utamaMediaContainer");
    if (!container) return;

    const imgUrl = (typeof UTAMA_IMAGE_URL === "string" ? UTAMA_IMAGE_URL : "").trim();
    if (imgUrl) {
        container.innerHTML = `
            <a href="${imgUrl}" target="_blank" rel="noopener noreferrer"
                class="inline-flex items-center justify-center rounded-2xl overflow-hidden shadow-lg border border-slate-200 bg-white max-w-[80%] max-h-[40vh]">
                <img src="${imgUrl}" alt="Gambar Utama"
                    class="max-h-[40vh] max-w-[80%] w-auto h-auto object-contain block" />
            </a>
        `;
    } else {
        container.innerHTML = `
            <div class="h-[20vh] w-[40%] min-w-[200px] rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-center p-4">
                <p class="text-xs sm:text-sm font-bold text-slate-500">Tiada gambar dimuat naik</p>
            </div>
        `;
    }
}

function openUserActionModal(userId) {
    if (!isTeacher()) return;
    const target = (db.users || []).find(u => String(u.id) === String(userId));
    if (!target || !isStudentOrMt(target)) return;

    selectedUserForAction = target;
    document.getElementById("actionModalUserLabel").textContent = `${target.name || ""} (${target.id || ""}) • ${target.tier || ""}`;
    document.getElementById("changePasswordForm")?.classList.add("hidden");
    document.getElementById("changeRankForm")?.classList.add("hidden");
    if (document.getElementById("newPasswordInput")) {
        document.getElementById("newPasswordInput").value = "";
    }
    document.getElementById("userActionModal").classList.remove("hidden");
}

function closeUserActionModal() {
    document.getElementById("userActionModal").classList.add("hidden");
    document.getElementById("changePasswordForm")?.classList.add("hidden");
    document.getElementById("changeRankForm")?.classList.add("hidden");
}

function openRankActionBox() {
    if (!selectedUserForAction) return;
    document.getElementById("changePasswordForm")?.classList.add("hidden");
    const rankForm = document.getElementById("changeRankForm");
    const rankSelect = document.getElementById("newRankSelect");
    if (!rankForm || !rankSelect) return;

    const currentTier = String(selectedUserForAction.tier || "").toLowerCase().includes("mt")
        ? "MT (Majlis Tertinggi)"
        : "Prefect";
    rankSelect.value = currentTier;
    rankForm.classList.remove("hidden");
    rankSelect.focus();
}

async function handleSaveNewRank(e) {
    e.preventDefault();
    if (!isTeacher() || !selectedUserForAction) return;

    const newTier = document.getElementById("newRankSelect")?.value;
    if (!newTier) return;

    try {
        await postSheet({
            sheet: SHEETS.USERS,
            action: "updateTier",
            id: selectedUserForAction.id,
            tier: newTier
        }, { holdUntilModal: true });

        selectedUserForAction.tier = newTier;
        const dbUser = (db.users || []).find(u => String(u.id) === String(selectedUserForAction.id));
        if (dbUser) dbUser.tier = newTier;

        closeUserActionModal();
        renderAhli();
        openModuleModal("Pangkat Dikemaskini", `Pangkat ${selectedUserForAction.name} kini: ${newTier}.`);
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal mengemaskini pangkat pengguna.");
    }
}

function openChangePasswordBox() {
    if (!selectedUserForAction) return;
    document.getElementById("changeRankForm")?.classList.add("hidden");
    const form = document.getElementById("changePasswordForm");
    form.classList.remove("hidden");
    document.getElementById("newPasswordInput").value = selectedUserForAction.password || "";
    document.getElementById("newPasswordInput").focus();
}

async function handleSaveNewPassword(e) {
    e.preventDefault();
    if (!isTeacher() || !selectedUserForAction) return;

    const newPw = document.getElementById("newPasswordInput").value.trim().slice(0, 150);
    if (!newPw) return;

    try {
        await postSheet({
            sheet: SHEETS.USERS,
            action: "updatePassword",
            id: selectedUserForAction.id,
            password: newPw
        }, { holdUntilModal: true });
        selectedUserForAction.password = newPw;
        closeUserActionModal();
        renderAhli();
        openModuleModal("Berjaya", `Kata laluan untuk ${selectedUserForAction.name} telah dikemaskini.`);
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal mengemaskini kata laluan.");
    }
}

function openDeleteUserConfirmModal() {
    if (!selectedUserForAction) return;
    document.getElementById("confirmDeleteUserText").textContent =
        `Adakah anda pasti mahu memadamkan pengguna "${selectedUserForAction.name}" (${selectedUserForAction.id})?`;
    document.getElementById("confirmDeleteUserModal").classList.remove("hidden");
}

function closeConfirmDeleteUserModal() {
    document.getElementById("confirmDeleteUserModal").classList.add("hidden");
}

function removeUserFromLocalSchedulesAndAttendance(targetId, targetName) {
    const cleanId = String(targetId || "").trim().toLowerCase();
    const cleanName = String(targetName || "").trim().toLowerCase();

    const matchesRow = row => {
        const rowId = String(row?.id || "").trim().toLowerCase();
        const rowName = String(row?.name || "").trim().toLowerCase();
        return (cleanId && rowId === cleanId) || (cleanName && rowName === cleanName);
    };

    const matchesNameOnly = row => {
        const rowName = String(row?.name || "").trim().toLowerCase();
        return Boolean(cleanName) && rowName === cleanName;
    };

    db.attendance = (db.attendance || []).filter(r => !matchesRow(r));
    db.pagar = (db.pagar || []).filter(r => !matchesNameOnly(r));
    db.kantin = (db.kantin || []).filter(r => !matchesNameOnly(r));
}

async function confirmDeleteUser() {
    if (!isTeacher() || !selectedUserForAction) return;
    const targetId = selectedUserForAction.id;
    const targetName = selectedUserForAction.name;

    try {
        await postSheet({
            sheet: SHEETS.USERS,
            action: "delete",
            id: targetId,
            name: targetName
        }, { holdUntilModal: true });

        db.users = (db.users || []).filter(u => String(u.id) !== String(targetId));
        removeUserFromLocalSchedulesAndAttendance(targetId, targetName);

        closeConfirmDeleteUserModal();
        closeUserActionModal();
        selectedUserForAction = null;
        renderAll();
        await refreshAllData();
        openModuleModal(
            "Dipadamkan",
            `Pengguna ${targetName} (${targetId}) telah dipadamkan dan rekod berkaitan di Kehadiran serta Jadual Pagi/Rehat telah dibersihkan.`
        );
    } catch (err) {
        console.error(err);
        releaseModalLoadingHold();
        openModuleModal("Ralat", "Gagal memadamkan pengguna.");
    }
}

function renderAhli() {
    const tbody = document.getElementById("ahliTableBody");
    const badge = document.getElementById("ahliCountBadge");
    if (!tbody || !isTeacher()) return;

    const users = Array.isArray(db.users) ? db.users : [];
    const query = (document.getElementById("ahliSearchInput")?.value || "").trim().toLowerCase();
    const selectedTier = document.getElementById("ahliTierFilter")?.value || "ALL";
    const sortBy = document.getElementById("ahliSortSelect")?.value || "name";

    const filtered = sortAttendanceRows(
        users.filter(u => {
            const tier = String(u.tier || "");
            const cls = getUserClass(u);
            const matchesTier = selectedTier === "ALL" || tier.toLowerCase() === selectedTier.toLowerCase();
            const matchesQuery =
                !query ||
                String(u.id || "").toLowerCase().includes(query) ||
                String(u.name || "").toLowerCase().includes(query) ||
                cls.toLowerCase().includes(query) ||
                tier.toLowerCase().includes(query);
            return matchesTier && matchesQuery;
        }),
        sortBy
    );

    if (badge) {
        badge.textContent = `${filtered.length} / ${users.length} Ahli`;
    }

    tbody.innerHTML = filtered.map(u => {
        const isTargetTeacher = String(u.tier || "").trim().toLowerCase() === "teacher";
        const passwordDisplay = isTargetTeacher ? "••••••" : (u.password || "");
        const actionCell = isStudentOrMt(u)
            ? `<button type="button" onclick="openUserActionModal('${String(u.id).replace(/'/g, "\\'")}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3 py-1 rounded-lg font-bold cursor-pointer">Kemaskini</button>`
            : `<span class="text-slate-400">-</span>`;

        return `
            <tr>
                <td class="p-3 font-mono text-slate-600">${u.id || ""}</td>
                <td class="p-3 font-bold text-slate-900">${u.name || ""}</td>
                <td class="p-3">${getUserClass(u)}</td>
                <td class="p-3"><span class="bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded font-bold">${u.tier || ""}</span></td>
                <td class="p-3 font-mono text-slate-700">${passwordDisplay}</td>
                <td class="p-3 text-right">${actionCell}</td>
            </tr>
        `;
    }).join("") || `<tr><td colspan="6" class="p-4 text-center text-slate-400">Tiada ahli sepadan</td></tr>`;
}

function showApp() {
    document.getElementById("loginView").classList.add("hidden");
    document.getElementById("appView").classList.remove("hidden");
    applyRoleUI();
    renderAll();
    syncMobileDrawerItems();
    switchTab("utama");
}

function renderAll() {
    renderUtama();
    renderSchedules();
    renderAttendanceAndMerit();
    renderAhli();
    syncMobileDrawerItems();
}

async function refreshAllData() {
    beginActionLoading();
    try {
        const [users, pagar, kantin, majlis, attendance, meritCurrent, meritLogs] = await Promise.all([
            fetchSheet(SHEETS.USERS),
            fetchSheet(SHEETS.PAGAR),
            fetchSheet(SHEETS.KANTIN),
            fetchSheet(SHEETS.MAJLIS),
            fetchSheet(SHEETS.ATTENDANCE),
            fetchSheet(SHEETS.MERIT_CURRENT),
            fetchSheet(SHEETS.MERIT_LOGS)
        ]);

        db.users = users;
        db.pagar = pagar;
        db.kantin = kantin;
        db.majlis = majlis;
        db.attendance = attendance;
        db.meritCurrent = meritCurrent;
        db.meritLogs = meritLogs;

        const syncEl = document.getElementById("syncStatus");
        if (syncEl) {
            syncEl.textContent = `Diselaraskan (${getNow24hHMS()})`;
        }

        if (currentUser) {
            renderAll();
        }
    } catch (err) {
        console.error(err);
        const syncEl = document.getElementById("syncStatus");
        if (syncEl) {
            syncEl.textContent = "Ralat penyelarasan Google Sheets";
        }
        openModuleModal("Ralat Penyegerakan", "Gagal memuatkan data daripada Google Sheets.");
    } finally {
        endActionLoading();
    }
}

function switchTab(tabName) {
    if (tabName === "ahli" && !isTeacher()) {
        openModuleModal("Akses Ditolak", "Halaman Ahli hanya tersedia untuk akaun Teacher.");
        return;
    }

    document.querySelectorAll(".nav-pill").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
        panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    document.querySelectorAll("input, textarea").forEach(el => {
        el.setAttribute("autocomplete", "off");
        el.setAttribute("maxlength", "150");
    });

    updateKantinLokasiOptions();

    const badge = document.getElementById("todayDateBadge");
    if (badge) {
        badge.textContent = new Date().toLocaleDateString("ms-MY", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    const pagarBadge = document.getElementById("pagarDateBadge");
    if (pagarBadge && badge) {
        pagarBadge.textContent = badge.textContent;
    }

    document.getElementById("loginForm").addEventListener("submit", handleLogin);
    document.getElementById("togglePasswordBtn").addEventListener("click", togglePasswordVisibility);
    document.getElementById("pagarForm").addEventListener("submit", addPagar);
    document.getElementById("kantinForm").addEventListener("submit", addKantin);
    document.getElementById("majlisForm").addEventListener("submit", addMajlis);
    document.getElementById("createUserForm").addEventListener("submit", handleCreateUserSubmit);
    document.getElementById("chooseUsersFileBtn")?.addEventListener("click", () => {
        document.getElementById("importUsersFileInput")?.click();
    });
    document.getElementById("importUsersFileInput")?.addEventListener("change", handleUserTemplateFileChange);
    document.getElementById("changeRankForm")?.addEventListener("submit", handleSaveNewRank);
    document.getElementById("changePasswordForm").addEventListener("submit", handleSaveNewPassword);
    document.getElementById("meritUpdateForm").addEventListener("submit", handleMeritUpdateSubmit);

    document.getElementById("meritPointsNumber")?.addEventListener("input", e => {
        e.target.value = e.target.value.replace(/[^\d]/g, "");
    });

    document.getElementById("meritReasonInput")?.addEventListener("input", e => {
        document.getElementById("meritReasonCount").textContent = `${e.target.value.length} / 150`;
    });

    document.getElementById("attendanceNoteInput")?.addEventListener("input", e => {
        document.getElementById("attendanceNoteCount").textContent = `${e.target.value.length} / 150`;
    });

    document.getElementById("ahliSearchInput")?.addEventListener("input", renderAhli);
    document.getElementById("ahliTierFilter")?.addEventListener("change", renderAhli);
    document.getElementById("ahliSortSelect")?.addEventListener("change", renderAhli);

    document.getElementById("attendanceSearchInput")?.addEventListener("input", renderAttendanceAndMerit);
    document.getElementById("attendanceStatusFilter")?.addEventListener("change", renderAttendanceAndMerit);
    document.getElementById("attendanceSortSelect")?.addEventListener("change", renderAttendanceAndMerit);

    document.getElementById("meritSearchInput")?.addEventListener("input", () => {
        meritLogCurrentPage = 1;
        renderAttendanceAndMerit();
    });
    document.getElementById("meritSortSelect")?.addEventListener("change", renderAttendanceAndMerit);

    document.querySelectorAll("#desktopNavCard .nav-pill").forEach(btn => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    const saved = localStorage.getItem("pengawas_user");
    if (saved) {
        const loader = document.getElementById("sessionLoadingView");
        if (loader) loader.classList.remove("hidden");
        try {
            currentUser = JSON.parse(saved);
            await refreshAllData();
            showApp();
        } catch (err) {
            console.error(err);
            localStorage.removeItem("pengawas_user");
        } finally {
            if (loader) loader.classList.add("hidden");
        }
    }
});

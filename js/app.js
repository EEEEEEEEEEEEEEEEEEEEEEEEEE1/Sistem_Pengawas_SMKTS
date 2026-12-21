function openModuleModal(title, body) {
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
        `ID: ${currentUser.id || "-"}\nNama: ${currentUser.name || "-"}\nKelas: ${currentUser.className || "-"}\nTier: ${currentUser.tier || "-"}`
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
    document.getElementById("changePasswordForm").classList.add("hidden");
    document.getElementById("newPasswordInput").value = "";
    document.getElementById("userActionModal").classList.remove("hidden");
}

function closeUserActionModal() {
    document.getElementById("userActionModal").classList.add("hidden");
    document.getElementById("changePasswordForm").classList.add("hidden");
}

function openChangePasswordBox() {
    if (!selectedUserForAction) return;
    const form = document.getElementById("changePasswordForm");
    form.classList.remove("hidden");
    document.getElementById("newPasswordInput").value = selectedUserForAction.password || "";
    document.getElementById("newPasswordInput").focus();
}

async function handleSaveNewPassword(e) {
    e.preventDefault();
    if (!isTeacher() || !selectedUserForAction) return;

    const newPw = document.getElementById("newPasswordInput").value.trim();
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

async function confirmDeleteUser() {
    if (!isTeacher() || !selectedUserForAction) return;
    const targetId = selectedUserForAction.id;
    const targetName = selectedUserForAction.name;

    try {
        await postSheet({
            sheet: SHEETS.USERS,
            action: "delete",
            id: targetId
        }, { holdUntilModal: true });
        db.users = (db.users || []).filter(u => String(u.id) !== String(targetId));
        closeConfirmDeleteUserModal();
        closeUserActionModal();
        selectedUserForAction = null;
        renderAhli();
        openModuleModal("Dipadamkan", `Pengguna ${targetName} (${targetId}) telah dipadamkan.`);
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

    const filtered = sortByField(
        users.filter(u => {
            const tier = String(u.tier || "");
            const matchesTier = selectedTier === "ALL" || tier.toLowerCase() === selectedTier.toLowerCase();
            const matchesQuery =
                !query ||
                String(u.id || "").toLowerCase().includes(query) ||
                String(u.name || "").toLowerCase().includes(query) ||
                String(u.className || "").toLowerCase().includes(query) ||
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
                <td class="p-3">${u.className || ""}</td>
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
    switchTab("utama");
}

function renderAll() {
    renderUtama();
    renderSchedules();
    renderAttendanceAndMerit();
    renderAhli();
}

async function refreshAllData() {
    try {
        await loadAllData();
        renderAll();
    } catch (err) {
        console.error(err);
        openModuleModal("Ralat Penyegerakan", "Gagal memuatkan data daripada Google Sheets.");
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
    });

    const badge = document.getElementById("todayDateBadge");
    if (badge) {
        badge.textContent = new Date().toLocaleDateString("ms-MY", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    document.getElementById("loginForm").addEventListener("submit", handleLogin);
    document.getElementById("togglePasswordBtn").addEventListener("click", togglePasswordVisibility);
    document.getElementById("kantinForm").addEventListener("submit", addKantin);
    document.getElementById("pagarForm").addEventListener("submit", addPagar);
    document.getElementById("majlisForm").addEventListener("submit", addMajlis);
    document.getElementById("changePasswordForm").addEventListener("submit", handleSaveNewPassword);
    document.getElementById("meritUpdateForm").addEventListener("submit", handleMeritUpdateSubmit);

    document.getElementById("meritPointsNumber")?.addEventListener("input", e => {
        e.target.value = e.target.value.replace(/[^\d]/g, "");
    });

    document.getElementById("attendanceNoteInput")?.addEventListener("input", e => {
        document.getElementById("attendanceNoteCount").textContent = `${e.target.value.length} / 50`;
    });

    document.getElementById("ahliSearchInput")?.addEventListener("input", renderAhli);
    document.getElementById("ahliTierFilter")?.addEventListener("change", renderAhli);
    document.getElementById("ahliSortSelect")?.addEventListener("change", renderAhli);

    document.getElementById("attendanceSearchInput")?.addEventListener("input", renderAttendanceAndMerit);
    document.getElementById("attendanceStatusFilter")?.addEventListener("change", renderAttendanceAndMerit);
    document.getElementById("attendanceSortSelect")?.addEventListener("change", renderAttendanceAndMerit);

    document.getElementById("meritSearchInput")?.addEventListener("input", renderAttendanceAndMerit);
    document.getElementById("meritSortSelect")?.addEventListener("change", renderAttendanceAndMerit);

    document.querySelectorAll(".nav-pill").forEach(btn => {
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

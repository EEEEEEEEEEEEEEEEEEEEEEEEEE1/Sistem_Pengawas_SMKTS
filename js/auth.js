function isTeacher() {
    return currentUser && String(currentUser.tier || "").trim().toLowerCase() === "teacher";
}

function isStudentOrMt(user) {
    const tier = String(user?.tier || "").trim().toLowerCase();
    return tier === "prefect" || tier.includes("mt");
}

function canEditSchedules() {
    if (!currentUser) return false;
    const tier = String(currentUser.tier || "").trim().toLowerCase();
    return tier === "teacher" || tier.includes("mt");
}

function getOwnAttendanceStatus() {
    if (!currentUser) return "N/A";
    const row = (Array.isArray(db.attendance) ? db.attendance : []).find(
        r => String(r.id || "").trim() === String(currentUser.id || "").trim()
    );
    const st = String(row?.status || "N/A").trim();
    return st || "N/A";
}

function canSelfCheckIn() {
    if (!currentUser || !isStudentOrMt(currentUser)) return false;
    return getOwnAttendanceStatus().toUpperCase() === "N/A";
}

function setLoginLoading(isLoading) {
    const spinner = document.getElementById("loginSpinner");
    const btnText = document.getElementById("loginBtnText");
    const btn = document.getElementById("loginBtn");
    if (spinner) spinner.classList.toggle("hidden", !isLoading);
    if (btnText) btnText.textContent = isLoading ? "Logging in..." : "Log In";
    if (btn) btn.disabled = isLoading;
}

function quickFill(id, pw) {
    const idInput = document.getElementById("loginId");
    const pwInput = document.getElementById("loginPassword");
    if (idInput) idInput.value = id;
    if (pwInput) pwInput.value = pw;
    document.getElementById("loginError").classList.add("hidden");
}

function togglePasswordVisibility() {
    const input = document.getElementById("loginPassword");
    const icon = document.getElementById("passwordEyeIcon");
    if (!input || !icon) return;
    if (input.type === "password") {
        input.type = "text";
        icon.classList.replace("fa-eye", "fa-eye-slash");
    } else {
        input.type = "password";
        icon.classList.replace("fa-eye-slash", "fa-eye");
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const id = document.getElementById("loginId").value.trim();
    const password = document.getElementById("loginPassword").value.trim();
    const errorEl = document.getElementById("loginError");
    const errorText = document.getElementById("loginErrorText");

    errorEl.classList.add("hidden");
    setLoginLoading(true);

    try {
        await loadAllData();
        const user = (Array.isArray(db.users) ? db.users : []).find(
            u => String(u.id ?? "").trim() === id && String(u.password ?? "").trim() === password
        );

        if (!user) {
            errorText.textContent = "ID / Password incorrect";
            errorEl.classList.remove("hidden");
            return;
        }

        currentUser = user;
        localStorage.setItem("pengawas_user", JSON.stringify(user));
        showApp();
    } catch (err) {
        console.error(err);
        errorText.textContent = "Unable to connect to Google Sheets. Check APPS_SCRIPT_URL.";
        errorEl.classList.remove("hidden");
    } finally {
        setLoginLoading(false);
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem("pengawas_user");
    document.getElementById("appView").classList.add("hidden");
    document.getElementById("loginView").classList.remove("hidden");
    document.getElementById("loginPassword").value = "";
}

function applyRoleUI() {
    const tierLabel = currentUser.tier || "Prefect";
    document.getElementById("userDisplayName").textContent = currentUser.name || "";
    document.getElementById("userDisplayTier").textContent = tierLabel;
    document.getElementById("profileName").textContent = currentUser.name || "";
    document.getElementById("profileClass").textContent = `Kelas: ${currentUser.className || "-"}`;
    document.getElementById("profileTierBadge").textContent = tierLabel;

    const teacherAccess = isTeacher();
    const selfBtn = document.getElementById("selfAttendanceBtn");
    const selfBtnLabel = document.getElementById("selfAttendanceBtnLabel");
    const ahliBtn = document.getElementById("ahliTabBtn");
    const meritScope = document.getElementById("meritScopeLabel");

    if (ahliBtn) ahliBtn.classList.toggle("hidden", !teacherAccess);

    if (selfBtn) {
        const showSelf = isStudentOrMt(currentUser);
        selfBtn.classList.toggle("hidden", !showSelf);
        if (showSelf) {
            const allowed = canSelfCheckIn();
            selfBtn.disabled = !allowed;
            selfBtn.classList.toggle("opacity-60", !allowed);
            selfBtn.classList.toggle("cursor-not-allowed", !allowed);
            selfBtn.classList.toggle("cursor-pointer", allowed);
            if (selfBtnLabel) {
                selfBtnLabel.textContent = allowed ? "Kehadiran" : `Terkunci (${getOwnAttendanceStatus()})`;
            }
            selfBtn.title = allowed
                ? "Tandakan kehadiran anda"
                : "Sudah disemak. Hubungi guru (admin) secara bersemuka untuk ubah.";
        }
    }

    if (meritScope) meritScope.textContent = teacherAccess ? "Akses Guru Sahaja" : "Rekod Merit Anda Sahaja";

    document.querySelectorAll(".teacher-only").forEach(el => {
        el.classList.toggle("hidden", !teacherAccess);
    });

    document.querySelectorAll(".mt-only").forEach(el => {
        el.classList.toggle("hidden", !canEditSchedules());
    });
}

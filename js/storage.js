let actionLoadingCount = 0;
let holdLoadingForModal = false;

function syncActionLoadingUI() {
    const el = document.getElementById("actionLoadingView");
    if (!el) return;
    const shouldShow = actionLoadingCount > 0 || holdLoadingForModal;
    el.classList.toggle("hidden", !shouldShow);
}

function setActionLoading(show, options = {}) {
    if (show) {
        actionLoadingCount += 1;
        if (options.holdUntilModal) {
            holdLoadingForModal = true;
        }
    } else {
        actionLoadingCount = Math.max(0, actionLoadingCount - 1);
    }
    syncActionLoadingUI();
}

function releaseModalLoadingHold() {
    holdLoadingForModal = false;
    syncActionLoadingUI();
}

document.addEventListener("infomodal:opened", () => {
    releaseModalLoadingHold();
});

function getNow24hHMS() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
}

function formatTime24hHMS(val) {
    if (!val) return "";
    const raw = String(val).trim();
    const m24 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
    if (m24) {
        return `${String(Math.min(23, Number(m24[1]))).padStart(2, "0")}:${String(Math.min(59, Number(m24[2]))).padStart(2, "0")}:${String(Math.min(59, Number(m24[3] || 0))).padStart(2, "0")}`;
    }
    const m12 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(raw);
    if (m12) {
        let hr = Number(m12[1]) % 12;
        if (m12[4].toUpperCase() === "PM") hr += 12;
        return `${String(hr).padStart(2, "0")}:${String(Number(m12[2])).padStart(2, "0")}:${String(Number(m12[3] || 0)).padStart(2, "0")}`;
    }
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
    }
    return raw;
}

async function fetchSheet(sheetName) {
    const res = await fetch(`${APPS_SCRIPT_URL}?sheet=${encodeURIComponent(sheetName)}`);
    if (!res.ok) throw new Error(`Failed to fetch ${sheetName}`);
    return await res.json();
}

async function postSheet(payload, options = {}) {
    const holdUntilModal = Boolean(options.holdUntilModal);
    setActionLoading(true, { holdUntilModal });
    let handedOffToModal = false;

    try {
        const res = await fetch(APPS_SCRIPT_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error("Failed to save to Google Sheets");
        const data = await res.json();
        handedOffToModal = holdUntilModal;
        return data;
    } finally {
        setActionLoading(false);
        if (!handedOffToModal) {
            releaseModalLoadingHold();
        }
    }
}

async function loadAllData() {
    const statusEl = document.getElementById("syncStatus");
    if (statusEl) statusEl.textContent = "Menyelaraskan data...";

    const [users, kantin, pagar, majlis, attendance, meritLogs, meritCurrent] = await Promise.all([
        fetchSheet(SHEETS.USERS),
        fetchSheet(SHEETS.KANTIN),
        fetchSheet(SHEETS.PAGAR),
        fetchSheet(SHEETS.MAJLIS),
        fetchSheet(SHEETS.ATTENDANCE),
        fetchSheet(SHEETS.MERIT_LOGS),
        fetchSheet(SHEETS.MERIT_CURRENT)
    ]);

    db = { users, kantin, pagar, majlis, attendance, meritLogs, meritCurrent };

    if (statusEl) {
        statusEl.textContent = `Diselaraskan (${getNow24hHMS()})`;
    }
}

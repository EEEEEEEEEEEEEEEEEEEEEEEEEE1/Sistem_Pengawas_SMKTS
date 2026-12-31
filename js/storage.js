let actionLoadingCount = 0;
let holdLoadingUntilModal = false;
let pendingReleaseTimer = null;

function updateActionLoadingOverlay() {
    const overlay = document.getElementById("actionLoadingView");
    if (!overlay) return;
    const shouldShow = actionLoadingCount > 0 || holdLoadingUntilModal;
    overlay.classList.toggle("hidden", !shouldShow);
}

function setActionLoadingMessage(msg = "Loading") {
    const textEl = document.getElementById("actionLoadingText");
    if (textEl) textEl.textContent = msg;
}

function beginActionLoading(msg = "Loading") {
    if (pendingReleaseTimer) {
        clearTimeout(pendingReleaseTimer);
        pendingReleaseTimer = null;
    }
    setActionLoadingMessage(msg);
    actionLoadingCount += 1;
    updateActionLoadingOverlay();
}

function endActionLoading() {
    actionLoadingCount = Math.max(0, actionLoadingCount - 1);
    updateActionLoadingOverlay();
}

function releaseModalLoadingHold() {
    holdLoadingUntilModal = false;
    if (pendingReleaseTimer) {
        clearTimeout(pendingReleaseTimer);
        pendingReleaseTimer = null;
    }
    updateActionLoadingOverlay();
}

document.addEventListener("infomodal:opened", () => {
    releaseModalLoadingHold();
});

function formatTime24hHMS(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === "") return "";
    const s = String(rawVal).trim();

    const m24 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
    if (m24) {
        const hh = String(Math.min(23, Number(m24[1]))).padStart(2, "0");
        const mm = String(Math.min(59, Number(m24[2]))).padStart(2, "0");
        const ss = String(Math.min(59, Number(m24[3] || 0))).padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }

    const m12 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(s);
    if (m12) {
        let hr = Number(m12[1]) % 12;
        if (m12[4].toUpperCase() === "PM") hr += 12;
        const hh = String(hr).padStart(2, "0");
        const mm = String(Number(m12[2])).padStart(2, "0");
        const ss = String(Number(m12[3] || 0)).padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }

    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
        const hh = String(parsed.getHours()).padStart(2, "0");
        const mm = String(parsed.getMinutes()).padStart(2, "0");
        const ss = String(parsed.getSeconds()).padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }

    return s;
}

function getNow24hHMS() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
}

function getTodayDateString() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

async function fetchSheet(sheetName) {
    if (!APPS_SCRIPT_URL) {
        throw new Error("APPS_SCRIPT_URL is not configured");
    }
    const url = `${APPS_SCRIPT_URL}?sheet=${encodeURIComponent(sheetName)}`;
    const res = await fetch(url, { method: "GET", cache: "no-store" });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${sheetName}`);
    }
    const json = await res.json();
    if (json && json.ok === false) {
        throw new Error(json.error || `Failed fetching ${sheetName}`);
    }
    if (Array.isArray(json)) return json;
    if (Array.isArray(json?.data)) return json.data;
    if (Array.isArray(json?.rows)) return json.rows;
    return [];
}

async function postSheet(payload, options = {}) {
    if (!APPS_SCRIPT_URL) {
        throw new Error("APPS_SCRIPT_URL is not configured");
    }

    const holdUntilModal = Boolean(options.holdUntilModal);
    const loadingMsg = options.loadingText || "Loading";

    beginActionLoading(loadingMsg);
    if (holdUntilModal) {
        holdLoadingUntilModal = true;
    }

    try {
        const res = await fetch(APPS_SCRIPT_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} posting to ${payload.sheet || "sheet"}`);
        }
        const text = await res.text();
        let json = {};
        try {
            json = text ? JSON.parse(text) : {};
        } catch (_) {
            json = { ok: true };
        }
        if (json && json.ok === false) {
            throw new Error(json.error || "Apps Script returned ok:false");
        }
        return json;
    } catch (err) {
        if (holdUntilModal) {
            releaseModalLoadingHold();
        }
        throw err;
    } finally {
        endActionLoading();
        if (holdUntilModal && holdLoadingUntilModal) {
            pendingReleaseTimer = setTimeout(() => {
                releaseModalLoadingHold();
            }, 3000);
        }
    }
}

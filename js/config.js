const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyOCFslMw_qfHzOxx64u5VORp26WD78tG6eWKwcstY1wFTj2C239jlLPH4EOy7jCUIynA/exec";

// Set image URL for Utama page; leave empty ("") to display placeholder
const UTAMA_IMAGE_URL = "";

const SHEETS = {
    USERS: "Users",
    KANTIN: "Kantin",
    PAGAR: "Pagar",
    MAJLIS: "Majlis",
    ATTENDANCE: "Attendance",
    MERIT_LOGS: "MeritLogs",
    MERIT_CURRENT: "MeritCurrent"
};

let currentUser = null;
let selectedUserForAction = null;
let selectedAttendanceUser = null;

let db = {
    users: [],
    kantin: [],
    pagar: [],
    majlis: [],
    attendance: [],
    meritLogs: [],
    meritCurrent: []
};

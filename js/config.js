const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzHKokD17Ls_TlWtsVN6HMmYmR3gKXeR04lwWxHWg5wsM06Cc9dIeFLpzku3JSGYDZ4Qw/exec";
const UTAMA_IMAGE_URL = "";

const SHEETS = {
    USERS: "Users",
    USER_TEMPLATE: "UserTemplate",
    PAGAR: "JadualPagi",
    KANTIN: "JadualRehat",
    MAJLIS: "JadualMajlis",
    ATTENDANCE: "Attendance",
    MERIT_CURRENT: "MeritCurrent",
    MERIT_LOGS: "MeritLogs",
    PAGI_PRINT: "PagiPrint",
    REHAT_PRINT: "RehatPrint",
    ATTENDANCE_PRINT: "AttendancePrint"
};

const db = {
    users: [],
    pagar: [],
    kantin: [],
    majlis: [],
    attendance: [],
    meritCurrent: [],
    meritLogs: []
};

let currentUser = null;
let selectedUserForAction = null;
let selectedAttendanceUser = null;
let meritLogCurrentPage = 1;
const MERIT_LOG_PAGE_SIZE = 10;

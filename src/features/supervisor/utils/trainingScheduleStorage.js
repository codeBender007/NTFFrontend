import { applyUserLocalOverrides } from "@/features/lms/utils/userUtils.js";
import {
  SUPERVISOR_SYNC_EVENT,
  doEmployeesMatch,
} from "./supervisorSyncStorage.js";

export const TRAINING_SCHEDULE_STORAGE_KEY =
  "ntf_training_schedule_sheets_v1";

const normPay = (val) =>
  String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const sanitizeScheduleSheet = (sheet) => {
  if (!sheet || typeof sheet !== "object") return sheet;
  const rows = Array.isArray(sheet.rows)
    ? sheet.rows.map((r) => {
        if (!r || typeof r !== "object") return r;
        if (r.isHodSigned === true) {
          return r;
        }
        return {
          ...r,
          signHod: "",
          hodSignature: "",
          hodPayCode: "",
          hodSignedName: "",
          hodSignedAt: null,
          isHodSigned: false,
        };
      })
    : [];
  return { ...sheet, rows };
};

const readSchedulesArray = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TRAINING_SCHEDULE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(sanitizeScheduleSheet) : [];
  } catch {
    return [];
  }
};

const writeSchedulesArray = (list, detail = {}) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      TRAINING_SCHEDULE_STORAGE_KEY,
      JSON.stringify(Array.isArray(list) ? list : [])
    );
    window.dispatchEvent(new CustomEvent(SUPERVISOR_SYNC_EVENT, { detail }));
  } catch (err) {
    console.warn("[trainingScheduleStorage] Failed to save:", err);
  }
};

export const getStoredTrainingSchedules = () => readSchedulesArray();

export const sendTrainingScheduleSheet = ({
  details = {},
  rows = [],
  departmentName = "",
  departmentId = null,
  supervisorName = "Supervisor",
}) => {
  const nowIso = new Date().toISOString();
  const cleanRows = (Array.isArray(rows) ? rows : [])
    .filter(
      (r) =>
        r &&
        (String(r.participant || "").trim() !== "" ||
          String(r.payCode || "").trim() !== "")
    )
    .map((r) => ({
      ...r,
      employeeId: r.employeeId ?? r.id ?? null,
      payCode: String(r.payCode || "").trim(),
      participant: String(r.participant || r.empName || r.name || "").trim(),
      department: String(r.department || departmentName || "").trim(),
      designation: String(r.designation || "").trim(),
      signHod: "",
      hodSignature: "",
      hodPayCode: "",
      hodSignedName: "",
      hodSignedAt: null,
      isHodSigned: false,
      signParticipants: String(r.signParticipants || "").trim(),
      signedName: String(r.signedName || "").trim(),
      signedAt: r.signedAt || null,
      isSigned: Boolean(r.isSigned),
    }));

  const sheetRecord = {
    id: `ts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    department: departmentName,
    departmentId,
    sentBy: supervisorName,
    sentAt: nowIso,
    status: "Sent",
    details: { ...details },
    rows: cleanRows,
  };

  const existing = readSchedulesArray();
  const next = [sheetRecord, ...existing];
  writeSchedulesArray(next, {
    type: "training-schedule-sent",
    sheetId: sheetRecord.id,
  });
  return sheetRecord;
};

export const getTrainingSchedulesForEmployee = (user) => {
  if (!user) return [];
  const all = readSchedulesArray();
  return all
    .filter((sheet) => sheet && sheet.status === "Sent")
    .map((sheet) => {
      const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
      const ownIndex = rows.findIndex((r) => doEmployeesMatch(r, user));
      if (ownIndex === -1) return null;
      return {
        ...sheet,
        ownRowIndex: ownIndex,
        ownRow: rows[ownIndex],
      };
    })
    .filter(Boolean);
};

export const lookupEmployeeByPaycode = (payCodeInput, extraUsers = []) => {
  const targetPay = normPay(payCodeInput);
  if (!targetPay) return null;

  let localUsersV2 = [];
  try {
    if (typeof window !== "undefined") {
      const rawV2 = localStorage.getItem("lms_users_v2");
      const parsedV2 = rawV2 ? JSON.parse(rawV2) : [];
      if (Array.isArray(parsedV2)) localUsersV2 = parsedV2;
    }
  } catch {
    localUsersV2 = [];
  }

  const combined = [
    ...applyUserLocalOverrides(Array.isArray(extraUsers) ? extraUsers : []),
    ...localUsersV2,
  ];

  const matched = combined.find(
    (u) =>
      u &&
      typeof u === "object" &&
      normPay(u.payCode ?? u.paycode ?? u.pay_code) === targetPay
  );

  if (!matched) return null;
  return {
    matchedUser: matched,
    empName: matched.empName || matched.name || matched.username || "",
    payCode: matched.payCode || String(payCodeInput).trim(),
  };
};

export const signTrainingScheduleParticipant = (
  sheetId,
  loggedInUser,
  enteredPaycode,
  extraUsers = []
) => {
  const cleanEntered = String(enteredPaycode || "").trim();
  const enteredNorm = normPay(cleanEntered);
  if (!enteredNorm) {
    return { ok: false, error: "Please enter your paycode." };
  }

  const loggedInPayNorm = normPay(
    loggedInUser?.payCode ?? loggedInUser?.paycode ?? loggedInUser?.pay_code
  );
  if (loggedInPayNorm && enteredNorm !== loggedInPayNorm) {
    return {
      ok: false,
      error: "Entered paycode does not match your logged-in employee paycode.",
    };
  }

  const lookup = lookupEmployeeByPaycode(cleanEntered, [
    ...(Array.isArray(extraUsers) ? extraUsers : []),
    ...(loggedInUser ? [loggedInUser] : []),
  ]);

  if (!lookup) {
    return {
      ok: false,
      error: "No employee record found for the entered paycode.",
    };
  }

  const all = readSchedulesArray();
  const nowIso = new Date().toISOString();
  let updatedSheet = null;

  const next = all.map((sheet) => {
    if (String(sheet.id) !== String(sheetId)) return sheet;
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const nextRows = rows.map((r) => {
      if (!doEmployeesMatch(r, loggedInUser)) return r;
      return {
        ...r,
        signParticipants: lookup.payCode || cleanEntered,
        signedName: lookup.empName,
        signedAt: nowIso,
        isSigned: true,
      };
    });
    updatedSheet = { ...sheet, rows: nextRows };
    return updatedSheet;
  });

  if (!updatedSheet) {
    return { ok: false, error: "Training Schedule sheet not found." };
  }

  writeSchedulesArray(next, {
    type: "training-schedule-signed",
    sheetId,
    payCode: lookup.payCode,
  });

  return {
    ok: true,
    sheet: updatedSheet,
    signedName: lookup.empName,
    payCode: lookup.payCode,
  };
};

export const getTrainingSchedulesForHod = (hodUser) => {
  if (!hodUser) return [];
  const hodDeptName = String(
    hodUser.departmentName || hodUser.department || ""
  )
    .trim()
    .toLowerCase();
  const hodDeptId =
    hodUser.departmentId != null && String(hodUser.departmentId).trim() !== ""
      ? String(hodUser.departmentId).trim()
      : "";

  const matchesHodDept = (record) => {
    if (!hodDeptName && !hodDeptId) return true;
    const rDept = String(record?.departmentName || record?.department || "")
      .trim()
      .toLowerCase();
    const rDeptId =
      record?.departmentId != null && String(record.departmentId).trim() !== ""
        ? String(record.departmentId).trim()
        : "";
    return (
      (hodDeptName && rDept && rDept === hodDeptName) ||
      (hodDeptId && rDeptId && rDeptId === hodDeptId)
    );
  };

  const all = readSchedulesArray();
  return all
    .filter((sheet) => sheet && sheet.status === "Sent")
    .map((sheet) => {
      const sheetDeptMatches = matchesHodDept(sheet);
      const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
      const signedRows = rows.filter(
        (r) => r && r.isSigned === true && (sheetDeptMatches || matchesHodDept(r))
      );
      if (signedRows.length === 0) return null;
      return {
        ...sheet,
        signedRows,
      };
    })
    .filter(Boolean);
};

export const signTrainingScheduleHod = (
  sheetId,
  rowTarget,
  loggedInHod,
  enteredPaycode,
  extraUsers = []
) => {
  const cleanEntered = String(enteredPaycode || "").trim();
  const enteredNorm = normPay(cleanEntered);
  if (!enteredNorm) {
    return { ok: false, error: "Please enter your HOD paycode." };
  }

  const hodPayNorm = normPay(
    loggedInHod?.payCode ?? loggedInHod?.paycode ?? loggedInHod?.pay_code
  );
  if (hodPayNorm && enteredNorm !== hodPayNorm) {
    return {
      ok: false,
      error: "Entered paycode does not match your logged-in HOD paycode.",
    };
  }

  const lookup = lookupEmployeeByPaycode(cleanEntered, [
    ...(Array.isArray(extraUsers) ? extraUsers : []),
    ...(loggedInHod ? [loggedInHod] : []),
  ]);

  if (!lookup) {
    return {
      ok: false,
      error: "No HOD user record found for the entered paycode.",
    };
  }

  const all = readSchedulesArray();
  const nowIso = new Date().toISOString();
  let updatedSheet = null;

  const next = all.map((sheet) => {
    if (String(sheet.id) !== String(sheetId)) return sheet;
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const nextRows = rows.map((r) => {
      if (!r || !r.isSigned || !doEmployeesMatch(r, rowTarget)) return r;
      const resolvedPay = lookup.payCode || cleanEntered;
      const resolvedName = lookup.empName;
      return {
        ...r,
        isHodSigned: true,
        hodPayCode: resolvedPay,
        hodSignedName: resolvedName,
        hodSignedAt: nowIso,
        signHod: `${resolvedName} (${resolvedPay})`,
      };
    });
    updatedSheet = { ...sheet, rows: nextRows };
    return updatedSheet;
  });

  if (!updatedSheet) {
    return { ok: false, error: "Training Schedule sheet not found." };
  }

  writeSchedulesArray(next, {
    type: "training-schedule-hod-signed",
    sheetId,
    hodPayCode: lookup.payCode,
  });

  return {
    ok: true,
    sheet: updatedSheet,
    hodSignedName: lookup.empName,
    hodPayCode: lookup.payCode,
  };
};

import { getDaysSinceJoining } from "@/features/lms/utils/traineeUtils.js";
import { saveUserLocalOverride } from "@/features/lms/utils/userUtils.js";
import {
  SUPERVISOR_SYNC_EVENT,
  doEmployeesMatch,
} from "./supervisorSyncStorage.js";

export const L2_DAY_SHEETS_STORAGE_KEY = "ntf_supervisor_l2_day_sheets_v1";

const normText = (val) =>
  String(val ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const normPay = (val) =>
  String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export const normalizeDay4To10 = (dayInput) => {
  const match = String(dayInput ?? "").match(/(\d+)/);
  const num = match ? Number(match[1]) : 4;
  if (num >= 4 && num <= 10) return num;
  return 4;
};

export const getUserDay4To10Number = (user) => {
  if (!user || typeof user !== "object") return null;
  const diffDays = getDaysSinceJoining(
    user.dateOfJoining || user.date_of_joining || user.joiningDate
  );
  if (diffDays === null || diffDays < 3 || diffDays > 9) return null;
  return diffDays + 1; // diffDays 3 -> Day 4, ..., diffDays 9 -> Day 10
};

export const getL2SheetRecordKey = (user, dayNumber) => {
  const dayNum = normalizeDay4To10(dayNumber);
  const pay = normPay(user?.payCode ?? user?.paycode ?? user?.pay_code);
  if (pay) return `pay_${pay}_day${dayNum}`;
  const name = normText(user?.empName ?? user?.emp_name ?? user?.name);
  if (name) return `name_${name}_day${dayNum}`;
  if (user?.id != null) return `id_${String(user.id).trim()}_day${dayNum}`;
  return `unknown_day${dayNum}`;
};

export const getL2DaySheetsMap = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(L2_DAY_SHEETS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

export const getL2DaySheetForUser = (user, dayNumber) => {
  if (!user) return null;
  const dayNum = normalizeDay4To10(dayNumber);
  const map = getL2DaySheetsMap();
  const directKey = getL2SheetRecordKey(user, dayNum);
  if (map[directKey]) return map[directKey];

  return (
    Object.values(map).find(
      (entry) =>
        entry &&
        Number(entry.dayNumber) === dayNum &&
        doEmployeesMatch(entry, user)
    ) || null
  );
};

export const getSheetDayForCellKey = (cellKey) => {
  const str = String(cellKey || "");
  const dayMatch = str.match(/_day([1-7])$/);
  if (dayMatch) return Number(dayMatch[1]);
  const gridMatch = str.match(/^\d+_(\d+)$/);
  if (gridMatch) {
    const colIdx = Number(gridMatch[1]);
    return Math.floor(colIdx / 10) + 1;
  }
  return null;
};

export const getCumulativeL2SheetDataForUser = (user) => {
  if (!user) return null;
  const map = getL2DaySheetsMap();
  const userRecords = Object.values(map)
    .filter((entry) => entry && doEmployeesMatch(entry, user))
    .sort((a, b) => Number(a.dayNumber || 0) - Number(b.dayNumber || 0));

  if (userRecords.length === 0) return null;

  const merged = {
    category: "",
    judgement: {},
    answers: {},
    details: {},
    dayDates: {},
    gridCells: {},
    actionRows: null,
    approvals: {},
  };

  userRecords.forEach((rec) => {
    const sd = rec?.sheetData || {};
    const recSheetDay = normalizeDay4To10(rec.dayNumber) - 3;

    if (sd.category) merged.category = sd.category;
    if (sd.judgement) merged.judgement = { ...merged.judgement, ...sd.judgement };
    if (sd.answers) merged.answers = { ...merged.answers, ...sd.answers };
    if (sd.details) merged.details = { ...merged.details, ...sd.details };
    if (Array.isArray(sd.actionRows)) merged.actionRows = sd.actionRows;
    if (sd.approvals) merged.approvals = { ...merged.approvals, ...sd.approvals };

    if (sd.dayDates && typeof sd.dayDates === "object") {
      if (sd.dayDates[recSheetDay] !== undefined) {
        merged.dayDates[recSheetDay] = sd.dayDates[recSheetDay];
      }
      if (sd.dayDates[String(recSheetDay)] !== undefined) {
        merged.dayDates[recSheetDay] = sd.dayDates[String(recSheetDay)];
      }
    }

    if (sd.gridCells && typeof sd.gridCells === "object") {
      Object.entries(sd.gridCells).forEach(([cellKey, val]) => {
        if (getSheetDayForCellKey(cellKey) === recSheetDay) {
          merged.gridCells[cellKey] = val;
        }
      });
    }
  });

  return merged;
};

export const saveL2DaySheetForUser = (
  user,
  dayNumber,
  sheetData = {},
  supervisorName = "Supervisor"
) => {
  if (!user) return null;
  const dayNum = normalizeDay4To10(dayNumber);
  const activeSheetDay = dayNum - 3; // Day 4 -> 1, ..., Day 10 -> 7
  const key = getL2SheetRecordKey(user, dayNum);
  const map = getL2DaySheetsMap();
  const nowIso = new Date().toISOString();

  // Preserve locked columns from prior cumulative submissions
  const priorCumulative = getCumulativeL2SheetDataForUser(user) || {};
  const preservedGridCells = { ...(priorCumulative.gridCells || {}) };
  if (sheetData?.gridCells && typeof sheetData.gridCells === "object") {
    Object.entries(sheetData.gridCells).forEach(([cellKey, val]) => {
      if (getSheetDayForCellKey(cellKey) === activeSheetDay) {
        preservedGridCells[cellKey] = val;
      }
    });
  }

  const preservedDayDates = { ...(priorCumulative.dayDates || {}) };
  if (sheetData?.dayDates && typeof sheetData.dayDates === "object") {
    const incomingDate =
      sheetData.dayDates[activeSheetDay] ??
      sheetData.dayDates[String(activeSheetDay)];
    if (incomingDate !== undefined) {
      preservedDayDates[activeSheetDay] = incomingDate;
    }
  }

  const sanitizedSheetData = {
    ...sheetData,
    dayDates: preservedDayDates,
    gridCells: preservedGridCells,
  };

  const record = {
    key,
    dayKey: `day${dayNum}`,
    dayNumber: dayNum,
    sheetDay: activeSheetDay,
    employeeId: user.id ?? null,
    id: user.id ?? null,
    payCode: user.payCode || "",
    cardNo: user.cardNo || user.cardNumber || "",
    empName: user.empName || user.name || "",
    name: user.name || user.empName || "",
    department: user.department || "",
    subDepartment: user.subDepartment || "",
    line: user.line || "",
    machine: user.machine || "",
    designation: user.designation || "",
    status: "Submitted",
    isSubmitted: true,
    submittedAt: nowIso,
    submittedBy: supervisorName,
    sheetData: sanitizedSheetData,
  };

  const nextMap = {
    ...map,
    [key]: record,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(L2_DAY_SHEETS_STORAGE_KEY, JSON.stringify(nextMap));
      window.dispatchEvent(
        new CustomEvent(SUPERVISOR_SYNC_EVENT, {
          detail: { type: "l2-day-sheet-saved", key, dayNumber: dayNum },
        })
      );
    } catch (err) {
      console.warn("[l2DaySheetStorage] Failed to save L2 day sheet:", err);
    }
  }

  return record;
};

export const getUserL2TrainingProgress = (user) => {
  const diffDays = getDaysSinceJoining(
    user?.dateOfJoining || user?.date_of_joining || user?.joiningDate
  );
  const calculatedDay = diffDays !== null && diffDays >= 0 ? diffDays + 1 : null;
  const map = getL2DaySheetsMap();
  const userSheets = Object.values(map).filter(
    (entry) => entry && doEmployeesMatch(entry, user)
  );
  const submittedDaySet = new Set(
    userSheets.map((s) => Number(s.dayNumber)).filter((n) => n >= 4 && n <= 10)
  );
  const isL2Completed = Boolean(
    user?.isL2Completed === true ||
      String(user?.l2TrainingStatus || "").trim().toLowerCase() ===
        "training completed" ||
      /^level\s*2$/i.test(String(user?.skillLevel || "").trim()) ||
      String(user?.skillLevel || "").trim() === "2"
  );
  const isDay10Reached = calculatedDay !== null && calculatedDay >= 10;
  const isDay10SheetSubmitted = submittedDaySet.has(10);
  const isEligibleForL2List =
    isL2Completed ||
    (calculatedDay !== null && calculatedDay >= 4) ||
    submittedDaySet.size > 0;

  return {
    calculatedDay,
    submittedDaysCount: submittedDaySet.size,
    submittedDaySet,
    isDay10Reached,
    isDay10SheetSubmitted,
    isL2Completed,
    isEligibleForL2List,
    canMarkCompleted: !isL2Completed && isDay10Reached && isDay10SheetSubmitted,
  };
};

export const markUserL2TrainingCompleted = (
  user,
  supervisorName = "Supervisor"
) => {
  if (!user || typeof user !== "object") return null;
  const nowIso = new Date().toISOString();
  const updatedUser = {
    ...user,
    skillLevel: "Level 2",
    l2TrainingStatus: "Training Completed",
    isL2Completed: true,
    l2CompletedAt: nowIso,
    l2CompletedBy: supervisorName,
    updatedAt: nowIso,
  };

  // Update in place inside lms_users_v2 if present (never creating a duplicate)
  if (typeof window !== "undefined") {
    try {
      const rawV2 = localStorage.getItem("lms_users_v2");
      const parsedV2 = rawV2 ? JSON.parse(rawV2) : null;
      if (Array.isArray(parsedV2)) {
        let touched = false;
        const nextV2 = parsedV2.map((row) => {
          if (!row || typeof row !== "object") return row;
          if (doEmployeesMatch(row, user)) {
            touched = true;
            return {
              ...row,
              skillLevel: "Level 2",
              l2TrainingStatus: "Training Completed",
              isL2Completed: true,
              l2CompletedAt: nowIso,
              l2CompletedBy: supervisorName,
              updatedAt: nowIso,
            };
          }
          return row;
        });
        if (touched) {
          localStorage.setItem("lms_users_v2", JSON.stringify(nextV2));
        }
      }
    } catch (err) {
      console.warn("[l2DaySheetStorage] Could not update lms_users_v2:", err);
    }
  }

  // Persist into ntf_user_local_overrides so Users.jsx & Employee Portal hydrate Level 2 immediately
  saveUserLocalOverride(updatedUser);

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("ntf:user-updated", { detail: updatedUser })
    );
    window.dispatchEvent(
      new CustomEvent(SUPERVISOR_SYNC_EVENT, {
        detail: { type: "l2-training-completed", user: updatedUser },
      })
    );
  }

  return updatedUser;
};

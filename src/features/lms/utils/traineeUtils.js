import { USER_COLUMNS } from "./userSchema.js";
import { isUserInactive } from "./userUtils.js";
import { matchesHierarchyFilterValue } from "@/utils/hierarchyCascade";
import { matchesDateFilterRange } from "@/utils/dateFilterUtils";

export const TRAINEE_STORAGE_KEY = "ntf_lms_trainee_records_v1";

export const TRAINING_DAY_OPTIONS = ["Day 1", "Day 2", "Day 3"];
export const TRAINING_STATUS_OPTIONS = ["In Progress", "Completed"];

const PRIVILEGED_DESIGNATIONS = new Set([
  "supervisor",
  "admin",
  "super_admin",
  "superadmin",
  "super admin",
  "administrator",
]);

/**
 * Generates a stable lookup key for matching trainee state with backend user records.
 */
export const getTraineeRecordKey = (record = {}) => {
  if (!record || typeof record !== "object") return "";
  if (record.traineeKey) return String(record.traineeKey);
  const backendId = record.backendUserId ?? record.id;
  if (
    backendId !== null &&
    backendId !== undefined &&
    String(backendId).trim() !== "" &&
    !String(backendId).startsWith("trainee_")
  ) {
    return `uid_${String(backendId).trim()}`;
  }
  const payCode = String(record.payCode ?? record.paycode ?? "").trim();
  if (payCode) {
    return `pay_${payCode.toLowerCase()}`;
  }
  if (backendId) {
    return String(backendId);
  }
  return "";
};

/**
 * Parses YYYY-MM-DD, DD/MM/YYYY, or ISO date strings into local midnight Date.
 */
export const parseLocalCalendarDate = (dateVal) => {
  if (!dateVal) return null;
  if (dateVal instanceof Date && !Number.isNaN(dateVal.getTime())) {
    return new Date(dateVal.getFullYear(), dateVal.getMonth(), dateVal.getDate());
  }
  const str = String(dateVal).trim();
  if (!str) return null;

  const ymd = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
  }

  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
  }

  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

/**
 * Returns calendar days elapsed since joiningDate (0 = joined today -> Day 1).
 */
export const getDaysSinceJoining = (joiningDateVal) => {
  const joined = parseLocalCalendarDate(joiningDateVal);
  if (!joined) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((today.getTime() - joined.getTime()) / msPerDay);
};

/**
 * Normalizes any day value (1, 2, 3, "Day 1", "DAY_2", etc.) to integer 1, 2, or 3.
 */
export const normalizeTrainingDayNumber = (val) => {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.min(3, Math.max(1, Math.round(val)));
  }
  const str = String(val).trim();
  const match = str.match(/([123])/);
  if (match) {
    return Number(match[1]);
  }
  return null;
};

/**
 * Computes normalized 3-day training day ("Day 1" | "Day 2" | "Day 3") and
 * training status ("In Progress" | "Completed") from joiningDate and optional overrides.
 */
export const computeTraineeProgress = (record = {}) => {
  const isAssigned = Boolean(
    record.isDepartmentAssigned || record.deptAssigned || record.assignedAt
  );

  if (isAssigned) {
    return {
      dayNumber: 3,
      trainingDay: "Day 3",
      trainingStatus: "Completed",
      isDepartmentAssigned: true,
    };
  }

  const explicitDay = normalizeTrainingDayNumber(
    record.trainingDayNumber ?? record.trainingDay ?? record.training_day
  );
  const rawStatus = String(
    record.trainingStatus ?? record.training_status ?? ""
  )
    .trim()
    .toLowerCase();

  const diffDays = getDaysSinceJoining(
    record.joiningDate || record.dateOfJoining || record.firstOfDate
  );

  let dayNumber = explicitDay;
  let derivedCompleted = false;

  if (diffDays !== null) {
    if (diffDays <= 0) {
      if (!dayNumber) dayNumber = 1;
    } else if (diffDays === 1) {
      if (!dayNumber) dayNumber = 2;
    } else if (diffDays === 2) {
      if (!dayNumber) dayNumber = 3;
    } else if (diffDays >= 3) {
      if (!dayNumber) dayNumber = 3;
      derivedCompleted = true;
    }
  }

  if (!dayNumber) {
    dayNumber = 1;
  }

  let trainingStatus = "In Progress";
  if (rawStatus === "completed" || rawStatus === "complete") {
    trainingStatus = "Completed";
    dayNumber = 3;
  } else if (rawStatus === "in progress" || rawStatus === "in_progress") {
    trainingStatus = "In Progress";
  } else if (derivedCompleted) {
    trainingStatus = "Completed";
  }

  return {
    dayNumber,
    trainingDay: `Day ${dayNumber}`,
    trainingStatus,
    isDepartmentAssigned: false,
  };
};

export const getStoredTraineeMap = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(TRAINEE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

export const saveStoredTraineeMap = (mapObj) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TRAINEE_STORAGE_KEY, JSON.stringify(mapObj || {}));
  } catch (err) {
    console.warn("Could not persist trainee records:", err);
  }
};

export const upsertStoredTraineeRecord = (record) => {
  if (!record || typeof record !== "object") return {};
  const map = getStoredTraineeMap();
  const primaryKey = getTraineeRecordKey(record);
  if (!primaryKey) return map;

  const payKey = record.payCode
    ? `pay_${String(record.payCode).trim().toLowerCase()}`
    : "";

  // Remove stale duplicate key if record transitioned from payCode-only key to uid_ key
  if (payKey && payKey !== primaryKey && map[payKey]) {
    delete map[payKey];
  }

  map[primaryKey] = {
    ...map[primaryKey],
    ...record,
    traineeKey: primaryKey,
    updatedAt: new Date().toISOString(),
  };

  saveStoredTraineeMap(map);
  return map;
};

export const removeStoredTraineeRecord = (record) => {
  if (!record) return {};
  const map = getStoredTraineeMap();
  const primaryKey = getTraineeRecordKey(record);
  const payKey = record.payCode
    ? `pay_${String(record.payCode).trim().toLowerCase()}`
    : "";

  if (primaryKey && map[primaryKey]) {
    map[primaryKey] = { ...map[primaryKey], deletedFromTrainees: true };
  }
  if (payKey && map[payKey]) {
    map[payKey] = { ...map[payKey], deletedFromTrainees: true };
  }
  saveStoredTraineeMap(map);
  return map;
};

/**
 * Determines whether a live backend user from GET /lms/users/ qualifies as a
 * 3-day Trainee Employee (when not already in storedTraineeMap).
 */
export const doesBackendUserQualifyAsTrainee = (user) => {
  if (!user || typeof user !== "object") return false;
  if (isUserInactive(user) || user.leavingDate) return false;

  const roleStr = String(user.role || user.roleName || "").trim().toLowerCase();
  const desigStr = String(user.designation || "").trim().toLowerCase();
  if (PRIVILEGED_DESIGNATIONS.has(roleStr) || PRIVILEGED_DESIGNATIONS.has(desigStr)) {
    return false;
  }

  if (
    user.isTrainee === true ||
    user.is_trainee === true ||
    desigStr === "trainee" ||
    desigStr.includes("trainee")
  ) {
    return true;
  }

  const hasDepartment = Boolean(
    String(user.department || user.departmentName || "").trim() ||
      (user.departmentId !== null &&
        user.departmentId !== undefined &&
        String(user.departmentId).trim() !== "")
  );

  const diffDays = getDaysSinceJoining(user.joiningDate || user.dateOfJoining);

  // New joiners in their 3-day training window (Day 1, Day 2, Day 3, or just completed Day 3 without dept)
  if (diffDays !== null && diffDays >= 0 && diffDays <= 3 && !hasDepartment) {
    return true;
  }

  // Active DOJO inductees who do not yet have a department assigned
  if (user.isDojo === "Yes" && !hasDepartment) {
    return true;
  }

  return false;
};

/**
 * Merges live backend `/lms/users/` records with stored trainee records (staging trainees +
 * completed/assigned disabled trainees) into a unified normalized array.
 */
export const mergeBackendUsersWithTrainees = (mappedBackendUsers = []) => {
  const storedMap = getStoredTraineeMap();
  const resultByKey = new Map();
  const seenPayCodes = new Map();

  // 1. Process live backend users that match stored trainees or qualify as 3-day trainees
  (Array.isArray(mappedBackendUsers) ? mappedBackendUsers : []).forEach((u) => {
    const uidKey = u.id != null ? `uid_${String(u.id).trim()}` : "";
    const payKey = u.payCode
      ? `pay_${String(u.payCode).trim().toLowerCase()}`
      : "";

    const storedEntry =
      (uidKey && storedMap[uidKey]) || (payKey && storedMap[payKey]) || null;

    if (storedEntry?.deletedFromTrainees) {
      return;
    }

    if (!storedEntry && !doesBackendUserQualifyAsTrainee(u)) {
      return;
    }

    const mergedRaw = {
      ...u,
      ...(storedEntry || {}),
      id: u.id,
      backendUserId: u.id,
      department:
        storedEntry?.department || u.department || u.departmentName || "",
      departmentId:
        storedEntry?.departmentId ?? u.departmentId ?? null,
    };

    const progress = computeTraineeProgress(mergedRaw);
    const finalKey = uidKey || payKey || `uid_${u.id}`;

    const normalized = {
      ...mergedRaw,
      traineeKey: finalKey,
      dayNumber: progress.dayNumber,
      trainingDay: progress.trainingDay,
      trainingStatus: progress.trainingStatus,
      isDepartmentAssigned: progress.isDepartmentAssigned,
    };

    resultByKey.set(finalKey, normalized);
    if (payKey) {
      seenPayCodes.set(payKey, finalKey);
    }
  });

  // 2. Include stored trainees not yet pushed to /lms/users/ (or retained after assignment)
  Object.values(storedMap).forEach((entry) => {
    if (!entry || entry.deletedFromTrainees) return;
    const entryKey = getTraineeRecordKey(entry);
    const payKey = entry.payCode
      ? `pay_${String(entry.payCode).trim().toLowerCase()}`
      : "";

    if (resultByKey.has(entryKey) || (payKey && seenPayCodes.has(payKey))) {
      return;
    }

    const progress = computeTraineeProgress(entry);
    resultByKey.set(entryKey, {
      ...entry,
      id: entry.backendUserId ?? entry.id ?? entryKey,
      traineeKey: entryKey,
      dayNumber: progress.dayNumber,
      trainingDay: progress.trainingDay,
      trainingStatus: progress.trainingStatus,
      isDepartmentAssigned: progress.isDepartmentAssigned,
    });
  });

  // Order active unassigned trainees first, followed by completed/assigned disabled trainees
  return Array.from(resultByKey.values()).sort((a, b) => {
    if (a.isDepartmentAssigned !== b.isDepartmentAssigned) {
      return a.isDepartmentAssigned ? 1 : -1;
    }
    return 0;
  });
};

/**
 * Filters trainee rows using the same filter bar & search conventions as Users.jsx,
 * plus Training Day and Training Status filters.
 */
export const filterTrainees = (
  trainees = [],
  {
    search = "",
    trainingDayFilter = "",
    trainingStatusFilter = "",
    department = "",
    departmentName = "",
    subDepartment = "",
    subDepartmentName = "",
    line = "",
    lineName = "",
    machine = "",
    machineName = "",
    shift = "",
    startDate = "",
    endDate = "",
    fromDate = "",
    toDate = "",
    date = "",
  } = {}
) => {
  const query = String(search || "").trim().toLowerCase();
  const dateFilter = { startDate, endDate, fromDate, toDate, date };

  return trainees.filter((trainee) => {
    if (trainingDayFilter && trainee.trainingDay !== trainingDayFilter) {
      return false;
    }

    if (trainingStatusFilter) {
      if (trainingStatusFilter === "Assigned") {
        if (!trainee.isDepartmentAssigned) return false;
      } else if (trainingStatusFilter === "Completed") {
        if (trainee.trainingStatus !== "Completed" || trainee.isDepartmentAssigned) {
          return false;
        }
      } else if (trainingStatusFilter === "In Progress") {
        if (trainee.trainingStatus !== "In Progress" || trainee.isDepartmentAssigned) {
          return false;
        }
      }
    }

    const text = [
      ...USER_COLUMNS.map((col) => trainee[col.key]),
      trainee.trainingDay,
      trainee.trainingStatus,
      trainee.isDepartmentAssigned ? "assigned completed disabled" : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const matchesText = !query || text.includes(query);
    const matchesDepartment = matchesHierarchyFilterValue(
      [trainee.department, trainee.departmentName, trainee.departmentId],
      department,
      departmentName
    );
    const matchesSubDepartment = matchesHierarchyFilterValue(
      [trainee.subDepartment, trainee.subDepartmentName, trainee.subDepartmentId],
      subDepartment,
      subDepartmentName
    );
    const matchesLine = matchesHierarchyFilterValue(
      [trainee.line, trainee.lineName, trainee.lineId],
      line,
      lineName
    );
    const matchesMachine = matchesHierarchyFilterValue(
      [trainee.machine, trainee.machineName, trainee.machineId],
      machine,
      machineName
    );
    const matchesShift =
      !shift ||
      String(trainee.shift || "").trim().toLowerCase() ===
        String(shift).trim().toLowerCase();

    const matchesDate = matchesDateFilterRange(
      trainee.joiningDate || trainee.dateOfJoining || trainee.createdAt,
      dateFilter
    );

    return (
      matchesText &&
      matchesDepartment &&
      matchesSubDepartment &&
      matchesLine &&
      matchesMachine &&
      matchesShift &&
      matchesDate
    );
  });
};

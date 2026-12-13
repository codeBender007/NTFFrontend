import { USER_COLUMNS } from "./userSchema.js";
import { isUserInactive, saveUserLocalOverride } from "./userUtils.js";
import { matchesHierarchyFilterValue } from "@/utils/hierarchyCascade";
import { matchesDateFilterRange } from "@/utils/dateFilterUtils";

export const TRAINEE_STORAGE_KEY = "ntf_lms_trainee_records_v1";
export const TRAINEE_SEED_FLAG_KEY = "ntf_lms_trainee_seed_initialized_v2";
export const TRAINEE_RECORDS_UPDATED_EVENT = "ntf-trainee-records-updated";

export const TRAINING_DAY_OPTIONS = ["Day 1", "Day 2", "Day 3"];
export const TRAINING_STAGE_OPTIONS = ["Day 1", "Day 2", "Day 3", "Completed"];
export const TRAINING_STATUS_OPTIONS = ["In Progress", "Completed"];

const getOffsetIsoDate = (offsetDays = 0) => {
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offsetDays
  );
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const dd = String(target.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * Generates 6 realistic under-training Dojo trainee records spanning Day 1, Day 2, and Day 3
 * relative to today's date, aligned with Level 0, paper lock, practical evaluation, and promotion rules.
 */
export const createSeedTrainees = () => {
  const d0 = getOffsetIsoDate(0);
  const d1 = getOffsetIsoDate(-1);
  const d2 = getOffsetIsoDate(-2);

  return [
    {
      id: "trainee_seed_10421",
      traineeKey: "pay_trn-10421",
      traineeId: "TRN-10421",
      sno: 1,
      payCode: "TRN-10421",
      cardNo: "",
      empName: "Aarav Sharma",
      name: "Aarav Sharma",
      fatherName: "Rajesh Sharma",
      dob: "2001-04-12",
      joiningDate: d0,
      dateOfJoining: d0,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift A",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Male",
      bloodGroup: "O+",
      maritalStatus: "Single",
      email: "aarav.sharma@ntfindia.com",
      number: "9811204501",
      isDojo: "Yes",
      firstOfDate: d0,
      skillLevel: "Level 0",
      salary: "14500",
      status: "Active",
      active: true,
      trainingDay: "Day 1",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
    {
      id: "trainee_seed_10422",
      traineeKey: "pay_trn-10422",
      traineeId: "TRN-10422",
      sno: 2,
      payCode: "TRN-10422",
      cardNo: "",
      empName: "Priya Verma",
      name: "Priya Verma",
      fatherName: "Suresh Verma",
      dob: "2002-07-19",
      joiningDate: d0,
      dateOfJoining: d0,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift A",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Female",
      bloodGroup: "A+",
      maritalStatus: "Single",
      email: "priya.verma@ntfindia.com",
      number: "9811204502",
      isDojo: "Yes",
      firstOfDate: d0,
      skillLevel: "Level 0",
      salary: "14500",
      status: "Active",
      active: true,
      trainingDay: "Day 1",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
    {
      id: "trainee_seed_10423",
      traineeKey: "pay_trn-10423",
      traineeId: "TRN-10423",
      sno: 3,
      payCode: "TRN-10423",
      cardNo: "",
      empName: "Rohan Deshmukh",
      name: "Rohan Deshmukh",
      fatherName: "Anil Deshmukh",
      dob: "2000-11-05",
      joiningDate: d1,
      dateOfJoining: d1,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift B",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Male",
      bloodGroup: "B+",
      maritalStatus: "Single",
      email: "rohan.deshmukh@ntfindia.com",
      number: "9811204503",
      isDojo: "Yes",
      firstOfDate: d1,
      skillLevel: "Level 0",
      salary: "14800",
      status: "Active",
      active: true,
      trainingDay: "Day 2",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
    {
      id: "trainee_seed_10424",
      traineeKey: "pay_trn-10424",
      traineeId: "TRN-10424",
      sno: 4,
      payCode: "TRN-10424",
      cardNo: "",
      empName: "Pooja Yadav",
      name: "Pooja Yadav",
      fatherName: "Rameshwar Yadav",
      dob: "2002-03-11",
      joiningDate: d1,
      dateOfJoining: d1,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift A",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Female",
      bloodGroup: "O+",
      maritalStatus: "Single",
      email: "pooja.yadav@ntfindia.com",
      number: "9811204504",
      isDojo: "Yes",
      firstOfDate: d1,
      skillLevel: "Level 0",
      salary: "14800",
      status: "Active",
      active: true,
      trainingDay: "Day 2",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
    {
      id: "trainee_seed_10425",
      traineeKey: "pay_trn-10425",
      traineeId: "TRN-10425",
      sno: 5,
      payCode: "TRN-10425",
      cardNo: "",
      empName: "Neha Kulkarni",
      name: "Neha Kulkarni",
      fatherName: "Prakash Kulkarni",
      dob: "2001-09-24",
      joiningDate: d2,
      dateOfJoining: d2,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift A",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Female",
      bloodGroup: "AB+",
      maritalStatus: "Single",
      email: "neha.kulkarni@ntfindia.com",
      number: "9811204505",
      isDojo: "Yes",
      firstOfDate: d2,
      skillLevel: "Level 0",
      salary: "15000",
      status: "Active",
      active: true,
      trainingDay: "Day 3",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
    {
      id: "trainee_seed_10426",
      traineeKey: "pay_trn-10426",
      traineeId: "TRN-10426",
      sno: 6,
      payCode: "TRN-10426",
      cardNo: "",
      empName: "Vikram Patel",
      name: "Vikram Patel",
      fatherName: "Mahesh Patel",
      dob: "2000-02-18",
      joiningDate: d2,
      dateOfJoining: d2,
      leavingDate: "",
      companyName: "NTF INDIA PVT LTD",
      department: null,
      departmentId: null,
      subDepartment: "",
      line: "",
      machine: "",
      shift: "Shift B",
      plant: "",
      plantId: null,
      plantLocation: "",
      grade: "T1",
      designation: "Trainee",
      category: "WORKER",
      gender: "Male",
      bloodGroup: "O+",
      maritalStatus: "Single",
      email: "vikram.patel@ntfindia.com",
      number: "9811204506",
      isDojo: "Yes",
      firstOfDate: d2,
      skillLevel: "Level 0",
      salary: "15000",
      status: "Active",
      active: true,
      trainingDay: "Day 3",
      trainingStatus: "In Progress",
      isPaperUnlocked: false,
      isPracticalSubmitted: false,
      isDepartmentAssigned: false,
      isMockSeed: true,
    },
  ];
};

const PRIVILEGED_DESIGNATIONS = new Set([
  "supervisor",
  "admin",
  "super_admin",
  "superadmin",
  "super admin",
  "administrator",
]);

/**
 * Resolves a distinct Trainee ID string from a trainee or backend user record.
 */
export const resolveTraineeId = (record = {}) => {
  if (!record || typeof record !== "object") return "";
  const payCodeStr = String(record.payCode ?? record.paycode ?? "").trim();
  if (payCodeStr && /^trn/i.test(payCodeStr)) {
    return payCodeStr;
  }
  const explicit = record.traineeId ?? record.trainee_id;
  if (explicit !== null && explicit !== undefined && String(explicit).trim() !== "") {
    return String(explicit).trim();
  }
  if (payCodeStr !== "") {
    return payCodeStr;
  }
  const backendId = record.backendUserId;
  if (
    backendId !== null &&
    backendId !== undefined &&
    String(backendId).trim() !== ""
  ) {
    return String(backendId).trim();
  }
  if (record.id !== null && record.id !== undefined && String(record.id).trim() !== "") {
    return String(record.id).trim();
  }
  return "";
};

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
 * Extracts the numeric ID from traineeId (e.g. "TRN-12345" -> "12345")
 * and generates Pay Code ("12345") and 8-digit zero-padded Card No ("00012345").
 */
export const generateEmployeeCodesFromTrainee = (trainee = {}) => {
  const rawSource = String(
    resolveTraineeId(trainee) ||
    trainee?.traineeId ||
    trainee?.payCode ||
    trainee?.id ||
    ""
  ).trim();
  const withoutPrefix = rawSource.replace(/^trn[-_\s]*/i, "");
  const digitMatch = withoutPrefix.match(/\d+/);
  const numericId = digitMatch ? digitMatch[0] : "";

  if (!numericId) {
    return {
      numericId: "",
      payCode: String(trainee?.payCode || rawSource || "").trim(),
      cardNo: String(trainee?.cardNo || trainee?.cardNumber || "").trim(),
    };
  }

  return {
    numericId,
    payCode: numericId,
    cardNo: numericId.padStart(8, "0"),
  };
};

export const resolveTraineeSkillLevel = (record = {}, isCompleted = false) => {
  const rawSkill = String(record?.skillLevel ?? record?.skill_level ?? "").trim();
  if (isCompleted) {
    if (!rawSkill || /^level\s*0$/i.test(rawSkill) || rawSkill === "0") {
      return "Level 1";
    }
    return rawSkill;
  }
  return "Level 0";
};

/**
 * Computes normalized 3-day training stage ("Day 1" | "Day 2" | "Day 3" | "Completed")
 * and training status ("In Progress" | "Completed") from joiningDate compared to today.
 * Handles missing or invalid joining dates gracefully.
 */
export const computeTraineeProgress = (record = {}) => {
  const isAssigned = Boolean(
    record.isDepartmentAssigned || record.deptAssigned || record.assignedAt
  );

  if (isAssigned) {
    return {
      dayNumber: 3,
      trainingDay: "Day 3",
      trainingStage: "Completed",
      trainingStatus: "Completed",
      skillLevel: resolveTraineeSkillLevel(record, true),
      hasJoiningDate: Boolean(
        parseLocalCalendarDate(
          record.joiningDate || record.dateOfJoining || record.firstOfDate
        )
      ),
      isCompleted: true,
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
  const hasJoiningDate = diffDays !== null;

  let dayNumber = 1;
  let trainingStage = "Day 1";
  let trainingStatus = "In Progress";

  if (hasJoiningDate) {
    // Joining date is today (or future start date) -> Day 1
    // 2nd day since joining (diffDays === 1) -> Day 2
    // 3rd day since joining (diffDays === 2) -> Day 3
    // 4th day onward (diffDays >= 3) -> Completed
    if (diffDays <= 0) {
      dayNumber = 1;
      trainingStage = "Day 1";
      trainingStatus = "In Progress";
    } else if (diffDays === 1) {
      dayNumber = 2;
      trainingStage = "Day 2";
      trainingStatus = "In Progress";
    } else if (diffDays === 2) {
      dayNumber = 3;
      trainingStage = "Day 3";
      trainingStatus = "In Progress";
    } else {
      dayNumber = 3;
      trainingStage = "Completed";
      trainingStatus = "Completed";
    }

    // Respect explicit manual completion or explicit in-progress override by Dojo Trainer
    if (rawStatus === "completed" || rawStatus === "complete") {
      dayNumber = 3;
      trainingStage = "Completed";
      trainingStatus = "Completed";
    } else if (record.manualTrainingStatus === "In Progress") {
      dayNumber = 3;
      trainingStage = "Day 3";
      trainingStatus = "In Progress";
    }
  } else if (rawStatus === "completed" || rawStatus === "complete") {
    dayNumber = 3;
    trainingStage = "Completed";
    trainingStatus = "Completed";
  } else {
    dayNumber = explicitDay || 1;
    trainingStage = `Day ${dayNumber}`;
    trainingStatus = "In Progress";
  }

  const isCompleted = trainingStage === "Completed";
  return {
    dayNumber,
    trainingDay: `Day ${dayNumber}`,
    trainingStage,
    trainingStatus,
    skillLevel: resolveTraineeSkillLevel(record, isCompleted),
    hasJoiningDate,
    isCompleted,
    isDepartmentAssigned: false,
  };
};

export const getStoredTraineeMap = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(TRAINEE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const map =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? { ...parsed }
        : {};

    // Seed fresh aligned trainee records once (replacing any legacy v1 mock seeds)
    const alreadySeeded = localStorage.getItem(TRAINEE_SEED_FLAG_KEY) === "1";

    if (!alreadySeeded) {
      Object.keys(map).forEach((key) => {
        if (map[key]?.isMockSeed) {
          delete map[key];
        }
      });
      createSeedTrainees().forEach((seed) => {
        if (!map[seed.traineeKey]) {
          map[seed.traineeKey] = {
            ...seed,
            updatedAt: new Date().toISOString(),
          };
        }
      });
      localStorage.setItem(TRAINEE_STORAGE_KEY, JSON.stringify(map));
      localStorage.setItem(TRAINEE_SEED_FLAG_KEY, "1");
    }

    return map;
  } catch {
    return {};
  }
};

export const saveStoredTraineeMap = (mapObj) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TRAINEE_STORAGE_KEY, JSON.stringify(mapObj || {}));
    window.dispatchEvent(new CustomEvent(TRAINEE_RECORDS_UPDATED_EVENT));
  } catch (err) {
    console.warn("Could not persist trainee records:", err);
  }
};

export const findStoredTraineeRecord = (user, { includeDisabled = false } = {}) => {
  if (!user || typeof user !== "object") return null;
  const map = getStoredTraineeMap();
  const candidates = [];
  if (user.traineeKey) candidates.push(String(user.traineeKey).trim());
  if (user.id != null) candidates.push(`uid_${String(user.id).trim()}`);
  if (user.backendUserId != null) candidates.push(`uid_${String(user.backendUserId).trim()}`);
  if (user.payCode) candidates.push(`pay_${String(user.payCode).trim().toLowerCase()}`);
  if (user.traineeId) candidates.push(`pay_${String(user.traineeId).trim().toLowerCase()}`);

  const isVisibleEntry = (entry) =>
    Boolean(entry) && (includeDisabled || (!entry.deletedFromTrainees && !entry.isDisabled));

  for (const key of candidates) {
    if (key && isVisibleEntry(map[key])) {
      return map[key];
    }
  }

  const targetTid = String(user.traineeId || user.payCode || "")
    .trim()
    .toLowerCase()
    .replace(/^trn[-_\s]*/i, "");
  const targetName = String(user.empName || user.name || "").trim().toLowerCase();
  return (
    Object.values(map).find((entry) => {
      if (!isVisibleEntry(entry)) return false;
      const eTid = String(entry.traineeId || entry.payCode || "")
        .trim()
        .toLowerCase()
        .replace(/^trn[-_\s]*/i, "");
      if (targetTid && eTid && eTid === targetTid) return true;
      const eName = String(entry.empName || entry.name || "").trim().toLowerCase();
      return Boolean(targetName && eName && eName === targetName);
    }) || null
  );
};

export const isEligibleTraineeForDisable = (record) => {
  if (!record || typeof record !== "object") return false;
  if (record.isDepartmentAssigned) return false;
  const desig = String(record.designation || "").trim().toLowerCase();
  return desig === "trainee";
};

export const isDisabledTraineeRecord = (record) => {
  if (!record || typeof record !== "object") return false;
  if (record.isDepartmentAssigned) return false;
  const desig = String(record.designation || "").trim().toLowerCase();
  if (desig && desig !== "trainee") return false;
  return Boolean(
    record.isDisabled === true ||
      record.deletedFromTrainees === true ||
      String(record.status || "").trim().toLowerCase() === "disabled"
  );
};

export const disableTraineeRecord = (
  trainee,
  reason = "Failed",
  actor = "Dojo Trainer"
) => {
  if (!isEligibleTraineeForDisable(trainee)) return null;

  const map = getStoredTraineeMap();
  const primaryKey = getTraineeRecordKey(trainee);
  const payKey = trainee.payCode
    ? `pay_${String(trainee.payCode).trim().toLowerCase()}`
    : "";
  const uidKey =
    (trainee.backendUserId ?? trainee.id) != null
      ? `uid_${String(trainee.backendUserId ?? trainee.id).trim()}`
      : "";

  const nowIso = new Date().toISOString();
  const disabledEntry = {
    ...(primaryKey && map[primaryKey] ? map[primaryKey] : {}),
    ...trainee,
    designation: trainee.designation || "Trainee",
    isDisabled: true,
    isActive: false,
    active: false,
    is_active: false,
    status: "Disabled",
    disabledReason: reason,
    disabledAt: nowIso,
    disabledBy: actor,
    deletedFromTrainees: true,
    updatedAt: nowIso,
  };

  if (primaryKey) map[primaryKey] = disabledEntry;
  if (payKey) map[payKey] = disabledEntry;
  if (uidKey) map[uidKey] = disabledEntry;

  saveStoredTraineeMap(map);
  saveUserLocalOverride(disabledEntry);

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("ntf:user-updated", { detail: disabledEntry })
    );
  }

  return disabledEntry;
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
export const mergeBackendUsersWithTrainees = (
  mappedBackendUsers = [],
  { includeDisabled = false } = {}
) => {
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

    if (!includeDisabled && (storedEntry?.deletedFromTrainees || storedEntry?.isDisabled)) {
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

    if (!includeDisabled && isDisabledTraineeRecord(mergedRaw)) {
      return;
    }

    const progress = computeTraineeProgress(mergedRaw);
    const finalKey = uidKey || payKey || `uid_${u.id}`;
    const resolvedName = mergedRaw.empName || mergedRaw.name || "";

    const normalized = {
      ...mergedRaw,
      traineeKey: finalKey,
      traineeId: resolveTraineeId(mergedRaw),
      empName: resolvedName,
      name: mergedRaw.name || resolvedName,
      dayNumber: progress.dayNumber,
      trainingDay: progress.trainingDay,
      trainingStage: progress.trainingStage,
      trainingStatus: progress.trainingStatus,
      skillLevel: progress.skillLevel,
      hasJoiningDate: progress.hasJoiningDate,
      isCompleted: progress.isCompleted,
      isDepartmentAssigned: progress.isDepartmentAssigned,
    };

    resultByKey.set(finalKey, normalized);
    if (payKey) {
      seenPayCodes.set(payKey, finalKey);
    }
  });

  // 2. Include stored trainees not yet pushed to /lms/users/ (or retained after assignment)
  Object.values(storedMap).forEach((entry) => {
    if (!entry) return;
    if (!includeDisabled && (entry.deletedFromTrainees || isDisabledTraineeRecord(entry))) {
      return;
    }
    const entryKey = getTraineeRecordKey(entry);
    const payKey = entry.payCode
      ? `pay_${String(entry.payCode).trim().toLowerCase()}`
      : "";

    if (resultByKey.has(entryKey) || (payKey && seenPayCodes.has(payKey))) {
      return;
    }

    const progress = computeTraineeProgress(entry);
    const resolvedName = entry.empName || entry.name || "";
    resultByKey.set(entryKey, {
      ...entry,
      id: entry.backendUserId ?? entry.id ?? entryKey,
      traineeKey: entryKey,
      traineeId: resolveTraineeId(entry),
      empName: resolvedName,
      name: entry.name || resolvedName,
      dayNumber: progress.dayNumber,
      trainingDay: progress.trainingDay,
      trainingStage: progress.trainingStage,
      trainingStatus: progress.trainingStatus,
      skillLevel: progress.skillLevel,
      hasJoiningDate: progress.hasJoiningDate,
      isCompleted: progress.isCompleted,
      isDepartmentAssigned: progress.isDepartmentAssigned,
    });
  });

  // Order active unassigned trainees first, followed by completed/assigned/disabled trainees
  return Array.from(resultByKey.values()).sort((a, b) => {
    const aLocked = Boolean(a.isDepartmentAssigned || isDisabledTraineeRecord(a));
    const bLocked = Boolean(b.isDepartmentAssigned || isDisabledTraineeRecord(b));
    if (aLocked !== bLocked) {
      return aLocked ? 1 : -1;
    }
    return 0;
  });
};

const isAttendanceRowAbsent = (row = {}) => {
  if (!row || typeof row !== "object") return false;
  if (Number(row.abs || 0) > 0) return true;
  const statusStr = String(row.status || "").trim().toLowerCase();
  if (statusStr === "absent" || statusStr === "abs") return true;
  if (Array.isArray(row.attendance)) {
    return row.attendance.some((att) => {
      const a = String(att?.a || "").trim().toUpperCase();
      const b = String(att?.b || "").trim().toUpperCase();
      return a === "ABS" || a === "ABSENT" || a === "A" || b === "ABS" || b === "ABSENT" || b === "A";
    });
  }
  return false;
};

/**
 * Inspects Admin Portal Dashboard Attendance Table rows and automatically disables
 * any active Trainee (designation === "Trainee", !isDepartmentAssigned) marked Absent.
 */
export const syncAbsentTraineesFromAttendanceRows = (
  attendanceRows = [],
  extraUsers = []
) => {
  if (!Array.isArray(attendanceRows) || attendanceRows.length === 0) return [];
  const activeTrainees = mergeBackendUsersWithTrainees(extraUsers, {
    includeDisabled: false,
  }).filter((t) => isEligibleTraineeForDisable(t));

  if (activeTrainees.length === 0) return [];

  const disabledNow = [];
  attendanceRows.forEach((row) => {
    if (!isAttendanceRowAbsent(row)) return;
    const rowPayRaw = String(row.paycode || row.payCode || row.traineeId || "")
      .trim()
      .toLowerCase();
    const rowPayNum = rowPayRaw.replace(/^trn[-_\s]*/i, "");
    const rowName = String(
      row.employeeName || row.empName || row.name || ""
    )
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

    const matched = activeTrainees.find((t) => {
      const tPay = String(t.payCode || "").trim().toLowerCase();
      const tTid = String(t.traineeId || "").trim().toLowerCase();
      const tPayNum = tPay.replace(/^trn[-_\s]*/i, "");
      const tTidNum = tTid.replace(/^trn[-_\s]*/i, "");
      if (
        rowPayRaw &&
        (tPay === rowPayRaw ||
          tTid === rowPayRaw ||
          (rowPayNum && (tPayNum === rowPayNum || tTidNum === rowPayNum)))
      ) {
        return true;
      }
      const tName = String(t.empName || t.name || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      return Boolean(rowName && tName && tName === rowName);
    });

    if (matched) {
      const res = disableTraineeRecord(matched, "Absent", "Attendance System");
      if (res) disabledNow.push(res);
    }
  });

  return disabledNow;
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
      const stage = trainee.trainingStage || trainee.trainingStatus;
      if (trainingStatusFilter === "Assigned") {
        if (!trainee.isDepartmentAssigned) return false;
      } else if (
        trainingStatusFilter === "Day 1" ||
        trainingStatusFilter === "Day 2" ||
        trainingStatusFilter === "Day 3"
      ) {
        if (stage !== trainingStatusFilter || trainee.isDepartmentAssigned) {
          return false;
        }
      } else if (trainingStatusFilter === "Completed") {
        if (stage !== "Completed" || trainee.isDepartmentAssigned) {
          return false;
        }
      } else if (trainingStatusFilter === "In Progress") {
        if (trainee.trainingStatus !== "In Progress" || trainee.isDepartmentAssigned) {
          return false;
        }
      }
    }

    const text = [
      trainee.traineeId,
      trainee.name,
      ...USER_COLUMNS.map((col) => trainee[col.key]),
      trainee.trainingDay,
      trainee.trainingStage,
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

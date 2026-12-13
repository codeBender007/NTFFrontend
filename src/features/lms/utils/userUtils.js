import { formatDate, unique } from "./operatorUtils";
import { SEED_EMPLOYEES, USER_COLUMNS, USER_DATE_KEYS } from "./userSchema";
import {
  hasHierarchySelection,
  findMatchingHierarchyOption,
  matchesHierarchyFilterValue,
} from "@/utils/hierarchyCascade";
import { matchesDateFilterRange } from "@/utils/dateFilterUtils";

export { createId } from "./operatorUtils";

export {
  GENDER_OPTIONS,
  MARITAL_OPTIONS,
  YES_NO_OPTIONS,
  STATUS_OPTIONS,
  USER_DATE_KEYS,
  EMPTY_USER_FORM,
  USER_FORM_FIELDS,
  hasUserShape,
} from "./userSchema";

export { SEED_EMPLOYEES, USER_COLUMNS };

export const toDateInputValue = (val) => {
  if (!val) return "";
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}[T\s]/.test(str)) return str.substring(0, 10);
  const ymdParts = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdParts) {
    return `${ymdParts[1]}-${ymdParts[2].padStart(2, "0")}-${ymdParts[3].padStart(2, "0")}`;
  }
  const parts = str.split(/[-/]/);
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parts[0].padStart(2, "0");
    const month = parts[1].padStart(2, "0");
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  return str;
};

export const toApiDateOrNull = (val) => {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  const normalized = toDateInputValue(trimmed);
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : trimmed;
};

export const USER_UPDATE_ALLOWED_KEYS = Object.freeze([
  "sno",
  "payCode",
  "cardNo",
  "empName",
  "dob",
  "dateOfJoining",
  "leavingDate",
  "plantId",
  "plantLocation",
  "departmentId",
  "departmentName",
  "subDepartmentId",
  "subDepartmentName",
  "lineId",
  "lineName",
  "machineId",
  "machineName",
  "shift",
  "companyName",
  "category",
  "grade",
  "designation",
  "skillLevel",
  "isDojo",
  "firstOfDay",
  "gender",
  "bloodGroup",
  "fatherName",
  "maritalStatus",
  "email",
  "mobileNo",
  "address",
  "states",
  "pinCode",
  "bankAccount",
  "salary",
  "hra",
  "pfNo",
  "panNo",
  "esiNo",
  "aadharNo",
  "role",
  "roleId",
  "active",
  "password",
]);

const hasAnyDefinedKey = (obj, keys) =>
  Boolean(
    obj &&
      typeof obj === "object" &&
      keys.some(
        (key) =>
          Object.prototype.hasOwnProperty.call(obj, key) &&
          obj[key] !== undefined,
      ),
  );

const toNullableTrimmed = (val) => {
  if (val === null || val === undefined) return null;
  const text = String(val).trim();
  return text === "" ? null : text;
};

const toNullableNumberOrNull = (val) => {
  if (val === null || val === undefined || String(val).trim() === "") {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const toNullableIntOrNull = (val) => {
  const num = toNullableNumberOrNull(val);
  return num !== null && Number.isInteger(num) ? num : num !== null ? Math.trunc(num) : null;
};

/**
 * Strict allow-list sanitizer for PUT /api/v1/lms/users/{user_id}.
 * Constructs a brand-new object containing ONLY keys permitted by the backend UserUpdate schema,
 * mapping aliases into canonical keys and formatting dates cleanly (`YYYY-MM-DD` or `null`).
 */
export const buildUserUpdatePayload = (rawUser = {}) => {
  const raw = rawUser && typeof rawUser === "object" ? rawUser : {};
  const sanitized = {};

  if (hasAnyDefinedKey(raw, ["sno"])) {
    sanitized.sno = toNullableIntOrNull(raw.sno);
  }
  if (hasAnyDefinedKey(raw, ["payCode", "paycode", "pay_code"])) {
    sanitized.payCode = toNullableTrimmed(
      raw.payCode ?? raw.paycode ?? raw.pay_code,
    );
  }
  if (hasAnyDefinedKey(raw, ["cardNo", "card_no"])) {
    sanitized.cardNo = toNullableTrimmed(raw.cardNo ?? raw.card_no);
  }
  if (hasAnyDefinedKey(raw, ["empName", "emp_name", "name"])) {
    const cleanName = String(
      raw.empName ?? raw.emp_name ?? raw.name ?? "",
    ).trim();
    if (cleanName) {
      sanitized.empName = cleanName;
    }
  }
  if (hasAnyDefinedKey(raw, ["dob", "date_of_birth"])) {
    sanitized.dob = toApiDateOrNull(raw.dob ?? raw.date_of_birth);
  }
  if (
    hasAnyDefinedKey(raw, [
      "dateOfJoining",
      "joiningDate",
      "date_of_joining",
      "joining_date",
    ])
  ) {
    sanitized.dateOfJoining = toApiDateOrNull(
      raw.dateOfJoining ??
        raw.joiningDate ??
        raw.date_of_joining ??
        raw.joining_date,
    );
  }
  if (hasAnyDefinedKey(raw, ["leavingDate", "leaving_date"])) {
    sanitized.leavingDate = toApiDateOrNull(
      raw.leavingDate ?? raw.leaving_date,
    );
  }
  if (hasAnyDefinedKey(raw, ["plantId", "plant_id"])) {
    sanitized.plantId = toNullableIntOrNull(raw.plantId ?? raw.plant_id);
  }
  if (hasAnyDefinedKey(raw, ["plantLocation", "plant_location"])) {
    sanitized.plantLocation = toNullableTrimmed(
      raw.plantLocation ?? raw.plant_location,
    );
  }
  if (hasAnyDefinedKey(raw, ["departmentId", "department_id"])) {
    sanitized.departmentId = toNullableIntOrNull(
      raw.departmentId ?? raw.department_id,
    );
  }
  if (hasAnyDefinedKey(raw, ["departmentName", "department_name", "department"])) {
    sanitized.departmentName = toNullableTrimmed(
      raw.departmentName ?? raw.department_name ?? raw.department,
    );
  }
  if (hasAnyDefinedKey(raw, ["subDepartmentId", "sub_department_id"])) {
    sanitized.subDepartmentId = toNullableIntOrNull(
      raw.subDepartmentId ?? raw.sub_department_id,
    );
  }
  if (
    hasAnyDefinedKey(raw, [
      "subDepartmentName",
      "sub_department_name",
      "subDepartment",
      "sub_department",
    ])
  ) {
    sanitized.subDepartmentName = toNullableTrimmed(
      raw.subDepartmentName ??
        raw.sub_department_name ??
        raw.subDepartment ??
        raw.sub_department,
    );
  }
  if (hasAnyDefinedKey(raw, ["lineId", "line_id"])) {
    sanitized.lineId = toNullableIntOrNull(raw.lineId ?? raw.line_id);
  }
  if (hasAnyDefinedKey(raw, ["lineName", "line_name", "line"])) {
    sanitized.lineName = toNullableTrimmed(
      raw.lineName ?? raw.line_name ?? raw.line,
    );
  }
  if (hasAnyDefinedKey(raw, ["machineId", "machine_id"])) {
    sanitized.machineId = toNullableIntOrNull(raw.machineId ?? raw.machine_id);
  }
  if (hasAnyDefinedKey(raw, ["machineName", "machine_name", "machine"])) {
    sanitized.machineName = toNullableTrimmed(
      raw.machineName ?? raw.machine_name ?? raw.machine,
    );
  }
  if (hasAnyDefinedKey(raw, ["shift"])) {
    sanitized.shift = toNullableTrimmed(raw.shift);
  }
  if (hasAnyDefinedKey(raw, ["companyName", "company_name"])) {
    sanitized.companyName = toNullableTrimmed(
      raw.companyName ?? raw.company_name,
    );
  }
  if (hasAnyDefinedKey(raw, ["category"])) {
    sanitized.category = toNullableTrimmed(raw.category);
  }
  if (hasAnyDefinedKey(raw, ["grade"])) {
    sanitized.grade = toNullableTrimmed(raw.grade);
  }
  if (hasAnyDefinedKey(raw, ["designation"])) {
    sanitized.designation = toNullableTrimmed(raw.designation);
  }
  if (hasAnyDefinedKey(raw, ["skillLevel", "skill_level"])) {
    sanitized.skillLevel = toNullableTrimmed(
      raw.skillLevel ?? raw.skill_level,
    );
  }
  if (hasAnyDefinedKey(raw, ["isDojo", "is_dojo"])) {
    const dojoRaw = raw.isDojo ?? raw.is_dojo;
    sanitized.isDojo =
      dojoRaw === true ||
      dojoRaw === 1 ||
      String(dojoRaw).trim().toLowerCase() === "yes" ||
      String(dojoRaw).trim().toLowerCase() === "true";
  }
  if (
    hasAnyDefinedKey(raw, [
      "firstOfDay",
      "firstOfDate",
      "first_of_day",
      "first_of_date",
    ])
  ) {
    sanitized.firstOfDay = toApiDateOrNull(
      raw.firstOfDay ??
        raw.firstOfDate ??
        raw.first_of_day ??
        raw.first_of_date,
    );
  }
  if (hasAnyDefinedKey(raw, ["gender"])) {
    sanitized.gender = toNullableTrimmed(raw.gender);
  }
  if (hasAnyDefinedKey(raw, ["bloodGroup", "blood_group"])) {
    sanitized.bloodGroup = toNullableTrimmed(
      raw.bloodGroup ?? raw.blood_group,
    );
  }
  if (hasAnyDefinedKey(raw, ["fatherName", "father_name"])) {
    sanitized.fatherName = toNullableTrimmed(
      raw.fatherName ?? raw.father_name,
    );
  }
  if (hasAnyDefinedKey(raw, ["maritalStatus", "maritalState", "marital_status"])) {
    sanitized.maritalStatus = toNullableTrimmed(
      raw.maritalStatus ?? raw.maritalState ?? raw.marital_status,
    );
  }
  if (hasAnyDefinedKey(raw, ["email"])) {
    const cleanEmail = toNullableTrimmed(raw.email);
    if (cleanEmail === null) {
      sanitized.email = null;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      sanitized.email = cleanEmail;
    }
  }
  if (hasAnyDefinedKey(raw, ["mobileNo", "mobile_no", "number", "phone"])) {
    sanitized.mobileNo = toNullableTrimmed(
      raw.mobileNo ?? raw.mobile_no ?? raw.number ?? raw.phone,
    );
  }
  if (hasAnyDefinedKey(raw, ["address"])) {
    sanitized.address = toNullableTrimmed(raw.address);
  }
  if (hasAnyDefinedKey(raw, ["states", "state"])) {
    sanitized.states = toNullableTrimmed(raw.states ?? raw.state);
  }
  if (hasAnyDefinedKey(raw, ["pinCode", "pin_code", "pincode"])) {
    sanitized.pinCode = toNullableTrimmed(
      raw.pinCode ?? raw.pin_code ?? raw.pincode,
    );
  }
  if (hasAnyDefinedKey(raw, ["bankAccount", "bank_account"])) {
    sanitized.bankAccount = toNullableTrimmed(
      raw.bankAccount ?? raw.bank_account,
    );
  }
  if (hasAnyDefinedKey(raw, ["salary"])) {
    sanitized.salary = toNullableNumberOrNull(raw.salary);
  }
  if (hasAnyDefinedKey(raw, ["hra"])) {
    sanitized.hra = toNullableNumberOrNull(raw.hra);
  }
  if (hasAnyDefinedKey(raw, ["pfNo", "pf_no"])) {
    sanitized.pfNo = toNullableTrimmed(raw.pfNo ?? raw.pf_no);
  }
  if (hasAnyDefinedKey(raw, ["panNo", "pan_no"])) {
    sanitized.panNo = toNullableTrimmed(raw.panNo ?? raw.pan_no);
  }
  if (hasAnyDefinedKey(raw, ["esiNo", "esi_no"])) {
    sanitized.esiNo = toNullableTrimmed(raw.esiNo ?? raw.esi_no);
  }
  if (hasAnyDefinedKey(raw, ["aadharNo", "aadhar_no"])) {
    sanitized.aadharNo = toNullableTrimmed(raw.aadharNo ?? raw.aadhar_no);
  }
  if (hasAnyDefinedKey(raw, ["role"])) {
    sanitized.role = toNullableTrimmed(raw.role);
  }
  if (hasAnyDefinedKey(raw, ["roleId", "role_id"])) {
    sanitized.roleId = toNullableIntOrNull(raw.roleId ?? raw.role_id);
  }
  if (hasAnyDefinedKey(raw, ["active", "is_active", "status"])) {
    const activeRaw = raw.active ?? raw.is_active;
    if (activeRaw !== undefined && activeRaw !== null) {
      sanitized.active = !(
        activeRaw === false ||
        activeRaw === 0 ||
        String(activeRaw).trim().toLowerCase() === "false"
      );
    } else if (raw.status !== undefined) {
      sanitized.active =
        String(raw.status).trim().toLowerCase() !== "inactive";
    }
  }
  if (hasAnyDefinedKey(raw, ["password"])) {
    const cleanPassword = toNullableTrimmed(raw.password);
    if (cleanPassword !== null) {
      sanitized.password = cleanPassword;
    }
  }

  // Final strict allow-list pass guaranteeing no extra keys can ever leak
  const strictOutput = {};
  for (const allowedKey of USER_UPDATE_ALLOWED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(sanitized, allowedKey)) {
      strictOutput[allowedKey] = sanitized[allowedKey];
    }
  }
  return strictOutput;
};

export const getUserDepartmentOptions = (users) =>
  unique([
    ...users.map((user) => user.department),
    "Production",
    "Quality",
    "HR",
    "Admin",
  ]);

export const getUserMachineOptions = (users) =>
  unique([
    ...users.map((user) => user.machine),
    "M/C 01",
    "M/C 02",
    "M/C 03",
    "M/C 04",
  ]);

const REMOVED_SHIFTS = new Set([
  "shifta",
  "shift a",
  "shiftb",
  "shift b",
  "shiftc",
  "shift c",
  "general",
]);

export const normalizeShiftValue = (s) => {
  if (!s) return "";
  const trimmed = String(s).trim().toLowerCase();
  if (trimmed === "shift a" || trimmed === "shifta" || trimmed === "a") return "a";
  if (trimmed === "shift b" || trimmed === "shiftb" || trimmed === "b") return "b";
  if (trimmed === "shift c" || trimmed === "shiftc" || trimmed === "c") return "c";
  if (trimmed === "general" || trimmed === "gen") return "gen";
  return trimmed;
};

export const getUserShiftOptions = (users) => {
  const fromUsers = (users || [])
    .map((user) => user.shift)
    .filter((s) => s && !REMOVED_SHIFTS.has(String(s).trim().toLowerCase()));
  return unique(["A", "B", "GEN", ...fromUsers]);
};

export const isUserInactive = (user) => {
  if (!user) return false;
  if (
    user.active === false ||
    user.is_active === false ||
    user.active === 0 ||
    user.is_active === 0
  ) {
    return true;
  }
  const statusStr = String(user.status || "").trim().toLowerCase();
  return statusStr === "inactive" || statusStr === "deactivated";
};

export const getUserDisplayStatus = (user) => {
  if (isUserInactive(user)) return "Inactive";
  const statusStr = String(user.status || "").trim().toLowerCase();
  if (statusStr === "active") return "Active";
  if (user.status === "Left" || (user.leavingDate && !user.status)) return "Left";
  return "Active";
};

export const filterUsers = (
  users,
  {
    search = "",
    plant = "",
    plantName = "",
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
  } = {},
) => {
  const query = search.toLowerCase();
  const dateFilter = { startDate, endDate, fromDate, toDate, date };

  return users.filter((user) => {
    const isInactive = isUserInactive(user);
    const text = [
      ...USER_COLUMNS.map((column) => user[column.key]),
      user.status,
      isInactive ? "inactive deactivated" : "active",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const matchesText = !query || text.includes(query);
    const matchesPlant = matchesHierarchyFilterValue(
      [user.plantLocation, user.plantName, user.plant, user.plantId],
      plant,
      plantName,
    );
    const matchesDepartment = matchesHierarchyFilterValue(
      [user.department, user.departmentName, user.departmentId],
      department,
      departmentName,
    );
    const matchesSubDepartment = matchesHierarchyFilterValue(
      [user.subDepartment, user.subDepartmentName, user.subDepartmentId],
      subDepartment,
      subDepartmentName,
    );
    const matchesLine = matchesHierarchyFilterValue(
      [user.line, user.lineName, user.lineId],
      line,
      lineName,
    );
    const matchesMachine = matchesHierarchyFilterValue(
      [user.machine, user.machineName, user.machineId],
      machine,
      machineName,
    );
    const matchesShift =
      !shift ||
      user.shift === shift ||
      normalizeShiftValue(user.shift) === normalizeShiftValue(shift);

    const matchesDate = matchesDateFilterRange(
      user.joiningDate || user.dateOfJoin || user.date || user.createdAt,
      dateFilter,
    );

    return (
      matchesText &&
      matchesPlant &&
      matchesDepartment &&
      matchesSubDepartment &&
      matchesLine &&
      matchesMachine &&
      matchesShift &&
      matchesDate
    );
  });
};

/* =========================================================================
   ROLE ASSIGNMENT -> LMS USERS DESIGNATION SYNCHRONIZATION HELPERS
   ========================================================================= */

export const USER_ROLE_DESIGNATIONS_KEY = "ntf_user_role_designations";

export const getRoleDesignationOverrides = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(USER_ROLE_DESIGNATIONS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const saveRoleDesignationOverride = (user, roleName, roleId) => {
  if (typeof window === "undefined" || !user) return {};
  try {
    const overrides = getRoleDesignationOverrides();
    const cleanRoleName = String(roleName || "").trim();
    const entry = {
      userId: user.id != null ? String(user.id) : null,
      payCode: user.payCode ? String(user.payCode).trim() : null,
      email: user.email ? String(user.email).trim().toLowerCase() : null,
      name: (user.empName || user.name || "").trim(),
      roleId: roleId != null ? String(roleId) : null,
      roleName: cleanRoleName,
      designation: cleanRoleName,
      updatedAt: new Date().toISOString(),
    };

    if (entry.userId) {
      overrides[`id_${entry.userId}`] = entry;
      overrides[entry.userId] = entry;
    }
    if (entry.payCode) {
      overrides[`payCode_${entry.payCode}`] = entry;
      overrides[entry.payCode] = entry;
    }
    if (entry.email) {
      overrides[`email_${entry.email}`] = entry;
      overrides[entry.email] = entry;
    }
    if (entry.name) {
      overrides[`name_${entry.name.toLowerCase()}`] = entry;
    }

    localStorage.setItem(USER_ROLE_DESIGNATIONS_KEY, JSON.stringify(overrides));

    // Dispatch event for instant sync to LMS Users table without needing page reload
    window.dispatchEvent(
      new CustomEvent("ntf:user-role-updated", {
        detail: entry,
      })
    );

    return overrides;
  } catch (err) {
    console.warn("Could not save role designation override:", err);
    return {};
  }
};

/* =========================================================================
   GENERAL USER EDITS PERSISTENCE & SYNCHRONIZATION HELPERS
   ========================================================================= */

export const USER_LOCAL_OVERRIDES_KEY = "ntf_user_local_overrides";

export const getUserLocalOverrides = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(USER_LOCAL_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const saveUserLocalOverride = (user) => {
  if (typeof window === "undefined" || !user) return {};
  try {
    const overrides = getUserLocalOverrides();
    const uId = user.id != null ? String(user.id) : null;
    const uPayCode = user.payCode ? String(user.payCode).trim() : null;
    const uPrevPayCode = user.previousPayCode
      ? String(user.previousPayCode).trim()
      : null;
    const uEmail = user.email ? String(user.email).trim().toLowerCase() : null;
    const uName = (user.empName || user.name || "").trim().toLowerCase();

    const entry = {
      ...user,
      updatedAt: new Date().toISOString(),
    };

    if (uId) {
      overrides[`id_${uId}`] = entry;
      overrides[uId] = entry;
    }
    if (uPayCode) {
      overrides[`payCode_${uPayCode}`] = entry;
      overrides[uPayCode] = entry;
    }
    if (uPrevPayCode && uPrevPayCode !== uPayCode) {
      overrides[`payCode_${uPrevPayCode}`] = entry;
      overrides[uPrevPayCode] = entry;
    }
    if (uEmail) {
      overrides[`email_${uEmail}`] = entry;
    }
    if (uName) {
      overrides[`name_${uName}`] = entry;
    }

    localStorage.setItem(USER_LOCAL_OVERRIDES_KEY, JSON.stringify(overrides));
    return overrides;
  } catch (err) {
    console.warn("Could not save user local override:", err);
    return {};
  }
};

export const applyUserLocalOverrides = (usersList = []) => {
  if (!Array.isArray(usersList)) return usersList;
  const overrides = getUserLocalOverrides();
  if (!overrides || Object.keys(overrides).length === 0) return usersList;

  const updatedList = usersList.map((user) => {
    const uId = user.id != null ? String(user.id) : "";
    const uPayCode = user.payCode ? String(user.payCode).trim() : "";
    const uEmail = user.email ? String(user.email).trim().toLowerCase() : "";
    const uName = (user.empName || user.name || "").trim().toLowerCase();

    const override =
      (uId && (overrides[`id_${uId}`] || overrides[uId])) ||
      (uPayCode && (overrides[`payCode_${uPayCode}`] || overrides[uPayCode])) ||
      (uEmail && overrides[`email_${uEmail}`]) ||
      (uName && overrides[`name_${uName}`]);

    if (!override) return user;

    return {
      ...user,
      ...override,
      id: user.id ?? override.id,
      sno: user.sno || override.sno,
    };
  });

  const seenIds = new Set(
    updatedList.map((u) => (u?.id != null ? String(u.id) : "")).filter(Boolean),
  );
  const seenPayCodes = new Set(
    updatedList
      .map((u) => (u?.payCode ? String(u.payCode).trim().toLowerCase() : ""))
      .filter(Boolean),
  );

  const seenEmails = new Set(
    updatedList
      .map((u) => (u?.email ? String(u.email).trim().toLowerCase() : ""))
      .filter(Boolean),
  );
  const seenNames = new Set(
    updatedList
      .map((u) => (u?.empName || u?.name || "").trim().toLowerCase())
      .filter(Boolean),
  );

  const appendedLocalUsers = [];
  Object.values(overrides).forEach((entry) => {
    if (!entry || typeof entry !== "object" || !entry._localAdded) return;
    const eId = entry.id != null ? String(entry.id) : "";
    const ePayCode = entry.payCode ? String(entry.payCode).trim().toLowerCase() : "";
    const eEmail = entry.email ? String(entry.email).trim().toLowerCase() : "";
    const eName = (entry.empName || entry.name || "").trim().toLowerCase();
    if (
      (eId && seenIds.has(eId)) ||
      (ePayCode && seenPayCodes.has(ePayCode)) ||
      (eEmail && seenEmails.has(eEmail)) ||
      (eName && seenNames.has(eName))
    ) {
      return;
    }
    if (eId) seenIds.add(eId);
    if (ePayCode) seenPayCodes.add(ePayCode);
    if (eEmail) seenEmails.add(eEmail);
    if (eName) seenNames.add(eName);
    appendedLocalUsers.push({
      ...entry,
      sno: updatedList.length + appendedLocalUsers.length + 1,
    });
  });

  return appendedLocalUsers.length > 0
    ? [...appendedLocalUsers, ...updatedList]
    : updatedList;
};

export const applyRoleDesignationOverrides = (usersList = []) => {
  if (!Array.isArray(usersList)) return usersList;

  // First apply general user local overrides (empName, payCode, joiningDate, _localAdded, etc.)
  const withUserOverrides = applyUserLocalOverrides(usersList);
  if (withUserOverrides.length === 0) return withUserOverrides;

  const overrides = getRoleDesignationOverrides();
  if (!overrides || Object.keys(overrides).length === 0) return withUserOverrides;

  return withUserOverrides.map((user) => {
    const uId = user.id != null ? String(user.id) : "";
    const uPayCode = user.payCode ? String(user.payCode).trim() : "";
    const uEmail = user.email ? String(user.email).trim().toLowerCase() : "";
    const uName = (user.empName || user.name || "").trim().toLowerCase();

    const match =
      (uId && (overrides[`id_${uId}`] || overrides[uId])) ||
      (uPayCode && (overrides[`payCode_${uPayCode}`] || overrides[uPayCode])) ||
      (uEmail && (overrides[`email_${uEmail}`] || overrides[uEmail])) ||
      (uName && overrides[`name_${uName}`]);

    if (!match) return user;

    const newDesignation = typeof match === "object" ? match.designation || match.roleName : match;
    const newRoleId = typeof match === "object" ? match.roleId : null;
    const newRoleName = typeof match === "object" ? match.roleName : match;

    if (!newDesignation) return user;

    return {
      ...user,
      designation: newDesignation,
      ...(newRoleId ? { roleId: newRoleId, role_id: newRoleId } : {}),
      ...(newRoleName ? { role: newRoleName, roleName: newRoleName } : {}),
    };
  });
};

/**
 * Formats a list of user rows into flat spreadsheet-ready objects using all Users table columns.
 */
export const buildUsersExportRows = (rows = [], columns = USER_COLUMNS) => {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const tableColumns = [
    { label: "SNo", key: "sno" },
    { label: "Status", key: "status" },
    ...columns.filter((col) => col.key !== "sno" && col.key !== "status"),
  ];

  return rows.map((user, index) => {
    const rowObj = {};
    for (const column of tableColumns) {
      if (column.key === "sno") {
        rowObj[column.label] = index + 1;
      } else if (column.key === "status") {
        rowObj[column.label] = getUserDisplayStatus(user);
      } else if (USER_DATE_KEYS.includes(column.key)) {
        const rawVal = user?.[column.key];
        const formatted = rawVal ? formatDate(rawVal) : "";
        rowObj[column.label] = formatted === "-" ? "" : formatted;
      } else {
        const rawVal = user?.[column.key];
        rowObj[column.label] =
          rawVal !== null && rawVal !== undefined ? String(rawVal) : "";
      }
    }
    if (user?.role && !rowObj.Role) {
      rowObj.Role = String(user.role);
    }
    return rowObj;
  });
};

export const formatExportFilename = (prefix = "users_list", date = new Date()) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${prefix}_${yyyy}-${mm}-${dd}.xlsx`;
};

/**
 * Validates strict top-to-bottom user hierarchy before Add/Edit submission:
 * Plant > Department > Sub-Department > Line > Machine.
 * Returns an error message string if invalid, or "" when valid.
 */
export const validateUserHierarchySubmission = (
  form = {},
  { modalDepartmentOptions = [], modalLoadingDepts = false } = {},
) => {
  const hasPlant =
    hasHierarchySelection(form.plantId) ||
    hasHierarchySelection(form.plantLocation);
  const hasDept =
    hasHierarchySelection(form.department) ||
    hasHierarchySelection(form.departmentId);
  const hasSubDept =
    hasHierarchySelection(form.subDepartment) ||
    hasHierarchySelection(form.subDepartmentId);
  const hasLine =
    hasHierarchySelection(form.line) || hasHierarchySelection(form.lineId);
  const hasMachine =
    hasHierarchySelection(form.machine) ||
    hasHierarchySelection(form.machineId);

  if (hasDept && !hasPlant) {
    return "Please select a Plant before assigning a Department.";
  }

  if (hasDept && hasPlant && !modalLoadingDepts) {
    const matchedDept = findMatchingHierarchyOption(
      form.departmentId,
      form.department,
      modalDepartmentOptions,
    );
    if (!matchedDept) {
      return "Selected Department does not belong to the chosen Plant. Please select a valid Department.";
    }
  }

  if (hasSubDept && !hasDept) {
    return "Please select a Department before assigning a Sub-Department.";
  }
  if (hasLine && !hasSubDept) {
    return "Please select a Sub-Department before assigning a Line.";
  }
  if (hasMachine && !hasLine) {
    return "Please select a Line before assigning a Machine.";
  }

  return "";
};

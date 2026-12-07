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
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
  const parts = str.split(/[-/]/);
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parts[0].padStart(2, "0");
    const month = parts[1].padStart(2, "0");
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  return str;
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

  const appendedLocalUsers = [];
  Object.values(overrides).forEach((entry) => {
    if (!entry || typeof entry !== "object" || !entry._localAdded) return;
    const eId = entry.id != null ? String(entry.id) : "";
    const ePayCode = entry.payCode ? String(entry.payCode).trim().toLowerCase() : "";
    if ((eId && seenIds.has(eId)) || (ePayCode && seenPayCodes.has(ePayCode))) {
      return;
    }
    if (eId) seenIds.add(eId);
    if (ePayCode) seenPayCodes.add(ePayCode);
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

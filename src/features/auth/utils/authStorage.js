import {
  DOJO_TRAINEE_DESIGNATION,
  isDojoTrainee,
  isExcludedEmployeeDesignation,
  isHodUser,
  isRegularEmployeeUser,
} from "@/features/lms/utils/traineeUtils.js";

const TOKEN_KEY = "token";
const ACCESS_TOKEN_KEY = "access_token";
const USER_KEY = "user";
const LOGGED_IN_KEY = "isLoggedIn";
const EMPLOYEE_SESSION_KEY = "employee_session";
const DOJO_TRAINER_SESSION_KEY = "dojo_trainer_session";
const THREE_DAY_TRAINEE_SESSION_KEY = "three_day_trainee_session";
const HOD_SESSION_KEY = "hod_session";

const INVALID_TOKENS = new Set([
  "",
  "null",
  "undefined",
  "false",
  "true",
  "nan",
  "[object object]",
]);

const toCleanString = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val).trim();
  return "";
};

const extractRoleString = (rawRole) => {
  if (!rawRole) return "";
  if (typeof rawRole === "string") return rawRole.trim();
  if (typeof rawRole === "object") {
    return toCleanString(
      rawRole.name ?? rawRole.roleName ?? rawRole.role_name ?? rawRole.code ?? rawRole.type
    );
  }
  return "";
};

/**
 * Safely decode a JWT payload object without throwing.
 */
export const decodeTokenPayload = (token) => {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const jsonPayload = decodeURIComponent(
      atob(padded)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const payload = JSON.parse(jsonPayload);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Extract normalized departmentId and departmentName from any user/auth/JWT object shape.
 */
export const extractDepartmentInfo = (source = {}) => {
  if (!source || typeof source !== "object") {
    return { departmentId: null, departmentName: "" };
  }

  const deptObj =
    source.department && typeof source.department === "object"
      ? source.department
      : null;

  let rawId =
    source.departmentId ??
    source.department_id ??
    source.deptId ??
    source.dept_id ??
    deptObj?.id ??
    deptObj?.departmentId ??
    deptObj?.department_id ??
    null;

  let rawName =
    toCleanString(source.departmentName) ||
    toCleanString(source.department_name) ||
    toCleanString(source.deptName) ||
    toCleanString(source.dept_name) ||
    toCleanString(deptObj?.departmentName) ||
    toCleanString(deptObj?.department_name) ||
    toCleanString(deptObj?.name) ||
    "";

  if (!deptObj && source.department !== null && source.department !== undefined) {
    const deptStr = toCleanString(source.department);
    if (deptStr) {
      // If `department` is purely numeric and we have no explicit departmentId, treat it as ID;
      // otherwise treat it as the department name.
      if (/^\d+$/.test(deptStr) && (rawId === null || rawId === undefined || rawId === "")) {
        rawId = Number(deptStr);
      } else if (!/^\d+$/.test(deptStr) && !rawName) {
        rawName = deptStr;
      }
    }
  }

  let departmentId = null;
  if (rawId !== null && rawId !== undefined && toCleanString(rawId) !== "") {
    const idStr = toCleanString(rawId);
    const asNum = Number(idStr);
    departmentId = Number.isFinite(asNum) && idStr !== "" ? asNum : idStr;
  }

  return {
    departmentId,
    departmentName: rawName,
  };
};

/**
 * Normalize a user object from login response, stored session, and/or JWT claims
 * so role, IDs, and department identifiers are always preserved consistently.
 */
export const normalizeSessionUser = (...sources) => {
  const validSources = sources.filter((s) => s && typeof s === "object");
  if (validSources.length === 0) return null;

  const merged = Object.assign({}, ...validSources);

  let resolvedDeptId = null;
  let resolvedDeptName = "";

  // Prefer later (more specific) sources while falling back to earlier ones
  for (let i = validSources.length - 1; i >= 0; i -= 1) {
    const { departmentId, departmentName } = extractDepartmentInfo(validSources[i]);
    if (resolvedDeptId === null && departmentId !== null) {
      resolvedDeptId = departmentId;
    }
    if (!resolvedDeptName && departmentName) {
      resolvedDeptName = departmentName;
    }
  }

  const resolvedId =
    merged.id ??
    merged.userId ??
    merged.user_id ??
    merged.operatorId ??
    merged.operator_id ??
    merged.supervisorId ??
    merged.supervisor_id ??
    (merged.sub !== undefined && /^\d+$/.test(String(merged.sub)) ? Number(merged.sub) : merged.sub) ??
    null;

  const roleStr =
    extractRoleString(merged.role) ||
    toCleanString(merged.roleName) ||
    toCleanString(merged.role_name) ||
    toCleanString(merged.roleType) ||
    toCleanString(merged.role_type) ||
    "";

  const empNameStr =
    toCleanString(merged.empName) ||
    toCleanString(merged.emp_name) ||
    toCleanString(merged.full_name) ||
    toCleanString(merged.fullName) ||
    toCleanString(merged.name) ||
    "";

  const usernameStr =
    toCleanString(merged.username) ||
    toCleanString(merged.user_name) ||
    empNameStr ||
    "";

  const payCodeStr =
    toCleanString(merged.payCode) ||
    toCleanString(merged.paycode) ||
    toCleanString(merged.pay_code) ||
    "";

  const plantObj =
    merged.plant && typeof merged.plant === "object" ? merged.plant : null;
  const resolvedPlantId =
    merged.plantId ?? merged.plant_id ?? plantObj?.id ?? plantObj?.plantId ?? null;

  const normalized = {
    ...merged,
    id: resolvedId,
    userId: resolvedId,
    username: usernameStr,
    name: toCleanString(merged.name) || empNameStr || usernameStr,
    empName: empNameStr || toCleanString(merged.name) || usernameStr,
    email: toCleanString(merged.email),
    payCode: payCodeStr,
    paycode: payCodeStr,
    role: roleStr,
    roleName: toCleanString(merged.roleName) || toCleanString(merged.role_name) || roleStr,
    roleType: toCleanString(merged.roleType) || toCleanString(merged.role_type) || roleStr,
    designation: toCleanString(merged.designation),
    departmentId: resolvedDeptId,
    department_id: resolvedDeptId,
    departmentName: resolvedDeptName,
    department_name: resolvedDeptName,
    department: resolvedDeptName || (resolvedDeptId !== null ? String(resolvedDeptId) : ""),
    ...(resolvedPlantId !== null && resolvedPlantId !== undefined
      ? { plantId: resolvedPlantId, plant_id: resolvedPlantId }
      : {}),
  };

  // Strip raw token fields from stored user object to avoid duplication
  delete normalized.access_token;
  delete normalized.token;
  delete normalized.accessToken;
  delete normalized.jwt;
  delete normalized.token_type;

  return normalized;
};

/**
 * Persist the session returned by POST /api/auth/login
 */
export const saveSession = (authData = {}) => {
  if (!authData || typeof authData !== "object") return;
  clearAuthSession();
  const data = authData.data && typeof authData.data === "object" && !Array.isArray(authData.data)
    ? authData.data
    : authData;

  const jwt = data.access_token || data.token || data.accessToken || data.jwt;
  const nestedUser =
    (data.user && typeof data.user === "object" ? data.user : null) ||
    (data.userInfo && typeof data.userInfo === "object" ? data.userInfo : null) ||
    (data.userData && typeof data.userData === "object" ? data.userData : null);

  let cleanJwt = null;
  if (jwt && typeof jwt === "string") {
    const trimmed = jwt.trim();
    if (!INVALID_TOKENS.has(trimmed.toLowerCase())) {
      cleanJwt = trimmed;
      localStorage.setItem(TOKEN_KEY, cleanJwt);
      localStorage.setItem(ACCESS_TOKEN_KEY, cleanJwt);
    }
  }

  const jwtPayload = cleanJwt ? decodeTokenPayload(cleanJwt) : null;
  const jwtUser =
    jwtPayload?.user && typeof jwtPayload.user === "object" ? jwtPayload.user : null;

  // Preserve embedded department operators/users list if returned by /api/auth/login
  const embeddedOperators =
    (Array.isArray(data.operators) ? data.operators : null) ||
    (Array.isArray(data.department_operators) ? data.department_operators : null) ||
    (Array.isArray(data.departmentOperators) ? data.departmentOperators : null) ||
    (Array.isArray(nestedUser?.operators) ? nestedUser.operators : null);

  const normalizedUser = normalizeSessionUser(
    jwtPayload,
    jwtUser,
    data,
    nestedUser
  );

  if (normalizedUser) {
    if (embeddedOperators) {
      normalizedUser.departmentOperators = embeddedOperators;
    }
    localStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
  }

  localStorage.removeItem(EMPLOYEE_SESSION_KEY);
  localStorage.removeItem(DOJO_TRAINER_SESSION_KEY);
  localStorage.removeItem(THREE_DAY_TRAINEE_SESSION_KEY);
  localStorage.removeItem("supervisor_session");
  localStorage.setItem(LOGGED_IN_KEY, "true");
};

/**
 * Merge additional resolved fields (e.g. hydrated departmentId / departmentName)
 * into the active stored user session so they persist across page reloads.
 */
export const updateStoredUser = (updates = {}) => {
  if (!updates || typeof updates !== "object") return null;
  try {
    const current = getUser() || {};
    const merged = normalizeSessionUser(current, updates);
    if (merged) {
      localStorage.setItem(USER_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return null;
  }
};

/**
 * Retrieve the JWT token from localStorage or sessionStorage with fallback keys
 */
export const getToken = () => {
  try {
    let raw =
      localStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(ACCESS_TOKEN_KEY) ||
      localStorage.getItem("accessToken") ||
      localStorage.getItem("jwt") ||
      localStorage.getItem("authToken") ||
      sessionStorage.getItem(TOKEN_KEY) ||
      sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
      sessionStorage.getItem("accessToken") ||
      null;

    if (!raw) {
      const userRaw =
        localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      if (userRaw && userRaw !== "undefined" && userRaw !== "null") {
        try {
          const userObj = JSON.parse(userRaw);
          raw =
            userObj?.token ||
            userObj?.access_token ||
            userObj?.accessToken ||
            userObj?.jwt ||
            null;
        } catch {
          // Ignore parse errors
        }
      }
    }

    if (!raw) return null;

    let token = String(raw).trim();
    if (token.startsWith('"') && token.endsWith('"')) {
      try {
        token = JSON.parse(token);
      } catch {
        token = token.slice(1, -1).trim();
      }
    }

    // Guard against literal falsy or non-token strings
    if (!token || INVALID_TOKENS.has(token.toLowerCase()) || token.length < 10) {
      return null;
    }

    return token;
  } catch {
    return null;
  }
};

/**
 * Parse and verify whether a JWT has expired.
 * Returns true if expired or invalid.
 */
export const isTokenExpired = (token = getToken()) => {
  if (!token || typeof token !== "string") return true;

  if (
    localStorage.getItem(EMPLOYEE_SESSION_KEY) === "true" ||
    localStorage.getItem(DOJO_TRAINER_SESSION_KEY) === "true" ||
    localStorage.getItem(THREE_DAY_TRAINEE_SESSION_KEY) === "true" ||
    localStorage.getItem(HOD_SESSION_KEY) === "true"
  ) {
    return false;
  }

  try {
    const parts = token.split(".");
    // A valid JWT must consist of 3 parts (header.payload.signature)
    if (parts.length !== 3) {
      return true;
    }

    const base64Url = parts[1];
    if (!base64Url) return true;

    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );

    const payload = JSON.parse(jsonPayload);
    if (!payload || typeof payload !== "object") {
      return true;
    }

    if (payload.exp && typeof payload.exp === "number") {
      // 5-second skew buffer
      return Date.now() >= payload.exp * 1000 - 5000;
    }

    return false;

  } catch {
    // Parsing, decoding, or JSON error indicates a corrupt/invalid token
    return true;
  }
};

export const getUser = () => {
  try {
    let storedUser = null;
    const raw =
      localStorage.getItem(USER_KEY) ||
      sessionStorage.getItem(USER_KEY);
    if (raw && raw !== "undefined" && raw !== "null") {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          storedUser = parsed;
        }
      } catch {
        // Fallback to token payload
      }
    }

    const token = getToken();
    const payload = token ? decodeTokenPayload(token) : null;
    const payloadUser =
      payload?.user && typeof payload.user === "object" ? payload.user : null;

    if (storedUser) {
      return normalizeSessionUser(payload, payloadUser, storedUser);
    }

    if (payloadUser) {
      return normalizeSessionUser(payload, payloadUser);
    }

    if (
      payload &&
      (payload.sub !== undefined ||
        payload.id !== undefined ||
        payload.user_id !== undefined ||
        payload.username ||
        payload.email ||
        payload.role)
    ) {
      return normalizeSessionUser(payload);
    }

    return null;
  } catch {
    return null;
  }
};

/**
 * Retrieve the normalized department scope for a user (especially Supervisors).
 */
export const getSupervisorDepartment = (targetUser = null) => {
  const user = targetUser || getUser();
  if (!user || typeof user !== "object") {
    return { departmentId: null, departmentName: "", hasDepartment: false };
  }
  const { departmentId, departmentName } = extractDepartmentInfo(user);
  return {
    departmentId,
    departmentName,
    hasDepartment: departmentId !== null || Boolean(departmentName),
  };
};

export const isAuthenticated = () => {
  const token = getToken();
  if (!token) return false;
  if (isTokenExpired(token)) {
    clearSession();
    return false;
  }
  return true;
};

/**
 * Check if the active session belongs to an Employee / Operator
 */
export const isHod = (targetUser = null) => {
  const user = targetUser || getUser();
  if (!user) return false;
  if (user.isHod === true || isHodUser(user)) return true;
  const role = extractRoleString(user.role).trim().toLowerCase();
  const roleName = toCleanString(user.roleName || user.role_name).toLowerCase();
  return role === "hod" || roleName === "hod";
};

export const saveHodSession = (hodData = {}) => {
  clearAuthSession();
  const user = normalizeSessionUser({
    ...hodData,
    designation: hodData.designation || "HOD",
    role: "HOD",
    isHod: true,
  });

  const sessionToken = `hod_hdr.${btoa(
    unescape(
      encodeURIComponent(
        JSON.stringify({
          id: user.id ?? null,
          role: "HOD",
          designation: user.designation || "HOD",
          sub: user.email || user.empName || user.username || "hod",
          empName: user.empName || user.name || "",
          payCode: user.payCode || user.paycode || "",
          departmentId: user.departmentId ?? null,
          departmentName: user.departmentName || user.department || "",
          exp: Math.floor(Date.now() / 1000) + 86400 * 30,
        })
      )
    )
  )}.hod_sig`;

  localStorage.setItem(TOKEN_KEY, sessionToken);
  localStorage.setItem(ACCESS_TOKEN_KEY, sessionToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(LOGGED_IN_KEY, "true");
  localStorage.setItem(HOD_SESSION_KEY, "true");
};

export const isEmployee = (targetUser = null) => {
  const user = targetUser || getUser();
  if (!user) return false;
  if (isThreeDayTrainee(user) || isHod(user)) return false;
  if (isDojoTrainee(user) && user.isDepartmentAssigned !== true) return false;

  const desig = toCleanString(user.designation);
  if (desig && isExcludedEmployeeDesignation(desig)) return false;

  if (isRegularEmployeeUser(user)) return true;

  const role = extractRoleString(user.role).toUpperCase();
  const roleName = toCleanString(user.roleName || user.role_name).toUpperCase();
  if (
    role === "OPERATOR" ||
    role === "EMPLOYEE" ||
    roleName === "OPERATOR" ||
    roleName === "EMPLOYEE" ||
    user.isEmployee === true
  ) {
    return true;
  }

  return Boolean(!targetUser && localStorage.getItem(EMPLOYEE_SESSION_KEY) === "true");
};

/**
 * Persist live Operator session fetched from backend Users API
 */
export const saveEmployeeSession = (employeeData = {}) => {
  clearAuthSession();
  const user = normalizeSessionUser({
    ...employeeData,
    role: employeeData.role || "OPERATOR",
    isEmployee: true,
  });

  const sessionToken = `emp_hdr.${btoa(
    unescape(
      encodeURIComponent(
        JSON.stringify({
          id: user.id ?? null,
          role: "OPERATOR",
          sub: user.email || user.payCode || user.username || "operator",
          empName: user.empName || user.name || "",
          payCode: user.payCode || user.paycode || "",
          departmentId: user.departmentId ?? null,
          departmentName: user.departmentName || "",
          exp: Math.floor(Date.now() / 1000) + 86400 * 30,
        })
      )
    )
  )}.emp_sig`;

  localStorage.setItem(TOKEN_KEY, sessionToken);
  localStorage.setItem(ACCESS_TOKEN_KEY, sessionToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(LOGGED_IN_KEY, "true");
  localStorage.setItem(EMPLOYEE_SESSION_KEY, "true");
  localStorage.removeItem(DOJO_TRAINER_SESSION_KEY);
  localStorage.removeItem(THREE_DAY_TRAINEE_SESSION_KEY);
  localStorage.removeItem("supervisor_session");
};

/**
 * Normalize a role/designation string for Dojo Trainer matching
 * (e.g. "Dojo Trainer", "dojo_trainer", "DOJO-TRAINER").
 */
const isDojoTrainerText = (val) => {
  const normalized = toCleanString(val)
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized === "dojo trainer";
};

/**
 * Check if the active session belongs to a Dojo Trainer
 */
export const isDojoTrainer = (targetUser = null) => {
  if (!targetUser && localStorage.getItem(DOJO_TRAINER_SESSION_KEY) === "true") {
    return true;
  }
  const user = targetUser || getUser();
  if (!user) return false;
  if (user.isDojoTrainer === true || user.is_dojo_trainer === true) return true;
  const designation = toCleanString(user.designation);
  const role = extractRoleString(user.role);
  const roleName = toCleanString(user.roleName || user.role_name);
  const roleType = toCleanString(user.roleType || user.role_type);
  return (
    isDojoTrainerText(designation) ||
    isDojoTrainerText(role) ||
    isDojoTrainerText(roleName) ||
    isDojoTrainerText(roleType)
  );
};

/**
 * Persist live Dojo Trainer session fetched from backend Users API
 */
export const saveDojoTrainerSession = (trainerData = {}) => {
  clearAuthSession();
  const user = normalizeSessionUser({
    ...trainerData,
    designation: trainerData.designation || "Dojo Trainer",
    role: trainerData.role || "DOJO_TRAINER",
    isDojoTrainer: true,
  });

  const sessionToken = `dt_hdr.${btoa(
    unescape(
      encodeURIComponent(
        JSON.stringify({
          id: user.id ?? null,
          role: "DOJO_TRAINER",
          designation: user.designation || "Dojo Trainer",
          sub: user.email || user.empName || user.username || "dojo_trainer",
          empName: user.empName || user.name || "",
          payCode: user.payCode || user.paycode || "",
          departmentId: user.departmentId ?? null,
          departmentName: user.departmentName || "",
          exp: Math.floor(Date.now() / 1000) + 86400 * 30,
        })
      )
    )
  )}.dt_sig`;

  localStorage.setItem(TOKEN_KEY, sessionToken);
  localStorage.setItem(ACCESS_TOKEN_KEY, sessionToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(LOGGED_IN_KEY, "true");
  localStorage.setItem(DOJO_TRAINER_SESSION_KEY, "true");
  localStorage.removeItem(EMPLOYEE_SESSION_KEY);
  localStorage.removeItem(THREE_DAY_TRAINEE_SESSION_KEY);
  localStorage.removeItem("supervisor_session");
};

/**
 * Check if the active session belongs to a 3-Day Dojo Trainee
 */
export const isThreeDayTrainee = (targetUser = null) => {
  const user = targetUser || getUser();
  if (!user) return false;
  if (user.isDepartmentAssigned === true) return false;
  if (isDojoTrainee(user)) return true;

  const designation = toCleanString(user.designation).toLowerCase();
  if (designation && !isDojoTrainee(designation)) {
    return false;
  }

  const role = extractRoleString(user.role).toLowerCase().replace(/[\s-]+/g, "_");
  const roleName = toCleanString(user.roleName || user.role_name)
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return (
    role === "dojo_trainee" ||
    role === "3_day_trainee" ||
    role === "three_day_trainee" ||
    roleName === "dojo_trainee" ||
    roleName === "3_day_trainee"
  );
};

/**
 * Persist 3-Day Dojo Trainee session validated from Dojo Management records
 */
export const saveThreeDayTraineeSession = (traineeData = {}) => {
  clearAuthSession();
  const user = normalizeSessionUser({
    ...traineeData,
    designation: traineeData.designation || DOJO_TRAINEE_DESIGNATION,
    role: "dojo_trainee",
    roleName: "dojo_trainee",
    trainingStatus: "Under 3 Days Training",
    isThreeDayTrainee: true,
  });

  const sessionToken = `trn3_hdr.${btoa(
    unescape(
      encodeURIComponent(
        JSON.stringify({
          id: user.id ?? null,
          role: "dojo_trainee",
          sub: user.traineeId || user.payCode || user.empName || "dojo_trainee",
          empName: user.empName || user.name || "",
          traineeId: user.traineeId || user.payCode || "",
          payCode: user.payCode || user.traineeId || "",
          trainingDay: user.trainingDay || "Day 1",
          dayNumber: user.dayNumber || 1,
          trainingStatus: "Under 3 Days Training",
          exp: Math.floor(Date.now() / 1000) + 86400 * 30,
        })
      )
    )
  )}.trn3_sig`;

  localStorage.setItem(TOKEN_KEY, sessionToken);
  localStorage.setItem(ACCESS_TOKEN_KEY, sessionToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  localStorage.setItem(LOGGED_IN_KEY, "true");
  localStorage.setItem(THREE_DAY_TRAINEE_SESSION_KEY, "true");
  localStorage.removeItem(EMPLOYEE_SESSION_KEY);
  localStorage.removeItem(DOJO_TRAINER_SESSION_KEY);
  localStorage.removeItem("supervisor_session");
};

/**
 * Check if the active session belongs to a Supervisor authenticated via /api/auth/login
 */
export const isSupervisor = (targetUser = null) => {
  const user = targetUser || getUser();
  if (!user) return false;
  if (user.isSupervisor === true || user.is_supervisor === true) return true;
  const role = extractRoleString(user.role).toUpperCase();
  const roleName = toCleanString(user.roleName || user.role_name).toUpperCase();
  const roleType = toCleanString(user.roleType || user.role_type).toUpperCase();
  const designation = toCleanString(user.designation).toLowerCase();
  return (
    role === "SUPERVISOR" ||
    roleName === "SUPERVISOR" ||
    roleType === "SUPERVISOR" ||
    designation === "supervisor"
  );
};

/**
 * Clear all session data on logout or when the token becomes invalid
 */
/**
 * Clear all auth/session/role/trainee-session keys on logout or before a new login
 * without touching persisted LMS data stores (users, departments, operators, plants, papers).
 */
export const clearAuthSession = () => {
  const keys = [
    TOKEN_KEY,
    ACCESS_TOKEN_KEY,
    "accessToken",
    "jwt",
    "authToken",
    USER_KEY,
    "authUser",
    "currentUser",
    LOGGED_IN_KEY,
    "isAuthenticated",
    EMPLOYEE_SESSION_KEY,
    DOJO_TRAINER_SESSION_KEY,
    THREE_DAY_TRAINEE_SESSION_KEY,
    HOD_SESSION_KEY,
    "supervisor_session",
    "role",
    "userRole",
    "designation",
  ];

  try {
    keys.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  } catch {
    // Ignore storage clearing exceptions
  }
};

export const clearSession = clearAuthSession;

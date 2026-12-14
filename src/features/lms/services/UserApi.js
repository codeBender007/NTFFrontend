import api from "../../../api/axios.js";
import DepartmentApi from "./DepartmentApi.js";
import { extractDepartmentInfo } from "../../auth/utils/authStorage.js";
import {
  applyRoleDesignationOverrides,
  applyUserLocalOverrides,
  buildUserUpdatePayload,
  isUserInactive,
} from "../utils/userUtils.js";
import {
  isDisabledTraineeRecord,
  isDojoTrainee,
  isExcludedEmployeeDesignation,
  isRegularEmployeeUser,
} from "../utils/traineeUtils.js";

const toSafeStr = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val).trim();
  if (typeof val === "object") {
    return String(
      val.name ??
        val.departmentName ??
        val.department_name ??
        val.lineName ??
        val.line_name ??
        val.subDepartmentName ??
        val.sub_department_name ??
        val.machineName ??
        val.machine_name ??
        val.roleName ??
        val.role_name ??
        val.label ??
        ""
    ).trim();
  }
  return "";
};

/**
 * Unwraps user arrays from any supported backend response envelope:
 * [...], { data: [...] }, { items: [...] }, { users: [...] }, { operators: [...] }, { results: [...] }
 */
export const extractUsersArray = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.users)) return payload.users;
  if (Array.isArray(payload.operators)) return payload.operators;
  if (Array.isArray(payload.results)) return payload.results;
  if (payload.data && typeof payload.data === "object") {
    if (Array.isArray(payload.data.items)) return payload.data.items;
    if (Array.isArray(payload.data.users)) return payload.data.users;
    if (Array.isArray(payload.data.operators)) return payload.data.operators;
  }
  return [];
};

const PRIVILEGED_ROLES = new Set([
  "supervisor",
  "admin",
  "super_admin",
  "superadmin",
  "super admin",
  "administrator",
]);

/**
 * Determines whether a raw/normalized user record represents an active Operator
 * (and is not a Supervisor, Admin, or inactive user).
 */
export const isOperatorUserRecord = (user, excludeUserId = null) => {
  if (!user || typeof user !== "object") return false;
  if (isUserInactive(user)) return false;

  if (
    excludeUserId !== null &&
    excludeUserId !== undefined &&
    user.id !== null &&
    user.id !== undefined &&
    String(user.id) === String(excludeUserId)
  ) {
    return false;
  }

  if (
    user.isSupervisor === true ||
    user.is_supervisor === true ||
    user.isAdmin === true ||
    user.is_superuser === true
  ) {
    return false;
  }

  if (isDisabledTraineeRecord(user)) {
    return false;
  }
  if (isDojoTrainee(user) && user.isDepartmentAssigned !== true) {
    return false;
  }

  const roleStr = (
    toSafeStr(user.role) ||
    toSafeStr(user.roleName) ||
    toSafeStr(user.role_name) ||
    toSafeStr(user.roleType) ||
    toSafeStr(user.role_type)
  ).toLowerCase();

  const desigStr = toSafeStr(user.designation);

  if (
    PRIVILEGED_ROLES.has(roleStr) ||
    isExcludedEmployeeDesignation(roleStr) ||
    isExcludedEmployeeDesignation(desigStr)
  ) {
    return false;
  }

  if (isRegularEmployeeUser(user)) {
    return true;
  }

  if (
    user.isOperator === true ||
    user.is_operator === true ||
    user.isEmployee === true ||
    user.is_employee === true ||
    roleStr === "operator" ||
    roleStr === "employee"
  ) {
    return true;
  }

  return Boolean(desigStr && !isExcludedEmployeeDesignation(desigStr));
};

/**
 * Checks whether a user record belongs to the target department (by ID or case-insensitive name).
 */
export const doesUserMatchDepartment = (
  user,
  { departmentId = null, departmentName = "" } = {}
) => {
  if (!user || typeof user !== "object") return false;
  const hasTargetId = departmentId !== null && departmentId !== undefined && String(departmentId).trim() !== "";
  const cleanTargetName = toSafeStr(departmentName).toLowerCase();

  if (!hasTargetId && !cleanTargetName) return false;

  const { departmentId: userDeptId, departmentName: userDeptName } =
    extractDepartmentInfo(user);
  const hasUserId =
    userDeptId !== null && userDeptId !== undefined && String(userDeptId).trim() !== "";
  const cleanUserName = toSafeStr(userDeptName).toLowerCase();

  if (hasTargetId && hasUserId) {
    return String(userDeptId).trim() === String(departmentId).trim();
  }

  if (cleanTargetName && cleanUserName) {
    return cleanUserName === cleanTargetName;
  }

  return false;
};

/**
 * Maps a backend user object onto a safe normalized UI operator object (guaranteeing string primitives).
 */
export const normalizeOperatorRecord = (u = {}) => {
  const { departmentId, departmentName } = extractDepartmentInfo(u);
  const subDeptObj =
    u.subDepartment && typeof u.subDepartment === "object" ? u.subDepartment : null;
  const lineObj = u.line && typeof u.line === "object" ? u.line : null;
  const machineObj =
    u.machine && typeof u.machine === "object" ? u.machine : null;

  return {
    id: u.id ?? u.user_id ?? u.userId ?? u.operator_id ?? u.operatorId,
    empName:
      toSafeStr(u.empName) ||
      toSafeStr(u.emp_name) ||
      toSafeStr(u.full_name) ||
      toSafeStr(u.fullName) ||
      toSafeStr(u.name) ||
      toSafeStr(u.username) ||
      "",
    payCode:
      toSafeStr(u.payCode) ||
      toSafeStr(u.paycode) ||
      toSafeStr(u.pay_code) ||
      "",
    departmentId,
    department: departmentName,
    subDepartment:
      toSafeStr(u.subDepartmentName) ||
      toSafeStr(u.sub_department_name) ||
      toSafeStr(subDeptObj) ||
      (typeof u.subDepartment === "string" ? u.subDepartment.trim() : ""),
    line:
      toSafeStr(u.lineName) ||
      toSafeStr(u.line_name) ||
      toSafeStr(lineObj) ||
      (typeof u.line === "string" ? u.line.trim() : ""),
    machine:
      toSafeStr(u.machineName) ||
      toSafeStr(u.machine_name) ||
      toSafeStr(machineObj) ||
      (typeof u.machine === "string" ? u.machine.trim() : ""),
    joiningDate:
      toSafeStr(u.dateOfJoining) ||
      toSafeStr(u.date_of_joining) ||
      toSafeStr(u.joiningDate) ||
      toSafeStr(u.joining_date) ||
      "",
    designation: toSafeStr(u.designation) || toSafeStr(u.role) || "Operator",
    email: toSafeStr(u.email),
  };
};

const UserApi = {
  // GET - /lms/users/
  // Filters: plantId, departmentId, subDepartmentId, lineId, machineId, shift, startDate, endDate, skillLevel, active, skip, limit
  getUsers: (params, config = {}) =>
    api.get("/lms/users/", { timeout: 15000, ...config, params }),

  // Fetch all pages of live users directly from GET /lms/users/ (handles pagination & wrapped envelopes)
  getAllUsers: async (extraParams = {}, config = {}) => {
    const pageSize = 1000;
    const maxPages = 10;
    const allUsers = [];

    for (let page = 0; page < maxPages; page += 1) {
      const res = await api.get("/lms/users/", {
        timeout: 15000,
        ...config,
        params: {
          ...extraParams,
          skip: page * pageSize,
          limit: pageSize,
        },
      });

      const batch = extractUsersArray(res?.data);
      allUsers.push(...batch);

      if (batch.length < pageSize) {
        break;
      }
    }

    return allUsers;
  },

  /**
   * Resolves a logged-in supervisor's departmentId and departmentName using session state,
   * falling back to GET /lms/users/{id}, GET /lms/users/, and GET /lms/departments/ if missing.
   */
  resolveSupervisorDepartment: async (sessionUser = {}, config = {}) => {
    let { departmentId, departmentName } = extractDepartmentInfo(sessionUser);
    let matchedUser = null;

    const userId = sessionUser?.id ?? sessionUser?.userId ?? sessionUser?.user_id;
    const numericId =
      userId !== null && userId !== undefined && /^\d+$/.test(String(userId).trim())
        ? Number(userId)
        : null;

    // 1. Try GET /lms/users/{userId} if department info is incomplete and we have a numeric ID
    if ((departmentId === null || !departmentName) && numericId !== null) {
      try {
        const res = await api.get(`/lms/users/${numericId}`, {
          timeout: 10000,
          ...config,
        });
        const profile = res?.data?.data || res?.data;
        if (profile && typeof profile === "object") {
          matchedUser = profile;
          const extracted = extractDepartmentInfo(profile);
          if (departmentId === null && extracted.departmentId !== null) {
            departmentId = extracted.departmentId;
          }
          if (!departmentName && extracted.departmentName) {
            departmentName = extracted.departmentName;
          }
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          throw err;
        }
        console.warn(
          `[UserApi] Could not hydrate supervisor profile via /lms/users/${numericId}:`,
          err?.message
        );
      }
    }

    // 2. If still missing departmentId and departmentName, search /lms/users/ by id/payCode/email/name
    if (departmentId === null && !departmentName) {
      try {
        const users = await UserApi.getAllUsers({}, config);
        const targetPayCode = toSafeStr(
          sessionUser?.payCode || sessionUser?.paycode
        ).toLowerCase();
        const targetEmail = toSafeStr(sessionUser?.email).toLowerCase();
        const targetName = (
          toSafeStr(sessionUser?.empName) ||
          toSafeStr(sessionUser?.name) ||
          toSafeStr(sessionUser?.username)
        ).toLowerCase();

        const found = users.find((u) => {
          if (numericId !== null && String(u?.id) === String(numericId)) return true;
          const uPay = toSafeStr(u?.payCode ?? u?.paycode ?? u?.pay_code).toLowerCase();
          if (targetPayCode && uPay && uPay === targetPayCode) return true;
          const uMail = toSafeStr(u?.email).toLowerCase();
          if (targetEmail && uMail && uMail === targetEmail) return true;
          const uName = (
            toSafeStr(u?.empName) ||
            toSafeStr(u?.emp_name) ||
            toSafeStr(u?.name) ||
            toSafeStr(u?.username)
          ).toLowerCase();
          return Boolean(targetName && uName && uName === targetName);
        });

        if (found) {
          matchedUser = found;
          const extracted = extractDepartmentInfo(found);
          if (extracted.departmentId !== null) departmentId = extracted.departmentId;
          if (extracted.departmentName) departmentName = extracted.departmentName;
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          throw err;
        }
        console.warn(
          "[UserApi] Could not search /lms/users/ to resolve supervisor department:",
          err?.message
        );
      }
    }

    // 3. Cross-resolve departmentId <-> departmentName via /lms/departments/ if only one is known
    if ((departmentId !== null && !departmentName) || (departmentId === null && departmentName)) {
      try {
        const deptRes = await DepartmentApi.getDepartments({
          timeout: 10000,
          ...config,
        });
        const rawDepts = extractUsersArray(deptRes?.data);
        const matchedDept = rawDepts.find((d) => {
          const dId = d?.id ?? d?.departmentId ?? d?.department_id;
          const dName =
            toSafeStr(d?.departmentName) ||
            toSafeStr(d?.department_name) ||
            toSafeStr(d?.name);
          if (departmentId !== null && dId !== undefined && String(dId) === String(departmentId)) {
            return true;
          }
          if (departmentName && dName && dName.toLowerCase() === departmentName.toLowerCase()) {
            return true;
          }
          return false;
        });

        if (matchedDept) {
          const resolvedId =
            matchedDept.id ?? matchedDept.departmentId ?? matchedDept.department_id;
          const resolvedName =
            toSafeStr(matchedDept.departmentName) ||
            toSafeStr(matchedDept.department_name) ||
            toSafeStr(matchedDept.name);
          if (departmentId === null && resolvedId !== undefined && resolvedId !== null) {
            const asNum = Number(resolvedId);
            departmentId = Number.isFinite(asNum) ? asNum : resolvedId;
          }
          if (!departmentName && resolvedName) {
            departmentName = resolvedName;
          }
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          throw err;
        }
        console.warn(
          "[UserApi] Could not cross-reference /lms/departments/ for supervisor:",
          err?.message
        );
      }
    }

    return {
      departmentId,
      departmentName,
      hasDepartment: departmentId !== null || Boolean(departmentName),
      matchedUser,
    };
  },

  /**
   * Fetches operators via GET /lms/users/, scoped by department when departmentId/departmentName
   * is provided (e.g. for a logged-in department Supervisor).
   */
  getDepartmentOperators: async ({
    departmentId = null,
    departmentName = "",
    scopeByDepartment = false,
    excludeUserId = null,
    fallbackUsers = null,
    signal,
  } = {}) => {
    const axiosConfig = signal ? { signal } : {};
    let candidateUsers = [];

    const filterForDepartmentOperators = (rawList) => {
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

      const withLocalOverrides = applyUserLocalOverrides(
        Array.isArray(rawList) ? rawList : []
      );
      const seenKeys = new Set(
        withLocalOverrides
          .map((u) =>
            u?.payCode
              ? `pay:${String(u.payCode).trim().toLowerCase()}`
              : u?.id != null
                ? `id:${String(u.id)}`
                : ""
          )
          .filter(Boolean)
      );
      const mergedWithV2 = [...withLocalOverrides];
      localUsersV2.forEach((u) => {
        if (!u || typeof u !== "object") return;
        const k = u?.payCode
          ? `pay:${String(u.payCode).trim().toLowerCase()}`
          : u?.id != null
            ? `id:${String(u.id)}`
            : "";
        if (k && seenKeys.has(k)) return;
        if (k) seenKeys.add(k);
        mergedWithV2.push(u);
      });

      const withOverrides = applyRoleDesignationOverrides(mergedWithV2);
      const deptFiltered = scopeByDepartment
        ? withOverrides.filter((u) =>
            doesUserMatchDepartment(u, { departmentId, departmentName })
          )
        : withOverrides;
      const ops = deptFiltered.filter((u) =>
        isOperatorUserRecord(u, excludeUserId)
      );
      return { deptFiltered, ops };
    };

    try {
      const hasDeptId =
        scopeByDepartment && departmentId !== null && String(departmentId).trim() !== "";

      if (hasDeptId) {
        let scopedBatch = [];
        try {
          scopedBatch = await UserApi.getAllUsers(
            {
              departmentId,
              department_id: departmentId,
            },
            axiosConfig
          );
        } catch (paramErr) {
          if (paramErr?.response?.status === 422) {
            scopedBatch = await UserApi.getAllUsers({ departmentId }, axiosConfig);
          } else {
            throw paramErr;
          }
        }

        candidateUsers = scopedBatch;
        const initialCheck = filterForDepartmentOperators(candidateUsers);

        // If ID-filtered query returned no matching operators (e.g. operators imported with departmentName only),
        // fall back to full list and filter strictly by departmentId / departmentName on client
        if (initialCheck.ops.length === 0 && departmentName) {
          try {
            candidateUsers = await UserApi.getAllUsers({}, axiosConfig);
          } catch {
            // Keep scopedBatch if unscoped query is restricted for supervisor role
          }
        }
      } else {
        candidateUsers = await UserApi.getAllUsers({}, axiosConfig);
      }
    } catch (apiErr) {
      if (apiErr?.name === "CanceledError" || apiErr?.code === "ERR_CANCELED") {
        throw apiErr;
      }
      if (Array.isArray(fallbackUsers) && fallbackUsers.length > 0) {
        console.warn(
          "[UserApi] Falling back to session-provided department operators after /lms/users/ error:",
          apiErr?.message
        );
        candidateUsers = fallbackUsers;
      } else {
        throw apiErr;
      }
    }

    const { deptFiltered: departmentFiltered, ops: operatorsOnly } =
      filterForDepartmentOperators(candidateUsers);

    if (
      scopeByDepartment &&
      departmentFiltered.length > 0 &&
      operatorsOnly.length === 0
    ) {
      console.warn(
        "[UserApi] Found users in supervisor department, but none matched Operator role/designation:",
        {
          departmentId,
          departmentName,
          departmentUserCount: departmentFiltered.length,
          sampleDesignations: departmentFiltered
            .slice(0, 5)
            .map((u) => ({ id: u?.id, designation: u?.designation, role: u?.role })),
        }
      );
    }

    return {
      operators: operatorsOnly.map(normalizeOperatorRecord),
      departmentUserCount: departmentFiltered.length,
    };
  },

  // POST - /lms/users/
  createUser: (userData) => api.post("/lms/users/", userData),

  // GET - /lms/users/{userId}
  getUser: (userId) => api.get(`/lms/users/${userId}`),

  // PUT - /lms/users/{userId}
  updateUser: (userId, userData) =>
    api.put(`/lms/users/${userId}`, buildUserUpdatePayload(userData)),

  // DELETE - /lms/users/{userId}
  deleteUser: (userId) => api.delete(`/lms/users/${userId}`),

  // POST - /lms/users/upload-excel
  uploadExcel: (formData, onUploadProgress) =>
    api.post("/lms/users/upload-excel", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 120000,
      onUploadProgress,
    }),

  // PUT - /api/v1/lms/users/{user_id}/role - Assign Role to User
  assignUserRole: (userId, roleData) =>
    api.put(`/lms/users/${userId}/role`, roleData),

  // GET - /api/v1/lms/users/{user_id}/permissions - Get User Permissions
  getUserPermissions: (userId) =>
    api.get(`/lms/users/${userId}/permissions`),

  // GET - /api/v1/lms/me/permissions - Get Current User ("Me") Permissions
  getMyPermissions: () =>
    api.get("/lms/me/permissions"),
};

export default UserApi;

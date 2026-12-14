import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import Pagination from "@/components/Pagination.jsx";
import { DEFAULT_PAGE_SIZE, paginateRows } from "@/utils/paginationUtils";
import UserApi, { doesUserMatchDepartment } from "@/features/lms/services/UserApi.js";
import {
  USER_LOCAL_OVERRIDES_KEY,
  applyRoleDesignationOverrides,
  applyUserLocalOverrides,
} from "@/features/lms/utils/userUtils.js";
import { isRegularEmployeeUser } from "@/features/lms/utils/traineeUtils.js";
import {
  getSupervisorDepartment,
  getUser,
  isSupervisor,
} from "@/features/auth/utils/authStorage.js";
import {
  L2_DAY_SHEETS_STORAGE_KEY,
  getUserL2TrainingProgress,
  markUserL2TrainingCompleted,
} from "../utils/l2DaySheetStorage.js";
import { SUPERVISOR_SYNC_EVENT } from "../utils/supervisorSyncStorage.js";

const readUsersFromLocalAndApi = (apiUsers = []) => {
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

  const withOverrides = applyUserLocalOverrides(
    Array.isArray(apiUsers) ? apiUsers : []
  );
  const seen = new Set(
    withOverrides
      .map((u) =>
        u?.payCode
          ? `pay:${String(u.payCode).trim().toLowerCase()}`
          : u?.id != null
            ? `id:${String(u.id)}`
            : ""
      )
      .filter(Boolean)
  );

  const combined = [...withOverrides];
  localUsersV2.forEach((u) => {
    if (!u || typeof u !== "object") return;
    const k = u?.payCode
      ? `pay:${String(u.payCode).trim().toLowerCase()}`
      : u?.id != null
        ? `id:${String(u.id)}`
        : "";
    if (k && seen.has(k)) return;
    if (k) seen.add(k);
    combined.push(u);
  });

  return applyRoleDesignationOverrides(combined);
};

export default function L2TrainingManagementPanel({
  supervisorName = "Supervisor",
  onStatusUpdated,
}) {
  const [apiUsers, setApiUsers] = useState([]);
  const [allUsers, setAllUsers] = useState(() => readUsersFromLocalAndApi([]));
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | IN_PROGRESS | COMPLETED
  const [currentPage, setCurrentPage] = useState(1);
  const [departmentScope, setDepartmentScope] = useState(() =>
    getSupervisorDepartment(getUser())
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const loadUsers = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      const currentUser = getUser();
      let scope = getSupervisorDepartment(currentUser);
      if (
        isSupervisor(currentUser) &&
        (scope.departmentId === null || !scope.departmentName)
      ) {
        try {
          const resolved = await UserApi.resolveSupervisorDepartment(currentUser);
          if (resolved.hasDepartment) {
            scope = {
              departmentId: resolved.departmentId,
              departmentName: resolved.departmentName,
              hasDepartment: true,
            };
          }
        } catch {
          // Keep existing scope
        }
      }
      setDepartmentScope(scope);

      try {
        const live = await UserApi.getAllUsers();
        const list = Array.isArray(live) ? live : [];
        setApiUsers(list);
        setAllUsers(readUsersFromLocalAndApi(list));
      } catch {
        setAllUsers(readUsersFromLocalAndApi(apiUsers));
      } finally {
        setLoading(false);
        setRefreshTick((t) => t + 1);
      }
    },
    [apiUsers]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadUsers(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const syncLocal = () => {
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
      setRefreshTick((t) => t + 1);
    };
    const handleStorage = (e) => {
      if (
        !e.key ||
        e.key === "lms_users_v2" ||
        e.key === USER_LOCAL_OVERRIDES_KEY ||
        e.key === L2_DAY_SHEETS_STORAGE_KEY
      ) {
        syncLocal();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, syncLocal);
    window.addEventListener("ntf:user-updated", syncLocal);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, syncLocal);
      window.removeEventListener("ntf:user-updated", syncLocal);
      window.removeEventListener("storage", handleStorage);
    };
  }, [apiUsers]);

  const l2Users = useMemo(() => {
    const currentUser = getUser();
    const supMode = isSupervisor(currentUser);

    return allUsers
      .filter((u) => {
        if (!isRegularEmployeeUser(u)) return false;
        if (supMode) {
          if (!departmentScope.hasDepartment) return false;
          if (!doesUserMatchDepartment(u, departmentScope)) return false;
        }
        const progress = getUserL2TrainingProgress(u);
        return progress.isEligibleForL2List;
      })
      .map((u) => ({
        user: u,
        progress: getUserL2TrainingProgress(u),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allUsers, departmentScope, refreshTick]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return l2Users.filter(({ user, progress }) => {
      if (statusFilter === "IN_PROGRESS" && progress.isL2Completed) return false;
      if (statusFilter === "COMPLETED" && !progress.isL2Completed) return false;
      if (!q) return true;
      const text = [
        user.empName,
        user.name,
        user.payCode,
        user.cardNo,
        user.cardNumber,
        user.designation,
        user.department,
        user.subDepartment,
        user.line,
        user.machine,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(q);
    });
  }, [l2Users, searchQuery, statusFilter]);

  const {
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedRows,
  } = useMemo(
    () => paginateRows(filteredRows, currentPage, DEFAULT_PAGE_SIZE),
    [filteredRows, currentPage]
  );

  const completedCount = l2Users.filter((r) => r.progress.isL2Completed).length;
  const inProgressCount = l2Users.length - completedCount;

  const handleMarkCompleted = async (emp, progress) => {
    if (!progress.canMarkCompleted || updatingKey) return;
    const rowKey = String(emp.id ?? emp.payCode ?? emp.empName);
    setUpdatingKey(rowKey);
    try {
      if (emp.id != null && Number.isFinite(Number(emp.id))) {
        try {
          await UserApi.updateUser(Number(emp.id), { skillLevel: "Level 2" });
        } catch {
          // Proceed with local update if backend rejects partial payload
        }
      }
      markUserL2TrainingCompleted(emp, supervisorName);
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
      setRefreshTick((t) => t + 1);
      if (onStatusUpdated) {
        onStatusUpdated(
          `${emp.empName || emp.name || emp.payCode} marked L2 Training Completed and upgraded to Level 2.`
        );
      }
    } finally {
      setUpdatingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            L2 Training Management
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            {departmentScope.departmentName
              ? `Department: ${departmentScope.departmentName} • Track Day 4–10 employees & upgrade Level 1 → Level 2 upon completion`
              : "Track Day 4–10 employees in your department & upgrade Level 1 → Level 2 upon completion"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadUsers(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter & KPI Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
            <Users className="w-3.5 h-3.5 text-[#0b295c]" />
            <span>{l2Users.length} Total</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5" />
            <span>{inProgressCount} In Progress</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{completedCount} Level 2 Completed</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search name, pay code..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 outline-none focus:border-[#0284c7]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none focus:border-[#0284c7] cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Training Completed</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Pay Code / Card No</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Sub-Dept / Line / Machine</th>
                <th className="px-4 py-3">Day 4–10 Progress</th>
                <th className="px-4 py-3">Skill Level</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    Loading Day 4–10 employees...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-500">
                      <ClipboardCheck className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-700">
                        No users in your department are currently under Day 4–10 training.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ user: emp, progress }) => {
                  const rowKey = String(emp.id ?? emp.payCode ?? emp.empName);
                  const hierarchyLabel = [
                    emp.subDepartment || emp.subDepartmentName,
                    emp.line || emp.lineName,
                    emp.machine || emp.machineName,
                  ]
                    .filter(Boolean)
                    .join(" / ");
                  const displaySkillLevel = progress.isL2Completed
                    ? "Level 2"
                    : emp.skillLevel && !/^level\s*0$/i.test(String(emp.skillLevel))
                      ? emp.skillLevel
                      : "Level 1";

                  return (
                    <tr
                      key={rowKey}
                      className={`transition-colors ${
                        progress.isL2Completed
                          ? "bg-slate-50/50"
                          : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {emp.empName || emp.name || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs font-semibold text-slate-800">
                            {emp.payCode || "—"}
                          </span>
                          {(emp.cardNo || emp.cardNumber) && (
                            <span className="font-mono text-[10px] text-slate-400">
                              Card: {emp.cardNo || emp.cardNumber}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {emp.designation || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {hierarchyLabel || emp.department || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-slate-800">
                            {progress.calculatedDay != null
                              ? `Day ${progress.calculatedDay}`
                              : "Day 4–10"}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {progress.submittedDaysCount} / 7 L2 Sheets Submitted
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            progress.isL2Completed
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-sky-200 bg-sky-50 text-[#0284c7]"
                          }`}
                        >
                          <Award className="w-3 h-3" />
                          <span>{displaySkillLevel}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {progress.isL2Completed ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Training Completed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                            <Clock className="w-3 h-3" />
                            <span>In Progress</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {progress.isL2Completed ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-400 cursor-not-allowed"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Completed</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!progress.canMarkCompleted || updatingKey === rowKey}
                            onClick={() => handleMarkCompleted(emp, progress)}
                            title={
                              progress.canMarkCompleted
                                ? "Mark L2 Training Completed & upgrade to Level 2"
                                : "Enabled once Day 10 is reached and Day 7 L2 sheet (Day 10) is submitted"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              progress.canMarkCompleted
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer"
                                : "border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                            }`}
                          >
                            {progress.canMarkCompleted ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {updatingKey === rowKey ? "Saving..." : "Mark Completed"}
                            </span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && filteredRows.length > 0 && (
          <div className="border-t border-slate-200 px-4 py-3">
            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              startIndex={startIndex}
              endIndex={endIndex}
              totalItems={l2Users.length}
              filteredItems={filteredRows.length}
              itemLabel="employees"
            />
          </div>
        )}
      </div>
    </div>
  );
}

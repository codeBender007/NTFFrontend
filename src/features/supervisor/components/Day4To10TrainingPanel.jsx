import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileEdit,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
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
import OperatorObservanceForm from "@/features/lms/components/OperatorObservanceForm.jsx";
import {
  L2_DAY_SHEETS_STORAGE_KEY,
  getCumulativeL2SheetDataForUser,
  getL2DaySheetForUser,
  getL2DaySheetsMap,
  getUserDay4To10Number,
  saveL2DaySheetForUser,
} from "../utils/l2DaySheetStorage.js";
import { SUPERVISOR_SYNC_EVENT } from "../utils/supervisorSyncStorage.js";

const DAY_TABS = [4, 5, 6, 7, 8, 9, 10];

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

export default function Day4To10TrainingPanel({
  supervisorName = "Supervisor",
  onSheetSaved,
}) {
  const [activeDay, setActiveDay] = useState(4);
  const [apiUsers, setApiUsers] = useState([]);
  const [allUsers, setAllUsers] = useState(() => readUsersFromLocalAndApi([]));
  const [l2SheetsMap, setL2SheetsMap] = useState(() => getL2DaySheetsMap());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentScope, setDepartmentScope] = useState(() =>
    getSupervisorDepartment(getUser())
  );

  // Active L2 Sheet Editor/Viewer state
  const [activeEmployee, setActiveEmployee] = useState(null);
  const [activeDayForSheet, setActiveDayForSheet] = useState(4);
  const [activeSavedSheet, setActiveSavedSheet] = useState(null);

  const loadUsersAndSheets = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    const currentUser = getUser();
    let scope = getSupervisorDepartment(currentUser);
    if (isSupervisor(currentUser) && (scope.departmentId === null || !scope.departmentName)) {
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
    setL2SheetsMap(getL2DaySheetsMap());

    try {
      const live = await UserApi.getAllUsers();
      const list = Array.isArray(live) ? live : [];
      setApiUsers(list);
      setAllUsers(readUsersFromLocalAndApi(list));
    } catch {
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
    } finally {
      setLoading(false);
    }
  }, [apiUsers]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadUsersAndSheets(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const syncLocal = () => {
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
      setL2SheetsMap(getL2DaySheetsMap());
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

  // Department-scoped, active, non-excluded employees in Day 4–10
  const eligibleDeptUsers = useMemo(() => {
    const currentUser = getUser();
    const supMode = isSupervisor(currentUser);

    return allUsers.filter((u) => {
      if (!isRegularEmployeeUser(u)) return false;
      if (supMode) {
        if (!departmentScope.hasDepartment) return false;
        if (!doesUserMatchDepartment(u, departmentScope)) return false;
      }
      const dayNum = getUserDay4To10Number(u);
      return dayNum !== null;
    });
  }, [allUsers, departmentScope]);

  const countsByDay = useMemo(() => {
    const counts = {};
    DAY_TABS.forEach((d) => {
      counts[d] = 0;
    });
    eligibleDeptUsers.forEach((u) => {
      const d = getUserDay4To10Number(u);
      if (d != null && counts[d] !== undefined) {
        counts[d] += 1;
      }
    });
    return counts;
  }, [eligibleDeptUsers]);

  const activeDayUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eligibleDeptUsers
      .filter((u) => getUserDay4To10Number(u) === activeDay)
      .filter((u) => {
        if (!q) return true;
        const text = [
          u.empName,
          u.name,
          u.payCode,
          u.cardNo,
          u.cardNumber,
          u.designation,
          u.department,
          u.line,
          u.machine,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return text.includes(q);
      });
  }, [eligibleDeptUsers, activeDay, searchQuery]);

  const handleOpenL2Sheet = (emp, dayNum) => {
    const existing = getL2DaySheetForUser(emp, dayNum);
    setActiveEmployee(emp);
    setActiveDayForSheet(dayNum);
    setActiveSavedSheet(existing);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmitL2Sheet = (sheetData) => {
    if (!activeEmployee) return;
    const saved = saveL2DaySheetForUser(
      activeEmployee,
      activeDayForSheet,
      sheetData,
      supervisorName
    );
    setL2SheetsMap(getL2DaySheetsMap());
    setActiveSavedSheet(saved);
    const empName = activeEmployee.empName || activeEmployee.name || activeEmployee.payCode;
    setActiveEmployee(null);
    if (onSheetSaved) {
      onSheetSaved(
        `Day ${activeDayForSheet} L2 Sheet submitted and locked for ${empName}.`
      );
    }
  };

  if (activeEmployee) {
    const activeSheetDay = activeDayForSheet - 3; // Day 4 -> 1, ..., Day 10 -> 7
    const empName = activeEmployee.empName || activeEmployee.name || "";
    const payCode = activeEmployee.payCode || "";
    const cardNo = activeEmployee.cardNo || activeEmployee.cardNumber || "";
    const processInfo = [
      activeEmployee.department || activeEmployee.departmentName,
      activeEmployee.subDepartment || activeEmployee.subDepartmentName,
      activeEmployee.line || activeEmployee.lineName,
      activeEmployee.machine || activeEmployee.machineName,
    ]
      .filter(Boolean)
      .join(" / ");

    const cumulativeData = getCumulativeL2SheetDataForUser(activeEmployee);
    const todayIso = new Date().toISOString().slice(0, 10);
    const initialData = {
      ...(cumulativeData || {}),
      ...(activeSavedSheet?.sheetData || {}),
      details: {
        operatorName: empName,
        observerName: supervisorName,
        processName: processInfo,
        trainerName: supervisorName,
        date: todayIso,
        ...(cumulativeData?.details || {}),
        ...(activeSavedSheet?.sheetData?.details || {}),
      },
      dayDates: {
        ...(cumulativeData?.dayDates || {}),
        ...(activeSavedSheet?.sheetData?.dayDates || {}),
        [activeSheetDay]:
          activeSavedSheet?.sheetData?.dayDates?.[activeSheetDay] ??
          cumulativeData?.dayDates?.[activeSheetDay] ??
          todayIso,
      },
      gridCells: {
        ...(cumulativeData?.gridCells || {}),
        ...(activeSavedSheet?.sheetData?.gridCells || {}),
      },
      approvals: {
        preparedBy: supervisorName,
        checkedBy: "",
        approvedBy: "",
        ...(cumulativeData?.approvals || {}),
        ...(activeSavedSheet?.sheetData?.approvals || {}),
      },
    };

    const bannerText = `Day ${activeDayForSheet} (Sheet Day ${activeSheetDay} Editable) — L2 Check Sheet • ${empName} (${payCode}${cardNo ? ` | Card: ${cardNo}` : ""}) • ${activeEmployee.designation || "Employee"}${activeSavedSheet ? " [Submitted - Read Only]" : ""}`;

    return (
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-xs">
        <OperatorObservanceForm
          key={`l2-day${activeDayForSheet}-${payCode || activeEmployee.id}-${activeSavedSheet ? "ro" : "edit"}`}
          lockedSheet="L-2"
          activeSheetDay={activeSheetDay}
          initialData={initialData}
          readOnly={Boolean(activeSavedSheet)}
          onSubmitSheet={handleSubmitL2Sheet}
          onBack={() => {
            setActiveEmployee(null);
            setActiveSavedSheet(null);
          }}
          headerBanner={bannerText}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            Day 4–10 Training (L2 Check Sheet)
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            {departmentScope.departmentName
              ? `Department: ${departmentScope.departmentName} • Evaluate Day 4 to Day 10 employees using the L2 sheet`
              : "Evaluate Day 4 to Day 10 employees in your department using the L2 sheet"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadUsersAndSheets(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 7 Day Tabs (Day 4 – Day 10) */}
      <div className="flex flex-wrap gap-2">
        {DAY_TABS.map((dayNum) => {
          const isActive = activeDay === dayNum;
          const count = countsByDay[dayNum] || 0;
          return (
            <button
              key={dayNum}
              type="button"
              onClick={() => setActiveDay(dayNum)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                isActive
                  ? "bg-[#0b295c] text-white border-[#0b295c] shadow-xs"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Day {dayNum}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs font-semibold text-slate-700 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#0284c7]" />
          <span>
            Day {activeDay} Eligible Employees ({activeDayUsers.length})
          </span>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, pay code, card no..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 outline-none focus:border-[#0284c7]"
          />
        </div>
      </div>

      {/* Employees Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Pay Code / Card No</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Department / Line</th>
                <th className="px-4 py-3">Joining Date</th>
                <th className="px-4 py-3 text-center">L2 Sheet Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    Loading Day {activeDay} employees...
                  </td>
                </tr>
              ) : activeDayUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-500">
                      <ClipboardCheck className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-700">
                        No users found in your department for Day {activeDay}
                      </p>
                      <p className="text-xs text-slate-400">
                        Only active, non-excluded employees in your department on Day {activeDay} from their Date of Joining appear here.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                activeDayUsers.map((emp) => {
                  const savedSheet =
                    getL2DaySheetForUser(emp, activeDay) ||
                    Object.values(l2SheetsMap).find(
                      (s) =>
                        Number(s?.dayNumber) === activeDay &&
                        s?.payCode &&
                        emp.payCode &&
                        String(s.payCode).toLowerCase() ===
                          String(emp.payCode).toLowerCase()
                    );
                  const isSubmitted = Boolean(savedSheet);
                  const deptLine = [
                    emp.department || emp.departmentName,
                    emp.subDepartment || emp.subDepartmentName,
                    emp.line || emp.lineName,
                    emp.machine || emp.machineName,
                  ]
                    .filter(Boolean)
                    .join(" / ");

                  return (
                    <tr
                      key={emp.id ?? emp.payCode ?? emp.empName}
                      className="hover:bg-slate-50/70 transition-colors"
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
                        {deptLine || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {emp.dateOfJoining || emp.joiningDate || "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isSubmitted ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Submitted</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenL2Sheet(emp, activeDay)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isSubmitted
                              ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              : "bg-[#0b295c] hover:bg-[#123977] text-white shadow-2xs"
                          }`}
                        >
                          {isSubmitted ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>View L2 Sheet</span>
                            </>
                          ) : (
                            <>
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>Fill L2 Sheet</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

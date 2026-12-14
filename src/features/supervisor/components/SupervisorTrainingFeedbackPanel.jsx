import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  Send,
  CheckCircle2,
  Search,
  RefreshCw,
  FileText,
  UserCheck,
  Building2,
  Clock,
  Eye,
  X,
} from "lucide-react";
import Pagination from "@/components/Pagination.jsx";
import { DEFAULT_PAGE_SIZE, paginateRows } from "@/utils/paginationUtils";
import UserApi, { doesUserMatchDepartment } from "@/features/lms/services/UserApi.js";
import {
  USER_LOCAL_OVERRIDES_KEY,
  applyRoleDesignationOverrides,
  applyUserLocalOverrides,
  isUserInactive,
} from "@/features/lms/utils/userUtils.js";
import { isRegularEmployeeUser } from "@/features/lms/utils/traineeUtils.js";
import {
  getSupervisorDepartment,
  getUser,
  isSupervisor,
} from "@/features/auth/utils/authStorage.js";
import TrainingFeedback from "@/features/lms/components/TrainingFeedback.jsx";
import { SUPERVISOR_SYNC_EVENT } from "../utils/supervisorSyncStorage.js";
import {
  TRAINING_FEEDBACK_STORAGE_KEY,
  getFeedbackRecordForEmployee,
  getStoredTrainingFeedbackRecords,
  sendTrainingFeedbackToEmployees,
} from "../utils/trainingFeedbackStorage.js";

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

const getEmpKey = (emp = {}, idx = 0) =>
  String(
    emp.id ??
      emp.userId ??
      emp.payCode ??
      emp.empName ??
      emp.name ??
      `emp_${idx}`
  );

const formatDateTime = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function SupervisorTrainingFeedbackPanel({
  supervisorName = "Supervisor",
  onFeedbackSent,
}) {
  const initialUser = getUser();
  const supervisorRole = isSupervisor(initialUser);

  const [apiUsers, setApiUsers] = useState([]);
  const [allUsers, setAllUsers] = useState(() => readUsersFromLocalAndApi([]));
  const [feedbackRecords, setFeedbackRecords] = useState(() =>
    getStoredTrainingFeedbackRecords()
  );
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = DEFAULT_PAGE_SIZE;
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [previewRecord, setPreviewRecord] = useState(null);
  const [lastSentSummary, setLastSentSummary] = useState(null);
  const [trainingMeta, setTrainingMeta] = useState({
    trainingTitle: "",
    trainingDate: "",
    faculty: supervisorName || "",
    duration: "",
  });

  const [departmentScope, setDepartmentScope] = useState(() =>
    getSupervisorDepartment(initialUser)
  );

  const departmentDisplayLabel = useMemo(() => {
    if (departmentScope.departmentName) {
      return departmentScope.departmentName;
    }
    if (
      departmentScope.departmentId !== null &&
      departmentScope.departmentId !== ""
    ) {
      return `Department #${departmentScope.departmentId}`;
    }
    return "";
  }, [departmentScope]);

  const loadUsersAndFeedback = useCallback(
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

      try {
        const live = await UserApi.getAllUsers();
        const list = Array.isArray(live) ? live : [];
        setDepartmentScope(scope);
        setFeedbackRecords(getStoredTrainingFeedbackRecords());
        setApiUsers(list);
        setAllUsers(readUsersFromLocalAndApi(list));
      } catch {
        setDepartmentScope(scope);
        setFeedbackRecords(getStoredTrainingFeedbackRecords());
        setAllUsers(readUsersFromLocalAndApi(apiUsers));
      } finally {
        setLoading(false);
      }
    },
    [apiUsers]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsersAndFeedback(false);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const refresh = () => {
      setFeedbackRecords(getStoredTrainingFeedbackRecords());
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
    };
    const handleStorage = (e) => {
      if (
        !e.key ||
        e.key === TRAINING_FEEDBACK_STORAGE_KEY ||
        e.key === "lms_users_v2" ||
        e.key === USER_LOCAL_OVERRIDES_KEY
      ) {
        refresh();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, refresh);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, refresh);
      window.removeEventListener("storage", handleStorage);
    };
  }, [apiUsers]);

  const eligibleEmployees = useMemo(() => {
    const currentUser = getUser();
    const supRole = isSupervisor(currentUser);
    return allUsers.filter((u) => {
      if (!u || typeof u !== "object") return false;
      if (isUserInactive(u)) return false;
      if (!isRegularEmployeeUser(u)) return false;
      if (supRole) {
        if (!departmentScope.hasDepartment) return false;
        if (!doesUserMatchDepartment(u, departmentScope)) return false;
      }
      return true;
    });
  }, [allUsers, departmentScope]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleEmployees;
    return eligibleEmployees.filter((emp) => {
      const name = String(emp.empName || emp.name || "").toLowerCase();
      const pay = String(emp.payCode || "").toLowerCase();
      const desig = String(emp.designation || "").toLowerCase();
      const line = String(emp.line || "").toLowerCase();
      return (
        name.includes(q) ||
        pay.includes(q) ||
        desig.includes(q) ||
        line.includes(q)
      );
    });
  }, [eligibleEmployees, searchQuery]);

  const {
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedRows: paginatedEmployees,
  } = useMemo(
    () => paginateRows(filteredEmployees, currentPage, pageSize),
    [filteredEmployees, currentPage, pageSize]
  );

  const toggleSelectOne = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allFilteredSelected =
    filteredEmployees.length > 0 &&
    filteredEmployees.every((emp, idx) => selectedKeys.has(getEmpKey(emp, idx)));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedKeys(new Set());
      return;
    }
    const next = new Set();
    filteredEmployees.forEach((emp, idx) => next.add(getEmpKey(emp, idx)));
    setSelectedKeys(next);
  };

  const handleSend = (targets) => {
    if (!Array.isArray(targets) || targets.length === 0 || sending) return;
    setSending(true);
    try {
      const updated = sendTrainingFeedbackToEmployees(
        targets,
        supervisorName,
        trainingMeta
      );
      setFeedbackRecords(updated);
      setSelectedKeys(new Set());

      const namesPreview = targets
        .slice(0, 3)
        .map((emp) => emp.empName || emp.name || emp.payCode || "Employee")
        .join(", ");
      const extraCount =
        targets.length > 3 ? ` +${targets.length - 3} more` : "";
      const summaryText = `Sent Training Feedback Sheet to ${targets.length} employee${
        targets.length === 1 ? "" : "s"
      } (${namesPreview}${extraCount}).`;

      setLastSentSummary(summaryText);
      if (onFeedbackSent) {
        onFeedbackSent(summaryText);
      }
    } finally {
      setSending(false);
    }
  };

  const selectedEmployees = useMemo(
    () =>
      filteredEmployees.filter((emp, idx) =>
        selectedKeys.has(getEmpKey(emp, idx))
      ),
    [filteredEmployees, selectedKeys]
  );

  const stats = useMemo(() => {
    let sent = 0;
    let submitted = 0;
    eligibleEmployees.forEach((emp) => {
      const rec = getFeedbackRecordForEmployee(emp, feedbackRecords);
      if (rec?.status === "Submitted") submitted += 1;
      else if (rec?.status === "Sent") sent += 1;
    });
    return {
      total: eligibleEmployees.length,
      sent,
      submitted,
      notSent: Math.max(0, eligibleEmployees.length - sent - submitted),
    };
  }, [eligibleEmployees, feedbackRecords]);

  return (
    <div className="space-y-4">
      {/* Banner (matches Assign to Operators) */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Assign Training Feedback Sheet
            </h2>
            {supervisorRole && departmentDisplayLabel && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-sky-100">
                <Building2 className="w-3 h-3 shrink-0" />
                <span>{departmentDisplayLabel}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-sky-100/80 mt-0.5">
            {supervisorRole && departmentDisplayLabel
              ? `Showing eligible employees assigned to ${departmentDisplayLabel}`
              : "Send the LMS Training Feedback Form to department employees and review submissions"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadUsersAndFeedback(true)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Active Form & Optional Session Metadata Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#0284c7] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                LMS Template to Assign
              </p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Training Feedback Form (Doc. No. TF06)
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  {stats.sent} Sent
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {stats.submitted} Submitted
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {stats.notSent} Not Sent
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Title of the Training
            </label>
            <input
              type="text"
              placeholder="Optional session title"
              value={trainingMeta.trainingTitle}
              onChange={(e) =>
                setTrainingMeta((p) => ({ ...p, trainingTitle: e.target.value }))
              }
              className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Date of Training
            </label>
            <input
              type="text"
              placeholder="e.g. 14/12/2026"
              value={trainingMeta.trainingDate}
              onChange={(e) =>
                setTrainingMeta((p) => ({ ...p, trainingDate: e.target.value }))
              }
              className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Conducting Faculty
            </label>
            <input
              type="text"
              placeholder="Trainer / Supervisor name"
              value={trainingMeta.faculty}
              onChange={(e) =>
                setTrainingMeta((p) => ({ ...p, faculty: e.target.value }))
              }
              className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Duration (From – To)
            </label>
            <input
              type="text"
              placeholder="e.g. 10:00 AM - 12:00 PM"
              value={trainingMeta.duration}
              onChange={(e) =>
                setTrainingMeta((p) => ({ ...p, duration: e.target.value }))
              }
              className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
            />
          </div>
        </div>
      </div>

      {/* Confirmation Banner */}
      {lastSentSummary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lastSentSummary}</span>
        </div>
      )}

      {/* Employees List & Controls Card (matches Assign to Operators) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0284c7]" />
              <h3 className="text-sm font-bold text-slate-900">
                {supervisorRole && departmentDisplayLabel
                  ? `${departmentDisplayLabel} Employees`
                  : "Employees List"}
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200">
                {eligibleEmployees.length}{" "}
                {eligibleEmployees.length === 1 ? "Employee" : "Employees"}
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search name, paycode, designation..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
              />
            </div>
          </div>

          {/* Send Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={eligibleEmployees.length === 0 || sending}
              onClick={() => handleSend(eligibleEmployees)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3.5 text-xs font-semibold text-[#0284c7] transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Send to All Employees ({eligibleEmployees.length})</span>
            </button>

            <button
              type="button"
              disabled={selectedEmployees.length === 0 || sending}
              onClick={() => handleSend(selectedEmployees)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 text-xs font-semibold text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                Send Feedback Sheet
                {selectedEmployees.length > 0 ? ` (${selectedEmployees.length})` : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="bg-[#0b295c] text-white">
                <th className="w-12 px-4 py-2.5 text-center border-r border-[#153e7e]">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    disabled={filteredEmployees.length === 0}
                    title="Select All Employees"
                    className="h-4 w-4 rounded accent-sky-400 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Employee Name
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Paycode
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Designation
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Department / Line
                </th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                  Feedback Status
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && eligibleEmployees.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs font-medium text-slate-500"
                  >
                    <div className="inline-flex items-center gap-2.5">
                      <span className="h-4 w-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
                      <span>
                        {supervisorRole && departmentDisplayLabel
                          ? `Loading employees for ${departmentDisplayLabel}...`
                          : "Loading department employees..."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && eligibleEmployees.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="max-w-md mx-auto flex flex-col items-center gap-2">
                      <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <Users className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">
                        {supervisorRole && departmentDisplayLabel
                          ? `No employees found in ${departmentDisplayLabel}`
                          : "No eligible employees available"}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        There are currently no active eligible employees in your department.
                      </p>
                      <button
                        type="button"
                        onClick={() => loadUsersAndFeedback(true)}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh List</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {!loading &&
                eligibleEmployees.length > 0 &&
                filteredEmployees.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-xs text-slate-500"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <p>
                          No employees match{" "}
                          <span className="font-semibold text-slate-700">
                            &ldquo;{searchQuery.trim()}&rdquo;
                          </span>
                          .
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            setCurrentPage(1);
                          }}
                          className="text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer"
                        >
                          Clear search filter
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

              {!loading &&
                paginatedEmployees.map((emp, idx) => {
                  const rowKey = getEmpKey(emp, startIndex + idx);
                  const isChecked = selectedKeys.has(rowKey);
                  const record = getFeedbackRecordForEmployee(emp, feedbackRecords);
                  const status = record?.status || "Not Sent";
                  const deptText = emp.department || departmentDisplayLabel || "";
                  const deptLine = [deptText, emp.line].filter(Boolean).join(" / ");

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => toggleSelectOne(rowKey)}
                      className={`border-b border-slate-100 transition cursor-pointer ${
                        isChecked
                          ? "bg-sky-50/70"
                          : idx % 2 === 1
                            ? "bg-slate-50/40 hover:bg-slate-50"
                            : "bg-white hover:bg-slate-50"
                      }`}
                    >
                      <td
                        className="px-4 py-3 text-center border-r border-slate-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(rowKey)}
                          className="h-4 w-4 rounded accent-[#0b295c] cursor-pointer"
                        />
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100">
                        <p className="text-xs font-semibold text-slate-800">
                          {emp.empName || emp.name || "—"}
                        </p>
                        {emp.email && (
                          <p className="text-[11px] text-slate-400">{emp.email}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                          {emp.payCode || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">
                        {emp.designation || "—"}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">
                        {deptLine || "—"}
                      </td>

                      <td
                        className="px-4 py-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {status === "Submitted" ? (
                          <div className="inline-flex items-center justify-center gap-2">
                            <span
                              title={
                                record?.submittedAt
                                  ? `Submitted ${formatDateTime(record.submittedAt)}`
                                  : "Submitted"
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Submitted</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setPreviewRecord(record)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-sky-50 text-[#0284c7] border border-sky-200 hover:bg-sky-100 transition cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          </div>
                        ) : status === "Sent" ? (
                          <div className="inline-flex items-center justify-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              <span>Sent</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSend([emp])}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#0284c7] hover:bg-sky-50 transition cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Resend</span>
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-2">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                              Not Sent
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSend([emp])}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#0b295c] text-white hover:bg-[#082046] transition cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Send</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loading && filteredEmployees.length > 0 && (
          <div className="px-5 pb-4">
            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={eligibleEmployees.length}
              filteredItems={filteredEmployees.length}
              startIndex={startIndex}
              endIndex={endIndex}
              itemLabel="employees"
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Read-Only Submitted Feedback Preview Modal */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Submitted Training Feedback — {previewRecord.empName || previewRecord.payCode}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Submitted on {formatDateTime(previewRecord.submittedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 sm:p-6">
              <TrainingFeedback
                key={previewRecord.id}
                readOnly={true}
                initialDetails={previewRecord.details || previewRecord.prefillDetails || {}}
                initialAnswers={previewRecord.answers || []}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

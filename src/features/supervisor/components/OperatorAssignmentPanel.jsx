import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  Send,
  CheckCircle2,
  Search,
  RefreshCw,
  AlertCircle,
  FileText,
  ArrowLeft,
  UserCheck,
  Trash2,
  Building2,
} from "lucide-react";
import UserApi from "@/features/lms/services/UserApi.js";
import QuestionPaperApi, {
  getApiErrorMessage,
} from "@/features/lms/services/QuestionPaperApi.js";
import Pagination from "@/components/Pagination.jsx";
import { DEFAULT_PAGE_SIZE, paginateRows } from "@/utils/paginationUtils";
import {
  getUser,
  isSupervisor,
  getSupervisorDepartment,
  updateStoredUser,
} from "@/features/auth/utils/authStorage.js";
import { USER_LOCAL_OVERRIDES_KEY } from "@/features/lms/utils/userUtils.js";
import {
  SUPERVISOR_ASSIGNMENTS_STORAGE_KEY,
  SUPERVISOR_SYNC_EVENT,
  doEmployeesMatch,
  getLocalAssignmentsForPaper,
  removeSupervisorPaperAssignment,
  saveSupervisorPaperAssignments,
} from "../utils/supervisorSyncStorage.js";

const formatJoiningDate = (dateVal) => {
  if (!dateVal) return "—";
  const str = String(dateVal).trim();
  if (!str) return "—";
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return str;
};

export default function OperatorAssignmentPanel({
  selectedPaper,
  savedPapers = [],
  loadingPapers = false,
  onSelectPaper,
  supervisorName = "Supervisor",
  onAssignmentComplete,
  onBack,
}) {
  const initialUser = getUser();
  const supervisorRole = isSupervisor(initialUser);
  const activePaper = selectedPaper || savedPapers[0] || null;

  const [departmentScope, setDepartmentScope] = useState(() =>
    getSupervisorDepartment(initialUser)
  );
  const [operators, setOperators] = useState([]);
  const [loadingOperators, setLoadingOperators] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [unassigningId, setUnassigningId] = useState(null);

  const [operatorError, setOperatorError] = useState(null);
  const [assignmentError, setAssignmentError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  // Map of operator_id (string) -> assignment object from GET /api/v1/lms/question-papers/assignments
  const [assignmentsByOperatorId, setAssignmentsByOperatorId] = useState({});
  const [localAssignments, setLocalAssignments] = useState([]);
  const [lastSentSummary, setLastSentSummary] = useState(null);

  const departmentDisplayLabel = useMemo(() => {
    if (departmentScope.departmentName) {
      return departmentScope.departmentName;
    }
    if (departmentScope.departmentId !== null && departmentScope.departmentId !== "") {
      return `Department #${departmentScope.departmentId}`;
    }
    return "";
  }, [departmentScope]);

  // 1. Fetch live Operators from LMS Users API (strictly scoped to supervisor's department when logged in as supervisor)
  const fetchOperators = useCallback(async (signal, isInitialEffect = false) => {
    if (!isInitialEffect) {
      setLoadingOperators(true);
    }
    setOperatorError(null);

    try {
      const latestUser = getUser();
      const isSup = isSupervisor(latestUser);

      if (isSup) {
        let scope = getSupervisorDepartment(latestUser);

        // Hydrate missing departmentId or departmentName from backend user/department endpoints if needed
        if (scope.departmentId === null || !scope.departmentName) {
          const resolved = await UserApi.resolveSupervisorDepartment(
            latestUser,
            signal ? { signal } : {}
          );
          if (resolved.hasDepartment) {
            scope = {
              departmentId: resolved.departmentId,
              departmentName: resolved.departmentName,
              hasDepartment: true,
            };
            updateStoredUser({
              ...(resolved.matchedUser?.id != null && latestUser?.id == null
                ? { id: resolved.matchedUser.id }
                : {}),
              departmentId: resolved.departmentId,
              department_id: resolved.departmentId,
              departmentName: resolved.departmentName,
              department_name: resolved.departmentName,
              department:
                resolved.departmentName ||
                (resolved.departmentId !== null ? String(resolved.departmentId) : ""),
            });
          }
        }

        setDepartmentScope(scope);

        if (!scope.hasDepartment) {
          console.error(
            "[OperatorAssignmentPanel] Supervisor department identifier is missing in session and backend user profile.",
            {
              userId: latestUser?.id ?? null,
              username: latestUser?.username ?? null,
              role: latestUser?.role ?? null,
            }
          );
          setOperators([]);
          setOperatorError(
            "Your supervisor account does not have an assigned department identifier. Please contact an administrator or sign in again."
          );
          return;
        }

        const { operators: deptOperators } = await UserApi.getDepartmentOperators({
          departmentId: scope.departmentId,
          departmentName: scope.departmentName,
          scopeByDepartment: true,
          excludeUserId: latestUser?.id ?? null,
          fallbackUsers: latestUser?.departmentOperators ?? null,
          signal,
        });

        setOperators(deptOperators);
      } else {
        // Admin or non-supervisor roles retain full cross-department operator visibility
        const { operators: allOperators } = await UserApi.getDepartmentOperators({
          scopeByDepartment: false,
          excludeUserId: null,
          signal,
        });
        setOperators(allOperators);
      }
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      console.error(
        "[OperatorAssignmentPanel] Failed to fetch department operators:",
        {
          message: err?.message,
          status: err?.response?.status,
          detail: err?.response?.data,
        }
      );
      setOperatorError(
        getApiErrorMessage(err, "Failed to load operators list from LMS Users API.")
      );
    } finally {
      if (!signal?.aborted) {
        setLoadingOperators(false);
      }
    }
  }, []);

  // 2. Fetch active assignments for the selected paper from GET /api/v1/lms/question-papers/assignments
  const fetchAssignments = useCallback(async (paperId, signal) => {
    if (paperId == null) {
      setAssignmentsByOperatorId({});
      setLocalAssignments([]);
      setAssignmentError(null);
      return;
    }
    setLocalAssignments(getLocalAssignmentsForPaper(paperId));
    setLoadingAssignments(true);
    setAssignmentError(null);
    try {
      const res = await QuestionPaperApi.getAssignments(
        {
          question_paper_id: Number(paperId),
          is_active: true,
          limit: 1000,
        },
        signal ? { signal } : {}
      );
      const payload = res?.data;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload?.items)
            ? payload.items
            : [];
      const map = {};
      list.forEach((a) => {
        if (a?.operator_id != null && a?.is_active !== false) {
          map[String(a.operator_id)] = a;
        }
      });
      setAssignmentsByOperatorId(map);
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      console.error(
        "[OperatorAssignmentPanel] Failed to load question paper assignments:",
        {
          paperId,
          message: err?.message,
          status: err?.response?.status,
        }
      );
      setAssignmentError(
        getApiErrorMessage(err, "Failed to load existing paper assignments.")
      );
    } finally {
      if (!signal?.aborted) {
        setLoadingAssignments(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchOperators(controller.signal, true);
      }
    });
    return () => controller.abort();
  }, [fetchOperators]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        setSelectedIds(new Set());
        setLastSentSummary(null);
        fetchAssignments(activePaper?.id, controller.signal);
      }
    });
    return () => controller.abort();
  }, [activePaper?.id, fetchAssignments]);

  useEffect(() => {
    const syncAll = () => {
      fetchOperators();
      if (activePaper?.id != null) {
        setLocalAssignments(getLocalAssignmentsForPaper(activePaper.id));
        fetchAssignments(activePaper.id);
      }
    };
    const handleStorage = (e) => {
      if (
        !e.key ||
        e.key === SUPERVISOR_ASSIGNMENTS_STORAGE_KEY ||
        e.key === USER_LOCAL_OVERRIDES_KEY ||
        e.key === "lms_users_v2"
      ) {
        syncAll();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, syncAll);
    window.addEventListener("ntf:user-updated", syncAll);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, syncAll);
      window.removeEventListener("ntf:user-updated", syncAll);
      window.removeEventListener("storage", handleStorage);
    };
  }, [activePaper?.id, fetchAssignments, fetchOperators]);

  const filteredOperators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return operators;
    return operators.filter((op) => {
      const name = String(op.empName || "").toLowerCase();
      const payCode = String(op.payCode || "").toLowerCase();
      const dept = String(op.department || "").toLowerCase();
      const line = String(op.line || "").toLowerCase();
      return (
        name.includes(q) ||
        payCode.includes(q) ||
        dept.includes(q) ||
        line.includes(q)
      );
    });
  }, [operators, searchQuery]);

  const {
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedRows: paginatedOperators,
  } = useMemo(
    () => paginateRows(filteredOperators, currentPage, DEFAULT_PAGE_SIZE),
    [filteredOperators, currentPage]
  );

  const allFilteredSelected =
    filteredOperators.length > 0 &&
    filteredOperators.every((op) => selectedIds.has(String(op.id)));

  const toggleSelectOne = (op) => {
    const idKey = String(op.id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(idKey)) {
        next.delete(idKey);
      } else {
        next.add(idKey);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredOperators.forEach((op) => next.delete(String(op.id)));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredOperators.forEach((op) => next.add(String(op.id)));
        return next;
      });
    }
  };

  // POST /api/v1/lms/question-papers/assignments
  const executeAssign = async (targetOperators) => {
    if (!activePaper?.id || targetOperators.length === 0 || assigning) return;

    const operatorIds = targetOperators
      .map((op) => Number(op.id))
      .filter((id) => !Number.isNaN(id));

    setAssigning(true);
    setAssignmentError(null);
    try {
      const latestUser = getUser();
      const supervisorId =
        latestUser?.id != null && !Number.isNaN(Number(latestUser.id))
          ? Number(latestUser.id)
          : null;

      if (operatorIds.length > 0) {
        try {
          await QuestionPaperApi.assignQuestionPapers({
            question_paper_id: Number(activePaper.id),
            operator_ids: operatorIds,
            assigned_by: supervisorId,
            assigned_by_name: String(supervisorName || "Supervisor"),
          });
        } catch (apiAssignErr) {
          console.warn(
            "[OperatorAssignmentPanel] Backend assign call failed, persisting locally:",
            apiAssignErr?.message
          );
        }
      }

      saveSupervisorPaperAssignments(activePaper, targetOperators, supervisorName);
      setLocalAssignments(getLocalAssignmentsForPaper(activePaper.id));
      await fetchAssignments(activePaper.id);
      setSelectedIds(new Set());

      const namesPreview = targetOperators
        .slice(0, 3)
        .map((op) => op.empName || op.payCode || "Employee")
        .join(", ");
      const extraCount =
        targetOperators.length > 3 ? ` +${targetOperators.length - 3} more` : "";

      const summaryText = `Assigned "${activePaper.title}" to ${targetOperators.length} employee${
        targetOperators.length === 1 ? "" : "s"
      } (${namesPreview}${extraCount}).`;

      setLastSentSummary(summaryText);
      if (onAssignmentComplete) {
        onAssignmentComplete({
          assignedCount: targetOperators.length,
          assignedOperators: targetOperators,
          paper: activePaper,
          summaryText,
        });
      }
    } catch (err) {
      console.error("[OperatorAssignmentPanel] Failed to assign paper:", err);
      setAssignmentError(
        getApiErrorMessage(err, "Failed to assign question paper to operators.")
      );
    } finally {
      setAssigning(false);
    }
  };

  // DELETE /api/v1/lms/question-papers/assignments/{assignment_id}
  const handleUnassign = async (e, op, assignment) => {
    e.stopPropagation();
    if (!assignment?.id || unassigningId != null) return;

    const confirmed = window.confirm(
      `Unassign "${activePaper?.title || "this paper"}" from ${op.empName || op.payCode}?`
    );
    if (!confirmed) return;

    setUnassigningId(assignment.id);
    setAssignmentError(null);
    try {
      if (!String(assignment.id).startsWith("sup_assign_")) {
        await QuestionPaperApi.unassignQuestionPaper(assignment.id);
      }
      removeSupervisorPaperAssignment(activePaper?.id, op);
      setLocalAssignments(getLocalAssignmentsForPaper(activePaper?.id));
      setAssignmentsByOperatorId((prev) => {
        const next = { ...prev };
        delete next[String(op.id)];
        return next;
      });
      const msg = `Unassigned "${activePaper?.title}" from ${op.empName || op.payCode}.`;
      setLastSentSummary(msg);
      if (onAssignmentComplete) {
        onAssignmentComplete({ summaryText: msg });
      }
    } catch (err) {
      console.error("[OperatorAssignmentPanel] Failed to unassign paper:", err);
      setAssignmentError(
        getApiErrorMessage(err, "Failed to unassign question paper.")
      );
    } finally {
      setUnassigningId(null);
    }
  };

  const handleSendSelected = () => {
    const chosen = operators.filter((op) => selectedIds.has(String(op.id)));
    executeAssign(chosen);
  };

  const handleSendToAll = () => {
    executeAssign(operators);
  };

  const handleRefreshAll = () => {
    fetchOperators();
    fetchAssignments(activePaper?.id);
  };

  const assignedCount = useMemo(() => {
    if (operators.length === 0) {
      return Object.keys(assignmentsByOperatorId).length;
    }
    return operators.filter((op) => Boolean(assignmentsByOperatorId[String(op.id)]))
      .length;
  }, [operators, assignmentsByOperatorId]);

  const isLoading = loadingOperators || loadingAssignments;
  const combinedError = operatorError || assignmentError;

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold tracking-tight">
                Assign Question Paper to Operators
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
                ? `Showing operators assigned to ${departmentDisplayLabel}`
                : "Assign or unassign test papers for live Operators via backend API"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Active Paper Selector Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#0284c7] shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Selected Test Paper to Assign
            </p>
            {loadingPapers && !activePaper ? (
              <div className="inline-flex items-center gap-2 text-xs text-slate-500 font-medium mt-1">
                <span className="h-3.5 w-3.5 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
                <span>Loading saved test papers...</span>
              </div>
            ) : activePaper ? (
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {String(activePaper.title || "Untitled Test Paper")}
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {String(activePaper.marks || `${activePaper.totalMarks ?? 0} Marks`)}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {assignedCount} Assigned
                </span>
              </div>
            ) : (
              <p className="text-xs text-rose-600 font-medium mt-0.5">
                No saved test paper selected. Please create and save a test paper first.
              </p>
            )}
          </div>
        </div>

        {savedPapers.length > 1 && onSelectPaper && (
          <div className="w-full md:w-72 shrink-0">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Switch Test Paper
            </label>
            <select
              value={activePaper?.id ?? ""}
              onChange={(e) => {
                const chosen = savedPapers.find(
                  (p) => String(p.id) === String(e.target.value)
                );
                if (chosen) onSelectPaper(chosen);
              }}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#0284c7] cursor-pointer"
            >
              {savedPapers.map((p) => (
                <option key={p.id} value={p.id}>
                  {String(p.title || "Untitled")} ({String(p.marks || `${p.totalMarks ?? 0} Marks`)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Confirmation Banner */}
      {lastSentSummary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lastSentSummary}</span>
        </div>
      )}

      {/* Error Banner */}
      {combinedError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{combinedError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="px-3 py-1 rounded-md bg-rose-600 text-white hover:bg-rose-700 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Operators List & Controls Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0284c7]" />
              <h3 className="text-sm font-bold text-slate-900">
                {supervisorRole && departmentDisplayLabel
                  ? `${departmentDisplayLabel} Operators`
                  : "Operators List"}
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200">
                {operators.length} {operators.length === 1 ? "Operator" : "Operators"}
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
                placeholder="Search name, paycode, line..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
              />
            </div>
          </div>

          {/* Send Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={!activePaper?.id || operators.length === 0 || assigning}
              onClick={handleSendToAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3.5 text-xs font-semibold text-[#0284c7] transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Send to All Operators ({operators.length})</span>
            </button>

            <button
              type="button"
              disabled={!activePaper?.id || selectedIds.size === 0 || assigning}
              onClick={handleSendSelected}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 text-xs font-semibold text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {assigning ? (
                <>
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  <span>Assigning...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    Send Question Paper
                    {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                  </span>
                </>
              )}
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
                    disabled={filteredOperators.length === 0}
                    title="Select All Operators"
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
                  Department / Line
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Joining Date
                </th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                  Assignment
                </th>
              </tr>
            </thead>
            <tbody>
              {loadingOperators && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs font-medium text-slate-500"
                  >
                    <div className="inline-flex items-center gap-2.5">
                      <span className="h-4 w-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
                      <span>
                        {supervisorRole && departmentDisplayLabel
                          ? `Loading operators for ${departmentDisplayLabel}...`
                          : "Loading operators from LMS Users API..."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}

              {!loadingOperators && operatorError && operators.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="max-w-md mx-auto flex flex-col items-center gap-2.5">
                      <div className="h-10 w-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-800">
                        Unable to load department operators
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {operatorError}
                      </p>
                      <button
                        type="button"
                        onClick={handleRefreshAll}
                        className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] text-xs font-semibold text-white transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Try Again</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {!loadingOperators && !operatorError && operators.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="max-w-md mx-auto flex flex-col items-center gap-2">
                      <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <Users className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">
                        {supervisorRole && departmentDisplayLabel
                          ? `No operators found in ${departmentDisplayLabel}`
                          : "No operators available"}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {supervisorRole
                          ? "There are currently no active operators registered in your department yet. Once operators are added to your department, they will appear here automatically."
                          : "No active operators were returned from the LMS Users API."}
                      </p>
                      <button
                        type="button"
                        onClick={handleRefreshAll}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh List</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {!loadingOperators &&
                operators.length > 0 &&
                filteredOperators.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-xs text-slate-500"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <p>
                          No operators match{" "}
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

              {!loadingOperators &&
                paginatedOperators.map((op, idx) => {
                  const idKey = String(op.id ?? idx);
                  const isChecked = selectedIds.has(idKey);
                  const assignment =
                    assignmentsByOperatorId[idKey] ||
                    localAssignments.find((la) => doEmployeesMatch(la, op));
                  const isUnassigning = unassigningId === assignment?.id;
                  const deptText = op.department || departmentDisplayLabel || "";
                  const deptLine = [deptText, op.line]
                    .filter(Boolean)
                    .join(" / ");
                  const assignmentStatusText =
                    assignment && typeof assignment.status === "string"
                      ? assignment.status
                      : "Assigned";

                  return (
                    <tr
                      key={idKey}
                      onClick={() => toggleSelectOne(op)}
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
                          onChange={() => toggleSelectOne(op)}
                          className="h-4 w-4 rounded accent-[#0b295c] cursor-pointer"
                        />
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100">
                        <p className="text-xs font-semibold text-slate-800">
                          {op.empName || "—"}
                        </p>
                        {op.email && (
                          <p className="text-[11px] text-slate-400">{op.email}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                          {op.payCode || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">
                        {deptLine || "—"}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 border-r border-slate-100">
                        {formatJoiningDate(op.joiningDate)}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {assignment ? (
                          <div className="inline-flex items-center justify-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{assignmentStatusText}</span>
                            </span>
                            <button
                              type="button"
                              disabled={isUnassigning}
                              onClick={(e) => handleUnassign(e, op, assignment)}
                              title="Unassign paper from this operator"
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition disabled:opacity-40 cursor-pointer"
                            >
                              {isUnassigning ? (
                                <span className="block h-3.5 w-3.5 rounded-full border-2 border-rose-500 border-t-transparent animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                            Not Assigned
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loadingOperators && filteredOperators.length > 0 && (
          <div className="px-5 pb-4">
            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={operators.length}
              filteredItems={filteredOperators.length}
              startIndex={startIndex}
              endIndex={endIndex}
              itemLabel="operators"
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}

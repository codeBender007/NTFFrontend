import React, { useState, useEffect, useCallback, useMemo } from "react";
import { CheckCircle2, RefreshCw } from "lucide-react";
import TrainingSchedule from "@/features/lms/components/TrainingSchedule.jsx";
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
  TRAINING_SCHEDULE_STORAGE_KEY,
  getStoredTrainingSchedules,
  sendTrainingScheduleSheet,
} from "../utils/trainingScheduleStorage.js";
import {
  SUPERVISOR_SYNC_EVENT,
  doEmployeesMatch,
} from "../utils/supervisorSyncStorage.js";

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

export default function SupervisorTrainingSchedulePanel({
  supervisorName = "Supervisor",
  onSheetSent,
}) {
  const [apiUsers, setApiUsers] = useState([]);
  const [allUsers, setAllUsers] = useState(() => readUsersFromLocalAndApi([]));
  const [sentSheets, setSentSheets] = useState(() => getStoredTrainingSchedules());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sheetResetKey, setSheetResetKey] = useState(0);
  const [departmentScope, setDepartmentScope] = useState(() =>
    getSupervisorDepartment(getUser())
  );

  const loadUsersAndSheets = useCallback(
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
      setSentSheets(getStoredTrainingSchedules());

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
    },
    [apiUsers]
  );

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
    const syncAll = () => {
      setAllUsers(readUsersFromLocalAndApi(apiUsers));
      setSentSheets(getStoredTrainingSchedules());
    };
    const handleStorage = (e) => {
      if (
        !e.key ||
        e.key === "lms_users_v2" ||
        e.key === USER_LOCAL_OVERRIDES_KEY ||
        e.key === TRAINING_SCHEDULE_STORAGE_KEY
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
  }, [apiUsers]);

  const eligibleParticipants = useMemo(() => {
    const currentUser = getUser();
    const supMode = isSupervisor(currentUser);

    return allUsers.filter((u) => {
      if (!isRegularEmployeeUser(u)) return false;
      if (supMode) {
        if (!departmentScope.hasDepartment) return false;
        if (!doesUserMatchDepartment(u, departmentScope)) return false;
      }
      return true;
    });
  }, [allUsers, departmentScope]);

  const autoPopulatedRows = useMemo(
    () =>
      eligibleParticipants.map((u) => ({
        employeeId: u.id ?? null,
        payCode: u.payCode || "",
        participant: u.empName || u.name || "",
        department: u.department || departmentScope.departmentName || "",
        designation: u.designation || "",
        signHod: "",
        signParticipants: "",
      })),
    [eligibleParticipants, departmentScope.departmentName]
  );

  const departmentSentSheets = useMemo(() => {
    const currentUser = getUser();
    if (!isSupervisor(currentUser) || !departmentScope.hasDepartment) {
      return sentSheets;
    }
    const targetDept = String(departmentScope.departmentName || "")
      .trim()
      .toLowerCase();
    return sentSheets.filter((s) => {
      const sDept = String(s.department || "").trim().toLowerCase();
      return (
        (targetDept && sDept === targetDept) ||
        (departmentScope.departmentId != null &&
          s.departmentId != null &&
          String(s.departmentId) === String(departmentScope.departmentId))
      );
    });
  }, [sentSheets, departmentScope]);

  const findLiveSignatureForRow = useCallback(
    (row) => {
      if (!row || (!row.payCode && !row.participant)) return null;
      for (const sheet of departmentSentSheets) {
        const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
        const matched = rows.find(
          (r) => r && r.isSigned && doEmployeesMatch(r, row)
        );
        if (matched) return matched;
      }
      return null;
    },
    [departmentSentSheets]
  );

  const handleSendSheet = ({ details, rows }) => {
    setSaving(true);
    try {
      const saved = sendTrainingScheduleSheet({
        details,
        rows,
        departmentName: departmentScope.departmentName || "",
        departmentId: departmentScope.departmentId ?? null,
        supervisorName,
      });
      setSentSheets(getStoredTrainingSchedules());
      setSheetResetKey((k) => k + 1);
      if (onSheetSent) {
        onSheetSent(
          `Training Schedule "${saved.details?.title || "Sheet"}" sent to ${saved.rows.length} department participants.`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            Training Schedule Sheet
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            {departmentScope.departmentName
              ? `Department: ${departmentScope.departmentName} • Auto-populated with ${eligibleParticipants.length} eligible employees`
              : `Auto-populated with ${eligibleParticipants.length} eligible employees`}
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

      {/* Reusable LMS Training Schedule Form with Live Participant Signatures */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs p-2 sm:p-4">
        <TrainingSchedule
          key={`sup-ts-${sheetResetKey}-${eligibleParticipants.length}`}
          saveLabel="Send Sheet"
          isSaving={saving}
          enableParticipantPagination={true}
          onSave={handleSendSheet}
          defaultDetails={{
            trainer: supervisorName,
            date: new Date().toISOString().slice(0, 10),
          }}
          defaultRows={autoPopulatedRows}
          renderSignHodCell={(row) => {
            const signedMatch = findLiveSignatureForRow(row);
            if (signedMatch?.isHodSigned) {
              return (
                <div className="py-1 space-y-0.5">
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{signedMatch.hodSignedName}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {signedMatch.hodPayCode}
                  </div>
                </div>
              );
            }
            return null;
          }}
          renderSignParticipantCell={(row) => {
            const signedMatch = findLiveSignatureForRow(row);
            if (signedMatch) {
              return (
                <div className="py-1 space-y-0.5">
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{signedMatch.signedName || signedMatch.participant}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {signedMatch.signParticipants}
                  </div>
                </div>
              );
            }
            return null;
          }}
        />
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from "react";
import { CalendarCheck, CheckCircle2, Lock, RefreshCw } from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import TrainingSchedule from "@/features/lms/components/TrainingSchedule.jsx";
import {
  TRAINING_SCHEDULE_STORAGE_KEY,
  getTrainingSchedulesForHod,
  lookupEmployeeByPaycode,
  signTrainingScheduleHod,
} from "@/features/supervisor/utils/trainingScheduleStorage.js";
import { SUPERVISOR_SYNC_EVENT } from "@/features/supervisor/utils/supervisorSyncStorage.js";

export default function HodTrainingSchedulePage() {
  const [user] = useState(() => getUser());
  const [sheets, setSheets] = useState(() => getTrainingSchedulesForHod(getUser()));
  const [paycodeInputs, setPaycodeInputs] = useState({});
  const [rowErrors, setRowErrors] = useState({});

  const refreshSheets = useCallback(() => {
    setSheets(getTrainingSchedulesForHod(getUser()));
  }, []);

  useEffect(() => {
    const handleStorage = (e) => {
      if (
        !e.key ||
        e.key === TRAINING_SCHEDULE_STORAGE_KEY ||
        e.key === "lms_users_v2"
      ) {
        refreshSheets();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, refreshSheets);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, refreshSheets);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refreshSheets]);

  const handleHodSignSubmit = (sheetId, row) => {
    const rowKey = `${sheetId}_${row.payCode || row.participant}`;
    const entered = paycodeInputs[rowKey] || "";
    const result = signTrainingScheduleHod(sheetId, row, user, entered);
    if (!result.ok) {
      setRowErrors((prev) => ({ ...prev, [rowKey]: result.error }));
      return;
    }
    setRowErrors((prev) => ({ ...prev, [rowKey]: "" }));
    refreshSheets();
  };

  const deptLabel = user?.departmentName || user?.department || "";

  return (
    <div className="space-y-5 select-none pb-8">
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            HOD — Training Schedule Signature Queue
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            {deptLabel
              ? `Department: ${deptLabel} • Sign participant-acknowledged rows`
              : "Sign participant-acknowledged rows"}
          </p>
        </div>

        <button
          type="button"
          onClick={refreshSheets}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {sheets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-500 border border-slate-200 mx-auto flex items-center justify-center">
            <CalendarCheck className="w-7 h-7 text-slate-400" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            No Signed Rows Pending HOD Signature
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Once employees in your department sign their Training Schedule rows, they will appear here for HOD signature.
          </p>
        </div>
      ) : (
        sheets.map((sheet) => {
          const signedRows = Array.isArray(sheet.signedRows)
            ? sheet.signedRows
            : [];
          const hodSignedCount = signedRows.filter((r) => r.isHodSigned).length;

          return (
            <div
              key={`${sheet.id}-${signedRows.length}-${hodSignedCount}`}
              className="rounded-xl border border-slate-200 bg-white shadow-xs p-2 sm:p-4"
            >
              <TrainingSchedule
                readOnlyHeader={true}
                readOnlyParticipants={true}
                hideAddRow={true}
                enableParticipantPagination={true}
                defaultDetails={sheet.details || {}}
                defaultRows={signedRows}
                renderSignParticipantCell={(row) => (
                  <div className="py-1 space-y-0.5">
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{row.signedName || row.participant}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {row.signParticipants}
                    </div>
                  </div>
                )}
                renderSignHodCell={(row) => {
                  if (row.isHodSigned) {
                    return (
                      <div className="py-1 space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{row.hodSignedName}</span>
                          <Lock className="w-3 h-3 text-slate-400" />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.hodPayCode}
                        </div>
                      </div>
                    );
                  }

                  const rowKey = `${sheet.id}_${row.payCode || row.participant}`;
                  const enteredPaycode = paycodeInputs[rowKey] ?? "";
                  const lookup = enteredPaycode.trim()
                    ? lookupEmployeeByPaycode(enteredPaycode, user ? [user] : [])
                    : null;
                  const loggedInPayNorm = String(user?.payCode || "")
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "");
                  const enteredNorm = String(enteredPaycode || "")
                    .trim()
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "");
                  const isOwnPaycode =
                    Boolean(enteredNorm) &&
                    (!loggedInPayNorm || enteredNorm === loggedInPayNorm);
                  const errorMsg = rowErrors[rowKey] || "";

                  return (
                    <div className="py-1.5 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={enteredPaycode}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPaycodeInputs((prev) => ({
                              ...prev,
                              [rowKey]: val,
                            }));
                            setRowErrors((prev) => ({
                              ...prev,
                              [rowKey]: "",
                            }));
                          }}
                          placeholder="Enter paycode"
                          className="w-28 border border-slate-300 rounded px-2 py-1 text-xs bg-white outline-none focus:border-[#0b295c]"
                        />
                        <button
                          type="button"
                          onClick={() => handleHodSignSubmit(sheet.id, row)}
                          className="px-2.5 py-1 rounded bg-[#0b295c] hover:bg-[#123977] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                        >
                          Sign
                        </button>
                      </div>

                      {lookup && isOwnPaycode && (
                        <div className="text-[11px] font-semibold text-emerald-700">
                          HOD: {lookup.empName}
                        </div>
                      )}
                      {enteredPaycode.trim() && !isOwnPaycode && (
                        <div className="text-[11px] font-medium text-rose-600">
                          Must match your paycode ({user?.payCode})
                        </div>
                      )}
                      {errorMsg && (
                        <div className="text-[11px] font-medium text-rose-600">
                          {errorMsg}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
            </div>
          );
        })
      )}
    </div>
  );
}

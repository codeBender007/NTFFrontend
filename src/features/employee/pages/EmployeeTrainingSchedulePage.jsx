import React, { useState, useEffect, useCallback } from "react";
import { CalendarCheck, CheckCircle2, Lock } from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import TrainingSchedule from "@/features/lms/components/TrainingSchedule.jsx";
import {
  TRAINING_SCHEDULE_STORAGE_KEY,
  getTrainingSchedulesForEmployee,
  lookupEmployeeByPaycode,
  signTrainingScheduleParticipant,
} from "@/features/supervisor/utils/trainingScheduleStorage.js";
import { SUPERVISOR_SYNC_EVENT } from "@/features/supervisor/utils/supervisorSyncStorage.js";

export default function EmployeeTrainingSchedulePage() {
  const [user] = useState(() => getUser());
  const [sheets, setSheets] = useState(() =>
    getTrainingSchedulesForEmployee(getUser())
  );
  const [paycodeInputs, setPaycodeInputs] = useState({});
  const [rowErrors, setRowErrors] = useState({});

  const refreshSheets = useCallback(() => {
    setSheets(getTrainingSchedulesForEmployee(getUser()));
  }, []);

  useEffect(() => {
    const handleStorage = (e) => {
      if (!e.key || e.key === TRAINING_SCHEDULE_STORAGE_KEY) {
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

  const handleSignSubmit = (sheetId) => {
    const entered = paycodeInputs[sheetId] || "";
    const result = signTrainingScheduleParticipant(sheetId, user, entered);
    if (!result.ok) {
      setRowErrors((prev) => ({ ...prev, [sheetId]: result.error }));
      return;
    }
    setRowErrors((prev) => ({ ...prev, [sheetId]: "" }));
    refreshSheets();
  };

  return (
    <div className="space-y-5 select-none pb-8">
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs">
        <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
          Training Schedule Sheet
        </h2>
      </div>

      {sheets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-500 border border-slate-200 mx-auto flex items-center justify-center">
            <CalendarCheck className="w-7 h-7 text-slate-400" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            No Training Schedule Sheets Assigned
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            When your department Supervisor sends a Training Schedule sheet, your row will appear here for acknowledgement.
          </p>
        </div>
      ) : (
        sheets.map((sheet) => {
          const ownRow = sheet.ownRow || {};
          const enteredPaycode = paycodeInputs[sheet.id] ?? "";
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
          const errorMsg = rowErrors[sheet.id] || "";

          return (
            <div
              key={`${sheet.id}-${ownRow.isSigned ? "signed" : "open"}`}
              className="rounded-xl border border-slate-200 bg-white shadow-xs p-2 sm:p-4"
            >
              <TrainingSchedule
                readOnlyHeader={true}
                readOnlyParticipants={true}
                hideAddRow={true}
                defaultDetails={sheet.details || {}}
                defaultRows={[ownRow]}
                renderSignHodCell={() => {
                  if (ownRow.isHodSigned) {
                    return (
                      <div className="py-1 space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{ownRow.hodSignedName}</span>
                          <Lock className="w-3 h-3 text-slate-400" />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {ownRow.hodPayCode}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
                renderSignParticipantCell={() => {
                  if (ownRow.isSigned) {
                    return (
                      <div className="py-1 space-y-0.5">
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{ownRow.signedName || ownRow.participant}</span>
                          <Lock className="w-3 h-3 text-slate-400" />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Paycode: {ownRow.signParticipants}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="py-1.5 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={enteredPaycode}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPaycodeInputs((prev) => ({
                              ...prev,
                              [sheet.id]: val,
                            }));
                            setRowErrors((prev) => ({
                              ...prev,
                              [sheet.id]: "",
                            }));
                          }}
                          placeholder="Enter paycode"
                          className="w-32 border border-slate-300 rounded px-2 py-1 text-xs bg-white outline-none focus:border-[#0b295c]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSignSubmit(sheet.id)}
                          className="px-2.5 py-1 rounded bg-[#0b295c] hover:bg-[#123977] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                        >
                          Sign
                        </button>
                      </div>

                      {lookup && isOwnPaycode && (
                        <div className="text-[11px] font-semibold text-emerald-700">
                          Name: {lookup.empName}
                        </div>
                      )}
                      {enteredPaycode.trim() && !isOwnPaycode && (
                        <div className="text-[11px] font-medium text-rose-600">
                          Must match your own paycode ({user?.payCode})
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

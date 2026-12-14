import React, { useState, useEffect, useCallback } from "react";
import { CheckCircle2, Lock, MessageSquareText } from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import TrainingFeedback from "@/features/lms/components/TrainingFeedback.jsx";
import {
  TRAINING_FEEDBACK_STORAGE_KEY,
  getFeedbackRecordForEmployee,
  submitEmployeeTrainingFeedback,
} from "@/features/supervisor/utils/trainingFeedbackStorage.js";
import { SUPERVISOR_SYNC_EVENT } from "@/features/supervisor/utils/supervisorSyncStorage.js";

const formatDateTime = (iso) => {
  if (!iso) return "";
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

export default function EmployeeTrainingFeedbackPage() {
  const [user] = useState(() => getUser());
  const [record, setRecord] = useState(() => getFeedbackRecordForEmployee(getUser()));
  const [submitError, setSubmitError] = useState("");

  const refreshRecord = useCallback(() => {
    setRecord(getFeedbackRecordForEmployee(getUser()));
  }, []);

  useEffect(() => {
    const handleStorage = (e) => {
      if (!e.key || e.key === TRAINING_FEEDBACK_STORAGE_KEY) {
        refreshRecord();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, refreshRecord);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, refreshRecord);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refreshRecord]);

  const handleSubmit = ({ details, answers }) => {
    setSubmitError("");
    const result = submitEmployeeTrainingFeedback(user, { details, answers });
    if (!result.ok) {
      setSubmitError(result.error || "Failed to submit feedback.");
      return;
    }
    refreshRecord();
  };

  const isSubmitted = record?.status === "Submitted";
  const initialDetails = record
    ? isSubmitted && record.details
      ? record.details
      : {
          participant:
            record.prefillDetails?.participant ||
            user?.empName ||
            user?.name ||
            user?.username ||
            "",
          unit:
            record.prefillDetails?.unit ||
            user?.unit ||
            user?.plant ||
            user?.plantName ||
            "",
          department:
            record.prefillDetails?.department ||
            user?.department ||
            user?.departmentName ||
            "",
          designation:
            record.prefillDetails?.designation || user?.designation || "",
          staffId: record.prefillDetails?.staffId || user?.payCode || "",
          email: record.prefillDetails?.email || user?.email || "",
          trainingTitle: record.prefillDetails?.trainingTitle || "",
          trainingDate: record.prefillDetails?.trainingDate || "",
          faculty: record.prefillDetails?.faculty || "",
          duration: record.prefillDetails?.duration || "",
        }
    : {};

  return (
    <div className="space-y-5 select-none pb-8">
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
          Training Feedback Sheet
        </h2>
        {isSubmitted && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-100 border border-emerald-400/40">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Submitted {record?.submittedAt ? `• ${formatDateTime(record.submittedAt)}` : ""}
            <Lock className="w-3 h-3 ml-0.5" />
          </span>
        )}
      </div>

      {submitError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {submitError}
        </div>
      )}

      {!record ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-500 border border-slate-200 mx-auto flex items-center justify-center">
            <MessageSquareText className="w-7 h-7 text-slate-400" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            No Training Feedback Sheet Assigned
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            When your department Supervisor sends a Training Feedback Sheet to you, it will appear here for you to fill and submit.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs p-2 sm:p-4">
          <TrainingFeedback
            key={`${record.id}-${isSubmitted ? "submitted" : "open"}`}
            readOnly={isSubmitted}
            initialDetails={initialDetails}
            initialAnswers={isSubmitted ? record.answers || [] : undefined}
            onSubmit={isSubmitted ? undefined : handleSubmit}
            submitLabel="Submit Feedback"
          />
        </div>
      )}
    </div>
  );
}

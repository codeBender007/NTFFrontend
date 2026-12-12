import React, { useEffect } from "react";
import { X, CheckCircle2, XCircle, Award, HelpCircle } from "lucide-react";
import { getDefaultDayPaper } from "@/features/lms/utils/defaultDayPapers.js";
import { getStoredDojoDayPaper } from "@/features/dojoTrainer/utils/dojoDayPapersStorage.js";
import {
  PASSING_PERCENTAGE_THRESHOLD,
  getAnswerKeysMap,
  normalizeDayKey,
} from "@/features/lms/utils/traineeAnswerKeyStorage.js";

function PreviewModalBody({ onClose, submission, dayNumber }) {
  const dayKey = normalizeDayKey(dayNumber);
  const dayType = dayKey === "day3" ? "DAY_3" : dayKey === "day2" ? "DAY_2" : "DAY_1";

  const sections =
    Array.isArray(submission?.sections) && submission.sections.length > 0
      ? submission.sections
      : getStoredDojoDayPaper(dayType)?.sections || getDefaultDayPaper(dayType).sections;

  const answerKey = getAnswerKeysMap()[dayKey] || {};
  const answers = submission?.answers && typeof submission.answers === "object"
    ? submission.answers
    : {};

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const isPassed = submission?.passed === true;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Summary Header */}
        <div className="px-6 py-4 bg-[#0b295c] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold tracking-tight">
                {submission?.paperTitle || `Day ${dayNumber} Question Paper`} — Review
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  isPassed
                    ? "bg-emerald-500/20 border-emerald-300/40 text-emerald-100"
                    : "bg-rose-500/20 border-rose-300/40 text-rose-100"
                }`}
              >
                <Award className="w-3 h-3" />
                <span>{isPassed ? "PASSED" : "FAILED"}</span>
              </span>
            </div>
            <p className="text-xs text-blue-100/85 mt-1">
              Score:{" "}
              <strong className="text-white">
                {submission?.score ?? submission?.correctCount ?? 0} /{" "}
                {submission?.maxScore ?? submission?.totalQuestions ?? 0}
              </strong>{" "}
              • Percentage:{" "}
              <strong className="text-white">{submission?.percentage ?? 0}%</strong>{" "}
              (Min {PASSING_PERCENTAGE_THRESHOLD}% to pass)
              {submission?.submittedAt
                ? ` • Submitted ${new Date(submission.submittedAt).toLocaleString()}`
                : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition self-start sm:self-auto cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Questions Breakdown */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/40">
          {sections.map((sec) => (
            <div key={sec.id || sec.name} className="space-y-3">
              <div className="border-b border-slate-200 pb-1.5">
                <h4 className="text-xs sm:text-sm font-bold text-[#0b295c] uppercase tracking-wide">
                  {sec.name}
                </h4>
                {sec.subtitle && (
                  <p className="text-[11px] text-slate-500">{sec.subtitle}</p>
                )}
              </div>

              {(sec.questions || []).map((q) => {
                const qNum = q.number ?? q.questionNumber;
                const options = Array.isArray(q.options) ? q.options : [];
                const expectedRaw =
                  answerKey[qNum] ?? answerKey[String(qNum)] ?? q.correctOption ?? null;
                const expectedUpper = expectedRaw
                  ? String(expectedRaw).trim().toUpperCase()
                  : null;

                const ans =
                  answers[qNum] !== undefined ? answers[qNum] : answers[String(qNum)];
                const hasAnswer =
                  ans !== undefined && ans !== null && String(ans).trim() !== "";

                const selectedOpt = hasAnswer
                  ? options[Number(ans)] ||
                    options.find((o) => String(o.id) === String(ans))
                  : null;
                const selectedUpper = selectedOpt
                  ? String(selectedOpt.label || "").trim().toUpperCase()
                  : hasAnswer
                    ? String(ans).trim().toUpperCase()
                    : null;

                const isGradable = options.length > 0 && Boolean(expectedUpper);
                const isAutoCorrect =
                  isGradable &&
                  hasAnswer &&
                  (String(ans).trim().toUpperCase() === expectedUpper ||
                    (selectedOpt &&
                      (String(selectedOpt.label || "").trim().toUpperCase() ===
                        expectedUpper ||
                        String(selectedOpt.id ?? "").trim().toUpperCase() ===
                          expectedUpper)));

                const trainerMark =
                  submission?.questionMarks?.[qNum] ??
                  submission?.questionMarks?.[String(qNum)];
                const hasTrainerMark =
                  trainerMark !== undefined && trainerMark !== null;
                const isCorrect = hasTrainerMark
                  ? Number(trainerMark) > 0
                  : isAutoCorrect;

                return (
                  <div
                    key={`prev-q-${qNum}`}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                        <span className="text-[#0047AB] font-bold mr-1.5">
                          Q{qNum}.
                        </span>
                        {q.question}
                      </p>

                      {(isGradable || hasTrainerMark) && (
                        isCorrect ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            Correct
                          </span>
                        ) : hasAnswer ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 shrink-0">
                            <XCircle className="w-3 h-3" />
                            Incorrect
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 shrink-0">
                            <HelpCircle className="w-3 h-3" />
                            Not Answered
                          </span>
                        )
                      )}
                    </div>

                    {options.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {options.map((opt, idx) => {
                          const optLabel = String(
                            opt.label || String.fromCharCode(65 + idx)
                          ).toUpperCase();
                          const isSelectedOpt =
                            hasAnswer &&
                            (selectedUpper === optLabel ||
                              String(ans) === String(idx) ||
                              (opt.id != null && String(ans) === String(opt.id)));

                          let boxClass =
                            "border-slate-200 bg-slate-50/50 text-slate-700";
                          if (isSelectedOpt && isCorrect) {
                            boxClass =
                              "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold";
                          } else if (isSelectedOpt) {
                            boxClass =
                              "border-rose-400 bg-rose-50 text-rose-900 font-semibold";
                          }

                          return (
                            <div
                              key={`${qNum}-opt-${optLabel}`}
                              className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${boxClass}`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold shrink-0">
                                  {optLabel}.
                                </span>
                                <span className="truncate">{opt.value}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold">
                                {isSelectedOpt && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded ${
                                      isCorrect
                                        ? "bg-emerald-600 text-white"
                                        : "bg-rose-600 text-white"
                                    }`}
                                  >
                                    Your Answer
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">
                          Your Response:{" "}
                        </span>
                        {hasAnswer ? String(ans) : "Not Answered"}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs font-semibold transition cursor-pointer"
          >
            Close Review
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SubmittedPaperPreviewModal({
  isOpen,
  onClose,
  submission,
  dayNumber,
}) {
  if (!isOpen || !submission) return null;
  return (
    <PreviewModalBody
      onClose={onClose}
      submission={submission}
      dayNumber={dayNumber}
    />
  );
}

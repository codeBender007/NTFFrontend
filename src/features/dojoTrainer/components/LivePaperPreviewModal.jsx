import React, { useState, useEffect } from "react";
import { X, FileText, KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { resolvePaperAllottedMinutes } from "../utils/dojoDayPapersStorage.js";

function buildNumberedSections(sections = []) {
  let runningNum = 0;
  const numberedSections = sections.map((sec) => ({
    ...sec,
    questions: (Array.isArray(sec.questions) ? sec.questions : []).map((q) => {
      runningNum += 1;
      return {
        ...q,
        displayNumber: runningNum,
      };
    }),
  }));
  return { numberedSections, totalQuestions: runningNum };
}

function PreviewBody({ onClose, paper, dayLabel }) {
  const [showAnswerKey, setShowAnswerKey] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const sections = Array.isArray(paper?.sections) ? paper.sections : [];
  const { numberedSections, totalQuestions } = buildNumberedSections(sections);
  const totalMarks = numberedSections.reduce(
    (sum, s) =>
      sum +
      s.questions.reduce((qSum, q) => qSum + (Number(q.marks) || 1), 0),
    0
  );
  const allottedMinutes = resolvePaperAllottedMinutes(paper);

  const paperTitle =
    paper?.meta?.testTitle ||
    paper?.meta?.headerTitle ||
    paper?.title ||
    `DOJO TEST PAPER - ${dayLabel.toUpperCase()}`;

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
        {/* Header */}
        <div className="px-6 py-4 bg-[#0b295c] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-4 h-4 text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold tracking-tight">
                  {paperTitle}
                </h3>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-sky-100">
                  {dayLabel}
                </span>
              </div>
              <p className="text-xs text-blue-100/85 mt-0.5">
                Live Question Paper Preview •{" "}
                <strong className="text-white">{totalQuestions} Questions</strong>{" "}
                ({totalMarks} Marks) •{" "}
                <strong className="text-white">{allottedMinutes} Mins</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowAnswerKey((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                showAnswerKey
                  ? "bg-emerald-500 border-emerald-400 text-white"
                  : "bg-white/10 border-white/20 text-white hover:bg-white/20"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{showAnswerKey ? "Hide Answer Key" : "Show Answer Key"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Questions Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/40">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 shadow-2xs">
            <span className="font-semibold text-slate-900">
              अंक - / {totalMarks}
            </span>
            <span className="font-semibold text-[#0b295c]">
              समय - {allottedMinutes} मिनट
            </span>
            <span className="font-medium text-slate-600">
              उत्तीर्ण - {paper?.meta?.passPercentage || 80}%
            </span>
          </div>

          {numberedSections.length === 0 || totalQuestions === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No questions added to this paper yet.
            </div>
          ) : (
            numberedSections.map((sec) => (
              <div key={sec.id || sec.name} className="space-y-3">
                <div className="border-b border-slate-200 pb-1.5 flex items-baseline justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-[#0b295c] uppercase tracking-wide">
                      {sec.name}
                    </h4>
                    {sec.subtitle && (
                      <p className="text-[11px] text-slate-500">{sec.subtitle}</p>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {sec.questions.length} Questions
                  </span>
                </div>

                {sec.questions.map((q) => {
                  const options = Array.isArray(q.options) ? q.options : [];
                  return (
                    <div
                      key={`live-q-${q.id || q.displayNumber}`}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                          <span className="text-[#0047AB] font-bold mr-1.5">
                            Q{q.displayNumber}.
                          </span>
                          {q.question}
                        </p>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600 shrink-0">
                          {Number(q.marks) || 1} Mark
                        </span>
                      </div>

                      {options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {options.map((opt, idx) => {
                            const optLabel = String(
                              opt.label || String.fromCharCode(65 + idx)
                            ).toUpperCase();
                            const isKeyOption =
                              showAnswerKey &&
                              q.correctOption !== null &&
                              q.correctOption !== undefined &&
                              (String(q.correctOption) === String(opt.id) ||
                                String(q.correctOption) === String(idx) ||
                                String(q.correctOption).toUpperCase() === optLabel);

                            return (
                              <div
                                key={`${q.displayNumber}-opt-${optLabel}`}
                                className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                                  isKeyOption
                                    ? "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold"
                                    : "border-slate-200 bg-slate-50/50 text-slate-700"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-bold shrink-0">
                                    {optLabel}.
                                  </span>
                                  <span className="truncate">{opt.value}</span>
                                </div>
                                {isKeyOption && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Answer Key
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs font-semibold transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Editor</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LivePaperPreviewModal({
  isOpen,
  onClose,
  paper,
  dayLabel = "Day 1",
}) {
  if (!isOpen || !paper) return null;
  return <PreviewBody onClose={onClose} paper={paper} dayLabel={dayLabel} />;
}

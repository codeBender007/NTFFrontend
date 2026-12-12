import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  Send,
  User,
  Award,
  HelpCircle,
  Eye,
  Lock,
} from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import UserApi from "@/features/lms/services/UserApi.js";
import { PASSING_PERCENTAGE_THRESHOLD } from "@/features/lms/utils/traineeAnswerKeyStorage.js";
import {
  EXAM_SUBMISSION_STORAGE_KEY,
  TRAINEE_SUBMISSION_EVENT,
  listAllTraineeSubmissions,
  prepareSubmissionForReview,
  publishTraineeEvaluation,
} from "@/features/lms/utils/traineeExamSubmissionStorage.js";

const DAY_TABS = [
  {
    day: 1,
    label: "Day 1",
    subtitle: "DOJO Induction & General Safety",
    badgeClass: "border-sky-200 bg-sky-50 text-[#0284c7]",
    dotClass: "bg-sky-500",
  },
  {
    day: 2,
    label: "Day 2",
    subtitle: "Technical Process, Quality Standards & PPE",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
    dotClass: "bg-indigo-500",
  },
];

export default function DojoSubmittedPapersPage() {
  const user = getUser();
  const trainerName = String(
    user?.empName || user?.emp_name || user?.name || user?.username || "Dojo Trainer"
  );

  const [liveUsers, setLiveUsers] = useState([]);
  const [submissions, setSubmissions] = useState(() => listAllTraineeSubmissions());
  const [activeDay, setActiveDay] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL"); // ALL | PENDING | EVALUATED
  const [toastMessage, setToastMessage] = useState("");

  // Active review state
  const [reviewingSub, setReviewingSub] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [questionMarks, setQuestionMarks] = useState({});
  const [remarks, setRemarks] = useState("");

  const refreshList = useCallback(
    (usersOverride = null) => {
      const directory = Array.isArray(usersOverride) ? usersOverride : liveUsers;
      setSubmissions(listAllTraineeSubmissions(directory));
    },
    [liveUsers]
  );

  useEffect(() => {
    let cancelled = false;
    UserApi.getAllUsers()
      .then((users) => {
        if (cancelled || !Array.isArray(users)) return;
        setLiveUsers(users);
        setSubmissions(listAllTraineeSubmissions(users));
      })
      .catch(() => {
        // Keep local Dojo Management directory fallback if API unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === EXAM_SUBMISSION_STORAGE_KEY) {
        refreshList();
      }
    };
    window.addEventListener(TRAINEE_SUBMISSION_EVENT, refreshList);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(TRAINEE_SUBMISSION_EVENT, refreshList);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refreshList]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500);
  }, []);

  const handleOpenReview = (sub) => {
    const prepared = prepareSubmissionForReview(sub);
    setReviewingSub(sub);
    setReviewData(prepared);
    setQuestionMarks(prepared.initialMarks);
    setRemarks(sub.remarks || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const liveScoreSummary = useMemo(() => {
    if (!reviewData) {
      return { score: 0, maxScore: 0, percentage: 0, passed: false };
    }
    let maxScore = 0;
    let score = 0;
    reviewData.sections.forEach((sec) => {
      (sec.questions || []).forEach((q) => {
        const qNum = q.number ?? q.questionNumber;
        const options = Array.isArray(q.options) ? q.options : [];
        const expectedRaw =
          reviewData.answerKey[qNum] ??
          reviewData.answerKey[String(qNum)] ??
          q.correctOption ??
          null;
        const isGradable =
          options.length > 0 &&
          expectedRaw !== null &&
          expectedRaw !== undefined &&
          expectedRaw !== "";
        const mark = questionMarks[qNum] ?? questionMarks[String(qNum)] ?? 0;
        if (!isGradable && Number(mark) === 0) return;
        const qMax = Number(q.marks) || 1;
        maxScore += qMax;
        score += Math.max(0, Math.min(qMax, Number(mark) || 0));
      });
    });
    const percentage =
      maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(2)) : 0;
    const passed = maxScore > 0 && percentage >= PASSING_PERCENTAGE_THRESHOLD;
    return { score, maxScore, percentage, passed };
  }, [reviewData, questionMarks]);

  const handlePublishEvaluation = () => {
    if (!reviewingSub) return;
    const updated = publishTraineeEvaluation(reviewingSub, {
      questionMarks,
      remarks,
      evaluatedBy: trainerName,
    });
    refreshList();
    setReviewingSub(null);
    setReviewData(null);
    showToast(
      `Evaluation published for ${updated.traineeName} (Day ${updated.dayNumber}): ${updated.score}/${updated.maxScore} (${updated.percentage}% — ${updated.status}).`
    );
  };

  const submissionsForActiveDay = useMemo(
    () => submissions.filter((sub) => Number(sub.dayNumber) === activeDay),
    [submissions, activeDay]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissionsForActiveDay.filter((sub) => {
      const isEval = Boolean(sub.isEvaluated);
      if (statusFilter === "PENDING" && isEval) return false;
      if (statusFilter === "EVALUATED" && !isEval) return false;
      if (!q) return true;
      return (
        String(sub.traineeName || "").toLowerCase().includes(q) ||
        String(sub.traineeId || "").toLowerCase().includes(q) ||
        String(sub.paperTitle || "").toLowerCase().includes(q) ||
        `day ${sub.dayNumber}`.includes(q)
      );
    });
  }, [submissionsForActiveDay, searchQuery, statusFilter]);

  const evaluatedCount = submissionsForActiveDay.filter((s) => s.isEvaluated).length;
  const pendingCount = submissionsForActiveDay.length - evaluatedCount;

  /* =====================================================
     REVIEW & EVALUATE DETAIL VIEW
  ====================================================== */
  if (reviewingSub && reviewData) {
    const answers = reviewingSub.answers || {};
    const isLockedPreview = Boolean(
      reviewingSub.isEvaluated || reviewingSub.isEvaluationLocked
    );

    return (
      <div className="w-full space-y-4 animate-in fade-in duration-200 pb-8">
        {/* Top Review Bar */}
        <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setReviewingSub(null);
                setReviewData(null);
              }}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="Back to Submitted Papers"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold tracking-tight">
                  {isLockedPreview
                    ? `Evaluation Preview — ${reviewingSub.paperTitle}`
                    : `Review & Evaluate — ${reviewingSub.paperTitle}`}
                </h2>
                {isLockedPreview && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-sky-100">
                    <Lock className="w-3 h-3" />
                    <span>Finalized &amp; Locked</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-sky-100/85">
                Trainee: <strong className="text-white">{reviewingSub.traineeName}</strong> ({reviewingSub.traineeId}) • Day {reviewingSub.dayNumber} • Submitted {new Date(reviewingSub.submittedAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <div className="px-3.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold">
              Score:{" "}
              <strong className="text-white">
                {liveScoreSummary.score} / {liveScoreSummary.maxScore}
              </strong>{" "}
              ({liveScoreSummary.percentage}%)
            </div>
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                liveScoreSummary.passed
                  ? "bg-emerald-500/20 border-emerald-300/40 text-emerald-100"
                  : "bg-rose-500/20 border-rose-300/40 text-rose-100"
              }`}
            >
              {liveScoreSummary.passed ? "PASSED" : "FAILED"}
            </span>
          </div>
        </div>

        {/* Question-by-Question Pre-Checked Breakdown + Manual Override */}
        <div className="space-y-4">
          {reviewData.sections.map((sec) => (
            <div
              key={sec.id || sec.name}
              className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 space-y-4"
            >
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#0b295c] uppercase tracking-wide">
                  {sec.name}
                </h3>
                {sec.subtitle && (
                  <p className="text-xs text-slate-500">{sec.subtitle}</p>
                )}
              </div>

              {(sec.questions || []).map((q) => {
                const qNum = q.number ?? q.questionNumber;
                const options = Array.isArray(q.options) ? q.options : [];
                const qMax = Number(q.marks) || 1;
                const currentMark =
                  questionMarks[qNum] !== undefined
                    ? Number(questionMarks[qNum])
                    : 0;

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
                const isMarkedCorrect = currentMark > 0;

                return (
                  <div
                    key={`rev-q-${qNum}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900">
                          <span className="text-[#0047AB] font-bold mr-1.5">
                            Q{qNum}.
                          </span>
                          {q.question}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          {isMarkedCorrect ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Auto-Check: Correct
                            </span>
                          ) : hasAnswer ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                              <XCircle className="w-3 h-3" />
                              Auto-Check: Incorrect
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                              <HelpCircle className="w-3 h-3" />
                              Not Answered
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Marks Controls (editable only before evaluation is submitted) */}
                      {isLockedPreview ? (
                        <div className="shrink-0">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold border ${
                              currentMark > 0
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                : "bg-rose-50 border-rose-200 text-rose-700"
                            }`}
                          >
                            Marks: {currentMark} / {qMax}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setQuestionMarks((prev) => ({
                                ...prev,
                                [qNum]: qMax,
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                              currentMark > 0
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-white border-slate-200 text-slate-600 hover:border-emerald-400"
                            }`}
                          >
                            Correct ({qMax})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestionMarks((prev) => ({
                                ...prev,
                                [qNum]: 0,
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                              currentMark === 0
                                ? "bg-rose-600 border-rose-600 text-white"
                                : "bg-white border-slate-200 text-slate-600 hover:border-rose-400"
                            }`}
                          >
                            Incorrect (0)
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={qMax}
                            step="1"
                            value={currentMark}
                            onChange={(e) => {
                              const val = Math.max(
                                0,
                                Math.min(qMax, Number(e.target.value) || 0)
                              );
                              setQuestionMarks((prev) => ({
                                ...prev,
                                [qNum]: val,
                              }));
                            }}
                            className="w-14 h-7 rounded-lg border border-slate-200 bg-white px-2 text-center text-xs font-bold text-slate-800 outline-none focus:border-[#0284c7]"
                          />
                        </div>
                      )}
                    </div>

                    {options.length > 0 && (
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
                            "border-slate-200 bg-white text-slate-700";
                          if (isSelectedOpt && isMarkedCorrect) {
                            boxClass =
                              "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold";
                          } else if (isSelectedOpt) {
                            boxClass =
                              "border-rose-400 bg-rose-50 text-rose-900 font-semibold";
                          }

                          return (
                            <div
                              key={`${qNum}-rev-opt-${optLabel}`}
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
                                      isMarkedCorrect
                                        ? "bg-emerald-600 text-white"
                                        : "bg-rose-600 text-white"
                                    }`}
                                  >
                                    Trainee Selected
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Finalize & Publish Card (or Read-Only Summary when locked) */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-5 space-y-4">
          {isLockedPreview ? (
            <div>
              <p className="block text-xs font-bold text-slate-700 mb-1">
                Trainer Remarks
              </p>
              <p className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-700">
                {reviewingSub.remarks || "No remarks added."}
              </p>
            </div>
          ) : (
            <div>
              <label
                htmlFor="trainer-eval-remarks"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Trainer Remarks (Optional)
              </label>
              <textarea
                id="trainer-eval-remarks"
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Add feedback or verification notes for the trainee..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-[#0284c7] focus:bg-white transition"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Award className="w-4 h-4 text-[#0047AB]" />
              <span>
                Final Score:{" "}
                <strong className="text-slate-900">
                  {liveScoreSummary.score} / {liveScoreSummary.maxScore} (
                  {liveScoreSummary.percentage}%)
                </strong>{" "}
                •{" "}
                <strong
                  className={
                    liveScoreSummary.passed ? "text-emerald-700" : "text-rose-600"
                  }
                >
                  {liveScoreSummary.passed ? "PASSED" : "FAILED"}
                </strong>{" "}
                (80% pass rule)
                {isLockedPreview && reviewingSub.evaluatedAt
                  ? ` • Evaluated ${new Date(reviewingSub.evaluatedAt).toLocaleString()}`
                  : ""}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setReviewingSub(null);
                  setReviewData(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition cursor-pointer"
              >
                {isLockedPreview ? "Back to Submitted Papers" : "Cancel"}
              </button>
              {!isLockedPreview && (
                <button
                  type="button"
                  onClick={handlePublishEvaluation}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Evaluation / Publish Result</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* =====================================================
     SUBMITTED PAPERS TABLE VIEW
  ====================================================== */
  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            Submitted Papers
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            Review trainee exam submissions against saved answer keys and publish final results
          </p>
        </div>

        <button
          type="button"
          onClick={refreshList}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {toastMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 3 Day Filter Tabs (Day 1, Day 2, Day 3) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {DAY_TABS.map((tab) => {
          const isActive = activeDay === tab.day;
          const dayItems = submissions.filter(
            (s) => Number(s.dayNumber) === tab.day
          );
          const dayPending = dayItems.filter((s) => !s.isEvaluated).length;

          return (
            <button
              key={tab.day}
              type="button"
              onClick={() => setActiveDay(tab.day)}
              className={`rounded-xl px-4 py-3 text-left transition-all border cursor-pointer flex items-center justify-between gap-2 ${
                isActive
                  ? "bg-[#0b295c] border-[#0b295c] text-white shadow-xs"
                  : "bg-slate-50/60 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isActive ? "bg-sky-300" : tab.dotClass
                    }`}
                  />
                  <span className="text-sm font-bold">{tab.label}</span>
                </div>
                <p
                  className={`text-[11px] mt-0.5 truncate ${
                    isActive ? "text-blue-100/90" : "text-slate-500"
                  }`}
                >
                  {tab.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {dayPending > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive
                        ? "bg-amber-400/25 text-amber-100 border border-amber-300/40"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {dayPending} Pending
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive
                      ? "bg-white/15 text-white"
                      : "bg-white border border-slate-200 text-slate-600"
                  }`}
                >
                  {dayItems.length}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter & Status Bar */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
            {submissionsForActiveDay.length} Day {activeDay} Total
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
            {pendingCount} Pending Review
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
            {evaluatedCount} Evaluated
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trainee name or ID..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs text-slate-800 outline-none focus:border-[#0284c7] focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#0284c7] cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending Review</option>
            <option value="EVALUATED">Evaluated</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-5 py-3">Trainee ID</th>
                <th className="px-5 py-3">Trainee Name</th>
                <th className="px-5 py-3">Paper Title</th>
                <th className="px-5 py-3">Submission Time</th>
                <th className="px-5 py-3">Evaluation Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredSubmissions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-slate-500"
                  >
                    <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">
                      No Day {activeDay} submitted papers found
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      When trainees submit their Day {activeDay} exam on /trainee, they will appear here for review.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((sub) => {
                  const isEval = Boolean(sub.isEvaluated);
                  return (
                    <tr
                      key={sub.submissionId}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                          {sub.traineeId || "—"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-blue-50 text-[#0047AB] border border-blue-100 flex items-center justify-center shrink-0">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <span className="font-bold text-slate-900">
                            {sub.traineeName || "Trainee"}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 font-semibold text-slate-800">
                        {sub.paperTitle}
                      </td>

                      <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                        <div>{new Date(sub.submittedAt).toLocaleString()}</div>
                        <div className="text-[10px] text-slate-400">
                          {sub.submissionType}
                        </div>
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {isEval ? (
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                sub.passed
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                  : "bg-rose-50 border-rose-200 text-rose-700"
                              }`}
                            >
                              {sub.passed ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              <span>
                                Evaluated • {sub.score}/{sub.maxScore} ({sub.percentage}%)
                              </span>
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 border border-amber-200 text-amber-800">
                            <Clock className="w-3 h-3" />
                            <span>Pending Review</span>
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenReview(sub)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-2xs transition cursor-pointer ${
                            isEval
                              ? "border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                              : "bg-[#0b295c] hover:bg-[#123977] text-white"
                          }`}
                        >
                          {isEval ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </>
                          ) : (
                            <>
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>Review &amp; Evaluate</span>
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

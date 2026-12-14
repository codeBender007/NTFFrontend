import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  Unlock,
  Clock,
  Calendar,
  UserCheck,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  FileText,
  PlayCircle,
  Send,
  Timer,
  Award,
  BarChart3,
  Eye,
  Hourglass,
  ClipboardCheck,
  Building2,
  X,
} from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import {
  TRAINEE_RECORDS_UPDATED_EVENT,
  TRAINEE_STORAGE_KEY,
  findStoredTraineeRecord,
  generateEmployeeCodesFromTrainee,
  getDaysSinceJoining,
  resolveTraineeSkillLevel,
} from "@/features/lms/utils/traineeUtils.js";
import {
  PRACTICAL_EVALUATION_EVENT,
  PRACTICAL_EVALUATION_STORAGE_KEY,
  getPracticalEvaluationMap,
  getTraineePracticalEvaluation,
} from "@/features/supervisor/utils/practicalEvaluationStorage.js";
import {
  TRAINEE_PAPER_UNLOCK_EVENT,
  TRAINEE_PAPER_UNLOCK_STORAGE_KEY,
  getTraineeDayUnlockState,
  getTraineePaperUnlockMap,
} from "@/features/lms/utils/traineePaperLockUtils.js";
import { PASSING_PERCENTAGE_THRESHOLD } from "@/features/lms/utils/traineeAnswerKeyStorage.js";
import {
  EXAM_SUBMISSION_STORAGE_KEY,
  TRAINEE_SUBMISSION_EVENT,
  getAllSavedSubmissionsForUser,
  savePendingTraineeSubmission,
} from "@/features/lms/utils/traineeExamSubmissionStorage.js";
import Day1QuestionPaper from "@/features/lms/components/Day1QuestionPaper.jsx";
import Day2QuestionPaper from "@/features/lms/components/Day2QuestionPaper.jsx";
import DynamicDayQuestionPaper from "@/features/lms/components/DynamicDayQuestionPaper.jsx";
import PracticalEvaluation from "@/features/lms/components/PracticeEvaluationSheet.jsx";
import {
  DOJO_DAY_PAPERS_STORAGE_KEY,
  DOJO_DAY_PAPER_EVENT,
  getDayPaperAllottedMinutes,
} from "@/features/dojoTrainer/utils/dojoDayPapersStorage.js";
import SubmittedPaperPreviewModal from "../components/SubmittedPaperPreviewModal.jsx";

const ACTIVE_EXAM_TIMER_STORAGE_KEY = "ntf_trainee_active_exam_timer_v1";

function getActiveTimerKey(traineeId, dayNumber) {
  return `${String(traineeId || "trainee").trim().toLowerCase()}_day${dayNumber}`;
}

function readActiveExamTimer(traineeId, dayNumber) {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_EXAM_TIMER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const entry = parsed?.[getActiveTimerKey(traineeId, dayNumber)];
    if (!entry || !entry.endsAt) return null;
    const remaining = Math.ceil((Number(entry.endsAt) - Date.now()) / 1000);
    return remaining > 0 ? { ...entry, remainingSeconds: remaining } : null;
  } catch {
    return null;
  }
}

function writeActiveExamTimer(traineeId, dayNumber, durationSeconds) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(ACTIVE_EXAM_TIMER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = parsed && typeof parsed === "object" ? { ...parsed } : {};
    next[getActiveTimerKey(traineeId, dayNumber)] = {
      startedAt: Date.now(),
      durationSeconds,
      endsAt: Date.now() + durationSeconds * 1000,
    };
    localStorage.setItem(ACTIVE_EXAM_TIMER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

function clearActiveExamTimer(traineeId, dayNumber) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(ACTIVE_EXAM_TIMER_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      delete parsed[getActiveTimerKey(traineeId, dayNumber)];
      localStorage.setItem(ACTIVE_EXAM_TIMER_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Ignore storage errors
  }
}

const DAY_META = {
  1: {
    dayType: "DAY_1",
    title: "Day 1 Question Paper",
    subtitle: "DOJO Induction & General Safety (Level 0)",
  },
  2: {
    dayType: "DAY_2",
    title: "Day 2 Question Paper",
    subtitle: "Technical Process, Quality Standards & PPE (Level 1)",
  },
  3: {
    dayType: "DAY_3",
    title: "Day 3 Practical Assessment",
    subtitle: "Practical Evaluation Sheet & Training Completion",
  },
};

function calculateTrainingDay(user) {
  const rawJoiningDate =
    user?.dateOfJoining || user?.joiningDate || user?.firstOfDate || "";
  const diffDays = getDaysSinceJoining(rawJoiningDate);

  if (diffDays !== null) {
    if (diffDays <= 0) return 1;
    if (diffDays === 1) return 2;
    return 3;
  }

  const fallback = Number(user?.dayNumber || 1);
  if (fallback === 2) return 2;
  if (fallback >= 3) return 3;
  return 1;
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function TraineeDashboard({ activeView = "exam" }) {
  const navigate = useNavigate();
  const user = getUser();

  const traineeName =
    user?.empName || user?.emp_name || user?.name || user?.username || "Trainee";
  const traineeId = String(user?.traineeId || user?.payCode || user?.id || "—");
  const trainingStatus = user?.trainingStatus || "Under 3 Days Training";
  const rawJoiningDate =
    user?.dateOfJoining || user?.joiningDate || user?.firstOfDate || "";

  const dayNumber = useMemo(() => calculateTrainingDay(user), [user]);
  const dayMeta = DAY_META[dayNumber] || DAY_META[1];

  const [unlockMap, setUnlockMap] = useState(() => getTraineePaperUnlockMap());
  const [submissionsByDay, setSubmissionsByDay] = useState(() =>
    getAllSavedSubmissionsForUser(user)
  );
  const [storedTrainee, setStoredTrainee] = useState(() =>
    findStoredTraineeRecord(user)
  );
  const [practicalEval, setPracticalEval] = useState(() =>
    getTraineePracticalEvaluation(user, getPracticalEvaluationMap())
  );
  const [allottedMinutes, setAllottedMinutes] = useState(() =>
    getDayPaperAllottedMinutes(dayNumber)
  );
  const [examStarted, setExamStarted] = useState(() =>
    Boolean(readActiveExamTimer(traineeId, dayNumber))
  );
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const active = readActiveExamTimer(traineeId, dayNumber);
    return active ? active.remainingSeconds : getDayPaperAllottedMinutes(dayNumber) * 60;
  });
  const [previewModal, setPreviewModal] = useState({
    isOpen: false,
    submission: null,
    dayNumber: 1,
  });
  const [practicalPreviewOpen, setPracticalPreviewOpen] = useState(false);

  const savedSubmission = submissionsByDay[dayNumber] || null;

  const submitPaperRef = useRef(null);
  const autoSubmitTriggeredRef = useRef(false);
  const lastSubmissionModeRef = useRef("Manual");

  // Sync paper unlock state & evaluated submissions across tabs & same-tab events
  useEffect(() => {
    const syncUnlocks = () => setUnlockMap(getTraineePaperUnlockMap());
    const syncSubmissions = () =>
      setSubmissionsByDay(getAllSavedSubmissionsForUser(getUser()));
    const syncTraineeRecord = () =>
      setStoredTrainee(findStoredTraineeRecord(getUser()));
    const syncPracticalEval = () =>
      setPracticalEval(
        getTraineePracticalEvaluation(getUser(), getPracticalEvaluationMap())
      );
    const syncAllottedTime = () => {
      const nextMinutes = getDayPaperAllottedMinutes(dayNumber);
      setAllottedMinutes(nextMinutes);
      setSecondsLeft((prev) => {
        const active = readActiveExamTimer(traineeId, dayNumber);
        if (active) return active.remainingSeconds;
        return examStarted ? prev : nextMinutes * 60;
      });
    };
    const handleStorage = (e) => {
      if (e.key === TRAINEE_PAPER_UNLOCK_STORAGE_KEY) {
        syncUnlocks();
      }
      if (e.key === EXAM_SUBMISSION_STORAGE_KEY) {
        syncSubmissions();
      }
      if (e.key === TRAINEE_STORAGE_KEY) {
        syncTraineeRecord();
      }
      if (e.key === PRACTICAL_EVALUATION_STORAGE_KEY) {
        syncPracticalEval();
      }
      if (e.key === DOJO_DAY_PAPERS_STORAGE_KEY) {
        syncAllottedTime();
      }
    };
    const syncAll = () => {
      syncUnlocks();
      syncSubmissions();
      syncTraineeRecord();
      syncPracticalEval();
      syncAllottedTime();
    };
    window.addEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncUnlocks);
    window.addEventListener(TRAINEE_SUBMISSION_EVENT, syncSubmissions);
    window.addEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineeRecord);
    window.addEventListener(PRACTICAL_EVALUATION_EVENT, syncPracticalEval);
    window.addEventListener(DOJO_DAY_PAPER_EVENT, syncAllottedTime);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", syncAll);
    return () => {
      window.removeEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncUnlocks);
      window.removeEventListener(TRAINEE_SUBMISSION_EVENT, syncSubmissions);
      window.removeEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineeRecord);
      window.removeEventListener(PRACTICAL_EVALUATION_EVENT, syncPracticalEval);
      window.removeEventListener(DOJO_DAY_PAPER_EVENT, syncAllottedTime);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", syncAll);
    };
  }, [dayNumber, traineeId, examStarted]);

  const unlockState = getTraineeDayUnlockState(user, dayNumber, unlockMap);
  const isUnlocked = Boolean(unlockState.unlocked);

  const isDay3TrainingCompleted = Boolean(
    storedTrainee?.trainingStatus === "Completed" ||
      storedTrainee?.trainingStage === "Completed" ||
      storedTrainee?.isCompleted ||
      storedTrainee?.isDepartmentAssigned ||
      user?.trainingStatus === "Completed"
  );

  const displayTrainingStatus = isDay3TrainingCompleted
    ? storedTrainee?.isDepartmentAssigned && storedTrainee?.department
      ? `Training Completed • ${storedTrainee.department}`
      : "Training Completed"
    : trainingStatus;

  const displaySkillLevel = resolveTraineeSkillLevel(
    storedTrainee || user || {},
    isDay3TrainingCompleted
  );

  const promotedEmployeeDetails = useMemo(() => {
    if (!storedTrainee?.isDepartmentAssigned) return null;
    const generated = generateEmployeeCodesFromTrainee(storedTrainee);
    return {
      department: storedTrainee.department || "Assigned",
      payCode: storedTrainee.payCode || generated.payCode || "—",
      cardNo:
        storedTrainee.cardNo ||
        storedTrainee.cardNumber ||
        generated.cardNo ||
        "—",
    };
  }, [storedTrainee]);

  const practicalEvalSummary = useMemo(() => {
    if (!practicalEval) return null;
    const rows = Array.isArray(practicalEval.rows) ? practicalEval.rows : [];
    const filledRows = rows.filter(
      (r) => r?.status === "OK" || r?.status === "NG"
    );
    const okCount = filledRows.filter((r) => r.status === "OK").length;
    const ngCount = filledRows.filter((r) => r.status === "NG").length;
    return {
      partName: practicalEval.details?.partName || "—",
      processName: practicalEval.details?.processName || "—",
      date: practicalEval.details?.date || "—",
      submittedBy: practicalEval.submittedBy || "Dojo Trainer",
      submittedAt: practicalEval.submittedAt || practicalEval.updatedAt || "",
      totalChecked: filledRows.length,
      okCount,
      ngCount,
    };
  }, [practicalEval]);

  // 30-minute countdown timer when exam is active
  useEffect(() => {
    if (activeView !== "exam" || !examStarted || savedSubmission || !isUnlocked) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          if (!autoSubmitTriggeredRef.current) {
            autoSubmitTriggeredRef.current = true;
            lastSubmissionModeRef.current = "Auto-Submitted (Time Expired)";
            Promise.resolve().then(() => {
              submitPaperRef.current?.();
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [activeView, examStarted, savedSubmission, isUnlocked]);

  const handleStartExam = () => {
    autoSubmitTriggeredRef.current = false;
    lastSubmissionModeRef.current = "Manual";
    const latestMinutes = getDayPaperAllottedMinutes(dayNumber);
    const totalSeconds = latestMinutes * 60;
    setAllottedMinutes(latestMinutes);
    writeActiveExamTimer(traineeId, dayNumber, totalSeconds);
    setSecondsLeft(totalSeconds);
    setExamStarted(true);
  };

  const handleManualTopSubmit = () => {
    lastSubmissionModeRef.current = "Manual";
    submitPaperRef.current?.();
  };

  const handleExamSubmitSuccess = useCallback(
    (answers = {}, details = {}) => {
      const record = savePendingTraineeSubmission(user, dayNumber, {
        paperTitle: dayMeta.title,
        submissionType: lastSubmissionModeRef.current || "Manual",
        answers,
        sections: Array.isArray(details?.paper?.sections)
          ? details.paper.sections
          : null,
        participantInfo: details?.participantInfo || null,
      });

      clearActiveExamTimer(traineeId, dayNumber);
      setSubmissionsByDay((prev) => ({
        ...prev,
        [dayNumber]: record,
      }));
      setExamStarted(false);
    },
    [user, traineeId, dayNumber, dayMeta.title]
  );

  const initialInfo = useMemo(
    () => ({
      participantName: traineeName,
      empCode: traineeId,
      joiningDate: rawJoiningDate,
    }),
    [traineeName, traineeId, rawJoiningDate]
  );

  const isWarningTime = secondsLeft <= 300 && secondsLeft > 60;
  const isCriticalTime = secondsLeft <= 60;

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-200 pb-8">
      {/* Unified Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg sm:text-xl font-bold font-serif tracking-tight text-white">
              {activeView === "results" ? "My Exam Results" : dayMeta.title}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/35 text-[11px] font-semibold text-amber-100">
              <Clock className="w-3 h-3 shrink-0" />
              <span>{displayTrainingStatus}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                isDay3TrainingCompleted
                  ? "bg-emerald-400/20 border-emerald-300/40 text-emerald-100"
                  : "bg-white/10 border-white/25 text-sky-100"
              }`}
            >
              <Award className="w-3 h-3 shrink-0" />
              <span>Skill: {displaySkillLevel}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-blue-100/90 mt-1">
            {activeView === "results"
              ? `Day 1 – Day 3 Evaluation Summary • Minimum ${PASSING_PERCENTAGE_THRESHOLD}% required to pass`
              : `${dayMeta.subtitle} • Day ${dayNumber} of 3`}
            {rawJoiningDate ? (
              <span className="inline-flex items-center gap-1 ml-2 text-blue-200">
                <Calendar className="w-3.5 h-3.5 inline" />
                <span>DOJ: {rawJoiningDate}</span>
              </span>
            ) : null}
          </p>
        </div>

        <div className="inline-flex items-center space-x-2.5 bg-white/10 border border-white/15 rounded-lg px-3.5 py-2 self-start sm:self-auto">
          <UserCheck className="w-4 h-4 text-sky-300 shrink-0" />
          <div className="text-xs leading-tight">
            <div className="font-semibold text-white">
              {traineeName} ({traineeId})
            </div>
            <div className="text-[11px] text-blue-200">
              {displayTrainingStatus} • {displaySkillLevel}
            </div>
          </div>
        </div>
      </div>

      {/* Quick View Switcher (Exam / Results) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate("/trainee")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeView === "exam"
              ? "bg-[#0b295c] text-white shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Day {dayNumber} Exam</span>
        </button>

        <button
          type="button"
          onClick={() => navigate("/trainee/results")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeView === "results"
              ? "bg-[#0b295c] text-white shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Results (Day 1 – 3)</span>
        </button>
      </div>

      {/* =====================================================
          VIEW A: DEDICATED RESULTS PAGE (Day 1, Day 2, Day 3)
      ====================================================== */}
      {activeView === "results" ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span>
              Passing Criteria: Minimum{" "}
              <strong className="text-[#0b295c]">{PASSING_PERCENTAGE_THRESHOLD}%</strong> score required once evaluated by your Dojo Trainer.
            </span>
            <span className="font-semibold text-slate-600">
              Current Stage: Day {dayNumber} of 3
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((d) => {
              const meta = DAY_META[d];
              const sub = submissionsByDay[d];
              const isDay3CompletedCard = d === 3 && isDay3TrainingCompleted;
              const isDay3PracticalSubmittedCard =
                d === 3 && !isDay3CompletedCard && Boolean(practicalEvalSummary);
              const isEvaluated = Boolean(sub?.isEvaluated);
              const isPendingReview = Boolean(
                sub && !isEvaluated && !isDay3CompletedCard && !isDay3PracticalSubmittedCard
              );
              const isPassed = (isEvaluated && sub?.passed === true) || isDay3CompletedCard;
              const isFailed = !isDay3CompletedCard && isEvaluated && sub?.passed === false;

              return (
                <div
                  key={`res-day-${d}`}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-[#0047AB]">
                        Day {d} Assessment
                      </span>
                      {isDay3CompletedCard ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          PASSED • Training Completed
                        </span>
                      ) : isDay3PracticalSubmittedCard ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0284c7]">
                          <ClipboardCheck className="w-3 h-3" />
                          Practical Submitted
                        </span>
                      ) : isPassed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          PASSED
                        </span>
                      ) : isFailed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                          <XCircle className="w-3 h-3" />
                          FAILED
                        </span>
                      ) : isPendingReview ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                          <Hourglass className="w-3 h-3" />
                          Pending Trainer Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-500">
                          <Clock className="w-3 h-3" />
                          Not Attempted
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900">
                      {meta.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {meta.subtitle}
                    </p>
                  </div>

                  {isDay3CompletedCard && !isEvaluated ? (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3.5 text-xs text-emerald-900">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Day 3 Passed — Training Completed</span>
                        </p>
                        <p className="text-emerald-800/90 mt-1 leading-relaxed">
                          Training Status: <strong>Training Completed</strong> • Skill Level: <strong>{displaySkillLevel}</strong>
                        </p>
                        {promotedEmployeeDetails && (
                          <div className="mt-2.5 rounded-lg bg-white border border-emerald-200 p-2.5 text-[11px] text-slate-700 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                                <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                                Department
                              </span>
                              <span className="font-bold text-slate-900">
                                {promotedEmployeeDetails.department}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Pay Code</span>
                              <span className="font-mono font-bold text-slate-900">
                                {promotedEmployeeDetails.payCode}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Card Number</span>
                              <span className="font-mono font-bold text-slate-900">
                                {promotedEmployeeDetails.cardNo}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {practicalEvalSummary && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-600 space-y-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Day 3 Practical Evaluation Summary
                          </p>
                          <div className="flex items-center justify-between">
                            <span>Part / Process</span>
                            <span className="font-semibold text-slate-800">
                              {practicalEvalSummary.partName} • {practicalEvalSummary.processName}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Checks (OK / NG)</span>
                            <span className="font-semibold text-emerald-700">
                              {practicalEvalSummary.okCount} OK / {practicalEvalSummary.ngCount} NG
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Evaluated By</span>
                            <span className="font-semibold text-slate-800">
                              {practicalEvalSummary.submittedBy}
                            </span>
                          </div>
                        </div>
                      )}

                      {practicalEval && (
                        <button
                          type="button"
                          onClick={() => setPracticalPreviewOpen(true)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#0b295c] hover:text-white hover:border-[#0b295c] text-xs font-semibold text-slate-700 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview Practical Sheet</span>
                        </button>
                      )}
                    </div>
                  ) : isDay3PracticalSubmittedCard ? (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="rounded-xl bg-sky-50/80 border border-sky-200 p-3.5 text-xs text-slate-800">
                        <p className="font-bold text-[#0b295c] flex items-center gap-1.5">
                          <ClipboardCheck className="w-4 h-4 text-[#0284c7] shrink-0" />
                          <span>Practical Evaluation Submitted</span>
                        </p>
                        <p className="text-slate-600 mt-1 leading-relaxed">
                          Training Status: <strong>In Progress</strong> • Skill Level: <strong>{displaySkillLevel}</strong>
                        </p>
                      </div>

                      {practicalEvalSummary && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-600 space-y-1">
                          <div className="flex items-center justify-between">
                            <span>Part / Process</span>
                            <span className="font-semibold text-slate-800">
                              {practicalEvalSummary.partName} • {practicalEvalSummary.processName}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Checks (OK / NG)</span>
                            <span className="font-semibold text-emerald-700">
                              {practicalEvalSummary.okCount} OK / {practicalEvalSummary.ngCount} NG
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Evaluated By</span>
                            <span className="font-semibold text-slate-800">
                              {practicalEvalSummary.submittedBy}
                            </span>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setPracticalPreviewOpen(true)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#0b295c] hover:text-white hover:border-[#0b295c] text-xs font-semibold text-slate-700 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview Practical Sheet</span>
                      </button>
                    </div>
                  ) : isEvaluated ? (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                          <p className="text-[11px] font-semibold text-slate-500">Score</p>
                          <p className="text-lg font-bold text-slate-900 mt-0.5">
                            {sub.score ?? sub.correctCount ?? 0} / {sub.maxScore ?? sub.totalQuestions ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                          <p className="text-[11px] font-semibold text-slate-500">
                            Percentage (80% Pass)
                          </p>
                          <p
                            className={`text-lg font-bold mt-0.5 ${
                              isPassed ? "text-emerald-700" : "text-rose-600"
                            }`}
                          >
                            {sub.percentage ?? 0}%
                          </p>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <div className="flex items-center justify-between">
                          <span>Correct Answers</span>
                          <strong className="text-emerald-700">
                            {sub.correctCount ?? sub.score ?? 0}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Wrong / Unanswered</span>
                          <strong className="text-rose-600">
                            {sub.wrongOrUnansweredCount ?? 0}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Evaluated By</span>
                          <span className="font-semibold text-slate-800">
                            {sub.evaluatedBy || "Dojo Trainer"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Submitted At</span>
                          <span className="font-medium text-slate-700">
                            {new Date(sub.submittedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {sub.remarks && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-700">Trainer Remarks: </span>
                          {sub.remarks}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            isOpen: true,
                            submission: sub,
                            dayNumber: d,
                          })
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#0b295c] hover:text-white hover:border-[#0b295c] text-xs font-semibold text-slate-700 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview Paper</span>
                      </button>
                    </div>
                  ) : isPendingReview ? (
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5 text-xs text-amber-900">
                        <p className="font-bold">Submitted / Under Evaluation</p>
                        <p className="text-amber-800/90 mt-1 leading-relaxed">
                          Your exam has been submitted and is pending review by your Dojo Trainer. Final score and paper review will appear here once published.
                        </p>
                      </div>
                      <div className="text-xs text-slate-600 space-y-1">
                        <div className="flex items-center justify-between">
                          <span>Submission Mode</span>
                          <span className="font-semibold text-slate-800">
                            {sub.submissionType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Submitted At</span>
                          <span className="font-medium text-slate-700">
                            {new Date(sub.submittedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 border-t border-slate-100 text-center py-4">
                      <p className="text-xs text-slate-500">
                        {d === 3
                          ? "Day 3 is evaluated via the Practical Evaluation Sheet by your Dojo Trainer (no written exam)."
                          : d === dayNumber
                            ? "This is your active training day. Complete the exam from the Exam tab."
                            : d < dayNumber
                              ? "No submission recorded for this day."
                              : `Unlocks on Day ${d} of training.`}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : savedSubmission && !savedSubmission.isEvaluated ? (
        /* =====================================================
           VIEW B0: SUBMITTED — PENDING TRAINER REVIEW
        ====================================================== */
        <div className="bg-white rounded-2xl border border-amber-200/90 shadow-xs p-8 sm:p-10 max-w-2xl mx-auto text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <Hourglass className="w-8 h-8" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 mb-3">
            <Clock className="w-3.5 h-3.5" />
            <span>Submitted / Under Evaluation (Pending Trainer Review)</span>
          </span>
          <h3 className="text-xl font-bold text-slate-900">
            {dayMeta.title} Submitted
          </h3>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            Thank you, <span className="font-semibold text-slate-800">{traineeName}</span>. Your answers have been recorded and sent to the Dojo Trainer for verification. Your final score and Pass/Fail result will be released once the trainer publishes the evaluation.
          </p>

          <div className="mt-5 text-xs text-slate-500">
            Submission Mode:{" "}
            <strong className="text-slate-700">{savedSubmission.submissionType}</strong> •{" "}
            {new Date(savedSubmission.submittedAt).toLocaleString()}
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => navigate("/trainee/results")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View Results Status</span>
            </button>
          </div>
        </div>
      ) : savedSubmission && savedSubmission.isEvaluated ? (
        /* =====================================================
           VIEW B1: EVALUATED & PUBLISHED RESULT SUMMARY
        ====================================================== */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-8 sm:p-10 max-w-2xl mx-auto text-center">
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto mb-4 ${
              savedSubmission.passed
                ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                : "bg-rose-50 border-rose-200 text-rose-600"
            }`}
          >
            {savedSubmission.passed ? (
              <CheckCircle2 className="w-8 h-8" />
            ) : (
              <XCircle className="w-8 h-8" />
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border text-xs font-bold mb-3 ${
              savedSubmission.passed
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>
              {savedSubmission.status || (savedSubmission.passed ? "PASSED" : "FAILED")} (
              {savedSubmission.percentage ?? 0}%)
            </span>
          </span>

          <h3 className="text-xl font-bold text-slate-900">
            {dayMeta.title} Evaluated
          </h3>
          <p className="text-sm text-slate-600 mt-1.5">
            {savedSubmission.passed
              ? `Congratulations, ${traineeName}! You met the ${PASSING_PERCENTAGE_THRESHOLD}% passing requirement.`
              : `You scored ${savedSubmission.percentage ?? 0}%, which is below the ${PASSING_PERCENTAGE_THRESHOLD}% minimum passing requirement.`}
          </p>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Score</p>
              <p className="text-base font-bold text-slate-900 mt-1">
                {savedSubmission.score ?? savedSubmission.correctCount ?? 0} /{" "}
                {savedSubmission.maxScore ?? savedSubmission.totalQuestions ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Percentage</p>
              <p
                className={`text-base font-bold mt-1 ${
                  savedSubmission.passed ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {savedSubmission.percentage ?? 0}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Correct</p>
              <p className="text-base font-bold text-emerald-700 mt-1">
                {savedSubmission.correctCount ?? savedSubmission.score ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Wrong / Blank</p>
              <p className="text-base font-bold text-rose-600 mt-1">
                {savedSubmission.wrongOrUnansweredCount ?? 0}
              </p>
            </div>
          </div>

          <div className="mt-5 text-xs text-slate-500">
            Evaluated by{" "}
            <strong className="text-slate-700">
              {savedSubmission.evaluatedBy || "Dojo Trainer"}
            </strong>{" "}
            • {new Date(savedSubmission.evaluatedAt || savedSubmission.submittedAt).toLocaleString()}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                setPreviewModal({
                  isOpen: true,
                  submission: savedSubmission,
                  dayNumber,
                })
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Preview Paper</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/trainee/results")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View All Results (Day 1 – 3)</span>
            </button>
          </div>
        </div>
      ) : dayNumber === 3 && isDay3TrainingCompleted ? (
        /* =====================================================
           VIEW B1B: DAY 3 TRAINING COMPLETED SUMMARY
        ====================================================== */
        <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs p-8 sm:p-10 max-w-2xl mx-auto text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 mb-3">
            <Award className="w-3.5 h-3.5" />
            <span>PASSED • Training Completed • {displaySkillLevel}</span>
          </span>

          <h3 className="text-xl font-bold text-slate-900">
            Day 3 Practical Assessment &amp; Training Completed
          </h3>
          <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto leading-relaxed">
            Congratulations, <span className="font-semibold text-slate-800">{traineeName}</span>! Your Dojo Trainer has verified your Day 3 Practical Evaluation and marked your 3-day DOJO training as completed.
          </p>

          {promotedEmployeeDetails && (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0b295c]">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#0284c7]" />
                <span>Department: {promotedEmployeeDetails.department}</span>
              </span>
              <span className="text-sky-300">•</span>
              <span>
                Pay Code:{" "}
                <strong className="font-mono">{promotedEmployeeDetails.payCode}</strong>
              </span>
              <span className="text-sky-300">•</span>
              <span>
                Card No:{" "}
                <strong className="font-mono">{promotedEmployeeDetails.cardNo}</strong>
              </span>
            </div>
          )}

          {practicalEvalSummary && (
            <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-left space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <ClipboardCheck className="w-4 h-4 text-[#0284c7]" />
                <span>Day 3 Practical Evaluation Summary</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Part Name</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.partName}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Process</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.processName}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Checks (OK / NG)</p>
                  <p className="text-xs font-bold text-emerald-700 mt-0.5">
                    {practicalEvalSummary.okCount} OK / {practicalEvalSummary.ngCount} NG
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Evaluated By</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.submittedBy}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {practicalEval && (
              <button
                type="button"
                onClick={() => setPracticalPreviewOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Preview Practical Sheet</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate("/trainee/results")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View All Results (Day 1 – 3)</span>
            </button>
          </div>
        </div>
      ) : dayNumber === 3 ? (
        /* =====================================================
           VIEW B1C: DAY 3 PRACTICAL EVALUATION (IN PROGRESS)
        ====================================================== */
        <div className="bg-white rounded-2xl border border-amber-200/90 shadow-xs p-8 sm:p-10 max-w-2xl mx-auto text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <ClipboardCheck className="w-8 h-8" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 mb-3">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {practicalEvalSummary
                ? "Practical Evaluation Submitted • Awaiting Completion"
                : "Day 3 Practical Assessment • No Written Exam"}
            </span>
          </span>

          <h3 className="text-xl font-bold text-slate-900">
            Day 3 Practical Evaluation
          </h3>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            Day 3 consists strictly of an on-line{" "}
            <span className="font-semibold text-slate-800">Practical Evaluation Sheet</span>{" "}
            completed by your Dojo Trainer. Once your trainer marks your training as completed, your final Day 3 Passed status and{" "}
            <span className="font-semibold text-slate-800">Level 1</span> upgrade will appear here.
          </p>

          {practicalEvalSummary && (
            <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-left space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <ClipboardCheck className="w-4 h-4 text-[#0284c7]" />
                <span>Recorded Practical Evaluation</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Part Name</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.partName}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Process</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.processName}
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Checks (OK / NG)</p>
                  <p className="text-xs font-bold text-emerald-700 mt-0.5">
                    {practicalEvalSummary.okCount} OK / {practicalEvalSummary.ngCount} NG
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500">Evaluated By</p>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    {practicalEvalSummary.submittedBy}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {practicalEval && (
              <button
                type="button"
                onClick={() => setPracticalPreviewOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold shadow-2xs transition cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Preview Practical Sheet</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate("/trainee/results")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>View Results (Day 1 – 3)</span>
            </button>
          </div>
        </div>
      ) : !isUnlocked ? (
        /* =====================================================
           VIEW B2: LOCKED STATE
        ====================================================== */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-8 sm:p-12 text-center max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900">
            {dayMeta.title} is Currently Locked
          </h3>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            Based on your Date of Joining{rawJoiningDate ? ` (${rawJoiningDate})` : ""}, you are currently on{" "}
            <span className="font-semibold text-slate-800">Day {dayNumber}</span> of your 3-day Dojo training.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              Please ask your Dojo Trainer / Admin to unlock Day {dayNumber} from the Dojo Management page.
            </span>
          </div>
        </div>
      ) : !examStarted ? (
        /* =====================================================
           VIEW B3: UNLOCKED READY STATE — "START EXAM"
        ====================================================== */
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-8 sm:p-10 text-center max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <Unlock className="w-8 h-8" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 mb-3">
            <Unlock className="w-3.5 h-3.5" />
            <span>
              Day {dayNumber} Unlocked
              {unlockState.unlockedBy ? ` by ${unlockState.unlockedBy}` : ""}
            </span>
          </span>
          <h3 className="text-xl font-bold text-slate-900">
            {dayMeta.title} is Ready
          </h3>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            You have <span className="font-semibold text-slate-800">{allottedMinutes} minutes</span> to complete this exam. Minimum{" "}
            <span className="font-semibold text-slate-800">{PASSING_PERCENTAGE_THRESHOLD}%</span> is required to pass once reviewed by your Dojo Trainer.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
              <Timer className="w-4 h-4 text-[#0047AB]" />
              <span>Duration: <strong>{formatCountdown(allottedMinutes * 60)} Minutes</strong></span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
              <Award className="w-4 h-4 text-[#0047AB]" />
              <span>Pass Score: <strong>{PASSING_PERCENTAGE_THRESHOLD}%</strong></span>
            </div>
          </div>

          <div className="mt-7">
            <button
              type="button"
              onClick={handleStartExam}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-sm font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.99]"
            >
              <PlayCircle className="w-5 h-5" />
              <span>Start Exam</span>
            </button>
          </div>
        </div>
      ) : (
        /* =====================================================
           VIEW B4: ACTIVE TIMED EXAM VIEW
        ====================================================== */
        <div className="space-y-4">
          {/* Prominent 30-Minute Countdown Timer & Submit Bar */}
          <div className="sticky top-16 z-20 bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border font-mono text-base font-bold ${
                  isCriticalTime
                    ? "bg-rose-50 border-rose-300 text-rose-700 animate-pulse"
                    : isWarningTime
                      ? "bg-amber-50 border-amber-300 text-amber-800"
                      : "bg-blue-50 border-blue-200 text-[#0b295c]"
                }`}
              >
                <Timer className="w-4 h-4 shrink-0" />
                <span>{formatCountdown(secondsLeft)}</span>
              </div>
              <div className="text-xs">
                <p className="font-bold text-slate-800">{dayMeta.title}</p>
                <p className="text-slate-500">
                  {isCriticalTime
                    ? "Less than 1 minute remaining — auto-submits at 00:00"
                    : "Exam in progress • Auto-submits at 00:00"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleManualTopSubmit}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Submit Exam</span>
            </button>
          </div>

          {/* Question Paper for the Calculated Day */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-2 sm:p-4 overflow-x-auto">
            {dayNumber === 1 && (
              <Day1QuestionPaper
                initialInfo={initialInfo}
                submitLabel="Submit Exam"
                submitRef={submitPaperRef}
                validateHeaderBeforeSubmit={true}
                onSubmitSuccess={handleExamSubmitSuccess}
              />
            )}
            {dayNumber === 2 && (
              <Day2QuestionPaper
                initialInfo={initialInfo}
                submitLabel="Submit Exam"
                submitRef={submitPaperRef}
                validateHeaderBeforeSubmit={true}
                onSubmitSuccess={handleExamSubmitSuccess}
              />
            )}
            {dayNumber === 3 && (
              <DynamicDayQuestionPaper
                dayType="DAY_3"
                initialInfo={initialInfo}
                submitLabel="Submit Exam"
                submitRef={submitPaperRef}
                validateHeaderBeforeSubmit={true}
                onSubmitSuccess={handleExamSubmitSuccess}
              />
            )}
          </div>
        </div>
      )}

      {/* Read-Only Submitted Paper Review Modal (available after Trainer evaluates) */}
      <SubmittedPaperPreviewModal
        isOpen={previewModal.isOpen}
        onClose={() =>
          setPreviewModal({ isOpen: false, submission: null, dayNumber: 1 })
        }
        submission={previewModal.submission}
        dayNumber={previewModal.dayNumber}
      />

      {/* Read-Only Day 3 Practical Evaluation Sheet Preview Modal */}
      {practicalPreviewOpen && practicalEval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setPracticalPreviewOpen(false)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Day 3 Practical Evaluation Sheet (Read-Only Preview)
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  {traineeName}{" "}
                  <span className="text-xs font-medium text-slate-500">
                    ({traineeId})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPracticalPreviewOpen(false)}
                aria-label="Close Practical Evaluation Preview"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6">
              <PracticalEvaluation
                initialDetails={practicalEval.details || null}
                initialRows={practicalEval.rows || null}
                submittedMeta={practicalEval}
                readOnly
                onCancel={() => setPracticalPreviewOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

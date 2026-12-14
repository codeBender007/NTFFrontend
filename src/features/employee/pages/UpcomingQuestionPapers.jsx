import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  ArrowRight,
  ClipboardList,
} from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import DynamicDayQuestionPaper from "@/features/lms/components/DynamicDayQuestionPaper.jsx";
import QuestionPaperApi, {
  getApiErrorMessage,
  mapApiResponseToPaper,
  mapApiSubmissionToModel,
  mapOperatorUpcomingToPaper,
} from "@/features/lms/services/QuestionPaperApi.js";
import {
  formatDisplayDate,
  getEmployeeStorageKey,
  doesSubmissionBelongToEmployee,
} from "../utils/questionPaperStorage.js";
import {
  SUPERVISOR_ASSIGNMENTS_STORAGE_KEY,
  SUPERVISOR_SYNC_EVENT,
  getLocalAssignedPapersForEmployee,
  markLocalAssignmentSubmitted,
} from "@/features/supervisor/utils/supervisorSyncStorage.js";

export default function UpcomingQuestionPapers() {
  const navigate = useNavigate();
  const user = getUser();
  const userKey = getEmployeeStorageKey(user);
  const displayName = user?.empName || user?.name || user?.username || "Employee";
  const displayPayCode = user?.payCode ? `(${user.payCode})` : "";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [submittedPaperIds, setSubmittedPaperIds] = useState(() => new Set());
  const [assignedPapers, setAssignedPapers] = useState([]);

  const [selectedPaper, setSelectedPaper] = useState(null);
  const [activePaperDetail, setActivePaperDetail] = useState(null);
  const [loadingPaperDetail, setLoadingPaperDetail] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successInfo, setSuccessInfo] = useState({
    title: "",
    message: "",
    submission: null,
  });

  const loadData = useCallback(async () => {
    const currentUser = getUser();
    setLoading(true);
    setLoadError(null);
    try {
      const numericUserId =
        currentUser?.id != null && !Number.isNaN(Number(currentUser.id))
          ? Number(currentUser.id)
          : undefined;
      const operatorParams =
        numericUserId !== undefined ? { operator_id: numericUserId } : {};

      const [upcomingResult, pastResult] = await Promise.allSettled([
        numericUserId !== undefined
          ? QuestionPaperApi.getOperatorUpcomingPapers(operatorParams)
          : Promise.resolve({ data: [] }),
        numericUserId !== undefined
          ? QuestionPaperApi.getOperatorPastPapers(operatorParams)
          : Promise.resolve({ data: [] }),
      ]);

      const upcomingRes =
        upcomingResult.status === "fulfilled" ? upcomingResult.value : null;
      const pastRes =
        pastResult.status === "fulfilled" ? pastResult.value : null;

      const rawSubs = Array.isArray(pastRes?.data) ? pastRes.data : [];
      const employeeSubs = rawSubs
        .map(mapApiSubmissionToModel)
        .filter((s) => s && doesSubmissionBelongToEmployee(s, currentUser));

      const nextSubmittedIds = new Set();
      employeeSubs.forEach((sub) => {
        if (sub.questionPaperId != null) {
          nextSubmittedIds.add(String(sub.questionPaperId));
        }
      });
      setSubmittedPaperIds(nextSubmittedIds);

      const rawUpcoming = Array.isArray(upcomingRes?.data)
        ? upcomingRes.data
        : [];
      const mappedUpcoming = rawUpcoming
        .map(mapOperatorUpcomingToPaper)
        .filter(Boolean);

      const localAssigned = getLocalAssignedPapersForEmployee(currentUser);
      const seenPaperIds = new Set(
        mappedUpcoming.map((item) => String(item.paperId))
      );
      const mergedUpcoming = [...mappedUpcoming];
      localAssigned.forEach((la) => {
        const pid = String(la.paperId);
        if (pid && !seenPaperIds.has(pid)) {
          seenPaperIds.add(pid);
          mergedUpcoming.push(la);
        }
      });

      const pendingAssigned = mergedUpcoming.filter((item) => {
        const pid = String(item.paperId);
        return !nextSubmittedIds.has(pid);
      });
      setAssignedPapers(pendingAssigned);
    } catch (err) {
      setLoadError(
        getApiErrorMessage(
          err,
          "Failed to load assigned question papers from server."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadData();
      }
    });
    return () => {
      active = false;
    };
  }, [loadData, userKey]);

  useEffect(() => {
    const handleSync = () => loadData();
    const handleStorage = (e) => {
      if (!e.key || e.key === SUPERVISOR_ASSIGNMENTS_STORAGE_KEY) {
        loadData();
      }
    };
    window.addEventListener(SUPERVISOR_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(SUPERVISOR_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadData]);

  const handleAttemptAssignedPaper = async (assignedItem) => {
    setSelectedPaper("assigned");
    setSubmitError(null);
    setLoadingPaperDetail(true);

    try {
      const res = await QuestionPaperApi.getQuestionPaperById(assignedItem.paperId);
      const mapped = mapApiResponseToPaper(res.data);
      setActivePaperDetail(mapped);
    } catch (err) {
      setSubmitError(
        getApiErrorMessage(err, "Failed to load the assigned question paper.")
      );
      setActivePaperDetail(null);
    } finally {
      setLoadingPaperDetail(false);
    }
  };

  const handleSubmitAssignedPaper = async (answers, details = {}) => {
    if (submitting) return;
    const targetPaper = details.paper || activePaperDetail;
    if (!targetPaper?.id) {
      setSubmitError("Invalid question paper. Please go back and try again.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const numericUserId =
        user?.id != null && !Number.isNaN(Number(user.id))
          ? Number(user.id)
          : null;

      const scoreSummary = details.scoreSummary || {};
      const payload = {
        question_paper_id: targetPaper.id,
        user_id: numericUserId,
        day_type: targetPaper.raw?.day_type || targetPaper.dayType || "L0",
        answers: answers || {},
        participant_info: details.participantInfo || {},
        score: scoreSummary.score ?? null,
        max_score: scoreSummary.maxScore ?? null,
        percentage: scoreSummary.percentage ?? null,
        passed: scoreSummary.passed ?? null,
        status: "SUBMITTED",
      };

      const res = await QuestionPaperApi.submitQuestionPaperById(
        targetPaper.id,
        payload
      );
      let submissionModel = mapApiSubmissionToModel(res.data);

      if (submissionModel?.id != null) {
        try {
          const detailRes = await QuestionPaperApi.getSubmissionById(
            submissionModel.id
          );
          submissionModel =
            mapApiSubmissionToModel(detailRes.data) || submissionModel;
        } catch {
          // Retain POST response if follow-up GET fails
        }
      }

      markLocalAssignmentSubmitted(
        targetPaper.id,
        user,
        submissionModel || {
          questionPaperId: targetPaper.id,
          status: "SUBMITTED",
          score: scoreSummary.score ?? null,
          maxScore: scoreSummary.maxScore ?? null,
          percentage: scoreSummary.percentage ?? null,
        }
      );

      setSuccessInfo({
        title: "Submitted Successfully!",
        message: `Your responses for "${targetPaper.title}" have been submitted and moved to Past Question Papers.`,
        submission: submissionModel,
      });
      setShowSuccessModal(true);
    } catch (err) {
      setSubmitError(
        getApiErrorMessage(err, "Failed to submit question paper. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseSuccessModal = () => {
    setShowSuccessModal(false);
    setSelectedPaper(null);
    setActivePaperDetail(null);
    setSubmitError(null);
    loadData();
  };

  if (selectedPaper) {
    return (
      <div className="space-y-4 select-none pb-8">
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => {
                setSelectedPaper(null);
                setActivePaperDetail(null);
                setSubmitError(null);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Return to list"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Question Papers</span>
            </button>
            <div className="h-5 w-px bg-slate-200" />
            <h2 className="text-sm sm:text-base font-bold text-[#0f1f38]">
              {activePaperDetail?.title || "Assigned Question Paper"}
            </h2>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          {loadingPaperDetail ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3">
              <span className="h-7 w-7 rounded-full border-3 border-sky-500 border-t-transparent animate-spin" />
              <p className="text-xs font-semibold text-slate-500">
                Loading question paper...
              </p>
            </div>
          ) : (
            <>
              {submitError && (
                <div className="mb-4 bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-center gap-2 text-xs font-medium text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}
              <DynamicDayQuestionPaper
                dayType={activePaperDetail?.dayType || "L0"}
                paper={activePaperDetail}
                onSubmitSuccess={handleSubmitAssignedPaper}
                initialInfo={{
                  name: displayName,
                  designation: user?.designation || "Operator",
                  qualification: user?.designation || "Operator",
                  date: formatDisplayDate(new Date()),
                  unit:
                    user?.plant ||
                    user?.plantLocation ||
                    user?.unit ||
                    "Plant 1",
                }}
              />
            </>
          )}
        </div>

        {showSuccessModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 select-none animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 text-center animate-in zoom-in-95 duration-200">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 border border-emerald-200">
                <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
              </div>

              <h3 className="text-lg font-bold text-[#0f1f38] mb-1.5">
                {successInfo.title || "Submitted Successfully!"}
              </h3>

              <p className="text-xs text-slate-600 mb-5 leading-relaxed max-w-sm mx-auto">
                {successInfo.message ||
                  "Your Question Paper has been successfully submitted."}
              </p>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 mb-5 text-[11px] text-slate-500 space-y-1.5">
                <div className="flex justify-between">
                  <span>Participant:</span>
                  <span className="font-semibold text-slate-700">
                    {displayName} {displayPayCode}
                  </span>
                </div>
                {successInfo.submission && (
                  <>
                    <div className="flex justify-between">
                      <span>Questions Answered:</span>
                      <span className="font-semibold text-slate-700">
                        {successInfo.submission.answeredCount} /{" "}
                        {successInfo.submission.totalQuestions}
                      </span>
                    </div>
                    {successInfo.submission.score != null &&
                      successInfo.submission.maxScore != null && (
                        <div className="flex justify-between">
                          <span>Score:</span>
                          <span className="font-semibold text-slate-700">
                            {successInfo.submission.score} /{" "}
                            {successInfo.submission.maxScore}
                            {successInfo.submission.percentage != null
                              ? ` (${successInfo.submission.percentage}%)`
                              : ""}
                          </span>
                        </div>
                      )}
                  </>
                )}
                <div className="flex justify-between">
                  <span>Status:</span>
                  <span className="font-semibold text-emerald-700">
                    {successInfo.submission?.status || "Completed & Recorded"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseSuccessModal}
                className="w-full py-2.5 px-4 bg-[#0b295c] hover:bg-[#123977] active:scale-[0.99] text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                Back to Question Papers
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 select-none pb-8">
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
          Current Question Paper
        </h2>
      </div>

      <div className="space-y-5">
        {loadError && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-rose-700 font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 text-xs font-semibold transition cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center shadow-2xs flex flex-col items-center gap-3">
            <span className="h-7 w-7 rounded-full border-3 border-sky-500 border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-slate-500">
              Loading assigned question papers...
            </p>
          </div>
        ) : assignedPapers.length > 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden divide-y divide-slate-100">
            {assignedPapers.map((ap) => (
              <div
                key={ap.paperId}
                className="p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
              >
                <div className="flex items-start space-x-4">
                  <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#0284c7] shrink-0 mt-0.5">
                    <FileText className="w-6 h-6 stroke-[1.8]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="text-base font-bold text-[#0f1f38]">
                        {ap.title || "Assigned Question Paper"}
                      </h3>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200">
                        Assigned by Supervisor
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed max-w-lg">
                      {ap.description ||
                        "Assessment paper assigned by your supervisor. Complete and submit your responses."}
                    </p>
                    <div className="flex items-center gap-4 text-[11px] text-slate-400 mt-2 font-medium">
                      <span>{ap.totalQuestions || 0} Questions</span>
                      <span>•</span>
                      <span>{ap.totalMarks || 0} Marks</span>
                      <span>•</span>
                      <span>Duration: {ap.duration || 60} Mins</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 w-full sm:w-auto flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleAttemptAssignedPaper(ap)}
                    className="w-full sm:w-auto py-2.5 px-5 bg-[#0d254c] hover:bg-[#153466] active:scale-[0.99] text-white font-semibold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4 stroke-[2]" />
                    <span>Attempt Paper</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-500 border border-slate-200 mx-auto flex items-center justify-center">
              <ClipboardList className="w-7 h-7 text-slate-400" />
            </div>

            <h3 className="text-base font-bold text-slate-800">
              No Question Papers Assigned
            </h3>

            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              You currently have no active question papers assigned by your supervisor. Any completed assessments can be reviewed under Past Question Papers.
            </p>

            {submittedPaperIds.size > 0 && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/employee/past-papers")}
                  className="py-2.5 px-5 bg-[#0d254c] hover:bg-[#153466] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center space-x-1.5 cursor-pointer"
                >
                  <span>View Past Question Papers</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

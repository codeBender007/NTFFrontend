import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  GraduationCap,
  Lock,
  Unlock,
  CheckCircle2,
  Search,
  RefreshCw,
  AlertCircle,
  FileText,
  Users,
  ShieldCheck,
  ClipboardCheck,
  KeyRound,
  Building2,
  X,
} from "lucide-react";
import TraineeAnswerKeysModal from "@/features/lms/components/TraineeAnswerKeysModal.jsx";
import AssignDepartmentModal from "./AssignDepartmentModal.jsx";
import { useToast } from "@/hooks/useToast.js";
import PracticalEvaluation from "@/features/lms/components/PracticeEvaluationSheet.jsx";
import {
  PRACTICAL_EVALUATION_EVENT,
  PRACTICAL_EVALUATION_STORAGE_KEY,
  getPracticalEvaluationMap,
  getTraineePracticalEvaluation,
  saveTraineePracticalEvaluation,
} from "@/features/supervisor/utils/practicalEvaluationStorage.js";
import UserApi, { extractUsersArray } from "@/features/lms/services/UserApi.js";
import QuestionPaperApi, {
  findCanonicalDayPaper,
  getApiErrorMessage,
  mapApiResponseToPaper,
} from "@/features/lms/services/QuestionPaperApi.js";
import { getDefaultDayPaper } from "@/features/lms/utils/defaultDayPapers.js";
import {
  TRAINEE_RECORDS_UPDATED_EVENT,
  TRAINEE_STORAGE_KEY,
  getTraineeRecordKey,
  mergeBackendUsersWithTrainees,
  resolveTraineeId,
  upsertStoredTraineeRecord,
} from "@/features/lms/utils/traineeUtils.js";
import {
  TRAINEE_PAPER_UNLOCK_EVENT,
  TRAINEE_PAPER_UNLOCK_STORAGE_KEY,
  getTraineeDayUnlockState,
  getTraineePaperUnlockMap,
  setTraineesDayPaperUnlock,
} from "@/features/lms/utils/traineePaperLockUtils.js";

const DAY_TABS = [
  {
    day: 1,
    slug: "day-1",
    dayType: "DAY_1",
    label: "Day 1",
    subtitle: "Joining Day — DOJO Induction & General Safety",
    badgeClass: "border-sky-200 bg-sky-50 text-[#0284c7]",
    dotClass: "bg-sky-500",
  },
  {
    day: 2,
    slug: "day-2",
    dayType: "DAY_2",
    label: "Day 2",
    subtitle: "Technical Process, Quality Standards & PPE",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
    dotClass: "bg-indigo-500",
  },
  {
    day: 3,
    slug: "day-3",
    dayType: "DAY_3",
    label: "Day 3",
    subtitle: "SOP Compliance, Line Readiness & Defect Escalation",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    dotClass: "bg-amber-500",
  },
];

const parseDayNumberFromRoute = (slug, searchParam) => {
  const raw = String(slug || searchParam || "").toLowerCase();
  if (raw.includes("3")) return 3;
  if (raw.includes("2")) return 2;
  return 1;
};

const formatJoiningDate = (dateVal) => {
  if (!dateVal) return "—";
  const str = String(dateVal).trim();
  if (!str) return "—";
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  return str;
};

const mapMinimalUserFromApi = (user) => {
  if (!user || typeof user !== "object") return {};
  const deptObj =
    user.department && typeof user.department === "object" ? user.department : null;
  const lineObj = user.line && typeof user.line === "object" ? user.line : null;

  return {
    id: user.id,
    traineeId:
      user.traineeId ??
      user.trainee_id ??
      (user.id != null ? String(user.id) : ""),
    payCode: user.payCode ?? user.paycode ?? user.pay_code ?? "",
    empName: user.empName ?? user.emp_name ?? user.name ?? "",
    name: user.name ?? user.empName ?? user.emp_name ?? "",
    email: user.email ?? "",
    joiningDate:
      user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
    dateOfJoining:
      user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
    leavingDate: user.leavingDate ?? user.leaving_date ?? "",
    department:
      user.departmentName ??
      user.department_name ??
      deptObj?.name ??
      (typeof user.department === "string" ? user.department : ""),
    departmentId:
      user.departmentId ?? user.department_id ?? deptObj?.id ?? null,
    line:
      user.lineName ??
      user.line_name ??
      lineObj?.name ??
      (typeof user.line === "string" ? user.line : ""),
    shift: user.shift ?? "",
    designation: user.designation ?? "",
    role: user.role ?? user.roleName ?? "",
    isDojo:
      user.isDojo === "Yes" || user.isDojo === true || user.is_dojo === true
        ? "Yes"
        : "No",
    isTrainee: user.isTrainee ?? user.is_trainee ?? false,
    trainingDay: user.trainingDay ?? user.training_day ?? undefined,
    trainingStatus: user.trainingStatus ?? user.training_status ?? undefined,
    active: user.active ?? user.is_active ?? true,
    status: user.status ?? "Active",
  };
};

export default function DojoTraineesPanel({
  trainerName = "Dojo Trainer",
  onUnlockComplete,
}) {
  const { daySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeDay, setActiveDay] = useState(() =>
    parseDayNumberFromRoute(daySlug, searchParams.get("day"))
  );
  const [answerKeysModalOpen, setAnswerKeysModalOpen] = useState(false);
  const [trainees, setTrainees] = useState([]);
  const [loadingTrainees, setLoadingTrainees] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [dayPapers, setDayPapers] = useState(() => ({
    1: getDefaultDayPaper("DAY_1"),
    2: getDefaultDayPaper("DAY_2"),
  }));

  const { showSuccess } = useToast() || {};
  const [unlockMap, setUnlockMap] = useState(() => getTraineePaperUnlockMap());
  const [evaluationMap, setEvaluationMap] = useState(() =>
    getPracticalEvaluationMap()
  );
  const [activeEvaluationTrainee, setActiveEvaluationTrainee] = useState(null);
  const [assignDeptTrainee, setAssignDeptTrainee] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [lastActionSummary, setLastActionSummary] = useState(null);

  // Sync URL ?day= parameter when navigated directly
  useEffect(() => {
    const paramDay = searchParams.get("day");
    if (daySlug || paramDay) {
      const parsed = parseDayNumberFromRoute(daySlug, paramDay);
      Promise.resolve().then(() => {
        setActiveDay((prev) => (prev === parsed ? prev : parsed));
      });
    }
  }, [daySlug, searchParams]);

  // Listen to storage / cross-tab unlock & Day 3 evaluation state updates
  useEffect(() => {
    const syncMap = () => setUnlockMap(getTraineePaperUnlockMap());
    const syncEvaluations = () =>
      setEvaluationMap(getPracticalEvaluationMap());
    const handleStorage = (event) => {
      if (!event.key || event.key === TRAINEE_PAPER_UNLOCK_STORAGE_KEY) {
        syncMap();
      }
      if (!event.key || event.key === PRACTICAL_EVALUATION_STORAGE_KEY) {
        syncEvaluations();
      }
      if (!event.key || event.key === TRAINEE_STORAGE_KEY) {
        setTrainees((prev) =>
          mergeBackendUsersWithTrainees(prev).filter((t) => !t.isDepartmentAssigned)
        );
      }
    };
    const syncTraineesFromStorage = () => {
      setTrainees((prev) =>
        mergeBackendUsersWithTrainees(prev).filter((t) => !t.isDepartmentAssigned)
      );
    };
    window.addEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncMap);
    window.addEventListener(PRACTICAL_EVALUATION_EVENT, syncEvaluations);
    window.addEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineesFromStorage);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncMap);
      window.removeEventListener(PRACTICAL_EVALUATION_EVENT, syncEvaluations);
      window.removeEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineesFromStorage);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const fetchTraineesAndPapers = useCallback(
    async (signal, isInitialEffect = false) => {
      if (!isInitialEffect) {
        setLoadingTrainees(true);
      }
      setLoadError(null);

      try {
        const [usersRes, papersRes] = await Promise.allSettled([
          UserApi.getUsers(
            { limit: 5000 },
            signal ? { signal } : {}
          ),
          QuestionPaperApi.getQuestionPapers(
            { is_active: true },
            signal ? { signal } : {}
          ),
        ]);

        if (signal?.aborted) return;

        let mappedBackendUsers = [];
        if (usersRes.status === "fulfilled") {
          mappedBackendUsers = extractUsersArray(usersRes.value?.data).map(
            mapMinimalUserFromApi
          );
        } else if (
          usersRes.reason?.name === "CanceledError" ||
          usersRes.reason?.code === "ERR_CANCELED"
        ) {
          return;
        }

        const merged = mergeBackendUsersWithTrainees(mappedBackendUsers).filter(
          (t) => !t.isDepartmentAssigned
        );
        setTrainees(merged);

        if (papersRes.status === "fulfilled") {
          const rawPapers = Array.isArray(papersRes.value?.data)
            ? papersRes.value.data
            : Array.isArray(papersRes.value?.data?.data)
              ? papersRes.value.data.data
              : Array.isArray(papersRes.value?.data?.items)
                ? papersRes.value.data.items
                : [];
          const mappedPapers = rawPapers
            .map(mapApiResponseToPaper)
            .filter(Boolean);

          setDayPapers({
            1: findCanonicalDayPaper(mappedPapers, "DAY_1") || getDefaultDayPaper("DAY_1"),
            2: findCanonicalDayPaper(mappedPapers, "DAY_2") || getDefaultDayPaper("DAY_2"),
          });
        }
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return;
        }
        setLoadError(
          getApiErrorMessage(err, "Failed to load trainees for daily paper unlock.")
        );
        setTrainees(
          mergeBackendUsersWithTrainees([]).filter((t) => !t.isDepartmentAssigned)
        );
      } finally {
        if (!signal?.aborted) {
          setLoadingTrainees(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchTraineesAndPapers(controller.signal, true);
      }
    });
    return () => controller.abort();
  }, [fetchTraineesAndPapers]);

  const handleSelectDayTab = (dayNum) => {
    setActiveDay(dayNum);
    setSelectedKeys(new Set());
    setLastActionSummary(null);
    const tabMeta = DAY_TABS.find((t) => t.day === dayNum);
    if (tabMeta) {
      setSearchParams({ day: tabMeta.slug }, { replace: true });
    }
  };

  // Group active trainees into Day 1, Day 2, and Day 3 buckets
  const traineesByDay = useMemo(() => {
    const buckets = { 1: [], 2: [], 3: [] };
    trainees.forEach((t) => {
      const dayNum = Number(t.dayNumber);
      if (dayNum === 1 || dayNum === 2 || dayNum === 3) {
        buckets[dayNum].push(t);
      } else {
        buckets[1].push(t);
      }
    });
    return buckets;
  }, [trainees]);

  const dayTrainees = useMemo(
    () => traineesByDay[activeDay] || [],
    [traineesByDay, activeDay]
  );

  const isDay3 = activeDay === 3;

  const day3SubmittedCount = useMemo(
    () =>
      dayTrainees.filter((t) =>
        Boolean(getTraineePracticalEvaluation(t, evaluationMap))
      ).length,
    [dayTrainees, evaluationMap]
  );
  const day3PendingCount = Math.max(0, dayTrainees.length - day3SubmittedCount);

  const filteredDayTrainees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dayTrainees;
    return dayTrainees.filter((t) => {
      const tid = resolveTraineeId(t).toLowerCase();
      const name = String(t.empName || t.name || "").toLowerCase();
      const pay = String(t.payCode || "").toLowerCase();
      const shift = String(t.shift || "").toLowerCase();
      const email = String(t.email || "").toLowerCase();
      return (
        tid.includes(q) ||
        name.includes(q) ||
        pay.includes(q) ||
        shift.includes(q) ||
        email.includes(q)
      );
    });
  }, [dayTrainees, searchQuery]);

  const getRowKey = (trainee, idx = 0) =>
    String(
      trainee.traineeKey ||
        resolveTraineeId(trainee) ||
        trainee.id ||
        `row_${idx}`
    );

  const allFilteredSelected =
    filteredDayTrainees.length > 0 &&
    filteredDayTrainees.every((t, idx) => selectedKeys.has(getRowKey(t, idx)));

  const toggleSelectOne = (trainee, idx = 0) => {
    const key = getRowKey(trainee, idx);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        filteredDayTrainees.forEach((t, idx) => next.delete(getRowKey(t, idx)));
        return next;
      });
    } else {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        filteredDayTrainees.forEach((t, idx) => next.add(getRowKey(t, idx)));
        return next;
      });
    }
  };

  const executePaperLockChange = (targetTrainees, unlocked) => {
    if (!Array.isArray(targetTrainees) || targetTrainees.length === 0) return;

    const updatedMap = setTraineesDayPaperUnlock(
      targetTrainees,
      activeDay,
      unlocked,
      trainerName
    );
    setUnlockMap(updatedMap);
    setSelectedKeys(new Set());

    const namesPreview = targetTrainees
      .slice(0, 3)
      .map((t) => t.empName || t.name || resolveTraineeId(t) || "Trainee")
      .join(", ");
    const extraCount =
      targetTrainees.length > 3 ? ` +${targetTrainees.length - 3} more` : "";

    const actionWord = unlocked ? "Unlocked" : "Locked";
    const summaryText = `${actionWord} Day ${activeDay} Question Paper for ${targetTrainees.length} trainee${
      targetTrainees.length === 1 ? "" : "s"
    } (${namesPreview}${extraCount}).`;

    setLastActionSummary(summaryText);
    if (onUnlockComplete) {
      onUnlockComplete({
        day: activeDay,
        unlocked,
        count: targetTrainees.length,
        trainees: targetTrainees,
        summaryText,
      });
    }
  };

  const handleUnlockSelected = () => {
    const chosen = filteredDayTrainees.filter((t, idx) =>
      selectedKeys.has(getRowKey(t, idx))
    );
    executePaperLockChange(chosen, true);
  };

  const handleLockSelected = () => {
    const chosen = filteredDayTrainees.filter((t, idx) =>
      selectedKeys.has(getRowKey(t, idx))
    );
    executePaperLockChange(chosen, false);
  };

  const handleUnlockAllInDay = () => {
    executePaperLockChange(dayTrainees, true);
  };

  const handleToggleSingleTraineeLock = (e, trainee, currentlyUnlocked) => {
    e.stopPropagation();
    executePaperLockChange([trainee], !currentlyUnlocked);
  };

  const handleDay3StatusChange = (trainee, nextStatus) => {
    const isCompleted = nextStatus === "Completed";
    const updatedRecord = {
      ...trainee,
      dayNumber: 3,
      trainingDay: "Day 3",
      trainingStage: isCompleted ? "Completed" : "Day 3",
      trainingStatus: isCompleted ? "Completed" : "In Progress",
      manualTrainingStatus: isCompleted ? "Completed" : "In Progress",
      skillLevel: isCompleted ? "Level 1" : "Level 0",
      isCompleted,
      completedAt: isCompleted ? new Date().toISOString() : null,
      completedBy: isCompleted ? trainerName || "Dojo Trainer" : null,
    };
    updatedRecord.traineeKey =
      trainee.traineeKey || getTraineeRecordKey(updatedRecord);

    upsertStoredTraineeRecord(updatedRecord);
    setTrainees((prev) =>
      prev.map((item) =>
        item.traineeKey === updatedRecord.traineeKey ? updatedRecord : item
      )
    );

    const tName =
      trainee.empName || trainee.name || resolveTraineeId(trainee) || "Trainee";
    const msg = isCompleted
      ? `Marked ${tName} as Training Completed (Skill Level upgraded to Level 1). You can now assign a department.`
      : `Updated ${tName} training status to In Progress (Skill Level: Level 0).`;
    setLastActionSummary(msg);
    if (typeof showSuccess === "function") {
      showSuccess(msg);
    }
  };

  const activeTabMeta =
    DAY_TABS.find((t) => t.day === activeDay) || DAY_TABS[0];
  const activeDayPaper = dayPapers[activeDay] || getDefaultDayPaper(`DAY_${activeDay}`);

  const unlockedCount = useMemo(
    () =>
      dayTrainees.filter(
        (t) => getTraineeDayUnlockState(t, activeDay, unlockMap).unlocked
      ).length,
    [dayTrainees, activeDay, unlockMap]
  );
  const lockedCount = Math.max(0, dayTrainees.length - unlockedCount);

  const selectedTrainees = useMemo(
    () =>
      filteredDayTrainees.filter((t, idx) =>
        selectedKeys.has(getRowKey(t, idx))
      ),
    [filteredDayTrainees, selectedKeys]
  );
  const selectedUnlockedCount = useMemo(
    () =>
      selectedTrainees.filter(
        (t) => getTraineeDayUnlockState(t, activeDay, unlockMap).unlocked
      ).length,
    [selectedTrainees, activeDay, unlockMap]
  );

  return (
    <div className="space-y-4">
      {/* Banner (matching Assign to Operators page pattern) */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Dojo Trainees — Daily Paper Unlock Permissions
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-sky-100">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>3-Day DOJO Training</span>
            </span>
          </div>
          <p className="text-xs text-sky-100/80 mt-0.5">
            Daily question papers are locked by default for trainees. Select trainees per training day to unlock access on their portal.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnswerKeysModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Answer Keys</span>
          </button>

          <button
            type="button"
            onClick={() => fetchTraineesAndPapers()}
            disabled={loadingTrainees}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingTrainees ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top 3 Day Tabs */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
        {DAY_TABS.map((tab) => {
          const isActive = activeDay === tab.day;
          const listForTab = traineesByDay[tab.day] || [];
          const tabCount =
            tab.day === 3
              ? listForTab.filter((t) =>
                  Boolean(getTraineePracticalEvaluation(t, evaluationMap))
                ).length
              : listForTab.filter(
                  (t) => getTraineeDayUnlockState(t, tab.day, unlockMap).unlocked
                ).length;

          return (
            <button
              key={tab.day}
              type="button"
              onClick={() => handleSelectDayTab(tab.day)}
              aria-pressed={isActive}
              className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition cursor-pointer border ${
                isActive
                  ? "bg-[#0b295c] text-white border-[#0b295c] shadow-xs"
                  : "bg-slate-50/70 hover:bg-slate-100/80 text-slate-700 border-slate-200/80"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    {listForTab.length}{" "}
                    {listForTab.length === 1 ? "Trainee" : "Trainees"}
                  </span>
                </div>
                <p
                  className={`text-[11px] mt-0.5 truncate ${
                    isActive ? "text-sky-100/90" : "text-slate-500"
                  }`}
                >
                  {tab.subtitle}
                </p>
              </div>

              <div className="shrink-0 text-right">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isActive
                      ? "bg-emerald-400/20 text-emerald-100 border border-emerald-300/30"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {tab.day === 3 ? (
                    <ClipboardCheck className="w-2.5 h-2.5" />
                  ) : (
                    <Unlock className="w-2.5 h-2.5" />
                  )}
                  <span>
                    {tabCount}/{listForTab.length}
                  </span>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day Summary Card */}
      {isDay3 ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-700 shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Day 3 Practical Assessment
              </p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Practical Evaluation Sheet (F19 / A.MD-02)
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {day3SubmittedCount} Submitted
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  {day3PendingCount} Pending
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#0284c7] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {activeTabMeta.label} Question Paper Access Control
              </p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {activeDayPaper?.title || `DOJO TEST PAPER - ${activeTabMeta.label.toUpperCase()}`}
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {activeDayPaper?.totalQuestions ?? 0} Questions
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {unlockedCount} Unlocked
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  {lockedCount} Locked
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Banner */}
      {lastActionSummary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lastActionSummary}</span>
        </div>
      )}

      {/* Error Banner */}
      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchTraineesAndPapers()}
            className="px-3 py-1 rounded-md bg-rose-600 text-white hover:bg-rose-700 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Trainees Table & Bulk Action Toolbar (Matching Assign to Operators Page Pattern) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#0284c7]" />
              <h3 className="text-sm font-bold text-slate-900">
                {activeTabMeta.label} Trainees
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#0284c7] border border-sky-200">
                {dayTrainees.length}{" "}
                {dayTrainees.length === 1 ? "Trainee" : "Trainees"}
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, name, shift..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0284c7] transition"
              />
            </div>
          </div>

          {/* Bulk & Individual Unlock Controls (Day 1 & Day 2 only) */}
          {!isDay3 && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={dayTrainees.length === 0 || lockedCount === 0}
                onClick={handleUnlockAllInDay}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3.5 text-xs font-semibold text-[#0284c7] transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  Unlock All {activeTabMeta.label} ({dayTrainees.length})
                </span>
              </button>

              {selectedUnlockedCount > 0 && (
                <button
                  type="button"
                  onClick={handleLockSelected}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 text-xs font-semibold text-rose-700 transition cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Paper ({selectedUnlockedCount})</span>
                </button>
              )}

              <button
                type="button"
                disabled={selectedKeys.size === 0}
                onClick={handleUnlockSelected}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 text-xs font-semibold text-white shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  Unlock Paper
                  {selectedKeys.size > 0 ? ` (${selectedKeys.size})` : ""}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="bg-[#0b295c] text-white">
                {!isDay3 && (
                  <th className="w-12 px-4 py-2.5 text-center border-r border-[#153e7e]">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      disabled={filteredDayTrainees.length === 0}
                      title={`Select All ${activeTabMeta.label} Trainees`}
                      className="h-4 w-4 rounded accent-sky-400 cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Trainee ID
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Trainee Name
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Training Day
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Skill Level
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  Joining Date
                </th>
                <th className="px-4 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider border-r border-[#153e7e]">
                  {isDay3 ? "Practical Evaluation" : "Paper Status"}
                </th>
                {isDay3 && (
                  <th className="px-4 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                    Completion &amp; Department
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loadingTrainees && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs font-medium text-slate-500"
                  >
                    <div className="inline-flex items-center gap-2.5">
                      <span className="h-4 w-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
                      <span>
                        Loading {activeTabMeta.label} trainee employees...
                      </span>
                    </div>
                  </td>
                </tr>
              )}

              {!loadingTrainees && dayTrainees.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="max-w-md mx-auto flex flex-col items-center gap-2">
                      <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <Users className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">
                        No trainees currently on {activeTabMeta.label}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Trainees are automatically grouped into Day 1, Day 2, and Day 3 based on their joining date.
                      </p>
                    </div>
                  </td>
                </tr>
              )}

              {!loadingTrainees &&
                dayTrainees.length > 0 &&
                filteredDayTrainees.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-xs text-slate-500"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <p>
                          No {activeTabMeta.label} trainees match{" "}
                          <span className="font-semibold text-slate-700">
                            &ldquo;{searchQuery.trim()}&rdquo;
                          </span>
                          .
                        </p>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer"
                        >
                          Clear search filter
                        </button>
                      </div>
                    </td>
                  </tr>
                )}

              {!loadingTrainees &&
                filteredDayTrainees.map((trainee, idx) => {
                  const rowKey = getRowKey(trainee, idx);
                  const isChecked = selectedKeys.has(rowKey);
                  const traineeId = resolveTraineeId(trainee);
                  const unlockState = getTraineeDayUnlockState(
                    trainee,
                    activeDay,
                    unlockMap
                  );
                  const isUnlocked = unlockState.unlocked;

                  const evalRecord = isDay3
                    ? getTraineePracticalEvaluation(trainee, evaluationMap)
                    : null;

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => {
                        if (!isDay3) toggleSelectOne(trainee, idx);
                      }}
                      className={`border-b border-slate-100 transition ${
                        !isDay3 ? "cursor-pointer" : ""
                      } ${
                        !isDay3 && isChecked
                          ? "bg-sky-50/70"
                          : idx % 2 === 1
                            ? "bg-slate-50/40 hover:bg-slate-50"
                            : "bg-white hover:bg-slate-50"
                      }`}
                    >
                      {!isDay3 && (
                        <td
                          className="px-4 py-3 text-center border-r border-slate-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectOne(trainee, idx)}
                            aria-label={`Select ${trainee.empName || traineeId}`}
                            className="h-4 w-4 rounded accent-[#0b295c] cursor-pointer"
                          />
                        </td>
                      )}

                      <td className="px-4 py-3 border-r border-slate-100 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                          {traineeId || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100">
                        <p className="text-xs font-semibold text-slate-800">
                          {trainee.empName || trainee.name || "—"}
                        </p>
                        {trainee.email && (
                          <p className="text-[11px] text-slate-400">
                            {trainee.email}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 border-r border-slate-100 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${activeTabMeta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${activeTabMeta.dotClass}`}
                            />
                            {activeTabMeta.label}
                          </span>
                          {trainee.trainingStage === "Completed" && (
                            <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              3 Days Done
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs border-r border-slate-100 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            (trainee.trainingStatus === "Completed" ||
                              trainee.trainingStage === "Completed")
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                          }`}
                        >
                          {trainee.skillLevel || "Level 0"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 border-r border-slate-100 whitespace-nowrap">
                        {formatJoiningDate(
                          trainee.joiningDate || trainee.dateOfJoining
                        )}
                      </td>

                      <td
                        className={`px-4 py-3 text-center whitespace-nowrap ${
                          isDay3 ? "border-r border-slate-100" : ""
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isDay3 ? (
                          <div className="inline-flex items-center justify-center gap-2">
                            {evalRecord ? (
                              <span
                                title={
                                  evalRecord.submittedAt
                                    ? `Submitted on ${new Date(evalRecord.submittedAt).toLocaleString()}`
                                    : "Practical evaluation submitted"
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Submitted</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <ClipboardCheck className="w-3 h-3" />
                                <span>Pending</span>
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => setActiveEvaluationTrainee(trainee)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                                evalRecord
                                  ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                                  : "border-sky-200 bg-sky-50 text-[#0284c7] hover:bg-sky-100"
                              }`}
                            >
                              {evalRecord ? "View / Edit" : "Fill Practical Evaluation"}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-2">
                            {isUnlocked ? (
                              <span
                                title={
                                  unlockState.unlockedBy
                                    ? `Unlocked by ${unlockState.unlockedBy}`
                                    : "Paper unlocked"
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>Unlocked</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <Lock className="w-3 h-3" />
                                <span>Locked</span>
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={(e) =>
                                handleToggleSingleTraineeLock(
                                  e,
                                  trainee,
                                  isUnlocked
                                )
                              }
                              title={
                                isUnlocked
                                  ? `Lock Day ${activeDay} paper for ${trainee.empName || traineeId}`
                                  : `Unlock Day ${activeDay} paper for ${trainee.empName || traineeId}`
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                                isUnlocked
                                  ? "border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                                  : "border-sky-200 bg-sky-50 text-[#0284c7] hover:bg-sky-100"
                              }`}
                            >
                              {isUnlocked ? "Lock" : "Unlock"}
                            </button>
                          </div>
                        )}
                      </td>
                      {isDay3 && (
                        <td
                          className="px-4 py-3 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!evalRecord ? (
                            <span className="text-[11px] text-slate-400 italic">
                              Submit Practical Eval first
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-center gap-2">
                              <select
                                value={
                                  trainee.trainingStatus === "Completed" ||
                                  trainee.trainingStage === "Completed"
                                    ? "Completed"
                                    : "In Progress"
                                }
                                onChange={(e) =>
                                  handleDay3StatusChange(trainee, e.target.value)
                                }
                                className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold outline-none transition cursor-pointer ${
                                  trainee.trainingStatus === "Completed" ||
                                  trainee.trainingStage === "Completed"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-amber-200 bg-amber-50 text-amber-800"
                                }`}
                              >
                                <option value="In Progress">Not Completed</option>
                                <option value="Completed">Training Completed</option>
                              </select>

                              {(trainee.trainingStatus === "Completed" ||
                                trainee.trainingStage === "Completed") && (
                                <button
                                  type="button"
                                  onClick={() => setAssignDeptTrainee(trainee)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-3 text-[11px] font-semibold text-white shadow-xs transition cursor-pointer"
                                >
                                  <Building2 className="w-3.5 h-3.5" />
                                  <span>Assign Department</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Day 3 Practical Evaluation Sheet Modal */}
      {activeEvaluationTrainee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveEvaluationTrainee(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Day 3 Practical Evaluation Sheet
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  {activeEvaluationTrainee.empName ||
                    activeEvaluationTrainee.name ||
                    "Trainee"}{" "}
                  <span className="text-xs font-medium text-slate-500">
                    ({resolveTraineeId(activeEvaluationTrainee)})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvaluationTrainee(null)}
                aria-label="Close Practical Evaluation Sheet"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6">
              {(() => {
                const existingEval = getTraineePracticalEvaluation(
                  activeEvaluationTrainee,
                  evaluationMap
                );
                const defaultDetails = existingEval?.details || {
                  name:
                    activeEvaluationTrainee.empName ||
                    activeEvaluationTrainee.name ||
                    "",
                  date: new Date().toISOString().slice(0, 10),
                  type: "Day 3",
                  partName: "",
                  processName: "",
                };

                return (
                  <PracticalEvaluation
                    key={resolveTraineeId(activeEvaluationTrainee)}
                    initialDetails={defaultDetails}
                    initialRows={existingEval?.rows || null}
                    submittedMeta={existingEval}
                    submitLabel={
                      existingEval ? "Update Evaluation" : "Submit Evaluation"
                    }
                    onCancel={() => setActiveEvaluationTrainee(null)}
                    onSubmit={(payload) => {
                      const nextMap = saveTraineePracticalEvaluation(
                        activeEvaluationTrainee,
                        payload,
                        trainerName || "Dojo Trainer"
                      );
                      setEvaluationMap(nextMap);
                      const traineeName =
                        activeEvaluationTrainee.empName ||
                        activeEvaluationTrainee.name ||
                        resolveTraineeId(activeEvaluationTrainee);
                      const actionVerb = existingEval ? "updated" : "submitted";
                      const evalMsg = `Day 3 Practical Evaluation ${actionVerb} for ${traineeName}.`;
                      setLastActionSummary(evalMsg);
                      if (typeof showSuccess === "function") {
                        showSuccess(
                          `Practical Evaluation ${actionVerb} for ${traineeName}.`
                        );
                      }
                      setActiveEvaluationTrainee(null);
                    }}
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}
      <AssignDepartmentModal
        isOpen={Boolean(assignDeptTrainee)}
        trainee={assignDeptTrainee}
        onClose={() => setAssignDeptTrainee(null)}
        onAssigned={(disabledTraineeRecord, finalUserRow) => {
          setTrainees((prev) =>
            prev.filter(
              (item) =>
                item.traineeKey !== disabledTraineeRecord.traineeKey &&
                resolveTraineeId(item) !== resolveTraineeId(disabledTraineeRecord)
            )
          );
          const msg = `"${finalUserRow.empName}" assigned to ${finalUserRow.department} and moved to the Users table.`;
          setLastActionSummary(msg);
          if (typeof showSuccess === "function") {
            showSuccess(msg);
          }
          setAssignDeptTrainee(null);
        }}
      />

      <TraineeAnswerKeysModal
        isOpen={answerKeysModalOpen}
        onClose={() => setAnswerKeysModalOpen(false)}
        onSaved={(msg) => {
          if (typeof showSuccess === "function") {
            showSuccess(msg);
          }
        }}
      />
    </div>
  );
}

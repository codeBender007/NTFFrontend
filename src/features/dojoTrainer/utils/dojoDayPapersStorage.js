import { getDefaultDayPaper } from "@/features/lms/utils/defaultDayPapers.js";
import {
  getAnswerKeysMap,
  saveDayAnswerKey,
} from "@/features/lms/utils/traineeAnswerKeyStorage.js";

export const DOJO_DAY_PAPERS_STORAGE_KEY = "ntf_dojo_day_papers_v1";
export const DOJO_DAY_PAPER_EVENT = "ntf:dojo-day-papers-updated";
export const DEFAULT_ALLOTTED_MINUTES = 30;

export function resolvePaperAllottedMinutes(source, fallback = DEFAULT_ALLOTTED_MINUTES) {
  if (!source || typeof source !== "object") return fallback;
  const candidates = [
    source.allottedTime,
    source.duration,
    source.durationMinutes,
    source.timeLimit,
    source.meta?.allottedTime,
    source.meta?.duration,
    source.meta?.durationMinutes,
    source.meta?.timeLimit,
    source.raw?.allottedTime,
    source.raw?.duration,
    source.raw?.durationMinutes,
    source.raw?.timeLimit,
  ];
  for (const val of candidates) {
    if (val === undefined || val === null || val === "") continue;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num);
    }
  }
  return fallback;
}

export const DAY_PAPER_CONFIGS = [
  { dayNumber: 1, dayKey: "day1", dayType: "DAY_1", level: "L0", label: "Day 1" },
  { dayNumber: 2, dayKey: "day2", dayType: "DAY_2", level: "L1", label: "Day 2" },
];

function normalizeDayNumber(input) {
  const match = String(input ?? "1").match(/([12])/);
  return match ? Number(match[1]) : 1;
}

function readStoredMap() {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(DOJO_DAY_PAPERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    if ("day3" in parsed) {
      const cleaned = { ...parsed };
      delete cleaned.day3;
      localStorage.setItem(DOJO_DAY_PAPERS_STORAGE_KEY, JSON.stringify(cleaned));
      return cleaned;
    }
    return parsed;
  } catch {
    return {};
  }
}

/**
 * Hydrates each question's `correctOption` (matching option.id) from the
 * persisted Answer Keys map so QuestionPaperPage displays the active key.
 */
function hydrateSectionsWithAnswerKey(sections = [], dayKey = "day1") {
  const answerKey = getAnswerKeysMap()[dayKey] || {};
  let runningNum = 0;

  return (Array.isArray(sections) ? sections : []).map((sec) => ({
    ...sec,
    questions: (Array.isArray(sec.questions) ? sec.questions : []).map((q) => {
      runningNum += 1;
      const qNum = q.number ?? q.questionNumber ?? runningNum;
      const options = Array.isArray(q.options) ? q.options : [];
      const keyLabel = answerKey[qNum] ?? answerKey[String(qNum)] ?? null;

      let resolvedCorrectOption = q.correctOption ?? null;
      if (keyLabel && options.length > 0) {
        const matchedOpt = options.find(
          (o) =>
            String(o.label || "").trim().toUpperCase() ===
            String(keyLabel).trim().toUpperCase()
        );
        if (matchedOpt && matchedOpt.id !== undefined) {
          resolvedCorrectOption = matchedOpt.id;
        }
      }

      return {
        ...q,
        number: qNum,
        questionNumber: qNum,
        options,
        correctOption: resolvedCorrectOption,
        saved: true,
      };
    }),
  }));
}

/**
 * Returns the stored override paper for a given dayType ("DAY_1" | "DAY_2"),
 * or null if the Dojo Trainer has not customized it yet.
 */
export function getStoredDojoDayPaper(dayType = "DAY_1") {
  const dayNumber = normalizeDayNumber(dayType);
  const cfg = DAY_PAPER_CONFIGS.find((c) => c.dayNumber === dayNumber) || DAY_PAPER_CONFIGS[0];
  const stored = readStoredMap()[cfg.dayKey];
  if (!stored || !Array.isArray(stored.sections)) return null;

  const allottedMinutes = resolvePaperAllottedMinutes(stored);
  const sections = hydrateSectionsWithAnswerKey(stored.sections, cfg.dayKey);
  const flattened = sections.flatMap((sec) =>
    (sec.questions || []).map((q) => ({
      ...q,
      sectionId: sec.id,
      sectionName: sec.name,
    }))
  );

  return {
    ...stored,
    dayNumber: cfg.dayNumber,
    dayType: cfg.dayType,
    level: stored.level || cfg.level,
    allottedTime: allottedMinutes,
    duration: allottedMinutes,
    durationMinutes: allottedMinutes,
    meta: {
      ...(stored.meta || {}),
      duration: allottedMinutes,
      allottedTime: allottedMinutes,
      durationMinutes: allottedMinutes,
    },
    sections,
    raw: {
      ...(stored.raw || {}),
      day_type: cfg.dayType,
      duration_label: `${allottedMinutes} मिनट`,
      sections,
      questions: flattened,
    },
  };
}

export function getDayPaperAllottedMinutes(dayNumber = 1) {
  const num = normalizeDayNumber(dayNumber);
  const stored = getStoredDojoDayPaper(`DAY_${num}`);
  if (stored) {
    return resolvePaperAllottedMinutes(stored);
  }
  const fallbackPaper = getDefaultDayPaper(`DAY_${num}`);
  return resolvePaperAllottedMinutes(fallbackPaper);
}

/**
 * Returns Day 1 and Day 2 papers for the Dojo Trainer table,
 * initialized from localStorage overrides or defaultDayPapers.
 */
export function getDojoDayPapersList() {
  const storedMap = readStoredMap();

  return DAY_PAPER_CONFIGS.map((cfg) => {
    const stored = storedMap[cfg.dayKey];
    const basePaper =
      stored && Array.isArray(stored.sections)
        ? stored
        : getDefaultDayPaper(cfg.dayType);

    const sections = hydrateSectionsWithAnswerKey(basePaper.sections, cfg.dayKey);
    const totalQuestions = sections.reduce(
      (sum, s) => sum + (s.questions?.length || 0),
      0
    );
    const totalMarks = sections.reduce(
      (sum, s) =>
        sum +
        (s.questions || []).reduce((qSum, q) => qSum + (Number(q.marks) || 1), 0),
      0
    );

    const allottedMinutes = resolvePaperAllottedMinutes(basePaper);
    return {
      ...basePaper,
      id: basePaper.id || `dojo_${cfg.dayKey}`,
      dayNumber: cfg.dayNumber,
      dayLabel: cfg.label,
      dayKey: cfg.dayKey,
      dayType: cfg.dayType,
      level: basePaper.level || cfg.level,
      title:
        basePaper.meta?.testTitle ||
        basePaper.meta?.headerTitle ||
        basePaper.title ||
        `DOJO TEST PAPER - ${cfg.label.toUpperCase()}`,
      allottedTime: allottedMinutes,
      duration: allottedMinutes,
      durationMinutes: allottedMinutes,
      meta: {
        ...(basePaper.meta || {}),
        duration: allottedMinutes,
        allottedTime: allottedMinutes,
        durationMinutes: allottedMinutes,
      },
      totalQuestions,
      totalMarks,
      sections,
      updatedAt: stored?.updatedAt || null,
      isCustomized: Boolean(stored),
    };
  });
}

/**
 * Saves an edited day paper and syncs its question answer keys into traineeAnswerKeyStorage.
 */
export function saveDojoDayPaper(dayNumber, { meta = {}, sections = [], level }) {
  const num = normalizeDayNumber(dayNumber);
  const cfg = DAY_PAPER_CONFIGS.find((c) => c.dayNumber === num) || DAY_PAPER_CONFIGS[0];

  let runningNum = 0;
  const extractedKeyMap = {};

  const normalizedSections = (Array.isArray(sections) ? sections : []).map((sec) => ({
    ...sec,
    questions: (Array.isArray(sec.questions) ? sec.questions : []).map((q) => {
      runningNum += 1;
      const options = Array.isArray(q.options) ? q.options : [];
      if (q.correctOption !== null && q.correctOption !== undefined && options.length > 0) {
        const matchedOpt =
          options.find((o) => String(o.id) === String(q.correctOption)) ||
          options[Number(q.correctOption)];
        if (matchedOpt?.label) {
          extractedKeyMap[runningNum] = String(matchedOpt.label).trim().toUpperCase();
        }
      }
      return {
        ...q,
        number: runningNum,
        questionNumber: runningNum,
        saved: true,
      };
    }),
  }));

  const totalQuestions = runningNum;
  const totalMarks = normalizedSections.reduce(
    (sum, s) =>
      sum +
      (s.questions || []).reduce((qSum, q) => qSum + (Number(q.marks) || 1), 0),
    0
  );

  const allottedMinutes = resolvePaperAllottedMinutes(meta);
  const nowIso = new Date().toISOString();
  const paperRecord = {
    id: `dojo_${cfg.dayKey}`,
    dayNumber: cfg.dayNumber,
    dayType: cfg.dayType,
    level: level || cfg.level,
    title:
      meta?.testTitle ||
      meta?.headerTitle ||
      `DOJO TEST PAPER - ${cfg.label.toUpperCase()}`,
    allottedTime: allottedMinutes,
    duration: allottedMinutes,
    durationMinutes: allottedMinutes,
    meta: {
      ...meta,
      level: level || cfg.level,
      duration: allottedMinutes,
      allottedTime: allottedMinutes,
      durationMinutes: allottedMinutes,
    },
    totalQuestions,
    totalMarks,
    sections: normalizedSections,
    updatedAt: nowIso,
  };

  const currentMap = readStoredMap();
  const nextMap = {
    ...currentMap,
    [cfg.dayKey]: paperRecord,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(DOJO_DAY_PAPERS_STORAGE_KEY, JSON.stringify(nextMap));
      saveDayAnswerKey(cfg.dayNumber, extractedKeyMap);
      window.dispatchEvent(
        new CustomEvent(DOJO_DAY_PAPER_EVENT, {
          detail: { dayKey: cfg.dayKey, updatedAt: nowIso },
        })
      );
    } catch (err) {
      console.warn("Failed to persist Dojo day paper:", err);
    }
  }

  return paperRecord;
}

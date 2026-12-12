import { getDefaultDayPaper } from "./defaultDayPapers.js";

export const TRAINEE_ANSWER_KEY_STORAGE_KEY = "ntf_trainee_answer_keys_v1";
export const TRAINEE_ANSWER_KEY_EVENT = "ntf:trainee-answer-keys-updated";
export const PASSING_PERCENTAGE_THRESHOLD = 80;

export const DEFAULT_ANSWER_KEYS = {
  day1: {
    1: "B",
    2: "C",
    3: "B",
    4: "A",
    5: "C",
    6: "C",
    7: "A",
    8: "A",
    9: "B",
    10: "A",
    11: "D",
    12: "C",
    13: "A",
    15: "B",
    16: "B",
    17: "A",
    18: "D",
    19: "C",
    20: "C",
  },
  day2: {
    1: "C",
    2: "C",
    3: "A",
    4: "C",
    5: "A",
    6: "A",
    7: "B",
    8: "C",
    9: "A",
    10: "B",
    11: "C",
    12: "D",
    13: "D",
    14: "D",
    15: "D",
    16: "C",
    17: "D",
    18: "B",
    19: "D",
    20: "D",
  },
};

export const normalizeDayKey = (dayInput) => {
  const match = String(dayInput ?? "1").match(/([12])/);
  return match ? `day${match[1]}` : "day1";
};

export const getAnswerKeysMap = () => {
  const base = {
    day1: { ...DEFAULT_ANSWER_KEYS.day1 },
    day2: { ...DEFAULT_ANSWER_KEYS.day2 },
  };
  if (typeof window === "undefined") return base;
  try {
    const raw = localStorage.getItem(TRAINEE_ANSWER_KEY_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return base;
    if ("day3" in parsed) {
      const cleaned = {
        day1: { ...base.day1, ...(parsed.day1 || {}) },
        day2: { ...base.day2, ...(parsed.day2 || {}) },
      };
      localStorage.setItem(TRAINEE_ANSWER_KEY_STORAGE_KEY, JSON.stringify(cleaned));
      return cleaned;
    }
    return {
      day1: { ...base.day1, ...(parsed.day1 || {}) },
      day2: { ...base.day2, ...(parsed.day2 || {}) },
    };
  } catch {
    return base;
  }
};

export const saveDayAnswerKey = (dayNumber, keyMap) => {
  const dayKey = normalizeDayKey(dayNumber);
  const current = getAnswerKeysMap();
  const next = {
    ...current,
    [dayKey]: { ...keyMap },
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(TRAINEE_ANSWER_KEY_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent(TRAINEE_ANSWER_KEY_EVENT, {
          detail: { dayKey, updatedAt: new Date().toISOString() },
        })
      );
    } catch (err) {
      console.warn("Failed to persist trainee answer keys:", err);
    }
  }
  return next;
};

export const resetDayAnswerKey = (dayNumber) => {
  const dayKey = normalizeDayKey(dayNumber);
  return saveDayAnswerKey(dayNumber, { ...DEFAULT_ANSWER_KEYS[dayKey] });
};

/**
 * Evaluates a trainee's submitted answers against the stored answer key for that day
 * using the strict 80% passing rule.
 */
export const evaluateTraineeExam = (dayNumber, sectionsInput = null, answers = {}) => {
  const dayKey = normalizeDayKey(dayNumber);
  const dayType = dayKey === "day3" ? "DAY_3" : dayKey === "day2" ? "DAY_2" : "DAY_1";
  const sections =
    Array.isArray(sectionsInput) && sectionsInput.length > 0
      ? sectionsInput
      : getDefaultDayPaper(dayType).sections;

  const answerKey = getAnswerKeysMap()[dayKey] || {};
  const allQuestions = sections.flatMap((s) => s.questions || []);

  let totalQuestions = 0;
  let correctCount = 0;
  let answeredCount = 0;

  allQuestions.forEach((q) => {
    const qNum = q.number ?? q.questionNumber;
    const options = Array.isArray(q.options) ? q.options : [];
    const expectedRaw =
      answerKey[qNum] ?? answerKey[String(qNum)] ?? q.correctOption ?? null;

    // Only evaluate gradable MCQ questions that have options and an answer key entry
    if (options.length === 0 || expectedRaw === null || expectedRaw === undefined || expectedRaw === "") {
      return;
    }

    totalQuestions += 1;

    const ans =
      answers[qNum] !== undefined ? answers[qNum] : answers[String(qNum)];
    const hasAnswer = ans !== undefined && ans !== null && String(ans).trim() !== "";
    if (!hasAnswer) return;

    answeredCount += 1;

    const selectedOpt =
      options[Number(ans)] || options.find((o) => String(o.id) === String(ans));
    const expectedStr = String(expectedRaw).trim().toUpperCase();

    const isCorrect =
      String(ans).trim().toUpperCase() === expectedStr ||
      (selectedOpt &&
        (String(selectedOpt.label || "").trim().toUpperCase() === expectedStr ||
          String(selectedOpt.id ?? "").trim().toUpperCase() === expectedStr));

    if (isCorrect) {
      correctCount += 1;
    }
  });

  const wrongOrUnansweredCount = Math.max(0, totalQuestions - correctCount);
  const scorePercentage =
    totalQuestions > 0
      ? Number(((correctCount / totalQuestions) * 100).toFixed(2))
      : 0;
  const passed = totalQuestions > 0 && scorePercentage >= PASSING_PERCENTAGE_THRESHOLD;

  return {
    totalQuestions,
    correctCount,
    wrongOrUnansweredCount,
    answeredCount,
    score: correctCount,
    maxScore: totalQuestions,
    percentage: scorePercentage,
    passed,
    status: passed ? "PASSED" : "FAILED",
    passThreshold: PASSING_PERCENTAGE_THRESHOLD,
  };
};

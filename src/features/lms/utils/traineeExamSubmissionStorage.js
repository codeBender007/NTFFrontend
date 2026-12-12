import { getDefaultDayPaper } from "./defaultDayPapers.js";
import { getTraineeIdentityTokens } from "./traineePaperLockUtils.js";
import { mergeBackendUsersWithTrainees } from "./traineeUtils.js";
import {
  PASSING_PERCENTAGE_THRESHOLD,
  evaluateTraineeExam,
  getAnswerKeysMap,
  normalizeDayKey,
} from "./traineeAnswerKeyStorage.js";
import { getStoredDojoDayPaper } from "@/features/dojoTrainer/utils/dojoDayPapersStorage.js";

export const EXAM_SUBMISSION_STORAGE_KEY = "ntf_trainee_exam_submissions_v1";
export const TRAINEE_SUBMISSION_EVENT = "ntf:trainee-submissions-updated";

export function readExamSubmissionMap() {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(EXAM_SUBMISSION_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeExamSubmissionMap(map) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(EXAM_SUBMISSION_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(
      new CustomEvent(TRAINEE_SUBMISSION_EVENT, {
        detail: { updatedAt: new Date().toISOString() },
      })
    );
  } catch (err) {
    console.warn("Failed to persist trainee exam submissions:", err);
  }
}

/**
 * Strips token prefixes like "key:", "pay:", "tid:", "uid:", "pay_" to get a comparable ID.
 */
function stripIdPrefixes(val) {
  return String(val ?? "")
    .trim()
    .replace(/^(key|pay|tid|uid|email|trn):/i, "")
    .replace(/^pay_/i, "")
    .trim();
}

/**
 * Builds a lookup map from any trainee identity token/ID to the trainee's profile
 * from Dojo Management records (plus any extra live backend users passed in).
 */
function buildTraineeDirectoryLookup(extraUsers = []) {
  const localTrainees = mergeBackendUsersWithTrainees([]);
  const allTrainees = [
    ...localTrainees,
    ...(Array.isArray(extraUsers) ? extraUsers : []),
  ];
  const byToken = new Map();

  allTrainees.forEach((t) => {
    if (!t || typeof t !== "object") return;
    const tokens = getTraineeIdentityTokens(t);
    tokens.forEach((tok) => {
      if (!byToken.has(tok)) byToken.set(tok, t);
      const stripped = stripIdPrefixes(tok).toLowerCase();
      if (stripped && !byToken.has(stripped)) {
        byToken.set(stripped, t);
      }
    });
    [t.traineeId, t.trainee_id, t.payCode, t.paycode, t.id, t.backendUserId].forEach(
      (rawId) => {
        const clean = stripIdPrefixes(rawId).toLowerCase();
        if (clean && !byToken.has(clean)) {
          byToken.set(clean, t);
        }
      }
    );
  });

  return byToken;
}

function resolveTraineeFromDirectory(byToken, candidates = []) {
  for (const cand of candidates) {
    if (!cand) continue;
    const raw = String(cand).trim().toLowerCase();
    if (byToken.has(raw)) return byToken.get(raw);
    const stripped = stripIdPrefixes(raw).toLowerCase();
    if (stripped && byToken.has(stripped)) return byToken.get(stripped);
  }
  return null;
}

function resolveDisplayTraineeName(sub, matchedTrainee) {
  const candidates = [
    sub?.traineeName,
    sub?.empName,
    sub?.emp_name,
    sub?.name,
    matchedTrainee?.empName,
    matchedTrainee?.emp_name,
    matchedTrainee?.name,
  ];
  for (const c of candidates) {
    const clean = String(c ?? "").trim();
    if (clean && clean.toLowerCase() !== "trainee") {
      return clean;
    }
  }
  return "Unknown Trainee";
}

function resolveCanonicalTraineeId(sub, matchedTrainee, fallbackToken = "") {
  const candidates = [
    matchedTrainee?.payCode,
    matchedTrainee?.traineeId,
    sub?.payCode,
    sub?.traineeId,
    stripIdPrefixes(fallbackToken).toUpperCase(),
  ];
  for (const c of candidates) {
    const clean = String(c ?? "").trim();
    if (clean && clean !== "—" && !/^TRAINEE_\d+/i.test(clean)) {
      return clean;
    }
  }
  return (
    String(sub?.traineeId || "").trim() ||
    stripIdPrefixes(fallbackToken).toUpperCase() ||
    "—"
  );
}

/**
 * Checks whether a submission record belongs to the given trainee user
 * across all identifier formats (tokens, payCode, traineeId, id, empName).
 */
function doesSubmissionMatchUser(sub, bucketKey, user, userTokens, userStrippedIds) {
  if (!sub || typeof sub !== "object") return false;

  // 1. Direct bucketKey match
  const strippedBucket = stripIdPrefixes(bucketKey).toLowerCase();
  if (userTokens.includes(bucketKey) || (strippedBucket && userStrippedIds.has(strippedBucket))) {
    return true;
  }

  // 2. traineeTokens array match
  const candTokens = Array.isArray(sub.traineeTokens) ? sub.traineeTokens : [];
  if (
    candTokens.some((ct) => {
      const s = stripIdPrefixes(ct).toLowerCase();
      return userTokens.includes(ct) || (s && userStrippedIds.has(s));
    })
  ) {
    return true;
  }

  // 3. Normalized ID fields match (handles PAY_TRN-009 vs TRN-009, numeric id, etc.)
  const subIds = [sub.traineeId, sub.trainee_id, sub.payCode, sub.paycode, sub.id]
    .map((v) => stripIdPrefixes(v).toLowerCase())
    .filter((v) => v && v !== "—");
  if (subIds.some((id) => userStrippedIds.has(id))) {
    return true;
  }

  // 4. Normalized full name match (fallback if IDs differed)
  const userNameNorm = String(
    user?.empName || user?.emp_name || user?.name || user?.username || ""
  )
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  const subNameNorm = String(sub.traineeName || sub.empName || sub.name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (
    userNameNorm &&
    subNameNorm &&
    userNameNorm !== "trainee" &&
    subNameNorm !== "trainee" &&
    subNameNorm !== "unknown trainee" &&
    userNameNorm === subNameNorm
  ) {
    return true;
  }

  return false;
}

function isSubmissionEvaluated(sub) {
  if (!sub || typeof sub !== "object") return false;
  if (sub.isEvaluated === true || sub.isEvaluationLocked === true) return true;
  const st = String(sub.evaluationStatus || sub.status || "").trim().toUpperCase();
  return st === "EVALUATED" || st === "PUBLISHED" || st === "PASSED" || st === "FAILED";
}

/**
 * Returns { 1: submission|null, 2: submission|null, 3: submission|null } for a trainee.
 * Scans all buckets and always prefers an Evaluated record over any stale Pending Review record.
 */
export function getAllSavedSubmissionsForUser(user) {
  const map = readExamSubmissionMap();
  const tokens = getTraineeIdentityTokens(user);
  const strippedIds = new Set([
    ...tokens.map((t) => stripIdPrefixes(t).toLowerCase()),
    ...[user?.payCode, user?.paycode, user?.traineeId, user?.trainee_id, user?.id]
      .map((v) => stripIdPrefixes(v).toLowerCase()),
  ].filter((v) => v && v !== "—"));

  const result = { 1: null, 2: null, 3: null };

  [1, 2, 3].forEach((d) => {
    const dayKey = `day${d}`;
    const matches = [];

    Object.entries(map).forEach(([bucketKey, bucket]) => {
      if (!bucket || typeof bucket !== "object") return;
      const candidate = bucket[dayKey];
      if (!candidate || typeof candidate !== "object") return;
      if (doesSubmissionMatchUser(candidate, bucketKey, user, tokens, strippedIds)) {
        matches.push(candidate);
      }
    });

    if (matches.length === 0) return;

    matches.sort((a, b) => {
      const aEval = isSubmissionEvaluated(a) ? 1 : 0;
      const bEval = isSubmissionEvaluated(b) ? 1 : 0;
      if (aEval !== bEval) return bEval - aEval;
      return String(b.evaluatedAt || b.submittedAt || "").localeCompare(
        String(a.evaluatedAt || a.submittedAt || "")
      );
    });

    const best = matches[0];
    const bestEval = isSubmissionEvaluated(best);
    result[d] = {
      ...best,
      isEvaluated: bestEval,
      isEvaluationLocked: bestEval || Boolean(best.isEvaluationLocked),
    };
  });

  return result;
}

/**
 * Persists ONE canonical exam submission per trainee per training day
 * under PENDING_REVIEW status (without releasing final Pass/Fail).
 */
export function savePendingTraineeSubmission(
  user,
  dayNumber,
  {
    paperTitle,
    submissionType = "Manual",
    answers = {},
    sections = null,
    participantInfo = null,
  }
) {
  const map = readExamSubmissionMap();
  const dayKey = normalizeDayKey(dayNumber);
  const tokens = getTraineeIdentityTokens(user);
  const byToken = buildTraineeDirectoryLookup();
  const matchedTrainee = resolveTraineeFromDirectory(byToken, [
    ...tokens,
    user?.payCode,
    user?.traineeId,
    user?.id,
  ]);

  const traineeName = resolveDisplayTraineeName(
    {
      traineeName:
        user?.empName ||
        user?.emp_name ||
        user?.name ||
        user?.fullName ||
        user?.full_name ||
        user?.username ||
        participantInfo?.participantName,
    },
    matchedTrainee
  );

  const traineeId = resolveCanonicalTraineeId(
    {
      payCode: user?.payCode ?? user?.paycode ?? participantInfo?.empCode,
      traineeId: user?.traineeId ?? user?.trainee_id ?? user?.id,
    },
    matchedTrainee,
    tokens[0] || ""
  );

  const canonicalBucketKey = `trn:${traineeId.toLowerCase()}`;
  const submissionId = `${canonicalBucketKey}__${dayKey}`;
  const autoEvaluation = evaluateTraineeExam(dayNumber, sections, answers);

  const record = {
    submissionId,
    dayNumber: Number(dayNumber) || 1,
    dayKey,
    paperTitle: paperTitle || `Day ${dayNumber} Question Paper`,
    traineeName,
    traineeId,
    traineeTokens: Array.from(new Set([...tokens, canonicalBucketKey])),
    submittedAt: new Date().toISOString(),
    submissionType,
    answers: answers && typeof answers === "object" ? answers : {},
    sections: Array.isArray(sections) ? sections : null,
    evaluationStatus: "PENDING_REVIEW",
    isEvaluated: false,
    autoEvaluation,
    questionMarks: null,
    remarks: "",
    evaluatedBy: null,
    evaluatedAt: null,
    score: null,
    maxScore: null,
    percentage: null,
    passed: null,
    status: "PENDING_REVIEW",
  };

  // Remove any legacy duplicate entries for the same trainee & day
  const strippedSet = new Set(
    [...tokens, traineeId]
      .map((t) => stripIdPrefixes(t).toLowerCase())
      .filter(Boolean)
  );
  Object.keys(map).forEach((bucketKey) => {
    const strippedBucket = stripIdPrefixes(bucketKey).toLowerCase();
    if (
      bucketKey !== canonicalBucketKey &&
      (tokens.includes(bucketKey) || strippedSet.has(strippedBucket)) &&
      map[bucketKey]?.[dayKey]
    ) {
      delete map[bucketKey][dayKey];
      if (Object.keys(map[bucketKey]).length === 0) {
        delete map[bucketKey];
      }
    }
  });

  // Store exactly ONE canonical record per trainee per day
  map[canonicalBucketKey] = {
    ...(map[canonicalBucketKey] || {}),
    [dayKey]: record,
  };

  writeExamSubmissionMap(map);
  return record;
}

/**
 * Returns a deduplicated list of all trainee submissions (at most one per trainee per day),
 * resolving real trainee names and canonical IDs from Dojo Management / live user records.
 */
export function listAllTraineeSubmissions(extraUsers = []) {
  const map = readExamSubmissionMap();
  const byToken = buildTraineeDirectoryLookup(extraUsers);
  const seen = new Map();

  Object.entries(map).forEach(([token, dayObj]) => {
    if (!dayObj || typeof dayObj !== "object") return;
    Object.entries(dayObj).forEach(([dayKey, sub]) => {
      if (!sub || typeof sub !== "object") return;

      const matchedTrainee = resolveTraineeFromDirectory(byToken, [
        ...(Array.isArray(sub.traineeTokens) ? sub.traineeTokens : []),
        sub.traineeId,
        sub.payCode,
        token,
      ]);

      const resolvedId = resolveCanonicalTraineeId(sub, matchedTrainee, token);
      const resolvedName = resolveDisplayTraineeName(sub, matchedTrainee);
      const dayNum =
        Number(sub.dayNumber) || Number(String(dayKey).replace("day", "")) || 1;

      // Deduplicate by canonical traineeId (or submittedAt fallback) + dayKey
      const idNorm = stripIdPrefixes(resolvedId).toLowerCase();
      const dedupeKey =
        idNorm && idNorm !== "—"
          ? `${idNorm}__day${dayNum}`
          : `${String(sub.submittedAt || token)}__day${dayNum}`;

      const candidate = {
        ...sub,
        submissionId: sub.submissionId || `trn:${idNorm}__day${dayNum}`,
        traineeName: resolvedName,
        traineeId: resolvedId,
        dayKey: `day${dayNum}`,
        dayNumber: dayNum,
      };

      const existing = seen.get(dedupeKey);
      if (!existing) {
        seen.set(dedupeKey, candidate);
      } else if (
        (!existing.isEvaluated && candidate.isEvaluated) ||
        (existing.isEvaluated === candidate.isEvaluated &&
          String(candidate.submittedAt || "") > String(existing.submittedAt || ""))
      ) {
        seen.set(dedupeKey, candidate);
      }
    });
  });

  return Array.from(seen.values()).sort((a, b) =>
    String(b.submittedAt || "").localeCompare(String(a.submittedAt || ""))
  );
}

/**
 * Resolves the sections and initial per-question marks (pre-checked against Answer Key)
 * for a trainee submission when opened by the Dojo Trainer.
 */
export function prepareSubmissionForReview(submission) {
  const dayNumber = Number(submission?.dayNumber) || 1;
  const dayKey = normalizeDayKey(dayNumber);
  const dayType = dayKey === "day3" ? "DAY_3" : dayKey === "day2" ? "DAY_2" : "DAY_1";

  const sections =
    Array.isArray(submission?.sections) && submission.sections.length > 0
      ? submission.sections
      : getStoredDojoDayPaper(dayType)?.sections || getDefaultDayPaper(dayType).sections;

  const answerKey = getAnswerKeysMap()[dayKey] || {};
  const answers =
    submission?.answers && typeof submission.answers === "object"
      ? submission.answers
      : {};

  const initialMarks = {};
  const autoCorrectMap = {};

  sections.forEach((sec) => {
    (sec.questions || []).forEach((q) => {
      const qNum = q.number ?? q.questionNumber;
      const options = Array.isArray(q.options) ? q.options : [];
      const maxQMarks = Number(q.marks) || 1;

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
        ? options[Number(ans)] || options.find((o) => String(o.id) === String(ans))
        : null;

      const isAutoCorrect = Boolean(
        expectedUpper &&
          options.length > 0 &&
          hasAnswer &&
          (String(ans).trim().toUpperCase() === expectedUpper ||
            (selectedOpt &&
              (String(selectedOpt.label || "").trim().toUpperCase() ===
                expectedUpper ||
                String(selectedOpt.id ?? "").trim().toUpperCase() ===
                  expectedUpper)))
      );

      autoCorrectMap[qNum] = isAutoCorrect;

      const savedMark =
        submission?.questionMarks?.[qNum] ?? submission?.questionMarks?.[String(qNum)];
      if (savedMark !== undefined && savedMark !== null) {
        initialMarks[qNum] = Number(savedMark);
      } else {
        initialMarks[qNum] = isAutoCorrect ? maxQMarks : 0;
      }
    });
  });

  return { sections, answerKey, initialMarks, autoCorrectMap };
}

/**
 * Finalizes and publishes a Dojo Trainer's evaluation to localStorage so it appears on /trainee.
 */
export function publishTraineeEvaluation(
  submission,
  { questionMarks = {}, remarks = "", evaluatedBy = "Dojo Trainer" }
) {
  if (submission?.isEvaluated || submission?.isEvaluationLocked) {
    return submission;
  }

  const dayNumber = Number(submission?.dayNumber) || 1;
  const dayKey = normalizeDayKey(dayNumber);
  const { sections, answerKey } = prepareSubmissionForReview(submission);

  let totalQuestions = 0;
  let maxScore = 0;
  let score = 0;
  let correctCount = 0;

  sections.forEach((sec) => {
    (sec.questions || []).forEach((q) => {
      const qNum = q.number ?? q.questionNumber;
      const options = Array.isArray(q.options) ? q.options : [];
      const expectedRaw =
        answerKey[qNum] ?? answerKey[String(qNum)] ?? q.correctOption ?? null;
      const isGradable =
        options.length > 0 &&
        expectedRaw !== null &&
        expectedRaw !== undefined &&
        expectedRaw !== "";
      const savedMark =
        questionMarks[qNum] ?? questionMarks[String(qNum)] ?? 0;

      if (!isGradable && Number(savedMark) === 0) {
        return;
      }

      const qMax = Number(q.marks) || 1;
      const awarded = Math.max(0, Math.min(qMax, Number(savedMark) || 0));

      totalQuestions += 1;
      maxScore += qMax;
      score += awarded;
      if (awarded > 0) {
        correctCount += 1;
      }
    });
  });

  const wrongOrUnansweredCount = Math.max(0, totalQuestions - correctCount);
  const percentage =
    maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(2)) : 0;
  const passed = maxScore > 0 && percentage >= PASSING_PERCENTAGE_THRESHOLD;

  const canonicalId = String(submission?.traineeId || "—").trim();
  const canonicalBucketKey = `trn:${stripIdPrefixes(canonicalId).toLowerCase()}`;

  const updatedRecord = {
    ...submission,
    submissionId: `${canonicalBucketKey}__${dayKey}`,
    sections,
    questionMarks,
    remarks: String(remarks || "").trim(),
    evaluatedBy: String(evaluatedBy || "Dojo Trainer"),
    evaluatedAt: new Date().toISOString(),
    evaluationStatus: "EVALUATED",
    isEvaluated: true,
    isEvaluationLocked: true,
    totalQuestions,
    correctCount,
    wrongOrUnansweredCount,
    score,
    maxScore,
    percentage,
    passed,
    status: passed ? "PASSED" : "FAILED",
    passThreshold: PASSING_PERCENTAGE_THRESHOLD,
  };

  const map = readExamSubmissionMap();
  const byToken = buildTraineeDirectoryLookup();
  const matchedTrainee = resolveTraineeFromDirectory(byToken, [
    ...(Array.isArray(submission?.traineeTokens) ? submission.traineeTokens : []),
    submission?.traineeId,
    submission?.payCode,
    canonicalId,
  ]);
  const resolvedTokens = Array.from(
    new Set([
      ...(Array.isArray(submission?.traineeTokens) ? submission.traineeTokens : []),
      ...(matchedTrainee ? getTraineeIdentityTokens(matchedTrainee) : []),
      canonicalBucketKey,
    ])
  );
  const strippedSet = new Set(
    [...resolvedTokens, canonicalId]
      .map((t) => stripIdPrefixes(t).toLowerCase())
      .filter((v) => v && v !== "—")
  );
  const targetSubmittedAt = submission?.submittedAt ? String(submission.submittedAt) : "";

  const finalizedRecord = {
    ...updatedRecord,
    traineeTokens: resolvedTokens,
  };

  // Remove ALL legacy/duplicate buckets matching this trainee, tokens, or submission timestamp on dayKey
  Object.keys(map).forEach((bucketKey) => {
    const entry = map[bucketKey]?.[dayKey];
    if (!entry || bucketKey === canonicalBucketKey) return;

    const strippedBucket = stripIdPrefixes(bucketKey).toLowerCase();
    const entryId = stripIdPrefixes(entry.traineeId || entry.payCode).toLowerCase();
    const sameTimestamp =
      targetSubmittedAt && String(entry.submittedAt || "") === targetSubmittedAt;
    const sameId =
      resolvedTokens.includes(bucketKey) ||
      strippedSet.has(strippedBucket) ||
      (entryId && strippedSet.has(entryId));

    if (sameTimestamp || sameId) {
      delete map[bucketKey][dayKey];
      if (Object.keys(map[bucketKey]).length === 0) {
        delete map[bucketKey];
      }
    }
  });

  map[canonicalBucketKey] = {
    ...(map[canonicalBucketKey] || {}),
    [dayKey]: finalizedRecord,
  };

  writeExamSubmissionMap(map);
  return finalizedRecord;
}

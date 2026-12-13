import { resolveTraineeId } from "@/features/lms/utils/traineeUtils.js";

export const PRACTICAL_EVALUATION_STORAGE_KEY = "ntf_day3_practical_evaluations_v1";
export const PRACTICAL_EVALUATION_EVENT = "ntf-day3-practical-evaluations-updated";

export const getTraineeEvaluationKey = (trainee) => {
  if (!trainee || typeof trainee !== "object") return "";
  const resolved = resolveTraineeId(trainee);
  if (resolved) return String(resolved).trim();
  const fallback =
    trainee.id ??
    trainee.userId ??
    trainee.user_id ??
    trainee.employeeId ??
    trainee.employee_id ??
    trainee.empId ??
    trainee.empCode ??
    trainee.email;
  return fallback !== undefined && fallback !== null ? String(fallback).trim() : "";
};

export const getPracticalEvaluationMap = () => {
  try {
    const raw = window.localStorage.getItem(PRACTICAL_EVALUATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const collectCandidateKeys = (trainee) => {
  if (!trainee || typeof trainee !== "object") return [];
  const rawValues = [
    resolveTraineeId(trainee),
    trainee.traineeId,
    trainee.trainee_id,
    trainee.payCode,
    trainee.paycode,
    trainee.pay_code,
    trainee.id,
    trainee.backendUserId,
    trainee.userId,
    trainee.user_id,
    trainee.employeeId,
    trainee.employee_id,
    trainee.empId,
    trainee.empCode,
  ];
  const keys = new Set();
  rawValues.forEach((v) => {
    if (v === undefined || v === null) return;
    const str = String(v).trim();
    if (!str) return;
    keys.add(str.toLowerCase());
    const stripped = str.replace(/^trn[-_\s]*/i, "");
    if (stripped) {
      keys.add(stripped.toLowerCase());
      if (/^\d+$/.test(stripped)) {
        keys.add(`trn-${stripped}`.toLowerCase());
        keys.add(`trn${stripped}`.toLowerCase());
      }
    }
  });
  return Array.from(keys);
};

export const getTraineePracticalEvaluation = (trainee, map = getPracticalEvaluationMap()) => {
  if (!trainee || !map || typeof map !== "object") return null;
  const directKey = getTraineeEvaluationKey(trainee);
  if (directKey && map[directKey] && typeof map[directKey] === "object") {
    return map[directKey];
  }

  const candidateKeys = collectCandidateKeys(trainee);
  const targetName = String(
    trainee.empName || trainee.emp_name || trainee.name || ""
  )
    .trim()
    .toLowerCase();

  for (const [entryKey, entry] of Object.entries(map)) {
    if (!entry || typeof entry !== "object") continue;
    const entryKeys = [
      entryKey,
      entry.traineeId,
      entry.payCode,
      entry.empId,
    ]
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
      .map((v) => String(v).trim().toLowerCase());

    if (
      candidateKeys.some(
        (ck) =>
          entryKeys.includes(ck) ||
          entryKeys.some((ek) => ek.replace(/^trn[-_\s]*/i, "") === ck)
      )
    ) {
      return entry;
    }

    const entryName = String(
      entry.empName || entry.traineeName || entry.details?.name || ""
    )
      .trim()
      .toLowerCase();
    if (targetName && entryName && entryName === targetName) {
      return entry;
    }
  }

  return null;
};

export const saveTraineePracticalEvaluation = (trainee, payload, supervisorName = "Supervisor") => {
  const key = getTraineeEvaluationKey(trainee);
  if (!key) return getPracticalEvaluationMap();

  const currentMap = getPracticalEvaluationMap();
  const existing = currentMap[key];
  // One-time submission lock: once submitted, do not overwrite
  if (existing && (existing.isPracticalSubmitted || existing.submittedAt)) {
    return currentMap;
  }

  const nowIso = new Date().toISOString();
  const resolvedEmpName =
    trainee?.empName || trainee?.name || payload?.details?.name || "Trainee";

  const nextMap = {
    ...currentMap,
    [key]: {
      traineeId: key,
      payCode: trainee?.payCode || key,
      empName: resolvedEmpName,
      traineeName: resolvedEmpName,
      details: payload?.details || {},
      rows: Array.isArray(payload?.rows) ? payload.rows : [],
      isPracticalSubmitted: true,
      practicalStatus: "Submitted",
      submittedBy: supervisorName || "Supervisor",
      submittedAt: nowIso,
      updatedAt: nowIso,
    },
  };

  try {
    window.localStorage.setItem(PRACTICAL_EVALUATION_STORAGE_KEY, JSON.stringify(nextMap));
    window.dispatchEvent(new CustomEvent(PRACTICAL_EVALUATION_EVENT, { detail: { key } }));
  } catch {
    // Ignore storage quota / private mode failures
  }

  return nextMap;
};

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

export const getTraineePracticalEvaluation = (trainee, map = getPracticalEvaluationMap()) => {
  const key = getTraineeEvaluationKey(trainee);
  if (!key || !map || typeof map !== "object") return null;
  const entry = map[key];
  return entry && typeof entry === "object" ? entry : null;
};

export const saveTraineePracticalEvaluation = (trainee, payload, supervisorName = "Supervisor") => {
  const key = getTraineeEvaluationKey(trainee);
  if (!key) return getPracticalEvaluationMap();

  const currentMap = getPracticalEvaluationMap();
  const existing = currentMap[key];
  const nowIso = new Date().toISOString();

  const nextMap = {
    ...currentMap,
    [key]: {
      traineeId: key,
      traineeName: trainee?.name || payload?.details?.name || "Trainee",
      details: payload?.details || {},
      rows: Array.isArray(payload?.rows) ? payload.rows : [],
      submittedBy: supervisorName || "Supervisor",
      submittedAt: existing?.submittedAt || nowIso,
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

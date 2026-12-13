/**
 * Shared storage & event synchronization for Supervisor-controlled daily question paper
 * unlock permissions across Day 1, Day 2, and Day 3 training.
 */

export const TRAINEE_PAPER_UNLOCK_STORAGE_KEY = "ntf_trainee_paper_unlocks_v1";
export const TRAINEE_PAPER_UNLOCK_EVENT = "ntf:trainee-paper-unlock-updated";

export const normalizeUnlockDayKey = (dayInput) => {
  if (dayInput === null || dayInput === undefined) return "day1";
  const match = String(dayInput).match(/([123])/);
  if (match) return `day${match[1]}`;
  return "day1";
};

/**
 * Extracts all deterministic identity tokens for matching a trainee across
 * Supervisor Portal records and logged-in Trainee Portal sessions.
 */
export const getTraineeIdentityTokens = (trainee = {}) => {
  if (!trainee || typeof trainee !== "object") return [];
  const tokens = [];
  const pushToken = (prefix, raw) => {
    if (raw === null || raw === undefined) return;
    const clean = String(raw).trim().toLowerCase();
    if (!clean || clean === "undefined" || clean === "null") return;
    const token = `${prefix}:${clean}`;
    if (!tokens.includes(token)) {
      tokens.push(token);
    }
  };

  const pushIdVariants = (raw) => {
    if (raw === null || raw === undefined) return;
    const clean = String(raw).trim().toLowerCase();
    if (!clean || clean === "undefined" || clean === "null") return;
    const stripped = clean.replace(/^trn[-_\s]*/i, "");
    if (stripped && /^\d+$/.test(stripped)) {
      pushToken("num", stripped);
    }
  };

  pushToken("key", trainee.traineeKey);
  pushToken("pay", trainee.payCode ?? trainee.paycode);
  pushToken("tid", trainee.traineeId ?? trainee.trainee_id);
  pushToken("uid", trainee.backendUserId ?? trainee.userId ?? trainee.id);
  pushToken("email", trainee.email);
  pushIdVariants(trainee.payCode ?? trainee.paycode);
  pushIdVariants(trainee.traineeId ?? trainee.trainee_id);

  return tokens;
};

export const getTraineePaperUnlockMap = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(TRAINEE_PAPER_UNLOCK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const saveTraineePaperUnlockMap = (mapObj) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      TRAINEE_PAPER_UNLOCK_STORAGE_KEY,
      JSON.stringify(mapObj || {})
    );
    window.dispatchEvent(
      new CustomEvent(TRAINEE_PAPER_UNLOCK_EVENT, {
        detail: { updatedAt: new Date().toISOString() },
      })
    );
  } catch (err) {
    console.warn("Failed to persist trainee paper unlock permissions:", err);
  }
};

/**
 * Returns the unlock record `{ unlocked, unlockedAt, unlockedBy }` for a trainee and day (1, 2, or 3).
 * Defaults to locked (`unlocked: false`).
 */
export const getTraineeDayUnlockState = (
  trainee,
  dayNumber = 1,
  unlockMap = null
) => {
  const dayKey = normalizeUnlockDayKey(dayNumber);
  const map = unlockMap || getTraineePaperUnlockMap();
  const tokens = getTraineeIdentityTokens(trainee);

  for (const token of tokens) {
    const entry = map[token];
    if (entry && entry[dayKey] && entry[dayKey].unlocked === true) {
      return {
        unlocked: true,
        unlockedAt: entry[dayKey].unlockedAt || null,
        unlockedBy: entry[dayKey].unlockedBy || "Supervisor",
      };
    }
  }

  return {
    unlocked: false,
    unlockedAt: null,
    unlockedBy: null,
  };
};

export const isTraineeDayPaperUnlocked = (
  trainee,
  dayNumber = 1,
  unlockMap = null
) => getTraineeDayUnlockState(trainee, dayNumber, unlockMap).unlocked;

/**
 * Updates lock/unlock permission for one or more trainees on a specific training day (1, 2, or 3).
 */
export const setTraineesDayPaperUnlock = (
  trainees = [],
  dayNumber = 1,
  unlocked = true,
  supervisorName = "Supervisor"
) => {
  const dayKey = normalizeUnlockDayKey(dayNumber);
  const map = { ...getTraineePaperUnlockMap() };
  const nowIso = new Date().toISOString();

  (Array.isArray(trainees) ? trainees : [trainees]).forEach((trainee) => {
    const tokens = getTraineeIdentityTokens(trainee);
    tokens.forEach((token) => {
      const existing = map[token] && typeof map[token] === "object" ? map[token] : {};
      map[token] = {
        ...existing,
        [dayKey]: unlocked
          ? {
              unlocked: true,
              unlockedAt: nowIso,
              unlockedBy: String(supervisorName || "Supervisor"),
            }
          : {
              unlocked: false,
              lockedAt: nowIso,
              lockedBy: String(supervisorName || "Supervisor"),
            },
      };
    });
  });

  saveTraineePaperUnlockMap(map);
  return map;
};

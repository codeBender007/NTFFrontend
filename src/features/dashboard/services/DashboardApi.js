import api from "../../../api/axios.js";
import { getToken } from "../../auth/utils/authStorage.js";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

const CHART_CACHE_TTL_MS = 60_000; // 1 min fresh
const CHART_STALE_TTL_MS = 300_000; // 5 min stale-while-revalidate window
const MAX_CHART_CACHE_ENTRIES = 60;
const SESSION_CACHE_PREFIX = "ntf_dash_charts_v2:";
const MAX_SESSION_CACHE_ENTRIES = 18;
const chartResponseCache = new Map();
const normalizedChartCache = new Map();
const inFlightRequests = new Map();

const getSessionCacheKey = () => {
  try {
    const token = getToken() || "anon";
    const suffix = String(token).slice(-12);
    return `${SESSION_CACHE_PREFIX}${suffix}`;
  } catch {
    return `${SESSION_CACHE_PREFIX}anon`;
  }
};

const hydrateNormalizedCacheFromSession = () => {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    const raw = window.sessionStorage.getItem(getSessionCacheKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    const now = Date.now();
    Object.entries(parsed).forEach(([key, entry]) => {
      if (
        entry &&
        typeof entry.ts === "number" &&
        now - entry.ts < CHART_STALE_TTL_MS &&
        !normalizedChartCache.has(key)
      ) {
        normalizedChartCache.set(key, entry);
      }
    });
  } catch {
    // Ignore storage/JSON errors
  }
};

const persistNormalizedCacheToSession = () => {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    const now = Date.now();
    const entries = [];
    normalizedChartCache.forEach((entry, key) => {
      if (entry && now - entry.ts < CHART_STALE_TTL_MS) {
        entries.push([key, entry]);
      }
    });
    const recent = entries.slice(-MAX_SESSION_CACHE_ENTRIES);
    window.sessionStorage.setItem(
      getSessionCacheKey(),
      JSON.stringify(Object.fromEntries(recent))
    );
  } catch {
    // Ignore quota/storage errors
  }
};

hydrateNormalizedCacheFromSession();

const buildChartCacheKey = (endpoint, params = {}) => {
  const sorted = Object.keys(params || {})
    .sort()
    .reduce((acc, k) => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== "") {
        acc[k] = params[k];
      }
      return acc;
    }, {});
  return `${endpoint}:${JSON.stringify(sorted)}`;
};

const setBoundedMapEntry = (map, key, entry) => {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_CHART_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, entry);
};

const raceWithSignal = (promise, signal) => {
  if (!signal) return promise;
  if (signal.aborted) {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    abortErr.code = "ERR_CANCELED";
    return Promise.reject(abortErr);
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      abortErr.code = "ERR_CANCELED";
      reject(abortErr);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
};

const cachedChartGet = async (endpoint, params = {}, config = {}) => {
  const forceRefresh = config?.forceRefresh === true;
  const signal = config?.signal;
  const cacheKey = buildChartCacheKey(endpoint, params);

  if (!forceRefresh) {
    const cached = chartResponseCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CHART_CACHE_TTL_MS) {
      return raceWithSignal(Promise.resolve(cached.value), signal);
    }

    const inFlight = inFlightRequests.get(cacheKey);
    if (inFlight) {
      return raceWithSignal(inFlight, signal);
    }
  }

  const requestConfig = { ...config };
  delete requestConfig.forceRefresh;
  delete requestConfig.signal;

  const requestPromise = api
    .get(endpoint, {
      timeout: 45000,
      ...requestConfig,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(requestConfig.headers || {}),
      },
      params,
    })
    .then((response) => {
      setBoundedMapEntry(chartResponseCache, cacheKey, {
        ts: Date.now(),
        value: response,
      });
      return response;
    })
    .finally(() => {
      if (inFlightRequests.get(cacheKey) === requestPromise) {
        inFlightRequests.delete(cacheKey);
      }
    });

  inFlightRequests.set(cacheKey, requestPromise);
  return raceWithSignal(requestPromise, signal);
};

const DashboardApi = {
  clearCache: () => {
    chartResponseCache.clear();
    normalizedChartCache.clear();
    if (typeof window !== "undefined" && window.sessionStorage) {
      try {
        window.sessionStorage.removeItem(getSessionCacheKey());
      } catch {
        // Ignore storage errors
      }
    }
  },

  /**
   * Synchronously reads cached normalized chart data (fresh or within SWR window).
   * Returns `{ data, isStale }` or `null`.
   */
  getCachedNormalizedChart: (chartKey, params = {}) => {
    const cacheKey = buildChartCacheKey(chartKey, params);
    let cached = normalizedChartCache.get(cacheKey);
    if (!cached) {
      hydrateNormalizedCacheFromSession();
      cached = normalizedChartCache.get(cacheKey);
    }
    if (!cached) return null;
    const age = Date.now() - cached.ts;
    if (age >= CHART_STALE_TTL_MS) {
      normalizedChartCache.delete(cacheKey);
      return null;
    }
    return {
      data: cached.value,
      isStale: age >= CHART_CACHE_TTL_MS,
    };
  },

  /**
   * Stores normalized chart data in the bounded SWR cache.
   */
  setCachedNormalizedChart: (chartKey, params = {}, data) => {
    const cacheKey = buildChartCacheKey(chartKey, params);
    setBoundedMapEntry(normalizedChartCache, cacheKey, {
      ts: Date.now(),
      value: data,
    });
    persistNormalizedCacheToSession();
  },

  /**
   * GET /api/v1/dashboard/daily-manpower
   * Daily Manpower chart data (actual vs present vs ManpowerRequirements).
   */
  getDailyManpower: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/daily-manpower", params, config),

  /**
   * GET /api/v1/dashboard/monthly-attrition
   * Monthly Attrition chart data computed from users.leavingDate.
   */
  getMonthlyAttrition: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/monthly-attrition", params, config),

  /**
   * GET /api/v1/dashboard/daily-salary
   * Daily Salary Distribution chart data computed from user salary/HRA & attendance logs.
   */
  getDailySalary: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/daily-salary", params, config),

  /**
   * GET /api/v1/dashboard/daily-absenteeism
   * Daily Absenteeism chart data & today's absent count/percentage out of active users.
   */
  getDailyAbsenteeism: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/daily-absenteeism", params, config),

  /**
   * GET /api/v1/dashboard/skill-level-distribution
   * Skill Level Distribution chart data (actual vs present headcount by skill level).
   */
  getSkillLevelDistribution: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/skill-level-distribution", params, config),

  /**
   * GET /api/v1/dashboard/gender-distribution
   * Gender Distribution chart data & headcount breakdown from users table.
   */
  getGenderDistribution: (params = {}, config = {}) =>
    cachedChartGet("/dashboard/gender-distribution", params, config),
};

export default DashboardApi;

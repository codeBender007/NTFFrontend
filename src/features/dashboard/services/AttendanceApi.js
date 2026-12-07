import api from "../../../api/axios.js";
import { getToken } from "../../auth/utils/authStorage.js";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

const RESPONSE_CACHE_TTL_MS = 60_000;
const RESPONSE_STALE_TTL_MS = 300_000;
const MAX_CACHE_ENTRIES = 40;
const SESSION_CACHE_PREFIX = "ntf_att_cache_v1:";
const MAX_SESSION_ENTRIES = 16;
const responseCache = new Map();
const inFlightRequests = new Map();

const getSessionCacheKey = () => {
  try {
    const token = getToken() || "anon";
    return `${SESSION_CACHE_PREFIX}${String(token).slice(-12)}`;
  } catch {
    return `${SESSION_CACHE_PREFIX}anon`;
  }
};

const hydrateFromSession = () => {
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
        now - entry.ts < RESPONSE_STALE_TTL_MS &&
        !responseCache.has(key)
      ) {
        responseCache.set(key, entry);
      }
    });
  } catch {
    // Ignore storage/JSON errors
  }
};

const persistToSession = () => {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  try {
    const now = Date.now();
    const entries = [];
    responseCache.forEach((entry, key) => {
      if (entry && now - entry.ts < RESPONSE_STALE_TTL_MS) {
        entries.push([key, entry]);
      }
    });
    window.sessionStorage.setItem(
      getSessionCacheKey(),
      JSON.stringify(Object.fromEntries(entries.slice(-MAX_SESSION_ENTRIES)))
    );
  } catch {
    // Ignore quota/storage errors
  }
};

hydrateFromSession();

const stableParamsKey = (endpoint, params = {}) => {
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

const cachedGet = async (endpoint, params, config, fetcher) => {
  const forceRefresh = config?.forceRefresh === true;
  const signal = config?.signal;
  const cacheKey = stableParamsKey(endpoint, params);

  if (!forceRefresh) {
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < RESPONSE_CACHE_TTL_MS) {
      return raceWithSignal(Promise.resolve(cached.value), signal);
    }

    const inFlight = inFlightRequests.get(cacheKey);
    if (inFlight) {
      return raceWithSignal(inFlight, signal);
    }
  }

  const requestPromise = fetcher()
    .then((response) => {
      const compactResponse = {
        data: response?.data,
        status: response?.status,
        headers: response?.headers || {},
      };
      if (responseCache.has(cacheKey)) {
        responseCache.delete(cacheKey);
      } else if (responseCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = responseCache.keys().next().value;
        if (oldestKey !== undefined) responseCache.delete(oldestKey);
      }
      responseCache.set(cacheKey, { ts: Date.now(), value: compactResponse });
      persistToSession();
      return compactResponse;
    })
    .finally(() => {
      if (inFlightRequests.get(cacheKey) === requestPromise) {
        inFlightRequests.delete(cacheKey);
      }
    });

  inFlightRequests.set(cacheKey, requestPromise);
  return raceWithSignal(requestPromise, signal);
};

const AttendanceApi = {
  clearCache: () => {
    responseCache.clear();
    if (typeof window !== "undefined" && window.sessionStorage) {
      try {
        window.sessionStorage.removeItem(getSessionCacheKey());
      } catch {
        // Ignore storage errors
      }
    }
  },

  /**
   * Synchronously reads a cached entry (within SWR window) if available.
   */
  getCachedResponse: (endpoint, params = {}) => {
    const cacheKey = stableParamsKey(endpoint, params);
    let cached = responseCache.get(cacheKey);
    if (!cached) {
      hydrateFromSession();
      cached = responseCache.get(cacheKey);
    }
    if (!cached) return null;
    const age = Date.now() - cached.ts;
    if (age >= RESPONSE_STALE_TTL_MS) {
      responseCache.delete(cacheKey);
      return null;
    }
    return {
      value: cached.value,
      isStale: age >= RESPONSE_CACHE_TTL_MS,
    };
  },

  /**
   * POST /api/v1/dashboard/attendance/upload-excel
   * Upload and process Attendance Muster Roll Excel/CSV file.
   */
  uploadExcel: async (formData, onUploadProgress, config = {}) => {
    const res = await api.post("/dashboard/attendance/upload-excel", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 120000,
      onUploadProgress,
      ...config,
    });
    AttendanceApi.clearCache();
    return res;
  },

  /**
   * GET /api/v1/dashboard/attendance/
   * List matched employee attendance summary records with hierarchy, shift, date, and pagination filters.
   * Requests include_daily_logs=true by default so dailyLogs (AttendanceDayCell[]) are available.
   */
  getAttendance: (params = {}, config = {}) => {
    const resolvedParams = {
      include_daily_logs: true,
      limit: 25,
      ...params,
    };
    return cachedGet("/dashboard/attendance/", resolvedParams, config, () =>
      api.get("/dashboard/attendance/", {
        timeout: 45000,
        ...config,
        headers: {
          ...NO_CACHE_HEADERS,
          ...(config.headers || {}),
        },
        params: resolvedParams,
      })
    );
  },

  /**
   * GET /api/v1/dashboard/attendance/logs
   * List daily date-wise attendance logs for matched users.
   */
  getLogs: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/logs", {
      timeout: 45000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params: {
        limit: 1000,
        ...params,
      },
    }),

  /**
   * Fetches all paginated daily attendance logs up to completion so no employee/date cells are truncated.
   */
  getAllLogs: async (params = {}, config = {}) => {
    const pageLimit = 1000;
    let skip = 0;
    const allItems = [];

    for (let page = 0; page < 20; page += 1) {
      const response = await AttendanceApi.getLogs(
        {
          ...params,
          skip,
          limit: pageLimit,
        },
        config
      );
      const data = response?.data;
      const items = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.logs)
            ? data.logs
            : Array.isArray(data?.data)
              ? data.data
              : [];

      allItems.push(...items);

      const total = Number(data?.total);
      if (items.length < pageLimit || (Number.isFinite(total) && allItems.length >= total)) {
        break;
      }
      skip += pageLimit;
    }

    return allItems;
  },

  /**
   * GET /api/v1/dashboard/attendance/analytics
   * Fetch Attendance Dashboard KPIs and graph datasets (matched users only).
   */
  getAnalytics: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/analytics", {
      timeout: 45000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params,
    }),

  /**
   * GET /api/v1/dashboard/attendance/summary
   * Fetch aggregated Attendance KPI summary counts (matched users only).
   */
  getSummary: (params = {}, config = {}) =>
    cachedGet("/dashboard/attendance/summary", params, config, () =>
      api.get("/dashboard/attendance/summary", {
        timeout: 30000,
        ...config,
        headers: {
          ...NO_CACHE_HEADERS,
          ...(config.headers || {}),
        },
        params,
      })
    ),

  /**
   * GET /api/v1/dashboard/attendance/periods
   * List all uploaded attendance periods with matched and unmatched counts.
   */
  getPeriods: (params = {}, config = {}) =>
    cachedGet("/dashboard/attendance/periods", params, config, () =>
      api.get("/dashboard/attendance/periods", {
        timeout: 30000,
        ...config,
        headers: {
          ...NO_CACHE_HEADERS,
          ...(config.headers || {}),
        },
        params,
      })
    ),

  /**
   * GET /api/v1/dashboard/attendance/unmatched
   * List logged unmatched employee paycode records from UnmappedAttendanceEmployees.
   */
  getUnmatched: (params = {}, config = {}) => {
    const resolvedParams = {
      limit: 25,
      ...params,
    };
    return cachedGet("/dashboard/attendance/unmatched", resolvedParams, config, () =>
      api.get("/dashboard/attendance/unmatched", {
        timeout: 30000,
        ...config,
        headers: {
          ...NO_CACHE_HEADERS,
          ...(config.headers || {}),
        },
        params: resolvedParams,
      })
    );
  },

  /**
   * POST /api/v1/dashboard/attendance/unmatched/sync
   * Re-sync PENDING unmatched records whose payCode now exists in Users.
   */
  syncUnmatched: async (paramsOrPayload = {}, config = {}) => {
    const payCode =
      typeof paramsOrPayload === "string"
        ? paramsOrPayload
        : paramsOrPayload?.pay_code ?? paramsOrPayload?.payCode;
    const res = await api.post("/dashboard/attendance/unmatched/sync", null, {
      timeout: 30000,
      ...config,
      params: {
        ...(payCode ? { pay_code: payCode } : {}),
        ...(config.params || {}),
      },
    });
    AttendanceApi.clearCache();
    return res;
  },

  /**
   * PATCH /api/v1/dashboard/attendance/unmatched/{unmapped_id}
   * Update status or remarks of an unmatched attendance record (PENDING / IGNORED / SYNCED).
   */
  updateUnmatched: async (unmappedId, payload = {}, config = {}) => {
    const res = await api.patch(`/dashboard/attendance/unmatched/${unmappedId}`, payload, {
      timeout: 30000,
      ...config,
    });
    AttendanceApi.clearCache();
    return res;
  },
};

export default AttendanceApi;

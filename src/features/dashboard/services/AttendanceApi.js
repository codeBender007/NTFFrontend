import api from "../../../api/axios.js";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

const AttendanceApi = {
  /**
   * POST /api/v1/dashboard/attendance/upload-excel
   * Upload and process Attendance Muster Roll Excel/CSV file.
   */
  uploadExcel: (formData, onUploadProgress, config = {}) =>
    api.post("/dashboard/attendance/upload-excel", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 120000,
      onUploadProgress,
      ...config,
    }),

  /**
   * GET /api/v1/dashboard/attendance/
   * List matched employee attendance summary records with hierarchy, shift, and date filters.
   * Requests include_daily_logs=true by default so dailyLogs (AttendanceDayCell[]) are available.
   */
  getAttendance: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params: {
        include_daily_logs: true,
        limit: 500,
        ...params,
      },
    }),

  /**
   * GET /api/v1/dashboard/attendance/logs
   * List daily date-wise attendance logs for matched users.
   */
  getLogs: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/logs", {
      timeout: 15000,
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
      timeout: 15000,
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
    api.get("/dashboard/attendance/summary", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params,
    }),

  /**
   * GET /api/v1/dashboard/attendance/periods
   * List all uploaded attendance periods with matched and unmatched counts.
   */
  getPeriods: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/periods", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params,
    }),

  /**
   * GET /api/v1/dashboard/attendance/unmatched
   * List logged unmatched employee paycode records from UnmappedAttendanceEmployees.
   */
  getUnmatched: (params = {}, config = {}) =>
    api.get("/dashboard/attendance/unmatched", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params: {
        limit: 500,
        ...params,
      },
    }),

  /**
   * POST /api/v1/dashboard/attendance/unmatched/sync
   * Re-sync PENDING unmatched records whose payCode now exists in Users.
   */
  syncUnmatched: (paramsOrPayload = {}, config = {}) => {
    const payCode =
      typeof paramsOrPayload === "string"
        ? paramsOrPayload
        : paramsOrPayload?.pay_code ?? paramsOrPayload?.payCode;
    return api.post("/dashboard/attendance/unmatched/sync", null, {
      timeout: 30000,
      ...config,
      params: {
        ...(payCode ? { pay_code: payCode } : {}),
        ...(config.params || {}),
      },
    });
  },

  /**
   * PATCH /api/v1/dashboard/attendance/unmatched/{unmapped_id}
   * Update status or remarks of an unmatched attendance record (PENDING / IGNORED / SYNCED).
   */
  updateUnmatched: (unmappedId, payload = {}, config = {}) =>
    api.patch(`/dashboard/attendance/unmatched/${unmappedId}`, payload, {
      timeout: 15000,
      ...config,
    }),
};

export default AttendanceApi;

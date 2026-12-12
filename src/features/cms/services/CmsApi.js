import api from "@/api/axios.js";

const normalizedBaseUrl = String(api.defaults.baseURL || "").replace(/\/+$/, "");
const CMS_BASE = normalizedBaseUrl.endsWith("/api/v1") ? "/cms" : "/api/v1/cms";

/**
 * Extracts a human-readable error message from FastAPI / Axios error responses.
 */
export const getCmsApiErrorMessage = (
  error,
  fallback = "Failed to communicate with CMS Defect Metrics service."
) => {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : "";
        const msg = item?.msg || "Invalid value";
        return field ? `${field}: ${msg}` : msg;
      })
      .join("; ");
  }
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
};

const CmsApi = {
  /** GET /api/v1/cms/defect-metrics */
  getDefectMetrics: async (params = {}, config = {}) => {
    const res = await api.get(`${CMS_BASE}/defect-metrics`, {
      ...config,
      params,
    });
    return res.data;
  },

  /** POST /api/v1/cms/defect-metrics */
  upsertDefectMetric: async (payload, config = {}) => {
    const res = await api.post(`${CMS_BASE}/defect-metrics`, payload, config);
    return res.data;
  },

  /** GET /api/v1/cms/defect-metrics/financial-years */
  getFinancialYears: async (config = {}) => {
    const res = await api.get(`${CMS_BASE}/defect-metrics/financial-years`, config);
    return res.data;
  },

  /** GET /api/v1/cms/defect-metrics/summary */
  getDefectMetricsSummary: async (params = {}, config = {}) => {
    const res = await api.get(`${CMS_BASE}/defect-metrics/summary`, {
      ...config,
      params,
    });
    return res.data;
  },

  /** GET /api/v1/cms/defect-metrics/{metric_id} */
  getDefectMetricById: async (metricId, config = {}) => {
    const res = await api.get(`${CMS_BASE}/defect-metrics/${metricId}`, config);
    return res.data;
  },

  /** PUT /api/v1/cms/defect-metrics/{metric_id} */
  updateDefectMetric: async (metricId, payload, config = {}) => {
    const res = await api.put(`${CMS_BASE}/defect-metrics/${metricId}`, payload, config);
    return res.data;
  },

  /** PATCH /api/v1/cms/defect-metrics/{metric_id} */
  patchDefectMetric: async (metricId, payload, config = {}) => {
    const res = await api.patch(`${CMS_BASE}/defect-metrics/${metricId}`, payload, config);
    return res.data;
  },

  /** DELETE /api/v1/cms/defect-metrics/{metric_id} */
  deleteDefectMetric: async (metricId, config = {}) => {
    const res = await api.delete(`${CMS_BASE}/defect-metrics/${metricId}`, config);
    return res.data;
  },

  /** POST /api/v1/cms/defect-metrics/bulk */
  bulkUpsertDefectMetrics: async (payload, config = {}) => {
    const res = await api.post(`${CMS_BASE}/defect-metrics/bulk`, payload, config);
    return res.data;
  },

  /** GET /api/v1/cms/man-related-defects */
  getManRelatedDefects: async (params = {}, config = {}) => {
    const res = await api.get(`${CMS_BASE}/man-related-defects`, {
      ...config,
      params,
    });
    return res.data;
  },

  /** POST /api/v1/cms/man-related-defects */
  upsertManRelatedDefect: async (payload, config = {}) => {
    const res = await api.post(`${CMS_BASE}/man-related-defects`, payload, config);
    return res.data;
  },

  /** GET /api/v1/cms/total-defects */
  getTotalDefects: async (params = {}, config = {}) => {
    const res = await api.get(`${CMS_BASE}/total-defects`, {
      ...config,
      params,
    });
    return res.data;
  },

  /** POST /api/v1/cms/total-defects */
  upsertTotalDefect: async (payload, config = {}) => {
    const res = await api.post(`${CMS_BASE}/total-defects`, payload, config);
    return res.data;
  },
};

export default CmsApi;

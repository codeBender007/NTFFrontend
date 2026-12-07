import api from "../../../api/axios.js";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

const RequirementApi = {
  /**
   * GET /api/v1/dashboard/requirements/
   * List yearly manpower & line requirement matrix records with cascading filters.
   */
  getRequirements: (params = {}, config = {}) =>
    api.get("/dashboard/requirements/", {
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
   * POST /api/v1/dashboard/requirements/
   * Create or upsert a yearly machine manpower requirement record.
   */
  createRequirement: (payload, config = {}) =>
    api.post("/dashboard/requirements/", payload, {
      timeout: 15000,
      ...config,
    }),

  /**
   * GET /api/v1/dashboard/requirements/years
   * Populate available calendar years for Requirement filtering & creation.
   */
  getYears: (params = {}, config = {}) =>
    api.get("/dashboard/requirements/years", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params,
    }),

  /**
   * GET /api/v1/dashboard/requirements/summary
   * Fetch aggregated monthly manpower requirement totals and department breakdowns.
   */
  getSummary: (params = {}, config = {}) =>
    api.get("/dashboard/requirements/summary", {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
      params,
    }),

  /**
   * GET /api/v1/dashboard/requirements/{requirement_id}
   * Fetch a single manpower requirement record by ID.
   */
  getRequirementById: (requirementId, config = {}) =>
    api.get(`/dashboard/requirements/${requirementId}`, {
      timeout: 15000,
      ...config,
      headers: {
        ...NO_CACHE_HEADERS,
        ...(config.headers || {}),
      },
    }),

  /**
   * PUT /api/v1/dashboard/requirements/{requirement_id}
   * Perform a full update of an existing manpower requirement record.
   */
  updateRequirement: (requirementId, payload, config = {}) =>
    api.put(`/dashboard/requirements/${requirementId}`, payload, {
      timeout: 15000,
      ...config,
    }),

  /**
   * PATCH /api/v1/dashboard/requirements/{requirement_id}
   * Partially update an existing manpower requirement record (e.g. inline month count, status, hierarchy).
   */
  patchRequirement: (requirementId, payload, config = {}) =>
    api.patch(`/dashboard/requirements/${requirementId}`, payload, {
      timeout: 15000,
      ...config,
    }),

  /**
   * DELETE /api/v1/dashboard/requirements/{requirement_id}
   * Delete a manpower requirement record by ID.
   */
  deleteRequirement: (requirementId, config = {}) =>
    api.delete(`/dashboard/requirements/${requirementId}`, {
      timeout: 15000,
      ...config,
    }),
};

export default RequirementApi;

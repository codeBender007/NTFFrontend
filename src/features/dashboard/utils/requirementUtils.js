import { matchesHierarchyFilterValue } from "@/utils/hierarchyCascade";
import { extractDateFilterBounds } from "@/utils/dateFilterUtils";

export const REQUIREMENT_MONTHS = [
  { key: "jan", label: "Jan" },
  { key: "feb", label: "Feb" },
  { key: "mar", label: "Mar" },
  { key: "apr", label: "Apr" },
  { key: "may", label: "May" },
  { key: "jun", label: "Jun" },
  { key: "jul", label: "Jul" },
  { key: "aug", label: "Aug" },
  { key: "sep", label: "Sep" },
  { key: "oct", label: "Oct" },
  { key: "nov", label: "Nov" },
  { key: "dec", label: "Dec" },
];

export const createEmptyMonthsMap = (defaultValue = 0) =>
  REQUIREMENT_MONTHS.reduce((acc, m) => {
    acc[m.key] = defaultValue;
    return acc;
  }, {});

const CURRENT_YEAR = new Date().getFullYear();

const toSafeString = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    return String(
      val.name ??
        val.departmentName ??
        val.department_name ??
        val.subDepartmentName ??
        val.sub_department_name ??
        val.lineName ??
        val.line_name ??
        val.machineName ??
        val.machine_name ??
        val.plantLocation ??
        val.plant_location ??
        val.plantName ??
        val.plant_name ??
        val.label ??
        ""
    ).trim();
  }
  return String(val).trim();
};

const toNullableId = (val) => {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : String(val).trim();
};

const toNullableInt = (val) => {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const num = Number(val);
  return Number.isFinite(num) && Number.isInteger(num) ? num : null;
};

const isNumericId = (val) => /^\d+$/.test(String(val ?? "").trim());

export const extractRequirementError = (
  err,
  fallback = "Unable to complete requirement request."
) => {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc.slice(1).join(".") : "";
        return field ? `${field}: ${item?.msg}` : item?.msg;
      })
      .filter(Boolean)
      .join("; ");
  }
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
};

export const unwrapApiData = (responseOrPayload) => {
  if (!responseOrPayload) return null;
  if (
    typeof responseOrPayload === "object" &&
    "data" in responseOrPayload &&
    ("status" in responseOrPayload || "headers" in responseOrPayload)
  ) {
    return responseOrPayload.data;
  }
  return responseOrPayload;
};

export const extractRequirementList = (responseOrPayload) => {
  const payload = unwrapApiData(responseOrPayload);
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  const candidateKeys = ["items", "requirements", "records", "data", "results", "rows"];
  for (const key of candidateKeys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  if (payload.data && typeof payload.data === "object") {
    for (const key of candidateKeys) {
      if (Array.isArray(payload.data[key])) return payload.data[key];
    }
  }
  return [];
};

/**
 * Normalizes a single backend Requirement record into the table matrix shape.
 */
export const normalizeRequirementRecord = (raw) => {
  if (!raw || typeof raw !== "object") return null;

  const plantObj = raw.plant && typeof raw.plant === "object" ? raw.plant : null;
  const deptObj =
    raw.department && typeof raw.department === "object" ? raw.department : null;
  const subDeptObj =
    raw.subDepartment && typeof raw.subDepartment === "object"
      ? raw.subDepartment
      : raw.sub_department && typeof raw.sub_department === "object"
        ? raw.sub_department
        : null;
  const lineObj = raw.line && typeof raw.line === "object" ? raw.line : null;
  const machineObj =
    raw.machine && typeof raw.machine === "object" ? raw.machine : null;

  const monthsSource =
    (raw.months && typeof raw.months === "object" && raw.months) ||
    (raw.monthly_requirements &&
      typeof raw.monthly_requirements === "object" &&
      raw.monthly_requirements) ||
    (raw.monthlyRequirements &&
      typeof raw.monthlyRequirements === "object" &&
      raw.monthlyRequirements) ||
    {};

  const months = {};
  REQUIREMENT_MONTHS.forEach(({ key, label }) => {
    const candidate =
      raw[key] ??
      raw[label] ??
      raw[label.toUpperCase()] ??
      monthsSource[key] ??
      monthsSource[label] ??
      0;
    const parsed = Number(candidate);
    months[key] = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  });

  const isInactive =
    raw.is_active === false ||
    raw.active === false ||
    String(raw.status || "").trim().toLowerCase() === "inactive";

  return {
    id: raw.id ?? raw.requirement_id ?? raw.requirementId,
    plant:
      toSafeString(raw.plantLocation ?? raw.plant_location) ||
      toSafeString(raw.plantName ?? raw.plant_name) ||
      toSafeString(plantObj) ||
      (typeof raw.plant === "string" ? raw.plant.trim() : ""),
    plantId: toNullableId(raw.plantId ?? raw.plant_id ?? plantObj?.id),
    department:
      toSafeString(raw.departmentName ?? raw.department_name) ||
      toSafeString(deptObj) ||
      (typeof raw.department === "string" ? raw.department.trim() : ""),
    departmentId: toNullableId(raw.departmentId ?? raw.department_id ?? deptObj?.id),
    subDepartment:
      toSafeString(raw.subDepartmentName ?? raw.sub_department_name) ||
      toSafeString(subDeptObj) ||
      (typeof raw.subDepartment === "string"
        ? raw.subDepartment.trim()
        : typeof raw.sub_department === "string"
          ? raw.sub_department.trim()
          : ""),
    subDepartmentId: toNullableId(
      raw.subDepartmentId ?? raw.sub_department_id ?? subDeptObj?.id
    ),
    line:
      toSafeString(raw.lineName ?? raw.line_name) ||
      toSafeString(lineObj) ||
      (typeof raw.line === "string" ? raw.line.trim() : ""),
    lineId: toNullableId(raw.lineId ?? raw.line_id ?? lineObj?.id),
    machine:
      toSafeString(raw.machineName ?? raw.machine_name) ||
      toSafeString(machineObj) ||
      (typeof raw.machine === "string" ? raw.machine.trim() : ""),
    machineId: toNullableId(raw.machineId ?? raw.machine_id ?? machineObj?.id),
    year:
      Number(raw.year ?? raw.calendar_year ?? raw.calendarYear) || CURRENT_YEAR,
    status: isInactive ? "Inactive" : "Active",
    ...months,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
    raw,
  };
};

/**
 * Extracts and sorts calendar years from GET /api/v1/dashboard/requirements/years.
 */
export const normalizeRequirementYears = (responseOrPayload) => {
  const payload = unwrapApiData(responseOrPayload);
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.years)
      ? payload.years
      : Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

  const yearSet = new Set();
  rawList.forEach((entry) => {
    const val =
      typeof entry === "object" && entry !== null
        ? entry.year ?? entry.value ?? entry.label
        : entry;
    const num = Number(val);
    if (Number.isFinite(num) && num >= 2000 && num <= 2100) {
      yearSet.add(num);
    }
  });

  return Array.from(yearSet).sort((a, b) => a - b);
};

/**
 * Normalizes aggregated monthly totals and department breakdowns from
 * GET /api/v1/dashboard/requirements/summary.
 */
export const normalizeRequirementSummary = (
  responseOrPayload,
  rowsForContext = []
) => {
  const raw = unwrapApiData(responseOrPayload);
  const payload =
    raw?.summary && typeof raw.summary === "object"
      ? raw.summary
      : raw?.data && typeof raw.data === "object" && !Array.isArray(raw.data)
        ? raw.data
        : raw || {};

  const monthlyRaw =
    payload.monthly_totals ??
    payload.monthlyTotals ??
    payload.months ??
    payload.month_totals ??
    payload;

  const monthlyTotals = createEmptyMonthsMap(0);
  REQUIREMENT_MONTHS.forEach(({ key, label }) => {
    const val =
      monthlyRaw?.[key] ??
      monthlyRaw?.[label] ??
      monthlyRaw?.[label.toUpperCase()] ??
      payload?.[key];
    const num = Number(val);
    monthlyTotals[key] = Number.isFinite(num) && num >= 0 ? num : 0;
  });

  const hasApiMonthly =
    REQUIREMENT_MONTHS.some(
      ({ key, label }) =>
        monthlyRaw?.[key] !== undefined ||
        monthlyRaw?.[label] !== undefined ||
        payload?.[key] !== undefined
    );

  if (!hasApiMonthly && Array.isArray(rowsForContext) && rowsForContext.length > 0) {
    rowsForContext.forEach((row) => {
      REQUIREMENT_MONTHS.forEach(({ key }) => {
        monthlyTotals[key] += Number(row?.[key]) || 0;
      });
    });
  }

  // Normalize department breakdown (supports array or dictionary map)
  const rawDeptBreakdown =
    payload.department_breakdown ??
    payload.departmentBreakdown ??
    payload.departments ??
    payload.by_department ??
    payload.byDepartment;

  let departmentBreakdown = [];
  if (Array.isArray(rawDeptBreakdown)) {
    departmentBreakdown = rawDeptBreakdown
      .map((item) => {
        const name = toSafeString(
          item?.department_name ??
            item?.departmentName ??
            item?.department ??
            item?.name ??
            "Unassigned"
        );
        const monthlySum = REQUIREMENT_MONTHS.reduce(
          (sum, m) => sum + (Number(item?.[m.key]) || 0),
          0
        );
        const total = Number(
          item?.total ??
            item?.total_requirement ??
            item?.totalRequirement ??
            item?.count ??
            item?.headcount ??
            monthlySum
        );
        const recordsCount = Number(
          item?.records ?? item?.record_count ?? item?.machines ?? item?.rows ?? 0
        );
        return {
          department: name || "Unassigned",
          total: Number.isFinite(total) ? total : 0,
          recordsCount: Number.isFinite(recordsCount) ? recordsCount : 0,
        };
      })
      .filter((d) => d.department);
  } else if (rawDeptBreakdown && typeof rawDeptBreakdown === "object") {
    departmentBreakdown = Object.entries(rawDeptBreakdown).map(([dept, val]) => {
      if (typeof val === "object" && val !== null) {
        const monthlySum = REQUIREMENT_MONTHS.reduce(
          (sum, m) => sum + (Number(val[m.key]) || 0),
          0
        );
        return {
          department: dept,
          total: Number(val.total ?? val.count ?? monthlySum) || 0,
          recordsCount: Number(val.records ?? val.record_count ?? 0) || 0,
        };
      }
      return {
        department: dept,
        total: Number(val) || 0,
        recordsCount: 0,
      };
    });
  }

  const monthValues = REQUIREMENT_MONTHS.map((m) => monthlyTotals[m.key] || 0);
  const annualTotalFromMonths = monthValues.reduce((sum, v) => sum + v, 0);
  const peakMonthly = monthValues.length > 0 ? Math.max(...monthValues) : 0;

  const totalRecordsRaw =
    payload.total_records ?? payload.totalRecords ?? payload.total_rows ?? payload.count;
  const totalRecords =
    totalRecordsRaw !== undefined && totalRecordsRaw !== null
      ? Number(totalRecordsRaw) || 0
      : rowsForContext.length;

  const activeRecordsRaw = payload.active_records ?? payload.activeRecords;
  const activeRecords =
    activeRecordsRaw !== undefined && activeRecordsRaw !== null
      ? Number(activeRecordsRaw) || 0
      : rowsForContext.filter((r) => r.status !== "Inactive").length;

  const totalRequirementRaw =
    payload.total_requirement ?? payload.totalRequirement ?? payload.grand_total;
  const totalRequirement =
    totalRequirementRaw !== undefined && totalRequirementRaw !== null
      ? Number(totalRequirementRaw) || 0
      : annualTotalFromMonths;

  return {
    totalRecords,
    activeRecords,
    inactiveRecords: Math.max(0, totalRecords - activeRecords),
    totalRequirement,
    peakMonthly,
    monthlyTotals,
    departmentBreakdown,
  };
};

const assignHierarchyQueryParam = (params, idKey, nameKey, rawVal, rawNameVal) => {
  const valStr = String(rawVal ?? "").trim();
  const nameStr = String(rawNameVal ?? "").trim();
  if (!valStr && !nameStr) return;

  if (valStr && isNumericId(valStr)) {
    params[idKey] = Number(valStr);
    if (nameStr) {
      params[nameKey] = nameStr;
    }
  } else if (nameStr || valStr) {
    params[nameKey] = nameStr || valStr;
  }
};

/**
 * Builds backend query params from Dashboard Filters & Year filter.
 */
export const buildRequirementQueryParams = ({
  filters = {},
  yearFilter = "",
  searchQuery = "",
} = {}) => {
  const params = {};

  if (yearFilter && isNumericId(yearFilter)) {
    params.year = Number(yearFilter);
  }

  assignHierarchyQueryParam(
    params,
    "plant_id",
    "plant",
    filters.plant,
    filters.plantName
  );
  assignHierarchyQueryParam(
    params,
    "department_id",
    "department",
    filters.department,
    filters.departmentName
  );
  assignHierarchyQueryParam(
    params,
    "sub_department_id",
    "sub_department",
    filters.subDepartment,
    filters.subDepartmentName
  );
  assignHierarchyQueryParam(
    params,
    "line_id",
    "line",
    filters.line,
    filters.lineName
  );
  assignHierarchyQueryParam(
    params,
    "machine_id",
    "machine",
    filters.machine,
    filters.machineName
  );

  const trimmedSearch = String(searchQuery || "").trim();
  if (trimmedSearch) {
    params.search = trimmedSearch;
  }

  return params;
};

/**
 * Builds POST / PUT payload from the Add / Edit Requirement modal form.
 */
export const buildRequirementPayload = (form = {}, existingRow = null) => {
  const baseMonths = existingRow
    ? REQUIREMENT_MONTHS.reduce((acc, m) => {
        acc[m.key] = Math.max(0, Number(existingRow[m.key]) || 0);
        return acc;
      }, {})
    : createEmptyMonthsMap(0);

  const monthKey = REQUIREMENT_MONTHS.some(
    (m) => m.key === String(form.month || "").trim().toLowerCase()
  )
    ? String(form.month).trim().toLowerCase()
    : "jan";

  const countVal = Math.max(0, Math.round(Number(form.requirementCount) || 0));
  baseMonths[monthKey] = countVal;

  const statusValue = form.status === "Inactive" ? "Inactive" : "Active";

  return {
    plant_id: toNullableInt(form.plantId),
    plant_name: String(form.plant || "").trim() || null,
    department_id: toNullableInt(form.departmentId),
    department_name: String(form.department || "").trim() || null,
    sub_department_id: toNullableInt(form.subDepartmentId),
    sub_department_name: String(form.subDepartment || "").trim() || null,
    line_id: toNullableInt(form.lineId),
    line_name: String(form.line || "").trim() || null,
    machine_id: toNullableInt(form.machineId),
    machine_name: String(form.machine || "").trim() || null,
    year: Number(form.year) || CURRENT_YEAR,
    status: statusValue,
    is_active: statusValue === "Active",
    ...baseMonths,
  };
};

/**
 * Client-side refinement filter over backend records (e.g. instant search or date-year bounds).
 */
export const filterRequirementRows = (
  rows = [],
  { searchQuery = "", filters = {}, yearFilter = "" } = {}
) => {
  const q = String(searchQuery || "").trim().toLowerCase();
  const { fromDate, toDate } = extractDateFilterBounds(filters);
  const fromYear = fromDate ? Number(fromDate.slice(0, 4)) : null;
  const toYear = toDate ? Number(toDate.slice(0, 4)) : null;

  return rows.filter((row) => {
    if (
      !matchesHierarchyFilterValue(
        [row.plant, row.plantId, row.plantLocation],
        filters.plant,
        filters.plantName
      )
    ) {
      return false;
    }
    if (
      !matchesHierarchyFilterValue(
        [row.department, row.departmentId],
        filters.department,
        filters.departmentName
      )
    ) {
      return false;
    }
    if (
      !matchesHierarchyFilterValue(
        [row.subDepartment, row.subDepartmentId],
        filters.subDepartment,
        filters.subDepartmentName
      )
    ) {
      return false;
    }
    if (
      !matchesHierarchyFilterValue(
        [row.line, row.lineId],
        filters.line,
        filters.lineName
      )
    ) {
      return false;
    }
    if (
      !matchesHierarchyFilterValue(
        [row.machine, row.machineId],
        filters.machine,
        filters.machineName
      )
    ) {
      return false;
    }

    if (yearFilter && Number(row.year) !== Number(yearFilter)) {
      return false;
    }

    if (fromYear && Number.isFinite(fromYear) && row.year && Number(row.year) < fromYear) {
      return false;
    }
    if (toYear && Number.isFinite(toYear) && row.year && Number(row.year) > toYear) {
      return false;
    }

    if (!q) return true;

    const searchable = [
      row.plant,
      row.department,
      row.subDepartment,
      row.line,
      row.machine,
      row.status,
      row.year,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchable.includes(q);
  });
};

import {
  extractPayloadData,
  formatAttendanceDateLabel,
} from "./attendanceUtils.js";

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const toNumber = (val, fallback = 0) => {
  if (val === null || val === undefined || val === "") return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const toNumberOrNull = (val) => {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const isNumericId = (val) => /^\d+$/.test(String(val ?? "").trim());

const assignHierarchyParams = (
  params,
  idKeys,
  nameKeys,
  rawValue,
  rawNameValue
) => {
  const valStr = String(rawValue ?? "").trim();
  const nameStr = String(rawNameValue ?? "").trim();
  if (!valStr && !nameStr) return;

  if (valStr && isNumericId(valStr)) {
    idKeys.forEach((k) => {
      params[k] = Number(valStr);
    });
    if (nameStr) {
      nameKeys.forEach((k) => {
        params[k] = nameStr;
      });
    }
  } else {
    const resolvedName = nameStr || valStr;
    if (resolvedName) {
      nameKeys.forEach((k) => {
        params[k] = resolvedName;
      });
    }
  }
};

/**
 * Returns YYYY-MM-DD bounds for the given reference month (defaults to current month).
 */
export const getCurrentMonthBounds = (referenceDate = new Date()) => {
  const safeDate =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const year = safeDate.getFullYear();
  const month = safeDate.getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, "0");
  const ddLast = String(daysInMonth).padStart(2, "0");

  return {
    year,
    month,
    daysInMonth,
    fromDate: `${year}-${mm}-01`,
    toDate: `${year}-${mm}-${ddLast}`,
  };
};

/**
 * Converts active Dashboard filter state into clean backend query params.
 * When `defaultToCurrentMonth` is true and no date filter is selected,
 * automatically scopes the query to the current month (1st through last day).
 */
export const buildDashboardChartQueryParams = (
  filters = {},
  { defaultToCurrentMonth = false, referenceDate = new Date() } = {}
) => {
  const params = {};

  assignHierarchyParams(
    params,
    ["plant_id", "plantId"],
    ["plant", "plantName"],
    filters.plant,
    filters.plantName
  );
  assignHierarchyParams(
    params,
    ["department_id", "departmentId"],
    ["department", "departmentName"],
    filters.department,
    filters.departmentName
  );
  assignHierarchyParams(
    params,
    ["sub_department_id", "subDepartmentId"],
    ["sub_department", "subDepartmentName"],
    filters.subDepartment,
    filters.subDepartmentName
  );
  assignHierarchyParams(
    params,
    ["line_id", "lineId"],
    ["line", "lineName"],
    filters.line,
    filters.lineName
  );
  assignHierarchyParams(
    params,
    ["machine_id", "machineId"],
    ["machine", "machineName"],
    filters.machine,
    filters.machineName
  );

  if (filters.shift && String(filters.shift).trim()) {
    params.shift = String(filters.shift).trim();
  }

  let startDate = String(filters.fromDate || filters.startDate || "").trim();
  let endDate = String(filters.toDate || filters.endDate || "").trim();
  const singleDate = String(filters.date || "").trim();

  let scopedMonthBounds = null;
  if (defaultToCurrentMonth && !startDate && !endDate && !singleDate) {
    scopedMonthBounds = getCurrentMonthBounds(referenceDate);
    startDate = scopedMonthBounds.fromDate;
    endDate = scopedMonthBounds.toDate;
  }

  if (startDate) {
    params.from_date = startDate;
  }
  if (endDate) {
    params.to_date = endDate;
  }
  if (singleDate && !startDate && !endDate) {
    params.date = singleDate;
  }

  if (filters.year && isNumericId(filters.year)) {
    params.year = Number(filters.year);
  } else if (scopedMonthBounds) {
    params.year = scopedMonthBounds.year;
  }

  if (filters.month && String(filters.month).trim()) {
    params.month = String(filters.month).trim();
  } else if (scopedMonthBounds) {
    params.month = scopedMonthBounds.month;
  }

  return params;
};

/**
 * Extracts a clean user-facing error message from an Axios/API error.
 */
export const extractDashboardApiError = (
  err,
  fallback = "Unable to load chart data."
) => {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length > 0) {
    const joined = detail
      .map((item) => item?.msg || "")
      .filter(Boolean)
      .join("; ");
    if (joined) return joined;
  }
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
};

const unwrapObject = (responseOrPayload) => {
  const raw = extractPayloadData(responseOrPayload);
  if (!raw || typeof raw !== "object") return raw;
  if (
    !Array.isArray(raw) &&
    raw.data &&
    typeof raw.data === "object" &&
    !Array.isArray(raw.data)
  ) {
    return raw.data;
  }
  return raw;
};

const extractSeriesArray = (responseOrPayload, candidateKeys = []) => {
  const raw = extractPayloadData(responseOrPayload);
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];

  const keys = [
    ...candidateKeys,
    "items",
    "chartData",
    "chart_data",
    "series",
    "records",
    "results",
    "rows",
    "data",
  ];

  for (const key of keys) {
    if (Array.isArray(raw[key])) return raw[key];
  }

  if (raw.data && typeof raw.data === "object") {
    for (const key of keys) {
      if (Array.isArray(raw.data[key])) return raw.data[key];
    }
  }

  return [];
};

const looksLikeDateString = (value) => {
  const str = String(value ?? "").trim();
  return (
    /^\d{4}-\d{2}-\d{2}/.test(str) ||
    /^\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?$/.test(str) ||
    /^\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:,?\s+\d{2,4})?$/i.test(str) ||
    /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{2,4})?$/i.test(str)
  );
};

const formatDateAxisLabel = (rawVal) => {
  if (rawVal === null || rawVal === undefined) return "";
  const str = String(rawVal).trim();
  if (!str) return "";
  if (looksLikeDateString(str)) {
    const normalized = normalizeCalendarDayKey(str);
    return normalized || formatAttendanceDateLabel(str) || str;
  }
  return str;
};

const formatMonthAxisLabel = (rawVal) => {
  if (rawVal === null || rawVal === undefined) return "";
  const str = String(rawVal).trim();
  if (!str) return "";

  const ymMatch = str.match(/^(\d{4})-(\d{2})$/);
  if (ymMatch) {
    const monthIdx = Number(ymMatch[2]) - 1;
    const shortName = MONTH_SHORT_NAMES[monthIdx];
    if (shortName) {
      return `${shortName} ${ymMatch[1].slice(2)}`;
    }
  }

  const numMonth = Number(str);
  if (/^\d{1,2}$/.test(str) && numMonth >= 1 && numMonth <= 12) {
    return MONTH_SHORT_NAMES[numMonth - 1];
  }

  return str;
};

/**
 * Computes a clean rounded Y-axis ceiling and tick marks for positive chart series.
 */
export const computeNiceAxisScale = (peakVal, minCeiling = 10, tickSteps = 5) => {
  const safePeak = Math.max(0, Number(peakVal) || 0);
  const rawCeiling = Math.max(minCeiling, safePeak);

  if (rawCeiling <= minCeiling) {
    const step = minCeiling / tickSteps;
    const ticks = Array.from({ length: tickSteps + 1 }, (_, idx) =>
      Math.round((minCeiling - idx * step) * 100) / 100
    );
    return { maxY: minCeiling, yTicks: ticks };
  }

  const magnitude = Math.pow(10, Math.floor(Math.log10(rawCeiling)));
  const fraction = rawCeiling / magnitude;
  let niceFactor = 10;
  if (fraction <= 1) niceFactor = 1;
  else if (fraction <= 1.2) niceFactor = 1.2;
  else if (fraction <= 1.5) niceFactor = 1.5;
  else if (fraction <= 2) niceFactor = 2;
  else if (fraction <= 2.5) niceFactor = 2.5;
  else if (fraction <= 3) niceFactor = 3;
  else if (fraction <= 4) niceFactor = 4;
  else if (fraction <= 5) niceFactor = 5;
  else if (fraction <= 6) niceFactor = 6;
  else if (fraction <= 8) niceFactor = 8;

  const maxY = niceFactor * magnitude;
  const ticks = Array.from({ length: tickSteps + 1 }, (_, idx) =>
    Math.round(((maxY * (tickSteps - idx)) / tickSteps) * 100) / 100
  );

  return { maxY, yTicks: ticks };
};

export const formatCompactRupeeLabel = (val, inThousands = false) => {
  const num = Number(val) || 0;
  if (inThousands) {
    const rounded = Number.isInteger(num)
      ? String(num)
      : num.toFixed(1).replace(/\.0$/, "");
    return `₹${rounded}k`;
  }
  if (num >= 1000) {
    const inK = (num / 1000).toFixed(1).replace(/\.0$/, "");
    return `₹${inK}k`;
  }
  return `₹${Math.round(num)}`;
};

const MONTH_NAME_TO_NUM = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * Normalizes various day strings ("2026-12-01", "01/12", "01 Dec", "Dec 01", "1")
 * into canonical DD/MM format so API rows align cleanly with calendar day slots.
 */
const normalizeCalendarDayKey = (rawDate, defaultMonth = null) => {
  const str = String(rawDate ?? "").trim();
  if (!str) return "";

  const dmSlash = str.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?$/);
  if (dmSlash) {
    return `${String(Number(dmSlash[1])).padStart(2, "0")}/${String(Number(dmSlash[2])).padStart(2, "0")}`;
  }

  const iso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${String(Number(iso[3])).padStart(2, "0")}/${String(Number(iso[2])).padStart(2, "0")}`;
  }

  const dayMon = str.match(/^(\d{1,2})\s+([A-Za-z]{3,})/);
  if (dayMon) {
    const mNum = MONTH_NAME_TO_NUM[dayMon[2].slice(0, 3).toLowerCase()];
    if (mNum) {
      return `${String(Number(dayMon[1])).padStart(2, "0")}/${String(mNum).padStart(2, "0")}`;
    }
  }

  const monDay = str.match(/^([A-Za-z]{3,})\s+(\d{1,2})(?:,?\s+\d{4})?$/);
  if (monDay) {
    const mNum = MONTH_NAME_TO_NUM[monDay[1].slice(0, 3).toLowerCase()];
    if (mNum) {
      return `${String(Number(monDay[2])).padStart(2, "0")}/${String(mNum).padStart(2, "0")}`;
    }
  }

  if (/^\d{1,2}$/.test(str) && defaultMonth) {
    return `${String(Number(str)).padStart(2, "0")}/${String(defaultMonth).padStart(2, "0")}`;
  }

  return str;
};

/**
 * Builds the full DD/MM day sequence for the active date range or current month.
 * Returns null when a single specific date filter is active.
 */
export const buildMonthDayLabels = (scopeOptions = {}) => {
  const {
    fromDate = "",
    toDate = "",
    date = "",
    referenceDate = new Date(),
  } = scopeOptions || {};

  if (date && !fromDate && !toDate) {
    return null;
  }

  const bounds = getCurrentMonthBounds(referenceDate);
  const startIso = String(fromDate || "").trim() || (!toDate ? bounds.fromDate : "");
  const endIso = String(toDate || "").trim() || (!fromDate ? bounds.toDate : "");

  const startMatch = startIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const endMatch = endIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!startMatch || !endMatch) {
    return Array.from({ length: bounds.daysInMonth }, (_, idx) => {
      const dd = String(idx + 1).padStart(2, "0");
      const mm = String(bounds.month).padStart(2, "0");
      return `${dd}/${mm}`;
    });
  }

  const startUtc = Date.UTC(
    Number(startMatch[1]),
    Number(startMatch[2]) - 1,
    Number(startMatch[3])
  );
  const endUtc = Date.UTC(
    Number(endMatch[1]),
    Number(endMatch[2]) - 1,
    Number(endMatch[3])
  );
  if (endUtc < startUtc) return [];

  const totalDays = Math.floor((endUtc - startUtc) / 86400000) + 1;
  if (totalDays > 62) return null;

  const labels = [];
  for (let i = 0; i < totalDays; i += 1) {
    const dt = new Date(startUtc + i * 86400000);
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    labels.push(`${dd}/${mm}`);
  }
  return labels;
};

const MAX_CHART_POINTS = 45;

/**
 * Downsamples high-density time-series data (> 45 points) into contiguous buckets
 * so large multi-month date ranges stay fast to render in SVG without DOM bloat.
 */
export const downsampleDailySeries = (items = [], maxPoints = MAX_CHART_POINTS) => {
  if (!Array.isArray(items) || items.length <= maxPoints) return items;

  const bucketSize = Math.ceil(items.length / maxPoints);
  const bucketed = [];

  for (let i = 0; i < items.length; i += bucketSize) {
    const slice = items.slice(i, i + bucketSize);
    const first = slice[0] || {};
    const last = slice[slice.length - 1] || first;

    const avgInt = (key) => {
      const valid = slice.filter(
        (item) => item?.hasData !== false && item?.[key] !== null && item?.[key] !== undefined
      );
      if (valid.length === 0) return null;
      return Math.round(
        valid.reduce((sum, item) => sum + (Number(item[key]) || 0), 0) / valid.length
      );
    };

    const avgFloat1 = (key) => {
      const vals = slice
        .filter((item) => item?.hasData !== false)
        .map((item) => item?.[key])
        .filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
      if (vals.length === 0) return null;
      const sum = vals.reduce((acc, v) => acc + Number(v), 0);
      return Math.round((sum / vals.length) * 10) / 10;
    };

    const bucketHasData = slice.some((item) => item?.hasData !== false);

    const merged = {
      ...first,
      hasData: bucketHasData,
      date:
        slice.length === 1 || first.date === last.date
          ? String(first.date || "")
          : `${first.date}-${last.date}`,
    };

    if ("actual" in first) merged.actual = avgInt("actual");
    if ("present" in first) merged.present = avgInt("present");
    if ("requirement" in first) merged.requirement = avgInt("requirement");
    if ("female" in first) merged.female = avgInt("female");
    if ("male" in first) merged.male = avgInt("male");
    if ("other" in first) merged.other = avgInt("other");
    if ("value" in first) {
      const validVals = slice.filter(
        (item) => item?.hasData !== false && item?.value !== null && item?.value !== undefined
      );
      if (validVals.length === 0) {
        merged.value = null;
        if ("inThousands" in first || "label" in first) {
          merged.label = "";
        }
      } else {
        const avgVal =
          Math.round(
            (validVals.reduce((sum, item) => sum + (Number(item.value) || 0), 0) /
              validVals.length) *
            10
          ) / 10;
        merged.value = avgVal;
        if ("inThousands" in first || "label" in first) {
          merged.label = formatCompactRupeeLabel(avgVal, Boolean(first.inThousands));
        }
      }
    }
    if ("percentage" in first) merged.percentage = avgFloat1("percentage");

    bucketed.push(merged);
  }

  return bucketed;
};

const filterItemsByIsoScope = (list = [], scopeOptions = {}) => {
  if (!Array.isArray(list) || list.length === 0) return [];
  const fromIso = String(scopeOptions?.fromDate || "").trim().slice(0, 10);
  const toIso = String(scopeOptions?.toDate || "").trim().slice(0, 10);
  const singleIso = String(scopeOptions?.date || "").trim().slice(0, 10);
  if (!fromIso && !toIso && !singleIso) return list;

  return list.filter((d) => {
    const rawIso = String(
      d?.isoDate ?? d?.iso_date ?? (typeof d?.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(d.date) ? d.date : "")
    )
      .trim()
      .slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawIso)) return true;
    if (singleIso && !fromIso && !toIso) return rawIso === singleIso;
    if (fromIso && rawIso < fromIso) return false;
    if (toIso && rawIso > toIso) return false;
    return true;
  });
};

const fillDailySeriesForDateRange = (
  items = [],
  buildEmptyEntry,
  scopeOptions = {}
) => {
  const bounds = getCurrentMonthBounds(scopeOptions?.referenceDate);
  const dayLabels = buildMonthDayLabels(scopeOptions);
  if (!dayLabels) return downsampleDailySeries(items);

  const byDay = new Map();
  items.forEach((item) => {
    const key = normalizeCalendarDayKey(item?.date, bounds.month);
    if (key) {
      byDay.set(key, { ...item, date: key, hasData: item?.hasData !== false });
    }
  });

  const filled = dayLabels.map((label) => byDay.get(label) || buildEmptyEntry(label));
  return downsampleDailySeries(filled);
};

/**
 * Normalizes GET /api/v1/dashboard/daily-manpower
 */
export const normalizeDailyManpowerData = (
  responseOrPayload,
  scopeOptions = {}
) => {
  const list = filterItemsByIsoScope(
    extractSeriesArray(responseOrPayload, [
      "dailyManpower",
      "daily_manpower",
      "manpower",
      "dailyTrend",
      "daily_trend",
    ]),
    scopeOptions
  );

  const mapped = list.map((d) => ({
    date:
      formatDateAxisLabel(
        d?.date ??
        d?.attendanceDate ??
        d?.attendance_date ??
        d?.day ??
        d?.label
      ) || "",
    actual: toNumber(
      d?.actual ??
      d?.actualCount ??
      d?.actual_count ??
      d?.allocated ??
      d?.totalUsers ??
      d?.total_users ??
      d?.totalEmployees ??
      d?.total_employees ??
      d?.headcount,
      0
    ),
    present: toNumber(
      d?.present ??
      d?.presentCount ??
      d?.present_count ??
      d?.presentUsers ??
      d?.present_users,
      0
    ),
    requirement: toNumber(
      d?.requirement ??
      d?.required ??
      d?.manpowerRequirement ??
      d?.manpower_requirement ??
      d?.manpowerRequirements ??
      d?.manpower_requirements ??
      d?.requiredCount ??
      d?.required_count ??
      d?.target,
      0
    ),
    hasData: true,
  }));

  return fillDailySeriesForDateRange(
    mapped,
    (dateLabel) => ({
      date: dateLabel,
      actual: null,
      present: null,
      requirement: null,
      hasData: false,
    }),
    scopeOptions
  );
};

/**
 * Normalizes GET /api/v1/dashboard/monthly-attrition
 */
export const normalizeMonthlyAttritionData = (responseOrPayload) => {
  const obj = unwrapObject(responseOrPayload);
  const src = obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};

  const list = extractSeriesArray(responseOrPayload, [
    "monthlyAttrition",
    "monthly_attrition",
    "attritionRate",
    "attrition_rate",
    "attrition",
    "months",
  ]);

  const items = list.map((d) => ({
    month:
      formatMonthAxisLabel(
        d?.month ??
        d?.monthName ??
        d?.month_name ??
        d?.monthLabel ??
        d?.month_label ??
        d?.period ??
        d?.label ??
        d?.date
      ) || "",
    value: toNumber(
      d?.value ??
      d?.count ??
      d?.employeesLeft ??
      d?.employees_left ??
      d?.leftCount ??
      d?.left_count ??
      d?.attritionCount ??
      d?.attrition_count ??
      d?.rate,
      0
    ),
  }));

  const summary = {
    totalEmployeesLeft: toNumberOrNull(
      src.totalEmployeesLeft ?? src.total_employees_left
    ),
    totalHeadcount: toNumberOrNull(
      src.totalHeadcount ?? src.total_headcount
    ),
    overallAttritionRate: toNumberOrNull(
      src.overallAttritionRate ?? src.overall_attrition_rate
    ),
  };

  return { items, summary };
};

/**
 * Normalizes GET /api/v1/dashboard/daily-salary
 */
export const normalizeDailySalaryData = (
  responseOrPayload,
  scopeOptions = {}
) => {
  const list = filterItemsByIsoScope(
    extractSeriesArray(responseOrPayload, [
      "dailySalary",
      "daily_salary",
      "salaryDistribution",
      "salary_distribution",
      "salary",
    ]),
    scopeOptions
  );

  const mapped = list.map((d) => {
    const explicitK =
      d?.salaryInThousands ??
      d?.salary_in_thousands ??
      d?.valueInK ??
      d?.value_in_k ??
      d?.amountInK ??
      d?.amount_in_k;
    const rawValue =
      explicitK !== undefined && explicitK !== null
        ? toNumber(explicitK, 0)
        : toNumber(
          d?.value ??
          d?.totalSalary ??
          d?.total_salary ??
          d?.dailySalary ??
          d?.daily_salary ??
          d?.totalPayout ??
          d?.total_payout ??
          d?.payout ??
          d?.salary ??
          d?.amount ??
          d?.cost,
          0
        );

    const dateText =
      formatDateAxisLabel(
        d?.date ??
        d?.attendanceDate ??
        d?.attendance_date ??
        d?.day ??
        d?.label
      ) || "";

    const rawTextLabel =
      d?.labelText ??
      d?.label_text ??
      d?.formatted ??
      d?.formattedAmount ??
      d?.formatted_amount ??
      (d?.label && d?.date && String(d.label) !== String(d.date) ? d.label : null);

    const inThousands =
      explicitK !== undefined && explicitK !== null
        ? true
        : typeof rawTextLabel === "string" && /k\s*$/i.test(rawTextLabel.trim());

    return {
      date: dateText,
      value: rawValue,
      inThousands,
      label: rawTextLabel
        ? String(rawTextLabel)
        : formatCompactRupeeLabel(rawValue, inThousands),
      hasData: true,
    };
  });

  const inThousandsMode = mapped.some((item) => item.inThousands);

  return fillDailySeriesForDateRange(
    mapped,
    (dateLabel) => ({
      date: dateLabel,
      value: null,
      inThousands: inThousandsMode,
      label: "",
      hasData: false,
    }),
    scopeOptions
  );
};

/**
 * Normalizes GET /api/v1/dashboard/daily-absenteeism
 */
export const normalizeDailyAbsenteeismData = (
  responseOrPayload,
  scopeOptions = {}
) => {
  const obj = unwrapObject(responseOrPayload);
  const src = obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};

  const list = filterItemsByIsoScope(
    extractSeriesArray(responseOrPayload, [
      "dailyAbsenteeism",
      "daily_absenteeism",
      "absenteeismRate",
      "absenteeism_rate",
      "absenteeism",
      "trend",
    ]),
    scopeOptions
  );

  const rawItems = list.map((d) => ({
    date:
      formatDateAxisLabel(
        d?.date ??
        d?.attendanceDate ??
        d?.attendance_date ??
        d?.day ??
        d?.label
      ) || "",
    value: toNumber(
      d?.absentCount ??
      d?.absent_count ??
      d?.absent ??
      d?.value ??
      d?.count ??
      d?.absenteeismCount ??
      d?.absenteeism_count,
      0
    ),
    percentage: toNumberOrNull(
      d?.absentPercentage ??
      d?.absent_percentage ??
      d?.absenteeismPercentage ??
      d?.absenteeism_percentage ??
      d?.absenteeismRate ??
      d?.absenteeism_rate ??
      d?.percentage ??
      d?.rate
    ),
    activeUsers: toNumberOrNull(
      d?.activeUsers ??
      d?.active_users ??
      d?.totalActiveUsers ??
      d?.total_active_users ??
      d?.totalUsers
    ),
    hasData: true,
  }));

  const items = fillDailySeriesForDateRange(
    rawItems,
    (dateLabel) => ({
      date: dateLabel,
      value: null,
      percentage: null,
      activeUsers: null,
      hasData: false,
    }),
    scopeOptions
  );

  const todaySrc =
    (src.today && typeof src.today === "object" ? src.today : null) ||
    (src.todaySummary && typeof src.todaySummary === "object"
      ? src.todaySummary
      : null) ||
    (src.today_summary && typeof src.today_summary === "object"
      ? src.today_summary
      : null) ||
    (src.summary && typeof src.summary === "object" ? src.summary : null) ||
    src;

  const absentCount = toNumberOrNull(
    todaySrc?.absentCount ??
    todaySrc?.absent_count ??
    todaySrc?.absent ??
    src?.todayAbsentCount ??
    src?.today_absent_count
  );
  const absentPercentage = toNumberOrNull(
    todaySrc?.absentPercentage ??
    todaySrc?.absent_percentage ??
    todaySrc?.absenteeismPercentage ??
    todaySrc?.absenteeism_percentage ??
    todaySrc?.absenteeismRate ??
    todaySrc?.absenteeism_rate ??
    todaySrc?.percentage ??
    src?.todayAbsentPercentage ??
    src?.today_absent_percentage ??
    src?.todayAbsenteeismRate ??
    src?.today_absenteeism_rate
  );
  const activeUsers = toNumberOrNull(
    todaySrc?.activeUsers ??
    todaySrc?.active_users ??
    todaySrc?.totalActiveUsers ??
    todaySrc?.total_active_users ??
    src?.activeUsers ??
    src?.active_users ??
    src?.totalActiveUsers ??
    src?.total_active_users ??
    src?.activeUsersCount ??
    src?.active_users_count
  );

  const computedPct =
    absentPercentage !== null
      ? absentPercentage
      : absentCount !== null && activeUsers && activeUsers > 0
        ? Math.round((absentCount / activeUsers) * 1000) / 10
        : null;

  const totalActiveUsers = toNumberOrNull(
    src?.totalActiveUsers ?? src?.total_active_users
  );
  const totalAbsentCount = toNumberOrNull(
    src?.totalAbsentCount ?? src?.total_absent_count
  );
  const averageAbsentPercentage = toNumberOrNull(
    src?.averageAbsentPercentage ?? src?.average_absent_percentage
  );

  const summary =
    absentCount !== null ||
    computedPct !== null ||
    activeUsers !== null ||
    totalActiveUsers !== null ||
    totalAbsentCount !== null ||
    averageAbsentPercentage !== null
      ? {
        absentCount,
        absentPercentage: computedPct,
        activeUsers,
        totalActiveUsers,
        totalAbsentCount,
        averageAbsentPercentage,
        date:
          formatDateAxisLabel(
            todaySrc?.date ?? src?.todayDate ?? src?.today_date
          ) || null,
      }
      : null;

  return { items, summary };
};

/**
 * Preserves the backend skill level label as-is (collapsing internal whitespace)
 * so distinct entries like "L 1" and "1" remain separate.
 */
export const normalizeSkillLevelLabel = (rawLevel) => {
  const str = String(rawLevel ?? "").trim();
  if (!str) return "Unknown";
  return str.replace(/\s+/g, " ");
};

/**
 * Normalizes individual skill level entries from the API without merging
 * distinct labels (e.g. "L 1" vs "1"), preserving API order and values.
 */
export const mergeAndSortSkillLevelData = (points = []) => {
  if (!Array.isArray(points) || points.length === 0) return [];

  return points.map((d) => {
    const level = normalizeSkillLevelLabel(
      d?.level ??
      d?.skillLevel ??
      d?.skill_level ??
      d?.name ??
      d?.label ??
      d?.category ??
      ""
    );

    const actual = toNumber(
      d?.actual ??
      d?.actualCount ??
      d?.actual_count ??
      d?.totalUsers ??
      d?.total_users ??
      d?.total ??
      d?.headcount ??
      d?.count,
      0
    );
    const present = toNumber(
      d?.present ??
      d?.presentCount ??
      d?.present_count ??
      d?.available ??
      d?.availableCount ??
      d?.available_count,
      0
    );
    const pct = toNumberOrNull(d?.percentage ?? d?.presentPercentage ?? d?.rate);
    const percentage =
      pct !== null
        ? pct
        : actual > 0
          ? Math.round((present / actual) * 1000) / 10
          : 0;

    return { level, actual, present, percentage };
  });
};

/**
 * Normalizes GET /api/v1/dashboard/skill-level-distribution
 */
export const normalizeSkillLevelDistributionData = (responseOrPayload) => {
  const obj = unwrapObject(responseOrPayload);
  let list = extractSeriesArray(responseOrPayload, [
    "skillLevelDistribution",
    "skill_level_distribution",
    "distribution",
    "skills",
    "levels",
  ]);

  if (
    list.length === 0 &&
    obj &&
    typeof obj === "object" &&
    !Array.isArray(obj)
  ) {
    const levelEntries = Object.entries(obj).filter(
      ([k, v]) =>
        /^(?:level\s*|l[\s_-]*)?\d+$/i.test(k.trim()) && v && typeof v === "object"
    );
    if (levelEntries.length > 0) {
      list = levelEntries.map(([levelKey, val]) => ({
        level: levelKey,
        ...val,
      }));
    }
  }

  return mergeAndSortSkillLevelData(list);
};

/**
 * Normalizes GET /api/v1/dashboard/gender-distribution
 */
export const normalizeGenderDistributionData = (
  responseOrPayload,
  scopeOptions = {}
) => {
  const obj = unwrapObject(responseOrPayload);
  const src = obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};

  let list = filterItemsByIsoScope(
    extractSeriesArray(responseOrPayload, [
      "genderDistribution",
      "gender_distribution",
      "dailyGender",
      "daily_gender",
      "distribution",
      "breakdownList",
      "breakdown_list",
    ]),
    scopeOptions
  );

  const rawBreakdownObj =
    (src.breakdown && typeof src.breakdown === "object" ? src.breakdown : null) ||
    (src.summary && typeof src.summary === "object" ? src.summary : null) ||
    (src.totals && typeof src.totals === "object" ? src.totals : null) ||
    (src.headcountBreakdown && typeof src.headcountBreakdown === "object"
      ? src.headcountBreakdown
      : null) ||
    src;

  let femaleTotal = toNumberOrNull(
    rawBreakdownObj?.female ??
    rawBreakdownObj?.femaleCount ??
    rawBreakdownObj?.female_count ??
    rawBreakdownObj?.F
  );
  let maleTotal = toNumberOrNull(
    rawBreakdownObj?.male ??
    rawBreakdownObj?.maleCount ??
    rawBreakdownObj?.male_count ??
    rawBreakdownObj?.M
  );
  let otherTotal = toNumberOrNull(
    rawBreakdownObj?.other ??
    rawBreakdownObj?.otherCount ??
    rawBreakdownObj?.other_count
  );
  let overallTotal = toNumberOrNull(
    rawBreakdownObj?.total ??
    rawBreakdownObj?.totalUsers ??
    rawBreakdownObj?.total_users ??
    rawBreakdownObj?.totalCount ??
    rawBreakdownObj?.total_count ??
    rawBreakdownObj?.headcount
  );

  let items = [];
  let isAggregateOnly = false;

  if (list.length > 0) {
    const looksLikeGenderBreakdownRows = list.every(
      (row) => row?.gender !== undefined && row?.female === undefined && row?.male === undefined
    );

    if (looksLikeGenderBreakdownRows) {
      isAggregateOnly = true;
      let f = 0;
      let m = 0;
      let o = 0;
      list.forEach((row) => {
        const g = String(row.gender || "").trim().toLowerCase();
        const cnt = toNumber(row?.count ?? row?.value ?? row?.headcount ?? row?.total, 0);
        if (g.startsWith("f")) f += cnt;
        else if (g.startsWith("m")) m += cnt;
        else o += cnt;
      });
      femaleTotal = femaleTotal ?? f;
      maleTotal = maleTotal ?? m;
      otherTotal = otherTotal ?? o;

      const refDate =
        scopeOptions?.referenceDate instanceof Date &&
        !Number.isNaN(scopeOptions.referenceDate.getTime())
          ? scopeOptions.referenceDate
          : new Date();
      const refIso = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}-${String(refDate.getDate()).padStart(2, "0")}`;
      const anchorDate = formatDateAxisLabel(scopeOptions?.date || refIso);
      items = fillDailySeriesForDateRange(
        [{ date: anchorDate, female: f, male: m, other: o, hasData: true }],
        (dateLabel) => ({
          date: dateLabel,
          female: null,
          male: null,
          other: null,
          hasData: false,
        }),
        scopeOptions
      );
    } else {
      const mappedItems = list.map((d) => ({
        date:
          formatDateAxisLabel(
            d?.date ??
            d?.attendanceDate ??
            d?.attendance_date ??
            d?.department ??
            d?.departmentName ??
            d?.department_name ??
            d?.label ??
            d?.day
          ) || "Users",
        female: toNumber(
          d?.female ?? d?.femaleCount ?? d?.female_count ?? d?.F,
          0
        ),
        male: toNumber(
          d?.male ?? d?.maleCount ?? d?.male_count ?? d?.M,
          0
        ),
        other: toNumber(
          d?.other ?? d?.otherCount ?? d?.other_count,
          0
        ),
        hasData: true,
      }));

      const hasDateLabels = list.some((d) =>
        looksLikeDateString(
          d?.date ??
          d?.attendanceDate ??
          d?.attendance_date ??
          d?.day ??
          d?.label
        )
      );

      items = hasDateLabels
        ? fillDailySeriesForDateRange(
          mappedItems,
          (dateLabel) => ({
            date: dateLabel,
            female: null,
            male: null,
            other: null,
            hasData: false,
          }),
          scopeOptions
        )
        : mappedItems;
    }
  } else {
    items = fillDailySeriesForDateRange(
      [],
      (dateLabel) => ({
        date: dateLabel,
        female: null,
        male: null,
        other: null,
        hasData: false,
      }),
      scopeOptions
    );
  }

  // When backend returned a single aggregate group without separate totals object, derive totals cleanly
  if (
    !isAggregateOnly &&
    femaleTotal === null &&
    maleTotal === null &&
    items.length === 1
  ) {
    femaleTotal = items[0].female;
    maleTotal = items[0].male;
    otherTotal = items[0].other || 0;
  }

  if (overallTotal === null && (femaleTotal !== null || maleTotal !== null)) {
    overallTotal = (femaleTotal || 0) + (maleTotal || 0) + (otherTotal || 0);
  }

  const breakdown =
    femaleTotal !== null || maleTotal !== null || overallTotal !== null
      ? {
        female: femaleTotal ?? 0,
        male: maleTotal ?? 0,
        other: otherTotal ?? 0,
        total: overallTotal ?? (femaleTotal ?? 0) + (maleTotal ?? 0) + (otherTotal ?? 0),
        femalePct:
          overallTotal && overallTotal > 0 && femaleTotal !== null
            ? Math.round((femaleTotal / overallTotal) * 1000) / 10
            : null,
        malePct:
          overallTotal && overallTotal > 0 && maleTotal !== null
            ? Math.round((maleTotal / overallTotal) * 1000) / 10
            : null,
      }
      : null;

  return { items, breakdown };
};

import { matchesHierarchyFilterValue } from "@/utils/hierarchyCascade";
import { extractDateFilterBounds } from "@/utils/dateFilterUtils";

export const REQUIREMENT_STORAGE_KEY = "ntf_dashboard_requirements_v2";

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

export const INITIAL_REQUIREMENT_ROWS = [
  {
    id: "req_1",
    department: "Production",
    departmentId: null,
    subDepartment: "Assembly",
    subDepartmentId: null,
    line: "Line 01",
    lineId: null,
    machine: "M/C 01",
    machineId: null,
    status: "Active",
    year: CURRENT_YEAR,
    jan: 8,
    feb: 8,
    mar: 10,
    apr: 10,
    may: 10,
    jun: 9,
    jul: 9,
    aug: 9,
    sep: 9,
    oct: 10,
    nov: 10,
    dec: 10,
  },
  {
    id: "req_2",
    department: "Production",
    departmentId: null,
    subDepartment: "Wiring Harness",
    subDepartmentId: null,
    line: "Line 02",
    lineId: null,
    machine: "M/C 02",
    machineId: null,
    status: "Active",
    year: CURRENT_YEAR,
    jan: 5,
    feb: 5,
    mar: 6,
    apr: 6,
    may: 6,
    jun: 5,
    jul: 5,
    aug: 5,
    sep: 6,
    oct: 6,
    nov: 6,
    dec: 6,
  },
  {
    id: "req_3",
    department: "Tooling",
    departmentId: null,
    subDepartment: "Mould Maintenance",
    subDepartmentId: null,
    line: "Tool Line A",
    lineId: null,
    machine: "CNC-01",
    machineId: null,
    status: "Active",
    year: CURRENT_YEAR,
    jan: 3,
    feb: 3,
    mar: 4,
    apr: 4,
    may: 4,
    jun: 3,
    jul: 3,
    aug: 3,
    sep: 3,
    oct: 4,
    nov: 4,
    dec: 4,
  },
  {
    id: "req_4",
    department: "Quality",
    departmentId: null,
    subDepartment: "QA Lab",
    subDepartmentId: null,
    line: "QA Line 01",
    lineId: null,
    machine: "CMM-01",
    machineId: null,
    status: "Inactive",
    year: CURRENT_YEAR,
    jan: 2,
    feb: 2,
    mar: 2,
    apr: 2,
    may: 2,
    jun: 2,
    jul: 2,
    aug: 2,
    sep: 2,
    oct: 1,
    nov: 1,
    dec: 1,
  },
];

export const loadRequirementRows = () => {
  if (typeof window === "undefined") return INITIAL_REQUIREMENT_ROWS;
  try {
    const raw = localStorage.getItem(REQUIREMENT_STORAGE_KEY);
    if (!raw) return INITIAL_REQUIREMENT_ROWS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return INITIAL_REQUIREMENT_ROWS;
  } catch {
    return INITIAL_REQUIREMENT_ROWS;
  }
};

export const saveRequirementRows = (rows) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(REQUIREMENT_STORAGE_KEY, JSON.stringify(rows || []));
  } catch (err) {
    console.warn("Failed to persist requirement rows:", err);
  }
};

const normText = (v) => String(v ?? "").trim().toLowerCase();

/**
 * Adds a new requirement or updates an existing requirement row cleanly.
 * - When `editingId` is provided, updates that row's hierarchy, year, status, and target month count.
 * - When `editingId` is null, updates a matching `(department, subDepartment, line, machine, year)` row
 *   if one already exists, or creates a new row with the selected month populated.
 */
export const upsertRequirementRow = (
  rows = [],
  {
    editingId = null,
    plant = "",
    plantId = null,
    department = "",
    departmentId = null,
    subDepartment = "",
    subDepartmentId = null,
    line = "",
    lineId = null,
    machine = "",
    machineId = null,
    year = CURRENT_YEAR,
    month = "jan",
    requirementCount = 0,
    status = "Active",
  } = {}
) => {
  const cleanMonthKey = REQUIREMENT_MONTHS.some((m) => m.key === normText(month))
    ? normText(month)
    : "jan";
  const numericCount = Math.max(0, Number(requirementCount) || 0);
  const numericYear = Number(year) || CURRENT_YEAR;

  if (editingId !== null && editingId !== undefined) {
    return rows.map((row) => {
      if (String(row.id) !== String(editingId)) return row;
      return {
        ...row,
        plant: String(plant || "").trim(),
        plantId: plantId ?? null,
        department: String(department).trim(),
        departmentId,
        subDepartment: String(subDepartment).trim(),
        subDepartmentId,
        line: String(line).trim(),
        lineId,
        machine: String(machine).trim(),
        machineId,
        year: numericYear,
        status: status || row.status || "Active",
        [cleanMonthKey]: numericCount,
      };
    });
  }

  const existingIndex = rows.findIndex(
    (row) =>
      (!normText(plant) ||
        !normText(row.plant) ||
        normText(row.plant) === normText(plant)) &&
      normText(row.department) === normText(department) &&
      normText(row.subDepartment) === normText(subDepartment) &&
      normText(row.line) === normText(line) &&
      normText(row.machine) === normText(machine) &&
      Number(row.year || CURRENT_YEAR) === numericYear
  );

  if (existingIndex >= 0) {
    return rows.map((row, idx) =>
      idx === existingIndex
        ? {
            ...row,
            plant: String(plant || row.plant || "").trim(),
            plantId: plantId ?? row.plantId ?? null,
            departmentId: departmentId ?? row.departmentId,
            subDepartmentId: subDepartmentId ?? row.subDepartmentId,
            lineId: lineId ?? row.lineId,
            machineId: machineId ?? row.machineId,
            status: status || row.status || "Active",
            [cleanMonthKey]: numericCount,
          }
        : row
    );
  }

  const newRow = {
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    plant: String(plant || "").trim(),
    plantId: plantId ?? null,
    department: String(department).trim(),
    departmentId,
    subDepartment: String(subDepartment).trim(),
    subDepartmentId,
    line: String(line).trim(),
    lineId,
    machine: String(machine).trim(),
    machineId,
    year: numericYear,
    status: status || "Active",
    ...createEmptyMonthsMap(0),
    [cleanMonthKey]: numericCount,
  };

  return [newRow, ...rows];
};

export const deleteRequirementRow = (rows = [], targetId) =>
  rows.filter((row) => String(row.id) !== String(targetId));

/**
 * Filters requirement rows by cascading dropdown filters, optional year, and free-text search.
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

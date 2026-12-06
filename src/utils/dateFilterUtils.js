/**
 * Shared utilities for separate From Date & To Date filter inputs and filtering.
 */

const toCleanDateStr = (val) => {
  if (val === null || val === undefined) return "";
  return String(val).trim();
};

/**
 * Normalizes any date string (`YYYY-MM-DD`, ISO timestamp, or `DD/MM/YYYY` / `DD-MM-YYYY`)
 * into comparable `YYYY-MM-DD` format for lexicographic range comparisons.
 */
export const normalizeFilterDate = (val) => {
  if (!val) return "";
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
  const parts = str.split(/[-/]/);
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parts[0].padStart(2, "0");
    const month = parts[1].padStart(2, "0");
    const year = parts[2];
    return `${year}-${month}-${day}`;
  }
  return str;
};

/**
 * Reconciles changes to independent From Date / To Date inputs while enforcing `fromDate <= toDate`
 * whenever both dates are selected. Allows filtering by From Date only, To Date only, or both.
 */
export const reconcileDateRangeSelection = (
  changedField,
  rawValue,
  currentFrom = "",
  currentTo = ""
) => {
  const cleanValue = toCleanDateStr(rawValue);
  let nextFrom = toCleanDateStr(currentFrom);
  let nextTo = toCleanDateStr(currentTo);

  if (changedField === "from") {
    nextFrom = cleanValue;
    if (nextFrom && nextTo && nextTo < nextFrom) {
      nextTo = "";
    }
  } else if (changedField === "to") {
    if (cleanValue && nextFrom && cleanValue < nextFrom) {
      nextTo = nextFrom;
    } else {
      nextTo = cleanValue;
    }
  }

  return {
    fromDate: nextFrom,
    toDate: nextTo,
    startDate: nextFrom,
    endDate: nextTo,
    date:
      nextFrom && nextTo
        ? `${nextFrom} to ${nextTo}`
        : nextFrom
          ? `${nextFrom} to `
          : nextTo
            ? ` to ${nextTo}`
            : "",
  };
};

/**
 * Extracts normalized `{ fromDate, toDate }` bounds from any filter state object.
 */
export const extractDateFilterBounds = ({
  fromDate = "",
  toDate = "",
  startDate = "",
  endDate = "",
  date = "",
} = {}) => {
  const legacyHasTo = typeof date === "string" && date.includes(" to ");
  const legacyFrom = legacyHasTo ? date.split(" to ")[0].trim() : toCleanDateStr(date);
  const legacyTo = legacyHasTo ? date.split(" to ")[1].trim() : "";

  const resolvedFrom = normalizeFilterDate(fromDate || startDate || legacyFrom);
  const resolvedTo = normalizeFilterDate(toDate || endDate || legacyTo);

  return {
    fromDate: resolvedFrom,
    toDate: resolvedTo,
  };
};

/**
 * Returns true if `candidateDate` falls within optional `[fromDate, toDate]` bounds.
 * Supports From-only, To-only, or combined ranges.
 */
export const matchesDateFilterRange = (candidateDate, filterObj = {}) => {
  const { fromDate, toDate } = extractDateFilterBounds(filterObj);
  if (!fromDate && !toDate) return true;

  const normalizedCandidate = normalizeFilterDate(candidateDate);
  if (!normalizedCandidate) return true;

  if (fromDate && normalizedCandidate < fromDate) return false;
  if (toDate && normalizedCandidate > toDate) return false;
  return true;
};

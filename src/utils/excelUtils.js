import * as XLSX from "xlsx";

export const DEFAULT_EXCEL_EXTENSIONS = [".xlsx", ".xls", ".csv"];

/**
 * Yields a frame/macrotask so React commits loading state changes (`Uploading...` / `Exporting...`)
 * before synchronous XLSX read/write work executes.
 */
export const waitForPaintTick = () =>
  new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Validates that a selected file has a supported Excel/CSV extension and non-zero size.
 */
export const validateExcelFile = (
  file,
  { allowedExtensions = DEFAULT_EXCEL_EXTENSIONS } = {}
) => {
  if (!file) {
    throw new Error("Please select a file to upload.");
  }

  const fileName = String(file.name || "").trim();
  const lower = fileName.toLowerCase();
  const hasValidExt = allowedExtensions.some((ext) =>
    lower.endsWith(ext.toLowerCase())
  );

  if (!hasValidExt) {
    throw new Error(
      `Invalid file format "${fileName || "unknown"}". Please select a valid ${allowedExtensions.join(", ")} file.`
    );
  }

  if (typeof file.size === "number" && file.size <= 0) {
    throw new Error(`The selected file "${fileName}" is empty.`);
  }

  return true;
};

/**
 * Validates, yields for UI loading state, parses the first worksheet, and returns `{ rows, sheetName }`.
 */
export const parseExcelFile = async (
  file,
  { allowedExtensions = DEFAULT_EXCEL_EXTENSIONS, yieldTick = true } = {}
) => {
  validateExcelFile(file, { allowedExtensions });

  if (yieldTick) {
    await waitForPaintTick();
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error("The selected Excel file contains no worksheets.");
  }

  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { raw: false, defval: "" });

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("No data rows found in the Excel file.");
  }

  return { rows, sheetName: firstSheetName, workbook };
};

/**
 * Formats an array of flat objects into a valid `.xlsx` workbook with auto-sized columns
 * and triggers browser download cleanly.
 */
export const exportRowsToExcel = async ({
  rows = [],
  sheetName = "Sheet1",
  fileName = "",
  fileNamePrefix = "export",
  yieldTick = true,
} = {}) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("No records available to export.");
  }

  if (yieldTick) {
    await waitForPaintTick();
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const headerKeys = Object.keys(rows[0] || {});
  worksheet["!cols"] = headerKeys.map((header) => {
    const maxLen = rows.reduce(
      (max, row) => Math.max(max, String(row[header] ?? "").length),
      header.length
    );
    return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const resolvedFileName =
    fileName ||
    (() => {
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");
      return `${fileNamePrefix}_${yyyy}-${mm}-${dd}.xlsx`;
    })();

  XLSX.writeFile(workbook, resolvedFileName);

  return {
    fileName: resolvedFileName,
    count: rows.length,
  };
};

/**
 * Determines toast severity ('error' | 'info' | 'success') for string-based showToast callers.
 */
export const inferToastType = (message) => {
  const lower = String(message || "").trim().toLowerCase();
  if (!lower) return "info";
  if (
    lower.includes("fail") ||
    lower.includes("error") ||
    lower.includes("invalid") ||
    lower.includes("denied") ||
    lower.includes("unable") ||
    lower.includes("timed out") ||
    lower.includes("no data rows") ||
    lower.includes("no valid") ||
    lower.includes("no users") ||
    lower.includes("no records") ||
    lower.includes("please enter") ||
    lower.includes("please select")
  ) {
    return "error";
  }
  return "success";
};

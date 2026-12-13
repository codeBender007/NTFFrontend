import { useState } from "react";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import { CheckCircle2, Lock } from "lucide-react";
import logo from "../../../assets/images/NTF_logo_black.png";

const EMPTY_ROW = {
  tactTime: "",
  actualTime: "",
  status: "",
};

const createDefaultRows = () => Array.from({ length: 10 }, () => ({ ...EMPTY_ROW }));

const normalizeRows = (initialRows) => {
  if (!Array.isArray(initialRows) || initialRows.length === 0) {
    return createDefaultRows();
  }
  return initialRows.map((row) => ({
    tactTime: row?.tactTime ?? "",
    actualTime: row?.actualTime ?? "",
    status: row?.status ?? "",
  }));
};

const normalizeDetails = (initialDetails) => ({
  name: initialDetails?.name ?? "",
  date: initialDetails?.date ?? "",
  type: initialDetails?.type ?? "",
  partName: initialDetails?.partName ?? "",
  processName: initialDetails?.processName ?? "",
});

const PracticalEvaluation = ({
  initialDetails = null,
  initialRows = null,
  onSubmit = null,
  onCancel = null,
  submittedMeta = null,
  submitLabel = "Submit Evaluation",
  readOnly = false,
}) => {
  const isReadOnly = Boolean(
    readOnly ||
      submittedMeta?.isPracticalSubmitted ||
      submittedMeta?.practicalStatus === "Submitted"
  );

  // Evaluation rows
  const [rows, setRows] = useState(() => normalizeRows(initialRows));

  // Sheet information
  const [details, setDetails] = useState(() => normalizeDetails(initialDetails));
  const [validationError, setValidationError] = useState("");

  // Change sheet details
  const handleDetailChange = (field) => (event) => {
    if (isReadOnly) return;
    if (validationError) setValidationError("");
    setDetails({
      ...details,
      [field]: event.target.value,
    });
  };

  // Change evaluation row
  const handleRowChange = (index, field) => (event) => {
    if (isReadOnly) return;
    if (validationError) setValidationError("");
    const updatedRows = rows.map((row, i) =>
      i === index ? { ...row, [field]: event.target.value } : row,
    );
    setRows(updatedRows);
  };

  // Add a new row
  const addRow = () => {
    if (isReadOnly) return;
    setRows([...rows, { ...EMPTY_ROW }]);
  };

  const handleSubmit = () => {
    if (isReadOnly || typeof onSubmit !== "function") return;

    if (!details.name.trim()) {
      setValidationError("Please enter the trainee Name before submitting.");
      return;
    }
    if (!details.date.trim()) {
      setValidationError("Please enter the evaluation Date before submitting.");
      return;
    }
    if (!details.partName.trim()) {
      setValidationError("Please enter the Part Name before submitting.");
      return;
    }
    if (!details.processName.trim()) {
      setValidationError("Please enter the Process Name before submitting.");
      return;
    }

    const completedRows = rows.filter(
      (r) => r.tactTime.trim() && r.actualTime.trim() && (r.status === "OK" || r.status === "NG"),
    );

    const partialRowIndex = rows.findIndex((r) => {
      const hasAny = Boolean(r.tactTime.trim() || r.actualTime.trim() || r.status);
      const hasAll = Boolean(
        r.tactTime.trim() && r.actualTime.trim() && (r.status === "OK" || r.status === "NG"),
      );
      return hasAny && !hasAll;
    });

    if (partialRowIndex !== -1) {
      setValidationError(
        `Row ${partialRowIndex + 1} is incomplete. Please fill Tact Time, Actual Time, and select OK or NG.`,
      );
      return;
    }

    if (completedRows.length === 0) {
      setValidationError(
        "Please complete at least one evaluation row (Tact Time, Actual Time, and OK/NG status).",
      );
      return;
    }

    setValidationError("");
    onSubmit({
      details: {
        ...details,
        name: details.name.trim(),
        date: details.date.trim(),
        type: details.type.trim(),
        partName: details.partName.trim(),
        processName: details.processName.trim(),
      },
      rows,
    });
  };

  return (
    <>
      {/* ACTION BAR */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2 flex-wrap">
          {submittedMeta?.submittedAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Submitted on {new Date(submittedMeta.submittedAt).toLocaleString()}
            </span>
          ) : null}
          {isReadOnly ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5" />
              Read-Only (Locked)
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {!isReadOnly && (
            <button
              type="button"
              onClick={addRow}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-xs transition-colors hover:bg-gray-50"
            >
              <AddOutlinedIcon sx={{ fontSize: 18 }} />
              Add Row
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="flex cursor-pointer items-center gap-2 rounded-md bg-[#0f172a] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-black"
          >
            <PrintOutlinedIcon sx={{ fontSize: 18 }} />
            Print
          </button>

          {typeof onCancel === "function" ? (
            <button
              type="button"
              onClick={onCancel}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-xs transition-colors hover:bg-gray-50"
            >
              {isReadOnly ? "Close" : "Cancel"}
            </button>
          ) : null}

          {!isReadOnly && typeof onSubmit === "function" ? (
            <button
              type="button"
              onClick={handleSubmit}
              className="flex cursor-pointer items-center gap-2 rounded-md bg-[#0284c7] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0369a1]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitLabel}
            </button>
          ) : null}
        </div>
      </div>

      {validationError ? (
        <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700 print:hidden">
          {validationError}
        </div>
      ) : null}

      {/* MAIN SHEET */}
      <div className="w-full bg-white p-4 text-black shadow-xs sm:p-6 print:p-0 print:shadow-none">
        {/* OUTER BORDER */}
        <div className="border border-black">
          {/* =====================================================
              HEADER
          ====================================================== */}
          <div className="grid grid-cols-[90px_1fr] border-b border-black">
            {/* NTF */}
            <div className="flex items-center justify-center border-r border-black">
              <div className="text-center">
                <img
                  src={logo}
                  alt="NTF Logo"
                  className="h-13 w-auto object-contain"
                />
              </div>
            </div>

            {/* TITLE */}
            <div className="flex items-center justify-center px-3 text-center">
              <h1 className="text-lg font-bold tracking-wide sm:text-2xl">
                PRACTICAL EVALUATION SHEET
              </h1>
            </div>
          </div>

          {/* =====================================================
              BASIC INFORMATION
          ====================================================== */}
          <div className="border-b border-black">
            {/* NAME + DATE */}
            <div className="grid grid-cols-1 sm:grid-cols-2">
              {/* NAME */}
              <div className="flex min-h-[45px] items-center border-b border-black px-3">
                <label className="whitespace-nowrap text-sm font-medium">
                  Name:
                </label>

                <input
                  type="text"
                  value={details.name}
                  onChange={handleDetailChange("name")}
                  disabled={isReadOnly}
                  readOnly={isReadOnly}
                  className="ml-3 w-full border-0 border-b border-dotted border-black bg-transparent px-1 text-sm outline-none disabled:cursor-default disabled:text-black"
                />
              </div>

              {/* DATE */}
              <div className="flex min-h-[45px] items-center border-b border-black px-3">
                <label className="whitespace-nowrap text-sm font-medium">
                  Date:
                </label>

                <input
                  type="text"
                  value={details.date}
                  onChange={handleDetailChange("date")}
                  disabled={isReadOnly}
                  readOnly={isReadOnly}
                  className="ml-3 w-full border-0 border-b border-dotted border-black bg-transparent px-1 text-sm outline-none disabled:cursor-default disabled:text-black"
                />
              </div>
            </div>

            {/* TYPE + PART NAME + PROCESS NAME */}
            <div className="grid grid-cols-1 sm:grid-cols-3">
              {/* TYPE */}
              <div className="flex min-h-[45px] items-center border-b border-black px-3">
                <label className="whitespace-nowrap text-sm font-medium">
                  Type:
                </label>

                <input
                  type="text"
                  value={details.type}
                  onChange={handleDetailChange("type")}
                  disabled={isReadOnly}
                  readOnly={isReadOnly}
                  className="ml-3 w-full border-0 border-b border-dotted border-black bg-transparent px-1 text-sm outline-none disabled:cursor-default disabled:text-black"
                />
              </div>

              {/* PART NAME */}
              <div className="flex min-h-[45px] items-center border-b border-black px-3">
                <label className="whitespace-nowrap text-sm font-medium">
                  Part Name:
                </label>

                <input
                  type="text"
                  value={details.partName}
                  onChange={handleDetailChange("partName")}
                  disabled={isReadOnly}
                  readOnly={isReadOnly}
                  className="ml-3 w-full border-0 border-b border-dotted border-black bg-transparent px-1 text-sm outline-none disabled:cursor-default disabled:text-black"
                />
              </div>

              {/* PROCESS NAME */}
              <div className="flex min-h-[45px] items-center border-b border-black px-3">
                <label className="whitespace-nowrap text-sm font-medium">
                  Process Name:
                </label>

                <input
                  type="text"
                  value={details.processName}
                  onChange={handleDetailChange("processName")}
                  disabled={isReadOnly}
                  readOnly={isReadOnly}
                  className="ml-3 w-full border-0 border-b border-dotted border-black bg-transparent px-1 text-sm outline-none disabled:cursor-default disabled:text-black"
                />
              </div>
            </div>
          </div>

          {/* =====================================================
              EVALUATION TABLE
          ====================================================== */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse">
              {/* TABLE HEADER */}
              <thead>
                <tr>
                  {/* SR NO */}
                  <th
                    rowSpan="2"
                    className="w-[80px] border-r border-black px-2 py-3 text-center text-sm font-bold"
                  >
                    Sr. No.
                  </th>

                  {/* TACT TIME */}
                  <th
                    rowSpan="2"
                    className="w-[220px] border-r border-black px-2 py-3 text-center text-sm font-bold"
                  >
                    Tact Time (Std.) Sec.
                  </th>

                  {/* ACTUAL TIME */}
                  <th
                    rowSpan="2"
                    className="w-[330px] border-r border-black px-2 py-3 text-center text-sm font-bold"
                  >
                    Actual Time Taken (New Operator)
                  </th>

                  {/* STATUS */}
                  <th
                    colSpan="2"
                    className="border-b border-black px-2 py-2 text-center text-sm font-bold"
                  >
                    Status
                  </th>
                </tr>

                <tr>
                  {/* OK */}
                  <th className="w-[90px] border-r border-black px-2 py-2 text-center text-sm font-bold">
                    OK
                  </th>

                  {/* NG */}
                  <th className="w-[90px] px-2 py-2 text-center text-sm font-bold">
                    NG
                  </th>
                </tr>
              </thead>

              {/* TABLE BODY */}
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    {/* SR NO */}
                    <td className="h-[55px] border-r border-t border-black px-2 text-center text-sm">
                      {index + 1}
                    </td>

                    {/* TACT TIME */}
                    <td className="border-r border-t border-black px-2">
                      <input
                        type="text"
                        value={row.tactTime}
                        onChange={handleRowChange(index, "tactTime")}
                        disabled={isReadOnly}
                        readOnly={isReadOnly}
                        className="w-full border-0 bg-transparent text-center text-sm outline-none disabled:cursor-default disabled:text-black"
                      />
                    </td>

                    {/* ACTUAL TIME */}
                    <td className="border-r border-t border-black px-2">
                      <input
                        type="text"
                        value={row.actualTime}
                        onChange={handleRowChange(index, "actualTime")}
                        disabled={isReadOnly}
                        readOnly={isReadOnly}
                        className="w-full border-0 bg-transparent text-center text-sm outline-none disabled:cursor-default disabled:text-black"
                      />
                    </td>

                    {/* OK */}
                    <td className="border-r border-t border-black text-center">
                      <input
                        type="radio"
                        name={`status-${index}`}
                        value="OK"
                        checked={row.status === "OK"}
                        onChange={handleRowChange(index, "status")}
                        disabled={isReadOnly}
                        className={`h-4 w-4 ${isReadOnly ? "cursor-default" : "cursor-pointer"}`}
                      />
                    </td>

                    {/* NG */}
                    <td className="border-t border-black text-center">
                      <input
                        type="radio"
                        name={`status-${index}`}
                        value="NG"
                        checked={row.status === "NG"}
                        onChange={handleRowChange(index, "status")}
                        disabled={isReadOnly}
                        className={`h-4 w-4 ${isReadOnly ? "cursor-default" : "cursor-pointer"}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* =====================================================
              FOOTER
          ====================================================== */}
          <div className="flex justify-end border-t border-black px-4 py-3">
            <span className="text-xs font-medium">F19 (A.MD-02)</span>

            <span className="ml-10 text-xs font-medium">Rev.00</span>
          </div>
        </div>
      </div>

      {/* =====================================================
          PRINT CSS
      ====================================================== */}
      <style>
        {`
          @media print {
            body {
              margin: 0;
              padding: 0;
              background: white;
            }

            .print\\:hidden {
              display: none !important;
            }

            input {
              color: black !important;
              background: transparent !important;
            }

            @page {
              size: A4 portrait;
              margin: 8mm;
            }
          }
        `}
      </style>
    </>
  );
};

export default PracticalEvaluation;

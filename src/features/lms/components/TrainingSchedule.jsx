import { useState } from "react";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import logo from "../../../assets/images/NTF_logo_black.png";

const EMPTY_ROW = {
  participant: "",
  department: "",
  designation: "",
  signHod: "",
  signParticipants: "",
};

const createInitialRows = (initialRows = null) => {
  if (Array.isArray(initialRows) && initialRows.length > 0) {
    if (initialRows.length >= 10) return initialRows;
    const padded = [...initialRows];
    while (padded.length < 10) {
      padded.push({ ...EMPTY_ROW });
    }
    return padded;
  }
  return Array.from({ length: 10 }, () => ({ ...EMPTY_ROW }));
};

const PAGE_SIZE_OPTIONS = [10, 20, 50];

const TrainingSchedule = ({
  onSave,
  isSaving = false,
  saveLabel = "Save",
  defaultDetails = {},
  defaultRows = null,
  readOnlyHeader = false,
  readOnlyParticipants = false,
  hideAddRow = false,
  enableParticipantPagination = false,
  renderSignHodCell = null,
  renderSignParticipantCell = null,
} = {}) => {
  const [rows, setRows] = useState(() =>
    (readOnlyParticipants || enableParticipantPagination) &&
    Array.isArray(defaultRows)
      ? defaultRows
      : createInitialRows(defaultRows)
  );
  const [participantPage, setParticipantPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalRows = rows.length;
  const totalParticipantPages = enableParticipantPagination
    ? Math.max(1, Math.ceil(totalRows / pageSize))
    : 1;
  const safeParticipantPage = enableParticipantPagination
    ? Math.min(participantPage, totalParticipantPages)
    : 1;
  const participantStartIndex = enableParticipantPagination
    ? (safeParticipantPage - 1) * pageSize
    : 0;
  const participantEndIndex = enableParticipantPagination
    ? Math.min(participantStartIndex + pageSize, totalRows)
    : totalRows;
  const visibleRows = enableParticipantPagination
    ? rows.slice(participantStartIndex, participantEndIndex)
    : rows;

  // Training information
  const [details, setDetails] = useState({
    title: "",
    trainer: "",
    date: "",
    periodFrom: "",
    periodTo: "",
    internalExternal: "",
    venue: "",
    ...defaultDetails,
  });

  // Change training details
  const handleDetailChange = (field) => (event) => {
    setDetails({
      ...details,
      [field]: event.target.value,
    });
  };

  // Change participant table data
  const handleRowChange = (index, field) => (event) => {
    const updatedRows = [...rows];

    updatedRows[index][field] = event.target.value;

    setRows(updatedRows);
  };

  // Add a new participant row
  const addRow = () => {
    setRows([...rows, { ...EMPTY_ROW }]);
  };

  return (
    <>
      {/* PRINT BUTTON + ADD BUTTON */}
      <div className="mb-4 flex items-center justify-end gap-2 print:hidden">
        {onSave && (
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onSave({ details, rows })}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#123977] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              saveLabel
            )}
          </button>
        )}

        {!hideAddRow && (
          <button
            type="button"
            onClick={addRow}
            className="flex cursor-pointer items-center gap-2 border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-xs transition-colors hover:bg-gray-50"
          >
            <AddOutlinedIcon sx={{ fontSize: 18 }} />
            Add Participant
          </button>
        )}

        <button
          type="button"
          onClick={() => window.print()}
          className="flex cursor-pointer items-center gap-2 bg-[#0f172a] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-black"
        >
          <PrintOutlinedIcon sx={{ fontSize: 18 }} />
          Print
        </button>
      </div>

      {/* MAIN FORM */}
      <div className="w-full bg-white p-4 text-black shadow-xs sm:p-6 print:p-0 print:shadow-none">
        {/* OUTER BORDER */}
        <div className="border border-black">
          {/* HEADER*/}
          <div className="grid grid-cols-1 border-b border-black sm:grid-cols-[90px_1fr_300px]">
            {/* NTF */}
            <div className="flex items-center justify-center border-b border-black py-3 sm:border-b-0 sm:border-r sm:py-0">
              <img
                src={logo}
                alt="NTF Logo"
                className="h-15 w-auto object-contain"
              />
            </div>

            {/* TITLE */}
            <div className="flex items-center justify-center border-b border-black px-3 py-3 sm:border-b-0 sm:px-0 sm:py-0">
              <h1 className="text-xl font-bold tracking-wide sm:text-2xl">
                TRAINING SCHEDULE
              </h1>
            </div>

            {/* DOCUMENT INFORMATION */}
            <div className="text-xs sm:border-l sm:border-black">
              <div className="flex min-h-[30px] items-center border-b border-black px-2">
                <span>Doc.No: TF-05(A.MD-02)</span>
              </div>

              <div className="flex min-h-[30px] items-center border-b border-black px-2">
                <span>Issue Date: 02.08.2014</span>
              </div>

              <div className="flex min-h-[30px] items-center px-2">
                <span>Rev.No:00</span>
              </div>
            </div>
          </div>

          {/* TRAINING INFORMATION */}
          <div className="border-b border-black px-3 py-3 text-sm sm:px-4">
            {/* TRAINING TITLE */}
            <div className="mb-3 flex items-center">
              <label className="whitespace-nowrap font-medium">
                Training Title/ Subject
              </label>

              <input
                type="text"
                value={details.title}
                readOnly={readOnlyHeader}
                onChange={handleDetailChange("title")}
                className="ml-3 w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
              />
            </div>

            {/* TRAINER + INTERNAL/EXTERNAL */}
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center">
                <label className="whitespace-nowrap font-medium">
                  Name of Trainer
                </label>

                <input
                  type="text"
                  value={details.trainer}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("trainer")}
                  className="ml-3 w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
                />
              </div>

              <div className="flex items-center sm:w-[40%]">
                <label className="whitespace-nowrap font-medium">
                  Internal/External
                </label>

                <input
                  type="text"
                  value={details.internalExternal}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("internalExternal")}
                  className="ml-2 w-full min-w-0 border-0 bg-transparent px-1 outline-none"
                />
              </div>
            </div>

            {/* DATE / PERIOD / PLACE-VENUE */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_1fr]">
              {/* DATE */}
              <div className="flex items-center">
                <label className="whitespace-nowrap">Date</label>

                <input
                  type="text"
                  value={details.date}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("date")}
                  className="ml-2 w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
                />
              </div>

              {/* PERIOD */}
              <div className="flex items-center gap-2">
                <label className="whitespace-nowrap">Period</label>

                <input
                  type="text"
                  value={details.periodFrom}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("periodFrom")}
                  className="w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
                />

                <span>to</span>

                <input
                  type="text"
                  value={details.periodTo}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("periodTo")}
                  className="w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
                />
              </div>

              {/* PLACE / VENUE */}
              <div className="flex items-center justify-end">
                <label className="whitespace-nowrap">Place/Venue</label>

                <input
                  type="text"
                  value={details.venue}
                  readOnly={readOnlyHeader}
                  onChange={handleDetailChange("venue")}
                  className="ml-3 w-full min-w-0 border-0 border-b border-dotted border-black bg-transparent px-1 outline-none"
                />
              </div>
            </div>
          </div>

          {/* INSTRUCTION */}
          <div className="border-b border-black px-3 py-2 text-sm sm:px-4">
            <p className="font-medium leading-5">
              Following employees are required to attend the above training
              Programme.
            </p>

            <p className="font-medium leading-5">
              Trainer, HOD &amp; participants are hereby informed to do the
              needful
            </p>
          </div>

          {/* PARTICIPANT TABLE */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse">
              {/* TABLE HEADER */}
              <thead>
                {/* FIRST HEADER ROW */}
                <tr>
                  {/* S.NO */}
                  <th
                    rowSpan="2"
                    className="w-[55px] border-r border-black px-2 py-2 text-center text-xs font-bold"
                  >
                    S. NO.
                  </th>

                  {/* PARTICIPANTS */}
                  <th
                    rowSpan="2"
                    className="w-[260px] border-r border-black px-2 py-2 text-left text-xs font-bold"
                  >
                    NAME OF PARTICIPANTS
                  </th>

                  {/* DEPARTMENT */}
                  <th
                    rowSpan="2"
                    className="w-[180px] border-r border-black px-2 py-2 text-left text-xs font-bold"
                  >
                    DEPARTMENTS
                  </th>

                  {/* DESIGNATION */}
                  <th
                    rowSpan="2"
                    className="w-[170px] border-r border-black px-2 py-2 text-left text-xs font-bold"
                  >
                    DESIGNATION
                  </th>

                  {/* ACKNOWLEDGEMENT */}
                  <th
                    colSpan="2"
                    className="border-b border-black px-2 py-2 text-center text-xs font-bold"
                  >
                    ACKNOWLEDGEMENT
                  </th>
                </tr>

                {/* SECOND HEADER ROW */}
                <tr>
                  <th className="w-[150px] border-r border-black px-2 py-2 text-center text-xs font-bold">
                    SIGN. HOD
                  </th>

                  <th className="w-[180px] px-2 py-2 text-center text-xs font-bold">
                    SIGN. PARTICIPANTS
                  </th>
                </tr>
              </thead>

              {/* TABLE BODY */}
              <tbody>
                {visibleRows.map((row, localIdx) => {
                  const index = participantStartIndex + localIdx;
                  return (
                  <tr key={index}>
                    {/* S.NO */}
                    <td className="h-[48px] border-r border-t border-black px-2 text-center text-sm">
                      {index + 1}
                    </td>

                    {/* NAME OF PARTICIPANT */}
                    <td className="border-r border-t border-black px-2">
                      <input
                        type="text"
                        value={row.participant}
                        readOnly={readOnlyParticipants}
                        onChange={handleRowChange(index, "participant")}
                        className="w-full min-w-0 border-0 bg-transparent text-sm outline-none"
                      />
                    </td>

                    {/* DEPARTMENT */}
                    <td className="border-r border-t border-black px-2">
                      <input
                        type="text"
                        value={row.department}
                        readOnly={readOnlyParticipants}
                        onChange={handleRowChange(index, "department")}
                        className="w-full min-w-0 border-0 bg-transparent text-sm outline-none"
                      />
                    </td>

                    {/* DESIGNATION */}
                    <td className="border-r border-t border-black px-2">
                      <input
                        type="text"
                        value={row.designation}
                        readOnly={readOnlyParticipants}
                        onChange={handleRowChange(index, "designation")}
                        className="w-full min-w-0 border-0 bg-transparent text-sm outline-none"
                      />
                    </td>

                    {/* SIGN HOD */}
                    <td className="border-r border-t border-black px-2">
                      {renderSignHodCell ? (
                        renderSignHodCell(row, index, handleRowChange)
                      ) : (
                        <input
                          type="text"
                          value={row.signHod}
                          readOnly={readOnlyParticipants}
                          onChange={handleRowChange(index, "signHod")}
                          className="w-full min-w-0 border-0 bg-transparent text-sm outline-none"
                        />
                      )}
                    </td>

                    {/* SIGN PARTICIPANTS */}
                    <td className="border-t border-black px-2">
                      {renderSignParticipantCell ? (
                        renderSignParticipantCell(row, index, handleRowChange)
                      ) : (
                        <input
                          type="text"
                          value={row.signParticipants}
                          onChange={handleRowChange(index, "signParticipants")}
                          className="w-full min-w-0 border-0 bg-transparent text-sm outline-none"
                        />
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {enableParticipantPagination && totalRows > 0 && (
            <div className="flex flex-col gap-3 border-t border-black bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  Showing{" "}
                  <strong className="font-semibold text-slate-800">
                    {participantStartIndex + 1}
                  </strong>
                  –
                  <strong className="font-semibold text-slate-800">
                    {participantEndIndex}
                  </strong>{" "}
                  of{" "}
                  <strong className="font-semibold text-slate-800">
                    {totalRows}
                  </strong>{" "}
                  participants
                </span>

                <label className="inline-flex items-center gap-1.5">
                  <span>Rows per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setParticipantPage(1);
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-[#0b295c] cursor-pointer"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {totalParticipantPages > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeParticipantPage <= 1}
                    onClick={() =>
                      setParticipantPage(Math.max(1, safeParticipantPage - 1))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from(
                    { length: totalParticipantPages },
                    (_, i) => i + 1
                  ).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setParticipantPage(pageNum)}
                      className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold transition cursor-pointer ${
                        safeParticipantPage === pageNum
                          ? "bg-[#0b295c] text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={safeParticipantPage >= totalParticipantPages}
                    onClick={() =>
                      setParticipantPage(
                        Math.min(totalParticipantPages, safeParticipantPage + 1)
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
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
              size: A4 landscape;
              margin: 8mm;
            }
          }
        `}
      </style>
    </>
  );
};

export default TrainingSchedule;

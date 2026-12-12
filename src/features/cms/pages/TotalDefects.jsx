import React, { useState } from "react";
import { ChevronDown, AlertOctagon, ShieldAlert, RefreshCw, AlertCircle } from "lucide-react";
import DefectTrendChart from "../components/DefectTrendChart.jsx";
import AddMonthDataModal from "../components/AddMonthDataModal.jsx";
import { useCmsCategoryMetrics } from "../utils/cmsStorage.js";

export default function TotalDefects() {
  const [financialYear, setFinancialYear] = useState("2025-26");

  const {
    inHouseData,
    customerComplaintsData,
    financialYears,
    summaryBreakdown,
    loading,
    error,
    refresh,
    saveMonthMetric,
    deleteMonthMetric,
  } = useCmsCategoryMetrics("TOTAL_DEFECTS", financialYear, setFinancialYear);

  // Dedicated modal state for Graph 3 (In House Rejection)
  const [inHouseModal, setInHouseModal] = useState({ isOpen: false, initialMonth: null });

  // Dedicated modal state for Graph 4 (Customer Complaints)
  const [complaintsModal, setComplaintsModal] = useState({ isOpen: false, initialMonth: null });

  const fyOptions = financialYears.length > 0 ? financialYears : [financialYear];

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      {/* CMS Module Page 2 Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white select-none">
            Total Defects
          </h2>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Loading..." : "Refresh"}</span>
        </button>
      </div>

      {/* Financial Year Selector Filter & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-semibold text-slate-700">Financial Year:</span>
          <div className="relative">
            <select
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              disabled={loading}
              className="appearance-none bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-3 pr-8 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs outline-none focus:border-[#0047AB] focus:ring-1 focus:ring-[#0047AB] cursor-pointer disabled:opacity-60"
            >
              {fyOptions.map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {summaryBreakdown.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {summaryBreakdown.map((item) => (
              <div
                key={`${item.defectCategory}-${item.defectType}`}
                className="bg-white border border-slate-200/80 rounded-lg px-3 py-1.5 text-[11px] text-slate-600 shadow-2xs flex items-center gap-2"
              >
                <span className="font-bold text-slate-800">
                  {item.defectType === "IN_HOUSE_REJECTION"
                    ? "In House"
                    : "Complaints"}
                  :
                </span>
                <span>
                  Actual <strong>{item.totalActual}</strong> / Target{" "}
                  <strong>{item.totalTarget}</strong>
                </span>
                <span className="text-emerald-700 font-semibold">
                  ({item.monthsWithinTarget} safe)
                </span>
                {item.monthsAboveTarget > 0 && (
                  <span className="text-rose-600 font-semibold">
                    ({item.monthsAboveTarget} above)
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* API Error Alert */}
      {error && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="px-3 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2-Column Defect Tracking Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 pb-6">
        {/* Graph 3: In House Rejection (Scale 0 to 15.0 in steps of 1.5) */}
        <DefectTrendChart
          title="In House Rejection"
          subtitle="Monthly Target & Actual tracking"
          chartId="total-inhouse"
          icon={<AlertOctagon className="w-4 h-4 stroke-[2.2]" />}
          months={inHouseData.map((d) => d.month)}
          data={inHouseData}
          defaultMaxY={15.0}
          stepY={1.5}
          onAddDataClick={(month) =>
            setInHouseModal({ isOpen: true, initialMonth: month || null })
          }
        />

        {/* Graph 4: Customer Complaints (Scale 0 to 3.5 in steps of 0.5) */}
        <DefectTrendChart
          title="Customer Complaints"
          subtitle="Monthly Target & Actual tracking"
          chartId="total-complaints"
          icon={<ShieldAlert className="w-4 h-4 stroke-[2.2]" />}
          months={customerComplaintsData.map((d) => d.month)}
          data={customerComplaintsData}
          defaultMaxY={3.5}
          stepY={0.5}
          onAddDataClick={(month) =>
            setComplaintsModal({ isOpen: true, initialMonth: month || null })
          }
        />
      </div>

      {/* Popup Modal 3: In House Rejection */}
      <AddMonthDataModal
        isOpen={inHouseModal.isOpen}
        onClose={() => setInHouseModal({ isOpen: false, initialMonth: null })}
        chartTitle="In House Rejection"
        initialMonth={inHouseModal.initialMonth}
        currentData={inHouseData}
        onSave={(entry) => saveMonthMetric("IN_HOUSE_REJECTION", entry)}
        onDelete={deleteMonthMetric}
      />

      {/* Popup Modal 4: Customer Complaints */}
      <AddMonthDataModal
        isOpen={complaintsModal.isOpen}
        onClose={() => setComplaintsModal({ isOpen: false, initialMonth: null })}
        chartTitle="Customer Complaints"
        initialMonth={complaintsModal.initialMonth}
        currentData={customerComplaintsData}
        onSave={(entry) => saveMonthMetric("CUSTOMER_COMPLAINTS", entry)}
        onDelete={deleteMonthMetric}
      />
    </div>
  );
}

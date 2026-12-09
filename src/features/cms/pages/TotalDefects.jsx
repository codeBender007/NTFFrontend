import React, { useState } from 'react'
import { ChevronDown, AlertOctagon, ShieldAlert } from 'lucide-react'
import DefectTrendChart from '../components/DefectTrendChart.jsx'
import AddMonthDataModal from '../components/AddMonthDataModal.jsx'
import { useCmsGraphData } from '../utils/cmsStorage.js'

export default function TotalDefects() {
  const [financialYear, setFinancialYear] = useState('2025-26')

  const { data: inHouseData, updateMonthEntry: updateInHouse } = useCmsGraphData(
    'total-inhouse',
    financialYear
  )
  const { data: customerComplaintsData, updateMonthEntry: updateComplaints } = useCmsGraphData(
    'total-complaints',
    financialYear
  )

  // Dedicated modal state for Graph 3 (In House Rejection)
  const [inHouseModal, setInHouseModal] = useState({ isOpen: false, initialMonth: null })

  // Dedicated modal state for Graph 4 (Customer Complaints)
  const [complaintsModal, setComplaintsModal] = useState({ isOpen: false, initialMonth: null })

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      {/* CMS Module Page 2 Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white select-none">
            Total Defects
          </h2>
        </div>
      </div>

      {/* Financial Year Selector Filter */}
      <div className="flex items-center space-x-2">
        <span className="text-xs font-semibold text-slate-700">Financial Year:</span>
        <div className="relative">
          <select
            value={financialYear}
            onChange={(e) => setFinancialYear(e.target.value)}
            className="appearance-none bg-white border border-slate-300 hover:border-slate-400 rounded-lg pl-3 pr-8 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs outline-none focus:border-[#0047AB] focus:ring-1 focus:ring-[#0047AB] cursor-pointer"
          >
            <option value="2025-26">2025-26</option>
            <option value="2024-25">2024-25</option>
            <option value="2023-24">2023-24</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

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
        onSave={updateInHouse}
      />

      {/* Popup Modal 4: Customer Complaints */}
      <AddMonthDataModal
        isOpen={complaintsModal.isOpen}
        onClose={() => setComplaintsModal({ isOpen: false, initialMonth: null })}
        chartTitle="Customer Complaints"
        initialMonth={complaintsModal.initialMonth}
        currentData={customerComplaintsData}
        onSave={updateComplaints}
      />
    </div>
  )
}

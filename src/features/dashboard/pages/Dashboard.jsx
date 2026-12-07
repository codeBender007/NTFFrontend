import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import Sidebar from '../components/Sidebar.jsx'
import Filters from '@/components/Filters.jsx'
import DailyManpowerChart from '../components/DailyManpowerChart.jsx'
import AttritionRateChart from '../components/AttritionRateChart.jsx'
import AbsenteeismRateChart from '../components/AbsenteeismRateChart.jsx'
import DailySalaryChart from '../components/DailySalaryChart.jsx'
import DojoManpowerChart from '../components/DojoManpowerChart.jsx'
import SkillLevelDistributionChart from '../components/SkillLevelDistributionChart.jsx'
import GenderDistributionChart from '../components/GenderDistributionChart.jsx'
import OperatorsRequiredVsAvailable from '../components/OperatorsRequiredVsAvailable.jsx'
// import ActionsPlannedForManpower from '../components/ActionsPlannedForManpower.jsx'
import { clearSession } from '@/features/auth/utils/authStorage.js'
import { useSidebar } from '@/contexts/SidebarContext.jsx'
import { useToast } from '@/hooks/useToast.js'
import AttendanceApi from '../services/AttendanceApi'
import {
  ATTENDANCE_UPDATED_EVENT,
  buildAttendanceQueryParams,
  normalizeAnalyticsPayload,
} from '../utils/attendanceUtils'

const INITIAL_FILTERS = {
  plant: '',
  department: '',
  departmentName: '',
  subDepartment: '',
  subDepartmentName: '',
  line: '',
  lineName: '',
  machine: '',
  machineName: '',
  shift: '',
  date: '',
  fromDate: '',
  toDate: '',
  startDate: '',
  endDate: '',
}

export default function Dashboard() {
  const { isCollapsed } = useSidebar()
  const { showError } = useToast()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [analytics, setAnalytics] = useState(null)
  const [loadingMetrics, setLoadingMetrics] = useState(true)
  const [metricsError, setMetricsError] = useState('')
  const fetchSeqRef = useRef(0)

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }, [])

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS)
  }, [])

  const fetchDashboardAttendanceMetrics = useCallback(
    async ({ silentError = false } = {}) => {
      const seq = ++fetchSeqRef.current
      setLoadingMetrics(true)
      setMetricsError('')

      const params = buildAttendanceQueryParams(filters)

      try {
        const analyticsRes = await AttendanceApi.getAnalytics(params)
        if (seq !== fetchSeqRef.current) return
        setAnalytics(normalizeAnalyticsPayload(analyticsRes))
      } catch (err) {
        if (seq !== fetchSeqRef.current) return
        setAnalytics(null)
        const errMsg =
          err?.response?.data?.detail ||
          err?.response?.data?.message ||
          err?.message ||
          'Unable to fetch attendance analytics.'
        setMetricsError(errMsg)
        if (!silentError) {
          showError(errMsg)
        }
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoadingMetrics(false)
        }
      }
    },
    [filters, showError]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDashboardAttendanceMetrics({ silentError: true })
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchDashboardAttendanceMetrics])

  useEffect(() => {
    const handleAttendanceRefresh = (event) => {
      const detail = event?.detail || {}
      if (detail.source === 'upload' && (detail.fromDate || detail.toDate)) {
        setFilters((prev) => ({
          ...prev,
          date: '',
          ...(detail.fromDate ? { fromDate: detail.fromDate, startDate: detail.fromDate } : {}),
          ...(detail.toDate ? { toDate: detail.toDate, endDate: detail.toDate } : {}),
        }))
        return
      }
      fetchDashboardAttendanceMetrics({ silentError: true })
    }

    window.addEventListener(ATTENDANCE_UPDATED_EVENT, handleAttendanceRefresh)
    return () => {
      window.removeEventListener(ATTENDANCE_UPDATED_EVENT, handleAttendanceRefresh)
    }
  }, [fetchDashboardAttendanceMetrics])

  const handleLogout = () => {
    clearSession()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#f0f4f9] flex flex-col font-sans text-slate-800">
      {/* Top Navigation Bar: Pinned to top */}
      <Navbar
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        isSidebarOpen={sidebarOpen}
      />

      {/* Main Container */}
      <div className="flex flex-1 relative">
        {/* Left Sidebar: Collapsible on mobile/tablet, fixed on desktop */}
        <Sidebar
          activeTab="Dashboard"
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Right Main Content Area: Responsive margins matching sidebar collapse */}
        <main
          className={`flex-1 p-3 sm:p-4 md:p-5 min-h-[calc(100vh-64px)] overflow-x-hidden transition-all duration-300 ${
            isCollapsed ? 'ml-0 lg:ml-20' : 'ml-0 lg:ml-60'
          }`}
        >
          {/* DOJO 2.0 Monitoring Dashboard- CTQ Stations Banner */}
          <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base md:text-xl font-bold font-serif tracking-tight text-white select-none">
              DOJO 2.0 Monitoring Dashboard- CTQ Stations
            </h2>
            <button
              type="button"
              onClick={() => fetchDashboardAttendanceMetrics()}
              disabled={loadingMetrics}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-white px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingMetrics ? 'animate-spin' : ''}`}
              />
              <span>{loadingMetrics ? 'Syncing...' : 'Refresh Analytics'}</span>
            </button>
          </div>

          {/* Responsive Filter Bar (Plant, Department, Sub-dept, Line, Machine, Shift, Date) */}
          <Filters
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
          />

          {metricsError && (
            <div
              role="alert"
              className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900"
            >
              <span>
                Backend Attendance Analytics unavailable ({metricsError}).
              </span>
              <button
                type="button"
                onClick={() => fetchDashboardAttendanceMetrics()}
                className="font-semibold underline hover:text-amber-950 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Main Content Grid: Graphs on Left, Operators & Actions on Right */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-8">
            {/* Left/Center Section: Graphs */}
            <div className="lg:col-span-8 xl:col-span-9 flex flex-col space-y-4">
              {/* Top Row: Daily Manpower Bar Chart & Attrition Rate Trend */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DailyManpowerChart
                  title="Daily Manpower"
                  data={analytics?.dailyManpower}
                />

                <AttritionRateChart data={analytics?.attritionRate} />
              </div>

              {/* Middle Row: Daily Salary Bar Chart & Absenteeism Rate Bar Chart */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DailySalaryChart data={analytics?.dailySalary} />

                <AbsenteeismRateChart data={analytics?.absenteeismRate} />
              </div>

              {/* Row 3: Dojo Manpower Trend & Skill Level Distribution (Side by Side) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DojoManpowerChart />

                <SkillLevelDistributionChart />
              </div>

              {/* Bottom Row: Gender Distribution */}
              <div className="w-full">
                <GenderDistributionChart />
              </div>
            </div>

            {/* Right Side: Operators Required vs Available (Actions Planned for Manpower Shortage commented out below) */}
            <div className="lg:col-span-4 xl:col-span-3 grid grid-cols-1 gap-4 self-start">
              <OperatorsRequiredVsAvailable />
              {/* <ActionsPlannedForManpower /> */}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

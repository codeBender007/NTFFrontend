import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import Sidebar from '../components/Sidebar.jsx'
import Filters from '@/components/Filters.jsx'
import OperatorsRequiredVsAvailable from '../components/OperatorsRequiredVsAvailable.jsx'
import DailyManpowerChart from '../components/DailyManpowerChart.jsx'
import AttritionRateChart from '../components/AttritionRateChart.jsx'
import AbsenteeismRateChart from '../components/AbsenteeismRateChart.jsx'
import DailySalaryChart from '../components/DailySalaryChart.jsx'
import DojoManpowerChart from '../components/DojoManpowerChart.jsx'
import SkillLevelDistributionChart from '../components/SkillLevelDistributionChart.jsx'
import GenderDistributionChart from '../components/GenderDistributionChart.jsx'
// import ActionsPlannedForManpower from '../components/ActionsPlannedForManpower.jsx'
import { clearSession } from '@/features/auth/utils/authStorage.js'
import { useSidebar } from '@/contexts/SidebarContext.jsx'
import { useToast } from '@/hooks/useToast.js'
import DashboardApi from '../services/DashboardApi.js'
import { ATTENDANCE_UPDATED_EVENT } from '../utils/attendanceUtils.js'
import {
  buildDashboardChartQueryParams,
  extractDashboardApiError,
  normalizeDailyAbsenteeismData,
  normalizeDailyManpowerData,
  normalizeDailySalaryData,
  normalizeGenderDistributionData,
  normalizeMonthlyAttritionData,
  normalizeSkillLevelDistributionData,
} from '../utils/dashboardChartUtils.js'

const INITIAL_FILTERS = {
  plant: '',
  plantName: '',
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

const CHART_FETCHERS = {
  dailyManpower: {
    fetch: (params, config) => DashboardApi.getDailyManpower(params, config),
    normalize: normalizeDailyManpowerData,
    scopeToCurrentMonth: true,
    fallbackError: 'Unable to load Daily Manpower data.',
  },
  monthlyAttrition: {
    fetch: (params, config) => DashboardApi.getMonthlyAttrition(params, config),
    normalize: normalizeMonthlyAttritionData,
    scopeToCurrentMonth: false,
    fallbackError: 'Unable to load Monthly Attrition data.',
  },
  dailySalary: {
    fetch: (params, config) => DashboardApi.getDailySalary(params, config),
    normalize: normalizeDailySalaryData,
    scopeToCurrentMonth: true,
    fallbackError: 'Unable to load Daily Salary Distribution data.',
  },

  dailyAbsenteeism: {
    fetch: (params, config) => DashboardApi.getDailyAbsenteeism(params, config),
    normalize: normalizeDailyAbsenteeismData,
    scopeToCurrentMonth: true,
    fallbackError: 'Unable to load Daily Absenteeism data.',
  },
  skillLevelDistribution: {
    fetch: (params, config) => DashboardApi.getSkillLevelDistribution(params, config),
    normalize: normalizeSkillLevelDistributionData,
    scopeToCurrentMonth: false,
    fallbackError: 'Unable to load Skill Level Distribution data.',
  },
  genderDistribution: {
    fetch: (params, config) => DashboardApi.getGenderDistribution(params, config),
    normalize: normalizeGenderDistributionData,
    scopeToCurrentMonth: true,
    fallbackError: 'Unable to load Gender Distribution data.',
  },
}

const CHART_KEYS = Object.keys(CHART_FETCHERS)

const perfMark = (name) => {
  if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
    try {
      performance.mark(name)
    } catch {
      // Ignore performance API errors
    }
  }
}

const perfMeasure = (name, startMark, endMark) => {
  if (typeof performance !== 'undefined' && typeof performance.measure === 'function') {
    try {
      performance.measure(name, startMark, endMark)
    } catch {
      // Ignore missing marks
    }
  }
}

const buildInitialChartsState = (queryParams, monthScopedQueryParams) => {
  perfMark('dashboard:mount')
  return CHART_KEYS.reduce((acc, key) => {
    const descriptor = CHART_FETCHERS[key]
    const requestParams = descriptor.scopeToCurrentMonth
      ? monthScopedQueryParams
      : queryParams
    const cached = DashboardApi.getCachedNormalizedChart(key, requestParams)
    if (cached) {
      acc[key] = {
        data: cached.data,
        loading: cached.isStale,
        error: '',
      }
    } else {
      acc[key] = { data: null, loading: true, error: '' }
    }
    return acc
  }, {})
}

export default function Dashboard() {
  const { isCollapsed } = useSidebar()
  const { showError } = useToast()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  const showErrorRef = useRef(showError)
  useEffect(() => {
    showErrorRef.current = showError
  }, [showError])

  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const chartSeqRefs = useRef({})

  const queryParamsKey = useMemo(
    () => JSON.stringify(buildDashboardChartQueryParams(filters)),
    [filters]
  )
  const queryParams = useMemo(
    () => JSON.parse(queryParamsKey),
    [queryParamsKey]
  )
  const nowDate = new Date()
  const currentMonthKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`

  const monthScopedParamsKey = useMemo(
    () =>
      JSON.stringify(
        buildDashboardChartQueryParams(filters, { defaultToCurrentMonth: true })
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters, currentMonthKey]
  )
  const monthScopedQueryParams = useMemo(
    () => JSON.parse(monthScopedParamsKey),
    [monthScopedParamsKey]
  )
  const normalizeScope = useMemo(
    () => ({
      fromDate: monthScopedQueryParams.from_date || '',
      toDate: monthScopedQueryParams.to_date || '',
      date: monthScopedQueryParams.date || '',
    }),
    [monthScopedQueryParams]
  )

  const [chartsState, setChartsState] = useState(() =>
    buildInitialChartsState(queryParams, monthScopedQueryParams)
  )

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }, [])

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS)
  }, [])

  const fetchSingleChart = useCallback(
    async (
      chartKey,
      { notifyError = false, forceRefresh = false, signal, skipLoadingSet = false } = {}
    ) => {
      const descriptor = CHART_FETCHERS[chartKey]
      if (!descriptor) return true

      const requestParams = descriptor.scopeToCurrentMonth
        ? monthScopedQueryParams
        : queryParams

      const cached = !forceRefresh
        ? DashboardApi.getCachedNormalizedChart(chartKey, requestParams)
        : null

      if (cached && !cached.isStale) {
        setChartsState((prev) => {
          const cur = prev[chartKey]
          if (cur && cur.data === cached.data && !cur.loading && !cur.error) {
            return prev
          }
          return {
            ...prev,
            [chartKey]: {
              data: cached.data,
              loading: false,
              error: '',
            },
          }
        })
        return true
      }

      const nextSeq = (chartSeqRefs.current[chartKey] || 0) + 1
      chartSeqRefs.current[chartKey] = nextSeq

      if (!skipLoadingSet) {
        setChartsState((prev) => {
          const cur = prev[chartKey]
          const nextData = cached ? cached.data : cur?.data ?? null
          if (cur && cur.loading === true && cur.error === '' && cur.data === nextData) {
            return prev
          }
          return {
            ...prev,
            [chartKey]: {
              data: nextData,
              loading: true,
              error: '',
            },
          }
        })
      }

      try {
        const res = await descriptor.fetch(requestParams, {
          forceRefresh: forceRefresh || Boolean(cached?.isStale),
          signal,
        })
        if (signal?.aborted || chartSeqRefs.current[chartKey] !== nextSeq) return true

        const normalized = descriptor.normalize(res, normalizeScope)
        DashboardApi.setCachedNormalizedChart(chartKey, requestParams, normalized)
        perfMark(`dashboard:chart:${chartKey}`)
        perfMeasure(`dashboard:ttfb:${chartKey}`, 'dashboard:fetch-start', `dashboard:chart:${chartKey}`)
        setChartsState((prev) => ({
          ...prev,
          [chartKey]: {
            data: normalized,
            loading: false,
            error: '',
          },
        }))
        return true
      } catch (err) {
        if (
          signal?.aborted ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED' ||
          chartSeqRefs.current[chartKey] !== nextSeq
        ) {
          return true
        }

        const errMsg = extractDashboardApiError(err, descriptor.fallbackError)
        setChartsState((prev) => ({
          ...prev,
          [chartKey]: {
            data: cached ? cached.data : prev[chartKey]?.data ?? null,
            loading: false,
            error: errMsg,
          },
        }))
        if (notifyError && typeof showErrorRef.current === 'function') {
          showErrorRef.current(errMsg)
        }
        return false
      }
    },
    [monthScopedQueryParams, queryParams, normalizeScope]
  )

  const retryHandlers = useMemo(
    () =>
      CHART_KEYS.reduce((acc, key) => {
        acc[key] = () => fetchSingleChart(key, { notifyError: true, forceRefresh: true })
        return acc
      }, {}),
    [fetchSingleChart]
  )

  const fetchAllCharts = useCallback(
    async ({ silentError = true, forceRefresh = false, signal } = {}) => {
      if (forceRefresh) {
        DashboardApi.clearCache()
      }

      perfMark('dashboard:fetch-start')

      // Batch loading/cached state transition in a single microtask before parallel requests resolve
      Promise.resolve().then(() => {
        if (signal?.aborted) return
        setChartsState((prev) => {
          let changed = false
          const next = { ...prev }
          for (let i = 0; i < CHART_KEYS.length; i += 1) {
            const key = CHART_KEYS[i]
            const descriptor = CHART_FETCHERS[key]
            const requestParams = descriptor.scopeToCurrentMonth
              ? monthScopedQueryParams
              : queryParams
            const cached = !forceRefresh
              ? DashboardApi.getCachedNormalizedChart(key, requestParams)
              : null
            const targetData = cached ? cached.data : prev[key]?.data ?? null
            const targetLoading = cached ? cached.isStale : true
            const cur = prev[key]
            if (
              !cur ||
              cur.data !== targetData ||
              cur.loading !== targetLoading ||
              cur.error !== ''
            ) {
              next[key] = {
                data: targetData,
                loading: targetLoading,
                error: '',
              }
              changed = true
            }
          }
          return changed ? next : prev
        })
      })

      const settled = await Promise.allSettled(
        CHART_KEYS.map((key) =>
          fetchSingleChart(key, {
            notifyError: false,
            forceRefresh,
            signal,
            skipLoadingSet: true,
          })
        )
      )

      if (signal?.aborted) return
      perfMark('dashboard:all-ready')
      perfMeasure('dashboard:total-load', 'dashboard:mount', 'dashboard:all-ready')

      const hadFailure = settled.some(
        (res) => res.status === 'rejected' || res.value === false
      )
      if (!silentError && hadFailure && typeof showErrorRef.current === 'function') {
        showErrorRef.current('One or more dashboard chart endpoints failed to load.')
      }
    },
    [fetchSingleChart, monthScopedQueryParams, queryParams]
  )

  useEffect(() => {
    const controller = new AbortController()
    fetchAllCharts({
      silentError: true,
      forceRefresh: false,
      signal: controller.signal,
    })
    return () => controller.abort()
  }, [fetchAllCharts])

  useEffect(() => {
    const handleAttendanceRefresh = (event) => {
      const detail = event?.detail || {}
      if (detail.source === 'upload' && (detail.fromDate || detail.toDate)) {
        setFilters((prev) => ({
          ...prev,
          date: '',
          ...(detail.fromDate
            ? { fromDate: detail.fromDate, startDate: detail.fromDate }
            : {}),
          ...(detail.toDate
            ? { toDate: detail.toDate, endDate: detail.toDate }
            : {}),
        }))
        return
      }
      fetchAllCharts({ silentError: true, forceRefresh: true })
    }

    window.addEventListener(ATTENDANCE_UPDATED_EVENT, handleAttendanceRefresh)
    return () => {
      window.removeEventListener(
        ATTENDANCE_UPDATED_EVENT,
        handleAttendanceRefresh
      )
    }
  }, [fetchAllCharts])

  const isAnyChartLoading = CHART_KEYS.some((key) => chartsState[key]?.loading)
  const failedChartsCount = CHART_KEYS.filter((key) =>
    Boolean(chartsState[key]?.error)
  ).length

  const handleLogout = useCallback(() => {
    clearSession()
    navigate('/login', { replace: true })
  }, [navigate])

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
  }, [])

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false)
  }, [])

  return (
    <div className="min-h-screen bg-[#f0f4f9] flex flex-col font-sans text-slate-800">
      {/* Top Navigation Bar: Pinned to top */}
      <Navbar
        onToggleSidebar={handleToggleSidebar}
        isSidebarOpen={sidebarOpen}
      />

      {/* Main Container */}
      <div className="flex flex-1 relative">
        {/* Left Sidebar: Collapsible on mobile/tablet, fixed on desktop */}
        <Sidebar
          activeTab="Dashboard"
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={handleCloseSidebar}
        />

        {/* Right Main Content Area: Responsive margins matching sidebar collapse */}
        <main
          className={`flex-1 p-3 sm:p-4 md:p-5 min-h-[calc(100vh-64px)] overflow-x-hidden transition-all duration-300 ${isCollapsed ? 'ml-0 lg:ml-20' : 'ml-0 lg:ml-60'
            }`}
        >
          {/* DOJO 2.0 Monitoring Dashboard- CTQ Stations Banner */}
          <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base md:text-xl font-bold font-serif tracking-tight text-white select-none">
              DOJO 2.0 Monitoring Dashboard- CTQ Stations
            </h2>
            <button
              type="button"
              onClick={() => fetchAllCharts({ silentError: false, forceRefresh: true })}
              disabled={isAnyChartLoading}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-white px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isAnyChartLoading ? 'animate-spin' : ''}`}
              />
              <span>{isAnyChartLoading ? 'Syncing...' : 'Refresh Analytics'}</span>
            </button>
          </div>

          {/* Responsive Filter Bar (Plant, Department, Sub-dept, Line, Machine, Shift, Date) */}
          <Filters
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
          />

          {failedChartsCount > 0 && (
            <div
              role="alert"
              className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900"
            >
              <span>
                {failedChartsCount === 1
                  ? '1 dashboard chart failed to load from the backend API.'
                  : `${failedChartsCount} dashboard charts failed to load from the backend APIs.`}
              </span>
              <button
                type="button"
                onClick={() => fetchAllCharts({ silentError: false, forceRefresh: true })}
                className="font-semibold underline hover:text-amber-950 cursor-pointer"
              >
                Retry All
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
                  data={chartsState.dailyManpower.data}
                  loading={chartsState.dailyManpower.loading}
                  error={chartsState.dailyManpower.error}
                  onRetry={retryHandlers.dailyManpower}
                />

                <AttritionRateChart
                  data={chartsState.monthlyAttrition.data?.items}
                  loading={chartsState.monthlyAttrition.loading}
                  error={chartsState.monthlyAttrition.error}
                  onRetry={retryHandlers.monthlyAttrition}
                />
              </div>

              {/* Middle Row: Daily Salary Bar Chart & Absenteeism Rate Bar Chart */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DailySalaryChart
                  data={chartsState.dailySalary.data}
                  loading={chartsState.dailySalary.loading}
                  error={chartsState.dailySalary.error}
                  onRetry={retryHandlers.dailySalary}
                />

                <AbsenteeismRateChart
                  data={chartsState.dailyAbsenteeism.data?.items}
                  summary={chartsState.dailyAbsenteeism.data?.summary}
                  loading={chartsState.dailyAbsenteeism.loading}
                  error={chartsState.dailyAbsenteeism.error}
                  onRetry={retryHandlers.dailyAbsenteeism}
                />
              </div>

              {/* Row 3: Dojo Manpower Trend (keeps mock/random data) & Skill Level Distribution */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DojoManpowerChart />

                <SkillLevelDistributionChart
                  data={chartsState.skillLevelDistribution.data}
                  loading={chartsState.skillLevelDistribution.loading}
                  error={chartsState.skillLevelDistribution.error}
                  onRetry={retryHandlers.skillLevelDistribution}
                />
              </div>

              {/* Bottom Row: Gender Distribution */}
              <div className="w-full">
                <GenderDistributionChart
                  data={chartsState.genderDistribution.data?.items}
                  breakdown={chartsState.genderDistribution.data?.breakdown}
                  loading={chartsState.genderDistribution.loading}
                  error={chartsState.genderDistribution.error}
                  onRetry={retryHandlers.genderDistribution}
                />
              </div>
            </div>

            {/* Right Side: Skill Level Actual Vs Present (Actions Planned for Manpower Shortage commented out below) */}
            <div className="lg:col-span-4 xl:col-span-3 grid grid-cols-1 gap-4 self-start">
              <OperatorsRequiredVsAvailable
                skillLevelDistribution={chartsState.skillLevelDistribution}
                dailyAbsenteeism={chartsState.dailyAbsenteeism}
                monthlyAttrition={chartsState.monthlyAttrition}
              />
              {/* <ActionsPlannedForManpower /> */}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import {
  Search,
  Upload,
  Download,
  Loader2,
  CalendarCheck,
  FileSpreadsheet,
  X,
  AlertTriangle,
  UserPlus,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  CheckCircle2,
  Users,
  Ban,
  Save,
} from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import Sidebar from '../components/Sidebar.jsx'
import Filters from '@/components/Filters.jsx'
import Pagination from '@/components/Pagination.jsx'
import { useSidebar } from '@/contexts/SidebarContext.jsx'
import { useToast } from '@/hooks/useToast.js'
import { validateExcelFile, exportRowsToExcel } from '@/utils/excelUtils'
import { DEFAULT_PAGE_SIZE, paginateRows } from '@/utils/paginationUtils'
import UserApi from '@/features/lms/services/UserApi'
import AttendanceApi from '../services/AttendanceApi'
import {
  ATTENDANCE_UPDATED_EVENT,
  DEFAULT_ATTENDANCE_DATE_COLUMNS,
  UNMATCHED_STATUS_OPTIONS,
  buildAttendanceQueryParams,
  extractPayloadData,
  extractArrayFromPayload,
  buildDateColumnsFromLogs,
  mergeLogsIntoAttendanceRows,
  normalizePeriodRecord,
  normalizeUnmatchedRecord,
  normalizeUnmatchedMeta,
  normalizeSummaryKpis,
  buildUnmatchedExportRows,
  emitAttendanceUpdatedEvent,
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

const PRE_COLUMNS = [
  'SNo.',
  'PAYCODE',
  'Card No',
  'Employee Name',
  'Department Name',
  'Subdept. Name',
  'Designation',
  'Date Of Join',
]

const POST_COLUMNS = [
  'DW',
  'HLD',
  'CL',
  'EL',
  'ML',
  'PL',
  'SL',
  'REST',
  'TOTAL',
  'ABS',
  'Paid_Days',
]

const getApiErrorMessage = (err, fallbackMessage) =>
  err?.response?.data?.detail ||
  err?.response?.data?.message ||
  err?.message ||
  fallbackMessage

const getUnmatchedStatusBadgeClass = (status) => {
  switch (String(status || 'PENDING').toUpperCase()) {
    case 'SYNCED':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300'
    case 'IGNORED':
      return 'bg-slate-200 text-slate-700 border-slate-300'
    default:
      return 'bg-amber-100 text-amber-900 border-amber-300'
  }
}

export default function Attendance() {
  const { isCollapsed } = useSidebar()
  const { showSuccess, showError, showInfo } = useToast()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedPeriodId, setSelectedPeriodId] = useState('')
  const [unmatchedStatusFilter, setUnmatchedStatusFilter] = useState('ALL')

  const [attendanceRows, setAttendanceRows] = useState([])
  const [dateColumns, setDateColumns] = useState(DEFAULT_ATTENDANCE_DATE_COLUMNS)
  const [summaryKpis, setSummaryKpis] = useState(null)
  const [periods, setPeriods] = useState([])
  const [unmatchedRecords, setUnmatchedRecords] = useState([])
  const [unmatchedMeta, setUnmatchedMeta] = useState({
    total: 0,
    pendingCount: 0,
    syncedCount: 0,
    ignoredCount: 0,
  })
  const [unmatchedPage, setUnmatchedPage] = useState(1)
  const [remarkDrafts, setRemarkDrafts] = useState({})

  const [uploadedFileName, setUploadedFileName] = useState(null)
  const [isUnmatchedDismissed, setIsUnmatchedDismissed] = useState(false)
  const [isUnmatchedExpanded, setIsUnmatchedExpanded] = useState(true)

  const [loadingAttendance, setLoadingAttendance] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [syncingUnmatched, setSyncingUnmatched] = useState(false)
  const [updatingUnmatchedId, setUpdatingUnmatchedId] = useState(null)
  const [addingPaycodeKey, setAddingPaycodeKey] = useState(null)
  const [exportingUnmatched, setExportingUnmatched] = useState(false)
  const [loadError, setLoadError] = useState('')

  const fileInputRef = useRef(null)
  const fetchSeqRef = useRef(0)
  const periodsRef = useRef(periods)
  const skipEffectKeyRef = useRef(null)

  useEffect(() => {
    periodsRef.current = periods
  }, [periods])

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    if (key === 'fromDate' || key === 'toDate' || key === 'startDate' || key === 'endDate' || key === 'date') {
      setSelectedPeriodId('')
    }
    setCurrentPage(1)
  }

  const handlePeriodChange = (periodIdValue) => {
    setSelectedPeriodId(periodIdValue)
    setCurrentPage(1)
    if (!periodIdValue) {
      setFilters((prev) => ({
        ...prev,
        date: '',
        fromDate: '',
        toDate: '',
        startDate: '',
        endDate: '',
      }))
      return
    }
    const matchedPeriod = (periodsRef.current || []).find(
      (p) => String(p.id) === String(periodIdValue)
    )
    if (matchedPeriod && (matchedPeriod.fromDate || matchedPeriod.toDate)) {
      setFilters((prev) => ({
        ...prev,
        date: '',
        fromDate: matchedPeriod.fromDate || '',
        startDate: matchedPeriod.fromDate || '',
        toDate: matchedPeriod.toDate || '',
        endDate: matchedPeriod.toDate || '',
      }))
    }
  }

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS)
    setSelectedPeriodId('')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const loadAllAttendanceData = useCallback(
    async ({
      filtersOverride = undefined,
      periodOverride = undefined,
      periodDatesOverride = undefined,
      unmatchedStatusOverride = undefined,
      silentErrors = false,
      recordEffectSkip = false,
    } = {}) => {
      const seq = ++fetchSeqRef.current
      const activeFilters = filtersOverride || filters
      const activePeriodId = periodOverride !== undefined ? periodOverride : selectedPeriodId
      const activeUnmatchedStatus =
        unmatchedStatusOverride !== undefined ? unmatchedStatusOverride : unmatchedStatusFilter

      if (recordEffectSkip) {
        skipEffectKeyRef.current = JSON.stringify({
          filters: activeFilters,
          selectedPeriodId: activePeriodId,
          unmatchedStatusFilter: activeUnmatchedStatus,
        })
      }

      setLoadingAttendance(true)
      setLoadError('')

      const selectedPeriodObj = activePeriodId
        ? (periodsRef.current || []).find((p) => String(p.id) === String(activePeriodId))
        : null

      const periodExtra = {}
      if (selectedPeriodObj?.hasExplicitId) {
        periodExtra.periodId = selectedPeriodObj.id
        periodExtra.period_id = selectedPeriodObj.id
      }

      const activeFromDate = String(
        periodDatesOverride?.fromDate ||
          activeFilters.fromDate ||
          activeFilters.startDate ||
          selectedPeriodObj?.fromDate ||
          ''
      ).trim()
      const activeToDate = String(
        periodDatesOverride?.toDate ||
          activeFilters.toDate ||
          activeFilters.endDate ||
          selectedPeriodObj?.toDate ||
          ''
      ).trim()

      if (activeFromDate) {
        periodExtra.from_date = activeFromDate
        periodExtra.startDate = activeFromDate
      }
      if (activeToDate) {
        periodExtra.to_date = activeToDate
        periodExtra.endDate = activeToDate
      }

      const commonParams = buildAttendanceQueryParams(activeFilters, periodExtra)

      // Keep unmatched query independent of stale date/hierarchy filters so new uploads always surface immediately
      const unmatchedParams = {
        ...(activeUnmatchedStatus && activeUnmatchedStatus !== 'ALL'
          ? { status: activeUnmatchedStatus }
          : {}),
      }

      const [attRes, logsRes, summaryRes, periodsRes, unmatchedRes] =
        await Promise.allSettled([
          AttendanceApi.getAttendance(commonParams),
          AttendanceApi.getAllLogs(commonParams),
          AttendanceApi.getSummary(commonParams),
          AttendanceApi.getPeriods(),
          AttendanceApi.getUnmatched(unmatchedParams),
          AttendanceApi.getAnalytics(commonParams),
        ])

      if (seq !== fetchSeqRef.current) return

      const errors = []

      const rawSummaryRows =
        attRes.status === 'fulfilled'
          ? extractArrayFromPayload(attRes.value, ['attendance', 'summary', 'records'])
          : []
      if (attRes.status === 'rejected') {
        errors.push(getApiErrorMessage(attRes.reason, 'Failed to load attendance summary list.'))
      }

      const rawLogRows =
        logsRes.status === 'fulfilled'
          ? Array.isArray(logsRes.value)
            ? logsRes.value
            : extractArrayFromPayload(logsRes.value, ['logs', 'dailyLogs', 'daily_logs'])
          : []
      if (logsRes.status === 'rejected') {
        console.warn('Attendance logs API error:', logsRes.reason)
      }

      const resolvedDateColumns = buildDateColumnsFromLogs(rawLogRows, rawSummaryRows, {
        fromDate: activeFromDate,
        toDate: activeToDate,
      })
      setDateColumns(resolvedDateColumns)
      setAttendanceRows(
        mergeLogsIntoAttendanceRows(rawSummaryRows, rawLogRows, resolvedDateColumns)
      )

      if (summaryRes.status === 'fulfilled') {
        setSummaryKpis(normalizeSummaryKpis(summaryRes.value))
      } else {
        setSummaryKpis(null)
      }

      if (periodsRes.status === 'fulfilled') {
        const rawPeriods = extractArrayFromPayload(periodsRes.value, ['periods'])
        setPeriods(rawPeriods.map((p, idx) => normalizePeriodRecord(p, idx)))
      }

      if (unmatchedRes.status === 'fulfilled') {
        const rawUnmatched = extractArrayFromPayload(unmatchedRes.value, [
          'unmatched',
          'unmapped',
          'records',
        ])
        const normalizedUnmatched = rawUnmatched
          .map((u, idx) => normalizeUnmatchedRecord(u, idx))
          .sort((a, b) => {
            const timeDiff =
              Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
            if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff
            return (Number(b.id) || 0) - (Number(a.id) || 0)
          })
        setUnmatchedRecords(normalizedUnmatched)
        setUnmatchedMeta(normalizeUnmatchedMeta(unmatchedRes.value, normalizedUnmatched))
        setRemarkDrafts((prev) => {
          const next = {}
          normalizedUnmatched.forEach((item) => {
            next[item.id] =
              prev[item.id] !== undefined ? prev[item.id] : item.remarks || ''
          })
          return next
        })
      } else {
        errors.push(
          getApiErrorMessage(unmatchedRes.reason, 'Failed to load unmatched attendance records.')
        )
      }

      if (errors.length > 0) {
        const firstErr = errors[0]
        setLoadError(firstErr)
        if (!silentErrors) {
          showError(firstErr)
        }
      }

      setLoadingAttendance(false)
    },
    [filters, selectedPeriodId, unmatchedStatusFilter, showError]
  )

  useEffect(() => {
    const currentKey = JSON.stringify({
      filters,
      selectedPeriodId,
      unmatchedStatusFilter,
    })
    if (skipEffectKeyRef.current === currentKey) {
      skipEffectKeyRef.current = null
      return undefined
    }
    skipEffectKeyRef.current = null

    const timer = setTimeout(() => {
      loadAllAttendanceData()
    }, 0)
    return () => clearTimeout(timer)
  }, [filters, selectedPeriodId, unmatchedStatusFilter, loadAllAttendanceData])

  // Re-sync unmatched records when Users table updates in this session
  useEffect(() => {
    const handleUserUpdated = async () => {
      try {
        await AttendanceApi.syncUnmatched(
          selectedPeriodId ? { periodId: selectedPeriodId } : {}
        )
        await loadAllAttendanceData({ silentErrors: true })
        emitAttendanceUpdatedEvent({ source: 'user-updated' })
      } catch (err) {
        console.warn('Background unmatched paycode sync failed:', err)
      }
    }

    window.addEventListener('ntf:user-updated', handleUserUpdated)
    return () => {
      window.removeEventListener('ntf:user-updated', handleUserUpdated)
    }
  }, [selectedPeriodId, loadAllAttendanceData])

  // Upload Attendance Excel/CSV directly to POST /api/v1/dashboard/attendance/upload-excel
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file || uploading) return

    setUploading(true)
    try {
      validateExcelFile(file, {
        allowedExtensions: ['.xlsx', '.xls', '.csv'],
      })

      const formData = new FormData()
      formData.append('file', file)

      const response = await AttendanceApi.uploadExcel(formData)
      const payload = extractPayloadData(response) || {}

      const matchedCount = Number(
        payload.matchedCount ??
        payload.matched_count ??
        payload.matchedRecords ??
        payload.matched_records ??
        payload.data?.matchedCount ??
        payload.data?.matched_count
      )
      const unmatchedCount = Number(
        payload.unmatchedCount ??
        payload.unmatched_count ??
        payload.unmatchedRecords ??
        payload.unmatched_records ??
        payload.data?.unmatchedCount ??
        payload.data?.unmatched_count
      )
      const uploadedFromDate = String(
        payload.fromDate ??
        payload.from_date ??
        payload.data?.fromDate ??
        payload.data?.from_date ??
        ''
      ).trim()
      const uploadedToDate = String(
        payload.toDate ??
        payload.to_date ??
        payload.data?.toDate ??
        payload.data?.to_date ??
        ''
      ).trim()
      const uploadedPeriodId =
        payload.periodId ??
        payload.period_id ??
        payload.data?.periodId ??
        payload.data?.period_id ??
        (uploadedFromDate && uploadedToDate ? `${uploadedFromDate}_${uploadedToDate}` : '')

      const nextFilters = {
        ...filters,
        date: '',
        ...(uploadedFromDate ? { fromDate: uploadedFromDate, startDate: uploadedFromDate } : {}),
        ...(uploadedToDate ? { toDate: uploadedToDate, endDate: uploadedToDate } : {}),
      }
      const nextPeriodId = uploadedPeriodId ? String(uploadedPeriodId) : ''

      const immediateUnmatched = Array.isArray(payload.unmatchedEmployees)
        ? payload.unmatchedEmployees
        : Array.isArray(payload.data?.unmatchedEmployees)
          ? payload.data.unmatchedEmployees
          : []
      const normalizedImmediateUnmatched = immediateUnmatched.map((u, idx) =>
        normalizeUnmatchedRecord(u, idx)
      )

      // Clear stale in-memory table/summary/date state and seed immediate unmatched list before refetching
      setAttendanceRows([])
      setSummaryKpis(null)
      setUnmatchedRecords(normalizedImmediateUnmatched)
      setUnmatchedMeta({
        total: Number.isFinite(unmatchedCount)
          ? unmatchedCount
          : normalizedImmediateUnmatched.length,
        pendingCount: normalizedImmediateUnmatched.filter((r) => r.status === 'PENDING').length ||
          (Number.isFinite(unmatchedCount) ? unmatchedCount : 0),
        syncedCount: 0,
        ignoredCount: 0,
      })
      setUnmatchedStatusFilter('ALL')
      setUnmatchedPage(1)
      setDateColumns(
        buildDateColumnsFromLogs([], [], {
          fromDate: uploadedFromDate,
          toDate: uploadedToDate,
        })
      )
      setFilters(nextFilters)
      setSelectedPeriodId(nextPeriodId)
      setUploadedFileName(file.name)
      setIsUnmatchedDismissed(false)
      setIsUnmatchedExpanded(true)
      setCurrentPage(1)

      await loadAllAttendanceData({
        filtersOverride: nextFilters,
        periodOverride: nextPeriodId,
        periodDatesOverride: {
          fromDate: uploadedFromDate,
          toDate: uploadedToDate,
        },
        unmatchedStatusOverride: 'ALL',
        recordEffectSkip: true,
      })
      emitAttendanceUpdatedEvent({
        source: 'upload',
        fileName: file.name,
        fromDate: uploadedFromDate,
        toDate: uploadedToDate,
      })

      if (Number.isFinite(unmatchedCount) && unmatchedCount > 0) {
        if (Number.isFinite(matchedCount) && matchedCount === 0) {
          showError(
            `Uploaded "${file.name}": 0 matched records. ${unmatchedCount} unmatched employee${unmatchedCount === 1 ? '' : 's'} logged and excluded from Dashboard.`
          )
        } else {
          showInfo(
            `Uploaded "${file.name}": ${Number.isFinite(matchedCount) ? matchedCount : 'matched'} record(s) processed; ${unmatchedCount} unmatched paycode${unmatchedCount === 1 ? '' : 's'} flagged.`
          )
        }
      } else {
        showSuccess(
          payload.message ||
          `Excel "${file.name}" uploaded and processed successfully${Number.isFinite(matchedCount) ? ` (${matchedCount} matched)` : ''}.`
        )
      }
    } catch (err) {
      console.error('Attendance Excel upload error:', err)
      showError(
        getApiErrorMessage(err, 'Failed to upload Excel file. Please verify the file format.')
      )
    } finally {
      setUploading(false)
      if (e?.target) e.target.value = ''
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleClearUploadedFile = () => {
    setUploadedFileName(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // POST /api/v1/dashboard/attendance/unmatched/sync
  const handleSyncUnmatched = async () => {
    if (syncingUnmatched) return
    setSyncingUnmatched(true)
    try {
      const payload = selectedPeriodId ? { periodId: selectedPeriodId } : {}
      const res = await AttendanceApi.syncUnmatched(payload)
      const data = extractPayloadData(res) || {}
      const syncedCount = Number(
        data.syncedCount ??
        data.synced_count ??
        data.matchedCount ??
        data.matched_count ??
        data.data?.syncedCount ??
        data.data?.synced_count
      )

      await loadAllAttendanceData()
      emitAttendanceUpdatedEvent({ source: 'sync' })

      if (Number.isFinite(syncedCount)) {
        if (syncedCount > 0) {
          showSuccess(
            `Re-synced ${syncedCount} unmatched record${syncedCount === 1 ? '' : 's'} to matched Attendance & Dashboard.`
          )
        } else {
          showInfo('Sync complete. No new matching Users paycodes found for PENDING records.')
        }
      } else {
        showSuccess(data.message || 'Unmatched attendance records synced with Users table.')
      }
    } catch (err) {
      console.error('Unmatched sync error:', err)
      showError(getApiErrorMessage(err, 'Failed to sync unmatched attendance records.'))
    } finally {
      setSyncingUnmatched(false)
    }
  }

  // PATCH /api/v1/dashboard/attendance/unmatched/{unmapped_id}
  const handleUpdateUnmatchedRecord = async (row, nextStatus, overrideRemarks = undefined) => {
    if (!row?.id || updatingUnmatchedId) return
    setUpdatingUnmatchedId(row.id)
    try {
      const remarksValue =
        overrideRemarks !== undefined
          ? overrideRemarks
          : remarkDrafts[row.id] ?? row.remarks ?? ''

      await AttendanceApi.updateUnmatched(row.id, {
        status: nextStatus,
        remarks: String(remarksValue).trim(),
      })

      await loadAllAttendanceData()
      emitAttendanceUpdatedEvent({ source: 'unmatched-patch', id: row.id, status: nextStatus })
      showSuccess(
        `Updated ${row.employeeName || row.paycode || 'record'} to ${nextStatus}.`
      )
    } catch (err) {
      console.error('Update unmatched record error:', err)
      showError(getApiErrorMessage(err, 'Failed to update unmatched attendance record.'))
    } finally {
      setUpdatingUnmatchedId(null)
    }
  }

  // Quick-create user via Users API, then trigger backend POST /unmatched/sync
  const handleAddUnmatchedUser = async (row) => {
    const cleanPaycode = String(row?.paycode || '').trim()
    if (!cleanPaycode) {
      showError('Cannot add employee without a valid PAYCODE.')
      return
    }
    if (addingPaycodeKey) return

    const rowKey = row.id ?? cleanPaycode
    setAddingPaycodeKey(rowKey)

    const cleanName = String(row.employeeName || `Employee ${cleanPaycode}`).trim()
    const cleanDept =
      row.departmentName && row.departmentName !== '-' ? String(row.departmentName).trim() : ''
    const cleanSubDept =
      row.subDepartmentName && row.subDepartmentName !== '-'
        ? String(row.subDepartmentName).trim()
        : ''
    const cleanDesignation =
      row.designation && row.designation !== '-' ? String(row.designation).trim() : ''
    const cleanJoinDate =
      row.dateOfJoin && row.dateOfJoin !== '-' ? String(row.dateOfJoin).trim() : ''
    const cleanCardNo = row.cardNo && row.cardNo !== '-' ? String(row.cardNo).trim() : ''

    const userPayload = {
      payCode: cleanPaycode,
      empName: cleanName,
      active: true,
      ...(cleanCardNo ? { cardNo: cleanCardNo } : {}),
      ...(cleanDept ? { departmentName: cleanDept } : {}),
      ...(cleanSubDept ? { subDepartmentName: cleanSubDept } : {}),
      ...(cleanDesignation ? { designation: cleanDesignation } : {}),
      ...(cleanJoinDate ? { dateOfJoining: cleanJoinDate } : {}),
    }

    try {
      await UserApi.createUser(userPayload)
      await AttendanceApi.syncUnmatched({ payCode: cleanPaycode })
      await loadAllAttendanceData()
      emitAttendanceUpdatedEvent({ source: 'add-user-sync', payCode: cleanPaycode })
      showSuccess(
        `Added ${cleanName} (${cleanPaycode}) to Users and synced attendance to Dashboard.`
      )
    } catch (err) {
      console.error('Add to Users & sync error:', err)
      showError(
        getApiErrorMessage(
          err,
          'Failed to add user and sync unmatched attendance record.'
        )
      )
    } finally {
      setAddingPaycodeKey(null)
    }
  }

  const handleExportUnmatched = async () => {
    if (exportingUnmatched || unmatchedRecords.length === 0) return
    setExportingUnmatched(true)
    try {
      const exportRows = buildUnmatchedExportRows(unmatchedRecords)
      const result = await exportRowsToExcel({
        rows: exportRows,
        sheetName: 'Unmatched Employees',
        fileNamePrefix: 'unmatched_attendance_employees',
      })
      showSuccess(
        `Exported ${result.count} unmatched record${result.count === 1 ? '' : 's'} to ${result.fileName}.`
      )
    } catch (err) {
      console.error('Unmatched list export error:', err)
      showError(err?.message || 'Failed to export unmatched employees list.')
    } finally {
      setExportingUnmatched(false)
    }
  }

  // Client-side quick text search over backend-filtered matched rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return attendanceRows
    return attendanceRows.filter((r) => {
      return (
        String(r.employeeName || '').toLowerCase().includes(q) ||
        String(r.paycode || '').toLowerCase().includes(q) ||
        String(r.cardNo || '').toLowerCase().includes(q) ||
        String(r.departmentName || '').toLowerCase().includes(q) ||
        String(r.subDepartmentName || '').toLowerCase().includes(q) ||
        String(r.designation || '').toLowerCase().includes(q)
      )
    })
  }, [searchQuery, attendanceRows])

  const {
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedRows,
  } = useMemo(
    () => paginateRows(filteredRows, currentPage, DEFAULT_PAGE_SIZE),
    [filteredRows, currentPage]
  )

  const pendingUnmatchedCount = useMemo(
    () =>
      unmatchedRecords.filter(
        (r) => String(r.status || 'PENDING').toUpperCase() === 'PENDING'
      ).length,
    [unmatchedRecords]
  )

  const {
    totalPages: unmatchedTotalPages,
    safeCurrentPage: safeUnmatchedPage,
    startIndex: unmatchedStartIndex,
    endIndex: unmatchedEndIndex,
    paginatedRows: paginatedUnmatchedRows,
  } = useMemo(
    () => paginateRows(unmatchedRecords, unmatchedPage, DEFAULT_PAGE_SIZE),
    [unmatchedRecords, unmatchedPage]
  )

  const getStatusBadge = (val) => {
    switch (String(val || '').trim().toUpperCase()) {
      case 'P':
      case 'PRESENT':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100'
      case 'A':
      case 'ABSENT':
        return 'bg-rose-50 text-rose-700 border-rose-300 font-bold hover:bg-rose-100'
      case 'HLD':
      case 'POH':
      case 'HOLIDAY':
      case 'HD':
      case 'HALF_DAY':
      case 'MIS':
      case 'MIS_PUNCH':
        return 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100'
      case 'WO':
      case 'POW':
      case 'WEEKLY_OFF':
        return 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
      case 'CL':
      case 'EL':
      case 'SL':
      case 'ML':
      case 'PL':
      case 'LEAVE':
        return 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
      default:
        return 'bg-slate-50 text-slate-600 border-slate-200'
    }
  }

  return (
    <div className="min-h-screen bg-[#f0f4f9] flex flex-col font-sans text-slate-800">
      <Navbar
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        isSidebarOpen={sidebarOpen}
      />

      <div className="flex flex-1 relative">
        <Sidebar
          activeTab="Attendance"
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main
          className={`flex-1 p-3 sm:p-4 md:p-5 min-h-[calc(100vh-64px)] overflow-x-hidden transition-all duration-300 ${isCollapsed ? 'ml-0 lg:ml-20' : 'ml-0 lg:ml-60'
            }`}
        >
          {/* Header Banner */}
          <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base md:text-xl font-bold font-serif tracking-tight text-white select-none">
                DOJO 2.0 Monitoring Dashboard - Attendance Sheet
              </h2>
            </div>
            <button
              type="button"
              onClick={() => loadAllAttendanceData()}
              disabled={loadingAttendance}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/20 text-white px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingAttendance ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {/* Top Filter Bar */}
          <Filters
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
          />

          {/* Summary KPI Strip from GET /api/v1/dashboard/attendance/summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-3.5">
            <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Matched Employees</span>
                <Users className="w-3.5 h-3.5 text-[#0284c7]" />
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {loadingAttendance && !summaryKpis
                  ? '...'
                  : summaryKpis?.matchedEmployees ?? attendanceRows.length}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Total Present / DW</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                {loadingAttendance && !summaryKpis
                  ? '...'
                  : summaryKpis?.totalPresent ??
                  attendanceRows.reduce((sum, r) => sum + (Number(r.dw) || 0), 0)}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Total Absent (ABS)</span>
                <Ban className="w-3.5 h-3.5 text-rose-600" />
              </div>
              <div className="text-lg font-bold text-rose-700 mt-0.5">
                {loadingAttendance && !summaryKpis
                  ? '...'
                  : summaryKpis?.totalAbsent ??
                  attendanceRows.reduce((sum, r) => sum + (Number(r.abs) || 0), 0)}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Total Paid Days</span>
                <CalendarCheck className="w-3.5 h-3.5 text-[#0b295c]" />
              </div>
              <div className="text-lg font-bold text-[#0b295c] mt-0.5">
                {loadingAttendance && !summaryKpis
                  ? '...'
                  : summaryKpis?.totalPaidDays ??
                  attendanceRows.reduce((sum, r) => sum + (Number(r.paidDays) || 0), 0)}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-amber-200/90 px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
                <span>Unmatched Paycodes</span>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <div className="text-lg font-bold text-amber-900 mt-0.5">
                {unmatchedMeta.pendingCount || summaryKpis?.unmatchedCount || pendingUnmatchedCount}
              </div>
            </div>
          </div>

          {/* Main Attendance Table Card */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col space-y-3.5">
            {/* Table Action Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 tracking-tight">
                    Daily Attendance Sheet
                  </h3>
                </div>
              </div>

              {/* Controls: Period Selector, Search, and Upload Excel */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Periods Dropdown from GET /api/v1/dashboard/attendance/periods */}
                <select
                  aria-label="Attendance Period"
                  value={selectedPeriodId}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  className="text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 rounded-md px-2.5 py-1.5 h-[32px] min-w-[190px] max-w-[260px] text-slate-700"
                >
                  <option value="">All Uploaded Periods ({periods.length})</option>
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.matchedCount} matched / {p.unmatchedCount} unmatched)
                    </option>
                  ))}
                </select>

                {/* Search */}
                <div className="relative min-w-[210px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setCurrentPage(1)
                    }}
                    placeholder="Search name, code, dept..."
                    className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 rounded-md pl-8 pr-2.5 py-1.5 h-[32px] transition-all"
                  />
                </div>

                {/* Hidden File Input for Excel Upload */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />

                {/* Upload Excel Button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold bg-[#0284c7] hover:bg-[#0369a1] active:scale-95 text-white px-3.5 py-1.5 rounded-md shadow-xs transition-all cursor-pointer h-[32px] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploading ? 'Uploading...' : 'Upload Excel'}</span>
                </button>

                {uploadedFileName && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 pl-2.5 pr-1.5 py-1 rounded-md">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate max-w-[160px] font-medium">
                      {uploadedFileName}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearUploadedFile}
                      aria-label="Clear uploaded file badge"
                      title="Clear file badge"
                      className="inline-flex h-4 w-4 items-center justify-center rounded text-emerald-700/80 hover:bg-emerald-200/70 hover:text-emerald-950 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {unmatchedRecords.length > 0 && isUnmatchedDismissed && (
                  <button
                    type="button"
                    onClick={() => setIsUnmatchedDismissed(false)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      {unmatchedRecords.length} Unmatched Paycode
                      {unmatchedRecords.length === 1 ? '' : 's'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {loadError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => loadAllAttendanceData()}
                  className="font-semibold underline hover:text-rose-950 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Unmatched Employees Section (GET /unmatched, POST /unmatched/sync, PATCH /unmatched/{id}) */}
            {(unmatchedRecords.length > 0 || unmatchedStatusFilter !== 'ALL') &&
              !isUnmatchedDismissed && (
                <div
                  role="region"
                  aria-label="Unmatched attendance paycodes warning"
                  className="rounded-xl border border-amber-300 bg-amber-50/75 p-4 shadow-2xs"
                >
                  <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                        <AlertTriangle className="w-4 h-4 stroke-[2.2]" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                            Unmatched Employees ({unmatchedMeta.total || unmatchedRecords.length})
                          </h4>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-200/90 text-amber-950">
                            Pending: {unmatchedMeta.pendingCount}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/80 border border-amber-300 text-amber-900">
                            Total: {unmatchedMeta.total || unmatchedRecords.length}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-200/80 text-amber-900">
                            Excluded from Dashboard
                          </span>
                        </div>
                        <p className="text-xs text-amber-900/90 leading-relaxed max-w-4xl">
                          These employees have attendance records in the uploaded Excel sheet, but their Paycodes do not exist in the Users table—so they are excluded from Dashboard graphs and analytics until added to Users.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label="Filter unmatched status"
                        value={unmatchedStatusFilter}
                        onChange={(e) => {
                          setUnmatchedStatusFilter(e.target.value)
                          setUnmatchedPage(1)
                        }}
                        className="text-xs bg-white border border-amber-300 text-amber-950 rounded-md px-2.5 py-1.5 h-[30px]"
                      >
                        <option value="ALL">All Statuses</option>
                        {UNMATCHED_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={handleSyncUnmatched}
                        disabled={syncingUnmatched}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#0b295c] hover:bg-[#153e7e] text-white px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {syncingUnmatched ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>{syncingUnmatched ? 'Syncing...' : 'Sync Matched Users'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsUnmatchedExpanded((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
                      >
                        {isUnmatchedExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Hide List</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Show List ({unmatchedRecords.length})</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportUnmatched}
                        disabled={exportingUnmatched || unmatchedRecords.length === 0}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-950 px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {exportingUnmatched ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {exportingUnmatched ? 'Exporting...' : 'Export Unmatched List'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsUnmatchedDismissed(true)}
                        aria-label="Dismiss unmatched employees warning"
                        title="Dismiss warning"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-amber-800 hover:bg-amber-200/70 hover:text-amber-950 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isUnmatchedExpanded && (
                    <div className="mt-3 overflow-x-auto rounded-lg border border-amber-200 bg-white">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-amber-100/70 text-amber-950 border-b border-amber-200">
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">PAYCODE</th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Employee Name
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Department
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">
                              Designation
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap text-center">
                              Summary
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap">Status</th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap min-w-[180px]">
                              Remarks
                            </th>
                            <th className="py-2 px-3 font-semibold whitespace-nowrap text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-100">
                          {unmatchedRecords.length === 0 ? (
                            <tr>
                              <td
                                colSpan={8}
                                className="py-6 text-center text-slate-500 font-medium"
                              >
                                No unmatched records for status &quot;{unmatchedStatusFilter}&quot;.
                              </td>
                            </tr>
                          ) : (
                            paginatedUnmatchedRows.map((row, idx) => {
                              const rowKey = row.id ?? row.paycode ?? idx
                              const hasPaycode = Boolean(String(row.paycode || '').trim())
                              const isAdding = addingPaycodeKey === rowKey
                              const isUpdating = updatingUnmatchedId === row.id
                              const isPending = row.status === 'PENDING'

                              return (
                                <tr
                                  key={`unmatched-${rowKey}-${idx}`}
                                  className="hover:bg-amber-50/50 transition-colors"
                                >
                                  <td className="py-2 px-3 font-semibold text-amber-900 whitespace-nowrap">
                                    {row.paycode ? (
                                      row.paycode
                                    ) : (
                                      <span className="italic text-rose-600">Missing</span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                                    {row.employeeName || '-'}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                                    {row.departmentName || '-'}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                                    {row.designation || '-'}
                                  </td>
                                  <td className="py-2 px-3 text-center whitespace-nowrap text-[11px] text-slate-700">
                                    <span className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 font-medium">
                                      <span>DW: {row.dw ?? 0}</span>
                                      <span className="text-slate-300">|</span>
                                      <span>ABS: {row.abs ?? 0}</span>
                                      <span className="text-slate-300">|</span>
                                      <span className="font-semibold text-[#0284c7]">
                                        Paid: {row.paidDays ?? 0}
                                      </span>
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <select
                                      aria-label={`Status for ${row.paycode || row.employeeName}`}
                                      value={row.status}
                                      disabled={isUpdating}
                                      onChange={(e) =>
                                        handleUpdateUnmatchedRecord(row, e.target.value)
                                      }
                                      className={`text-[11px] font-semibold rounded border px-2 py-1 cursor-pointer disabled:opacity-60 ${getUnmatchedStatusBadgeClass(
                                        row.status
                                      )}`}
                                    >
                                      {UNMATCHED_STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-2 px-3">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={remarkDrafts[row.id] ?? row.remarks ?? ''}
                                        onChange={(e) =>
                                          setRemarkDrafts((prev) => ({
                                            ...prev,
                                            [row.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Add remark..."
                                        className="w-full min-w-[120px] text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-sky-500"
                                      />
                                      <button
                                        type="button"
                                        disabled={isUpdating}
                                        onClick={() =>
                                          handleUpdateUnmatchedRecord(row, row.status)
                                        }
                                        title="Save remarks"
                                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-50"
                                      >
                                        {isUpdating ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Save className="w-3 h-3" />
                                        )}
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    {isPending && (
                                      <button
                                        type="button"
                                        disabled={!hasPaycode || Boolean(addingPaycodeKey)}
                                        onClick={() => handleAddUnmatchedUser(row)}
                                        title={
                                          hasPaycode
                                            ? `Add ${row.employeeName || row.paycode} to Users & Sync`
                                            : 'Cannot add user without a PAYCODE'
                                        }
                                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-[#0b295c] hover:bg-[#153e7e] text-white px-2.5 py-1 rounded-md shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                      >
                                        {isAdding ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <UserPlus className="w-3 h-3" />
                                        )}
                                        <span>{isAdding ? 'Adding...' : 'Add to Users'}</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              )
                            })
                          )}
                        </tbody>
                      </table>
                      {unmatchedRecords.length > 0 && (
                        <div className="px-3 py-2 border-t border-amber-200 bg-amber-50/40">
                          <Pagination
                            currentPage={safeUnmatchedPage}
                            totalPages={unmatchedTotalPages}
                            totalItems={unmatchedRecords.length}
                            filteredItems={unmatchedRecords.length}
                            startIndex={unmatchedStartIndex}
                            endIndex={unmatchedEndIndex}
                            itemLabel="unmatched records"
                            onPageChange={setUnmatchedPage}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* Scrollable Attendance Table Container */}
            <div className="overflow-x-auto max-h-[580px] overflow-y-auto relative isolate border border-slate-200 rounded-lg shadow-2xs select-none bg-[#ffffff]">
              <table className="w-full text-left text-xs border-separate border-spacing-0">
                <thead className="shadow-xs">
                  <tr className="bg-[#0b295c] text-white h-[32px]">
                    <th
                      rowSpan={2}
                      style={{ width: 52, minWidth: 52, maxWidth: 52 }}
                      className="sticky top-0 left-0 z-50 box-border overflow-hidden bg-[#0b295c] py-2 px-2 font-semibold text-center border-b border-r border-[#153e7e] whitespace-nowrap"
                    >
                      SNo.
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: 84, minWidth: 84, maxWidth: 84 }}
                      className="sticky top-0 left-[52px] z-50 box-border overflow-hidden bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r border-[#153e7e] whitespace-nowrap"
                    >
                      PAYCODE
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: 96, minWidth: 96, maxWidth: 96 }}
                      className="sticky top-0 left-[136px] z-50 box-border overflow-hidden bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r border-[#153e7e] whitespace-nowrap"
                    >
                      Card No
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: 156, minWidth: 156, maxWidth: 156 }}
                      className="sticky top-0 left-[232px] z-50 box-border overflow-hidden bg-[#0b295c] py-2 px-3 font-semibold border-b border-r-2 border-[#153e7e] whitespace-nowrap shadow-[4px_0_8px_-2px_rgba(15,23,42,0.28)]"
                    >
                      Employee Name
                    </th>
                    <th
                      rowSpan={2}
                      className="sticky top-0 z-30 bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r border-[#153e7e] min-w-[120px] whitespace-nowrap"
                    >
                      Department Name
                    </th>
                    <th
                      rowSpan={2}
                      className="sticky top-0 z-30 bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r border-[#153e7e] min-w-[125px] whitespace-nowrap"
                    >
                      Subdept. Name
                    </th>
                    <th
                      rowSpan={2}
                      className="sticky top-0 z-30 bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r border-[#153e7e] min-w-[105px] whitespace-nowrap"
                    >
                      Designation
                    </th>
                    <th
                      rowSpan={2}
                      className="sticky top-0 z-30 bg-[#0b295c] py-2 px-2.5 font-semibold border-b border-r-2 border-[#1d4ed8] min-w-[96px] whitespace-nowrap"
                    >
                      Date Of Join
                    </th>

                    {dateColumns.map((date) => (
                      <th
                        key={date}
                        colSpan={2}
                        className="sticky top-0 z-30 h-[32px] box-border py-1 px-1 font-bold text-center border-b border-r border-[#153e7e] bg-[#0d3472] text-sky-200 tracking-wider text-[11px] whitespace-nowrap"
                      >
                        {date}
                      </th>
                    ))}

                    {POST_COLUMNS.map((col) => (
                      <th
                        key={col}
                        rowSpan={2}
                        className={`sticky top-0 z-30 py-2 px-2 font-bold text-center border-b border-r border-[#153e7e] text-[11px] whitespace-nowrap ${col === 'Paid_Days'
                            ? 'bg-[#0284c7] text-white min-w-[70px]'
                            : col === 'ABS'
                              ? 'bg-[#881337] text-white min-w-[50px]'
                              : 'bg-[#0b295c] min-w-[48px]'
                          }`}
                      >
                        {col}
                      </th>
                    ))}
                  </tr>

                  <tr className="bg-[#103b7b] text-sky-100 text-[10px] h-[28px]">
                    {dateColumns.map((date) => (
                      <React.Fragment key={`sub-${date}`}>
                        <th className="sticky top-[32px] z-30 h-[28px] box-border py-1 px-1 text-center font-semibold border-b border-r border-[#1a4a94] min-w-[32px] bg-[#0f3875] whitespace-nowrap">
                          A
                        </th>
                        <th className="sticky top-[32px] z-30 h-[28px] box-border py-1 px-1 text-center font-semibold border-b border-r border-[#1a4a94] min-w-[32px] bg-[#0c3167] whitespace-nowrap">
                          B
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>

                <tbody className="text-slate-700 bg-[#ffffff]">
                  {loadingAttendance && attendanceRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          PRE_COLUMNS.length +
                          dateColumns.length * 2 +
                          POST_COLUMNS.length
                        }
                        className="py-12 text-center text-slate-500 font-medium bg-[#ffffff]"
                      >
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0284c7]" />
                          <span>Loading attendance records from server...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          PRE_COLUMNS.length +
                          dateColumns.length * 2 +
                          POST_COLUMNS.length
                        }
                        className="py-12 text-center text-slate-400 font-medium bg-[#ffffff]"
                      >
                        No matching employee attendance records found. Upload an Excel sheet or adjust filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className="bg-[#ffffff] hover:bg-[#f0f9ff] transition-colors group"
                      >
                        <td
                          style={{ width: 52, minWidth: 52, maxWidth: 52 }}
                          className="sticky left-0 z-20 box-border overflow-hidden bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center font-medium text-slate-500 border-b border-r border-slate-200 whitespace-nowrap"
                        >
                          {startIndex + idx + 1}
                        </td>
                        <td
                          style={{ width: 84, minWidth: 84, maxWidth: 84 }}
                          className="sticky left-[52px] z-20 box-border overflow-hidden bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 font-semibold text-slate-800 border-b border-r border-slate-200 whitespace-nowrap"
                        >
                          <div className="w-full truncate" title={row.paycode || '-'}>
                            {row.paycode || '-'}
                          </div>
                        </td>
                        <td
                          style={{ width: 96, minWidth: 96, maxWidth: 96 }}
                          className="sticky left-[136px] z-20 box-border overflow-hidden bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-600 font-mono text-[11px] border-b border-r border-slate-200 whitespace-nowrap"
                        >
                          <div className="w-full truncate" title={row.cardNo}>
                            {row.cardNo}
                          </div>
                        </td>
                        <td
                          style={{ width: 156, minWidth: 156, maxWidth: 156 }}
                          className="sticky left-[232px] z-20 box-border overflow-hidden bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-3 font-bold text-slate-900 border-b border-r-2 border-slate-200 whitespace-nowrap shadow-[4px_0_8px_-2px_rgba(15,23,42,0.12)]"
                        >
                          <div className="w-full truncate" title={row.employeeName}>
                            {row.employeeName}
                          </div>
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-700 font-medium border-b border-r border-slate-100 whitespace-nowrap">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10.5px]">
                            {row.departmentName}
                          </span>
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-600 border-b border-r border-slate-100 whitespace-nowrap">
                          {row.subDepartmentName}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-600 text-[11px] font-medium border-b border-r border-slate-100 whitespace-nowrap">
                          {row.designation}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-500 text-[11px] border-b border-r-2 border-slate-200 font-mono whitespace-nowrap">
                          {row.dateOfJoin}
                        </td>

                        {row.attendance.map((att, dIdx) => (
                          <React.Fragment key={`att-${row.id}-${dIdx}`}>
                            <td className="relative z-0 py-1 px-1 text-center border-b border-r border-slate-100 bg-[#f8fafc] group-hover:bg-[#f0f9ff]">
                              <span
                                className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1 text-[10px] rounded border transition-colors ${getStatusBadge(
                                  att.a
                                )}`}
                              >
                                {att.a}
                              </span>
                            </td>
                            <td className="relative z-0 py-1 px-1 text-center border-b border-r border-slate-200 bg-[#f1f5f9] group-hover:bg-[#e0f2fe]">
                              <span
                                className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1 text-[10px] rounded border transition-colors ${getStatusBadge(
                                  att.b
                                )}`}
                              >
                                {att.b}
                              </span>
                            </td>
                          </React.Fragment>
                        ))}

                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center font-semibold text-slate-800 border-b border-r border-slate-100 whitespace-nowrap">
                          {row.dw}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-600 border-b border-r border-slate-100 whitespace-nowrap">
                          {row.hld}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-500 border-b border-r border-slate-100 whitespace-nowrap">
                          {Number(row.cl ?? 0).toFixed(1)}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-500 border-b border-r border-slate-100 whitespace-nowrap">
                          {Number(row.el ?? 0).toFixed(1)}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-500 border-b border-r border-slate-100 whitespace-nowrap">
                          {Number(row.ml ?? 0).toFixed(1)}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-500 border-b border-r border-slate-100 whitespace-nowrap">
                          {Number(row.pl ?? 0).toFixed(1)}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-500 border-b border-r border-slate-100 whitespace-nowrap">
                          {Number(row.sl ?? 0).toFixed(1)}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center text-slate-600 border-b border-r border-slate-100 whitespace-nowrap">
                          {row.rest}
                        </td>
                        <td className="relative z-0 py-2 px-2 text-center font-bold text-slate-800 border-b border-r border-slate-100 bg-[#f8fafc] group-hover:bg-[#f0f9ff] whitespace-nowrap">
                          {row.total}
                        </td>
                        <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center border-b border-r border-slate-100 whitespace-nowrap">
                          {row.abs > 0 ? (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-300">
                              {row.abs}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-medium">0</span>
                          )}
                        </td>
                        <td className="relative z-0 py-2 px-2 text-center font-bold text-[#0284c7] bg-[#f0f9ff] border-b border-r border-slate-100 whitespace-nowrap">
                          {row.paidDays}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={attendanceRows.length}
              filteredItems={filteredRows.length}
              startIndex={startIndex}
              endIndex={endIndex}
              itemLabel="records"
              onPageChange={setCurrentPage}
            />
          </div>
        </main>
      </div>
    </div>
  )
}

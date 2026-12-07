export const ATTENDANCE_UPDATED_EVENT = 'ntf:attendance-updated'

export const UNMATCHED_STATUS_OPTIONS = ['PENDING', 'IGNORED', 'SYNCED']

export const DEFAULT_ATTENDANCE_DATE_COLUMNS = [
  '01/09',
  '02/09',
  '03/09',
  '04/09',
  '05/09',
  '06/09',
  '07/09',
  '08/09',
  '09/09',
  '10/09',
  '11/09',
  '12/09',
  '13/09',
  '14/09',
]

export const normalizePaycode = (value) => {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\s+/g, ' ').trim().toLowerCase()
}

export const extractPayloadData = (responseOrPayload) => {
  if (!responseOrPayload) return null
  if (
    typeof responseOrPayload === 'object' &&
    'data' in responseOrPayload &&
    'status' in responseOrPayload &&
    'headers' in responseOrPayload
  ) {
    return responseOrPayload.data
  }
  return responseOrPayload
}

export const extractArrayFromPayload = (responseOrPayload, preferredKeys = []) => {
  const payload = extractPayloadData(responseOrPayload)
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return []

  const keys = [
    ...preferredKeys,
    'items',
    'records',
    'data',
    'results',
    'rows',
    'logs',
    'periods',
    'unmatched',
    'employees',
  ]

  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key]
  }

  if (payload.data && typeof payload.data === 'object') {
    for (const key of keys) {
      if (Array.isArray(payload.data[key])) return payload.data[key]
    }
  }

  return []
}

/**
 * Extracts total record count from a paginated attendance API response.
 */
export const extractAttendanceTotal = (responseOrPayload, fallbackLength = 0) => {
  const payload = extractPayloadData(responseOrPayload)
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return fallbackLength
  }

  const rawTotal =
    payload.total ??
    payload.totalCount ??
    payload.total_count ??
    payload.count ??
    payload.data?.total ??
    payload.data?.totalCount ??
    payload.data?.total_count

  const parsed = Number(rawTotal)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallbackLength
}

const isNumericId = (val) => /^\d+$/.test(String(val ?? '').trim())

const assignHierarchyQueryParam = (params, idKey, nameKey, rawValue, rawNameValue) => {
  const valStr = String(rawValue ?? '').trim()
  const nameStr = String(rawNameValue ?? '').trim()
  if (!valStr && !nameStr) return

  if (valStr && isNumericId(valStr)) {
    params[idKey] = Number(valStr)
    if (nameStr) {
      params[nameKey] = nameStr
    }
  } else if (nameStr || valStr) {
    params[nameKey] = nameStr || valStr
  }
}

/**
 * Converts UI filter state into backend query parameters aligned with OpenAPI Attendance endpoints.
 */
export const buildAttendanceQueryParams = (filters = {}, extra = {}) => {
  const params = {}

  if (filters.plant) {
    const plantStr = String(filters.plant).trim()
    if (isNumericId(plantStr)) {
      params.plant_id = Number(plantStr)
      params.plantId = Number(plantStr)
    } else if (plantStr) {
      params.plant = plantStr
    }
  }

  assignHierarchyQueryParam(
    params,
    'department_id',
    'department',
    filters.department,
    filters.departmentName
  )
  assignHierarchyQueryParam(
    params,
    'departmentId',
    'departmentName',
    filters.department,
    filters.departmentName
  )

  assignHierarchyQueryParam(
    params,
    'sub_department_id',
    'sub_department',
    filters.subDepartment,
    filters.subDepartmentName
  )
  assignHierarchyQueryParam(
    params,
    'subDepartmentId',
    'subDepartmentName',
    filters.subDepartment,
    filters.subDepartmentName
  )

  assignHierarchyQueryParam(params, 'line_id', 'line', filters.line, filters.lineName)
  assignHierarchyQueryParam(
    params,
    'machine_id',
    'machine',
    filters.machine,
    filters.machineName
  )

  if (filters.shift && String(filters.shift).trim()) {
    params.shift = String(filters.shift).trim()
  }

  const startDate = String(filters.fromDate || filters.startDate || '').trim()
  const endDate = String(filters.toDate || filters.endDate || '').trim()
  const singleDate = String(filters.date || '').trim()

  if (startDate) {
    params.from_date = startDate
    params.startDate = startDate
  }
  if (endDate) {
    params.to_date = endDate
    params.endDate = endDate
  }
  if (singleDate && !startDate && !endDate) {
    params.attendance_date = singleDate
  }

  Object.entries(extra || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      params[k] = v
    }
  })

  return params
}

/**
 * Formats an ISO date or date string into a consistent short DD/MM column label.
 */
export const formatAttendanceDateLabel = (rawDate) => {
  if (!rawDate) return ''
  const str = String(rawDate).trim()
  if (/^\d{2}\/\d{2}$/.test(str)) return str

  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}`
  }

  const dmyMatch = str.match(/^(\d{2})[/-](\d{2})[/-](\d{2,4})/)
  if (dmyMatch) {
    return `${dmyMatch[1]}/${dmyMatch[2]}`
  }

  return str
}

const getDateSortKey = (rawDate) => {
  const str = String(rawDate || '').trim()
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
  const dmyFull = str.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/)
  if (dmyFull) return `${dmyFull[3]}-${dmyFull[2]}-${dmyFull[1]}`
  const dm = str.match(/^(\d{2})\/(\d{2})$/)
  if (dm) return `0000-${dm[2]}-${dm[1]}`
  return str
}

const expandDateRangeLabels = (fromDateStr, toDateStr) => {
  const fromMatch = String(fromDateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  const toMatch = String(toDateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!fromMatch || !toMatch) return []

  const start = Date.UTC(Number(fromMatch[1]), Number(fromMatch[2]) - 1, Number(fromMatch[3]))
  const end = Date.UTC(Number(toMatch[1]), Number(toMatch[2]) - 1, Number(toMatch[3]))
  if (end < start) return []

  const totalDays = Math.floor((end - start) / 86400000) + 1
  if (totalDays <= 0 || totalDays > 45) return []

  const labels = []
  for (let i = 0; i < totalDays; i += 1) {
    const dt = new Date(start + i * 86400000)
    const dd = String(dt.getUTCDate()).padStart(2, '0')
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
    labels.push(`${dd}/${mm}`)
  }
  return labels
}

/**
 * Extracts unique sorted date columns from attendance logs and summary rows,
 * optionally falling back to a continuous date range when fromDate/toDate are known.
 */
export const buildDateColumnsFromLogs = (
  rawLogs = [],
  summaryRows = [],
  { fromDate = '', toDate = '' } = {}
) => {
  const labelMap = new Map()

  const addDate = (rawVal) => {
    const label = formatAttendanceDateLabel(rawVal)
    if (label && !labelMap.has(label)) {
      labelMap.set(label, getDateSortKey(rawVal))
    }
  }

  ;(Array.isArray(rawLogs) ? rawLogs : []).forEach((log) => {
    addDate(
      log?.date ??
        log?.logDate ??
        log?.log_date ??
        log?.attendanceDate ??
        log?.attendance_date ??
        log?.dayLabel ??
        log?.day_label
    )
  })

  ;(Array.isArray(summaryRows) ? summaryRows : []).forEach((row) => {
    const nestedLogs = row?.dailyLogs ?? row?.daily_logs ?? row?.logs ?? row?.attendance
    if (Array.isArray(nestedLogs)) {
      nestedLogs.forEach((item) => {
        if (item && typeof item === 'object') {
          addDate(
            item.date ??
              item.logDate ??
              item.log_date ??
              item.attendanceDate ??
              item.attendance_date
          )
        }
      })
    } else if (nestedLogs && typeof nestedLogs === 'object') {
      Object.keys(nestedLogs).forEach(addDate)
    }
  })

  if (labelMap.size === 0) {
    const rangeCols = expandDateRangeLabels(fromDate, toDate)
    return rangeCols.length > 0 ? rangeCols : DEFAULT_ATTENDANCE_DATE_COLUMNS
  }

  return Array.from(labelMap.entries())
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([label]) => label)
}

const toNumber = (val, fallback = 0) => {
  if (val === null || val === undefined || val === '') return fallback
  const num = Number(val)
  return Number.isFinite(num) ? num : fallback
}

const toSafeText = (val, fallback = '-') => {
  if (val === null || val === undefined) return fallback
  const str = String(val).trim()
  return str || fallback
}

const cleanHalfMark = (val) => {
  if (val === null || val === undefined) return ''
  return String(val).trim()
}

const parseShiftMark = (entry) => {
  if (!entry || typeof entry !== 'object') {
    if (typeof entry === 'string' && entry.trim()) {
      const mark = entry.trim()
      return { a: mark, b: mark }
    }
    return { a: '-', b: '-' }
  }

  const rawStatus = cleanHalfMark(
    entry.rawStatus ??
      entry.raw_status ??
      entry.status ??
      entry.attendanceStatus ??
      entry.attendance_status ??
      entry.mark ??
      entry.code
  )
  const firstHalf = cleanHalfMark(
    entry.firstHalfStatus ??
      entry.first_half_status ??
      entry.a ??
      entry.A ??
      entry.shiftA ??
      entry.shift_a ??
      entry.firstHalf ??
      entry.first_half ??
      entry.statusA ??
      entry.status_a ??
      entry.morning
  )
  const secondHalf = cleanHalfMark(
    entry.secondHalfStatus ??
      entry.second_half_status ??
      entry.b ??
      entry.B ??
      entry.shiftB ??
      entry.shift_b ??
      entry.secondHalf ??
      entry.second_half ??
      entry.statusB ??
      entry.status_b ??
      entry.evening
  )

  return {
    a: firstHalf || rawStatus || '-',
    b: secondHalf || rawStatus || '-',
  }
}

/**
 * Returns Tailwind CSS classes for an attendance shift status badge (P, A, WO, HLD, leaves).
 */
const STATUS_BADGE_MAP = {
  P: 'bg-emerald-50 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100',
  PRESENT: 'bg-emerald-50 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100',
  A: 'bg-rose-50 text-rose-700 border-rose-300 font-bold hover:bg-rose-100',
  ABSENT: 'bg-rose-50 text-rose-700 border-rose-300 font-bold hover:bg-rose-100',
  HLD: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  POH: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  HOLIDAY: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  HD: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  HALF_DAY: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  MIS: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  MIS_PUNCH: 'bg-amber-50 text-amber-700 border-amber-200/90 hover:bg-amber-100',
  WO: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  POW: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  WEEKLY_OFF: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
  CL: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
  EL: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
  SL: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
  ML: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
  PL: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
  LEAVE: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
}

const DEFAULT_BADGE_CLASS = 'bg-slate-50 text-slate-600 border-slate-200'

export const getStatusBadgeClass = (val) => {
  const key = String(val || '').trim().toUpperCase()
  return STATUS_BADGE_MAP[key] || DEFAULT_BADGE_CLASS
}

/**
 * Normalizes a matched employee summary row from GET /api/v1/dashboard/attendance/.
 */
export const normalizeAttendanceRow = (
  raw,
  idx,
  dateColumns = DEFAULT_ATTENDANCE_DATE_COLUMNS
) => {
  const paycode = toSafeText(
    raw?.payCode ?? raw?.paycode ?? raw?.pay_code ?? raw?.PAYCODE,
    ''
  )

  const nestedLogs = raw?.dailyLogs ?? raw?.daily_logs ?? raw?.logs ?? raw?.attendance
  const marksByLabel = new Map()

  if (Array.isArray(nestedLogs)) {
    nestedLogs.forEach((entry, entryIdx) => {
      const dateRaw =
        entry?.attendanceDate ??
        entry?.attendance_date ??
        entry?.date ??
        entry?.logDate ??
        entry?.log_date
      const label = dateRaw ? formatAttendanceDateLabel(dateRaw) : dateColumns[entryIdx]
      if (label) {
        marksByLabel.set(label, parseShiftMark(entry))
      }
    })
  } else if (nestedLogs && typeof nestedLogs === 'object') {
    Object.entries(nestedLogs).forEach(([k, v]) => {
      const label = formatAttendanceDateLabel(k)
      if (label) {
        marksByLabel.set(label, parseShiftMark(v))
      }
    })
  }

  const attendance = dateColumns.map((col) => marksByLabel.get(col) || { a: '-', b: '-' })

  return {
    id: raw?.id ?? raw?.attendanceId ?? raw?.attendance_id ?? raw?.userId ?? `att_${idx + 1}`,
    userId: raw?.userId ?? raw?.user_id ?? raw?.employeeId ?? raw?.employee_id ?? null,
    sno: toNumber(raw?.sno ?? raw?.sNo, idx + 1),
    paycode,
    cardNo: toSafeText(raw?.cardNo ?? raw?.card_no ?? raw?.cardNumber),
    employeeName: toSafeText(
      raw?.empName ?? raw?.emp_name ?? raw?.employeeName ?? raw?.employee_name ?? raw?.name
    ),
    departmentId: raw?.departmentId ?? raw?.department_id ?? null,
    departmentName: toSafeText(
      raw?.departmentName ?? raw?.department_name ?? raw?.department?.name ?? raw?.department
    ),
    subDepartmentId: raw?.subDepartmentId ?? raw?.sub_department_id ?? null,
    subDepartmentName: toSafeText(
      raw?.subDepartmentName ??
        raw?.sub_department_name ??
        raw?.subDepartment?.name ??
        raw?.subDepartment
    ),
    lineId: raw?.lineId ?? raw?.line_id ?? null,
    lineName: toSafeText(raw?.lineName ?? raw?.line_name ?? raw?.line?.name ?? raw?.line, ''),
    machineId: raw?.machineId ?? raw?.machine_id ?? null,
    machineName: toSafeText(
      raw?.machineName ?? raw?.machine_name ?? raw?.machine?.name ?? raw?.machine,
      ''
    ),
    designation: toSafeText(raw?.designation),
    dateOfJoin: toSafeText(
      raw?.dateOfJoin ?? raw?.date_of_join ?? raw?.joiningDate ?? raw?.joining_date
    ),
    periodId: raw?.periodId ?? raw?.period_id ?? null,
    fromDate: toSafeText(raw?.fromDate ?? raw?.from_date, ''),
    toDate: toSafeText(raw?.toDate ?? raw?.to_date, ''),
    attendance,
    dw: toNumber(raw?.dw ?? raw?.DW ?? raw?.workedDays ?? raw?.worked_days, 0),
    hld: toNumber(raw?.hld ?? raw?.HLD ?? raw?.holidayDays ?? raw?.holiday_days, 0),
    cl: toNumber(raw?.cl ?? raw?.CL, 0),
    el: toNumber(raw?.el ?? raw?.EL, 0),
    ml: toNumber(raw?.ml ?? raw?.ML, 0),
    pl: toNumber(raw?.pl ?? raw?.PL, 0),
    sl: toNumber(raw?.sl ?? raw?.SL, 0),
    rest: toNumber(raw?.rest ?? raw?.REST ?? raw?.weeklyOff ?? raw?.weekly_off, 0),
    total: toNumber(raw?.totalDays ?? raw?.total_days ?? raw?.total ?? raw?.TOTAL, 0),
    abs: toNumber(raw?.absDays ?? raw?.abs_days ?? raw?.abs ?? raw?.ABS ?? raw?.absentDays, 0),
    paidDays: toNumber(raw?.paidDays ?? raw?.paid_days ?? raw?.Paid_Days, 0),
  }
}

/**
 * Merges daily logs from GET /api/v1/dashboard/attendance/logs into normalized summary rows.
 */
export const mergeLogsIntoAttendanceRows = (
  rawSummaryRows = [],
  rawLogRows = [],
  dateColumns = DEFAULT_ATTENDANCE_DATE_COLUMNS
) => {
  const normalizedRows = (Array.isArray(rawSummaryRows) ? rawSummaryRows : []).map((raw, idx) =>
    normalizeAttendanceRow(raw, idx, dateColumns)
  )

  if (!Array.isArray(rawLogRows) || rawLogRows.length === 0) {
    return normalizedRows
  }

  const colIndexMap = new Map(dateColumns.map((label, i) => [label, i]))
  const bySummaryId = new Map()
  const byPaycode = new Map()
  const byUserId = new Map()

  normalizedRows.forEach((row) => {
    if (row.id !== null && row.id !== undefined) {
      bySummaryId.set(String(row.id), row)
    }
    const normCode = normalizePaycode(row.paycode)
    if (normCode) byPaycode.set(normCode, row)
    if (row.userId !== null && row.userId !== undefined) {
      byUserId.set(String(row.userId), row)
    }
  })

  rawLogRows.forEach((log) => {
    const logDateLabel = formatAttendanceDateLabel(
      log?.attendanceDate ??
        log?.attendance_date ??
        log?.date ??
        log?.logDate ??
        log?.log_date ??
        log?.dayLabel
    )
    const colIdx = colIndexMap.get(logDateLabel)
    if (colIdx === undefined) return

    const logSummaryId = log?.summaryId ?? log?.summary_id
    const logPaycode = normalizePaycode(
      log?.payCode ?? log?.paycode ?? log?.pay_code ?? log?.PAYCODE
    )
    const logUserId = log?.userId ?? log?.user_id ?? log?.employeeId ?? log?.employee_id

    const targetRow =
      (logSummaryId != null && bySummaryId.get(String(logSummaryId))) ||
      (logPaycode && byPaycode.get(logPaycode)) ||
      (logUserId != null && byUserId.get(String(logUserId)))

    if (targetRow) {
      const parsed = parseShiftMark(log)
      const current = targetRow.attendance[colIdx] || { a: '-', b: '-' }
      targetRow.attendance[colIdx] = {
        a: parsed.a !== '-' ? parsed.a : current.a,
        b: parsed.b !== '-' ? parsed.b : current.b,
      }
    }
  })

  return normalizedRows
}

/**
 * Normalizes a period entry from GET /api/v1/dashboard/attendance/periods.
 */
export const normalizePeriodRecord = (raw, idx = 0) => {
  const startDate = toSafeText(raw?.fromDate ?? raw?.from_date ?? raw?.startDate ?? raw?.start_date, '')
  const endDate = toSafeText(raw?.toDate ?? raw?.to_date ?? raw?.endDate ?? raw?.end_date, '')
  const rawId = raw?.id ?? raw?.periodId ?? raw?.period_id
  const id = rawId != null ? String(rawId) : startDate && endDate ? `${startDate}_${endDate}` : String(idx + 1)
  const fileName = toSafeText(raw?.fileName ?? raw?.file_name ?? raw?.sourceFileName ?? raw?.filename, '')
  const monthLabel = toSafeText(raw?.periodName ?? raw?.period_name ?? raw?.name ?? raw?.label, '')

  const fallbackLabel =
    monthLabel ||
    (startDate && endDate ? `${startDate} to ${endDate}` : '') ||
    fileName ||
    `Period #${id}`

  const matchedCount = toNumber(
    raw?.matchedEmployees ??
      raw?.matched_employees ??
      raw?.matchedCount ??
      raw?.matched_count ??
      raw?.matchedRecords,
    0
  )
  const unmatchedCount = toNumber(
    raw?.unmatchedEmployees ??
      raw?.unmatched_employees ??
      raw?.unmatchedCount ??
      raw?.unmatched_count ??
      raw?.unmatchedRecords,
    0
  )

  return {
    id,
    hasExplicitId: rawId != null,
    label: fallbackLabel,
    fileName,
    fromDate: startDate,
    toDate: endDate,
    startDate,
    endDate,
    matchedCount,
    unmatchedCount,
    totalCount: toNumber(raw?.totalCount ?? raw?.total_count, matchedCount + unmatchedCount),
    uploadedAt: toSafeText(raw?.uploadedAt ?? raw?.uploaded_at ?? raw?.createdAt ?? raw?.created_at, ''),
  }
}

/**
 * Normalizes an unmatched employee record from GET /api/v1/dashboard/attendance/unmatched.
 */
export const normalizeUnmatchedRecord = (raw, idx = 0) => {
  const statusRaw = String(raw?.status || 'PENDING').trim().toUpperCase()
  const status = UNMATCHED_STATUS_OPTIONS.includes(statusRaw) ? statusRaw : 'PENDING'

  return {
    id: raw?.id ?? raw?.unmappedId ?? raw?.unmapped_id ?? idx + 1,
    paycode: toSafeText(
      raw?.payCode ?? raw?.paycode ?? raw?.pay_code ?? raw?.PAYCODE,
      ''
    ),
    cardNo: toSafeText(raw?.cardNo ?? raw?.card_no),
    employeeName: toSafeText(
      raw?.empName ?? raw?.emp_name ?? raw?.employeeName ?? raw?.employee_name ?? raw?.name
    ),
    departmentName: toSafeText(
      raw?.departmentName ?? raw?.department_name ?? raw?.department
    ),
    subDepartmentName: toSafeText(
      raw?.subDepartmentName ?? raw?.sub_department_name ?? raw?.subDepartment
    ),
    designation: toSafeText(raw?.designation),
    dateOfJoin: toSafeText(
      raw?.dateOfJoining ?? raw?.date_of_joining ?? raw?.dateOfJoin ?? raw?.date_of_join ?? raw?.joiningDate
    ),
    dw: toNumber(
      raw?.dw ??
        raw?.DW ??
        raw?.workedDays ??
        raw?.attendanceSummary?.dw ??
        raw?.attendanceSummary?.DW,
      0
    ),
    abs: toNumber(
      raw?.abs ??
        raw?.ABS ??
        raw?.absDays ??
        raw?.absentDays ??
        raw?.attendanceSummary?.abs ??
        raw?.attendanceSummary?.absDays,
      0
    ),
    paidDays: toNumber(
      raw?.paidDays ??
        raw?.paid_days ??
        raw?.Paid_Days ??
        raw?.attendanceSummary?.paidDays ??
        raw?.attendanceSummary?.Paid_Days,
      0
    ),
    status,
    remarks: String(raw?.remarks ?? raw?.note ?? '').trim(),
    periodId: raw?.periodId ?? raw?.period_id ?? null,
    periodLabel: toSafeText(raw?.periodLabel ?? raw?.period_label, ''),
    createdAt: toSafeText(raw?.createdAt ?? raw?.created_at, ''),
  }
}

/**
 * Extracts counts metadata from GET /api/v1/dashboard/attendance/unmatched (UnmappedEmployeeListResponse).
 */
export const normalizeUnmatchedMeta = (responseOrPayload, fallbackItems = []) => {
  const payload = extractPayloadData(responseOrPayload) || {}
  const src =
    payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? payload.data
      : payload
  const items = Array.isArray(fallbackItems) ? fallbackItems : []

  const pendingFromItems = items.filter((r) => r?.status === 'PENDING').length
  const syncedFromItems = items.filter((r) => r?.status === 'SYNCED').length
  const ignoredFromItems = items.filter((r) => r?.status === 'IGNORED').length

  return {
    total: toNumber(src.total, items.length),
    pendingCount: toNumber(src.pendingCount ?? src.pending_count, pendingFromItems),
    syncedCount: toNumber(src.syncedCount ?? src.synced_count, syncedFromItems),
    ignoredCount: toNumber(src.ignoredCount ?? src.ignored_count, ignoredFromItems),
  }
}

/**
 * Normalizes KPI summary counts from GET /api/v1/dashboard/attendance/summary.
 */
export const normalizeSummaryKpis = (responseOrPayload) => {
  const raw = extractPayloadData(responseOrPayload)
  const src =
    raw?.summary && typeof raw.summary === 'object'
      ? raw.summary
      : raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? raw.data
        : raw || {}

  return {
    matchedEmployees: toNumber(
      src.totalMatchedEmployees ??
        src.total_matched_employees ??
        src.matchedEmployees ??
        src.matched_employees ??
        src.totalEmployees ??
        src.total_employees ??
        src.matchedCount ??
        src.matched_count,
      0
    ),
    totalPresent: toNumber(
      src.totalDaysWorked ??
        src.total_days_worked ??
        src.totalPresent ??
        src.total_present ??
        src.presentCount ??
        src.present_count ??
        src.dailyPresentCount,
      0
    ),
    totalAbsent: toNumber(
      src.totalAbsentDays ??
        src.total_absent_days ??
        src.totalAbsent ??
        src.total_absent ??
        src.absentCount ??
        src.absent_count ??
        src.dailyAbsentCount,
      0
    ),
    unmatchedCount: toNumber(
      src.pendingUnmatchedCount ??
        src.pending_unmatched_count ??
        src.pendingCount ??
        src.pending_count ??
        src.unmatchedCount ??
        src.unmatched_count ??
        src.pendingUnmatched,
      0
    ),
    attendanceRate: toNumber(
      src.overallAttendanceRate ??
        src.overall_attendance_rate ??
        src.attendanceRate ??
        src.attendance_rate ??
        src.presentRate,
      0
    ),
    totalPaidDays: toNumber(src.totalPaidDays ?? src.total_paid_days, 0),
    periodsCount: toNumber(src.periodsCount ?? src.periods_count, 0),
  }
}

/**
 * Normalizes chart datasets from GET /api/v1/dashboard/attendance/analytics.
 */
export const normalizeAnalyticsPayload = (responseOrPayload) => {
  const raw = extractPayloadData(responseOrPayload)
  const src =
    raw?.analytics && typeof raw.analytics === 'object'
      ? raw.analytics
      : raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? raw.data
        : raw || {}

  const rawTrend = src.dailyTrend ?? src.daily_trend
  const rawManpower =
    src.dailyManpower ?? src.daily_manpower ?? src.manpowerTrend ?? src.manpower_trend ?? rawTrend
  const dailyManpower = Array.isArray(rawManpower)
    ? rawManpower.map((d) => ({
        date: formatAttendanceDateLabel(d?.date ?? d?.label ?? d?.day) || String(d?.date || ''),
        actual: toNumber(d?.actual ?? d?.totalEmployees ?? d?.headcount ?? d?.total, 0),
        present: toNumber(d?.present ?? d?.presentCount ?? d?.present_count, 0),
        requirement: toNumber(
          d?.requirement ?? d?.required ?? d?.target ?? d?.totalEmployees,
          0
        ),
      }))
    : null

  const rawAbsenteeism =
    src.absenteeismRate ?? src.absenteeism_rate ?? src.dailyAbsenteeism ?? src.daily_absenteeism
  const absenteeismRate = Array.isArray(rawAbsenteeism)
    ? rawAbsenteeism.map((d) => ({
        date: formatAttendanceDateLabel(d?.date ?? d?.label ?? d?.day) || String(d?.date || ''),
        value: toNumber(d?.value ?? d?.rate ?? d?.absenteeismRate ?? d?.absent_count, 0),
      }))
    : Array.isArray(rawTrend)
      ? rawTrend.map((d) => ({
          date: formatAttendanceDateLabel(d?.date) || String(d?.date || ''),
          value: toNumber(d?.absent, 0),
        }))
      : null

  const rawAttrition = src.attritionRate ?? src.attrition_rate ?? src.monthlyAttrition
  const attritionRate = Array.isArray(rawAttrition)
    ? rawAttrition.map((d) => ({
        month: String(d?.month ?? d?.label ?? d?.date ?? ''),
        value: toNumber(d?.value ?? d?.rate ?? d?.count, 0),
      }))
    : null

  const rawSalary = src.dailySalary ?? src.daily_salary
  const dailySalary = Array.isArray(rawSalary)
    ? rawSalary.map((d) => ({
        date: formatAttendanceDateLabel(d?.date ?? d?.label) || String(d?.date || ''),
        value: toNumber(d?.value ?? d?.amount, 0),
        label: d?.labelText ?? d?.formatted ?? `₹${toNumber(d?.value ?? d?.amount, 0)}k`,
      }))
    : null

  return {
    dailyManpower,
    absenteeismRate,
    attritionRate,
    dailySalary,
    summary: src.summary ? normalizeSummaryKpis(src.summary) : normalizeSummaryKpis(src),
  }
}

/**
 * Builds Excel-exportable rows for unmatched employees.
 */
export const buildUnmatchedExportRows = (unmatchedRows = []) =>
  (Array.isArray(unmatchedRows) ? unmatchedRows : []).map((row, idx) => ({
    'SNo.': idx + 1,
    PAYCODE: row.paycode || '',
    'Card No': row.cardNo && row.cardNo !== '-' ? row.cardNo : '',
    'Employee Name': row.employeeName || '',
    'Department Name': row.departmentName && row.departmentName !== '-' ? row.departmentName : '',
    'Subdepartment Name':
      row.subDepartmentName && row.subDepartmentName !== '-' ? row.subDepartmentName : '',
    Designation: row.designation && row.designation !== '-' ? row.designation : '',
    'Date Of Join': row.dateOfJoin && row.dateOfJoin !== '-' ? row.dateOfJoin : '',
    DW: row.dw ?? 0,
    ABS: row.abs ?? 0,
    Paid_Days: row.paidDays ?? 0,
    Status: row.status || 'PENDING',
    Remarks: row.remarks || '',
  }))

/**
 * Notifies connected Dashboard views in-session to re-fetch fresh Attendance analytics from backend APIs.
 */
export const emitAttendanceUpdatedEvent = (detail = {}) => {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(ATTENDANCE_UPDATED_EVENT, { detail }))
}

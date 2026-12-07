import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ClipboardList,
  CirclePlus,
  ChevronDown,
  Pencil,
  Search,
  Trash2,
  X,
  Check,
  AlertTriangle,
  RefreshCw,
  Loader2,
  AlertCircle,
  BarChart3,
  Building2,
} from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import Sidebar from '../components/Sidebar.jsx'
import Filters from '@/components/Filters.jsx'
import Pagination from '@/components/Pagination.jsx'
import { useSidebar } from '@/contexts/SidebarContext.jsx'
import { useToast } from '@/hooks/useToast.js'
import PlantApi from '@/features/lms/services/PlantApi.js'
import DepartmentApi from '@/features/lms/services/DepartmentApi.js'
import RequirementApi from '../services/RequirementApi.js'
import {
  hasHierarchySelection,
  normalizeHierarchyOptions,
  findMatchingHierarchyOption,
  reconcileUserHierarchyState,
} from '@/utils/hierarchyCascade.js'
import { useCascadingHierarchy } from '@/hooks/useCascadingHierarchy.js'
import { DEFAULT_PAGE_SIZE, paginateRows } from '@/utils/paginationUtils.js'
import {
  REQUIREMENT_MONTHS,
  extractRequirementError,
  normalizeRequirementRecord,
  normalizeRequirementRecords,
  normalizeRequirementYears,
  normalizeRequirementSummary,
  buildRequirementQueryParams,
  buildCreateRequirementPayload,
  buildRequirementPatchPayload,
  findMatchingRequirementRow,
  filterRequirementRows,
} from '../utils/requirementUtils.js'

const CURRENT_YEAR = new Date().getFullYear()
const DEFAULT_YEAR_OPTIONS = Array.from(
  { length: 7 },
  (_, idx) => CURRENT_YEAR - 2 + idx
)
const EMPTY_ARRAY = Object.freeze([])

const EMPTY_MODAL_FORM = {
  plant: '',
  plantId: null,
  department: '',
  departmentId: null,
  subDepartment: '',
  subDepartmentId: null,
  line: '',
  lineId: null,
  machine: '',
  machineId: null,
  year: String(CURRENT_YEAR),
  month: 'jan',
  requirementCount: '',
  status: 'Active',
}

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

const modalInputClass =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50'

export default function Requirement() {
  const { isCollapsed } = useSidebar()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Filter & Search state
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [searchQuery, setSearchQuery] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  // Live API Requirement matrix, years & summary state
  const [requirementRows, setRequirementRows] = useState([])
  const [loadingRequirements, setLoadingRequirements] = useState(true)
  const [apiError, setApiError] = useState('')

  const [apiYears, setApiYears] = useState([])
  const [summaryData, setSummaryData] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)

  // Live Plant & Department options from backend API
  const [apiPlants, setApiPlants] = useState([])
  const [loadingPlants, setLoadingPlants] = useState(false)
  const [apiDepartments, setApiDepartments] = useState([])
  const [loadingDepartments, setLoadingDepartments] = useState(false)

  // Add / Edit Requirement Modal state
  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingRow, setEditingRow] = useState(null)
  const [matchedAddRow, setMatchedAddRow] = useState(null)
  const [loadingAddMatch, setLoadingAddMatch] = useState(false)
  const [loadingEditDetail, setLoadingEditDetail] = useState(false)
  const [submittingModal, setSubmittingModal] = useState(false)
  const [modalForm, setModalForm] = useState(EMPTY_MODAL_FORM)
  const [modalError, setModalError] = useState('')

  // Inline PATCH state (month cell value or status toggle)
  const [inlineEdit, setInlineEdit] = useState(null) // { rowId, monthKey, value }
  const [patchingKey, setPatchingKey] = useState(null)

  // Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Request sequencing & toast feedback
  const fetchSeqRef = useRef(0)
  const { showSuccess, showError } = useToast()

  // Memoize API query parameters from top filters & year dropdown
  const queryParams = useMemo(
    () =>
      buildRequirementQueryParams({
        filters,
        yearFilter,
      }),
    [filters, yearFilter]
  )

  // Fetch available years via GET /api/v1/dashboard/requirements/years
  const fetchYears = useCallback(async (signal) => {
    try {
      const res = await RequirementApi.getYears(
        {},
        signal ? { signal } : {}
      )
      if (signal?.aborted) return
      setApiYears(normalizeRequirementYears(res))
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        return
      }
      console.warn(
        'Could not load requirement years:',
        extractRequirementError(err)
      )
    }
  }, [])

  // Fetch requirement rows & summary via GET /dashboard/requirements/ & /dashboard/requirements/summary
  const fetchRequirementsAndSummary = useCallback(
    async ({ signal, silentError = false } = {}) => {
      const seq = ++fetchSeqRef.current
      setLoadingRequirements(true)
      setLoadingSummary(true)
      setApiError('')

      const config = signal ? { signal } : {}

      try {
        const [listResult, summaryResult] = await Promise.allSettled([
          RequirementApi.getRequirements(queryParams, config),
          RequirementApi.getSummary(queryParams, config),
        ])

        if (signal?.aborted || seq !== fetchSeqRef.current) return

        if (listResult.status === 'rejected') {
          const reason = listResult.reason
          if (
            reason?.name === 'CanceledError' ||
            reason?.code === 'ERR_CANCELED'
          ) {
            return
          }
          const errMsg = extractRequirementError(
            reason,
            'Failed to load manpower requirements from server.'
          )
          setRequirementRows([])
          setSummaryData(null)
          setApiError(errMsg)
          if (!silentError) {
            showError(errMsg)
          }
          return
        }

        const normalizedRows = normalizeRequirementRecords(listResult.value)
        setRequirementRows(normalizedRows)

        if (summaryResult.status === 'fulfilled') {
          setSummaryData(
            normalizeRequirementSummary(summaryResult.value, normalizedRows)
          )
        } else {
          setSummaryData(normalizeRequirementSummary({}, normalizedRows))
        }
      } catch (err) {
        if (
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED' ||
          seq !== fetchSeqRef.current
        ) {
          return
        }
        const errMsg = extractRequirementError(
          err,
          'Failed to load manpower requirements from server.'
        )
        setRequirementRows([])
        setSummaryData(null)
        setApiError(errMsg)
        if (!silentError) {
          showError(errMsg)
        }
      } finally {
        if (!signal?.aborted && seq === fetchSeqRef.current) {
          setLoadingRequirements(false)
          setLoadingSummary(false)
        }
      }
    },
    [queryParams, showError]
  )

  // Fetch Plants & Departments & available years once on mount
  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      setLoadingPlants(true)
      setLoadingDepartments(true)
      try {
        const [plantResult, deptResult] = await Promise.allSettled([
          PlantApi.getPlants({}, { signal: controller.signal }),
          DepartmentApi.getDepartments({}, { signal: controller.signal }),
        ])
        if (controller.signal.aborted) return

        if (plantResult.status === 'fulfilled') {
          setApiPlants(
            normalizeHierarchyOptions(
              plantResult.value?.data ?? plantResult.value,
              ['plantLocation', 'plantName', 'name', 'plant_name']
            )
          )
        } else {
          setApiPlants([])
        }

        if (deptResult.status === 'fulfilled') {
          setApiDepartments(
            normalizeHierarchyOptions(
              deptResult.value?.data ?? deptResult.value,
              ['departmentName', 'name', 'department_name']
            )
          )
        } else {
          setApiDepartments([])
        }
      } catch (err) {
        console.warn(
          'Unable to load plants/departments for Requirement modal:',
          err
        )
        if (!controller.signal.aborted) {
          setApiPlants([])
          setApiDepartments([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPlants(false)
          setLoadingDepartments(false)
        }
      }
    })

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchYears(controller.signal)
      }
    })

    return () => controller.abort()
  }, [fetchYears])

  // Fetch requirement rows & summary whenever filter query parameters change
  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        fetchRequirementsAndSummary({
          signal: controller.signal,
          silentError: true,
        })
      }
    })
    return () => controller.abort()
  }, [fetchRequirementsAndSummary])

  // Reconcile pre-populated Edit modal IDs/names when async scoped options resolve
  const handleModalOptionsResolved = useCallback((level, options) => {
    if (!Array.isArray(options) || options.length === 0) return

    setModalForm((prev) => {
      if (level === 'department') {
        if (
          !hasHierarchySelection(prev.department) &&
          !hasHierarchySelection(prev.departmentId)
        ) {
          return prev
        }
        const matched = findMatchingHierarchyOption(
          prev.departmentId,
          prev.department,
          options
        )
        if (
          !matched ||
          (prev.department === matched.name &&
            String(prev.departmentId) === String(matched.id))
        ) {
          return prev
        }
        return {
          ...prev,
          department: matched.name,
          departmentId: matched.id,
        }
      }

      if (level === 'subDepartment') {
        if (
          !hasHierarchySelection(prev.subDepartment) &&
          !hasHierarchySelection(prev.subDepartmentId)
        ) {
          return prev
        }
        const matched = findMatchingHierarchyOption(
          prev.subDepartmentId,
          prev.subDepartment,
          options
        )
        if (
          !matched ||
          (prev.subDepartment === matched.name &&
            String(prev.subDepartmentId) === String(matched.id))
        ) {
          return prev
        }
        return {
          ...prev,
          subDepartment: matched.name,
          subDepartmentId: matched.id,
        }
      }

      if (level === 'line') {
        if (
          !hasHierarchySelection(prev.line) &&
          !hasHierarchySelection(prev.lineId)
        ) {
          return prev
        }
        const matched = findMatchingHierarchyOption(
          prev.lineId,
          prev.line,
          options
        )
        if (
          !matched ||
          (prev.line === matched.name &&
            String(prev.lineId) === String(matched.id))
        ) {
          return prev
        }
        return {
          ...prev,
          line: matched.name,
          lineId: matched.id,
        }
      }

      if (level === 'machine') {
        if (
          !hasHierarchySelection(prev.machine) &&
          !hasHierarchySelection(prev.machineId)
        ) {
          return prev
        }
        const matched = findMatchingHierarchyOption(
          prev.machineId,
          prev.machine,
          options
        )
        if (
          !matched ||
          (prev.machine === matched.name &&
            String(prev.machineId) === String(matched.id))
        ) {
          return prev
        }
        return {
          ...prev,
          machine: matched.name,
          machineId: matched.id,
        }
      }

      return prev
    })
  }, [])

  const {
    hasPlant: modalHasPlant,
    hasDept: modalHasDept,
    hasSubDept: modalHasSubDept,
    hasLine: modalHasLine,
    departmentOptions: modalDepartmentOptions,
    subDepartmentOptions: modalSubDepartmentOptions,
    lineOptions: modalLineOptions,
    machineOptions: modalMachineOptions,
    loadingDepartments: modalLoadingDepts,
    loadingSubDepartments: modalLoadingSubDepts,
    loadingLines: modalLoadingLines,
    loadingMachines: modalLoadingMachines,
  } = useCascadingHierarchy({
    enabled: formModalOpen,
    requirePlant: true,
    plant: modalForm.plant,
    plantId: modalForm.plantId,
    plants: apiPlants,
    department: modalForm.department,
    departmentId: modalForm.departmentId,
    subDepartment: modalForm.subDepartment,
    subDepartmentId: modalForm.subDepartmentId,
    line: modalForm.line,
    lineId: modalForm.lineId,
    departments: apiDepartments,
    fallbackDepartments: EMPTY_ARRAY,
    fallbackSubDepartments: EMPTY_ARRAY,
    fallbackLines: EMPTY_ARRAY,
    fallbackMachines: EMPTY_ARRAY,
    onOptionsResolved: handleModalOptionsResolved,
  })

  const handleFilterChange = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setCurrentPage(1)
  }, [])

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS)
    setSearchQuery('')
    setYearFilter('')
    setCurrentPage(1)
  }, [])

  const populateModalFromRow = useCallback(
    (row, preserveMonth = null) => {
      const matchedDeptMeta =
        !hasHierarchySelection(row.plant) && !hasHierarchySelection(row.plantId)
          ? findMatchingHierarchyOption(
              row.departmentId,
              row.department,
              apiDepartments
            )
          : null
      const inferredPlantId =
        row.plantId ??
        matchedDeptMeta?.option?.plantId ??
        matchedDeptMeta?.option?.raw?.plantId ??
        null
      const inferredPlantName =
        row.plant ||
        matchedDeptMeta?.option?.plantName ||
        matchedDeptMeta?.option?.raw?.plantName ||
        ''

      const reconciledHierarchy = reconcileUserHierarchyState(
        {
          ...row,
          plant: inferredPlantName,
          plantId: inferredPlantId,
        },
        {
          plants: apiPlants,
          departments: apiDepartments,
          subDepartments: EMPTY_ARRAY,
          lines: EMPTY_ARRAY,
          machines: EMPTY_ARRAY,
          requirePlant: true,
        }
      )

      const initialMonth =
        preserveMonth ||
        REQUIREMENT_MONTHS.find((m) => Number(row[m.key]) > 0)?.key ||
        'jan'

      setModalForm({
        plant: reconciledHierarchy.plantLocation || reconciledHierarchy.plant,
        plantId: reconciledHierarchy.plantId,
        department: reconciledHierarchy.department,
        departmentId: reconciledHierarchy.departmentId,
        subDepartment: reconciledHierarchy.subDepartment,
        subDepartmentId: reconciledHierarchy.subDepartmentId,
        line: reconciledHierarchy.line,
        lineId: reconciledHierarchy.lineId,
        machine: reconciledHierarchy.machine,
        machineId: reconciledHierarchy.machineId,
        year: String(row.year || CURRENT_YEAR),
        month: initialMonth,
        requirementCount:
          row[initialMonth] !== undefined && row[initialMonth] !== null
            ? String(row[initialMonth])
            : '0',
        status: row.status || 'Active',
      })
    },
    [apiPlants, apiDepartments]
  )

  // Open Add Requirement Modal
  const openAddModal = () => {
    setEditingRow(null)
    setMatchedAddRow(null)
    setLoadingAddMatch(false)
    setModalError('')
    setLoadingEditDetail(false)
    setModalForm({
      ...EMPTY_MODAL_FORM,
      year: yearFilter || String(CURRENT_YEAR),
    })
    setFormModalOpen(true)
  }

  // Open Edit Modal & fetch single record via GET /api/v1/dashboard/requirements/{requirement_id}
  const openEditModal = async (row) => {
    if (!row) return
    setEditingRow(row)
    setMatchedAddRow(null)
    setLoadingAddMatch(false)
    setModalError('')
    populateModalFromRow(row)
    setFormModalOpen(true)

    if (row.id == null) return
    setLoadingEditDetail(true)
    try {
      const res = await RequirementApi.getRequirementById(row.id)
      const payload = res?.data?.data ?? res?.data
      const freshRow = normalizeRequirementRecord(payload)
      if (freshRow) {
        setEditingRow(freshRow)
        populateModalFromRow(freshRow)
      }
    } catch (err) {
      const msg = extractRequirementError(
        err,
        'Could not refresh requirement details from server.'
      )
      setModalError(msg)
    } finally {
      setLoadingEditDetail(false)
    }
  }

  const addCombinationKey = useMemo(() => {
    if (
      !formModalOpen ||
      editingRow ||
      !hasHierarchySelection(modalForm.department) ||
      !hasHierarchySelection(modalForm.subDepartment) ||
      !hasHierarchySelection(modalForm.line) ||
      !hasHierarchySelection(modalForm.machine) ||
      !hasHierarchySelection(modalForm.year)
    ) {
      return ''
    }
    return [
      modalForm.year,
      modalForm.plantId ?? modalForm.plant,
      modalForm.departmentId ?? modalForm.department,
      modalForm.subDepartmentId ?? modalForm.subDepartment,
      modalForm.lineId ?? modalForm.line,
      modalForm.machineId ?? modalForm.machine,
    ]
      .map((v) => String(v ?? '').trim().toLowerCase())
      .join('|')
  }, [
    formModalOpen,
    editingRow,
    modalForm.year,
    modalForm.plant,
    modalForm.plantId,
    modalForm.department,
    modalForm.departmentId,
    modalForm.subDepartment,
    modalForm.subDepartmentId,
    modalForm.line,
    modalForm.lineId,
    modalForm.machine,
    modalForm.machineId,
  ])

  const localMatchedAddRow = useMemo(() => {
    if (!addCombinationKey) return null
    return findMatchingRequirementRow(requirementRows, modalForm)
  }, [addCombinationKey, requirementRows, modalForm])

  const activeMatchedAddRow = matchedAddRow || localMatchedAddRow
  const effectiveExistingRow = editingRow || activeMatchedAddRow

  // Look up existing requirement record for selected Add combination (even if table filters hide it)
  useEffect(() => {
    if (!addCombinationKey) {
      Promise.resolve().then(() => {
        setMatchedAddRow(null)
        setLoadingAddMatch(false)
      })
      return undefined
    }

    const controller = new AbortController()
    const criteriaSnapshot = {
      plant: modalForm.plant,
      plantId: modalForm.plantId,
      department: modalForm.department,
      departmentId: modalForm.departmentId,
      subDepartment: modalForm.subDepartment,
      subDepartmentId: modalForm.subDepartmentId,
      line: modalForm.line,
      lineId: modalForm.lineId,
      machine: modalForm.machine,
      machineId: modalForm.machineId,
      year: modalForm.year,
    }

    const applyMatchedPrefill = (foundRow) => {
      setMatchedAddRow(foundRow)
      if (foundRow) {
        setModalForm((prev) => {
          const existingMonthVal = Number(foundRow[prev.month] ?? 0)
          const shouldPrefillCount =
            prev.requirementCount === '' && existingMonthVal > 0
          return {
            ...prev,
            status: foundRow.status || prev.status || 'Active',
            ...(shouldPrefillCount
              ? { requirementCount: String(existingMonthVal) }
              : {}),
          }
        })
      }
    }

    const immediateLocal = findMatchingRequirementRow(
      requirementRows,
      criteriaSnapshot
    )
    if (immediateLocal) {
      Promise.resolve().then(() => {
        if (!controller.signal.aborted) {
          applyMatchedPrefill(immediateLocal)
          setLoadingAddMatch(false)
        }
      })
      return () => controller.abort()
    }

    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      setLoadingAddMatch(true)
      try {
        const lookupParams = buildRequirementQueryParams({
          filters: {
            plant: criteriaSnapshot.plantId ?? criteriaSnapshot.plant,
            plantName: criteriaSnapshot.plant,
            department:
              criteriaSnapshot.departmentId ?? criteriaSnapshot.department,
            departmentName: criteriaSnapshot.department,
            subDepartment:
              criteriaSnapshot.subDepartmentId ?? criteriaSnapshot.subDepartment,
            subDepartmentName: criteriaSnapshot.subDepartment,
            line: criteriaSnapshot.lineId ?? criteriaSnapshot.line,
            lineName: criteriaSnapshot.line,
            machine: criteriaSnapshot.machineId ?? criteriaSnapshot.machine,
            machineName: criteriaSnapshot.machine,
          },
          yearFilter: criteriaSnapshot.year,
        })
        const res = await RequirementApi.getRequirements(lookupParams, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const rows = normalizeRequirementRecords(res)
        const matched = findMatchingRequirementRow(rows, criteriaSnapshot)
        applyMatchedPrefill(matched)
      } catch {
        if (!controller.signal.aborted) {
          setMatchedAddRow(null)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingAddMatch(false)
        }
      }
    })

    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addCombinationKey])

  // Create (POST with existing-month merge) or Full Update (PUT) Requirement
  const handleModalSubmit = async (e) => {
    e.preventDefault()
    if (submittingModal) return
    setModalError('')

    if (!hasHierarchySelection(modalForm.plant)) {
      setModalError('Please select a Plant.')
      return
    }
    if (!hasHierarchySelection(modalForm.department)) {
      setModalError('Please select a Department.')
      return
    }
    if (!hasHierarchySelection(modalForm.subDepartment)) {
      setModalError('Please select a Sub-Department.')
      return
    }
    if (!hasHierarchySelection(modalForm.line)) {
      setModalError('Please select a Line.')
      return
    }
    if (!hasHierarchySelection(modalForm.machine)) {
      setModalError('Please select a Machine.')
      return
    }
    if (!hasHierarchySelection(modalForm.year)) {
      setModalError('Please select a Year.')
      return
    }
    if (!hasHierarchySelection(modalForm.month)) {
      setModalError('Please select a Month.')
      return
    }

    const parsedCount = Number(modalForm.requirementCount)
    if (
      modalForm.requirementCount === '' ||
      Number.isNaN(parsedCount) ||
      parsedCount < 0
    ) {
      setModalError('Please enter a valid non-negative Requirement Count.')
      return
    }

    const monthLabel =
      REQUIREMENT_MONTHS.find((m) => m.key === modalForm.month)?.label ||
      modalForm.month

    setSubmittingModal(true)
    try {
      let existingRecordForMerge = effectiveExistingRow

      // Final server lookup before POST if no local/cached match was resolved yet
      if (!editingRow && !existingRecordForMerge) {
        try {
          const lookupParams = buildRequirementQueryParams({
            filters: {
              plant: modalForm.plantId ?? modalForm.plant,
              plantName: modalForm.plant,
              department: modalForm.departmentId ?? modalForm.department,
              departmentName: modalForm.department,
              subDepartment:
                modalForm.subDepartmentId ?? modalForm.subDepartment,
              subDepartmentName: modalForm.subDepartment,
              line: modalForm.lineId ?? modalForm.line,
              lineName: modalForm.line,
              machine: modalForm.machineId ?? modalForm.machine,
              machineName: modalForm.machine,
            },
            yearFilter: modalForm.year,
          })
          const res = await RequirementApi.getRequirements(lookupParams)
          const rows = normalizeRequirementRecords(res)
          existingRecordForMerge = findMatchingRequirementRow(rows, modalForm)
        } catch {
          // Proceed cleanly if pre-submit check could not reach server
        }
      }

      if (editingRow?.id != null) {
        const patchPayload = buildRequirementPatchPayload(modalForm, editingRow)
        if (Object.keys(patchPayload).length === 0) {
          setFormModalOpen(false)
          setEditingRow(null)
          showSuccess('No changes made.')
          return
        }

        const existingMonthRowId = editingRow.monthRowIds?.[modalForm.month]
        if (editingRow.isPerMonthGrouped && existingMonthRowId == null) {
          // Editing an untouched month in a per-month backend: create only this single month entry
          await RequirementApi.createRequirement(
            buildCreateRequirementPayload(modalForm)
          )
        } else {
          const targetId = existingMonthRowId ?? editingRow.id
          await RequirementApi.patchRequirement(targetId, patchPayload)
        }
        showSuccess(
          `Updated ${modalForm.machine} requirement for ${monthLabel} ${modalForm.year}.`
        )
      } else if (existingRecordForMerge?.id != null) {
        const existingMonthRowId =
          existingRecordForMerge.monthRowIds?.[modalForm.month]
        if (
          existingRecordForMerge.isPerMonthGrouped &&
          existingMonthRowId == null
        ) {
          await RequirementApi.createRequirement(
            buildCreateRequirementPayload(modalForm)
          )
        } else {
          const patchPayload = buildRequirementPatchPayload(
            modalForm,
            existingRecordForMerge
          )
          if (Object.keys(patchPayload).length > 0) {
            const targetId = existingMonthRowId ?? existingRecordForMerge.id
            await RequirementApi.patchRequirement(targetId, patchPayload)
          }
        }
        showSuccess(
          `Updated ${modalForm.machine} requirement (${Math.round(parsedCount)}) for ${monthLabel} ${modalForm.year} while preserving existing months.`
        )
      } else {
        const createPayload = buildCreateRequirementPayload(modalForm)
        await RequirementApi.createRequirement(createPayload)
        showSuccess(
          `Saved ${modalForm.machine} requirement (${Math.round(parsedCount)}) for ${monthLabel} ${modalForm.year}.`
        )
      }

      setFormModalOpen(false)
      setEditingRow(null)
      setMatchedAddRow(null)
      await Promise.all([
        fetchRequirementsAndSummary(),
        fetchYears(),
      ])
    } catch (err) {
      const msg = extractRequirementError(
        err,
        editingRow
          ? 'Failed to update requirement record.'
          : 'Failed to create requirement record.'
      )
      setModalError(msg)
      showError(msg)
    } finally {
      setSubmittingModal(false)
    }
  }

  // Partial update: Status toggle via PATCH /api/v1/dashboard/requirements/{requirement_id}
  const handleToggleRowStatus = async (row) => {
    if (!row?.id || patchingKey) return
    const currentIsInactive =
      String(row.status || '').trim().toLowerCase() === 'inactive'
    const nextStatus = currentIsInactive ? 'Active' : 'Inactive'
    const opKey = `status:${row.id}`

    setPatchingKey(opKey)
    try {
      await RequirementApi.patchRequirement(row.id, {
        status: nextStatus,
        is_active: nextStatus === 'Active',
      })
      showSuccess(
        `Marked ${row.machine || row.department} as ${nextStatus}.`
      )
      await fetchRequirementsAndSummary()
    } catch (err) {
      showError(
        extractRequirementError(err, 'Failed to update requirement status.')
      )
    } finally {
      setPatchingKey(null)
    }
  }

  // Partial update: Inline month cell edit via PATCH /api/v1/dashboard/requirements/{requirement_id}
  const handleCommitInlineMonthEdit = async (row, monthKey) => {
    if (!inlineEdit || patchingKey) return
    const rawVal = inlineEdit.value
    const originalVal = Number(row[monthKey] ?? 0)
    setInlineEdit(null)

    if (rawVal === '' || rawVal === null || rawVal === undefined) return
    const parsed = Number(rawVal)
    if (Number.isNaN(parsed) || parsed < 0) {
      showError('Requirement count must be a non-negative number.')
      return
    }

    const rounded = Math.round(parsed)
    if (rounded === originalVal) return

    const opKey = `cell:${row.id}:${monthKey}`
    setPatchingKey(opKey)
    try {
      const existingMonthRowId = row.monthRowIds?.[monthKey]
      if (row.isPerMonthGrouped && existingMonthRowId == null) {
        await RequirementApi.createRequirement(
          buildCreateRequirementPayload({
            ...row,
            month: monthKey,
            requirementCount: rounded,
          })
        )
      } else {
        await RequirementApi.patchRequirement(existingMonthRowId ?? row.id, {
          [monthKey]: rounded,
        })
      }
      const monthLabel =
        REQUIREMENT_MONTHS.find((m) => m.key === monthKey)?.label || monthKey
      showSuccess(
        `Updated ${row.machine || row.department} (${monthLabel}) to ${rounded}.`
      )
      await fetchRequirementsAndSummary()
    } catch (err) {
      showError(
        extractRequirementError(err, 'Failed to update monthly requirement count.')
      )
    } finally {
      setPatchingKey(null)
    }
  }

  // Delete Requirement via DELETE /api/v1/dashboard/requirements/{requirement_id}
  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id || deleting) return
    setDeleting(true)
    try {
      await RequirementApi.deleteRequirement(deleteTarget.id)
      showSuccess(
        `Deleted requirement for ${deleteTarget.department} / ${deleteTarget.machine}.`
      )
      setDeleteTarget(null)
      await Promise.all([
        fetchRequirementsAndSummary(),
        fetchYears(),
      ])
    } catch (err) {
      showError(
        extractRequirementError(err, 'Failed to delete requirement record.')
      )
    } finally {
      setDeleting(false)
    }
  }

  // Year options sourced from /api/v1/dashboard/requirements/years (+ rows / modal fallback)
  const availableYears = useMemo(() => {
    const yearSet = new Set(apiYears)
    requirementRows.forEach((r) => {
      if (r.year && Number.isFinite(Number(r.year))) {
        yearSet.add(Number(r.year))
      }
    })
    return Array.from(yearSet).sort((a, b) => a - b)
  }, [apiYears, requirementRows])

  const modalYearOptions = useMemo(() => {
    const yearSet = new Set([...DEFAULT_YEAR_OPTIONS, ...availableYears])
    if (modalForm.year && Number.isFinite(Number(modalForm.year))) {
      yearSet.add(Number(modalForm.year))
    }
    return Array.from(yearSet).sort((a, b) => a - b)
  }, [availableYears, modalForm.year])

  const filteredRows = useMemo(
    () =>
      filterRequirementRows(requirementRows, {
        searchQuery,
        filters,
        yearFilter,
      }),
    [requirementRows, searchQuery, filters, yearFilter]
  )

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

  const computedSummary = useMemo(
    () => summaryData || normalizeRequirementSummary({}, filteredRows),
    [summaryData, filteredRows]
  )

  // Cascading option lists rendered inside modal dropdowns
  const modalPlantMatch = findMatchingHierarchyOption(
    modalForm.plantId,
    modalForm.plant,
    apiPlants
  )
  const modalActivePlant = modalPlantMatch ? modalPlantMatch.name : modalForm.plant
  const modalPlantNames = apiPlants.map((p) => p.name)
  const plantSelectOptions =
    modalActivePlant &&
    !modalPlantNames.some(
      (n) => n.toLowerCase() === String(modalActivePlant).toLowerCase()
    )
      ? [modalActivePlant, ...modalPlantNames]
      : modalPlantNames

  const modalDeptMatch = modalHasPlant
    ? findMatchingHierarchyOption(
        modalForm.departmentId,
        modalForm.department,
        modalDepartmentOptions
      )
    : null
  const modalActiveDept = modalHasPlant
    ? modalDeptMatch
      ? modalDeptMatch.name
      : modalForm.department
    : ''
  const modalDeptNames = modalDepartmentOptions.map((d) => d.name)
  const deptSelectOptions =
    modalHasPlant &&
    modalActiveDept &&
    !modalDeptNames.some(
      (n) => n.toLowerCase() === String(modalActiveDept).toLowerCase()
    )
      ? [modalActiveDept, ...modalDeptNames]
      : modalDeptNames

  const modalSubMatch = modalHasDept
    ? findMatchingHierarchyOption(
        modalForm.subDepartmentId,
        modalForm.subDepartment,
        modalSubDepartmentOptions
      )
    : null
  const modalActiveSubDept = modalHasDept
    ? modalSubMatch
      ? modalSubMatch.name
      : modalForm.subDepartment
    : ''
  const modalSubNames = modalSubDepartmentOptions.map((sd) => sd.name)
  const subDeptSelectOptions =
    modalHasDept &&
    modalActiveSubDept &&
    !modalSubNames.some(
      (n) => n.toLowerCase() === String(modalActiveSubDept).toLowerCase()
    )
      ? [modalActiveSubDept, ...modalSubNames]
      : modalSubNames

  const modalLineMatch = modalHasSubDept
    ? findMatchingHierarchyOption(
        modalForm.lineId,
        modalForm.line,
        modalLineOptions
      )
    : null
  const modalActiveLine = modalHasSubDept
    ? modalLineMatch
      ? modalLineMatch.name
      : modalForm.line
    : ''
  const modalLineNames = modalLineOptions.map((l) => l.name)
  const lineSelectOptions =
    modalHasSubDept &&
    modalActiveLine &&
    !modalLineNames.some(
      (n) => n.toLowerCase() === String(modalActiveLine).toLowerCase()
    )
      ? [modalActiveLine, ...modalLineNames]
      : modalLineNames

  const modalMachMatch = modalHasLine
    ? findMatchingHierarchyOption(
        modalForm.machineId,
        modalForm.machine,
        modalMachineOptions
      )
    : null
  const modalActiveMachine = modalHasLine
    ? modalMachMatch
      ? modalMachMatch.name
      : modalForm.machine
    : ''
  const modalMachNames = modalMachineOptions.map((m) => m.name)
  const machineSelectOptions =
    modalHasLine &&
    modalActiveMachine &&
    !modalMachNames.some(
      (n) => n.toLowerCase() === String(modalActiveMachine).toLowerCase()
    )
      ? [modalActiveMachine, ...modalMachNames]
      : modalMachNames

  return (
    <div className="min-h-screen bg-[#f0f4f9] flex flex-col font-sans text-slate-800">
      {/* Top Navbar */}
      <Navbar
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        isSidebarOpen={sidebarOpen}
      />

      {/* Main Container */}
      <div className="flex flex-1 relative">
        {/* Left Sidebar: Active tab is Requirement */}
        <Sidebar
          activeTab="Requirement"
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Right Main Content Area */}
        <main
          className={`flex-1 p-3 sm:p-4 md:p-5 min-h-[calc(100vh-64px)] overflow-x-hidden transition-all duration-300 ${
            isCollapsed ? 'ml-0 lg:ml-20' : 'ml-0 lg:ml-60'
          }`}
        >
          {/* Header Banner */}
          <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 select-none">
            <div>
              <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white select-none">
                DOJO 2.0 Manpower & Line Requirement - CTQ Stations
              </h2>
            </div>
            <button
              type="button"
              onClick={() => fetchRequirementsAndSummary()}
              disabled={loadingRequirements}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loadingRequirements ? 'animate-spin' : ''
                }`}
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

          {/* API Summary Cards & Department Breakdown (from GET /dashboard/requirements/summary) */}
          <div className="mb-3.5 space-y-2.5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Lines / Machines
                </p>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {loadingSummary ? '...' : computedSummary.totalRecords}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Active Stations
                </p>
                <p className="text-lg font-bold text-emerald-700 mt-0.5">
                  {loadingSummary ? '...' : computedSummary.activeRecords}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Annual Manpower
                </p>
                <p className="text-lg font-bold text-[#0b295c] mt-0.5">
                  {loadingSummary ? '...' : computedSummary.totalRequirement}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3 shadow-2xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Peak Monthly Demand
                </p>
                <p className="text-lg font-bold text-[#0284c7] mt-0.5">
                  {loadingSummary ? '...' : computedSummary.peakMonthly}
                </p>
              </div>
            </div>

            {computedSummary.departmentBreakdown.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-2.5 shadow-2xs flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                  <BarChart3 className="w-3.5 h-3.5 text-[#0284c7]" />
                  Department Breakdown:
                </span>
                {computedSummary.departmentBreakdown.map((deptItem) => (
                  <span
                    key={deptItem.department}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                  >
                    <Building2 className="w-3 h-3 text-slate-400" />
                    <span>{deptItem.department}:</span>
                    <span className="text-[#0b295c] font-bold">
                      {deptItem.total}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* API Error Banner */}
          {apiError && (
            <div className="mb-3.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchRequirementsAndSummary()}
                className="px-3 py-1 rounded-md bg-rose-600 text-white hover:bg-rose-700 text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Main Requirement Table Card */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 flex flex-col space-y-3.5">
            {/* Table Action Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 tracking-tight">
                    Line Requirement Matrix
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Click any monthly count cell or status pill for quick inline updates
                  </p>
                </div>
              </div>

              {/* Controls: Year filter, Search, and Add Requirement */}
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={yearFilter}
                  onChange={(e) => {
                    setYearFilter(e.target.value)
                    setCurrentPage(1)
                  }}
                  aria-label="Filter by Year"
                  className="text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md px-2.5 py-1.5 h-[32px] font-medium text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 cursor-pointer"
                >
                  <option value="">All Years</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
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
                    placeholder="Search dept, sub-dept, line, machine..."
                    className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 rounded-md pl-8 pr-2.5 py-1.5 h-[32px] transition-all"
                  />
                </div>

                {/* Add Requirement Button */}
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold bg-[#0b295c] hover:bg-[#082046] active:scale-95 text-white px-3.5 py-1.5 rounded-md shadow-xs transition-all cursor-pointer h-[32px]"
                >
                  <CirclePlus className="w-3.5 h-3.5" />
                  <span>Add Requirement</span>
                </button>
              </div>
            </div>

            {/* Scrollable Requirement Table Container with Opaque Sticky Columns */}
            <div className="overflow-x-auto max-h-[580px] overflow-y-auto relative isolate border border-slate-200 rounded-lg shadow-2xs select-none bg-white">
              <table className="w-full text-left text-xs border-separate border-spacing-0">
                <thead className="sticky top-0 z-30 shadow-xs">
                  <tr className="bg-[#0b295c] text-white">
                    {/* Fixed / Leading Sticky Columns */}
                    <th className="sticky left-0 z-50 bg-[#0b295c] py-2.5 px-3 font-semibold border-b border-r border-[#153e7e] w-[130px] min-w-[130px] max-w-[130px] whitespace-nowrap uppercase tracking-wider text-[11px]">
                      DEPARTMENT
                    </th>
                    <th className="md:sticky md:left-[130px] z-30 md:z-50 bg-[#0b295c] py-2.5 px-3 font-semibold border-b border-r border-[#153e7e] w-[135px] min-w-[135px] max-w-[135px] whitespace-nowrap uppercase tracking-wider text-[11px]">
                      SUB-DEPARTMENT
                    </th>
                    <th className="md:sticky md:left-[265px] z-30 md:z-50 bg-[#0b295c] py-2.5 px-3 font-semibold border-b border-r border-[#153e7e] w-[115px] min-w-[115px] max-w-[115px] whitespace-nowrap uppercase tracking-wider text-[11px]">
                      LINE
                    </th>
                    <th className="md:sticky md:left-[380px] z-30 md:z-50 bg-[#0b295c] py-2.5 px-3 font-semibold border-b border-r border-[#153e7e] w-[120px] min-w-[120px] max-w-[120px] whitespace-nowrap uppercase tracking-wider text-[11px]">
                      MACHINE
                    </th>
                    <th className="md:sticky md:left-[500px] z-30 md:z-50 bg-[#0b295c] py-2.5 px-3 font-semibold border-b border-r-2 border-[#153e7e] w-[100px] min-w-[100px] max-w-[100px] whitespace-nowrap uppercase tracking-wider text-[11px] md:shadow-[4px_0_8px_-2px_rgba(15,23,42,0.25)]">
                      STATUS
                    </th>

                    {/* Single Month Columns (Jan - Dec) */}
                    {REQUIREMENT_MONTHS.map((m) => (
                      <th
                        key={m.key}
                        className="py-2.5 px-2 font-bold text-center border-b border-r border-[#153e7e] bg-[#0d3472] text-sky-100 tracking-wider text-[11px] min-w-[64px] whitespace-nowrap"
                      >
                        {m.label}
                      </th>
                    ))}

                    {/* Trailing Sticky Action Column */}
                    <th className="md:sticky md:right-0 z-30 md:z-50 bg-[#0b295c] py-2.5 px-3 font-semibold text-center border-b border-l border-[#153e7e] w-[96px] min-w-[96px] max-w-[96px] whitespace-nowrap uppercase tracking-wider text-[11px] md:shadow-[-4px_0_8px_-2px_rgba(15,23,42,0.25)]">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="text-slate-700 bg-white">
                  {loadingRequirements ? (
                    <tr>
                      <td
                        colSpan={5 + REQUIREMENT_MONTHS.length + 1}
                        className="py-12 text-center text-slate-500 font-medium bg-white"
                      >
                        <div className="inline-flex items-center gap-2.5">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0284c7]" />
                          <span>Loading manpower requirements...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5 + REQUIREMENT_MONTHS.length + 1}
                        className="py-12 text-center text-slate-400 font-medium bg-white"
                      >
                        {apiError
                          ? 'Unable to load requirement records.'
                          : 'No matching requirement records found. Click "Add Requirement" to add one.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row) => {
                      const isInactive =
                        String(row.status || '').trim().toLowerCase() === 'inactive'
                      const isPatchingStatus = patchingKey === `status:${row.id}`

                      return (
                        <tr
                          key={row.id}
                          className="bg-white hover:bg-[#f0f9ff] transition-colors group"
                        >
                          {/* 1. DEPARTMENT (Sticky Left - Opaque) */}
                          <td className="sticky left-0 z-20 bg-white group-hover:bg-[#f0f9ff] py-2.5 px-3 font-semibold text-slate-900 border-b border-r border-slate-200 w-[130px] min-w-[130px] max-w-[130px] whitespace-nowrap truncate">
                            {row.department || '-'}
                          </td>

                          {/* 2. SUB-DEPARTMENT (Sticky Left - Opaque) */}
                          <td className="md:sticky md:left-[130px] z-10 md:z-20 bg-white group-hover:bg-[#f0f9ff] py-2.5 px-3 font-medium text-slate-700 border-b border-r border-slate-200 w-[135px] min-w-[135px] max-w-[135px] whitespace-nowrap truncate">
                            {row.subDepartment || '-'}
                          </td>

                          {/* 3. LINE (Sticky Left - Opaque) */}
                          <td className="md:sticky md:left-[265px] z-10 md:z-20 bg-white group-hover:bg-[#f0f9ff] py-2.5 px-3 font-medium text-slate-700 border-b border-r border-slate-200 w-[115px] min-w-[115px] max-w-[115px] whitespace-nowrap truncate">
                            {row.line || '-'}
                          </td>

                          {/* 4. MACHINE (Sticky Left - Opaque) */}
                          <td className="md:sticky md:left-[380px] z-10 md:z-20 bg-white group-hover:bg-[#f0f9ff] py-2.5 px-3 font-medium text-slate-800 border-b border-r border-slate-200 w-[120px] min-w-[120px] max-w-[120px] whitespace-nowrap truncate">
                            {row.machine || '-'}
                          </td>

                          {/* 5. STATUS (Sticky Left with inline PATCH toggle) */}
                          <td className="md:sticky md:left-[500px] z-10 md:z-20 bg-white group-hover:bg-[#f0f9ff] py-2.5 px-3 border-b border-r-2 border-slate-200 w-[100px] min-w-[100px] max-w-[100px] whitespace-nowrap md:shadow-[4px_0_8px_-2px_rgba(15,23,42,0.08)]">
                            <button
                              type="button"
                              disabled={Boolean(patchingKey)}
                              onClick={() => handleToggleRowStatus(row)}
                              title="Click to toggle Active / Inactive status"
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer disabled:opacity-60 ${
                                isInactive
                                  ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70'
                              }`}
                            >
                              {isPatchingStatus ? (
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              ) : (
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isInactive ? 'bg-slate-400' : 'bg-emerald-500'
                                  }`}
                                />
                              )}
                              {isInactive ? 'Inactive' : 'Active'}
                            </button>
                          </td>

                          {/* 6. Single Month Cells (Jan - Dec) with inline PATCH edit */}
                          {REQUIREMENT_MONTHS.map((m, idx) => {
                            const val =
                              row[m.key] !== undefined && row[m.key] !== null
                                ? Number(row[m.key])
                                : 0
                            const isEditingCell =
                              inlineEdit &&
                              String(inlineEdit.rowId) === String(row.id) &&
                              inlineEdit.monthKey === m.key
                            const isPatchingCell =
                              patchingKey === `cell:${row.id}:${m.key}`

                            return (
                              <td
                                key={`${row.id}-${m.key}`}
                                onClick={() => {
                                  if (!patchingKey && !isEditingCell) {
                                    setInlineEdit({
                                      rowId: row.id,
                                      monthKey: m.key,
                                      value: String(val),
                                    })
                                  }
                                }}
                                title="Click to edit count inline"
                                className={`py-2 px-1.5 text-center border-b border-r border-slate-100 font-semibold whitespace-nowrap cursor-pointer ${
                                  val > 0 ? 'text-slate-800' : 'text-slate-400'
                                } ${
                                  idx % 2 === 0
                                    ? 'bg-white group-hover:bg-[#f0f9ff]'
                                    : 'bg-[#f8fafc] group-hover:bg-[#e0f2fe]'
                                }`}
                              >
                                {isEditingCell ? (
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    autoFocus
                                    value={inlineEdit.value}
                                    onChange={(e) =>
                                      setInlineEdit((prev) =>
                                        prev
                                          ? { ...prev, value: e.target.value }
                                          : null
                                      )
                                    }
                                    onBlur={() =>
                                      handleCommitInlineMonthEdit(row, m.key)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault()
                                        handleCommitInlineMonthEdit(row, m.key)
                                      } else if (e.key === 'Escape') {
                                        setInlineEdit(null)
                                      }
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-12 h-6 rounded border border-sky-400 bg-white px-1 text-center text-xs font-semibold text-slate-900 outline-none focus:ring-1 focus:ring-sky-500"
                                  />
                                ) : isPatchingCell ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284c7] mx-auto" />
                                ) : (
                                  val
                                )}
                              </td>
                            )
                          })}

                          {/* 7. Trailing Action Column (Sticky Right - Opaque) */}
                          <td className="md:sticky md:right-0 z-10 md:z-20 bg-white group-hover:bg-[#f0f9ff] py-2 px-3 border-b border-l border-slate-200 w-[96px] min-w-[96px] max-w-[96px] whitespace-nowrap md:shadow-[-4px_0_8px_-2px_rgba(15,23,42,0.08)]">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                title="Edit requirement"
                                aria-label={`Edit requirement for ${row.machine || row.department}`}
                                onClick={() => openEditModal(row)}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:border-sky-300 hover:bg-sky-50 hover:text-[#0284c7] cursor-pointer"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                title="Delete requirement"
                                aria-label={`Delete requirement for ${row.machine || row.department}`}
                                onClick={() => setDeleteTarget(row)}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-rose-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>

                {/* Monthly Totals Footer Row from /summary */}
                {!loadingRequirements && filteredRows.length > 0 && (
                  <tfoot className="bg-slate-100/95 font-bold text-slate-800">
                    <tr>
                      <td
                        colSpan={5}
                        className="sticky left-0 z-20 bg-slate-100 py-2.5 px-3 border-t border-r-2 border-slate-200 text-[11px] uppercase tracking-wider text-[#0b295c]"
                      >
                        Monthly Total Requirement
                      </td>
                      {REQUIREMENT_MONTHS.map((m) => (
                        <td
                          key={`total-${m.key}`}
                          className="py-2.5 px-2 text-center border-t border-r border-slate-200 text-xs font-bold text-[#0b295c]"
                        >
                          {computedSummary.monthlyTotals[m.key] ?? 0}
                        </td>
                      ))}
                      <td className="md:sticky md:right-0 z-20 bg-slate-100 py-2.5 px-3 border-t border-l border-slate-200" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Bottom Pagination */}
            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={requirementRows.length}
              filteredItems={filteredRows.length}
              startIndex={startIndex}
              endIndex={endIndex}
              itemLabel="records"
              onPageChange={setCurrentPage}
            />
          </div>
        </main>
      </div>

      {/* ADD / EDIT REQUIREMENT MODAL */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submittingModal) {
              setFormModalOpen(false)
            }
          }}
        >
          <div className="w-full max-w-[600px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingRow ? 'Edit Requirement' : 'Add Requirement'}
                  </h2>
                  {loadingEditDetail && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-[#0284c7]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Refreshing record...
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Configure cascading line/machine manpower requirement count
                </p>
              </div>
              <button
                type="button"
                disabled={submittingModal}
                onClick={() => setFormModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-5 space-y-4">
              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                  {modalError}
                </div>
              )}

              {!editingRow && loadingAddMatch && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-medium text-slate-600 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284c7]" />
                  <span>Checking existing requirement counts for this machine...</span>
                </div>
              )}

              {!editingRow && !loadingAddMatch && activeMatchedAddRow && (
                <div className="rounded-lg border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 text-[11px] text-sky-900 space-y-1.5">
                  <p className="font-semibold">
                    Existing record loaded for {activeMatchedAddRow.machine || modalForm.machine} ({activeMatchedAddRow.year}) — saved monthly counts will be preserved.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {REQUIREMENT_MONTHS.filter(
                      (m) => Number(activeMatchedAddRow[m.key]) > 0
                    ).map((m) => (
                      <span
                        key={m.key}
                        className="rounded bg-white border border-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-[#0b295c]"
                      >
                        {m.label}: {activeMatchedAddRow[m.key]}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* 0. PLANT */}
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    PLANT <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalActivePlant}
                      onChange={(e) => {
                        const selectedName = e.target.value
                        const plantObj = findMatchingHierarchyOption(
                          selectedName,
                          selectedName,
                          apiPlants
                        )
                        setModalError('')
                        setModalForm((prev) => ({
                          ...prev,
                          plant: plantObj?.name ?? selectedName,
                          plantId: plantObj?.id ?? null,
                          department: '',
                          departmentId: null,
                          subDepartment: '',
                          subDepartmentId: null,
                          line: '',
                          lineId: null,
                          machine: '',
                          machineId: null,
                        }))
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">
                        {loadingPlants && apiPlants.length === 0
                          ? 'Loading plants...'
                          : 'Select PLANT'}
                      </option>
                      {plantSelectOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 1. DEPT */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    DEPT <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalActiveDept}
                      disabled={!modalHasPlant}
                      onChange={(e) => {
                        const selectedName = e.target.value
                        const deptObj = findMatchingHierarchyOption(
                          selectedName,
                          selectedName,
                          modalDepartmentOptions
                        )
                        setModalError('')
                        setModalForm((prev) => ({
                          ...prev,
                          department: selectedName,
                          departmentId: deptObj?.id ?? null,
                          subDepartment: '',
                          subDepartmentId: null,
                          line: '',
                          lineId: null,
                          machine: '',
                          machineId: null,
                        }))
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">
                        {!modalHasPlant
                          ? 'Select Plant first'
                          : (loadingDepartments || modalLoadingDepts) &&
                              deptSelectOptions.length === 0
                            ? 'Loading departments...'
                            : 'Select DEPT'}
                      </option>
                      {deptSelectOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 2. SUB-DEPT */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    SUB-DEPT <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalActiveSubDept}
                      disabled={!modalHasDept}
                      onChange={(e) => {
                        const selectedName = e.target.value
                        const subObj = findMatchingHierarchyOption(
                          selectedName,
                          selectedName,
                          modalSubDepartmentOptions
                        )
                        setModalError('')
                        setModalForm((prev) => ({
                          ...prev,
                          subDepartment: selectedName,
                          subDepartmentId: subObj?.id ?? null,
                          line: '',
                          lineId: null,
                          machine: '',
                          machineId: null,
                        }))
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">
                        {!modalHasDept
                          ? 'Select DEPT first'
                          : modalLoadingSubDepts && subDeptSelectOptions.length === 0
                            ? 'Loading sub-departments...'
                            : 'Select SUB-DEPT'}
                      </option>
                      {subDeptSelectOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 3. LINE */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    LINE <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalActiveLine}
                      disabled={!modalHasSubDept}
                      onChange={(e) => {
                        const selectedName = e.target.value
                        const lineObj = findMatchingHierarchyOption(
                          selectedName,
                          selectedName,
                          modalLineOptions
                        )
                        setModalError('')
                        setModalForm((prev) => ({
                          ...prev,
                          line: selectedName,
                          lineId: lineObj?.id ?? null,
                          machine: '',
                          machineId: null,
                        }))
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">
                        {!modalHasSubDept
                          ? 'Select SUB-DEPT first'
                          : modalLoadingLines && lineSelectOptions.length === 0
                            ? 'Loading lines...'
                            : 'Select LINE'}
                      </option>
                      {lineSelectOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 4. MACHINE */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    MACHINE <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalActiveMachine}
                      disabled={!modalHasLine}
                      onChange={(e) => {
                        const selectedName = e.target.value
                        const machObj = findMatchingHierarchyOption(
                          selectedName,
                          selectedName,
                          modalMachineOptions
                        )
                        setModalError('')
                        setModalForm((prev) => ({
                          ...prev,
                          machine: selectedName,
                          machineId: machObj?.id ?? null,
                        }))
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">
                        {!modalHasLine
                          ? 'Select LINE first'
                          : modalLoadingMachines && machineSelectOptions.length === 0
                            ? 'Loading machines...'
                            : 'Select MACHINE'}
                      </option>
                      {machineSelectOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 5. YEAR */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    YEAR <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalForm.year}
                      onChange={(e) =>
                        setModalForm((prev) => ({ ...prev, year: e.target.value }))
                      }
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      {modalYearOptions.map((yr) => (
                        <option key={yr} value={String(yr)}>
                          {yr}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 6. MONTH */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    MONTH <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={modalForm.month}
                      onChange={(e) => {
                        const nextMonth = e.target.value
                        setModalForm((prev) => {
                          const existingVal = effectiveExistingRow
                            ? Number(effectiveExistingRow[nextMonth] ?? 0)
                            : null
                          return {
                            ...prev,
                            month: nextMonth,
                            requirementCount: editingRow
                              ? String(editingRow[nextMonth] ?? 0)
                              : existingVal !== null && existingVal > 0
                                ? String(existingVal)
                                : '',
                          }
                        })
                      }}
                      className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                    >
                      {REQUIREMENT_MONTHS.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                    />
                  </div>
                </div>

                {/* 7. REQUIREMENT COUNT */}
                <div className={editingRow ? '' : 'sm:col-span-2'}>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    REQUIREMENT COUNT <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={modalForm.requirementCount}
                    onChange={(e) => {
                      setModalError('')
                      setModalForm((prev) => ({
                        ...prev,
                        requirementCount: e.target.value,
                      }))
                    }}
                    placeholder="Enter required operator count"
                    className={modalInputClass}
                  />
                </div>

                {/* Status toggle when editing an existing record */}
                {editingRow && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      STATUS
                    </label>
                    <div className="relative">
                      <select
                        value={modalForm.status}
                        onChange={(e) =>
                          setModalForm((prev) => ({
                            ...prev,
                            status: e.target.value,
                          }))
                        }
                        className={`${modalInputClass} appearance-none pr-9 cursor-pointer`}
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                      <ChevronDown
                        size={16}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={submittingModal}
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submittingModal ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Check size={14} />
                  )}
                  <span>
                    {submittingModal
                      ? 'Saving...'
                      : editingRow
                        ? 'Save Changes'
                        : 'Save Requirement'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteTarget(null)
            }
          }}
        >
          <div className="w-full max-w-[420px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 border border-rose-200 text-rose-600">
                <AlertTriangle size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Requirement
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to delete the requirement for{' '}
                  <span className="font-semibold text-slate-900">
                    {deleteTarget.department} / {deleteTarget.subDepartment} /{' '}
                    {deleteTarget.line} / {deleteTarget.machine}
                  </span>
                  ?
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

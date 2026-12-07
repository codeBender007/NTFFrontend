import React, { useState, useEffect, useRef, useId, useMemo } from 'react'
import { Filter, RotateCcw, Loader2 } from 'lucide-react'
import PlantApi from '@/features/lms/services/PlantApi'
import DepartmentApi from '@/features/lms/services/DepartmentApi'
import SubDepartmentApi from '@/features/lms/services/SubDepartmentApi'
import LinesApi from '@/features/lms/services/LinesApi'
import MachinesApi from '@/features/lms/services/MachinesApi'
import {
  hasHierarchySelection,
  normalizeHierarchyOptions,
  findMatchingHierarchyOption,
  filterDepartmentsForPlant,
  filterSubDepartmentsForDepartment,
  filterLinesForSubDepartment,
  filterMachinesForLine,
} from '@/utils/hierarchyCascade'
import {
  extractDateFilterBounds,
  reconcileDateRangeSelection,
} from '@/utils/dateFilterUtils'

const PLANT_NAME_KEYS = [
  'plantLocation',
  'plant_location',
  'plantName',
  'plant_name',
  'name',
  'label',
  'location',
  'title',
]

const DEFAULT_FILTERS = {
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
  startDate: '',
  endDate: '',
  fromDate: '',
  toDate: '',
}

const DEFAULT_SHIFTS = [
  { id: 'Shift A', name: 'Shift A' },
  { id: 'Shift B', name: 'Shift B' },
  { id: 'Shift C', name: 'Shift C' },
  { id: 'General', name: 'General Shift' },
]

const EMPTY_OPTIONS = Object.freeze([])

function Filters({
  // Dashboard interface
  filters: propFilters,
  onFilterChange,
  onResetFilters,

  // LMS interface (for components using values/onChange)
  values: propValues,
  onChange,

  // Explicit dropdown options (optional overrides from parent)
  plantOptions = EMPTY_OPTIONS,
  departmentOptions = EMPTY_OPTIONS,
  subDepartmentOptions = EMPTY_OPTIONS,
  lineOptions = EMPTY_OPTIONS,
  machineOptions = EMPTY_OPTIONS,
  shiftOptions = EMPTY_OPTIONS,
}) {
  // Internal fallback state when rendered uncontrolled (e.g. <Filters /> without props)
  const [internalFilters, setInternalFilters] = useState(DEFAULT_FILTERS)

  // Resolve current active filters
  const currentFilters = propFilters || propValues || internalFilters

  // Dynamic dropdown state from backend APIs
  const [plants, setPlants] = useState([])
  const [departments, setDepartments] = useState([])
  const [subDepartments, setSubDepartments] = useState([])
  const [lines, setLines] = useState([])
  const [machines, setMachines] = useState([])

  // Stable boolean flags for whether custom options were provided by parent
  const hasCustomPlantOptions = Boolean(plantOptions && plantOptions.length > 0)
  const hasCustomDeptOptions = Boolean(
    departmentOptions && departmentOptions.length > 0
  )
  const hasCustomSubDeptOptions = Boolean(
    subDepartmentOptions && subDepartmentOptions.length > 0
  )
  const hasCustomLineOptions = Boolean(lineOptions && lineOptions.length > 0)
  const hasCustomMachineOptions = Boolean(
    machineOptions && machineOptions.length > 0
  )

  // Keep latest state in refs so dependent effects don't re-trigger when lists update
  const plantsRef = useRef(plants)
  const departmentsRef = useRef(departments)
  const subDepartmentsRef = useRef(subDepartments)
  const linesRef = useRef(lines)

  useEffect(() => {
    plantsRef.current = hasCustomPlantOptions
      ? normalizeHierarchyOptions(plantOptions, PLANT_NAME_KEYS)
      : plants
  }, [plants, plantOptions, hasCustomPlantOptions])

  useEffect(() => {
    departmentsRef.current = hasCustomDeptOptions ? departmentOptions : departments
  }, [departments, departmentOptions, hasCustomDeptOptions])

  useEffect(() => {
    subDepartmentsRef.current = hasCustomSubDeptOptions
      ? subDepartmentOptions
      : subDepartments
  }, [subDepartments, subDepartmentOptions, hasCustomSubDeptOptions])

  useEffect(() => {
    linesRef.current = hasCustomLineOptions ? lineOptions : lines
  }, [lines, lineOptions, hasCustomLineOptions])

  // Loading states
  const [loading, setLoading] = useState({
    plant: false,
    department: false,
    subDepartment: false,
    line: false,
    machine: false,
  })

  // Error states
  const [errors, setErrors] = useState({
    plant: null,
    department: null,
    subDepartment: null,
    line: null,
    machine: null,
  })

  // Unique ID prefix for date inputs
  const filterIdPrefix = useId()

  // Resolve current active From Date and To Date from currentFilters
  const { fromDate: startDate, toDate: endDate } =
    extractDateFilterBounds(currentFilters)

  const hasPlantSelected = hasHierarchySelection(currentFilters.plant)
  const hasDepartmentSelected =
    hasPlantSelected && hasHierarchySelection(currentFilters.department)
  const hasSubDepartmentSelected =
    hasDepartmentSelected && hasHierarchySelection(currentFilters.subDepartment)
  const hasLineSelected =
    hasSubDepartmentSelected && hasHierarchySelection(currentFilters.line)

  // Helper to resolve the correct select value matching option ID or Name
  const getActiveSelectValue = (currentVal, options) => {
    if (!currentVal && currentVal !== 0) return ''
    if (!Array.isArray(options) || options.length === 0) return currentVal
    const match = options.find((opt) => {
      if (typeof opt === 'string') return opt === currentVal
      return (
        String(opt?.id) === String(currentVal) ||
        opt?.name === currentVal ||
        opt?.value === currentVal
      )
    })
    if (match) {
      return typeof match === 'string'
        ? match
        : match?.id ?? match?.value ?? match?.name ?? currentVal
    }
    return currentVal
  }

  // Determine effective option lists with strict sequential parent->child filtering
  const effectivePlantOptions = useMemo(
    () =>
      hasCustomPlantOptions
        ? normalizeHierarchyOptions(plantOptions, PLANT_NAME_KEYS)
        : plants,
    [hasCustomPlantOptions, plantOptions, plants]
  )

  const effectiveDepartmentOptions = useMemo(
    () =>
      !hasPlantSelected
        ? EMPTY_OPTIONS
        : hasCustomDeptOptions
          ? filterDepartmentsForPlant(
              departmentOptions,
              currentFilters.plant,
              effectivePlantOptions,
              { fromScopedEndpoint: false }
            )
          : departments,
    [
      hasPlantSelected,
      hasCustomDeptOptions,
      departmentOptions,
      currentFilters.plant,
      effectivePlantOptions,
      departments,
    ]
  )

  const effectiveSubDepartmentOptions = useMemo(
    () =>
      !hasDepartmentSelected
        ? EMPTY_OPTIONS
        : hasCustomSubDeptOptions
          ? filterSubDepartmentsForDepartment(
              subDepartmentOptions,
              currentFilters.department,
              effectiveDepartmentOptions,
              { fromScopedEndpoint: false }
            )
          : subDepartments,
    [
      hasDepartmentSelected,
      hasCustomSubDeptOptions,
      subDepartmentOptions,
      currentFilters.department,
      effectiveDepartmentOptions,
      subDepartments,
    ]
  )

  const effectiveLineOptions = useMemo(
    () =>
      !hasSubDepartmentSelected
        ? EMPTY_OPTIONS
        : hasCustomLineOptions
          ? filterLinesForSubDepartment(
              lineOptions,
              currentFilters.subDepartment,
              effectiveSubDepartmentOptions,
              { fromScopedEndpoint: false }
            )
          : lines,
    [
      hasSubDepartmentSelected,
      hasCustomLineOptions,
      lineOptions,
      currentFilters.subDepartment,
      effectiveSubDepartmentOptions,
      lines,
    ]
  )

  const effectiveMachineOptions = useMemo(
    () =>
      !hasLineSelected
        ? EMPTY_OPTIONS
        : hasCustomMachineOptions
          ? filterMachinesForLine(
              machineOptions,
              currentFilters.line,
              effectiveLineOptions,
              { fromScopedEndpoint: false }
            )
          : machines,
    [
      hasLineSelected,
      hasCustomMachineOptions,
      machineOptions,
      currentFilters.line,
      effectiveLineOptions,
      machines,
    ]
  )

  const resolvedDeptMatchId = useMemo(() => {
    if (!hasDepartmentSelected) return ''
    const list = hasCustomDeptOptions ? effectiveDepartmentOptions : departments
    return (
      findMatchingHierarchyOption(
        currentFilters.department,
        currentFilters.departmentName,
        list
      )?.id ?? ''
    )
  }, [
    hasDepartmentSelected,
    hasCustomDeptOptions,
    effectiveDepartmentOptions,
    departments,
    currentFilters.department,
    currentFilters.departmentName,
  ])

  const resolvedSubDeptMatchId = useMemo(() => {
    if (!hasSubDepartmentSelected) return ''
    const list = hasCustomSubDeptOptions
      ? effectiveSubDepartmentOptions
      : subDepartments
    return (
      findMatchingHierarchyOption(
        currentFilters.subDepartment,
        currentFilters.subDepartmentName,
        list
      )?.id ?? ''
    )
  }, [
    hasSubDepartmentSelected,
    hasCustomSubDeptOptions,
    effectiveSubDepartmentOptions,
    subDepartments,
    currentFilters.subDepartment,
    currentFilters.subDepartmentName,
  ])

  const resolvedLineMatchId = useMemo(() => {
    if (!hasLineSelected) return ''
    const list = hasCustomLineOptions ? effectiveLineOptions : lines
    return (
      findMatchingHierarchyOption(
        currentFilters.line,
        currentFilters.lineName,
        list
      )?.id ?? ''
    )
  }, [
    hasLineSelected,
    hasCustomLineOptions,
    effectiveLineOptions,
    lines,
    currentFilters.line,
    currentFilters.lineName,
  ])

  const effectiveShiftOptions =
    shiftOptions?.length > 0 ? shiftOptions : DEFAULT_SHIFTS

  /* ===================== 1. FETCH PLANTS ===================== */
  useEffect(() => {
    if (hasCustomPlantOptions) return

    const controller = new AbortController()
    let isMounted = true

    const fetchPlants = async () => {
      setLoading((prev) => ({ ...prev, plant: true }))
      setErrors((prev) => ({ ...prev, plant: null }))
      try {
        const res = await PlantApi.getPlants({ signal: controller.signal })
        if (!isMounted || controller.signal.aborted) return
        const normalized = normalizeHierarchyOptions(
          res?.data ?? res,
          PLANT_NAME_KEYS
        )
        setPlants(normalized)
      } catch (err) {
        if (!isMounted || controller.signal.aborted) {
          return
        }
        console.error('Failed to load plants in Filters:', err)
        setErrors((prev) => ({ ...prev, plant: 'Failed to load plants' }))
        setPlants([])
      } finally {
        if (isMounted) {
          setLoading((prev) => ({ ...prev, plant: false }))
        }
      }
    }

    const timer = setTimeout(() => {
      if (isMounted && !controller.signal.aborted) {
        fetchPlants()
      }
    }, 80)
    return () => {
      clearTimeout(timer)
      isMounted = false
      controller.abort()
    }
  }, [hasCustomPlantOptions])

  /* ===================== 2. FETCH DEPARTMENTS (STRICTLY DEPENDENT ON PLANT) ===================== */
  useEffect(() => {
    if (hasCustomDeptOptions) return

    if (!hasHierarchySelection(currentFilters.plant)) {
      Promise.resolve().then(() => {
        setDepartments((prev) => (prev.length === 0 ? prev : EMPTY_OPTIONS))
        setErrors((prev) => (prev.department === null ? prev : { ...prev, department: null }))
        setLoading((prev) => (prev.department === false ? prev : { ...prev, department: false }))
      })
      return
    }

    const controller = new AbortController()
    let isMounted = true

    const fetchDepartments = async () => {
      setLoading((prev) => ({ ...prev, department: true }))
      setErrors((prev) => ({ ...prev, department: null }))
      try {
        const plantList = plantsRef.current || []
        const matchedPlant = findMatchingHierarchyOption(
          currentFilters.plant,
          currentFilters.plant,
          plantList
        )
        const resolvedPlantId = matchedPlant ? matchedPlant.id : currentFilters.plant

        let res
        let fromScopedEndpoint = false
        try {
          res = await PlantApi.getDepartmentsByPlant(resolvedPlantId, {
            signal: controller.signal,
          })
          fromScopedEndpoint = true
        } catch {
          if (controller.signal.aborted) return
          // Fallback to all departments filtered strictly by Plant if plant-specific endpoint fails
          res = await DepartmentApi.getDepartments({
            signal: controller.signal,
          })
          fromScopedEndpoint = false
        }

        if (!isMounted) return
        const normalized = normalizeHierarchyOptions(res?.data ?? res, [
          'departmentName',
          'name',
          'department_name',
        ])
        const scoped = filterDepartmentsForPlant(
          normalized,
          resolvedPlantId,
          plantList,
          { fromScopedEndpoint }
        )
        setDepartments(scoped)
      } catch (err) {
        if (
          !isMounted ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return
        }
        console.error('Failed to load departments in Filters:', err)
        setErrors((prev) => ({
          ...prev,
          department: 'Failed to load departments',
        }))
        setDepartments([])
      } finally {
        if (isMounted) {
          setLoading((prev) => ({ ...prev, department: false }))
        }
      }
    }

    fetchDepartments()
    return () => {
      isMounted = false
      controller.abort()
    }
  }, [currentFilters.plant, hasCustomDeptOptions])

  /* ===================== 3. FETCH SUB-DEPARTMENTS (STRICTLY DEPENDENT ON DEPARTMENT) ===================== */
  useEffect(() => {
    if (hasCustomSubDeptOptions) {
      return
    }

    if (
      !hasHierarchySelection(currentFilters.plant) ||
      !hasHierarchySelection(currentFilters.department)
    ) {
      Promise.resolve().then(() => {
        setSubDepartments((prev) => (prev.length === 0 ? prev : EMPTY_OPTIONS))
        setErrors((prev) =>
          prev.subDepartment === null ? prev : { ...prev, subDepartment: null }
        )
        setLoading((prev) =>
          prev.subDepartment === false ? prev : { ...prev, subDepartment: false }
        )
      })
      return
    }

    const controller = new AbortController()
    let isMounted = true

    const fetchSubDepartments = async () => {
      setLoading((prev) => ({ ...prev, subDepartment: true }))
      setErrors((prev) => ({ ...prev, subDepartment: null }))
      try {
        const deptList = departmentsRef.current || EMPTY_OPTIONS
        const deptMatch = findMatchingHierarchyOption(
          currentFilters.department,
          currentFilters.departmentName,
          deptList
        )
        const resolvedDeptId = deptMatch
          ? deptMatch.id
          : currentFilters.department

        let res
        try {
          res = await SubDepartmentApi.getSubDepartmentsByDepartment(
            resolvedDeptId,
            { signal: controller.signal }
          )
        } catch (primaryErr) {
          if (
            controller.signal.aborted ||
            primaryErr?.name === 'CanceledError' ||
            primaryErr?.code === 'ERR_CANCELED'
          ) {
            return
          }
          res = await SubDepartmentApi.getSubDepartments(
            { departmentId: resolvedDeptId },
            { signal: controller.signal }
          )
        }

        if (!isMounted) return
        const normalized = normalizeHierarchyOptions(res?.data ?? res, [
          'subDepartmentName',
          'name',
          'sub_department_name',
        ])
        const scoped = filterSubDepartmentsForDepartment(
          normalized,
          resolvedDeptId,
          deptList,
          { fromScopedEndpoint: true }
        )
        setSubDepartments(scoped)
      } catch (err) {
        if (
          !isMounted ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return
        }
        console.error('Failed to load sub-departments in Filters:', err)
        setErrors((prev) => ({
          ...prev,
          subDepartment: 'Failed to load sub-departments',
        }))
        setSubDepartments([])
      } finally {
        if (isMounted) {
          setLoading((prev) => ({ ...prev, subDepartment: false }))
        }
      }
    }

    fetchSubDepartments()
    return () => {
      isMounted = false
      controller.abort()
    }
  }, [
    currentFilters.plant,
    currentFilters.department,
    currentFilters.departmentName,
    resolvedDeptMatchId,
    hasCustomSubDeptOptions,
  ])

  /* ===================== 4. FETCH LINES (STRICTLY DEPENDENT ON SUB-DEPARTMENT) ===================== */
  useEffect(() => {
    if (hasCustomLineOptions) {
      return
    }

    if (
      !hasHierarchySelection(currentFilters.department) ||
      !hasHierarchySelection(currentFilters.subDepartment)
    ) {
      Promise.resolve().then(() => {
        setLines((prev) => (prev.length === 0 ? prev : EMPTY_OPTIONS))
        setErrors((prev) => (prev.line === null ? prev : { ...prev, line: null }))
        setLoading((prev) => (prev.line === false ? prev : { ...prev, line: false }))
      })
      return
    }

    const controller = new AbortController()
    let isMounted = true

    const fetchLines = async () => {
      setLoading((prev) => ({ ...prev, line: true }))
      setErrors((prev) => ({ ...prev, line: null }))
      try {
        const subDeptList = subDepartmentsRef.current || EMPTY_OPTIONS
        const subDeptMatch = findMatchingHierarchyOption(
          currentFilters.subDepartment,
          currentFilters.subDepartmentName,
          subDeptList
        )
        const resolvedSubDeptId = subDeptMatch
          ? subDeptMatch.id
          : currentFilters.subDepartment

        let normalized = []
        try {
          const res = await LinesApi.getLinesBySubDepartment(resolvedSubDeptId, {
            signal: controller.signal,
          })
          if (!isMounted) return
          normalized = normalizeHierarchyOptions(res?.data ?? res, [
            'lineName',
            'name',
            'line_name',
          ])
        } catch (primaryErr) {
          if (
            !isMounted ||
            controller.signal.aborted ||
            primaryErr?.name === 'CanceledError' ||
            primaryErr?.code === 'ERR_CANCELED'
          ) {
            return
          }
        }

        if (normalized.length === 0 && isMounted && !controller.signal.aborted) {
          const altRes = await SubDepartmentApi.getLinesBySubDepartment(
            resolvedSubDeptId,
            { signal: controller.signal }
          )
          if (!isMounted) return
          normalized = normalizeHierarchyOptions(altRes?.data ?? altRes, [
            'lineName',
            'name',
            'line_name',
          ])
        }
        const scoped = filterLinesForSubDepartment(
          normalized,
          resolvedSubDeptId,
          subDeptList,
          { fromScopedEndpoint: true }
        )
        setLines(scoped)
      } catch (err) {
        if (
          !isMounted ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return
        }
        console.error('Failed to load lines in Filters:', err)
        setErrors((prev) => ({ ...prev, line: 'Failed to load lines' }))
        setLines([])
      } finally {
        if (isMounted) {
          setLoading((prev) => ({ ...prev, line: false }))
        }
      }
    }

    fetchLines()
    return () => {
      isMounted = false
      controller.abort()
    }
  }, [
    currentFilters.department,
    currentFilters.subDepartment,
    currentFilters.subDepartmentName,
    resolvedSubDeptMatchId,
    hasCustomLineOptions,
  ])

  /* ===================== 5. FETCH MACHINES (STRICTLY DEPENDENT ON LINE) ===================== */
  useEffect(() => {
    if (hasCustomMachineOptions) {
      return
    }

    if (
      !hasHierarchySelection(currentFilters.department) ||
      !hasHierarchySelection(currentFilters.subDepartment) ||
      !hasHierarchySelection(currentFilters.line)
    ) {
      Promise.resolve().then(() => {
        setMachines((prev) => (prev.length === 0 ? prev : EMPTY_OPTIONS))
        setErrors((prev) => (prev.machine === null ? prev : { ...prev, machine: null }))
        setLoading((prev) => (prev.machine === false ? prev : { ...prev, machine: false }))
      })
      return
    }

    const controller = new AbortController()
    let isMounted = true

    const fetchMachines = async () => {
      setLoading((prev) => ({ ...prev, machine: true }))
      setErrors((prev) => ({ ...prev, machine: null }))
      try {
        const lineList = linesRef.current || EMPTY_OPTIONS
        const lineMatch = findMatchingHierarchyOption(
          currentFilters.line,
          currentFilters.lineName,
          lineList
        )
        const resolvedLineId = lineMatch ? lineMatch.id : currentFilters.line

        let normalized = []
        try {
          const res = await MachinesApi.getMachinesByLine(resolvedLineId, {
            signal: controller.signal,
          })
          if (!isMounted) return
          normalized = normalizeHierarchyOptions(res?.data ?? res, [
            'machineName',
            'name',
            'machine_name',
          ])
        } catch (primaryErr) {
          if (
            !isMounted ||
            controller.signal.aborted ||
            primaryErr?.name === 'CanceledError' ||
            primaryErr?.code === 'ERR_CANCELED'
          ) {
            return
          }
        }

        if (normalized.length === 0 && isMounted && !controller.signal.aborted) {
          const altRes = await LinesApi.getMachinesByLine(resolvedLineId, {
            signal: controller.signal,
          })
          if (!isMounted) return
          normalized = normalizeHierarchyOptions(altRes?.data ?? altRes, [
            'machineName',
            'name',
            'machine_name',
          ])
        }
        const scoped = filterMachinesForLine(
          normalized,
          resolvedLineId,
          lineList,
          { fromScopedEndpoint: true }
        )
        setMachines(scoped)
      } catch (err) {
        if (
          !isMounted ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return
        }
        console.error('Failed to load machines in Filters:', err)
        setErrors((prev) => ({ ...prev, machine: 'Failed to load machines' }))
        setMachines([])
      } finally {
        if (isMounted) {
          setLoading((prev) => ({ ...prev, machine: false }))
        }
      }
    }

    fetchMachines()
    return () => {
      isMounted = false
      controller.abort()
    }
  }, [
    currentFilters.department,
    currentFilters.subDepartment,
    currentFilters.line,
    currentFilters.lineName,
    resolvedLineMatchId,
    hasCustomMachineOptions,
  ])

  /* ===================== CASCADING CHANGE HANDLER ===================== */
  const handleFieldChange = (key, value) => {
    // Resolve human-readable label for client-side table filters alongside option ID
    let labelFields = {}
    if (key === 'plant') {
      const match = findMatchingHierarchyOption(
        value,
        value,
        effectivePlantOptions
      )
      labelFields = { plantName: value ? match?.name || '' : '' }
    } else if (key === 'department') {
      const match = findMatchingHierarchyOption(
        value,
        value,
        effectiveDepartmentOptions
      )
      labelFields = { departmentName: value ? match?.name || '' : '' }
    } else if (key === 'subDepartment') {
      const match = findMatchingHierarchyOption(
        value,
        value,
        effectiveSubDepartmentOptions
      )
      labelFields = { subDepartmentName: value ? match?.name || '' : '' }
    } else if (key === 'line') {
      const match = findMatchingHierarchyOption(value, value, effectiveLineOptions)
      labelFields = { lineName: value ? match?.name || '' : '' }
    } else if (key === 'machine') {
      const match = findMatchingHierarchyOption(
        value,
        value,
        effectiveMachineOptions
      )
      labelFields = { machineName: value ? match?.name || '' : '' }
    }

    // Determine child fields to reset upon changing or clearing a parent filter
    let clearedFields = {}
    if (key === 'plant') {
      clearedFields = {
        department: '',
        departmentName: '',
        subDepartment: '',
        subDepartmentName: '',
        line: '',
        lineName: '',
        machine: '',
        machineName: '',
      }
    } else if (key === 'department') {
      clearedFields = {
        subDepartment: '',
        subDepartmentName: '',
        line: '',
        lineName: '',
        machine: '',
        machineName: '',
      }
    } else if (key === 'subDepartment') {
      clearedFields = {
        line: '',
        lineName: '',
        machine: '',
        machineName: '',
      }
    } else if (key === 'line') {
      clearedFields = {
        machine: '',
        machineName: '',
      }
    }

    const updatedFilters = {
      ...currentFilters,
      [key]: value,
      ...labelFields,
      ...clearedFields,
    }

    // 1. Dashboard callback: onFilterChange(key, value)
    if (onFilterChange) {
      onFilterChange(key, value)
      Object.entries(labelFields).forEach(([labelKey, labelVal]) => {
        onFilterChange(labelKey, labelVal)
      })
      Object.entries(clearedFields).forEach(([clearedKey, clearedVal]) => {
        onFilterChange(clearedKey, clearedVal)
      })
    }

    // 2. LMS callback: onChange(updatedValuesObject)
    if (onChange) {
      onChange(updatedFilters)
    }

    // 3. Update internal state if not controlled by Dashboard filters
    if (!propFilters) {
      setInternalFilters(updatedFilters)
    }
  }

  /* ===================== SEPARATE FROM / TO DATE HANDLERS ===================== */
  const handleDateInputChange = (changedField, rawValue) => {
    const reconciled = reconcileDateRangeSelection(
      changedField,
      rawValue,
      startDate,
      endDate
    )

    if (onFilterChange) {
      onFilterChange('fromDate', reconciled.fromDate)
      onFilterChange('toDate', reconciled.toDate)
      onFilterChange('startDate', reconciled.startDate)
      onFilterChange('endDate', reconciled.endDate)
      onFilterChange('date', reconciled.date)
    }

    const updated = {
      ...currentFilters,
      ...reconciled,
    }

    if (onChange) {
      onChange(updated)
    }

    if (!propFilters) {
      setInternalFilters(updated)
    }
  }

  /* ===================== UNIFIED RESET HANDLER ===================== */
  const handleReset = () => {
    if (onResetFilters) {
      onResetFilters()
    }

    if (onChange) {
      onChange(DEFAULT_FILTERS)
    }

    setInternalFilters(DEFAULT_FILTERS)
    setDepartments([])
    setSubDepartments([])
    setLines([])
    setMachines([])
  }

  // Render dropdown options (supports strings, { id, name }, or { label, value })
  const renderOptions = (options) => {
    if (!Array.isArray(options) || options.length === 0) return null

    return options.map((opt, idx) => {
      const val =
        typeof opt === 'string'
          ? opt
          : opt?.id ?? opt?.value ?? opt?.name ?? ''
      const label =
        typeof opt === 'string'
          ? opt
          : opt?.name ?? opt?.label ?? opt?.id ?? ''
      return (
        <option key={opt?.id ?? idx} value={val}>
          {label}
        </option>
      )
    })
  }

  // Strict sequential dependency disabled states:
  // Department disabled until Plant selected; Sub-dept disabled until Department selected;
  // Line disabled until Sub-dept selected; Machine disabled until Line selected
  const isDepartmentDisabled = !hasPlantSelected
  const isSubDeptDisabled = !hasDepartmentSelected
  const isLineDisabled = !hasSubDepartmentSelected
  const isMachineDisabled = !hasLineSelected

  return (
    <div className="bg-white rounded-lg border border-slate-200/90 shadow-xs p-3 sm:p-3.5 mb-4 select-none">
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100">
        <div className="flex items-center space-x-2 text-slate-700">
          <Filter className="w-3.5 h-3.5 text-sky-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Filters
          </span>
        </div>
        <button
          onClick={handleReset}
          type="button"
          className="flex items-center space-x-1 text-[11px] text-slate-500 hover:text-sky-600 font-medium transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
        {/* 1. Plant */}
        <div className="min-w-0">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            <span>Plant</span>
            {loading.plant && (
              <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
            )}
          </label>
          <select
            value={getActiveSelectValue(
              currentFilters.plant,
              effectivePlantOptions
            )}
            onChange={(e) => handleFieldChange('plant', e.target.value)}
            disabled={loading.plant}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {loading.plant
                ? 'Loading Plants...'
                : errors.plant
                  ? 'Failed to load plants'
                  : 'All Plants'}
            </option>
            {renderOptions(effectivePlantOptions)}
          </select>
        </div>

        {/* 2. Department (strictly dependent on Plant) */}
        <div className="min-w-0">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            <span>Department</span>
            {loading.department && (
              <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
            )}
          </label>
          <select
            value={
              hasPlantSelected
                ? getActiveSelectValue(
                    currentFilters.department,
                    effectiveDepartmentOptions
                  )
                : ''
            }
            onChange={(e) => handleFieldChange('department', e.target.value)}
            disabled={isDepartmentDisabled || loading.department}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {!hasPlantSelected
                ? 'Select Plant first'
                : loading.department
                  ? 'Loading Departments...'
                  : errors.department
                    ? 'Failed to load departments'
                    : 'All Departments'}
            </option>
            {renderOptions(effectiveDepartmentOptions)}
          </select>
        </div>

        {/* 3. Sub-department (strictly dependent on Department) */}
        <div className="min-w-0">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            <span>Sub-department</span>
            {loading.subDepartment && (
              <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
            )}
          </label>
          <select
            value={
              hasDepartmentSelected
                ? getActiveSelectValue(
                    currentFilters.subDepartment,
                    effectiveSubDepartmentOptions
                  )
                : ''
            }
            onChange={(e) => handleFieldChange('subDepartment', e.target.value)}
            disabled={isSubDeptDisabled}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {!hasDepartmentSelected
                ? 'Select Department first'
                : loading.subDepartment
                  ? 'Loading Sub-depts...'
                  : errors.subDepartment
                    ? 'Failed to load sub-depts'
                    : 'All Sub-depts'}
            </option>
            {renderOptions(effectiveSubDepartmentOptions)}
          </select>
        </div>

        {/* 4. Line (strictly dependent on Sub-department) */}
        <div className="min-w-0">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            <span>Line</span>
            {loading.line && (
              <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
            )}
          </label>
          <select
            value={
              hasSubDepartmentSelected
                ? getActiveSelectValue(
                    currentFilters.line,
                    effectiveLineOptions
                  )
                : ''
            }
            onChange={(e) => handleFieldChange('line', e.target.value)}
            disabled={isLineDisabled}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {!hasSubDepartmentSelected
                ? 'Select Sub-dept first'
                : loading.line
                  ? 'Loading Lines...'
                  : errors.line
                    ? 'Failed to load lines'
                    : 'All Lines'}
            </option>
            {renderOptions(effectiveLineOptions)}
          </select>
        </div>

        {/* 5. Machine (strictly dependent on Line) */}
        <div className="min-w-0">
          <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            <span>Machine</span>
            {loading.machine && (
              <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
            )}
          </label>
          <select
            value={
              hasLineSelected
                ? getActiveSelectValue(
                    currentFilters.machine,
                    effectiveMachineOptions
                  )
                : ''
            }
            onChange={(e) => handleFieldChange('machine', e.target.value)}
            disabled={isMachineDisabled}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {!hasLineSelected
                ? 'Select Line first'
                : loading.machine
                  ? 'Loading Machines...'
                  : errors.machine
                    ? 'Failed to load machines'
                    : 'All Machines'}
            </option>
            {renderOptions(effectiveMachineOptions)}
          </select>
        </div>

        {/* 6. Shift */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate">
            Shift
          </label>
          <select
            value={currentFilters.shift || ''}
            onChange={(e) => handleFieldChange('shift', e.target.value)}
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1.5 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0"
          >
            <option value="">All Shifts</option>
            {renderOptions(effectiveShiftOptions)}
          </select>
        </div>

        {/* 7. From Date */}
        <div className="min-w-0">
          <label
            htmlFor={`${filterIdPrefix}-from-date`}
            className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate"
          >
            <span>From Date</span>
            {startDate && (
              <button
                type="button"
                onClick={() => handleDateInputChange('from', '')}
                className="text-[10px] font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                title="Clear From Date"
              >
                Clear
              </button>
            )}
          </label>
          <input
            id={`${filterIdPrefix}-from-date`}
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => handleDateInputChange('from', e.target.value)}
            aria-label="From Date"
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0"
          />
        </div>

        {/* 8. To Date */}
        <div className="min-w-0">
          <label
            htmlFor={`${filterIdPrefix}-to-date`}
            className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1 tracking-tight truncate"
          >
            <span>To Date</span>
            {endDate && (
              <button
                type="button"
                onClick={() => handleDateInputChange('to', '')}
                className="text-[10px] font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                title="Clear To Date"
              >
                Clear
              </button>
            )}
          </label>
          <input
            id={`${filterIdPrefix}-to-date`}
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => handleDateInputChange('to', e.target.value)}
            aria-label="To Date"
            className="w-full text-xs bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md py-1 px-2 text-slate-700 focus:bg-white focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 transition-all cursor-pointer h-[32px] min-w-0"
          />
        </div>
      </div>
    </div>
  )
}

export default React.memo(Filters)

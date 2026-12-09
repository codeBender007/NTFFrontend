import { useState, useCallback } from 'react'

const STORAGE_KEY = 'ntf_cms_graph_data_v1'

export const DEFAULT_MONTHS_BY_FY = {
  '2025-26': [
    'Apr-25',
    'May-25',
    'Jun-25',
    'Jul-25',
    'Aug-25',
    'Sep-25',
    'Oct-25',
    'Nov-25',
    'Dec-25',
    'Jan-26',
    'Feb-26',
  ],
  '2024-25': [
    'Apr-24',
    'May-24',
    'Jun-24',
    'Jul-24',
    'Aug-24',
    'Sep-24',
    'Oct-24',
    'Nov-24',
    'Dec-24',
    'Jan-25',
    'Feb-25',
  ],
  '2023-24': [
    'Apr-23',
    'May-23',
    'Jun-23',
    'Jul-23',
    'Aug-23',
    'Sep-23',
    'Oct-23',
    'Nov-23',
    'Dec-23',
    'Jan-24',
    'Feb-24',
  ],
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Converts a chart month label (e.g. "Apr-25") to HTML month input value ("2025-04").
 */
export function chartMonthToInputValue(chartMonth) {
  if (!chartMonth || typeof chartMonth !== 'string') return '2025-04'
  const [mon, yr] = chartMonth.split('-')
  const monthIdx = SHORT_MONTHS.indexOf(mon)
  if (monthIdx === -1 || !yr) return '2025-04'
  const fullYear = yr.length === 2 ? `20${yr}` : yr
  const monthNum = String(monthIdx + 1).padStart(2, '0')
  return `${fullYear}-${monthNum}`
}

/**
 * Converts HTML month input value ("2025-04") to chart month label ("Apr-25").
 */
export function inputValueToChartMonth(inputVal) {
  if (!inputVal || !/^\d{4}-\d{2}$/.test(inputVal)) return null
  const [yearStr, monthStr] = inputVal.split('-')
  const monthIdx = Number(monthStr) - 1
  if (monthIdx < 0 || monthIdx > 11) return null
  return `${SHORT_MONTHS[monthIdx]}-${yearStr.slice(-2)}`
}

/**
 * Sort comparator for chart month labels ("Apr-25", "Jan-26", etc.).
 */
function compareChartMonths(a, b) {
  return chartMonthToInputValue(a).localeCompare(chartMonthToInputValue(b))
}

function buildEmptySeries(months) {
  return months.map((month) => ({ month, target: 0, actual: null }))
}

export const INITIAL_CMS_DATA = {
  'man-inhouse': {
    '2025-26': [
      { month: 'Apr-25', target: 0, actual: null },
      { month: 'May-25', target: 0, actual: null },
      { month: 'Jun-25', target: 0, actual: null },
      { month: 'Jul-25', target: 0, actual: null },
      { month: 'Aug-25', target: 0, actual: null },
      { month: 'Sep-25', target: 0, actual: null },
      { month: 'Oct-25', target: 0, actual: null },
      { month: 'Nov-25', target: 0, actual: null },
      { month: 'Dec-25', target: 5, actual: 4 },
      { month: 'Jan-26', target: 5, actual: 3 },
      { month: 'Feb-26', target: 5, actual: 2 },
    ],
  },
  'man-complaints': {
    '2025-26': buildEmptySeries(DEFAULT_MONTHS_BY_FY['2025-26']),
  },
  'total-inhouse': {
    '2025-26': [
      { month: 'Apr-25', target: 0, actual: null },
      { month: 'May-25', target: 0, actual: null },
      { month: 'Jun-25', target: 0, actual: null },
      { month: 'Jul-25', target: 0, actual: null },
      { month: 'Aug-25', target: 0, actual: null },
      { month: 'Sep-25', target: 0, actual: null },
      { month: 'Oct-25', target: 0, actual: null },
      { month: 'Nov-25', target: 0, actual: null },
      { month: 'Dec-25', target: 15, actual: 12 },
      { month: 'Jan-26', target: 15, actual: 10 },
      { month: 'Feb-26', target: 15, actual: 8 },
    ],
  },
  'total-complaints': {
    '2025-26': buildEmptySeries(DEFAULT_MONTHS_BY_FY['2025-26']),
  },
}

function readStoredStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeStoredStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Ignore storage quota errors
  }
}

function getInitialSeries(graphId, financialYear) {
  const stored = readStoredStore()
  if (stored?.[graphId]?.[financialYear]) {
    return stored[graphId][financialYear]
  }
  if (INITIAL_CMS_DATA[graphId]?.[financialYear]) {
    return INITIAL_CMS_DATA[graphId][financialYear]
  }
  const months = DEFAULT_MONTHS_BY_FY[financialYear] || DEFAULT_MONTHS_BY_FY['2025-26']
  return buildEmptySeries(months)
}

/**
 * Persisted state hook for a single CMS graph, isolated by graphId and financialYear.
 */
export function useCmsGraphData(graphId, financialYear) {
  const [seriesByFy, setSeriesByFy] = useState(() => ({
    [financialYear]: getInitialSeries(graphId, financialYear),
  }))

  const data = seriesByFy[financialYear] || getInitialSeries(graphId, financialYear)

  const updateMonthEntry = useCallback(
    ({ month, target, actual }) => {
      setSeriesByFy((prev) => {
        const currentList = prev[financialYear] || getInitialSeries(graphId, financialYear)
        const exists = currentList.some((item) => item.month === month)
        const nextList = exists
          ? currentList.map((item) =>
              item.month === month ? { ...item, target, actual } : item
            )
          : [...currentList, { month, target, actual }].sort((a, b) =>
              compareChartMonths(a.month, b.month)
            )

        const store = readStoredStore()
        writeStoredStore({
          ...store,
          [graphId]: {
            ...(store[graphId] || {}),
            [financialYear]: nextList,
          },
        })

        return {
          ...prev,
          [financialYear]: nextList,
        }
      })
    },
    [graphId, financialYear]
  )

  return { data, updateMonthEntry }
}

import React, { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { chartMonthToInputValue, inputValueToChartMonth } from '../utils/cmsStorage.js'

function getInitialValues(initialMonth, currentData) {
  const defaultChartMonth = initialMonth || currentData[0]?.month || 'Apr-25'
  const existing = currentData.find((d) => d.month === defaultChartMonth)
  return {
    monthInput: chartMonthToInputValue(defaultChartMonth),
    targetVal:
      existing && existing.target !== null && existing.target !== undefined
        ? String(existing.target)
        : '0',
    actualVal:
      existing && existing.actual !== null && existing.actual !== undefined
        ? String(existing.actual)
        : '',
  }
}

function ModalContent({ onClose, chartTitle, initialMonth, currentData, onSave }) {
  const initial = getInitialValues(initialMonth, currentData)
  const [monthInput, setMonthInput] = useState(initial.monthInput)
  const [actualVal, setActualVal] = useState(initial.actualVal)
  const [targetVal, setTargetVal] = useState(initial.targetVal)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleMonthChange = (nextInputVal) => {
    setMonthInput(nextInputVal)
    setErrorMsg('')
    const chartMonth = inputValueToChartMonth(nextInputVal)
    if (chartMonth) {
      const existing = currentData.find((d) => d.month === chartMonth)
      setTargetVal(
        existing && existing.target !== null && existing.target !== undefined
          ? String(existing.target)
          : '0'
      )
      setActualVal(
        existing && existing.actual !== null && existing.actual !== undefined
          ? String(existing.actual)
          : ''
      )
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const chartMonth = inputValueToChartMonth(monthInput)
    if (!chartMonth) {
      setErrorMsg('Please select a valid Month & Year.')
      return
    }

    const trimmedActual = actualVal.trim()
    let parsedActual = null
    if (trimmedActual !== '') {
      const num = Number(trimmedActual)
      if (!Number.isFinite(num) || num < 0) {
        setErrorMsg('Actual Defects Value must be a non-negative number.')
        return
      }
      parsedActual = num
    }

    const trimmedTarget = targetVal.trim()
    let parsedTarget = 0
    if (trimmedTarget !== '') {
      const num = Number(trimmedTarget)
      if (!Number.isFinite(num) || num < 0) {
        setErrorMsg('Target for this Month must be a non-negative number.')
        return
      }
      parsedTarget = num
    }

    onSave({
      month: chartMonth,
      target: parsedTarget,
      actual: parsedActual,
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4 animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-modal-title"
    >
      <div
        className="w-full max-w-[440px] bg-white rounded-[20px] shadow-2xl border border-slate-200/80 p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h3
              id="cms-modal-title"
              className="text-xl font-bold text-slate-900 tracking-tight leading-snug"
            >
              Update Month &amp; Target
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">{chartTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 -mr-1.5 -mt-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Month & Year */}
          <div>
            <label
              htmlFor={`cms-month-${chartTitle}`}
              className="block text-sm font-semibold text-slate-600 mb-1.5"
            >
              Month &amp; Year
            </label>
            <input
              id={`cms-month-${chartTitle}`}
              type="month"
              value={monthInput}
              onChange={(e) => handleMonthChange(e.target.value)}
              required
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/20 transition-all cursor-pointer"
            />
          </div>

          {/* 2. Actual Defects Value */}
          <div>
            <label
              htmlFor={`cms-actual-${chartTitle}`}
              className="block text-sm font-semibold text-slate-600 mb-1.5"
            >
              Actual Defects Value
            </label>
            <input
              id={`cms-actual-${chartTitle}`}
              type="number"
              step="any"
              min="0"
              value={actualVal}
              onChange={(e) => {
                setActualVal(e.target.value)
                setErrorMsg('')
              }}
              placeholder="e.g. 1.28 (leave blank if not yet recorded)"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/20 transition-all"
            />
          </div>

          {/* 3. Target for this Month */}
          <div>
            <label
              htmlFor={`cms-target-${chartTitle}`}
              className="block text-sm font-semibold text-slate-600 mb-1.5"
            >
              Target for this Month
            </label>
            <input
              id={`cms-target-${chartTitle}`}
              type="number"
              step="any"
              min="0"
              value={targetVal}
              onChange={(e) => {
                setTargetVal(e.target.value)
                setErrorMsg('')
              }}
              placeholder="0"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/20 transition-all"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm font-medium rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function AddMonthDataModal({
  isOpen,
  onClose,
  chartTitle,
  initialMonth,
  currentData = [],
  onSave,
}) {
  if (!isOpen) return null

  return (
    <ModalContent
      onClose={onClose}
      chartTitle={chartTitle}
      initialMonth={initialMonth}
      currentData={currentData}
      onSave={onSave}
    />
  )
}

import React from 'react'
import { getStatusBadgeClass } from '../utils/attendanceUtils.js'

const AttendanceTableRow = React.memo(function AttendanceTableRow({ row, rowNumber }) {
  return (
    <tr className="bg-[#ffffff] hover:bg-[#f0f9ff] transition-colors group">
      <td
        style={{ width: 52, minWidth: 52, maxWidth: 52 }}
        className="sticky left-0 z-20 box-border overflow-hidden bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2 text-center font-medium text-slate-500 border-b border-r border-slate-200 whitespace-nowrap"
      >
        {rowNumber}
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
      <td className="relative z-0 bg-[#ffffff] group-hover:bg-[#f0f9ff] py-2 px-2.5 text-slate-600 text-[11px] font-medium border-b border-r-2 border-slate-200 whitespace-nowrap">
        {row.designation}
      </td>

      {row.attendance.map((att, dIdx) => (
        <React.Fragment key={`att-${row.id}-${dIdx}`}>
          <td className="relative z-0 py-1 px-1 text-center border-b border-r border-slate-100 bg-[#f8fafc] group-hover:bg-[#f0f9ff]">
            <span
              className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1 text-[10px] rounded border transition-colors ${getStatusBadgeClass(
                att.a
              )}`}
            >
              {att.a}
            </span>
          </td>
          <td className="relative z-0 py-1 px-1 text-center border-b border-r border-slate-200 bg-[#f1f5f9] group-hover:bg-[#e0f2fe]">
            <span
              className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1 text-[10px] rounded border transition-colors ${getStatusBadgeClass(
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
  )
})

export function AttendanceTableSkeleton({
  rows = 8,
  dateColumnsCount = 7,
  postColumnsCount = 11,
}) {
  return Array.from({ length: rows }).map((_, rIdx) => (
    <tr key={`skeleton-${rIdx}`} className="bg-white animate-pulse">
      <td className="sticky left-0 z-20 bg-white py-2.5 px-2 border-b border-r border-slate-200">
        <div className="h-3.5 w-5 mx-auto rounded bg-slate-200" />
      </td>
      <td className="sticky left-[52px] z-20 bg-white py-2.5 px-2.5 border-b border-r border-slate-200">
        <div className="h-3.5 w-14 rounded bg-slate-200" />
      </td>
      <td className="sticky left-[136px] z-20 bg-white py-2.5 px-2.5 border-b border-r border-slate-200">
        <div className="h-3.5 w-16 rounded bg-slate-200" />
      </td>
      <td className="sticky left-[232px] z-20 bg-white py-2.5 px-3 border-b border-r-2 border-slate-200">
        <div className="h-3.5 w-28 rounded bg-slate-200" />
      </td>
      <td className="py-2.5 px-2.5 border-b border-r border-slate-100">
        <div className="h-4 w-20 rounded bg-slate-200" />
      </td>
      <td className="py-2.5 px-2.5 border-b border-r-2 border-slate-200">
        <div className="h-3.5 w-20 rounded bg-slate-200" />
      </td>
      {Array.from({ length: dateColumnsCount * 2 }).map((__, cIdx) => (
        <td key={`sk-cell-${rIdx}-${cIdx}`} className="py-1.5 px-1 border-b border-r border-slate-100 text-center">
          <div className="h-5 w-6 mx-auto rounded bg-slate-100" />
        </td>
      ))}
      {Array.from({ length: postColumnsCount }).map((__, pIdx) => (
        <td key={`sk-post-${rIdx}-${pIdx}`} className="py-2.5 px-2 border-b border-r border-slate-100 text-center">
          <div className="h-3.5 w-7 mx-auto rounded bg-slate-200" />
        </td>
      ))}
    </tr>
  ))
}

export default AttendanceTableRow

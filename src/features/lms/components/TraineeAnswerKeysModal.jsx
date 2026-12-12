import React, { useState } from "react";
import { X, KeyRound, RotateCcw, Check } from "lucide-react";
import { getDefaultDayPaper } from "../utils/defaultDayPapers.js";
import {
  getAnswerKeysMap,
  saveDayAnswerKey,
  resetDayAnswerKey,
} from "../utils/traineeAnswerKeyStorage.js";

function AnswerKeysModalBody({ onClose, onSaved }) {
  const [activeDay, setActiveDay] = useState(1);
  const [keysByDay, setKeysByDay] = useState(() => getAnswerKeysMap());

  const dayKey = `day${activeDay}`;
  const dayType = activeDay === 3 ? "DAY_3" : activeDay === 2 ? "DAY_2" : "DAY_1";
  const paper = getDefaultDayPaper(dayType);
  const currentDayKeyMap = keysByDay[dayKey] || {};

  const gradableQuestions = (paper.sections || []).flatMap((sec) =>
    (sec.questions || [])
      .filter((q) => Array.isArray(q.options) && q.options.length > 0)
      .map((q) => ({ ...q, sectionName: sec.name }))
  );

  const handleSelectOption = (questionNumber, optionLabel) => {
    setKeysByDay((prev) => ({
      ...prev,
      [dayKey]: {
        ...(prev[dayKey] || {}),
        [questionNumber]: optionLabel,
      },
    }));
  };

  const handleSave = () => {
    saveDayAnswerKey(activeDay, currentDayKeyMap);
    onSaved?.(`Day ${activeDay} answer key saved.`);
    onClose();
  };

  const handleReset = () => {
    const updated = resetDayAnswerKey(activeDay);
    setKeysByDay(updated);
    onSaved?.(`Day ${activeDay} answer key reset to default.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#0b295c] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-sky-300 shrink-0" />
            <div>
              <h3 className="text-base font-bold tracking-tight">
                Official Answer Keys (Day 1 – Day 2)
              </h3>
              <p className="text-xs text-blue-100/80">
                Used for automatic evaluation (80% minimum passing threshold)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Day Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            {[1, 2].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setActiveDay(d)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeDay === d
                    ? "bg-[#0b295c] text-white shadow-2xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                Day {d} Key
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Day {activeDay}</span>
          </button>
        </div>

        {/* Questions & Answer Key List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {gradableQuestions.map((q) => {
            const qNum = q.number;
            const selectedLabel = String(
              currentDayKeyMap[qNum] ?? currentDayKeyMap[String(qNum)] ?? ""
            ).toUpperCase();

            return (
              <div
                key={`${dayKey}-q-${qNum}`}
                className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-400">
                    Q{qNum} • {q.sectionName}
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-slate-800 mt-0.5">
                    {q.question}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {q.options.map((opt) => {
                    const label = String(opt.label).toUpperCase();
                    const isSelected = selectedLabel === label;
                    return (
                      <button
                        key={label}
                        type="button"
                        title={opt.value}
                        onClick={() => handleSelectOption(qNum, label)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          isSelected
                            ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                            : "bg-white border-slate-200 text-slate-600 hover:border-[#0047AB] hover:text-[#0047AB]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-600 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b295c] hover:bg-[#123977] text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Day {activeDay} Key</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TraineeAnswerKeysModal({ isOpen, onClose, onSaved }) {
  if (!isOpen) return null;
  return <AnswerKeysModalBody onClose={onClose} onSaved={onSaved} />;
}

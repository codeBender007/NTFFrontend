import React, { useState, useCallback } from "react";
import { FileText, Pencil, CheckCircle2, Clock } from "lucide-react";
import QuestionPaperPage from "@/features/lms/components/QuestionPaperPage.jsx";
import LivePaperPreviewModal from "../components/LivePaperPreviewModal.jsx";
import {
  getDojoDayPapersList,
  saveDojoDayPaper,
} from "../utils/dojoDayPapersStorage.js";

export default function DojoQuestionPapersPage() {
  const [papers, setPapers] = useState(() => getDojoDayPapersList());
  const [editingPaper, setEditingPaper] = useState(null);
  const [previewPaper, setPreviewPaper] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

  const showToast = useCallback((message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage("");
    }, 4500);
  }, []);

  const handleSaveEditedPaper = async ({ meta, sections, level }) => {
    if (!editingPaper) return null;
    const saved = saveDojoDayPaper(editingPaper.dayNumber, {
      meta,
      sections,
      level,
    });
    const refreshed = getDojoDayPapersList();
    setPapers(refreshed);
    const updatedRow = refreshed.find(
      (p) => p.dayNumber === editingPaper.dayNumber
    );
    if (updatedRow) {
      setEditingPaper(updatedRow);
    }
    showToast(
      `${editingPaper.dayLabel} question paper & answer keys saved and synced to Trainee Portal.`
    );
    return saved;
  };

  if (editingPaper) {
    return (
      <div className="w-full space-y-4">
        {toastMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        <QuestionPaperPage
          key={`dojo-edit-${editingPaper.dayKey}`}
          level={editingPaper.level || "L0"}
          initialPaper={editingPaper}
          bannerTitle={`Edit ${editingPaper.dayLabel} Question Paper`}
          onSaveCustom={handleSaveEditedPaper}
          onPreview={(livePaper) => setPreviewPaper(livePaper)}
          onBack={() => {
            setEditingPaper(null);
            setPreviewPaper(null);
            setPapers(getDojoDayPapersList());
          }}
        />

        <LivePaperPreviewModal
          isOpen={Boolean(previewPaper)}
          onClose={() => setPreviewPaper(null)}
          paper={previewPaper}
          dayLabel={editingPaper.dayLabel}
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="bg-[#0b295c] text-white rounded-xl px-5 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white">
            Edit Question Papers
          </h2>
          <p className="text-xs text-sky-100/85 mt-0.5">
            Manage Day 1 and Day 2 question papers and answer keys synced with the Trainee Portal
          </p>
        </div>
      </div>

      {toastMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Saved Question Papers Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0047AB] border border-blue-100 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Saved Question Papers
              </h3>
              <p className="text-xs text-slate-500">
                Edit questions, options, or answer keys for each training day
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-5 py-3">Training Day</th>
                <th className="px-5 py-3">Paper Title</th>
                <th className="px-5 py-3">Total Questions</th>
                <th className="px-5 py-3">Allotted Time</th>
                <th className="px-5 py-3">Last Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {papers.map((paper) => (
                <tr
                  key={paper.dayKey}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#0047AB] border border-blue-200/70">
                      {paper.dayLabel}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    {paper.title}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700 font-medium">
                    {paper.totalQuestions} Questions ({paper.totalMarks} Marks)
                  </td>
                  <td className="px-5 py-3.5 text-slate-700 font-semibold whitespace-nowrap">
                    {paper.allottedTime || paper.duration || 30} Mins
                  </td>
                  <td className="px-5 py-3.5 text-slate-500 text-xs whitespace-nowrap">
                    {paper.updatedAt ? (
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                        <Clock className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{new Date(paper.updatedAt).toLocaleString()}</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">Standard Template</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditingPaper(paper)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0b295c] hover:bg-[#123977] text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Question Paper</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

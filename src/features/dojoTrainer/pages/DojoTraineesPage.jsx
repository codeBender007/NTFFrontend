import React, { useState, useCallback } from "react";
import { CheckCircle2 } from "lucide-react";
import { getUser } from "@/features/auth/utils/authStorage.js";
import DojoTraineesPanel from "../components/DojoTraineesPanel.jsx";

export default function DojoTraineesPage() {
  const user = getUser();
  const trainerName = String(
    user?.empName || user?.emp_name || user?.name || user?.username || "Dojo Trainer"
  );

  const [toastMessage, setToastMessage] = useState("");

  const showToast = useCallback((message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage("");
    }, 4500);
  }, []);

  return (
    <div className="w-full space-y-4">
      {toastMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <DojoTraineesPanel
        trainerName={trainerName}
        onUnlockComplete={({ summaryText }) => {
          if (summaryText) showToast(summaryText);
        }}
      />
    </div>
  );
}

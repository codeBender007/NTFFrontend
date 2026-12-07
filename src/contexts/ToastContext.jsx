import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { ToastContext } from "./toastStore";

const TOAST_STYLES = {
  success: {
    container: "bg-[#0b295c] text-white border-emerald-400/50",
    iconWrap: "text-emerald-400",
    Icon: CheckCircle2,
  },
  error: {
    container: "bg-rose-700 text-white border-rose-400/60",
    iconWrap: "text-rose-100",
    Icon: AlertCircle,
  },
  info: {
    container: "bg-slate-900 text-white border-sky-400/40",
    iconWrap: "text-sky-300",
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const timersMap = timersRef.current;
    return () => {
      timersMap.forEach((timer) => clearTimeout(timer));
      timersMap.clear();
    };
  }, []);

  const showToast = useCallback(
    (message, typeOrOptions = "success", durationArg = 3500) => {
      if (!message) return null;

      let type = "success";
      let duration = durationArg;
      if (typeof typeOrOptions === "string") {
        type = typeOrOptions;
      } else if (typeOrOptions && typeof typeOrOptions === "object") {
        type = typeOrOptions.type || "success";
        duration = typeOrOptions.duration ?? 3500;
      }

      const normalizedType = TOAST_STYLES[type] ? type : "info";
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => [
        ...prev.slice(-3),
        { id, message: String(message), type: normalizedType },
      ]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  const showSuccess = useCallback(
    (message, duration) => showToast(message, "success", duration),
    [showToast]
  );

  const showError = useCallback(
    (message, duration = 4500) => showToast(message, "error", duration),
    [showToast]
  );

  const showInfo = useCallback(
    (message, duration) => showToast(message, "info", duration),
    [showToast]
  );

  const contextValue = useMemo(
    () => ({ showToast, showSuccess, showError, showInfo, dismissToast }),
    [showToast, showSuccess, showError, showInfo, dismissToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[1200] flex max-w-[calc(100vw-2rem)] flex-col gap-2 sm:bottom-6 sm:right-6"
        >
          {toasts.map((item) => {
            const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
            const IconComponent = style.Icon;

            return (
              <div
                key={item.id}
                role="status"
                className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-md transition-all ${style.container}`}
              >
                <IconComponent
                  size={16}
                  className={`shrink-0 ${style.iconWrap}`}
                />
                <span className="leading-snug">{item.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  className="ml-1 rounded p-0.5 opacity-75 transition hover:bg-white/15 hover:opacity-100 cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

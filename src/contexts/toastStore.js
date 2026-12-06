import { createContext } from "react";

export const ToastContext = createContext({
  showToast: () => {},
  showSuccess: () => {},
  showError: () => {},
  showInfo: () => {},
  dismissToast: () => {},
});

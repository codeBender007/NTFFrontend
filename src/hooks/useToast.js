import { useContext } from "react";
import { ToastContext } from "@/contexts/toastStore";

export function useToast() {
  return useContext(ToastContext);
}

export default useToast;

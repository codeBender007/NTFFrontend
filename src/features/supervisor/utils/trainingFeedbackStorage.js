import {
  SUPERVISOR_SYNC_EVENT,
  doEmployeesMatch,
} from "./supervisorSyncStorage.js";

export const TRAINING_FEEDBACK_STORAGE_KEY = "ntf_training_feedback_sheets_v1";

const normPay = (val) =>
  String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const normText = (val) =>
  String(val ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const buildRecordId = (emp = {}) => {
  const pay = normPay(emp.payCode ?? emp.paycode ?? emp.pay_code);
  if (pay) return `fb_pay_${pay}`;
  const name = normText(emp.empName ?? emp.emp_name ?? emp.name ?? emp.username);
  if (name) return `fb_name_${name.replace(/\s+/g, "_")}`;
  const idVal = emp.id ?? emp.userId ?? emp.user_id;
  return idVal != null ? `fb_id_${String(idVal).trim()}` : `fb_${Date.now()}`;
};

export const getStoredTrainingFeedbackRecords = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TRAINING_FEEDBACK_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeTrainingFeedbackRecords = (list, detail = {}) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      TRAINING_FEEDBACK_STORAGE_KEY,
      JSON.stringify(Array.isArray(list) ? list : [])
    );
    window.dispatchEvent(new CustomEvent(SUPERVISOR_SYNC_EVENT, { detail }));
  } catch (err) {
    console.warn("[trainingFeedbackStorage] Failed to persist feedback sheets:", err);
  }
};

export const getFeedbackRecordForEmployee = (employee, records = null) => {
  if (!employee || typeof employee !== "object") return null;
  const list = Array.isArray(records) ? records : getStoredTrainingFeedbackRecords();
  return list.find((rec) => doEmployeesMatch(employee, rec)) || null;
};

export const sendTrainingFeedbackToEmployees = (
  employees = [],
  supervisorName = "Supervisor",
  trainingMeta = {}
) => {
  if (!Array.isArray(employees) || employees.length === 0) return [];
  const existing = getStoredTrainingFeedbackRecords();
  const next = [...existing];
  const now = new Date().toISOString();

  employees.forEach((emp) => {
    if (!emp || typeof emp !== "object") return;
    const empName = String(
      emp.empName ?? emp.emp_name ?? emp.name ?? emp.username ?? ""
    ).trim();
    const payCode = String(emp.payCode ?? emp.paycode ?? emp.pay_code ?? "").trim();
    const department = String(
      emp.department ?? emp.departmentName ?? emp.department_name ?? ""
    ).trim();
    const designation = String(emp.designation ?? "").trim();
    const email = String(emp.email ?? "").trim();
    const unit = String(emp.unit ?? emp.plant ?? emp.plantName ?? "").trim();

    const prefillDetails = {
      participant: empName,
      unit,
      department,
      designation,
      staffId: payCode,
      email,
      trainingTitle: String(trainingMeta.trainingTitle || "").trim(),
      trainingDate: String(trainingMeta.trainingDate || "").trim(),
      faculty: String(trainingMeta.faculty || supervisorName || "").trim(),
      duration: String(trainingMeta.duration || "").trim(),
    };

    const idx = next.findIndex((rec) => doEmployeesMatch(emp, rec));
    if (idx >= 0) {
      if (next[idx].status === "Submitted") {
        return;
      }
      next[idx] = {
        ...next[idx],
        userId: emp.id ?? next[idx].userId ?? null,
        payCode: payCode || next[idx].payCode || "",
        empName: empName || next[idx].empName || "",
        department: department || next[idx].department || "",
        designation: designation || next[idx].designation || "",
        email: email || next[idx].email || "",
        unit: unit || next[idx].unit || "",
        status: "Sent",
        sentAt: now,
        sentBy: String(supervisorName || "Supervisor"),
        prefillDetails,
      };
    } else {
      next.push({
        id: buildRecordId(emp),
        userId: emp.id ?? emp.userId ?? null,
        payCode,
        empName,
        department,
        designation,
        email,
        unit,
        status: "Sent",
        sentAt: now,
        sentBy: String(supervisorName || "Supervisor"),
        submittedAt: null,
        prefillDetails,
        details: null,
        answers: null,
      });
    }
  });

  writeTrainingFeedbackRecords(next, { type: "training_feedback_sent" });
  return next;
};

export const submitEmployeeTrainingFeedback = (employee, { details, answers }) => {
  if (!employee || typeof employee !== "object") {
    return { ok: false, error: "Employee session not found." };
  }
  const existing = getStoredTrainingFeedbackRecords();
  const idx = existing.findIndex((rec) => doEmployeesMatch(employee, rec));
  if (idx < 0) {
    return { ok: false, error: "No assigned Training Feedback Sheet found." };
  }
  if (existing[idx].status === "Submitted") {
    return { ok: false, error: "This Training Feedback Sheet has already been submitted." };
  }

  const next = [...existing];
  next[idx] = {
    ...next[idx],
    status: "Submitted",
    submittedAt: new Date().toISOString(),
    details: { ...(details || {}) },
    answers: Array.isArray(answers) ? [...answers] : [],
  };

  writeTrainingFeedbackRecords(next, { type: "training_feedback_submitted" });
  return { ok: true, record: next[idx] };
};

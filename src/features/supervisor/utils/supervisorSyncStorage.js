export const SUPERVISOR_ASSIGNMENTS_STORAGE_KEY =
  "ntf_supervisor_paper_assignments_v1";
export const SUPERVISOR_SUBMISSIONS_STORAGE_KEY =
  "ntf_supervisor_paper_submissions_v1";
export const SUPERVISOR_SYNC_EVENT = "ntf:supervisor-sync-updated";

const normText = (val) =>
  String(val ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const normPay = (val) =>
  String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export const getEmployeeMatchTokens = (user = {}) => {
  if (!user || typeof user !== "object") return [];
  const tokens = [];
  const idVal = user.id ?? user.userId ?? user.user_id ?? user.operator_id;
  if (idVal !== null && idVal !== undefined && String(idVal).trim() !== "") {
    tokens.push(`id:${String(idVal).trim().toLowerCase()}`);
  }
  const payVal = normPay(user.payCode ?? user.paycode ?? user.pay_code);
  if (payVal) {
    tokens.push(`pay:${payVal}`);
  }
  const nameVal = normText(user.empName ?? user.emp_name ?? user.name ?? user.username);
  if (nameVal) {
    tokens.push(`name:${nameVal}`);
  }
  return tokens;
};

export const doEmployeesMatch = (a, b) => {
  const tokensA = getEmployeeMatchTokens(a);
  const tokensB = new Set(getEmployeeMatchTokens(b));
  return tokensA.some((t) => tokensB.has(t));
};

const readJsonArray = (key) => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeJsonArray = (key, list, detail = {}) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(Array.isArray(list) ? list : []));
    window.dispatchEvent(new CustomEvent(SUPERVISOR_SYNC_EVENT, { detail }));
  } catch (err) {
    console.warn(`[supervisorSyncStorage] Failed to persist ${key}:`, err);
  }
};

export const getStoredSupervisorAssignments = () =>
  readJsonArray(SUPERVISOR_ASSIGNMENTS_STORAGE_KEY);

export const saveSupervisorPaperAssignments = (
  paper,
  targetEmployees = [],
  supervisorName = "Supervisor"
) => {
  if (!paper?.id || !Array.isArray(targetEmployees) || targetEmployees.length === 0) {
    return [];
  }
  const paperIdStr = String(paper.id);
  const nowIso = new Date().toISOString();
  const existing = getStoredSupervisorAssignments();
  const next = [...existing];

  targetEmployees.forEach((emp) => {
    const empTokens = getEmployeeMatchTokens(emp);
    if (empTokens.length === 0) return;

    const record = {
      id: `sup_assign_${paperIdStr}_${emp.payCode || emp.id || Date.now()}`,
      paperId: paper.id,
      question_paper_id: paper.id,
      title: paper.title || "Assigned Question Paper",
      description: paper.description || "",
      dayType: paper.dayType || paper.raw?.day_type || "L0",
      totalQuestions: paper.totalQuestions || 0,
      totalMarks: paper.totalMarks || 0,
      duration: paper.duration || paper.meta?.duration || 60,
      operator_id: emp.id ?? null,
      employeeId: emp.id ?? null,
      payCode: emp.payCode || "",
      empName: emp.empName || emp.name || "",
      department: emp.department || "",
      designation: emp.designation || "",
      assignedBy: supervisorName,
      assignedAt: nowIso,
      status: "Assigned",
      is_active: true,
    };

    const idx = next.findIndex(
      (item) =>
        String(item.paperId) === paperIdStr && doEmployeesMatch(item, emp)
    );
    if (idx >= 0) {
      next[idx] = { ...next[idx], ...record, is_active: true };
    } else {
      next.unshift(record);
    }
  });

  writeJsonArray(SUPERVISOR_ASSIGNMENTS_STORAGE_KEY, next, {
    type: "assigned",
    paperId: paper.id,
  });
  return next;
};

export const removeSupervisorPaperAssignment = (paperId, employee) => {
  if (paperId == null || !employee) return;
  const paperIdStr = String(paperId);
  const existing = getStoredSupervisorAssignments();
  const next = existing.filter(
    (item) =>
      !(String(item.paperId) === paperIdStr && doEmployeesMatch(item, employee))
  );
  writeJsonArray(SUPERVISOR_ASSIGNMENTS_STORAGE_KEY, next, {
    type: "unassigned",
    paperId,
  });
};

export const getLocalAssignmentsForPaper = (paperId) => {
  if (paperId == null) return [];
  const paperIdStr = String(paperId);
  return getStoredSupervisorAssignments().filter(
    (item) => String(item.paperId) === paperIdStr && item.is_active !== false
  );
};

export const getLocalAssignedPapersForEmployee = (user) => {
  if (!user) return [];
  return getStoredSupervisorAssignments().filter(
    (item) =>
      item.is_active !== false &&
      String(item.status || "").toLowerCase() !== "submitted" &&
      String(item.status || "").toLowerCase() !== "evaluated" &&
      doEmployeesMatch(item, user)
  );
};

export const markLocalAssignmentSubmitted = (
  paperId,
  user,
  submission = null
) => {
  if (paperId == null || !user) return;
  const paperIdStr = String(paperId);
  const nowIso = new Date().toISOString();

  const existing = getStoredSupervisorAssignments();
  const next = existing.map((item) => {
    if (String(item.paperId) === paperIdStr && doEmployeesMatch(item, user)) {
      return {
        ...item,
        status: submission?.status || "Submitted",
        submittedAt: nowIso,
      };
    }
    return item;
  });
  writeJsonArray(SUPERVISOR_ASSIGNMENTS_STORAGE_KEY, next, {
    type: "submitted",
    paperId,
  });

  if (submission) {
    const subs = readJsonArray(SUPERVISOR_SUBMISSIONS_STORAGE_KEY);
    const subRecord = {
      ...submission,
      paperId,
      questionPaperId: submission.questionPaperId ?? paperId,
      employeeId: user.id ?? null,
      payCode: user.payCode || "",
      empName: user.empName || user.name || "",
      submittedAt: submission.submittedAt || nowIso,
    };
    const subIdx = subs.findIndex(
      (s) =>
        String(s.questionPaperId ?? s.paperId) === paperIdStr &&
        doEmployeesMatch(s, user)
    );
    if (subIdx >= 0) {
      subs[subIdx] = { ...subs[subIdx], ...subRecord };
    } else {
      subs.unshift(subRecord);
    }
    writeJsonArray(SUPERVISOR_SUBMISSIONS_STORAGE_KEY, subs, {
      type: "submission-saved",
      paperId,
    });
  }
};

export const saveLocalSubmissionEvaluation = (submission, evaluation = {}) => {
  if (!submission) return;
  const subs = readJsonArray(SUPERVISOR_SUBMISSIONS_STORAGE_KEY);
  const paperIdStr = String(submission.questionPaperId ?? submission.paperId ?? "");
  const updatedRecord = {
    ...submission,
    ...evaluation,
    status: evaluation.status || "GRADED",
    evaluatedAt: new Date().toISOString(),
  };

  const idx = subs.findIndex(
    (s) =>
      (submission.id != null && String(s.id) === String(submission.id)) ||
      (paperIdStr &&
        String(s.questionPaperId ?? s.paperId) === paperIdStr &&
        doEmployeesMatch(s, submission))
  );
  if (idx >= 0) {
    subs[idx] = { ...subs[idx], ...updatedRecord };
  } else {
    subs.unshift(updatedRecord);
  }
  writeJsonArray(SUPERVISOR_SUBMISSIONS_STORAGE_KEY, subs, {
    type: "evaluated",
    submissionId: submission.id,
  });

  if (paperIdStr) {
    const assignments = getStoredSupervisorAssignments();
    const nextAssignments = assignments.map((item) => {
      if (
        String(item.paperId) === paperIdStr &&
        doEmployeesMatch(item, submission)
      ) {
        return { ...item, status: "Evaluated" };
      }
      return item;
    });
    writeJsonArray(SUPERVISOR_ASSIGNMENTS_STORAGE_KEY, nextAssignments, {
      type: "evaluated",
      paperId: paperIdStr,
    });
  }
};

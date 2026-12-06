import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Clock,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import Filters from "../../../components/Filters.jsx";
import {
  EMPTY_USER_FORM,
  USER_FORM_FIELDS,
  USER_COLUMNS,
  USER_DATE_KEYS,
  toDateInputValue,
  isUserInactive,
  getUserDisplayStatus,
  applyRoleDesignationOverrides,
  saveRoleDesignationOverride,
  saveUserLocalOverride,
  buildUsersExportRows,
  formatExportFilename,
} from "../utils/userUtils.js";
import { createId, formatDate } from "../utils/operatorUtils.js";
import {
  TRAINING_DAY_OPTIONS,
  TRAINING_STATUS_OPTIONS,
  computeTraineeProgress,
  filterTrainees,
  getTraineeRecordKey,
  mergeBackendUsersWithTrainees,
  removeStoredTraineeRecord,
  upsertStoredTraineeRecord,
} from "../utils/traineeUtils.js";
import DepartmentApi from "../services/DepartmentApi.js";
import SubDepartmentApi from "../services/SubDepartmentApi.js";
import LinesApi from "../services/LinesApi.js";
import MachinesApi from "../services/MachinesApi.js";
import PlantApi from "../services/PlantApi.js";
import UserApi from "../services/UserApi.js";
import { isAuthenticated, clearSession } from "../../auth/utils/authStorage.js";
import {
  hasHierarchySelection,
  findMatchingHierarchyOption,
  mergeUniqueHierarchyOptions,
  reconcileUserHierarchyState,
} from "@/utils/hierarchyCascade.js";
import { useCascadingHierarchy } from "@/hooks/useCascadingHierarchy.js";
import { useToast } from "@/hooks/useToast.js";
import {
  parseExcelFile,
  exportRowsToExcel,
  inferToastType,
} from "@/utils/excelUtils.js";

const ITEMS_PER_PAGE = 10;
const MAX_USERS_PAGE = 5000;

const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-70";

const getApiErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  const errors = data?.errors || data?.detail;

  if (Array.isArray(errors) && errors.length) {
    const messages = errors
      .map((item) => {
        const field = Array.isArray(item?.loc) ? item.loc.slice(1).join(".") : "";
        return field ? `${field}: ${item?.msg}` : item?.msg;
      })
      .filter(Boolean);
    if (messages.length) return messages.join("; ");
  }

  if (typeof data?.detail === "string" && data.detail.trim()) return data.detail;
  return data?.message || fallback;
};

const asNullable = (value) => {
  const text = typeof value === "string" ? value.trim() : value;
  return text === "" || text === undefined ? null : text;
};

const mapUserFromApi = (user) => {
  if (!user || typeof user !== "object") return {};
  const isInactive = isUserInactive(user);
  const status = getUserDisplayStatus(user);
  const deptObj =
    user.department && typeof user.department === "object" ? user.department : null;
  const subDeptObj =
    user.subDepartment && typeof user.subDepartment === "object"
      ? user.subDepartment
      : null;
  const lineObj = user.line && typeof user.line === "object" ? user.line : null;
  const machObj =
    user.machine && typeof user.machine === "object" ? user.machine : null;

  return {
    id: user.id,
    plantId: user.plantId ?? user.plant_id ?? "",
    departmentId:
      user.departmentId ?? user.department_id ?? deptObj?.id ?? "",
    subDepartmentId:
      user.subDepartmentId ?? user.sub_department_id ?? subDeptObj?.id ?? "",
    lineId: user.lineId ?? user.line_id ?? lineObj?.id ?? "",
    machineId: user.machineId ?? user.machine_id ?? machObj?.id ?? "",
    active: !isInactive,
    is_active: !isInactive,
    status,

    sno: user.sno ?? "",
    payCode: user.payCode ?? user.paycode ?? user.pay_code ?? "",
    cardNo: user.cardNo ?? user.card_no ?? "",
    empName: user.empName ?? user.emp_name ?? user.name ?? "",
    name: user.name ?? user.empName ?? user.emp_name ?? "",
    fatherName: user.fatherName ?? user.father_name ?? "",
    dob: user.dob ?? "",
    joiningDate: user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
    dateOfJoining: user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
    leavingDate: user.leavingDate ?? user.leaving_date ?? "",
    companyName: user.companyName ?? user.company_name ?? "",
    department:
      user.departmentName ??
      user.department_name ??
      deptObj?.departmentName ??
      deptObj?.name ??
      (typeof user.department === "string" ? user.department : ""),
    subDepartment:
      user.subDepartmentName ??
      user.sub_department_name ??
      subDeptObj?.subDepartmentName ??
      subDeptObj?.name ??
      (typeof user.subDepartment === "string" ? user.subDepartment : ""),
    line:
      user.lineName ??
      user.line_name ??
      lineObj?.lineName ??
      lineObj?.name ??
      (typeof user.line === "string" ? user.line : ""),
    machine:
      user.machineName ??
      user.machine_name ??
      machObj?.machineName ??
      machObj?.name ??
      (typeof user.machine === "string" ? user.machine : ""),
    shift: user.shift ?? "",
    plant: user.plantId != null ? String(user.plantId) : (user.plant ?? ""),
    plantLocation: user.plantLocation ?? user.plant_location ?? "",
    grade: user.grade ?? "",
    designation: user.designation ?? "",
    category: user.category ?? "",
    gender: user.gender ?? "",
    bloodGroup: user.bloodGroup ?? user.blood_group ?? "",
    maritalStatus: user.maritalStatus ?? user.maritalState ?? user.marital_status ?? "",
    email: user.email ?? "",
    number: user.mobileNo ?? user.mobile_no ?? user.number ?? user.phone ?? "",
    isDojo:
      user.isDojo === "Yes" || user.isDojo === true || user.is_dojo === true
        ? "Yes"
        : "No",
    firstOfDate: user.firstOfDay ?? user.firstOfDate ?? user.first_of_day ?? "",
    skillLevel: user.skillLevel ?? user.skill_level ?? "",
    salary: user.salary != null ? String(user.salary) : "",
    isTrainee: user.isTrainee ?? user.is_trainee ?? false,
    trainingDay: user.trainingDay ?? user.training_day ?? undefined,
    trainingStatus: user.trainingStatus ?? user.training_status ?? undefined,
  };
};

const mapUsersFromApi = (data) => {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.users)
          ? data.users
          : [];
  return list.map(mapUserFromApi);
};

// Include SNo, Training Day, Status, and all existing USER_COLUMNS identically to Users.jsx
const TRAINEE_TABLE_COLUMNS = [
  { label: "SNo", key: "sno" },
  { label: "Training Day", key: "trainingDay" },
  { label: "Status", key: "trainingStatus" },
  ...USER_COLUMNS.filter((column) => column.key !== "sno" && column.key !== "status"),
];

const normalizeList = (data, nameKeys = ["name"]) => {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.items)
        ? data.items
        : [];

  return list
    .map((item) => {
      if (!item) return null;
      if (typeof item === "string") {
        const trimmed = item.trim();
        return trimmed ? { id: trimmed, name: trimmed, raw: item } : null;
      }
      let name = "";
      for (const key of nameKeys) {
        if (item[key]) {
          name = String(item[key]).trim();
          break;
        }
      }
      if (!name && item.id != null) name = `ID #${item.id}`;
      if (!name) return null;

      return {
        id: item.id ?? name,
        name,
        plantId: item.plantId ?? item.plant_id,
        departmentId: item.departmentId ?? item.department_id,
        subDepartmentId: item.subDepartmentId ?? item.sub_department_id,
        lineId: item.lineId ?? item.line_id,
        raw: item,
      };
    })
    .filter(Boolean);
};

const buildUserPayloadFromTrainee = (form, lookups = {}, isUpdate = false) => {
  const cleanEmpName = String(form.empName || form.name || "").trim();
  const cleanPayCode = String(form.payCode || "").trim();
  const cleanEmail = String(form.email || "").trim();
  const cleanJoiningDate = asNullable(form.joiningDate || form.dateOfJoining);
  const cleanNumber = asNullable(form.number);

  const payload = {
    payCode: cleanPayCode || null,
    cardNo: asNullable(form.cardNo),
    empName: cleanEmpName,
    fatherName: asNullable(form.fatherName),
    dob: asNullable(form.dob),
    dateOfJoining: cleanJoiningDate,
    leavingDate: asNullable(form.leavingDate),
    companyName: asNullable(form.companyName),
    departmentName: asNullable(form.department),
    subDepartmentName: asNullable(form.subDepartment),
    lineName: asNullable(form.line),
    machineName: asNullable(form.machine),
    shift: asNullable(form.shift),
    plantLocation: asNullable(form.plantLocation),
    grade: asNullable(form.grade),
    designation: asNullable(form.designation) || "Operator",
    category: asNullable(form.category),
    gender: asNullable(form.gender),
    bloodGroup: asNullable(form.bloodGroup),
    maritalStatus: asNullable(form.maritalStatus),
    mobileNo: cleanNumber,
    isDojo: form.isDojo === "Yes" || form.isDojo === true,
    firstOfDay: asNullable(form.firstOfDate),
    skillLevel: asNullable(form.skillLevel),
    salary:
      asNullable(form.salary) === null || Number.isNaN(Number(form.salary))
        ? null
        : Number(form.salary),
    active: true,
  };

  if (isUpdate) {
    payload.paycode = cleanPayCode || null;
    payload.name = cleanEmpName;
    payload.joiningDate = cleanJoiningDate;
    payload.department = asNullable(form.department);
    payload.subDepartment = asNullable(form.subDepartment);
    payload.line = asNullable(form.line);
    payload.machine = asNullable(form.machine);
    payload.maritalState = asNullable(form.maritalStatus);
    payload.number = cleanNumber;
    payload.is_dojo = payload.isDojo;
    payload.firstOfDate = asNullable(form.firstOfDate);
    payload.is_active = true;
  }

  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    payload.email = cleanEmail;
  }

  const matchedDept = lookups.departments?.find(
    (d) =>
      (form.departmentId != null &&
        form.departmentId !== "" &&
        String(d.id) === String(form.departmentId)) ||
      (form.department && d.name.toLowerCase() === String(form.department).trim().toLowerCase())
  );

  const deptIdRaw = form.departmentId ?? matchedDept?.id;
  if (deptIdRaw != null && deptIdRaw !== "" && Number.isFinite(Number(deptIdRaw))) {
    payload.departmentId = Number(deptIdRaw);
    if (isUpdate) payload.department_id = Number(deptIdRaw);
  }

  const plantIdRaw =
    form.plantId != null && form.plantId !== ""
      ? form.plantId
      : matchedDept?.plantId ?? form.plant;
  if (plantIdRaw != null && plantIdRaw !== "" && Number.isFinite(Number(plantIdRaw))) {
    payload.plantId = Number(plantIdRaw);
    if (isUpdate) payload.plant_id = Number(plantIdRaw);
  }

  const subDeptIdRaw =
    form.subDepartmentId ??
    lookups.subDepartments?.find((sd) => sd.name === form.subDepartment)?.id;
  if (subDeptIdRaw != null && subDeptIdRaw !== "" && Number.isFinite(Number(subDeptIdRaw))) {
    payload.subDepartmentId = Number(subDeptIdRaw);
    if (isUpdate) payload.sub_department_id = Number(subDeptIdRaw);
  }

  const lineIdRaw =
    form.lineId ?? lookups.lines?.find((l) => l.name === form.line)?.id;
  if (lineIdRaw != null && lineIdRaw !== "" && Number.isFinite(Number(lineIdRaw))) {
    payload.lineId = Number(lineIdRaw);
    if (isUpdate) payload.line_id = Number(lineIdRaw);
  }

  const machIdRaw =
    form.machineId ?? lookups.machines?.find((m) => m.name === form.machine)?.id;
  if (machIdRaw != null && machIdRaw !== "" && Number.isFinite(Number(machIdRaw))) {
    payload.machineId = Number(machIdRaw);
    if (isUpdate) payload.machine_id = Number(machIdRaw);
  }

  const password = asNullable(form.password);
  if (password !== null) {
    payload.password = password;
  }

  return payload;
};

// Exclude status from the Trainee add/edit form since Status is managed via Training Day & Training Status
const TRAINEE_MODAL_FIELDS = USER_FORM_FIELDS.filter((f) => f.key !== "status");

const TraineeEmployees = ({
  trainees: propTrainees,
  setTrainees: propSetTrainees,
}) => {
  const navigate = useNavigate();

  const [localTrainees, setLocalTrainees] = useState([]);
  const trainees = propTrainees ?? localTrainees;
  const setTrainees = propSetTrainees ?? setLocalTrainees;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Filters & Pagination
  const [filterValues, setFilterValues] = useState({});
  const [trainingDayFilter, setTrainingDayFilter] = useState("");
  const [trainingStatusFilter, setTrainingStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Add / Edit Trainee Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTrainee, setEditingTrainee] = useState(null);
  const [form, setForm] = useState(() => ({
    ...EMPTY_USER_FORM,
    trainingDay: "Day 1",
    trainingStatus: "In Progress",
  }));
  const [showPassword, setShowPassword] = useState(false);

  // Assign Department Modal (for Completed trainees)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignDeptName, setAssignDeptName] = useState("");
  const [assignSubDeptName, setAssignSubDeptName] = useState("");
  const [assignLineName, setAssignLineName] = useState("");
  const [assignMachineName, setAssignMachineName] = useState("");
  const [assignDesignation, setAssignDesignation] = useState("Operator");
  const [assignModalError, setAssignModalError] = useState("");
  const [assigningDept, setAssigningDept] = useState(false);

  // Delete Trainee Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Toast
  const { showToast: pushGlobalToast, showSuccess, showError } = useToast();
  const [downloading, setDownloading] = useState(false);
  const fileInputRef = useRef(null);

  // Lookups from LMS APIs
  const [departments, setDepartments] = useState([]);
  const [subDepartments, setSubDepartments] = useState([]);
  const [lines, setLines] = useState([]);
  const [machines, setMachines] = useState([]);
  const [plants, setPlants] = useState([]);
  const [loadingDropdowns, setLoadingDropdowns] = useState(true);
  const [departmentsError, setDepartmentsError] = useState("");

  const showToast = useCallback(
    (message, type) => {
      pushGlobalToast(message, type || inferToastType(message));
    },
    [pushGlobalToast]
  );

  const fetchDepartmentsList = useCallback(async () => {
    setDepartmentsError("");
    try {
      const res = await DepartmentApi.getDepartments();
      const normalized = normalizeList(res?.data, [
        "departmentName",
        "name",
        "department_name",
      ]);
      setDepartments(normalized);
      return normalized;
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to load departments.");
      setDepartmentsError(msg);
      return [];
    }
  }, []);

  // Load dropdown options on mount
  useEffect(() => {
    let cancelled = false;

    const loadLookups = async () => {
      try {
        const [deptRes, subDeptRes, lineRes, machRes, plantRes] =
          await Promise.allSettled([
            DepartmentApi.getDepartments(),
            SubDepartmentApi.getSubDepartments(),
            LinesApi.getLines(),
            MachinesApi.getMachines(),
            PlantApi.getPlants(),
          ]);

        if (cancelled) return;

        if (deptRes.status === "fulfilled") {
          setDepartments(
            normalizeList(deptRes.value?.data, [
              "departmentName",
              "name",
              "department_name",
            ])
          );
          setDepartmentsError("");
        } else {
          setDepartmentsError(
            getApiErrorMessage(deptRes.reason, "Failed to load departments")
          );
        }

        if (subDeptRes.status === "fulfilled") {
          setSubDepartments(
            normalizeList(subDeptRes.value?.data, [
              "subDepartmentName",
              "name",
              "sub_department_name",
            ])
          );
        }

        if (lineRes.status === "fulfilled") {
          setLines(
            normalizeList(lineRes.value?.data, ["lineName", "name", "line_name"])
          );
        }

        if (machRes.status === "fulfilled") {
          setMachines(
            normalizeList(machRes.value?.data, [
              "machineName",
              "name",
              "machine_name",
            ])
          );
        }

        if (plantRes.status === "fulfilled") {
          setPlants(
            normalizeList(plantRes.value?.data, [
              "plantLocation",
              "plantName",
              "name",
              "plant_name",
              "location",
            ])
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingDropdowns(false);
        }
      }
    };

    loadLookups();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch live backend users and merge with 3-day trainee state
  useEffect(() => {
    let cancelled = false;

    const loadTrainees = async () => {
      try {
        const response = await UserApi.getUsers({ limit: MAX_USERS_PAGE });
        if (cancelled) return;
        const apiUsers = applyRoleDesignationOverrides(
          mapUsersFromApi(response.data)
        );
        const mergedTrainees = mergeBackendUsersWithTrainees(apiUsers);
        setTrainees(mergedTrainees);
        setLoadError("");
      } catch (error) {
        if (cancelled) return;
        if (error?.response?.status === 401) {
          clearSession();
          setLoadError("Access Denied: You have to login first.");
          navigate("/");
          return;
        }
        console.error("Get trainee employees API error:", error);
        // Still show locally stored trainees if available while surfacing the error if empty
        const fallbackLocal = mergeBackendUsersWithTrainees([]);
        if (fallbackLocal.length > 0) {
          setTrainees(fallbackLocal);
          setLoadError("");
        } else {
          setLoadError(
            getApiErrorMessage(
              error,
              "Unable to load trainee employees. Please try again."
            )
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadTrainees();
    return () => {
      cancelled = true;
    };
  }, [reloadKey, setTrainees, navigate]);

  const triggerReload = () => {
    setLoading(true);
    setLoadError("");
    setReloadKey((prev) => prev + 1);
  };

  /* ===================== FILTERING & PAGINATION ===================== */

  const tableRows = useMemo(
    () =>
      filterTrainees(trainees, {
        search,
        trainingDayFilter,
        trainingStatusFilter,
        ...filterValues,
      }),
    [trainees, search, trainingDayFilter, trainingStatusFilter, filterValues]
  );

  const totalPages = Math.max(1, Math.ceil(tableRows.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const paginatedRows = tableRows.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }
    if (safeCurrentPage <= 4) {
      return [1, 2, 3, 4, 5, "...", totalPages];
    }
    if (safeCurrentPage >= totalPages - 3) {
      return [
        1,
        "...",
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }
    return [
      1,
      "...",
      safeCurrentPage - 1,
      safeCurrentPage,
      safeCurrentPage + 1,
      "...",
      totalPages,
    ];
  };

  /* ===================== EXCEL IMPORT FOR TRAINEES ===================== */

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || uploading) return;

    if (!isAuthenticated()) {
      showError("Access Denied: You have to login first.");
      navigate("/");
      return;
    }

    setUploading(true);
    try {
      const { rows } = await parseExcelFile(file, {
        allowedExtensions: [".xlsx", ".xls", ".csv"],
      });

      const todayStr = new Date().toISOString().slice(0, 10);
      let importedCount = 0;

      rows.forEach((rawRow, idx) => {
        const pick = (...keys) => {
          for (const k of keys) {
            if (rawRow[k] !== undefined && String(rawRow[k]).trim() !== "") {
              return String(rawRow[k]).trim();
            }
          }
          return "";
        };

        const empName = pick("Emp Name", "empName", "Employee Name", "Name", "name");
        const payCode = pick("Pay Code", "payCode", "PayCode", "paycode");
        if (!empName && !payCode) return;

        const joiningDate =
          toDateInputValue(
            pick("Joining Date", "joiningDate", "Date of Joining", "dateOfJoining")
          ) || todayStr;

        const record = {
          id: createId("trainee"),
          sno: trainees.length + idx + 1,
          payCode: payCode || `TR-${Date.now().toString().slice(-4)}-${idx + 1}`,
          cardNo: pick("Card No", "cardNo"),
          empName: empName || `Trainee ${idx + 1}`,
          name: empName || `Trainee ${idx + 1}`,
          fatherName: pick("Father Name", "fatherName"),
          dob: toDateInputValue(pick("DOB", "dob")),
          joiningDate,
          dateOfJoining: joiningDate,
          leavingDate: "",
          companyName: pick("Company Name", "companyName") || "NTF INDIA PVT LTD",
          department: "",
          departmentId: null,
          subDepartment: pick("SubDepartment", "subDepartment"),
          line: pick("Line", "line"),
          machine: pick("Machine", "machine"),
          shift: pick("Shift", "shift"),
          plant: pick("Plant", "plant"),
          plantLocation: pick("Plant Location", "plantLocation"),
          grade: pick("Grade", "grade"),
          designation: pick("Designation", "designation") || "Operator",
          category: pick("Category", "category") || "WORKER",
          gender: pick("Gender", "gender"),
          bloodGroup: pick("Blood Group", "bloodGroup"),
          maritalStatus: pick("Marital Status", "maritalStatus"),
          email: pick("Email", "email"),
          number: pick("Number", "number", "Mobile No", "mobileNo"),
          isDojo: pick("isDojo", "Is Dojo") || "Yes",
          firstOfDate: toDateInputValue(pick("FirstOfDate", "firstOfDate")),
          skillLevel: pick("skillLevel", "Skill Level") || "Level 0",
          salary: pick("Salary", "salary"),
          trainingDay: pick("Training Day", "trainingDay") || undefined,
          trainingStatus: pick("Training Status", "trainingStatus") || undefined,
          isDepartmentAssigned: false,
        };

        const progress = computeTraineeProgress(record);
        upsertStoredTraineeRecord({
          ...record,
          dayNumber: progress.dayNumber,
          trainingDay: progress.trainingDay,
          trainingStatus: progress.trainingStatus,
          isDepartmentAssigned: false,
        });
        importedCount += 1;
      });

      if (importedCount > 0) {
        triggerReload();
        showSuccess(
          `Excel uploaded successfully! Imported ${importedCount} trainee employee${
            importedCount === 1 ? "" : "s"
          }.`
        );
      } else {
        showError("No valid trainee rows found in the spreadsheet.");
      }
    } catch (err) {
      console.error("Trainee Excel import error:", err);
      showError(
        err?.message || "Failed to parse the Excel file. Please check the format."
      );
    } finally {
      setUploading(false);
      if (event?.target) event.target.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownloadExcel = async () => {
    if (downloading || uploading || loading) return;

    if (!tableRows || tableRows.length === 0) {
      showError("No trainee employees available to export.");
      return;
    }

    setDownloading(true);
    try {
      const baseRows = buildUsersExportRows(tableRows, USER_COLUMNS);
      const exportRows = tableRows.map((trainee, idx) => ({
        ...baseRows[idx],
        "Training Day": trainee.trainingDay || "",
        "Training Status": trainee.isDepartmentAssigned
          ? "Dept Assigned"
          : trainee.trainingStatus || "",
      }));

      const fileName = formatExportFilename("trainee_employees");
      const result = await exportRowsToExcel({
        rows: exportRows,
        sheetName: "Trainees",
        fileName,
      });

      showSuccess(
        `Excel downloaded successfully! Exported ${result.count} trainee${
          result.count === 1 ? "" : "s"
        } to ${result.fileName}.`
      );
    } catch (err) {
      console.error("Trainee Excel export error:", err);
      showError(err?.message || "Failed to export trainees to Excel.");
    } finally {
      setDownloading(false);
    }
  };

  /* ===================== ADD / EDIT TRAINEE MODAL ===================== */

  const setFormField = (key) => (event) => {
    setForm((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));
  };

  const openAddModal = () => {
    setEditingTrainee(null);
    const todayIso = new Date().toISOString().slice(0, 10);

    setForm({
      ...EMPTY_USER_FORM,
      sno: trainees.length + 1,
      empName: "",
      email: "",
      joiningDate: todayIso,
      isDojo: "Yes",
      designation: "Operator",
      skillLevel: "Level 0",
      department: "",
      departmentId: null,
      subDepartment: "",
      subDepartmentId: null,
      line: "",
      lineId: null,
      machine: "",
      machineId: null,
      plant: "",
      plantId: null,
      plantLocation: "",
      trainingDay: "Day 1",
      trainingStatus: "In Progress",
    });
    setShowPassword(false);
    setFormModalOpen(true);
  };

  const openEditModal = (trainee) => {
    if (!trainee || trainee.isDepartmentAssigned) return;

    setEditingTrainee(trainee);
    const reconciledHierarchy = reconcileUserHierarchyState(trainee, {
      departments,
      subDepartments,
      lines,
      machines,
    });

    setForm({
      ...EMPTY_USER_FORM,
      ...trainee,
      empName: trainee.empName || trainee.name || "",
      payCode: trainee.payCode || "",
      cardNo: trainee.cardNo || "",
      fatherName: trainee.fatherName || "",
      dob: toDateInputValue(trainee.dob || ""),
      joiningDate: toDateInputValue(trainee.joiningDate || trainee.dateOfJoining || ""),
      leavingDate: toDateInputValue(trainee.leavingDate || ""),
      companyName: trainee.companyName || "",
      department: reconciledHierarchy.department,
      departmentId: reconciledHierarchy.departmentId,
      subDepartment: reconciledHierarchy.subDepartment,
      subDepartmentId: reconciledHierarchy.subDepartmentId,
      line: reconciledHierarchy.line,
      lineId: reconciledHierarchy.lineId,
      machine: reconciledHierarchy.machine,
      machineId: reconciledHierarchy.machineId,
      shift: trainee.shift || "",
      plant: trainee.plant || (trainee.plantId != null ? String(trainee.plantId) : ""),
      plantId: trainee.plantId ?? null,
      plantLocation: trainee.plantLocation || "",
      grade: trainee.grade || "",
      designation: trainee.designation || "Operator",
      category: trainee.category || "",
      gender: trainee.gender || "",
      bloodGroup: trainee.bloodGroup || "",
      maritalStatus: trainee.maritalStatus || "",
      email: trainee.email || "",
      number: trainee.number || "",
      isDojo: trainee.isDojo === "No" ? "No" : "Yes",
      firstOfDate: toDateInputValue(trainee.firstOfDate || ""),
      skillLevel: trainee.skillLevel || "",
      salary: trainee.salary != null ? String(trainee.salary) : "",
      trainingDay: trainee.trainingDay || "Day 1",
      trainingStatus: trainee.trainingStatus || "In Progress",
      password: "",
    });
    setShowPassword(false);
    setFormModalOpen(true);
  };

  const handleSaveTrainee = async () => {
    if (saving) return;

    if (!isAuthenticated()) {
      showToast("Access Denied: You have to login first.");
      navigate("/");
      return;
    }

    const empName = String(form.empName || "").trim();
    const payCode = String(form.payCode || "").trim();
    const email = String(form.email || "").trim();

    if (!empName) {
      showToast("Please enter employee name.");
      return;
    }
    if (!editingTrainee && !payCode) {
      showToast("Please enter pay code.");
      return;
    }

    setSaving(true);
    try {
      const normalizedStatus =
        form.trainingStatus === "Completed" ? "Completed" : "In Progress";
      const normalizedDay =
        normalizedStatus === "Completed"
          ? "Day 3"
          : TRAINING_DAY_OPTIONS.includes(form.trainingDay)
            ? form.trainingDay
            : "Day 1";

      const baseRecord = {
        ...(editingTrainee || {}),
        ...form,
        id: editingTrainee?.id ?? createId("trainee"),
        backendUserId: editingTrainee?.backendUserId ?? null,
        empName,
        name: empName,
        payCode,
        email,
        joiningDate:
          form.joiningDate || new Date().toISOString().slice(0, 10),
        dateOfJoining:
          form.joiningDate || new Date().toISOString().slice(0, 10),
        trainingDay: normalizedDay,
        trainingStatus: normalizedStatus,
        isDepartmentAssigned: false,
      };

      const progress = computeTraineeProgress(baseRecord);
      const savedEntry = {
        ...baseRecord,
        dayNumber: progress.dayNumber,
        trainingDay: progress.trainingDay,
        trainingStatus: progress.trainingStatus,
        isDepartmentAssigned: false,
      };
      savedEntry.traineeKey = getTraineeRecordKey(savedEntry);

      // If this trainee already exists on the backend (/lms/users/), keep backend basic info in sync
      if (
        savedEntry.backendUserId != null &&
        Number.isFinite(Number(savedEntry.backendUserId))
      ) {
        try {
          const payload = buildUserPayloadFromTrainee(
            savedEntry,
            { departments, subDepartments, lines, machines, plants },
            true
          );
          await UserApi.updateUser(Number(savedEntry.backendUserId), payload);
        } catch (syncErr) {
          console.warn("Could not sync trainee edit to backend user:", syncErr?.message);
        }
      }

      upsertStoredTraineeRecord(savedEntry);

      setTrainees((prev) => {
        const exists = prev.some((t) => t.traineeKey === savedEntry.traineeKey);
        if (exists) {
          return prev.map((t) =>
            t.traineeKey === savedEntry.traineeKey ? savedEntry : t
          );
        }
        return [savedEntry, ...prev];
      });

      setFormModalOpen(false);
      showToast(
        editingTrainee
          ? "Trainee employee updated successfully."
          : "Trainee employee added to 3-day training."
      );
    } finally {
      setSaving(false);
    }
  };

  /* ===================== ASSIGN DEPARTMENT FLOW ===================== */

  const openAssignDeptModal = (trainee) => {
    if (
      !trainee ||
      trainee.isDepartmentAssigned ||
      trainee.trainingStatus !== "Completed"
    ) {
      return;
    }

    setAssignTarget(trainee);
    setAssignModalError("");

    const matchedDept = departments.find(
      (d) =>
        (trainee.departmentId != null &&
          trainee.departmentId !== "" &&
          String(d.id) === String(trainee.departmentId)) ||
        (trainee.department &&
          d.name.toLowerCase() === String(trainee.department).trim().toLowerCase())
    );

    const nextDeptId = matchedDept ? String(matchedDept.id) : "";
    const nextDeptName = matchedDept ? matchedDept.name : trainee.department || "";
    const hasInitialDept = hasHierarchySelection(nextDeptId || nextDeptName);
    const nextSubDept = hasInitialDept ? trainee.subDepartment || "" : "";
    const nextLine = hasHierarchySelection(nextSubDept) ? trainee.line || "" : "";
    const nextMachine = hasHierarchySelection(nextLine) ? trainee.machine || "" : "";

    setAssignDeptId(nextDeptId);
    setAssignDeptName(nextDeptName);
    setAssignSubDeptName(nextSubDept);
    setAssignLineName(nextLine);
    setAssignMachineName(nextMachine);
    setAssignDesignation(trainee.designation || "Operator");
    setAssignModalOpen(true);

    if (departments.length === 0) {
      fetchDepartmentsList();
    }
  };

  const handleConfirmAssignDepartment = async () => {
    if (!assignTarget || assigningDept || assignTarget.isDepartmentAssigned) {
      return;
    }

    const selectedDept = departments.find(
      (d) =>
        (assignDeptId && String(d.id) === String(assignDeptId)) ||
        (assignDeptName && d.name === assignDeptName)
    );
    const resolvedDeptName = (selectedDept?.name || assignDeptName || "").trim();
    const resolvedDeptId = selectedDept?.id ?? (assignDeptId || null);

    if (!resolvedDeptName) {
      setAssignModalError("Please select a department to assign.");
      return;
    }

    if (!isAuthenticated()) {
      clearSession();
      navigate("/");
      return;
    }

    setAssigningDept(true);
    setAssignModalError("");

    try {
      const lookups = {
        departments,
        subDepartments: mergeUniqueHierarchyOptions(
          assignSubDeptOptions,
          subDepartments
        ),
        lines: mergeUniqueHierarchyOptions(assignLineOptions, lines),
        machines: mergeUniqueHierarchyOptions(assignMachineOptions, machines),
        plants,
      };

      const matchedSubDept = findMatchingHierarchyOption(
        assignSubDeptName,
        assignSubDeptName,
        lookups.subDepartments
      );
      const matchedLine = findMatchingHierarchyOption(
        assignLineName,
        assignLineName,
        lookups.lines
      );
      const matchedMachine = findMatchingHierarchyOption(
        assignMachineName,
        assignMachineName,
        lookups.machines
      );

      const mergedTraineeForUsers = {
        ...assignTarget,
        empName: assignTarget.empName || assignTarget.name || "",
        payCode:
          assignTarget.payCode ||
          createId("EMP").slice(0, 12).toUpperCase(),
        department: resolvedDeptName,
        departmentId: resolvedDeptId,
        subDepartment: assignSubDeptName || "",
        subDepartmentId: matchedSubDept?.id ?? null,
        line: assignLineName || "",
        lineId: matchedLine?.id ?? null,
        machine: assignMachineName || "",
        machineId: matchedMachine?.id ?? null,
        plantId:
          assignTarget.plantId ||
          selectedDept?.plantId ||
          null,
        designation: (assignDesignation || assignTarget.designation || "Operator").trim(),
        status: "Active",
        active: true,
        is_active: true,
      };

      let backendId =
        assignTarget.backendUserId != null &&
        Number.isFinite(Number(assignTarget.backendUserId))
          ? Number(assignTarget.backendUserId)
          : assignTarget.id != null &&
              !String(assignTarget.id).startsWith("trainee_") &&
              Number.isFinite(Number(assignTarget.id))
            ? Number(assignTarget.id)
            : null;

      let apiUser = null;

      if (backendId !== null) {
        try {
          const updatePayload = buildUserPayloadFromTrainee(
            mergedTraineeForUsers,
            lookups,
            true
          );
          const res = await UserApi.updateUser(backendId, updatePayload);
          if (res?.data) {
            apiUser = mapUserFromApi(res.data);
          }
        } catch (updateErr) {
          if (updateErr?.response?.status === 404) {
            backendId = null;
          } else {
            throw updateErr;
          }
        }
      }

      if (backendId === null) {
        try {
          const createPayload = buildUserPayloadFromTrainee(
            mergedTraineeForUsers,
            lookups,
            false
          );
          const res = await UserApi.createUser(createPayload);
          if (res?.data) {
            apiUser = mapUserFromApi(res.data);
            backendId = apiUser.id ?? null;
          }
        } catch (createErr) {
          // If payCode already exists in /lms/users/, locate that record and update its department
          const status = createErr?.response?.status;
          if (status === 400 || status === 409 || status === 422) {
            const listRes = await UserApi.getUsers({ limit: MAX_USERS_PAGE });
            const existingList = mapUsersFromApi(listRes?.data);
            const targetPay = String(mergedTraineeForUsers.payCode)
              .trim()
              .toLowerCase();
            const matchedExisting = existingList.find(
              (u) =>
                targetPay &&
                String(u.payCode || "").trim().toLowerCase() === targetPay
            );
            if (matchedExisting?.id != null) {
              backendId = Number(matchedExisting.id);
              const updatePayload = buildUserPayloadFromTrainee(
                { ...matchedExisting, ...mergedTraineeForUsers, id: backendId },
                lookups,
                true
              );
              const res = await UserApi.updateUser(backendId, updatePayload);
              if (res?.data) {
                apiUser = mapUserFromApi(res.data);
              }
            } else {
              throw createErr;
            }
          } else {
            throw createErr;
          }
        }
      }

      const finalUserRow = {
        ...mergedTraineeForUsers,
        ...(apiUser || {}),
        id: backendId ?? apiUser?.id ?? assignTarget.id,
        backendUserId: backendId ?? apiUser?.id ?? null,
        department: resolvedDeptName,
        departmentId: resolvedDeptId,
        subDepartment:
          assignSubDeptName ||
          apiUser?.subDepartment ||
          assignTarget.subDepartment ||
          "",
        line: assignLineName || apiUser?.line || assignTarget.line || "",
        designation: (
          assignDesignation ||
          apiUser?.designation ||
          assignTarget.designation ||
          "Operator"
        ).trim(),
        status: "Active",
        active: true,
        is_active: true,
      };

      // Sync with main LMS Users local overrides & cross-page listeners
      saveUserLocalOverride(finalUserRow);
      if (finalUserRow.designation) {
        saveRoleDesignationOverride(finalUserRow, finalUserRow.designation, null);
      }
      window.dispatchEvent(
        new CustomEvent("ntf:user-updated", {
          detail: finalUserRow,
        })
      );

      // Mark this trainee as disabled & assigned in Trainee Employee state + persistent storage
      const disabledTraineeRecord = {
        ...finalUserRow,
        dayNumber: 3,
        trainingDay: "Day 3",
        trainingStatus: "Completed",
        isDepartmentAssigned: true,
        assignedAt: new Date().toISOString(),
      };
      disabledTraineeRecord.traineeKey = getTraineeRecordKey(disabledTraineeRecord);

      upsertStoredTraineeRecord(disabledTraineeRecord);

      const previousKey = assignTarget.traineeKey;
      setTrainees((prev) =>
        prev
          .map((item) =>
            item.traineeKey === previousKey ||
            item.traineeKey === disabledTraineeRecord.traineeKey
              ? disabledTraineeRecord
              : item
          )
          .sort((a, b) => {
            if (a.isDepartmentAssigned !== b.isDepartmentAssigned) {
              return a.isDepartmentAssigned ? 1 : -1;
            }
            return 0;
          })
      );

      setAssignModalOpen(false);
      setAssignTarget(null);
      showToast(
        `Assigned "${finalUserRow.empName}" to ${resolvedDeptName} and added to Users.`
      );
    } catch (err) {
      if (err?.response?.status === 401) {
        clearSession();
        navigate("/");
        return;
      }
      console.error("Assign department to trainee error:", err);
      setAssignModalError(
        getApiErrorMessage(
          err,
          "Failed to assign department and move employee to Users. Please try again."
        )
      );
    } finally {
      setAssigningDept(false);
    }
  };

  /* ===================== DELETE / REMOVE TRAINEE ===================== */

  const openDeleteModal = (trainee) => {
    if (!trainee || trainee.isDepartmentAssigned) return;
    setDeleteTarget(trainee);
    setDeleteModalOpen(true);
  };

  const handleDeleteTrainee = async () => {
    if (!deleteTarget || saving || deleteTarget.isDepartmentAssigned) return;

    setSaving(true);
    try {
      if (
        deleteTarget.backendUserId != null &&
        Number.isFinite(Number(deleteTarget.backendUserId))
      ) {
        try {
          await UserApi.deleteUser(Number(deleteTarget.backendUserId));
        } catch (err) {
          console.warn("Backend trainee deactivation warning:", err?.message);
        }
      }

      removeStoredTraineeRecord(deleteTarget);
      setTrainees((prev) =>
        prev.filter((t) => t.traineeKey !== deleteTarget.traineeKey)
      );
      setDeleteModalOpen(false);
      setDeleteTarget(null);
      showToast("Trainee employee removed.");
    } finally {
      setSaving(false);
    }
  };

  /* ===================== FORM FIELD RENDERER ===================== */

  const renderFormField = (field) => {
    let value = form[field.key] ?? "";
    if (field.type === "date") {
      value = toDateInputValue(value);
    }

    if (field.key === "department") {
      const matchedDept = findMatchingHierarchyOption(
        form.departmentId,
        value,
        departments
      );
      const activeValue = matchedDept ? matchedDept.name : value;
      const rawOptions = departments.map((d) => d.name);
      const options =
        activeValue &&
        !rawOptions.some(
          (opt) => opt.toLowerCase() === String(activeValue).toLowerCase()
        )
          ? [activeValue, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={activeValue}
            onChange={(event) => {
              const selectedName = event.target.value;
              const deptObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                departments
              );
              setForm((previous) => ({
                ...previous,
                department: selectedName,
                departmentId: deptObj?.id ?? null,
                subDepartment: "",
                subDepartmentId: null,
                line: "",
                lineId: null,
                machine: "",
                machineId: null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">Unassigned (Assign after 3-day training)</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.key === "subDepartment") {
      const matchedSub = traineeModalHasDept
        ? findMatchingHierarchyOption(
            form.subDepartmentId,
            value,
            traineeModalSubDepts
          )
        : null;
      const activeValue = traineeModalHasDept
        ? matchedSub
          ? matchedSub.name
          : value
        : "";
      const rawOptions = traineeModalSubDepts.map((sd) => sd.name);
      const options =
        traineeModalHasDept &&
        activeValue &&
        !rawOptions.some(
          (opt) => opt.toLowerCase() === String(activeValue).toLowerCase()
        )
          ? [activeValue, ...rawOptions]
          : rawOptions;
      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!traineeModalHasDept}
            onChange={(event) => {
              const selectedName = event.target.value;
              const subDeptObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                traineeModalSubDepts
              );
              setForm((previous) => ({
                ...previous,
                subDepartment: selectedName,
                subDepartmentId: subDeptObj?.id ?? null,
                line: "",
                lineId: null,
                machine: "",
                machineId: null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">
              {!traineeModalHasDept
                ? "Select department first"
                : traineeModalLoadingSubDepts && options.length === 0
                  ? "Loading sub-departments..."
                  : "Select sub-department"}
            </option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.key === "line") {
      const matchedLine = traineeModalHasSubDept
        ? findMatchingHierarchyOption(form.lineId, value, traineeModalLines)
        : null;
      const activeValue = traineeModalHasSubDept
        ? matchedLine
          ? matchedLine.name
          : value
        : "";
      const rawOptions = traineeModalLines.map((l) => l.name);
      const options =
        traineeModalHasSubDept &&
        activeValue &&
        !rawOptions.some(
          (opt) => opt.toLowerCase() === String(activeValue).toLowerCase()
        )
          ? [activeValue, ...rawOptions]
          : rawOptions;
      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!traineeModalHasSubDept}
            onChange={(event) => {
              const selectedName = event.target.value;
              const lineObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                traineeModalLines
              );
              setForm((previous) => ({
                ...previous,
                line: selectedName,
                lineId: lineObj?.id ?? null,
                machine: "",
                machineId: null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">
              {!traineeModalHasSubDept
                ? "Select sub-department first"
                : traineeModalLoadingLines && options.length === 0
                  ? "Loading lines..."
                  : "Select line"}
            </option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.key === "machine") {
      const matchedMachine = traineeModalHasLine
        ? findMatchingHierarchyOption(
            form.machineId,
            value,
            traineeModalMachines
          )
        : null;
      const activeValue = traineeModalHasLine
        ? matchedMachine
          ? matchedMachine.name
          : value
        : "";
      const rawOptions = traineeModalMachines.map((m) => m.name);
      const options =
        traineeModalHasLine &&
        activeValue &&
        !rawOptions.some(
          (opt) => opt.toLowerCase() === String(activeValue).toLowerCase()
        )
          ? [activeValue, ...rawOptions]
          : rawOptions;
      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!traineeModalHasLine}
            onChange={(event) => {
              const selectedName = event.target.value;
              const machObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                traineeModalMachines
              );
              setForm((previous) => ({
                ...previous,
                machine: selectedName,
                machineId: machObj?.id ?? null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">
              {!traineeModalHasLine
                ? "Select line first"
                : traineeModalLoadingMachines && options.length === 0
                  ? "Loading machines..."
                  : "Select machine"}
            </option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.key === "plantLocation") {
      return (
        <div className="relative">
          <select
            value={form.plantId != null && form.plantId !== "" ? String(form.plantId) : ""}
            onChange={(event) => {
              const selectedId = event.target.value;
              const matched = plants.find((p) => String(p.id) === String(selectedId));
              setForm((prev) => ({
                ...prev,
                plantId: matched?.id ?? (selectedId || null),
                plant: selectedId || "",
                plantLocation:
                  matched?.raw?.plantLocation || matched?.name || "",
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">Select plant location</option>
            {plants.map((plant) => (
              <option key={plant.id} value={plant.id}>
                {plant.raw?.plantLocation || plant.name || `Plant #${plant.id}`}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.key === "shift") {
      const shiftOpts = ["A", "B", "GEN"];
      const options =
        value && !shiftOpts.includes(value) ? [value, ...shiftOpts] : shiftOpts;
      return (
        <div className="relative">
          <select
            value={value}
            onChange={setFormField("shift")}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">Select shift</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.type === "select") {
      const rawOptions = field.options || [];
      const options =
        value && !rawOptions.includes(value)
          ? [value, ...rawOptions]
          : rawOptions;
      return (
        <div className="relative">
          <select
            value={value}
            onChange={setFormField(field.key)}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">Select {field.label.toLowerCase()}</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
            <ChevronDown size={16} />
          </div>
        </div>
      );
    }

    if (field.type === "password") {
      return (
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            value={value}
            onChange={setFormField(field.key)}
            placeholder={
              editingTrainee
                ? "Leave blank to keep existing password"
                : field.placeholder
            }
            className={`${inputClass} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            title={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-50 hover:text-[#0284c7]"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      );
    }

    return (
      <input
        type={field.type || "text"}
        value={value}
        onChange={setFormField(field.key)}
        placeholder={field.placeholder}
        className={inputClass}
      />
    );
  };

  const {
    hasDept: traineeModalHasDept,
    hasSubDept: traineeModalHasSubDept,
    hasLine: traineeModalHasLine,
    subDepartmentOptions: traineeModalSubDepts,
    lineOptions: traineeModalLines,
    machineOptions: traineeModalMachines,
    loadingSubDepartments: traineeModalLoadingSubDepts,
    loadingLines: traineeModalLoadingLines,
    loadingMachines: traineeModalLoadingMachines,
  } = useCascadingHierarchy({
    enabled: formModalOpen,
    department: form.department,
    departmentId: form.departmentId,
    subDepartment: form.subDepartment,
    subDepartmentId: form.subDepartmentId,
    line: form.line,
    lineId: form.lineId,
    departments,
    fallbackSubDepartments: subDepartments,
    fallbackLines: lines,
    fallbackMachines: machines,
  });

  const {
    hasDept: hasAssignDept,
    hasSubDept: hasAssignSubDept,
    hasLine: hasAssignLine,
    subDepartmentOptions: assignSubDeptOptions,
    lineOptions: assignLineOptions,
    machineOptions: assignMachineOptions,
  } = useCascadingHierarchy({
    enabled: assignModalOpen,
    department: assignDeptName,
    departmentId: assignDeptId,
    subDepartment: assignSubDeptName,
    line: assignLineName,
    departments,
    fallbackSubDepartments: subDepartments,
    fallbackLines: lines,
    fallbackMachines: machines,
  });

  const hasActiveFilters = Boolean(
    search.trim() ||
      trainingDayFilter ||
      trainingStatusFilter ||
      Object.values(filterValues).some(Boolean)
  );

  /* ===================== RENDER ===================== */

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 border-b border-slate-200/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 border border-sky-200/80 text-[#0284c7] shadow-xs">
            <GraduationCap size={20} className="text-[#0284c7]" />
          </div>

          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900">
              Trainee Employees (3-Day Training)
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Track new employees across their 3-day induction training and assign completed trainees to departments
            </p>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleFileUpload}
          />

          <button
            type="button"
            onClick={triggerReload}
            disabled={loading}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || downloading}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto cursor-pointer"
          >
            {uploading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <UploadCloud size={15} />
            )}
            {uploading ? "Uploading..." : "Upload Excel"}
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={downloading || uploading || loading}
            aria-label="Export Excel"
            title="Export Excel"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto cursor-pointer"
          >
            {downloading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            {downloading ? "Exporting..." : "Export Excel"}
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors sm:w-auto cursor-pointer"
          >
            <CirclePlus size={15} />
            Add Trainee
          </button>
        </div>
      </div>

      {/* FILTERS */}
      <div className="m-4 sm:m-5">
        <Filters
          values={filterValues}
          onChange={(values) => {
            setFilterValues(values);
            setCurrentPage(1);
          }}
          departmentOptions={departments}
          shiftOptions={["A", "B", "GEN"]}
        />
      </div>

      {/* TABLE */}
      <div className="mx-4 mb-4 overflow-hidden rounded-lg border border-slate-200 sm:mx-5 sm:mb-5">
        {/* TABLE TOOLBAR */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 bg-slate-50/50 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-bold text-slate-900">Trainee Employees</h3>
            <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0284c7]">
              {tableRows.length} {tableRows.length === 1 ? "Trainee" : "Trainees"}
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              value={trainingDayFilter}
              onChange={(e) => {
                setTrainingDayFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-[#0284c7] cursor-pointer"
            >
              <option value="">All Training Days</option>
              {TRAINING_DAY_OPTIONS.map((day) => (
                <option key={day} value={day}>
                  {day} of 3
                </option>
              ))}
            </select>

            <select
              value={trainingStatusFilter}
              onChange={(e) => {
                setTrainingStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-[#0284c7] cursor-pointer"
            >
              <option value="">All Training Status</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed (Ready to Assign)</option>
              <option value="Assigned">Dept Assigned (Disabled)</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search name, pay code, day..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15"
              />
            </div>
          </div>
        </div>

        {/* TABLE BODY */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[3400px] border-collapse">
            <thead>
              <tr className="bg-[#0b295c] text-white">
                {TRAINEE_TABLE_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    className="border-r border-[#153e7e] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-white whitespace-nowrap"
                  >
                    {column.label}
                  </th>
                ))}
                <th className="sticky right-0 z-10 bg-[#0b295c] border-l border-[#153e7e] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-white whitespace-nowrap shadow-[-4px_0_8px_rgba(0,0,0,0.08)]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={TRAINEE_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <GraduationCap
                        size={42}
                        className="mb-3 animate-pulse opacity-40 text-slate-400"
                      />
                      <p className="text-sm font-medium">
                        Loading trainee employees...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={TRAINEE_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <GraduationCap
                        size={42}
                        className="mb-3 opacity-40 text-slate-400"
                      />
                      <p className="mb-4 text-sm text-rose-600 font-medium">
                        {loadError}
                      </p>
                      <button
                        type="button"
                        onClick={triggerReload}
                        className="flex items-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : tableRows.length === 0 ? (
                <tr>
                  <td colSpan={TRAINEE_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <GraduationCap
                        size={42}
                        className="mb-3 opacity-40 text-slate-400"
                      />
                      <p className="mb-1 text-sm font-semibold text-slate-600">
                        {hasActiveFilters
                          ? "No trainee employees match your current filters."
                          : "No trainee employees currently in 3-day training."}
                      </p>
                      <p className="mb-4 text-xs text-slate-400">
                        {hasActiveFilters
                          ? "Try clearing search or filter criteria to view all trainees."
                          : "Add a new trainee employee or upload an Excel sheet to begin 3-day training."}
                      </p>
                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
                            setTrainingDayFilter("");
                            setTrainingStatusFilter("");
                            setFilterValues({});
                            setCurrentPage(1);
                          }}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={openAddModal}
                          className="flex items-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                        >
                          <CirclePlus size={15} />
                          Add Trainee
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((trainee, index) => {
                  const isDisabledRow = Boolean(trainee.isDepartmentAssigned);
                  const isCompleted = trainee.trainingStatus === "Completed";
                  const dayNum = trainee.dayNumber || 1;

                  return (
                    <tr
                      key={trainee.traineeKey ?? trainee.id ?? index}
                      aria-disabled={isDisabledRow}
                      className={`group border-b border-slate-100 last:border-0 transition-colors ${
                        isDisabledRow
                          ? "bg-slate-50/90 opacity-65 select-none"
                          : "bg-white hover:bg-slate-50"
                      }`}
                    >
                      {TRAINEE_TABLE_COLUMNS.map((column) => (
                        <td
                          key={column.key}
                          className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${
                            isDisabledRow ? "text-slate-400" : "text-slate-700"
                          }`}
                        >
                          {column.key === "sno" ? (
                            startIndex + index + 1
                          ) : column.key === "trainingDay" ? (
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                                  isDisabledRow
                                    ? "border-slate-200 bg-slate-100 text-slate-400"
                                    : dayNum === 3
                                      ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                                      : dayNum === 2
                                        ? "border-sky-200 bg-sky-50 text-[#0284c7]"
                                        : "border-blue-200 bg-blue-50 text-[#0b295c]"
                                }`}
                              >
                                {trainee.trainingDay} ({dayNum}/3)
                              </span>
                            </div>
                          ) : column.key === "trainingStatus" ? (
                            isDisabledRow ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                                  <CheckCircle2 size={12} className="text-slate-400" />
                                  Completed
                                </span>
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                  Moved to Users
                                </span>
                              </div>
                            ) : isCompleted ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 size={12} className="text-emerald-600" />
                                Completed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                                <Clock size={12} className="text-amber-600" />
                                In Progress
                              </span>
                            )
                          ) : column.key === "empName" ? (
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  isDisabledRow ? "text-slate-400" : "text-slate-900"
                                }`}
                              >
                                {trainee.empName || "-"}
                              </span>
                              {isDisabledRow && (
                                <span className="inline-flex items-center gap-1 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  <Lock size={10} />
                                  Disabled
                                </span>
                              )}
                            </div>
                          ) : column.key === "department" ? (
                            trainee.department ? (
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  isDisabledRow ? "text-slate-400" : "text-slate-800"
                                }`}
                              >
                                {trainee.department}
                              </span>
                            ) : (
                              <span className="italic text-slate-400">Unassigned</span>
                            )
                          ) : USER_DATE_KEYS.includes(column.key) ? (
                            formatDate(trainee[column.key])
                          ) : (
                            trainee[column.key] || "-"
                          )}
                        </td>
                      ))}

                      {/* STICKY ACTIONS COLUMN */}
                      <td
                        className={`sticky right-0 z-10 border-l border-slate-200 px-4 py-3 text-xs whitespace-nowrap shadow-[-4px_0_8px_rgba(0,0,0,0.04)] ${
                          isDisabledRow
                            ? "bg-slate-50 text-slate-400"
                            : "bg-white group-hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isDisabledRow ? (
                            <button
                              type="button"
                              disabled
                              title={`Assigned to ${trainee.department || "Department"}`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-400 cursor-not-allowed"
                            >
                              <CheckCircle2 size={13} />
                              <span>Dept Assigned</span>
                            </button>
                          ) : isCompleted ? (
                            <button
                              type="button"
                              onClick={() => openAssignDeptModal(trainee)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-3 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
                            >
                              <Building2 size={13} />
                              <span>Assign Dept</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={isDisabledRow}
                            title={
                              isDisabledRow
                                ? "Trainee is already assigned to a department and disabled"
                                : "Edit trainee"
                            }
                            onClick={() => openEditModal(trainee)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                              isDisabledRow
                                ? "border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-sky-50 hover:text-[#0284c7] hover:border-sky-300 cursor-pointer"
                            }`}
                          >
                            <Pencil size={14} />
                          </button>

                          <button
                            type="button"
                            disabled={isDisabledRow}
                            title={
                              isDisabledRow
                                ? "Trainee is already assigned to a department and disabled"
                                : "Remove trainee"
                            }
                            onClick={() => openDeleteModal(trainee)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                              isDisabledRow
                                ? "border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                            }`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/30 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-semibold text-slate-900">
              {tableRows.length === 0 ? 0 : startIndex + 1}
            </span>{" "}
            to{" "}
            <span className="font-semibold text-slate-900">
              {Math.min(startIndex + ITEMS_PER_PAGE, tableRows.length)}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-900">
              {tableRows.length}
            </span>{" "}
            trainee employees
          </p>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
              className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 cursor-pointer"
            >
              <ChevronLeft size={13} />
              Previous
            </button>

            {getPageNumbers().map((page, index) =>
              page === "..." ? (
                <span
                  key={`ellipsis-${index}`}
                  className="flex h-8 min-w-8 items-center justify-center px-1 text-xs text-slate-400"
                >
                  ...
                </span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition cursor-pointer ${
                    safeCurrentPage === page
                      ? "bg-[#0b295c] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7]"
                  }`}
                >
                  {page}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safeCurrentPage === totalPages}
              onClick={() =>
                setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))
              }
              className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 cursor-pointer"
            >
              Next
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ASSIGN DEPARTMENT MODAL (FOR COMPLETED TRAINEES) */}
      {assignModalOpen && assignTarget && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !assigningDept) {
              setAssignModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[520px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 border border-sky-200 text-[#0284c7]">
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Assign Department
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Complete 3-day onboarding and move employee to Users
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={assigningDept}
                onClick={() => setAssignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-5 space-y-4">
              {/* Trainee Summary Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {assignTarget.empName || "Trainee Employee"}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Pay Code:{" "}
                    <span className="font-mono font-semibold text-slate-700">
                      {assignTarget.payCode || "—"}
                    </span>{" "}
                    &bull; Joined {formatDate(assignTarget.joiningDate)}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                  <CheckCircle2 size={12} />
                  Day 3 Completed
                </span>
              </div>

              {assignModalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {assignModalError}
                </div>
              )}

              {/* Department Select (Required) */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Department <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    autoFocus
                    value={assignDeptId || assignDeptName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const deptObj = departments.find(
                        (d) => String(d.id) === String(val) || d.name === val
                      );
                      setAssignDeptId(deptObj ? String(deptObj.id) : "");
                      setAssignDeptName(deptObj ? deptObj.name : val);
                      setAssignSubDeptName("");
                      setAssignLineName("");
                      setAssignMachineName("");
                      setAssignModalError("");
                    }}
                    disabled={assigningDept}
                    className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                  >
                    <option value="">
                      {loadingDropdowns && departments.length === 0
                        ? "Loading departments..."
                        : "Select department"}
                    </option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={String(dept.id)}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                    <ChevronDown size={16} />
                  </div>
                </div>
                {departmentsError && (
                  <div className="mt-1.5 flex items-center justify-between text-xs text-rose-500">
                    <span>{departmentsError}</span>
                    <button
                      type="button"
                      onClick={fetchDepartmentsList}
                      className="underline font-medium hover:text-rose-700 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>

              {/* Strict Cascading Sub-Department, Line & Machine */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Sub Department
                  </label>
                  <div className="relative">
                    <select
                      value={hasAssignDept ? assignSubDeptName : ""}
                      onChange={(e) => {
                        setAssignSubDeptName(e.target.value);
                        setAssignLineName("");
                        setAssignMachineName("");
                      }}
                      disabled={!hasAssignDept || assigningDept}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      <option value="">
                        {!hasAssignDept
                          ? "Select dept first"
                          : "Select sub-department"}
                      </option>
                      {assignSubDeptOptions.map((sd) => (
                        <option key={sd.id} value={sd.name}>
                          {sd.name}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Line
                  </label>
                  <div className="relative">
                    <select
                      value={hasAssignSubDept ? assignLineName : ""}
                      onChange={(e) => {
                        setAssignLineName(e.target.value);
                        setAssignMachineName("");
                      }}
                      disabled={!hasAssignSubDept || assigningDept}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      <option value="">
                        {!hasAssignSubDept
                          ? "Select sub-dept first"
                          : "Select line"}
                      </option>
                      {assignLineOptions.map((l) => (
                        <option key={l.id} value={l.name}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Machine
                  </label>
                  <div className="relative">
                    <select
                      value={hasAssignLine ? assignMachineName : ""}
                      onChange={(e) => setAssignMachineName(e.target.value)}
                      disabled={!hasAssignLine || assigningDept}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      <option value="">
                        {!hasAssignLine ? "Select line first" : "Select machine"}
                      </option>
                      {assignMachineOptions.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Designation when moving to Users */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Designation
                </label>
                <input
                  type="text"
                  value={assignDesignation}
                  onChange={(e) => setAssignDesignation(e.target.value)}
                  disabled={assigningDept}
                  placeholder="e.g. Operator"
                  className={inputClass}
                />
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={assigningDept}
                  onClick={() => setAssignModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={assigningDept}
                  onClick={handleConfirmAssignDepartment}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {assigningDept ? (
                    <>
                      <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      <span>Assigning...</span>
                    </>
                  ) : (
                    <>
                      <Building2 size={14} />
                      <span>Assign Department</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT TRAINEE MODAL */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setFormModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[720px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">
                {editingTrainee ? "Edit Trainee Employee" : "Add Trainee Employee"}
              </h2>

              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* 3-Day Training Progress Controls */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Training Day (3-Day Period)
                  </label>
                  <div className="relative">
                    <select
                      value={form.trainingDay || "Day 1"}
                      onChange={(e) => {
                        const nextDay = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          trainingDay: nextDay,
                          trainingStatus:
                            nextDay !== "Day 3" && prev.trainingStatus === "Completed"
                              ? "In Progress"
                              : prev.trainingStatus,
                        }));
                      }}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      {TRAINING_DAY_OPTIONS.map((day) => (
                        <option key={day} value={day}>
                          {day} (of 3 Days)
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Training Status
                  </label>
                  <div className="relative">
                    <select
                      value={form.trainingStatus || "In Progress"}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          trainingStatus: nextStatus,
                          trainingDay:
                            nextStatus === "Completed" ? "Day 3" : prev.trainingDay,
                        }));
                      }}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      {TRAINING_STATUS_OPTIONS.map((statusOpt) => (
                        <option key={statusOpt} value={statusOpt}>
                          {statusOpt}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>

                {TRAINEE_MODAL_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>
                        {field.label}
                        {(field.key === "empName" ||
                          (!editingTrainee && field.key === "payCode")) && (
                          <span className="ml-0.5 text-rose-500">*</span>
                        )}
                      </span>
                    </label>

                    {field.key === "empName" ? (
                      <input
                        autoFocus
                        value={form.empName || ""}
                        onChange={setFormField("empName")}
                        placeholder="Enter employee name"
                        className={inputClass}
                      />
                    ) : (
                      renderFormField(field)
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSaveTrainee}
                  disabled={saving}
                  className="rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {editingTrainee ? "Save Changes" : "Save Trainee"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REMOVE TRAINEE CONFIRMATION MODAL */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDeleteModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[520px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="text-sm font-bold text-slate-900">
                Confirm Remove Trainee
              </h2>

              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              <div className="text-xs leading-5 text-slate-600">
                Are you sure you want to remove{" "}
                <strong className="text-slate-900 font-semibold">
                  &ldquo;{deleteTarget?.empName}&rdquo;
                </strong>{" "}
                from the 3-day Trainee Employee list?
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleDeleteTrainee}
                  disabled={saving}
                  className="rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  Remove Trainee
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default TraineeEmployees;

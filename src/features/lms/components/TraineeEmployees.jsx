import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Unlock,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  UserX,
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
  DOJO_TRAINEE_DESIGNATION,
  TRAINING_DAY_OPTIONS,
  TRAINING_STAGE_OPTIONS,
  TRAINING_STATUS_OPTIONS,
  TRAINEE_RECORDS_UPDATED_EVENT,
  TRAINEE_STORAGE_KEY,
  computeTraineeProgress,
  filterTrainees,
  generateEmployeeCodesFromTrainee,
  getTraineeRecordKey,
  isDisabledTraineeRecord,
  isDojoTrainee,
  mergeBackendUsersWithTrainees,
  removeStoredTraineeRecord,
  resolveTraineeId,
  upsertStoredTraineeRecord,
} from "../utils/traineeUtils.js";
import PracticalEvaluation from "./PracticeEvaluationSheet.jsx";
import {
  PRACTICAL_EVALUATION_EVENT,
  PRACTICAL_EVALUATION_STORAGE_KEY,
  getPracticalEvaluationMap,
  getTraineePracticalEvaluation,
  saveTraineePracticalEvaluation,
} from "@/features/supervisor/utils/practicalEvaluationStorage.js";
import DepartmentApi from "../services/DepartmentApi.js";
import SubDepartmentApi from "../services/SubDepartmentApi.js";
import LinesApi from "../services/LinesApi.js";
import MachinesApi from "../services/MachinesApi.js";
import PlantApi from "../services/PlantApi.js";
import UserApi from "../services/UserApi.js";
import { isAuthenticated, clearSession, getUser } from "../../auth/utils/authStorage.js";
import {
  TRAINEE_PAPER_UNLOCK_EVENT,
  TRAINEE_PAPER_UNLOCK_STORAGE_KEY,
  getTraineeDayUnlockState,
  getTraineePaperUnlockMap,
  setTraineesDayPaperUnlock,
} from "../utils/traineePaperLockUtils.js";
import {
  hasHierarchySelection,
  extractHierarchyArray,
  findMatchingHierarchyOption,
  mergeUniqueHierarchyOptions,
  filterDepartmentsForPlant,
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
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50";

const SHIFT_OPTIONS = ["Shift A", "Shift B", "Shift C", "General Shift"];
const STANDARD_EMPLOYEE_DESIGNATIONS = [
  "Operator",
  "Assembler",
  "Helper",
  "Technician",
  "Quality Inspector",
  "Line Leader",
  "Supervisor",
];

const EMPTY_ASSIGN_FORM = {
  empName: "",
  payCode: "",
  cardNo: "",
  email: "",
  number: "",
  joiningDate: "",
  plantId: null,
  plantLocation: "",
  department: "",
  departmentId: null,
  subDepartment: "",
  subDepartmentId: null,
  line: "",
  lineId: null,
  machine: "",
  machineId: null,
  designation: "Operator",
  reportingManager: "",
  shift: "Shift A",
  skillLevel: "Level 1",
  password: "",
};

const getTrainingStageBadgeConfig = (stage) => {
  switch (stage) {
    case "Completed":
      return {
        label: "Completed",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
        dotClass: "bg-emerald-500",
        isCompleted: true,
      };
    case "Day 3":
      return {
        label: "Day 3",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
        dotClass: "bg-amber-500",
        isCompleted: false,
      };
    case "Day 2":
      return {
        label: "Day 2",
        badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
        dotClass: "bg-indigo-500",
        isCompleted: false,
      };
    default:
      return {
        label: "Day 1",
        badgeClass: "border-sky-200 bg-sky-50 text-[#0284c7]",
        dotClass: "bg-sky-500",
        isCompleted: false,
      };
  }
};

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
    traineeId:
      user.traineeId ??
      user.trainee_id ??
      (user.id != null ? String(user.id) : ""),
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

// Trainee table columns: dedicated Trainee ID & Trainee Name + Training Day + Status + remaining User columns
const TRAINEE_TABLE_COLUMNS = [
  { label: "SNo", key: "sno" },
  { label: "DOJO Employee ID", key: "traineeId" },
  { label: "DOJO Employee Name", key: "empName" },
  { label: "Training Day", key: "trainingDay" },
  { label: "Status", key: "trainingStatus" },
  ...USER_COLUMNS.filter(
    (col) => col.key !== "sno" && col.key !== "status" && col.key !== "empName"
  ),
];

const normalizeList = (data, nameKeys = ["name"]) => {
  const list = extractHierarchyArray(data);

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
  enableTrainerControls = false,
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

  // Assign Department & Move to Users Modal (for Completed trainees)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignForm, setAssignForm] = useState(EMPTY_ASSIGN_FORM);
  const [assignModalError, setAssignModalError] = useState("");
  const [assigningDept, setAssigningDept] = useState(false);

  // Delete Trainee Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Paper Lock/Unlock state synced with localStorage
  const [unlockMap, setUnlockMap] = useState(() => getTraineePaperUnlockMap());
  const [evaluationMap, setEvaluationMap] = useState(() =>
    getPracticalEvaluationMap()
  );
  const [activeEvaluationTrainee, setActiveEvaluationTrainee] = useState(null);

  useEffect(() => {
    const syncUnlocks = () => setUnlockMap(getTraineePaperUnlockMap());
    const syncEvaluations = () =>
      setEvaluationMap(getPracticalEvaluationMap());
    const syncTraineeRecords = () => {
      setTrainees((prev) =>
        mergeBackendUsersWithTrainees(prev, { includeDisabled: true })
      );
    };
    const handleStorage = (e) => {
      if (e.key === TRAINEE_PAPER_UNLOCK_STORAGE_KEY) {
        syncUnlocks();
      }
      if (e.key === PRACTICAL_EVALUATION_STORAGE_KEY) {
        syncEvaluations();
      }
      if (e.key === TRAINEE_STORAGE_KEY) {
        syncTraineeRecords();
      }
    };
    window.addEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncUnlocks);
    window.addEventListener(PRACTICAL_EVALUATION_EVENT, syncEvaluations);
    window.addEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineeRecords);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(TRAINEE_PAPER_UNLOCK_EVENT, syncUnlocks);
      window.removeEventListener(PRACTICAL_EVALUATION_EVENT, syncEvaluations);
      window.removeEventListener(TRAINEE_RECORDS_UPDATED_EVENT, syncTraineeRecords);
      window.removeEventListener("storage", handleStorage);
    };
  }, [setTrainees]);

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
  const [designationOptions, setDesignationOptions] = useState(
    STANDARD_EMPLOYEE_DESIGNATIONS
  );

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

        if (plantRes.status === "fulfilled") {
          const loadedPlants = normalizeList(plantRes.value?.data, [
            "plantLocation",
            "plantName",
            "name",
            "plant_name",
            "location",
          ]);
          setPlants(
            loadedPlants.length > 0
              ? loadedPlants
              : [{ id: "Plant 1", name: "Plant 1" }]
          );
        } else {
          setPlants([
            { id: "Plant 1", name: "Plant 1" },
            { id: "Plant 2", name: "Plant 2" },
          ]);
        }

        if (deptRes.status === "fulfilled") {
          const loadedDepts = normalizeList(deptRes.value?.data, [
            "departmentName",
            "name",
            "department_name",
          ]);
          setDepartments(
            loadedDepts.length > 0
              ? loadedDepts
              : [
                { id: "Production", name: "Production", plantId: "Plant 1" },
                { id: "Assembly", name: "Assembly", plantId: "Plant 1" },
                { id: "Quality Control", name: "Quality Control", plantId: "Plant 2" },
              ]
          );
          setDepartmentsError("");
        } else {
          setDepartments([
            { id: "Production", name: "Production", plantId: "Plant 1" },
            { id: "Assembly", name: "Assembly", plantId: "Plant 1" },
            { id: "Quality Control", name: "Quality Control", plantId: "Plant 2" },
            { id: "Maintenance", name: "Maintenance", plantId: "Plant 2" },
          ]);
          setDepartmentsError("");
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
        const seenDesigs = new Set(
          STANDARD_EMPLOYEE_DESIGNATIONS.map((d) => d.toLowerCase())
        );
        const mergedDesigs = [...STANDARD_EMPLOYEE_DESIGNATIONS];
        apiUsers.forEach((u) => {
          const d = String(u?.designation || "").trim();
          const lower = d.toLowerCase();
          if (d && !isDojoTrainee(d) && !seenDesigs.has(lower)) {
            seenDesigs.add(lower);
            mergedDesigs.push(d);
          }
        });
        setDesignationOptions(mergedDesigs);
        const mergedTrainees = mergeBackendUsersWithTrainees(apiUsers, {
          includeDisabled: true,
        });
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
        const fallbackLocal = mergeBackendUsersWithTrainees([], {
          includeDisabled: true,
        });
        if (fallbackLocal.length > 0) {
          setTrainees(fallbackLocal);
          setLoadError("");
        } else {
          setLoadError(
            getApiErrorMessage(
              error,
              "Unable to load DOJO employees. Please try again."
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

  const plantNameById = useMemo(() => {
    const map = new Map();
    plants.forEach((p) => {
      if (p?.id != null) {
        map.set(String(p.id), p.name || String(p.id));
      }
    });
    return map;
  }, [plants]);

  const tableRows = useMemo(
    () =>
      filterTrainees(trainees, {
        search,
        trainingStatusFilter,
        ...filterValues,
      }),
    [trainees, search, trainingStatusFilter, filterValues]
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
        const traineeIdInput = pick(
          "Trainee ID",
          "traineeId",
          "Trainee Id",
          "trainee_id"
        );
        if (!empName && !payCode && !traineeIdInput) return;

        const joiningDate =
          toDateInputValue(
            pick("Joining Date", "joiningDate", "Date of Joining", "dateOfJoining")
          ) || todayStr;

        const resolvedPayCode =
          payCode ||
          traineeIdInput ||
          `TR-${Date.now().toString().slice(-4)}-${idx + 1}`;
        const record = {
          id: createId("trainee"),
          sno: trainees.length + idx + 1,
          traineeId: traineeIdInput || resolvedPayCode,
          payCode: resolvedPayCode,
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
          `Excel uploaded successfully! Imported ${importedCount} DOJO employee${importedCount === 1 ? "" : "s"
          }.`
        );
      } else {
        showError("No valid DOJO employee rows found in the spreadsheet.");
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
      showError("No DOJO employees available to export.");
      return;
    }

    setDownloading(true);
    try {
      const baseRows = buildUsersExportRows(tableRows, USER_COLUMNS);
      const exportRows = tableRows.map((trainee, idx) => ({
        "DOJO Employee ID": resolveTraineeId(trainee),
        "DOJO Employee Name": trainee.empName || trainee.name || "",
        "Training Day": trainee.trainingDay || "",
        "Training Status": trainee.isDepartmentAssigned
          ? "Dept Assigned"
          : trainee.trainingStatus || "",
        ...baseRows[idx],
      }));

      const fileName = formatExportFilename("dojo_employees");
      const result = await exportRowsToExcel({
        rows: exportRows,
        sheetName: "DOJO Employees",
        fileName,
      });

      showSuccess(
        `Excel downloaded successfully! Exported ${result.count} DOJO employee${result.count === 1 ? "" : "s"
        } to ${result.fileName}.`
      );
    } catch (err) {
      console.error("Trainee Excel export error:", err);
      showError(err?.message || "Failed to export DOJO employees to Excel.");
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
      dateOfJoining: todayIso,
      isDojo: "Yes",
      designation: DOJO_TRAINEE_DESIGNATION,
      skillLevel: 0,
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
      skillLevel: trainee.skillLevel || "Level 0",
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
    const rawPayCode = String(form.payCode || "").trim();
    const withoutTrnPrefix = rawPayCode.replace(/^trn[-_\s]*/i, "");
    const payCode = withoutTrnPrefix ? `TRN${withoutTrnPrefix}` : "";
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

      const recordId = editingTrainee?.id ?? createId("trainee");
      const resolvedTraineeId =
        editingTrainee?.traineeId ||
        form.traineeId ||
        payCode ||
        (editingTrainee?.backendUserId != null
          ? String(editingTrainee.backendUserId)
          : String(recordId));
      const resolvedJoiningDate =
        form.joiningDate ||
        form.dateOfJoining ||
        new Date().toISOString().slice(0, 10);
      const resolvedDesignation = editingTrainee
        ? form.designation?.trim() || DOJO_TRAINEE_DESIGNATION
        : DOJO_TRAINEE_DESIGNATION;
      const resolvedPassword =
        form.password || editingTrainee?.password || "";

      const baseRecord = {
        ...(editingTrainee || {}),
        ...form,
        id: recordId,
        backendUserId: editingTrainee?.backendUserId ?? null,
        traineeId: resolvedTraineeId,
        empName,
        name: empName,
        payCode,
        email,
        cardNo: editingTrainee?.cardNo || "",
        cardNumber: editingTrainee?.cardNumber || "",
        password: resolvedPassword,
        designation: resolvedDesignation,
        isDojo: "Yes",
        isActive: true,
        active: true,
        is_active: true,
        isDisabled: false,
        status: "Active",
        joiningDate: resolvedJoiningDate,
        dateOfJoining: resolvedJoiningDate,
        trainingDay: normalizedDay,
        trainingStatus: normalizedStatus,
        isDepartmentAssigned: false,
        _localAdded: !editingTrainee || Boolean(editingTrainee?._localAdded),
      };

      const progress = computeTraineeProgress(baseRecord);
      const savedEntry = {
        ...baseRecord,
        dayNumber: progress.dayNumber,
        trainingDay: progress.trainingDay,
        trainingStage: progress.trainingStage,
        trainingStatus: progress.trainingStatus,
        skillLevel: editingTrainee ? progress.skillLevel : 0,
        hasJoiningDate: progress.hasJoiningDate,
        isCompleted: progress.isCompleted,
        isDepartmentAssigned: false,
      };
      savedEntry.traineeKey = getTraineeRecordKey(savedEntry);

      // Keep backend /lms/users/ in sync when creating or updating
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
      } else if (!editingTrainee) {
        try {
          const createPayload = buildUserPayloadFromTrainee(
            savedEntry,
            { departments, subDepartments, lines, machines, plants },
            false
          );
          const createRes = await UserApi.createUser(createPayload);
          const createdUser =
            createRes?.data?.user ?? createRes?.data?.data ?? createRes?.data;
          if (createdUser && createdUser.id != null) {
            savedEntry.backendUserId = createdUser.id;
            savedEntry.id = createdUser.id;
            savedEntry.traineeKey = getTraineeRecordKey(savedEntry);
          }
        } catch (createErr) {
          console.warn("Could not create trainee on backend users API, keeping local Users Table sync:", createErr?.message);
        }
      }

      upsertStoredTraineeRecord(savedEntry);
      saveUserLocalOverride(savedEntry);
      window.dispatchEvent(
        new CustomEvent("ntf:user-updated", {
          detail: savedEntry,
        })
      );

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
          ? "DOJO employee updated successfully."
          : "DOJO employee added to 3-day DOJO training."
      );
    } finally {
      setSaving(false);
    }
  };

  /* ===================== ASSIGN DEPARTMENT FLOW ===================== */
  const openAssignDeptModal = (trainee) => {
    const stage = trainee?.trainingStage || trainee?.trainingStatus;
    if (!trainee || trainee.isDepartmentAssigned || stage !== "Completed") {
      return;
    }

    setAssignTarget(trainee);
    setAssignModalError("");

    const matchedPlant = findMatchingHierarchyOption(
      trainee.plantId,
      trainee.plantLocation || trainee.plantName || trainee.plant,
      plants
    );
    const initialPlantId = matchedPlant?.id ?? (hasHierarchySelection(trainee.plantId) ? trainee.plantId : null);
    const initialPlantLocation =
      matchedPlant?.name ||
      trainee.plantLocation ||
      trainee.plantName ||
      "";
    const initialPlantKey = hasHierarchySelection(initialPlantId)
      ? initialPlantId
      : initialPlantLocation;

    const scopedInitialDepts =
      hasHierarchySelection(initialPlantKey) &&
        departments.some(
          (d) =>
            hasHierarchySelection(d.plantId) ||
            hasHierarchySelection(d.raw?.plantId) ||
            hasHierarchySelection(d.raw?.plantName)
        )
        ? filterDepartmentsForPlant(departments, initialPlantKey, plants, {
          fromScopedEndpoint: false,
        })
        : departments;

    const reconciled = reconcileUserHierarchyState(
      {
        ...trainee,
        plantId: initialPlantId,
        plantLocation: initialPlantLocation,
      },
      {
        plants,
        departments: scopedInitialDepts,
        subDepartments,
        lines,
        machines,
        requirePlant: true,
      }
    );

    const rawDesig = String(trainee.designation || "").trim();
    const defaultDesignation =
      rawDesig && !isDojoTrainee(rawDesig) ? rawDesig : "Operator";
    const generatedCodes = generateEmployeeCodesFromTrainee(trainee);

    setAssignForm({
      empName: trainee.empName || trainee.name || "",
      payCode: generatedCodes.payCode,
      cardNo: generatedCodes.cardNo,
      email: trainee.email || "",
      number: trainee.number || trainee.mobileNo || "",
      joiningDate: toDateInputValue(trainee.joiningDate || trainee.dateOfJoining || ""),
      plantId: reconciled.plantId,
      plantLocation: reconciled.plantLocation,
      department: reconciled.department,
      departmentId: reconciled.departmentId,
      subDepartment: reconciled.subDepartment,
      subDepartmentId: reconciled.subDepartmentId,
      line: reconciled.line,
      lineId: reconciled.lineId,
      machine: reconciled.machine,
      machineId: reconciled.machineId,
      designation: defaultDesignation,
      reportingManager: trainee.reportingManager || "",
      shift: trainee.shift || "Shift A",
      skillLevel: trainee.skillLevel || "Level 1",
      password: "",
    });
    setAssignModalOpen(true);

    if (departments.length === 0) {
      fetchDepartmentsList();
    }
  };

  const handleConfirmAssignDepartment = async () => {
    if (!assignTarget || assigningDept || assignTarget.isDepartmentAssigned) {
      return;
    }

    const generatedCodes = generateEmployeeCodesFromTrainee(assignTarget);
    const cleanName = String(assignForm.empName || "").trim();
    const cleanPayCode = String(
      assignForm.payCode || generatedCodes.payCode || ""
    ).trim();
    const cleanCardNo = String(
      assignForm.cardNo || generatedCodes.cardNo || ""
    ).trim();
    const cleanEmail = String(assignForm.email || "").trim();
    const cleanNumber = String(assignForm.number || "").trim();
    const cleanDesignation = String(assignForm.designation || "").trim();
    const cleanManager = String(assignForm.reportingManager || "").trim();
    const cleanShift = String(assignForm.shift || "").trim();

    if (!cleanName) {
      setAssignModalError("Employee Name is required.");
      return;
    }
    if (!cleanPayCode) {
      setAssignModalError("Employee Code / Pay Code is required.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAssignModalError("Please enter a valid Official Email address.");
      return;
    }
    if (
      !hasHierarchySelection(assignForm.plantId) &&
      !hasHierarchySelection(assignForm.plantLocation)
    ) {
      setAssignModalError("Please select a Plant Location.");
      return;
    }

    const selectedDept = findMatchingHierarchyOption(
      assignForm.departmentId,
      assignForm.department,
      assignDeptOptions
    );
    if (!selectedDept) {
      setAssignModalError("Please select a valid Department for the chosen Plant.");
      return;
    }
    if (!cleanDesignation || isDojoTrainee(cleanDesignation)) {
      setAssignModalError(
        "Please select a valid non-DOJO Trainee Designation / Role."
      );
      return;
    }
    if (!cleanManager) {
      setAssignModalError("Reporting Manager is required.");
      return;
    }
    if (!cleanShift) {
      setAssignModalError("Please select a Shift.");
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
        departments: assignDeptOptions,
        subDepartments: mergeUniqueHierarchyOptions(
          assignSubDeptOptions,
          subDepartments
        ),
        lines: mergeUniqueHierarchyOptions(assignLineOptions, lines),
        machines: mergeUniqueHierarchyOptions(assignMachineOptions, machines),
        plants,
      };

      const matchedPlant = findMatchingHierarchyOption(
        assignForm.plantId,
        assignForm.plantLocation,
        plants
      );
      const matchedSubDept = findMatchingHierarchyOption(
        assignForm.subDepartmentId,
        assignForm.subDepartment,
        lookups.subDepartments
      );
      const matchedLine = findMatchingHierarchyOption(
        assignForm.lineId,
        assignForm.line,
        lookups.lines
      );
      const matchedMachine = findMatchingHierarchyOption(
        assignForm.machineId,
        assignForm.machine,
        lookups.machines
      );

      const resolvedDeptName = selectedDept.name;
      const resolvedDeptId = selectedDept.id;
      const resolvedPlantId = matchedPlant?.id ?? assignForm.plantId ?? null;
      const resolvedPlantLoc =
        matchedPlant?.raw?.plantLocation ||
        matchedPlant?.name ||
        assignForm.plantLocation;

      const mergedTraineeForUsers = {
        ...assignTarget,
        traineeId:
          resolveTraineeId(assignTarget) ||
          cleanPayCode ||
          String(assignTarget.id),
        empName: cleanName,
        name: cleanName,
        payCode: cleanPayCode,
        cardNo: cleanCardNo,
        cardNumber: cleanCardNo,
        email: cleanEmail,
        number: cleanNumber || assignTarget.number || "",
        joiningDate: assignForm.joiningDate || assignTarget.joiningDate || "",
        dateOfJoining: assignForm.joiningDate || assignTarget.dateOfJoining || "",
        plant: resolvedPlantId != null ? String(resolvedPlantId) : "",
        plantId: resolvedPlantId,
        plantLocation: resolvedPlantLoc,
        department: resolvedDeptName,
        departmentId: resolvedDeptId,
        subDepartment: matchedSubDept?.name || assignForm.subDepartment || "",
        subDepartmentId: matchedSubDept?.id ?? null,
        line: matchedLine?.name || assignForm.line || "",
        lineId: matchedLine?.id ?? null,
        machine: matchedMachine?.name || assignForm.machine || "",
        machineId: matchedMachine?.id ?? null,
        designation: cleanDesignation,
        reportingManager: cleanManager,
        shift: cleanShift,
        skillLevel: assignForm.skillLevel || assignTarget.skillLevel || "Level 1",
        password: assignForm.password || undefined,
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
      let persistedToBackend = false;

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
          persistedToBackend = true;
        } catch (updateErr) {
          if (updateErr?.response?.status === 401) {
            throw updateErr;
          }
          if (updateErr?.response?.status === 404) {
            backendId = null;
          } else if (assignTarget.isMockSeed || !updateErr?.response) {
            console.warn(
              "Falling back to local Users sync for seed/offline trainee:",
              updateErr?.message
            );
          } else {
            throw updateErr;
          }
        }
      }

      if (backendId === null && !persistedToBackend) {
        let matchedExisting = null;
        try {
          const listRes = await UserApi.getUsers({ limit: MAX_USERS_PAGE });
          const existingList = mapUsersFromApi(listRes?.data);
          const prevPay = String(assignTarget.payCode || assignTarget.paycode || "")
            .trim()
            .toLowerCase();
          const targetPay = cleanPayCode.toLowerCase();
          const targetEmail = cleanEmail.toLowerCase();
          const targetName = cleanName.toLowerCase();
          matchedExisting =
            existingList.find((u) => {
              const uPay = String(u.payCode || "").trim().toLowerCase();
              return (
                (prevPay && uPay === prevPay) ||
                (targetPay && uPay === targetPay)
              );
            }) ||
            existingList.find(
              (u) =>
                targetEmail &&
                String(u.email || "").trim().toLowerCase() === targetEmail
            ) ||
            existingList.find(
              (u) =>
                targetName &&
                String(u.empName || u.name || "").trim().toLowerCase() ===
                targetName
            ) ||
            null;
        } catch (lookupErr) {
          if (!assignTarget.isMockSeed) {
            console.warn("Could not look up existing user for in-place update:", lookupErr?.message);
          }
        }

        if (matchedExisting?.id != null) {
          try {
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
            persistedToBackend = true;
          } catch (updateMatchedErr) {
            if (updateMatchedErr?.response?.status === 401) throw updateMatchedErr;
            if (!assignTarget.isMockSeed && updateMatchedErr?.response) {
              throw updateMatchedErr;
            }
          }
        } else {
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
            persistedToBackend = true;
          } catch (createErr) {
            if (createErr?.response?.status === 401) {
              throw createErr;
            }
            if (assignTarget.isMockSeed || !createErr?.response) {
              console.warn(
                "Falling back to local Users sync for mock/offline trainee:",
                createErr?.message
              );
            } else {
              throw createErr;
            }
          }
        }
      }

      const finalUserRow = {
        ...mergedTraineeForUsers,
        ...(apiUser || {}),
        id: backendId ?? apiUser?.id ?? assignTarget.id,
        backendUserId: backendId ?? apiUser?.id ?? null,
        traineeId:
          assignTarget.traineeId ||
          resolveTraineeId(assignTarget) ||
          cleanPayCode ||
          String(backendId ?? apiUser?.id ?? assignTarget.id),
        empName: cleanName,
        name: cleanName,
        payCode: cleanPayCode,
        previousPayCode: assignTarget.payCode || assignTarget.paycode || "",
        cardNo: cleanCardNo,
        cardNumber: cleanCardNo,
        email: cleanEmail,
        plantId: resolvedPlantId,
        plantLocation: resolvedPlantLoc,
        department: resolvedDeptName,
        departmentId: resolvedDeptId,
        subDepartment: mergedTraineeForUsers.subDepartment,
        subDepartmentId: mergedTraineeForUsers.subDepartmentId,
        line: mergedTraineeForUsers.line,
        lineId: mergedTraineeForUsers.lineId,
        machine: mergedTraineeForUsers.machine,
        machineId: mergedTraineeForUsers.machineId,
        designation: cleanDesignation,
        reportingManager: cleanManager,
        shift: cleanShift,
        status: "Active",
        active: true,
        is_active: true,
        _localAdded: !persistedToBackend,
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

      // Mark this trainee row as assigned & disabled in Trainee table + persistent storage
      const disabledTraineeRecord = {
        ...assignTarget,
        ...finalUserRow,
        dayNumber: 3,
        trainingDay: "Day 3",
        trainingStage: "Completed",
        trainingStatus: "Completed",
        hasJoiningDate: true,
        isCompleted: true,
        isDepartmentAssigned: true,
        assignedAt: new Date().toISOString(),
      };
      disabledTraineeRecord.traineeKey =
        assignTarget.traineeKey || getTraineeRecordKey(disabledTraineeRecord);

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
            if (Boolean(a.isDepartmentAssigned) !== Boolean(b.isDepartmentAssigned)) {
              return a.isDepartmentAssigned ? 1 : -1;
            }
            return 0;
          })
      );

      setAssignModalOpen(false);
      setAssignTarget(null);
      setAssignForm(EMPTY_ASSIGN_FORM);
      showToast(
        `"${finalUserRow.empName}" assigned to ${resolvedDeptName} and moved to the Users table.`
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
      showToast("DOJO employee removed.");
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
    fallbackDepartments: departments,
    fallbackSubDepartments: subDepartments,
    fallbackLines: lines,
    fallbackMachines: machines,
    plants,
  });

  const {
    hasPlant: hasAssignPlant,
    hasDept: hasAssignDept,
    hasSubDept: hasAssignSubDept,
    hasLine: hasAssignLine,
    departmentOptions: assignDeptOptions,
    subDepartmentOptions: assignSubDeptOptions,
    lineOptions: assignLineOptions,
    machineOptions: assignMachineOptions,
    loadingDepartments: assignLoadingDepts,
    loadingSubDepartments: assignLoadingSubDepts,
    loadingLines: assignLoadingLines,
    loadingMachines: assignLoadingMachines,
  } = useCascadingHierarchy({
    enabled: assignModalOpen,
    requirePlant: true,
    plant: assignForm.plantLocation,
    plantId: assignForm.plantId,
    plants,
    department: assignForm.department,
    departmentId: assignForm.departmentId,
    subDepartment: assignForm.subDepartment,
    subDepartmentId: assignForm.subDepartmentId,
    line: assignForm.line,
    lineId: assignForm.lineId,
    departments,
    fallbackDepartments: departments,
    fallbackSubDepartments: subDepartments,
    fallbackLines: lines,
    fallbackMachines: machines,
  });

  const hasActiveFilters = Boolean(
    search.trim() ||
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
              DOJO Employees (3-Day DOJO Training)
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Track employees across their 3-day DOJO training and assign completed employees to departments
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
            Add DOJO Employee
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
            <h3 className="text-sm font-bold text-slate-900">DOJO Employees</h3>
            <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0284c7]">
              {tableRows.length} {tableRows.length === 1 ? "DOJO Employee" : "DOJO Employees"}
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              value={trainingStatusFilter}
              onChange={(e) => {
                setTrainingStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-[#0284c7] cursor-pointer"
            >
              <option value="">All Training Statuses</option>
              {TRAINING_STAGE_OPTIONS.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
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
                placeholder="Search name, code, email, status..."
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
                        Loading DOJO employees...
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
                          ? "No DOJO Trainees match your current filters."
                          : "No DOJO Trainees found"}
                      </p>
                      <p className="mb-4 text-xs text-slate-400">
                        {hasActiveFilters
                          ? "Try clearing search or filter criteria to view all DOJO Trainees."
                          : "Create a DOJO Trainee from Dojo Management or the LMS Users page to begin 3-day DOJO training."}
                      </p>
                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch("");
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
                          Add DOJO Employee
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((trainee, index) => {
                  const isAccountDisabled = isDisabledTraineeRecord(trainee);
                  const isDisabledRow = Boolean(
                    trainee.isDepartmentAssigned || isAccountDisabled
                  );
                  const stage =
                    trainee.trainingStage ||
                    (trainee.trainingStatus === "Completed"
                      ? "Completed"
                      : trainee.trainingDay || "Day 1");
                  const stageConfig = getTrainingStageBadgeConfig(stage);
                  const dayConfig = getTrainingStageBadgeConfig(
                    trainee.trainingDay || "Day 1"
                  );
                  const isCompleted = stageConfig.isCompleted;
                  const rowNumber = startIndex + index + 1;
                  const resolvedId = resolveTraineeId(trainee);

                  return (
                    <tr
                      key={trainee.traineeKey ?? trainee.id ?? index}
                      aria-disabled={isDisabledRow}
                      className={`group border-b border-slate-100 last:border-0 transition-colors ${isDisabledRow
                        ? "bg-slate-50/90 opacity-65 select-none"
                        : "bg-white hover:bg-slate-50"
                        }`}
                    >
                      {TRAINEE_TABLE_COLUMNS.map((column) => {
                        if (column.key === "sno") {
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow ? "text-slate-400" : "text-slate-600"
                                }`}
                            >
                              {rowNumber}
                            </td>
                          );
                        }

                        if (column.key === "traineeId") {
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs font-mono font-semibold whitespace-nowrap ${isDisabledRow ? "text-slate-400" : "text-slate-700"
                                }`}
                            >
                              {resolvedId || "-"}
                            </td>
                          );
                        }

                        if (column.key === "empName") {
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow ? "text-slate-400" : "text-slate-900"
                                }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                  {trainee.empName ||
                                    trainee.name ||
                                    "Unnamed DOJO Employee"}
                                </span>
                                {isDisabledRow && (
                                  <span className="inline-flex items-center gap-1 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                    <Lock size={10} />
                                    Moved to Users
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        }

                        if (column.key === "trainingDay") {
                          return (
                            <td
                              key={column.key}
                              className="border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap"
                            >
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${isDisabledRow
                                  ? "border-slate-200 bg-slate-100 text-slate-400"
                                  : dayConfig.badgeClass
                                  }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${isDisabledRow
                                    ? "bg-slate-400"
                                    : dayConfig.dotClass
                                    }`}
                                />
                                {dayConfig.label}
                              </span>
                            </td>
                          );
                        }

                        if (column.key === "trainingStatus") {
                          return (
                            <td
                              key={column.key}
                              className="border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap"
                            >
                              {isAccountDisabled ? (
                                <span
                                  title={
                                    trainee.disabledReason === "Absent"
                                      ? "Disabled due to Absence"
                                      : "Disabled due to Evaluation Failure"
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700"
                                >
                                  <UserX size={12} className="text-rose-500" />
                                  {trainee.disabledReason === "Absent"
                                    ? "Disabled - Absent"
                                    : "Disabled - Failed"}
                                </span>
                              ) : isDisabledRow ? (
                                <div className="inline-flex items-center gap-1.5 flex-wrap">
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                                    <CheckCircle2
                                      size={12}
                                      className="text-slate-400"
                                    />
                                    Completed
                                  </span>
                                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                    {trainee.department || "Dept Assigned"}
                                  </span>
                                </div>
                              ) : isCompleted ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2
                                    size={12}
                                    className="text-emerald-600"
                                  />
                                  Completed
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                    In Progress
                                  </span>
                                  {!trainee.hasJoiningDate && (
                                    <span className="text-[10px] text-slate-400 italic">
                                      (No joining date)
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        }

                        if (column.key === "department") {
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow
                                ? "text-slate-400"
                                : "text-slate-700"
                                }`}
                            >
                              {trainee.department ? (
                                trainee.department
                              ) : (
                                <span className="italic text-slate-400">
                                  Unassigned
                                </span>
                              )}
                            </td>
                          );
                        }

                        if (USER_DATE_KEYS.includes(column.key)) {
                          const rawDate =
                            column.key === "joiningDate"
                              ? trainee.joiningDate ||
                              trainee.dateOfJoining ||
                              ""
                              : trainee[column.key];
                          const formattedDate = rawDate
                            ? formatDate(rawDate)
                            : "";
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow
                                ? "text-slate-400"
                                : "text-slate-700"
                                }`}
                            >
                              {formattedDate && formattedDate !== "-" ? (
                                formattedDate
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          );
                        }

                        if (column.key === "plant") {
                          const plantDisplay =
                            plantNameById.get(String(trainee.plant ?? "")) ||
                            trainee.plant ||
                            trainee.plantLocation ||
                            "";
                          return (
                            <td
                              key={column.key}
                              className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow
                                ? "text-slate-400"
                                : "text-slate-700"
                                }`}
                            >
                              {plantDisplay || (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          );
                        }

                        const cellValue = trainee[column.key];
                        return (
                          <td
                            key={column.key}
                            className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap ${isDisabledRow
                              ? "text-slate-400"
                              : "text-slate-700"
                              }`}
                          >
                            {cellValue !== null &&
                              cellValue !== undefined &&
                              String(cellValue).trim() !== "" ? (
                              String(cellValue)
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Actions */}
                      <td
                        className={`sticky right-0 z-10 border-l border-slate-200 px-4 py-3 text-xs whitespace-nowrap shadow-[-4px_0_8px_rgba(0,0,0,0.04)] ${isDisabledRow
                          ? "bg-slate-50 text-slate-400"
                          : "bg-white group-hover:bg-slate-50 text-slate-700"
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          {!isDisabledRow && (() => {
                            const currentDayNum = Number(trainee.dayNumber) || 1;
                            if (currentDayNum >= 3) {
                              return null;
                            }
                            const unlockState = getTraineeDayUnlockState(
                              trainee,
                              currentDayNum,
                              unlockMap
                            );
                            const isPaperUnlocked = Boolean(unlockState.unlocked);
                            const currentUser = getUser();
                            const actorName =
                              currentUser?.empName ||
                              currentUser?.name ||
                              currentUser?.username ||
                              "Admin";

                            return (
                              <button
                                type="button"
                                title={
                                  isPaperUnlocked
                                    ? `Day ${currentDayNum} paper is unlocked — click to re-lock`
                                    : `Unlock Day ${currentDayNum} question paper for this trainee`
                                }
                                onClick={() => {
                                  const nextUnlocked = !isPaperUnlocked;
                                  const nextMap = setTraineesDayPaperUnlock(
                                    trainee,
                                    currentDayNum,
                                    nextUnlocked,
                                    actorName
                                  );
                                  setUnlockMap(nextMap);
                                  const tName =
                                    trainee.empName || trainee.name || "Trainee";
                                  showSuccess(
                                    nextUnlocked
                                      ? `Day ${currentDayNum} paper unlocked for ${tName}.`
                                      : `Day ${currentDayNum} paper locked for ${tName}.`
                                  );
                                }}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${isPaperUnlocked
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  }`}
                              >
                                {isPaperUnlocked ? (
                                  <>
                                    <Unlock size={13} />
                                    <span>Day {currentDayNum} Unlocked</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock size={13} />
                                    <span>Unlock Day {currentDayNum}</span>
                                  </>
                                )}
                              </button>
                            );
                          })()}
                          {isAccountDisabled ? (
                            <span
                              title={
                                trainee.disabledReason === "Absent"
                                  ? "Account disabled due to Absence"
                                  : "Account disabled due to Failure"
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 cursor-not-allowed"
                            >
                              <UserX size={13} />
                              <span>
                                {trainee.disabledReason === "Absent"
                                  ? "Disabled - Absent"
                                  : "Disabled - Failed"}
                              </span>
                            </span>
                          ) : isDisabledRow ? (
                            <button
                              type="button"
                              disabled
                              title={`Already assigned to ${trainee.department || "Department"} and moved to Users`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-400 cursor-not-allowed"
                            >
                              <CheckCircle2 size={13} />
                              <span>Assigned</span>
                            </button>
                          ) : (
                            enableTrainerControls && (
                              <>
                                {Number(trainee.dayNumber || 1) === 3 && (() => {
                                  const evalRecord = getTraineePracticalEvaluation(
                                    trainee,
                                    evaluationMap
                                  );
                                  const currentUser = getUser();
                                  const trainerActor =
                                    currentUser?.empName ||
                                    currentUser?.name ||
                                    currentUser?.username ||
                                    "Dojo Trainer";

                                  return (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setActiveEvaluationTrainee(trainee)}
                                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${evalRecord
                                          ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                          : "border-sky-200 bg-sky-50 text-[#0284c7] hover:bg-sky-100"
                                          }`}
                                      >
                                        <ClipboardCheck size={13} />
                                        <span>
                                          {evalRecord ? "View" : "Fill Practical Eval"}
                                        </span>
                                      </button>

                                      {evalRecord && (
                                        <select
                                          value={isCompleted ? "Completed" : "In Progress"}
                                          onChange={(e) => {
                                            const nextCompleted = e.target.value === "Completed";
                                            const updatedRecord = {
                                              ...trainee,
                                              dayNumber: 3,
                                              trainingDay: "Day 3",
                                              trainingStage: nextCompleted ? "Completed" : "Day 3",
                                              trainingStatus: nextCompleted ? "Completed" : "In Progress",
                                              manualTrainingStatus: nextCompleted ? "Completed" : "In Progress",
                                              skillLevel: nextCompleted ? "Level 1" : "Level 0",
                                              isCompleted: nextCompleted,
                                              completedAt: nextCompleted ? new Date().toISOString() : null,
                                              completedBy: nextCompleted ? trainerActor : null,
                                            };
                                            updatedRecord.traineeKey =
                                              trainee.traineeKey || getTraineeRecordKey(updatedRecord);
                                            upsertStoredTraineeRecord(updatedRecord);
                                            setTrainees((prev) =>
                                              prev.map((item) =>
                                                item.traineeKey === updatedRecord.traineeKey
                                                  ? updatedRecord
                                                  : item
                                              )
                                            );
                                            const tName =
                                              trainee.empName || trainee.name || "Trainee";
                                            showSuccess(
                                              nextCompleted
                                                ? `Marked ${tName} as Training Completed (Skill Level: Level 1).`
                                                : `Updated ${tName} to In Progress (Skill Level: Level 0).`
                                            );
                                          }}
                                          className={`h-8 rounded-lg border px-2 text-xs font-semibold outline-none transition cursor-pointer ${isCompleted
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-amber-200 bg-amber-50 text-amber-800"
                                            }`}
                                        >
                                          <option value="In Progress">Not Completed</option>
                                          <option value="Completed">Training Completed</option>
                                        </select>
                                      )}
                                    </>
                                  );
                                })()}

                                {isCompleted && (
                                  <button
                                    type="button"
                                    onClick={() => openAssignDeptModal(trainee)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-3 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
                                  >
                                    <Building2 size={13} />
                                    <span>Assign Dept</span>
                                  </button>
                                )}
                              </>
                            )
                          )}

                          <button
                            type="button"
                            disabled={isDisabledRow}
                            title="Edit DOJO employee"
                            onClick={() => openEditModal(trainee)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-sky-50 hover:text-[#0284c7] hover:border-sky-300 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Pencil size={14} />
                          </button>

                          <button
                            type="button"
                            disabled={isDisabledRow}
                            title="Remove DOJO employee"
                            onClick={() => openDeleteModal(trainee)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
            DOJO employees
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
                  className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition cursor-pointer ${safeCurrentPage === page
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

      {/* DAY 3 PRACTICAL EVALUATION MODAL (DOJO TRAINER VIEW) */}
      {enableTrainerControls && activeEvaluationTrainee && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setActiveEvaluationTrainee(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Day 3 Practical Evaluation Sheet
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  {activeEvaluationTrainee.empName ||
                    activeEvaluationTrainee.name ||
                    "Trainee"}{" "}
                  <span className="text-xs font-medium text-slate-500">
                    ({resolveTraineeId(activeEvaluationTrainee)})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvaluationTrainee(null)}
                aria-label="Close Practical Evaluation Sheet"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6">
              {(() => {
                const existingEval = getTraineePracticalEvaluation(
                  activeEvaluationTrainee,
                  evaluationMap
                );
                const currentUser = getUser();
                const trainerActor =
                  currentUser?.empName ||
                  currentUser?.name ||
                  currentUser?.username ||
                  "Dojo Trainer";
                const defaultDetails = existingEval?.details || {
                  name:
                    activeEvaluationTrainee.empName ||
                    activeEvaluationTrainee.name ||
                    "",
                  date: new Date().toISOString().slice(0, 10),
                  type: "Day 3",
                  partName: "",
                  processName: "",
                };

                return (
                  <PracticalEvaluation
                    key={resolveTraineeId(activeEvaluationTrainee)}
                    initialDetails={defaultDetails}
                    initialRows={existingEval?.rows || null}
                    submittedMeta={existingEval}
                    readOnly={Boolean(existingEval)}
                    submitLabel="Submit Evaluation"
                    onCancel={() => setActiveEvaluationTrainee(null)}
                    onSubmit={
                      existingEval
                        ? null
                        : (payload) => {
                          const nextMap = saveTraineePracticalEvaluation(
                            activeEvaluationTrainee,
                            payload,
                            trainerActor
                          );
                          setEvaluationMap(nextMap);
                          const tName =
                            activeEvaluationTrainee.empName ||
                            activeEvaluationTrainee.name ||
                            resolveTraineeId(activeEvaluationTrainee);
                          showSuccess(
                            `Day 3 Practical Evaluation submitted for ${tName}.`
                          );
                          setActiveEvaluationTrainee(null);
                        }
                    }
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN DEPARTMENT & ONBOARDING MODAL (FOR COMPLETED TRAINEES) */}
      {assignModalOpen && assignTarget && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !assigningDept) {
              setAssignModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[680px] overflow-hidden rounded-xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 border border-sky-200 text-[#0284c7]">
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Assign Department &amp; Move to Users
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Complete mandatory employee details to promote DOJO employee into the main Users table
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

            <div className="max-h-[75vh] overflow-y-auto p-5 space-y-4">
              {/* Trainee Summary Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {assignTarget.empName || assignTarget.name || "DOJO Employee"}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Joined{" "}
                    <span className="font-semibold text-slate-700">
                      {assignTarget.joiningDate
                        ? formatDate(assignTarget.joiningDate)
                        : "Not set"}
                    </span>
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                  <CheckCircle2 size={12} />
                  Completed
                </span>
              </div>

              {assignModalError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  {assignModalError}
                </div>
              )}

              {/* Mandatory Identity & Role Fields */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Employee Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={assignForm.empName}
                    onChange={(e) => {
                      setAssignForm((prev) => ({ ...prev, empName: e.target.value }));
                      setAssignModalError("");
                    }}
                    disabled={assigningDept}
                    placeholder="Enter full name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Employee Code / Pay Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={assignForm.payCode}
                    onChange={(e) => {
                      setAssignForm((prev) => ({ ...prev, payCode: e.target.value }));
                      setAssignModalError("");
                    }}
                    disabled={assigningDept}
                    placeholder="e.g. 12345"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Card Number
                  </label>
                  <input
                    type="text"
                    value={assignForm.cardNo}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, cardNo: e.target.value }))
                    }
                    disabled={assigningDept}
                    placeholder="e.g. 00012345"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Official Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={assignForm.email}
                    onChange={(e) => {
                      setAssignForm((prev) => ({ ...prev, email: e.target.value }));
                      setAssignModalError("");
                    }}
                    disabled={assigningDept}
                    placeholder="name@company.com"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Contact Number
                  </label>
                  <input
                    type="text"
                    value={assignForm.number}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, number: e.target.value }))
                    }
                    disabled={assigningDept}
                    placeholder="Enter mobile number"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Designation / Role <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={assignForm.designation}
                      onChange={(e) => {
                        setAssignForm((prev) => ({ ...prev, designation: e.target.value }));
                        setAssignModalError("");
                      }}
                      disabled={assigningDept}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      <option value="">Select designation</option>
                      {designationOptions.map((desig) => (
                        <option key={desig} value={desig}>
                          {desig}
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
                    Reporting Manager <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={assignForm.reportingManager}
                    onChange={(e) => {
                      setAssignForm((prev) => ({
                        ...prev,
                        reportingManager: e.target.value,
                      }));
                      setAssignModalError("");
                    }}
                    disabled={assigningDept}
                    placeholder="Enter manager name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Shift <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={assignForm.shift}
                      onChange={(e) => {
                        setAssignForm((prev) => ({ ...prev, shift: e.target.value }));
                        setAssignModalError("");
                      }}
                      disabled={assigningDept}
                      className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                    >
                      <option value="">Select shift</option>
                      {SHIFT_OPTIONS.map((shiftOpt) => (
                        <option key={shiftOpt} value={shiftOpt}>
                          {shiftOpt}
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
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={assignForm.joiningDate}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, joiningDate: e.target.value }))
                    }
                    disabled={assigningDept}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Strict Cascading Plant -> Department -> Sub-Department -> Line -> Machine */}
              <div className="border-t border-slate-100 pt-3.5 space-y-3.5">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Plant <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={
                          assignForm.plantId != null && assignForm.plantId !== ""
                            ? String(assignForm.plantId)
                            : assignForm.plantLocation
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          const matchedPlant = plants.find(
                            (p) => String(p.id) === String(val) || p.name === val
                          );
                          setAssignForm((prev) => ({
                            ...prev,
                            plantId: matchedPlant?.id ?? (val || null),
                            plantLocation: matchedPlant?.name || val || "",
                            department: "",
                            departmentId: null,
                            subDepartment: "",
                            subDepartmentId: null,
                            line: "",
                            lineId: null,
                            machine: "",
                            machineId: null,
                          }));
                          setAssignModalError("");
                        }}
                        disabled={assigningDept}
                        className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
                      >
                        <option value="">
                          {loadingDropdowns && plants.length === 0
                            ? "Loading plants..."
                            : "Select plant"}
                        </option>
                        {plants.map((plant) => (
                          <option key={plant.id} value={String(plant.id)}>
                            {plant.name}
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
                      Department <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={
                          hasAssignPlant
                            ? assignForm.departmentId != null &&
                              assignForm.departmentId !== ""
                              ? String(assignForm.departmentId)
                              : assignForm.department
                            : ""
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          const deptObj = assignDeptOptions.find(
                            (d) => String(d.id) === String(val) || d.name === val
                          );
                          setAssignForm((prev) => ({
                            ...prev,
                            department: deptObj ? deptObj.name : val,
                            departmentId: deptObj ? deptObj.id : null,
                            subDepartment: "",
                            subDepartmentId: null,
                            line: "",
                            lineId: null,
                            machine: "",
                            machineId: null,
                          }));
                          setAssignModalError("");
                        }}
                        disabled={!hasAssignPlant || assigningDept}
                        className={`${inputClass} appearance-none pr-9 ${!hasAssignPlant
                          ? "bg-slate-100 opacity-50 cursor-not-allowed"
                          : "bg-white cursor-pointer"
                          }`}
                      >
                        <option value="">
                          {!hasAssignPlant
                            ? "Select Plant first"
                            : (loadingDropdowns || assignLoadingDepts) &&
                              assignDeptOptions.length === 0
                              ? "Loading departments..."
                              : "Select department"}
                        </option>
                        {assignDeptOptions.map((dept) => (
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
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Sub Department
                    </label>
                    <div className="relative">
                      <select
                        value={hasAssignDept ? assignForm.subDepartment : ""}
                        onChange={(e) => {
                          const name = e.target.value;
                          const matched = findMatchingHierarchyOption(
                            name,
                            name,
                            assignSubDeptOptions
                          );
                          setAssignForm((prev) => ({
                            ...prev,
                            subDepartment: name,
                            subDepartmentId: matched?.id ?? null,
                            line: "",
                            lineId: null,
                            machine: "",
                            machineId: null,
                          }));
                        }}
                        disabled={!hasAssignDept || assigningDept}
                        className={`${inputClass} appearance-none pr-9 ${!hasAssignDept
                          ? "bg-slate-100 opacity-50 cursor-not-allowed"
                          : "bg-white cursor-pointer"
                          }`}
                      >
                        <option value="">
                          {!hasAssignDept
                            ? "Select dept first"
                            : assignLoadingSubDepts && assignSubDeptOptions.length === 0
                              ? "Loading..."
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
                        value={hasAssignSubDept ? assignForm.line : ""}
                        onChange={(e) => {
                          const name = e.target.value;
                          const matched = findMatchingHierarchyOption(
                            name,
                            name,
                            assignLineOptions
                          );
                          setAssignForm((prev) => ({
                            ...prev,
                            line: name,
                            lineId: matched?.id ?? null,
                            machine: "",
                            machineId: null,
                          }));
                        }}
                        disabled={!hasAssignSubDept || assigningDept}
                        className={`${inputClass} appearance-none pr-9 ${!hasAssignSubDept
                          ? "bg-slate-100 opacity-50 cursor-not-allowed"
                          : "bg-white cursor-pointer"
                          }`}
                      >
                        <option value="">
                          {!hasAssignSubDept
                            ? "Select sub-dept first"
                            : assignLoadingLines && assignLineOptions.length === 0
                              ? "Loading..."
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
                        value={hasAssignLine ? assignForm.machine : ""}
                        onChange={(e) => {
                          const name = e.target.value;
                          const matched = findMatchingHierarchyOption(
                            name,
                            name,
                            assignMachineOptions
                          );
                          setAssignForm((prev) => ({
                            ...prev,
                            machine: name,
                            machineId: matched?.id ?? null,
                          }));
                        }}
                        disabled={!hasAssignLine || assigningDept}
                        className={`${inputClass} appearance-none pr-9 ${!hasAssignLine
                          ? "bg-slate-100 opacity-50 cursor-not-allowed"
                          : "bg-white cursor-pointer"
                          }`}
                      >
                        <option value="">
                          {!hasAssignLine
                            ? "Select line first"
                            : assignLoadingMachines && assignMachineOptions.length === 0
                              ? "Loading..."
                              : "Select machine"}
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
                      <span>Moving to Users...</span>
                    </>
                  ) : (
                    <>
                      <Building2 size={14} />
                      <span>Confirm &amp; Move to Users</span>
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
                {editingTrainee ? "Edit DOJO Employee" : "Add DOJO Employee"}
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
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={form.trainingStatus || "In Progress"}
                    title="Training completion is managed by the Dojo Trainer"
                    className={inputClass}
                  />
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
                  {editingTrainee ? "Save Changes" : "Save DOJO Employee"}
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
                Confirm Remove DOJO Employee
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
                from the 3-day DOJO Employee list?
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
                  Remove DOJO Employee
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

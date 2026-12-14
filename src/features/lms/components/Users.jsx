import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Search,
  Trash2,
  UploadCloud,
  Users as UsersIcon,
  X,
} from "lucide-react";
import Filters from "../../../components/Filters";
import {
  filterUsers,
  getUserDepartmentOptions,
  EMPTY_USER_FORM,
  USER_FORM_FIELDS,
  USER_COLUMNS,
  USER_DATE_KEYS,
  toDateInputValue,
  toApiDateOrNull,
  buildUserUpdatePayload,
  isUserInactive,
  getUserDisplayStatus,
  buildUsersExportRows,
  formatExportFilename,
  validateUserHierarchySubmission,
  applyUserLocalOverrides,
  USER_LOCAL_OVERRIDES_KEY,
} from "../utils/userUtils";
import { formatDate } from "../utils/operatorUtils";
import DepartmentApi from "../services/DepartmentApi";
import SubDepartmentApi from "../services/SubDepartmentApi";
import LinesApi from "../services/LinesApi";
import MachinesApi from "../services/MachinesApi";
import PlantApi from "../services/PlantApi";
import UserApi from "../services/UserApi";
import { isAuthenticated, clearSession } from "../../auth/utils/authStorage";
import {
  DOJO_TRAINEE_DESIGNATION,
  isDisabledTraineeRecord,
  isDojoTrainee,
} from "../utils/traineeUtils";
import { useToast } from "@/hooks/useToast.js";
import {
  parseExcelFile,
  exportRowsToExcel,
  inferToastType,
} from "@/utils/excelUtils";
import {
  hasHierarchySelection,
  extractHierarchyArray,
  findMatchingHierarchyOption,
  mergeUniqueHierarchyOptions,
  filterDepartmentsForPlant,
  reconcileUserHierarchyState,
} from "@/utils/hierarchyCascade";
import { useCascadingHierarchy } from "@/hooks/useCascadingHierarchy";

const ITEMS_PER_PAGE = 10;
const MAX_USERS_PAGE = 5000;

const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50";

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

// Map the backend user response onto the shape the table/form already use.
const mapUserFromApi = (user) => {
  if (!user || typeof user !== "object") return {};
  const isInactive = isUserInactive(user);
  const status = getUserDisplayStatus(user);

  return {
    id: user.id,
    plantId: user.plantId ?? user.plant_id ?? "",
    departmentId: user.departmentId ?? user.department_id ?? "",
    subDepartmentId: user.subDepartmentId ?? user.sub_department_id ?? "",
    lineId: user.lineId ?? user.line_id ?? "",
    machineId: user.machineId ?? user.machine_id ?? "",
    active: !isInactive,
    is_active: !isInactive,
    status,

    sno: user.sno ?? "",
    payCode: user.payCode ?? user.paycode ?? "",
    cardNo: user.cardNo ?? user.cardNumber ?? user.card_no ?? "",
    empName: user.empName ?? user.name ?? "",
    name: user.name ?? user.empName ?? "",
    fatherName: user.fatherName ?? "",
    dob: user.dob ?? user.date_of_birth ?? "",
    joiningDate:
      user.dateOfJoining ??
      user.date_of_joining ??
      user.joiningDate ??
      user.joining_date ??
      "",
    dateOfJoining:
      user.dateOfJoining ??
      user.date_of_joining ??
      user.joiningDate ??
      user.joining_date ??
      "",
    leavingDate: user.leavingDate ?? user.leaving_date ?? "",
    companyName: user.companyName ?? "",
    department: user.departmentName ?? user.department ?? "",
    subDepartment: user.subDepartmentName ?? user.subDepartment ?? "",
    line: user.lineName ?? user.line ?? "",
    machine: user.machineName ?? user.machine ?? "",
    shift: user.shift ?? "",
    plant: user.plantId != null ? String(user.plantId) : (user.plant ?? ""),
    plantLocation: user.plantLocation ?? "",
    grade: user.grade ?? "",
    designation: user.designation ?? "",
    category: user.category ?? "",
    gender: user.gender ?? "",
    bloodGroup: user.bloodGroup ?? "",
    maritalStatus: user.maritalStatus ?? user.maritalState ?? "",
    email: user.email ?? "",
    number: user.mobileNo ?? user.number ?? user.phone ?? "",
    isDojo: (user.isDojo === "Yes" || user.isDojo === true || user.is_dojo === true) ? "Yes" : "No",
    firstOfDate:
      user.firstOfDay ??
      user.first_of_day ??
      user.firstOfDate ??
      user.first_of_date ??
      "",
    skillLevel: user.skillLevel ?? "",
    salary: user.salary != null ? String(user.salary) : "",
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
  return applyUserLocalOverrides(list.map(mapUserFromApi)).filter(
    (u) => !isDisabledTraineeRecord(u),
  );
};

const USER_TABLE_COLUMNS = [
  { label: "SNo", key: "sno" },
  { label: "Status", key: "status" },
  ...USER_COLUMNS.filter((column) => column.key !== "sno" && column.key !== "status"),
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

const buildCreatePayload = (form, lookups = {}) => {
  const isInactive = isUserInactive(form);
  const payload = {
    payCode: String(form.payCode || "").trim(),
    cardNo: asNullable(form.cardNo),
    empName: String(form.empName || "").trim(),
    fatherName: asNullable(form.fatherName),
    dob: toApiDateOrNull(form.dob),
    dateOfJoining: toApiDateOrNull(form.joiningDate),
    leavingDate: toApiDateOrNull(form.leavingDate),
    companyName: asNullable(form.companyName),
    departmentName: asNullable(form.department),
    subDepartmentName: asNullable(form.subDepartment),
    lineName: asNullable(form.line),
    machineName: asNullable(form.machine),
    shift: asNullable(form.shift),
    plantLocation: asNullable(form.plantLocation),
    grade: asNullable(form.grade),
    designation: asNullable(form.designation),
    category: asNullable(form.category),
    gender: asNullable(form.gender),
    bloodGroup: asNullable(form.bloodGroup),
    maritalStatus: asNullable(form.maritalStatus),
    mobileNo: asNullable(form.number),
    isDojo: form.isDojo === "Yes",
    firstOfDay: toApiDateOrNull(form.firstOfDate),
    skillLevel: asNullable(form.skillLevel),
    salary: asNullable(form.salary) === null ? null : Number(form.salary),
    active: !isInactive,
  };

  const emailStr = String(form.email || "").trim();
  if (emailStr && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
    payload.email = emailStr;
  }

  const plantId =
    form.plantId != null && form.plantId !== ""
      ? Number(form.plantId)
      : Number(form.plant);
  if (asNullable(form.plantId ?? form.plant) !== null && Number.isFinite(plantId)) {
    payload.plantId = plantId;
  } else if (form.plantLocation) {
    const matchedPlant = lookups.plants?.find(
      (p) =>
        String(p.id) === String(form.plantLocation) ||
        p.name === form.plantLocation ||
        p.raw?.plantName === form.plantLocation,
    );
    if (matchedPlant?.id != null && Number.isFinite(Number(matchedPlant.id))) {
      payload.plantId = Number(matchedPlant.id);
    }
  }

  const matchedPlantLoc = lookups.plants?.find(
    (p) =>
      String(p.id) === String(payload.plantId) ||
      String(p.id) === String(form.plantLocation) ||
      p.name === form.plantLocation ||
      p.raw?.plantName === form.plantLocation,
  );
  if (matchedPlantLoc) {
    payload.plantLocation =
      matchedPlantLoc.raw?.plantLocation || matchedPlantLoc.name;
  }

  const hasPlantSelection =
    hasHierarchySelection(payload.plantId) ||
    hasHierarchySelection(form.plantLocation);

  const deptMatch = hasPlantSelection
    ? findMatchingHierarchyOption(
      form.departmentId,
      form.department,
      lookups.departments,
    )
    : null;
  const deptId = form.departmentId ?? deptMatch?.id;
  if (
    hasPlantSelection &&
    hasHierarchySelection(form.department) &&
    hasHierarchySelection(deptId) &&
    Number.isFinite(Number(deptId))
  ) {
    payload.departmentId = Number(deptId);
  } else if (!hasPlantSelection) {
    payload.departmentName = null;
  }

  const subDeptMatch =
    hasPlantSelection && hasHierarchySelection(form.department)
      ? findMatchingHierarchyOption(
        form.subDepartmentId,
        form.subDepartment,
        lookups.subDepartments,
      )
      : null;
  const subDeptId = form.subDepartmentId ?? subDeptMatch?.id;
  if (
    hasPlantSelection &&
    hasHierarchySelection(form.department) &&
    hasHierarchySelection(subDeptId) &&
    Number.isFinite(Number(subDeptId))
  ) {
    payload.subDepartmentId = Number(subDeptId);
  } else if (!hasPlantSelection || !hasHierarchySelection(form.department)) {
    payload.subDepartmentName = null;
  }

  const lineMatch =
    hasPlantSelection &&
      hasHierarchySelection(form.department) &&
      hasHierarchySelection(form.subDepartment)
      ? findMatchingHierarchyOption(
        form.lineId,
        form.line,
        lookups.lines,
      )
      : null;
  const lineId = form.lineId ?? lineMatch?.id;
  if (
    hasPlantSelection &&
    hasHierarchySelection(form.department) &&
    hasHierarchySelection(form.subDepartment) &&
    hasHierarchySelection(lineId) &&
    Number.isFinite(Number(lineId))
  ) {
    payload.lineId = Number(lineId);
  } else if (
    !hasPlantSelection ||
    !hasHierarchySelection(form.department) ||
    !hasHierarchySelection(form.subDepartment)
  ) {
    payload.lineName = null;
  }

  const machineMatch =
    hasPlantSelection &&
      hasHierarchySelection(form.department) &&
      hasHierarchySelection(form.subDepartment) &&
      hasHierarchySelection(form.line)
      ? findMatchingHierarchyOption(
        form.machineId,
        form.machine,
        lookups.machines,
      )
      : null;
  const machineId = form.machineId ?? machineMatch?.id;
  if (
    hasPlantSelection &&
    hasHierarchySelection(form.department) &&
    hasHierarchySelection(form.subDepartment) &&
    hasHierarchySelection(form.line) &&
    hasHierarchySelection(machineId) &&
    Number.isFinite(Number(machineId))
  ) {
    payload.machineId = Number(machineId);
  } else if (
    !hasPlantSelection ||
    !hasHierarchySelection(form.department) ||
    !hasHierarchySelection(form.subDepartment) ||
    !hasHierarchySelection(form.line)
  ) {
    payload.machineName = null;
  }

  const password = asNullable(form.password);
  if (password !== null) payload.password = password;

  return payload;
};

const buildUpdatePayload = (form, lookups = {}) => {
  const isInactive = isUserInactive(form);
  const cleanEmpName = String(form.empName || "").trim();
  const cleanPayCode = asNullable(form.payCode);
  const cleanEmail = String(form.email || "").trim();
  const cleanDob = toApiDateOrNull(form.dob);
  const cleanJoiningDate = toApiDateOrNull(form.joiningDate);
  const cleanLeavingDate = toApiDateOrNull(form.leavingDate);
  const cleanFirstOfDay = toApiDateOrNull(form.firstOfDate);
  const cleanNumber = asNullable(form.number);

  const payload = {
    payCode: cleanPayCode,
    cardNo: asNullable(form.cardNo),
    empName: cleanEmpName,
    fatherName: asNullable(form.fatherName),
    dob: cleanDob,
    dateOfJoining: cleanJoiningDate,
    leavingDate: cleanLeavingDate,
    companyName: asNullable(form.companyName),
    departmentName: asNullable(form.department),
    subDepartmentName: asNullable(form.subDepartment),
    lineName: asNullable(form.line),
    machineName: asNullable(form.machine),
    shift: asNullable(form.shift),
    plantLocation: asNullable(form.plantLocation),
    grade: asNullable(form.grade),
    designation: asNullable(form.designation),
    category: asNullable(form.category),
    gender: asNullable(form.gender),
    bloodGroup: asNullable(form.bloodGroup),
    maritalStatus: asNullable(form.maritalStatus),
    mobileNo: cleanNumber,
    isDojo: form.isDojo === "Yes",
    firstOfDay: cleanFirstOfDay,
    skillLevel: asNullable(form.skillLevel),
    salary: asNullable(form.salary) === null ? null : Number(form.salary),
    active: !isInactive,
  };

  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    payload.email = cleanEmail;
  }

  const plantId =
    form.plantId != null && form.plantId !== ""
      ? Number(form.plantId)
      : Number(form.plant);
  if (asNullable(form.plantId ?? form.plant) !== null && Number.isFinite(plantId)) {
    payload.plantId = plantId;
  } else if (form.plantLocation) {
    const matchedPlant = lookups.plants?.find(
      (p) =>
        String(p.id) === String(form.plantLocation) ||
        p.name === form.plantLocation ||
        p.raw?.plantName === form.plantLocation,
    );
    if (matchedPlant?.id != null && Number.isFinite(Number(matchedPlant.id))) {
      payload.plantId = Number(matchedPlant.id);
    }
  }

  const matchedPlantLoc = lookups.plants?.find(
    (p) =>
      String(p.id) === String(payload.plantId) ||
      String(p.id) === String(form.plantLocation) ||
      p.name === form.plantLocation ||
      p.raw?.plantName === form.plantLocation,
  );
  if (matchedPlantLoc) {
    payload.plantLocation =
      matchedPlantLoc.raw?.plantLocation || matchedPlantLoc.name;
  }

  const hasPlantSelection =
    hasHierarchySelection(payload.plantId) ||
    hasHierarchySelection(form.plantLocation);

  if (!hasPlantSelection || !hasHierarchySelection(form.department)) {
    payload.departmentName = null;
    payload.departmentId = null;
  } else {
    const deptMatch = findMatchingHierarchyOption(
      form.departmentId,
      form.department,
      lookups.departments,
    );
    const deptId = form.departmentId ?? deptMatch?.id;
    if (hasHierarchySelection(deptId) && Number.isFinite(Number(deptId))) {
      payload.departmentId = Number(deptId);
    }
  }

  if (
    !hasPlantSelection ||
    !hasHierarchySelection(form.department) ||
    !hasHierarchySelection(form.subDepartment)
  ) {
    payload.subDepartmentName = null;
    payload.subDepartmentId = null;
  } else {
    const subDeptMatch = findMatchingHierarchyOption(
      form.subDepartmentId,
      form.subDepartment,
      lookups.subDepartments,
    );
    const subDeptId = form.subDepartmentId ?? subDeptMatch?.id;
    if (hasHierarchySelection(subDeptId) && Number.isFinite(Number(subDeptId))) {
      payload.subDepartmentId = Number(subDeptId);
    }
  }

  if (
    !hasPlantSelection ||
    !hasHierarchySelection(form.department) ||
    !hasHierarchySelection(form.subDepartment) ||
    !hasHierarchySelection(form.line)
  ) {
    payload.lineName = null;
    payload.lineId = null;
  } else {
    const lineMatch = findMatchingHierarchyOption(
      form.lineId,
      form.line,
      lookups.lines,
    );
    const lineId = form.lineId ?? lineMatch?.id;
    if (hasHierarchySelection(lineId) && Number.isFinite(Number(lineId))) {
      payload.lineId = Number(lineId);
    }
  }

  if (
    !hasPlantSelection ||
    !hasHierarchySelection(form.department) ||
    !hasHierarchySelection(form.subDepartment) ||
    !hasHierarchySelection(form.line) ||
    !hasHierarchySelection(form.machine)
  ) {
    payload.machineName = null;
    payload.machineId = null;
  } else {
    const machineMatch = findMatchingHierarchyOption(
      form.machineId,
      form.machine,
      lookups.machines,
    );
    const machineId = form.machineId ?? machineMatch?.id;
    if (hasHierarchySelection(machineId) && Number.isFinite(Number(machineId))) {
      payload.machineId = Number(machineId);
    }
  }

  const password = asNullable(form.password);
  if (password !== null) payload.password = password;

  return buildUserUpdatePayload(payload);
};

const Users = ({ users: propUsers, setUsers: propSetUsers }) => {
  const navigate = useNavigate();

  const [localUsers, setLocalUsers] = useState([]);

  const users = propUsers ?? localUsers;
  const setUsers = propSetUsers ?? setLocalUsers;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [filterValues, setFilterValues] = useState({});
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_USER_FORM);
  const [showPassword, setShowPassword] = useState(false);

  const { showToast: pushGlobalToast, showSuccess, showError } = useToast();

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fileInputRef = useRef(null);

  const [departments, setDepartments] = useState([]);
  const [subDepartments, setSubDepartments] = useState([]);
  const [lines, setLines] = useState([]);
  const [machines, setMachines] = useState([]);
  const [plants, setPlants] = useState([]);
  const [shifts, _setShifts] = useState([]);
  const [loadingDropdowns, setLoadingDropdowns] = useState(false);
  const [loadingPlants, setLoadingPlants] = useState(false);
  const [plantsError, setPlantsError] = useState("");

  /* ===================== LOAD DROPDOWNS FROM API ===================== */

  const fetchPlants = useCallback(async () => {
    setLoadingPlants(true);
    setPlantsError("");
    try {
      const res = await PlantApi.getPlants();
      const list = normalizeList(res?.data, [
        "plantLocation",
        "plantName",
        "name",
        "plant_name",
        "location",
      ]);
      setPlants(list);
      return list;
    } catch (err) {
      const message =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "Failed to load plants";
      setPlantsError(message);
      console.error("Failed to load plants:", err);
      return [];
    } finally {
      setLoadingPlants(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchDropdowns = async () => {
      setLoadingDropdowns(true);
      try {
        const [deptRes, subDeptRes, lineRes, machRes, plantRes] =
          await Promise.allSettled([
            DepartmentApi.getDepartments(),
            SubDepartmentApi.getSubDepartments(),
            LinesApi.getLines(),
            MachinesApi.getMachines(),
            PlantApi.getPlants(),
          ]);

        if (!cancelled) {
          const loadedPlants =
            plantRes.status === "fulfilled"
              ? normalizeList(plantRes.value?.data, [
                "plantLocation",
                "plantName",
                "name",
                "plant_name",
                "location",
              ])
              : [];
          if (plantRes.status === "fulfilled") {
            setPlants(loadedPlants);
            setPlantsError("");
            setForm((prev) => {
              if (
                !hasHierarchySelection(prev.plantId) &&
                !hasHierarchySelection(prev.plantLocation) &&
                !hasHierarchySelection(prev.plant)
              ) {
                return prev;
              }
              const matchedPlant = findMatchingHierarchyOption(
                prev.plantId,
                prev.plantLocation || prev.plant,
                loadedPlants,
              );
              if (!matchedPlant) return prev;
              const label =
                matchedPlant.raw?.plantLocation || matchedPlant.name;
              if (
                String(prev.plantId) === String(matchedPlant.id) &&
                prev.plantLocation === label
              ) {
                return prev;
              }
              return {
                ...prev,
                plantId: matchedPlant.id,
                plantLocation: label,
                plant: String(matchedPlant.id),
              };
            });
          } else {
            console.error("Failed to load plants:", plantRes.reason);
            setPlantsError(
              plantRes.reason?.response?.data?.detail ||
              plantRes.reason?.response?.data?.message ||
              "Failed to load plant locations",
            );
          }

          if (deptRes.status === "fulfilled") {
            const loadedDepartments = normalizeList(deptRes.value?.data, [
              "departmentName",
              "name",
              "department_name",
            ]);
            setDepartments(loadedDepartments);
            // If Edit User modal is already open before departments finished loading, align department name/id within the chosen plant
            setForm((prev) => {
              if (
                (!hasHierarchySelection(prev.plantId) &&
                  !hasHierarchySelection(prev.plantLocation)) ||
                (!hasHierarchySelection(prev.department) &&
                  !hasHierarchySelection(prev.departmentId))
              ) {
                return prev;
              }
              const scopedList = loadedDepartments.some(
                (d) =>
                  hasHierarchySelection(d.plantId) ||
                  hasHierarchySelection(d.raw?.plantId) ||
                  hasHierarchySelection(d.raw?.plantName),
              )
                ? filterDepartmentsForPlant(
                  loadedDepartments,
                  prev.plantId ?? prev.plantLocation,
                  loadedPlants,
                  { fromScopedEndpoint: false },
                )
                : loadedDepartments;
              const matched = findMatchingHierarchyOption(
                prev.departmentId,
                prev.department,
                scopedList,
              );
              if (
                !matched ||
                (prev.department === matched.name &&
                  String(prev.departmentId) === String(matched.id))
              ) {
                return prev;
              }
              return {
                ...prev,
                department: matched.name,
                departmentId: matched.id,
              };
            });
          }
          if (subDeptRes.status === "fulfilled") {
            setSubDepartments(
              normalizeList(subDeptRes.value?.data, [
                "subDepartmentName",
                "name",
                "sub_department_name",
              ]),
            );
          }
          if (lineRes.status === "fulfilled") {
            setLines(
              normalizeList(lineRes.value?.data, [
                "lineName",
                "name",
                "line_name",
              ]),
            );
          }
          if (machRes.status === "fulfilled") {
            setMachines(
              normalizeList(machRes.value?.data, [
                "machineName",
                "name",
                "machine_name",
              ]),
            );
          }
        }
      } catch (err) {
        console.error("Failed to load form dropdown data:", err);
      } finally {
        if (!cancelled) {
          setLoadingDropdowns(false);
          setLoadingPlants(false);
        }
      }
    };

    fetchDropdowns();

    return () => {
      cancelled = true;
    };
  }, []);

  const modalPlantFetchAttemptedRef = useRef(false);

  // Fetch plants when form modal opens if they have not yet been loaded (at most once per modal open)
  useEffect(() => {
    if (!formModalOpen) {
      modalPlantFetchAttemptedRef.current = false;
      return;
    }

    let cancelled = false;

    if (
      !modalPlantFetchAttemptedRef.current &&
      plants.length === 0 &&
      !loadingPlants &&
      !loadingDropdowns
    ) {
      modalPlantFetchAttemptedRef.current = true;
      const load = async () => {
        if (!cancelled) await fetchPlants();
      };
      load();
    }

    return () => {
      cancelled = true;
    };
  }, [formModalOpen, plants.length, loadingPlants, loadingDropdowns, fetchPlants]);

  const shiftOptions = useMemo(() => {
    return shifts
      .map((s) => (typeof s === "string" ? s : s.name ?? s.shiftName ?? ""))
      .filter(Boolean);
  }, [shifts]);

  const handleModalOptionsResolved = useCallback((level, options) => {
    if (!Array.isArray(options) || options.length === 0) return;

    setForm((prev) => {
      if (level === "department") {
        if (
          !hasHierarchySelection(prev.department) &&
          !hasHierarchySelection(prev.departmentId)
        ) {
          return prev;
        }
        const matched = findMatchingHierarchyOption(
          prev.departmentId,
          prev.department,
          options,
        );
        if (
          !matched ||
          (prev.department === matched.name &&
            String(prev.departmentId) === String(matched.id))
        ) {
          return prev;
        }
        return {
          ...prev,
          department: matched.name,
          departmentId: matched.id,
        };
      }

      if (level === "subDepartment") {
        if (
          !hasHierarchySelection(prev.subDepartment) &&
          !hasHierarchySelection(prev.subDepartmentId)
        ) {
          return prev;
        }
        const matched = findMatchingHierarchyOption(
          prev.subDepartmentId,
          prev.subDepartment,
          options,
        );
        if (
          !matched ||
          (prev.subDepartment === matched.name &&
            String(prev.subDepartmentId) === String(matched.id))
        ) {
          return prev;
        }
        return {
          ...prev,
          subDepartment: matched.name,
          subDepartmentId: matched.id,
        };
      }

      if (level === "line") {
        if (
          !hasHierarchySelection(prev.line) &&
          !hasHierarchySelection(prev.lineId)
        ) {
          return prev;
        }
        const matched = findMatchingHierarchyOption(
          prev.lineId,
          prev.line,
          options,
        );
        if (
          !matched ||
          (prev.line === matched.name &&
            String(prev.lineId) === String(matched.id))
        ) {
          return prev;
        }
        return {
          ...prev,
          line: matched.name,
          lineId: matched.id,
        };
      }

      if (level === "machine") {
        if (
          !hasHierarchySelection(prev.machine) &&
          !hasHierarchySelection(prev.machineId)
        ) {
          return prev;
        }
        const matched = findMatchingHierarchyOption(
          prev.machineId,
          prev.machine,
          options,
        );
        if (
          !matched ||
          (prev.machine === matched.name &&
            String(prev.machineId) === String(matched.id))
        ) {
          return prev;
        }
        return {
          ...prev,
          machine: matched.name,
          machineId: matched.id,
        };
      }

      return prev;
    });
  }, []);

  const {
    hasPlant: modalHasPlant,
    hasDept: modalHasDept,
    hasSubDept: modalHasSubDept,
    hasLine: modalHasLine,
    departmentOptions: modalDepartmentOptions,
    subDepartmentOptions: modalSubDepartmentOptions,
    lineOptions: modalLineOptions,
    machineOptions: modalMachineOptions,
    loadingDepartments: modalLoadingDepts,
    loadingSubDepartments: modalLoadingSubDepts,
    loadingLines: modalLoadingLines,
    loadingMachines: modalLoadingMachines,
  } = useCascadingHierarchy({
    enabled: formModalOpen,
    requirePlant: true,
    plant: form.plantLocation,
    plantId: form.plantId,
    plants,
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
    onOptionsResolved: handleModalOptionsResolved,
  });

  const showToast = useCallback(
    (message, type) => {
      pushGlobalToast(message, type || inferToastType(message));
    },
    [pushGlobalToast],
  );

  /* ===================== LOAD USERS FROM API ===================== */

  useEffect(() => {
    let cancelled = false;

    const fetchUsers = async () => {
      setLoading(true);
      setLoadError("");

      try {
        const response = await UserApi.getUsers({ limit: MAX_USERS_PAGE });
        if (!cancelled) {
          setUsers(mapUsersFromApi(response.data));
        }
      } catch (error) {
        if (!cancelled) {
          if (error?.response?.status === 401) {
            clearSession();
            setLoadError("Access Denied: You have to login first.");
            navigate("/");
            return;
          }
          const localOnlyUsers = applyUserLocalOverrides([]).filter(
            (u) => !isDisabledTraineeRecord(u),
          );
          setUsers(localOnlyUsers);
          if (localOnlyUsers.length === 0) {
            setLoadError(
              getApiErrorMessage(error, "Unable to load users. Please try again."),
            );
          }
        }
        console.error("Get users API error:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [reloadKey, setUsers, navigate]);

  const refreshUsers = useCallback(async () => {
    try {
      const response = await UserApi.getUsers({ limit: MAX_USERS_PAGE });
      const apiUsers = mapUsersFromApi(response.data);
      setLoadError("");
      setUsers(apiUsers);
      return true;
    } catch (error) {
      console.error("Refresh users error:", error);
      setLoadError(
        getApiErrorMessage(error, "Unable to reload users. Please try again."),
      );
      return false;
    }
  }, [setUsers]);

  // Sync via live backend re-fetch when cross-page role/user events fire
  useEffect(() => {
    const handleRoleSync = () => {
      refreshUsers();
    };

    const handleUserUpdated = (event) => {
      const detail = event?.detail;
      if (detail && isDisabledTraineeRecord(detail)) {
        setUsers((prev) =>
          prev.filter((u) => {
            const dId = detail.id != null ? String(detail.id) : "";
            const dPay = detail.payCode ? String(detail.payCode).trim().toLowerCase() : "";
            const uPay = String(u.payCode || "").trim().toLowerCase();
            return !(
              (dId && String(u.id) === dId) ||
              (dPay && uPay === dPay)
            );
          }),
        );
        return;
      }
      if (detail && detail._localAdded) {
        setUsers((prev) => {
          const dId = detail.id != null ? String(detail.id) : "";
          const dPay = detail.payCode ? String(detail.payCode).trim().toLowerCase() : "";
          const dPrevPay = detail.previousPayCode
            ? String(detail.previousPayCode).trim().toLowerCase()
            : "";
          const dEmail = detail.email ? String(detail.email).trim().toLowerCase() : "";
          const dName = (detail.empName || detail.name || "").trim().toLowerCase();

          const matchIdx = prev.findIndex((u) => {
            const uPay = String(u.payCode || "").trim().toLowerCase();
            const uEmail = String(u.email || "").trim().toLowerCase();
            const uName = (u.empName || u.name || "").trim().toLowerCase();
            return (
              (dId && String(u.id) === dId) ||
              (dPay && uPay === dPay) ||
              (dPrevPay && uPay === dPrevPay) ||
              (dEmail && uEmail === dEmail) ||
              (dName && uName === dName)
            );
          });

          if (matchIdx !== -1) {
            return prev.map((u, idx) =>
              idx === matchIdx ? { ...u, ...detail, id: u.id ?? detail.id, sno: u.sno } : u
            );
          }
          return [{ ...detail, sno: 1 }, ...prev];
        });
        return;
      }
      refreshUsers();
    };

    const handleStorageSync = (e) => {
      if (e.key === USER_LOCAL_OVERRIDES_KEY) {
        refreshUsers();
      }
    };

    window.addEventListener("ntf:user-role-updated", handleRoleSync);
    window.addEventListener("ntf:user-updated", handleUserUpdated);
    window.addEventListener("storage", handleStorageSync);

    return () => {
      window.removeEventListener("ntf:user-role-updated", handleRoleSync);
      window.removeEventListener("ntf:user-updated", handleUserUpdated);
      window.removeEventListener("storage", handleStorageSync);
    };
  }, [refreshUsers, setUsers]);

  /* ===================== UPLOAD EXCEL ===================== */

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
      await parseExcelFile(file, {
        allowedExtensions: [".xlsx", ".xls", ".csv"],
      });

      const formData = new FormData();
      formData.append("file", file);

      const response = await UserApi.uploadExcel(formData);
      const summary = response.data || {};

      setFilterValues({});
      setSearch("");
      setCurrentPage(1);
      await refreshUsers();
      showSuccess(
        `Excel uploaded successfully! ${summary.inserted ?? 0} added, ${summary.updated ?? 0
        } updated.`,
      );
    } catch (error) {
      if (error?.code === "ECONNABORTED") {
        showError("Upload timed out. Please try again.");
      } else if (error?.response?.status === 401) {
        clearSession();
        showError(
          getApiErrorMessage(error, "Access Denied: You have to login first."),
        );
        setTimeout(() => navigate("/"), 1500);
      } else {
        showError(
          error?.response
            ? getApiErrorMessage(error, "Failed to import the Excel file.")
            : error?.message || "Failed to import the Excel file.",
        );
      }
      console.error("Excel upload API error:", error);
    } finally {
      setUploading(false);
      setLoading(false);
      if (event?.target) {
        event.target.value = "";
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  /* ===================== DOWNLOAD EXCEL ===================== */

  const handleDownloadExcel = async () => {
    if (downloading || uploading || loading) return;

    if (!tableRows || tableRows.length === 0) {
      showError("No users available to export.");
      return;
    }

    setDownloading(true);
    try {
      const exportRows = buildUsersExportRows(tableRows, USER_COLUMNS);
      const fileName = formatExportFilename("users_list");
      const result = await exportRowsToExcel({
        rows: exportRows,
        sheetName: "Users",
        fileName,
      });

      showSuccess(
        `Excel downloaded successfully! Exported ${result.count} ${result.count === 1 ? "user" : "users"
        } to ${result.fileName}.`,
      );
    } catch (error) {
      console.error("Excel export error:", error);
      showError(error?.message || "Failed to export users to Excel. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  /* ===================== TABLE DATA & PAGINATION ===================== */

  const _departmentOptions = getUserDepartmentOptions(users);

  const tableRows = filterUsers(users, {
    search,
    ...filterValues,
  });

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

  /* ===================== FORM MODAL ===================== */

  const setFormField = (key) => (event) => {
    setForm((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));
  };

  const openAddModal = () => {
    setEditingUser(null);

    const formWithSno = {
      ...EMPTY_USER_FORM,
      sno: users.length + 1,
      empName: "",
      email: "",
      status: "Active",
      active: true,
      department: "",
      departmentId: null,
      subDepartment: "",
      subDepartmentId: null,
      line: "",
      lineId: null,
      machine: "",
      machineId: null,
      shift: "",
      shiftId: null,
      plant: "",
      plantId: null,
      plantLocation: "",
    };

    setForm(formWithSno);
    setFormError("");
    setShowPassword(false);
    setFormModalOpen(true);
    if (plants.length === 0 && !loadingPlants && !loadingDropdowns) {
      fetchPlants();
    }
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    const isInactive = isUserInactive(user);
    const currentStatus = isInactive ? "Inactive" : "Active";

    // Pre-populate Plant first, then reconcile Department -> Sub-Department -> Line -> Machine
    const matchedDeptMeta =
      !hasHierarchySelection(user.plantLocation) &&
        !hasHierarchySelection(user.plantName) &&
        !hasHierarchySelection(user.plant) &&
        !hasHierarchySelection(user.plantId)
        ? findMatchingHierarchyOption(user.departmentId, user.department, departments)
        : null;

    const initialPlantId = hasHierarchySelection(user.plantId)
      ? user.plantId
      : matchedDeptMeta?.option?.plantId ??
      matchedDeptMeta?.option?.raw?.plantId ??
      null;
    const initialPlantLocation =
      user.plantLocation ||
      user.plantName ||
      matchedDeptMeta?.option?.plantName ||
      matchedDeptMeta?.option?.raw?.plantName ||
      "";
    const initialPlantKey = hasHierarchySelection(initialPlantId)
      ? initialPlantId
      : initialPlantLocation || user.plant || "";

    const hasDeptPlantMeta = departments.some(
      (d) =>
        hasHierarchySelection(d.plantId) ||
        hasHierarchySelection(d.raw?.plantId) ||
        hasHierarchySelection(d.raw?.plantName),
    );
    const scopedInitialDepts =
      hasHierarchySelection(initialPlantKey) && hasDeptPlantMeta
        ? filterDepartmentsForPlant(departments, initialPlantKey, plants, {
          fromScopedEndpoint: false,
        })
        : departments;

    const reconciledHierarchy = reconcileUserHierarchyState(
      {
        ...user,
        plantId: initialPlantId,
        plantLocation: initialPlantLocation,
        plant: hasHierarchySelection(initialPlantId)
          ? String(initialPlantId)
          : user.plant || "",
      },
      {
        plants,
        departments: scopedInitialDepts,
        subDepartments,
        lines,
        machines,
        requirePlant: true,
      },
    );

    setForm({
      ...EMPTY_USER_FORM,
      ...user,
      empName: user.empName || user.name || "",
      payCode: user.payCode || user.paycode || "",
      cardNo: user.cardNo || "",
      fatherName: user.fatherName || "",
      dob: toDateInputValue(user.dob || user.date_of_birth || ""),
      joiningDate: toDateInputValue(
        user.joiningDate || user.dateOfJoining || user.date_of_joining || user.joining_date || "",
      ),
      leavingDate: toDateInputValue(user.leavingDate || user.leaving_date || ""),
      companyName: user.companyName || "",
      department: reconciledHierarchy.department,
      departmentId: reconciledHierarchy.departmentId,
      subDepartment: reconciledHierarchy.subDepartment,
      subDepartmentId: reconciledHierarchy.subDepartmentId,
      line: reconciledHierarchy.line,
      lineId: reconciledHierarchy.lineId,
      machine: reconciledHierarchy.machine,
      machineId: reconciledHierarchy.machineId,
      shift: user.shift || "",
      plant: reconciledHierarchy.plant,
      plantLocation: reconciledHierarchy.plantLocation,
      grade: user.grade || "",
      designation: user.designation || "",
      category: user.category || "",
      gender: user.gender || "",
      bloodGroup: user.bloodGroup || "",
      maritalStatus: user.maritalStatus || user.maritalState || "",
      email: user.email || "",
      number: user.number || user.mobileNo || user.phone || "",
      isDojo: (user.isDojo === "Yes" || user.isDojo === true || user.is_dojo === true) ? "Yes" : "No",
      firstOfDate: toDateInputValue(
        user.firstOfDate || user.firstOfDay || user.first_of_date || user.first_of_day || "",
      ),
      skillLevel: user.skillLevel || "",
      salary: user.salary != null ? String(user.salary) : "",
      status: currentStatus,
      active: !isInactive,
      is_active: !isInactive,
      shiftId: user.shiftId ?? null,
      plantId: reconciledHierarchy.plantId,
      password: "",
    });
    setFormError("");
    setShowPassword(false);
    setFormModalOpen(true);
    if (plants.length === 0 && !loadingPlants && !loadingDropdowns) {
      fetchPlants();
    }
  };

  const handleViewUser = (user) => {
    navigate(`/lms/user/${user.id}`);
  };

  const handleSubmit = async () => {
    if (saving) return;

    if (!isAuthenticated()) {
      showToast("Access Denied: You have to login first.");
      navigate("/");
      return;
    }

    const empName = form.empName?.trim();
    const isTraineeDesignation = isDojoTrainee(form);
    let payCode = form.payCode?.trim() || "";
    if (isTraineeDesignation && payCode) {
      const withoutPrefix = payCode.replace(/^trn[-_\s]*/i, "");
      payCode = `TRN${withoutPrefix}`;
    }
    const email = form.email?.trim();
    const skillLevel =
      isTraineeDesignation && !editingUser
        ? form.skillLevel?.trim() || "Level 0"
        : form.skillLevel;
    const nextForm = { ...form, empName, email, payCode, skillLevel };

    if (!empName) {
      showToast("Please enter employee name.");
      return;
    }

    if (!editingUser && !payCode) {
      showToast("Please enter pay code.");
      return;
    }

    const hierarchyValidationError = validateUserHierarchySubmission(nextForm, {
      modalDepartmentOptions,
      modalLoadingDepts,
    });
    if (hierarchyValidationError) {
      setFormError(hierarchyValidationError);
      showToast(hierarchyValidationError);
      return;
    }

    // Enforce at most one active Supervisor per Department
    if (
      String(nextForm.designation || "").trim().toLowerCase() === "supervisor" &&
      !isUserInactive(nextForm)
    ) {
      const targetDeptName = String(
        nextForm.department || nextForm.departmentName || "",
      )
        .trim()
        .toLowerCase();
      const targetDeptId =
        nextForm.departmentId != null && String(nextForm.departmentId).trim() !== ""
          ? String(nextForm.departmentId).trim()
          : "";

      if (targetDeptName || targetDeptId) {
        let storedUsersV2 = [];
        try {
          const rawV2 = localStorage.getItem("lms_users_v2");
          const parsedV2 = rawV2 ? JSON.parse(rawV2) : [];
          if (Array.isArray(parsedV2)) storedUsersV2 = parsedV2;
        } catch {
          storedUsersV2 = [];
        }

        const editingIdStr =
          editingUser?.id != null ? String(editingUser.id).trim() : "";
        const editingPayStr = editingUser?.payCode
          ? String(editingUser.payCode).trim().toLowerCase()
          : "";

        const existingSupervisor = [...users, ...storedUsersV2].find((u) => {
          if (!u || typeof u !== "object") return false;
          if (isUserInactive(u) || isDisabledTraineeRecord(u)) return false;

          const uIdStr = u.id != null ? String(u.id).trim() : "";
          const uPayStr = u.payCode ? String(u.payCode).trim().toLowerCase() : "";
          if (
            (editingIdStr && uIdStr === editingIdStr) ||
            (editingPayStr && uPayStr === editingPayStr)
          ) {
            return false;
          }

          if (String(u.designation || "").trim().toLowerCase() !== "supervisor") {
            return false;
          }

          const uDeptName = String(u.department || u.departmentName || "")
            .trim()
            .toLowerCase();
          const uDeptId =
            u.departmentId != null && String(u.departmentId).trim() !== ""
              ? String(u.departmentId).trim()
              : "";

          return (
            (targetDeptName && uDeptName && uDeptName === targetDeptName) ||
            (targetDeptId && uDeptId && uDeptId === targetDeptId)
          );
        });

        if (existingSupervisor) {
          const msg =
            "A Supervisor is already assigned to this department. Only one Supervisor is allowed per department.";
          setFormError(msg);
          showToast(msg);
          return;
        }
      }
    }

    setFormError("");
    setSaving(true);

    try {
      const lookups = {
        departments: modalHasPlant ? modalDepartmentOptions : [],
        subDepartments: mergeUniqueHierarchyOptions(
          modalSubDepartmentOptions,
          subDepartments,
        ),
        lines: mergeUniqueHierarchyOptions(modalLineOptions, lines),
        machines: mergeUniqueHierarchyOptions(modalMachineOptions, machines),
        plants,
        shifts,
      };

      if (editingUser) {
        const payload = buildUpdatePayload(nextForm, lookups);
        const response = await UserApi.updateUser(editingUser.id, payload);
        const rawUpdated =
          response?.data?.user ?? response?.data?.data ?? response?.data;
        const apiUser = rawUpdated ? mapUserFromApi(rawUpdated) : null;

        if (apiUser && apiUser.id != null) {
          setUsers((prevUsers) =>
            prevUsers.map((u) =>
              String(u.id) === String(editingUser.id)
                ? { ...apiUser, sno: u.sno || apiUser.sno }
                : u,
            ),
          );
        }

        if (apiUser) {
          window.dispatchEvent(
            new CustomEvent("ntf:user-updated", {
              detail: apiUser,
            }),
          );
        }

        setFormModalOpen(false);
        setEditingUser(null);
        showToast("User updated successfully.");
        await refreshUsers();
      } else {
        const payload = buildCreatePayload(nextForm, lookups);
        const response = await UserApi.createUser(payload);
        const rawCreated =
          response?.data?.user ?? response?.data?.data ?? response?.data;
        const apiUser = rawCreated ? mapUserFromApi(rawCreated) : null;

        if (apiUser) {
          window.dispatchEvent(
            new CustomEvent("ntf:user-updated", {
              detail: apiUser,
            }),
          );
        }

        setFormModalOpen(false);
        showToast("User added successfully.");
        await refreshUsers();
      }

      setFormModalOpen(false);
    } catch (error) {
      if (error?.response?.status === 401) {
        clearSession();
        showToast(
          getApiErrorMessage(error, "Access Denied: You have to login first."),
        );
        setTimeout(() => navigate("/"), 1500);
      } else {
        showToast(
          getApiErrorMessage(error, "Failed to save the user. Please try again."),
        );
      }
      console.error("Save user API error:", error);
    } finally {
      setSaving(false);
    }
  };

  /* ===================== DELETE ===================== */

  const openDeleteModal = (user) => {
    setDeleteTarget(user);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget || saving) return;

    if (!isAuthenticated()) {
      showToast("Access Denied: You have to login first.");
      navigate("/");
      return;
    }

    setSaving(true);

    try {
      const response = await UserApi.deleteUser(deleteTarget.id);

      // Immediately mark user as Inactive in local state so the table reflects the status right away
      setUsers((prevUsers) =>
        prevUsers.map((u) => {
          const isMatch =
            (u.id != null && deleteTarget.id != null && String(u.id) === String(deleteTarget.id)) ||
            (u.payCode && deleteTarget.payCode && String(u.payCode) === String(deleteTarget.payCode));

          return isMatch
            ? { ...u, active: false, is_active: false, status: "Inactive" }
            : u;
        }),
      );

      // Refresh authoritative list from backend to confirm database state
      await refreshUsers();
      showToast(response?.data?.message || "User deactivated successfully.");

      setDeleteModalOpen(false);
      setDeleteTarget(null);
    } catch (error) {
      if (error?.response?.status === 401) {
        clearSession();
        showToast(
          getApiErrorMessage(error, "Access Denied: You have to login first."),
        );
        setTimeout(() => navigate("/"), 1500);
      } else {
        showToast(
          getApiErrorMessage(
            error,
            "Unable to delete the user. Please try again.",
          ),
        );
      }
      console.error("Delete user API error:", error);
    } finally {
      setSaving(false);
    }
  };

  const renderFormField = (field) => {
    let value = form[field.key] ?? "";

    if (field.type === "date") {
      value = toDateInputValue(value);
    }

    if (field.key === "status") {
      const isInactive = isUserInactive(form);
      const statusValue = isInactive ? "Inactive" : "Active";
      return (
        <div className="relative">
          <select
            value={statusValue}
            onChange={(event) => {
              const val = event.target.value;
              const isNowInactive = val === "Inactive";
              setForm((previous) => ({
                ...previous,
                status: val,
                active: !isNowInactive,
                is_active: !isNowInactive,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 font-medium text-[#0f172a] bg-white cursor-pointer`}
          >
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${statusValue === "Active"
                ? "bg-emerald-500 animate-pulse"
                : "bg-gray-400"
                }`}
            />
          </div>
        </div>
      );
    }

    if (field.key === "department") {
      const matchedDept = modalHasPlant
        ? findMatchingHierarchyOption(
          form.departmentId,
          value,
          modalDepartmentOptions,
        )
        : null;
      const activeValue = modalHasPlant
        ? matchedDept
          ? matchedDept.name
          : modalLoadingDepts
            ? value
            : ""
        : "";
      const rawOptions = modalDepartmentOptions.map((d) => d.name);
      const options =
        modalHasPlant &&
          modalLoadingDepts &&
          activeValue &&
          !rawOptions.some(
            (opt) => opt.toLowerCase() === String(activeValue).toLowerCase(),
          )
          ? [activeValue, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!modalHasPlant}
            onChange={(event) => {
              const selectedName = event.target.value;
              const deptObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                modalDepartmentOptions,
              );
              // Changing or clearing Department resets Sub-Department, Line, and Machine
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
            className={`${inputClass} appearance-none pr-9 ${!modalHasPlant
              ? "bg-slate-100 opacity-50 cursor-not-allowed"
              : "bg-white cursor-pointer"
              }`}
          >
            <option value="">
              {!modalHasPlant
                ? "Select Plant first"
                : (loadingDropdowns || modalLoadingDepts) && options.length === 0
                  ? "Loading departments..."
                  : "Select department"}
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

    if (field.key === "subDepartment") {
      const matchedSub = modalHasDept
        ? findMatchingHierarchyOption(
          form.subDepartmentId,
          value,
          modalSubDepartmentOptions,
        )
        : null;
      const activeValue = modalHasDept
        ? matchedSub
          ? matchedSub.name
          : value
        : "";
      const rawOptions = modalSubDepartmentOptions.map((sd) => sd.name);
      const options =
        modalHasDept &&
          activeValue &&
          !rawOptions.some(
            (opt) => opt.toLowerCase() === String(activeValue).toLowerCase(),
          )
          ? [activeValue, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!modalHasDept}
            onChange={(event) => {
              const selectedName = event.target.value;
              const subDeptObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                modalSubDepartmentOptions,
              );
              // Changing or clearing Sub-Department resets Line and Machine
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
            className={`${inputClass} appearance-none pr-9 ${!modalHasDept
              ? "bg-slate-100 opacity-50 cursor-not-allowed"
              : "bg-white cursor-pointer"
              }`}
          >
            <option value="">
              {!modalHasDept
                ? "Select department first"
                : modalLoadingSubDepts && options.length === 0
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
      const matchedLine = modalHasSubDept
        ? findMatchingHierarchyOption(form.lineId, value, modalLineOptions)
        : null;
      const activeValue = modalHasSubDept
        ? matchedLine
          ? matchedLine.name
          : value
        : "";
      const rawOptions = modalLineOptions.map((l) => l.name);
      const options =
        modalHasSubDept &&
          activeValue &&
          !rawOptions.some(
            (opt) => opt.toLowerCase() === String(activeValue).toLowerCase(),
          )
          ? [activeValue, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!modalHasSubDept}
            onChange={(event) => {
              const selectedName = event.target.value;
              const lineObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                modalLineOptions,
              );
              // Changing or clearing Line resets Machine
              setForm((previous) => ({
                ...previous,
                line: selectedName,
                lineId: lineObj?.id ?? null,
                machine: "",
                machineId: null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 ${!modalHasSubDept
              ? "bg-slate-100 opacity-50 cursor-not-allowed"
              : "bg-white cursor-pointer"
              }`}
          >
            <option value="">
              {!modalHasSubDept
                ? "Select sub-department first"
                : modalLoadingLines && options.length === 0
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
      const matchedMachine = modalHasLine
        ? findMatchingHierarchyOption(
          form.machineId,
          value,
          modalMachineOptions,
        )
        : null;
      const activeValue = modalHasLine
        ? matchedMachine
          ? matchedMachine.name
          : value
        : "";
      const rawOptions = modalMachineOptions.map((m) => m.name);
      const options =
        modalHasLine &&
          activeValue &&
          !rawOptions.some(
            (opt) => opt.toLowerCase() === String(activeValue).toLowerCase(),
          )
          ? [activeValue, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={activeValue}
            disabled={!modalHasLine}
            onChange={(event) => {
              const selectedName = event.target.value;
              const machObj = findMatchingHierarchyOption(
                selectedName,
                selectedName,
                modalMachineOptions,
              );
              setForm((previous) => ({
                ...previous,
                machine: selectedName,
                machineId: machObj?.id ?? null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 ${!modalHasLine
              ? "bg-slate-100 opacity-50 cursor-not-allowed"
              : "bg-white cursor-pointer"
              }`}
          >
            <option value="">
              {!modalHasLine
                ? "Select line first"
                : modalLoadingMachines && options.length === 0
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

    if (field.key === "shift") {
      const rawOptions = shifts
        .map((s) => (typeof s === "string" ? s : s.name ?? s.shiftName ?? s.id ?? ""))
        .filter(Boolean);
      const options =
        value && !rawOptions.includes(value)
          ? [value, ...rawOptions]
          : rawOptions;

      return (
        <div className="relative">
          <select
            value={value}
            onChange={(event) => {
              const selectedName = event.target.value;
              const shiftObj = shifts.find(
                (s) =>
                  (typeof s === "string" && s === selectedName) ||
                  s.name === selectedName ||
                  String(s.id) === String(selectedName),
              );
              setForm((previous) => ({
                ...previous,
                shift: selectedName,
                shiftId: shiftObj?.id ?? null,
              }));
            }}
            className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer`}
          >
            <option value="">Select shift</option>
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
      const matchedExistingPlant = findMatchingHierarchyOption(
        form.plantId,
        form.plantLocation || form.plant,
        plants,
      );
      let plantSelectValue = "";
      if (matchedExistingPlant) {
        plantSelectValue = String(matchedExistingPlant.id);
      } else if (hasHierarchySelection(form.plantId)) {
        plantSelectValue = String(form.plantId);
      } else if (hasHierarchySelection(form.plantLocation)) {
        plantSelectValue = String(form.plantLocation);
      }

      const isUnknownValue =
        plantSelectValue &&
        !plants.some((p) => String(p.id) === String(plantSelectValue));

      return (
        <div>
          <div className="relative">
            <select
              value={plantSelectValue}
              onChange={(event) => {
                const selectedId = event.target.value;
                if (!selectedId) {
                  // Clearing Plant clears all downstream hierarchy fields
                  setForm((previous) => ({
                    ...previous,
                    plantLocation: "",
                    plantId: null,
                    plant: "",
                    department: "",
                    departmentId: null,
                    subDepartment: "",
                    subDepartmentId: null,
                    line: "",
                    lineId: null,
                    machine: "",
                    machineId: null,
                  }));
                  return;
                }
                const matchedPlant = plants.find(
                  (p) => String(p.id) === String(selectedId),
                );
                const plantLabel =
                  matchedPlant?.raw?.plantLocation ||
                  matchedPlant?.name ||
                  matchedPlant?.raw?.plantName ||
                  `Plant #${selectedId}`;

                // Changing Plant resets Department, Sub-Department, Line, and Machine
                setForm((previous) => ({
                  ...previous,
                  plantLocation: plantLabel,
                  plantId: matchedPlant?.id ?? (Number(selectedId) || selectedId),
                  plant: String(matchedPlant?.id ?? selectedId),
                  department: "",
                  departmentId: null,
                  subDepartment: "",
                  subDepartmentId: null,
                  line: "",
                  lineId: null,
                  machine: "",
                  machineId: null,
                }));
              }}
              className={`${inputClass} appearance-none pr-9 bg-white cursor-pointer ${plantsError
                ? "border-rose-300 focus:border-rose-500 focus:ring-rose-200"
                : ""
                }`}
            >
              <option value="">
                {plantsError
                  ? "Failed to load plants — click to retry"
                  : (loadingDropdowns || loadingPlants) && plants.length === 0
                    ? "Loading plant locations..."
                    : "Select plant location"}
              </option>
              {plants.map((plant) => {
                const label =
                  plant.raw?.plantLocation ||
                  plant.name ||
                  plant.raw?.plantName ||
                  `Plant #${plant.id}`;
                return (
                  <option key={plant.id} value={plant.id}>
                    {label}
                  </option>
                );
              })}
              {isUnknownValue && (
                <option value={plantSelectValue}>
                  {form.plantLocation || `Plant #${plantSelectValue}`}
                </option>
              )}
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b]">
              <ChevronDown size={16} />
            </div>
          </div>
          {plantsError && (
            <div className="mt-1.5 flex items-center justify-between text-xs text-rose-500">
              <span>{plantsError}</span>
              <button
                type="button"
                onClick={() => fetchPlants()}
                className="underline hover:text-rose-700 cursor-pointer font-medium"
              >
                Retry
              </button>
            </div>
          )}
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

    if (field.key === "designation") {
      return (
        <div>
          <input
            type="text"
            list="user-designation-options"
            value={value}
            onChange={(event) => {
              const nextDesig = event.target.value;
              setForm((previous) => {
                const updated = { ...previous, designation: nextDesig };
                if (isDojoTrainee(nextDesig) && !editingUser && !previous.skillLevel) {
                  updated.skillLevel = "Level 0";
                }
                return updated;
              });
            }}
            placeholder={field.placeholder || "Select or enter designation"}
            className={inputClass}
          />
          <datalist id="user-designation-options">
            <option value={DOJO_TRAINEE_DESIGNATION} />
            <option value="Operator" />
            <option value="Supervisor" />
            <option value="HOD" />
            <option value="Dojo Trainer" />
            <option value="Admin" />
          </datalist>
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
              editingUser
                ? "Leave blank to keep existing password"
                : field.placeholder
            }
            className={`${inputClass} pr-11`}
          />

          <button
            type="button"
            onClick={() => setShowPassword((previous) => !previous)}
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

  /* ===================== RENDER ===================== */

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs">
      {/* PAGE HEADER */}
      <div className="flex flex-col gap-4 border-b border-slate-200/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 border border-sky-200/80 text-[#0284c7] shadow-xs">
            <UsersIcon size={20} className="text-[#0284c7]" />
          </div>

          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900">Users Management</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage users, access and account status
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
            Add User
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
          shiftOptions={shiftOptions}
        />
      </div>

      {/* TABLE */}
      <div className="mx-4 mb-4 overflow-hidden rounded-lg border border-slate-200 sm:mx-5 sm:mb-5">
        {/* TABLE TOOLBAR */}
        <div className="flex flex-col gap-3 border-b border-slate-200/80 bg-slate-50/50 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Users</h3>
          </div>

          <div className="relative w-full sm:w-auto sm:max-w-[300px]">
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
              placeholder="Search..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15"
            />
          </div>
        </div>

        {/* TABLE BODY */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[3200px] border-collapse">
            <thead>
              <tr className="bg-[#0b295c] text-white">
                {[
                  ...USER_TABLE_COLUMNS.map((column) => column.label),
                  "Actions",
                ].map((column) => (
                  <th
                    key={column}
                    className="border-r border-[#153e7e] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-white whitespace-nowrap last:border-r-0"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={USER_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <UsersIcon size={42} className="mb-3 animate-pulse opacity-40 text-slate-400" />
                      <p className="text-sm font-medium">Loading users...</p>
                    </div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={USER_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <UsersIcon size={42} className="mb-3 opacity-40 text-slate-400" />
                      <p className="mb-4 text-sm text-rose-600 font-medium">{loadError}</p>
                      <button
                        onClick={() => setReloadKey((key) => key + 1)}
                        className="flex items-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : tableRows.length === 0 ? (
                <tr>
                  <td colSpan={USER_TABLE_COLUMNS.length + 1} className="p-0">
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <UsersIcon size={42} className="mb-3 opacity-40 text-slate-400" />
                      <p className="mb-4 text-sm font-medium">No users found.</p>
                      <button
                        onClick={openAddModal}
                        className="flex items-center gap-2 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
                      >
                        <CirclePlus size={15} />
                        Add User
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((user, index) => {
                  const isInactive = isUserInactive(user);
                  const displayStatus = getUserDisplayStatus(user);

                  return (
                    <tr
                      key={user.id ?? user.payCode ?? index}
                      className={`group border-b border-slate-100 last:border-0 transition-colors ${isInactive
                        ? "bg-slate-50/60 opacity-80 hover:bg-slate-100/60"
                        : "hover:bg-slate-50"
                        }`}
                    >
                      {USER_TABLE_COLUMNS.map((column) => (
                        <td
                          key={column.key}
                          className={`border-r border-slate-100 px-4 py-3 text-xs whitespace-nowrap last:border-r-0 ${isInactive ? "text-slate-400" : "text-slate-700"
                            }`}
                        >
                          {column.key === "sno" ? (
                            startIndex + index + 1
                          ) : column.key === "status" ? (
                            isInactive ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                Inactive
                              </span>
                            ) : displayStatus === "Left" ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                Left
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Active
                              </span>
                            )
                          ) : column.key === "empName" ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleViewUser(user)}
                                className={`font-semibold transition hover:underline ${isInactive
                                  ? "text-slate-400 hover:text-slate-600"
                                  : "text-slate-900 hover:text-[#0284c7]"
                                  }`}
                              >
                                {user[column.key]}
                              </button>
                              {isInactive && (
                                <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  Inactive
                                </span>
                              )}
                            </div>
                          ) : USER_DATE_KEYS.includes(column.key) ? (
                            formatDate(user[column.key])
                          ) : (
                            user[column.key] || "-"
                          )}
                        </td>
                      ))}

                      <td className="border-r border-slate-100 px-4 py-3 text-xs text-slate-700 last:border-r-0 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <button
                            title="Edit user"
                            onClick={() => openEditModal(user)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 transition hover:bg-sky-50 hover:text-[#0284c7] hover:border-sky-300"
                          >
                            <Pencil size={14} />
                          </button>

                          <button
                            title={isInactive ? "User is already inactive" : "Delete user"}
                            disabled={isInactive}
                            onClick={() => openDeleteModal(user)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${isInactive
                              ? "bg-slate-100 text-slate-300 cursor-not-allowed border border-slate-200"
                              : "bg-white border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300"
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
            users
          </p>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={safeCurrentPage === 1}
              onClick={() =>
                setCurrentPage(Math.max(1, safeCurrentPage - 1))
              }
              className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3"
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
                  className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition ${safeCurrentPage === page
                    ? "bg-[#0b295c] text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7]"
                    }`}
                >
                  {page}
                </button>
              ),
            )}

            <button
              type="button"
              disabled={safeCurrentPage === totalPages}
              onClick={() =>
                setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))
              }
              className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:border-[#0284c7] hover:text-[#0284c7] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3"
            >
              Next
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ADD / EDIT MODAL */}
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
                {editingUser ? "Edit User" : "Add User"}
              </h2>

              <button
                onClick={() => setFormModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              {formError && (
                <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {USER_FORM_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>
                        {field.label}
                        {field.key === "empName" && (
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
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>

                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {editingUser ? "Save Changes" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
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
              <h2 className="text-sm font-bold text-slate-900">Confirm Deactivation</h2>

              <button
                onClick={() => setDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              <div className="text-xs leading-5 text-slate-600">
                Are you sure you want to deactivate{" "}
                <strong className="text-slate-900 font-semibold">
                  "{deleteTarget?.empName}"
                </strong>
                ? The user will be marked as inactive and retained for historical records.
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>

                <button
                  onClick={handleDelete}
                  disabled={saving}
                  className="rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Deactivate User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Users;

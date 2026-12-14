import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, CheckCircle2, ChevronDown, X } from "lucide-react";
import {
  isUserInactive,
  getUserDisplayStatus,
  toDateInputValue,
  saveUserLocalOverride,
  saveRoleDesignationOverride,
} from "@/features/lms/utils/userUtils.js";
import { formatDate } from "@/features/lms/utils/operatorUtils.js";
import {
  generateEmployeeCodesFromTrainee,
  getTraineeRecordKey,
  isDojoTrainee,
  resolveTraineeId,
  upsertStoredTraineeRecord,
} from "@/features/lms/utils/traineeUtils.js";
import DepartmentApi from "@/features/lms/services/DepartmentApi.js";
import SubDepartmentApi from "@/features/lms/services/SubDepartmentApi.js";
import LinesApi from "@/features/lms/services/LinesApi.js";
import MachinesApi from "@/features/lms/services/MachinesApi.js";
import PlantApi from "@/features/lms/services/PlantApi.js";
import UserApi, { extractUsersArray } from "@/features/lms/services/UserApi.js";
import { clearSession, isAuthenticated } from "@/features/auth/utils/authStorage.js";
import {
  extractHierarchyArray,
  filterDepartmentsForPlant,
  findMatchingHierarchyOption,
  hasHierarchySelection,
  mergeUniqueHierarchyOptions,
  reconcileUserHierarchyState,
} from "@/utils/hierarchyCascade.js";
import { useCascadingHierarchy } from "@/hooks/useCascadingHierarchy.js";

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

const inputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[#0284c7] focus:ring-2 focus:ring-sky-500/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50";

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

const asNullable = (value) => {
  const text = typeof value === "string" ? value.trim() : value;
  return text === "" || text === undefined ? null : text;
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
    departmentId: user.departmentId ?? user.department_id ?? deptObj?.id ?? "",
    subDepartmentId:
      user.subDepartmentId ?? user.sub_department_id ?? subDeptObj?.id ?? "",
    lineId: user.lineId ?? user.line_id ?? lineObj?.id ?? "",
    machineId: user.machineId ?? user.machine_id ?? machObj?.id ?? "",
    active: !isInactive,
    is_active: !isInactive,
    status,
    payCode: user.payCode ?? user.paycode ?? user.pay_code ?? "",
    empName: user.empName ?? user.emp_name ?? user.name ?? "",
    name: user.name ?? user.empName ?? user.emp_name ?? "",
    joiningDate: user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
    dateOfJoining: user.dateOfJoining ?? user.date_of_joining ?? user.joiningDate ?? "",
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
    designation: user.designation ?? "",
    email: user.email ?? "",
    number: user.mobileNo ?? user.mobile_no ?? user.number ?? user.phone ?? "",
    isDojo:
      user.isDojo === "Yes" || user.isDojo === true || user.is_dojo === true
        ? "Yes"
        : "No",
    skillLevel: user.skillLevel ?? user.skill_level ?? "",
  };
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
    salary: form.salary !== "" && form.salary != null ? Number(form.salary) : null,
    email: cleanEmail || null,
    isActive: true,
    active: true,
    status: "Active",
  };

  const deptMatch = findMatchingHierarchyOption(
    form.departmentId,
    form.department,
    lookups.departments || []
  );
  const subDeptMatch = findMatchingHierarchyOption(
    form.subDepartmentId,
    form.subDepartment,
    lookups.subDepartments || []
  );
  const lineMatch = findMatchingHierarchyOption(
    form.lineId,
    form.line,
    lookups.lines || []
  );
  const machMatch = findMatchingHierarchyOption(
    form.machineId,
    form.machine,
    lookups.machines || []
  );
  const plantMatch = findMatchingHierarchyOption(
    form.plantId,
    form.plantLocation,
    lookups.plants || []
  );

  if (deptMatch?.id != null && Number.isFinite(Number(deptMatch.id))) {
    payload.departmentId = Number(deptMatch.id);
  }
  if (subDeptMatch?.id != null && Number.isFinite(Number(subDeptMatch.id))) {
    payload.subDepartmentId = Number(subDeptMatch.id);
  }
  if (lineMatch?.id != null && Number.isFinite(Number(lineMatch.id))) {
    payload.lineId = Number(lineMatch.id);
  }
  if (machMatch?.id != null && Number.isFinite(Number(machMatch.id))) {
    payload.machineId = Number(machMatch.id);
  }
  if (plantMatch?.id != null && Number.isFinite(Number(plantMatch.id))) {
    payload.plantId = Number(plantMatch.id);
  }

  if (!isUpdate) {
    payload.password = String(form.password || "").trim() || "Ntf@12345";
  } else if (form.password && String(form.password).trim()) {
    payload.password = String(form.password).trim();
  }

  return payload;
};

export default function AssignDepartmentModal({
  isOpen,
  trainee,
  onClose,
  onAssigned,
}) {
  const navigate = useNavigate();

  const [assignForm, setAssignForm] = useState(EMPTY_ASSIGN_FORM);
  const [assignModalError, setAssignModalError] = useState("");
  const [assigningDept, setAssigningDept] = useState(false);

  const [plants, setPlants] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [subDepartments, setSubDepartments] = useState([]);
  const [lines, setLines] = useState([]);
  const [machines, setMachines] = useState([]);
  const [designationOptions, setDesignationOptions] = useState(
    STANDARD_EMPLOYEE_DESIGNATIONS
  );
  const [loadingDropdowns, setLoadingDropdowns] = useState(false);

  // Fetch hierarchy lookups and non-Trainee designations when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    Promise.resolve().then(() => {
      if (!cancelled) setLoadingDropdowns(true);
    });

    Promise.allSettled([
      DepartmentApi.getDepartments(),
      SubDepartmentApi.getSubDepartments(),
      LinesApi.getLines(),
      MachinesApi.getMachines(),
      PlantApi.getPlants(),
      UserApi.getUsers({ limit: 5000 }),
    ]).then(([deptRes, subDeptRes, lineRes, machRes, plantRes, usersRes]) => {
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
        setDepartments(
          normalizeList(deptRes.value?.data, [
            "departmentName",
            "name",
            "department_name",
          ])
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
      if (usersRes.status === "fulfilled") {
        const existingUsers = extractUsersArray(usersRes.value?.data);
        const seen = new Set(
          STANDARD_EMPLOYEE_DESIGNATIONS.map((d) => d.toLowerCase())
        );
        const mergedDesigs = [...STANDARD_EMPLOYEE_DESIGNATIONS];
        existingUsers.forEach((u) => {
          const d = String(u?.designation || "").trim();
          const lower = d.toLowerCase();
          if (d && !isDojoTrainee(d) && !seen.has(lower)) {
            seen.add(lower);
            mergedDesigs.push(d);
          }
        });
        setDesignationOptions(mergedDesigs);
      }
      setLoadingDropdowns(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Initialize form whenever trainee or lookups change on open
  useEffect(() => {
    if (!isOpen || !trainee) return;
    let cancelled = false;

    const matchedPlant = findMatchingHierarchyOption(
      trainee.plantId,
      trainee.plantLocation || trainee.plantName || trainee.plant,
      plants
    );
    const initialPlantId =
      matchedPlant?.id ??
      (hasHierarchySelection(trainee.plantId) ? trainee.plantId : null);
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

    const rawSkill = String(trainee.skillLevel || "").trim();
    const resolvedSkillLevel =
      rawSkill && !/^level\s*0$/i.test(rawSkill) && rawSkill !== "0"
        ? rawSkill
        : "Level 1";
    const generatedCodes = generateEmployeeCodesFromTrainee(trainee);

    Promise.resolve().then(() => {
      if (cancelled) return;
      setAssignModalError("");
      setAssignForm({
        empName: trainee.empName || trainee.name || "",
        payCode: generatedCodes.payCode,
        cardNo: generatedCodes.cardNo,
        email: trainee.email || "",
        number: trainee.number || trainee.mobileNo || "",
        joiningDate: toDateInputValue(
          trainee.joiningDate || trainee.dateOfJoining || ""
        ),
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
        skillLevel: resolvedSkillLevel,
        password: "",
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, trainee, plants, departments, subDepartments, lines, machines]);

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
    enabled: Boolean(isOpen),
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

  if (!isOpen || !trainee) return null;

  const handleConfirmAssignDepartment = async () => {
    if (!trainee || assigningDept || trainee.isDepartmentAssigned) return;

    const generatedCodes = generateEmployeeCodesFromTrainee(trainee);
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
        ...trainee,
        traineeId:
          resolveTraineeId(trainee) || cleanPayCode || String(trainee.id),
        empName: cleanName,
        name: cleanName,
        payCode: cleanPayCode,
        cardNo: cleanCardNo,
        cardNumber: cleanCardNo,
        email: cleanEmail,
        number: cleanNumber || trainee.number || "",
        joiningDate: assignForm.joiningDate || trainee.joiningDate || "",
        dateOfJoining: assignForm.joiningDate || trainee.dateOfJoining || "",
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
        skillLevel:
          assignForm.skillLevel && !/^level\s*0$/i.test(String(assignForm.skillLevel).trim())
            ? assignForm.skillLevel
            : "Level 1",
        password: assignForm.password || undefined,
        status: "Active",
        active: true,
        is_active: true,
      };

      let backendId =
        trainee.backendUserId != null &&
        Number.isFinite(Number(trainee.backendUserId))
          ? Number(trainee.backendUserId)
          : trainee.id != null &&
              !String(trainee.id).startsWith("trainee_") &&
              Number.isFinite(Number(trainee.id))
            ? Number(trainee.id)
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
          if (updateErr?.response?.status === 401) throw updateErr;
          if (updateErr?.response?.status === 404) {
            backendId = null;
          } else if (trainee.isMockSeed || !updateErr?.response) {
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
        // First locate the existing Users Table row by previous/new payCode, email, or name to update in place
        let matchedExisting = null;
        try {
          const listRes = await UserApi.getUsers({ limit: 5000 });
          const existingList = extractUsersArray(listRes?.data).map(
            mapUserFromApi
          );
          const prevPay = String(trainee.payCode || trainee.paycode || "")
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
          if (!trainee.isMockSeed) {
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
            if (!trainee.isMockSeed && updateMatchedErr?.response) {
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
            if (createErr?.response?.status === 401) throw createErr;
            if (trainee.isMockSeed || !createErr?.response) {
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
        id: backendId ?? apiUser?.id ?? trainee.id,
        backendUserId: backendId ?? apiUser?.id ?? null,
        traineeId:
          trainee.traineeId ||
          resolveTraineeId(trainee) ||
          cleanPayCode ||
          String(backendId ?? apiUser?.id ?? trainee.id),
        empName: cleanName,
        name: cleanName,
        payCode: cleanPayCode,
        previousPayCode: trainee.payCode || trainee.paycode || "",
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

      saveUserLocalOverride(finalUserRow);
      if (finalUserRow.designation) {
        saveRoleDesignationOverride(
          finalUserRow,
          finalUserRow.designation,
          null
        );
      }
      window.dispatchEvent(
        new CustomEvent("ntf:user-updated", { detail: finalUserRow })
      );

      const disabledTraineeRecord = {
        ...trainee,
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
        trainee.traineeKey || getTraineeRecordKey(disabledTraineeRecord);

      upsertStoredTraineeRecord(disabledTraineeRecord);

      if (typeof onAssigned === "function") {
        onAssigned(disabledTraineeRecord, finalUserRow);
      }
      onClose?.();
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

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !assigningDept) {
          onClose?.();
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
            onClick={() => onClose?.()}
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
                {trainee.empName || trainee.name || "DOJO Employee"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Joined{" "}
                <span className="font-semibold text-slate-700">
                  {trainee.joiningDate
                    ? formatDate(trainee.joiningDate)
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
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {assignModalError}
            </div>
          )}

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
                    setAssignForm((prev) => ({
                      ...prev,
                      designation: e.target.value,
                    }));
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
                  setAssignForm((prev) => ({
                    ...prev,
                    joiningDate: e.target.value,
                  }))
                }
                disabled={assigningDept}
                className={inputClass}
              />
            </div>
          </div>

          {/* Cascading Plant -> Department -> Sub-Department -> Line -> Machine */}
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
                        department: deptObj?.name || val,
                        departmentId: deptObj?.id ?? null,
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
                    className={`${inputClass} appearance-none pr-9 ${
                      !hasAssignPlant
                        ? "bg-slate-100 opacity-50 cursor-not-allowed"
                        : "bg-white cursor-pointer"
                    }`}
                  >
                    <option value="">
                      {!hasAssignPlant
                        ? "Select plant first"
                        : assignLoadingDepts && assignDeptOptions.length === 0
                          ? "Loading..."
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
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Sub-Department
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
                    className={`${inputClass} appearance-none pr-9 ${
                      !hasAssignDept
                        ? "bg-slate-100 opacity-50 cursor-not-allowed"
                        : "bg-white cursor-pointer"
                    }`}
                  >
                    <option value="">
                      {!hasAssignDept
                        ? "Select department first"
                        : assignLoadingSubDepts &&
                            assignSubDeptOptions.length === 0
                          ? "Loading..."
                          : "Select sub-department"}
                    </option>
                    {assignSubDeptOptions.map((sub) => (
                      <option key={sub.id} value={sub.name}>
                        {sub.name}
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
                    className={`${inputClass} appearance-none pr-9 ${
                      !hasAssignSubDept
                        ? "bg-slate-100 opacity-50 cursor-not-allowed"
                        : "bg-white cursor-pointer"
                    }`}
                  >
                    <option value="">
                      {!hasAssignSubDept
                        ? "Select sub-department first"
                        : assignLoadingLines && assignLineOptions.length === 0
                          ? "Loading..."
                          : "Select line"}
                    </option>
                    {assignLineOptions.map((line) => (
                      <option key={line.id} value={line.name}>
                        {line.name}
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
                    className={`${inputClass} appearance-none pr-9 ${
                      !hasAssignLine
                        ? "bg-slate-100 opacity-50 cursor-not-allowed"
                        : "bg-white cursor-pointer"
                    }`}
                  >
                    <option value="">
                      {!hasAssignLine
                        ? "Select line first"
                        : assignLoadingMachines &&
                            assignMachineOptions.length === 0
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
              onClick={() => onClose?.()}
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
  );
}

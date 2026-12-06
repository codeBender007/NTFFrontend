/**
 * Shared cascading filter & dropdown utilities for the strict sequential hierarchy:
 * Department -> Sub-Department -> Line -> Machine
 */

export const hasHierarchySelection = (value) => {
  if (value === null || value === undefined) return false;
  return String(value).trim() !== "";
};

const toCleanText = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number") return String(val).trim();
  return "";
};

const extractFieldId = (item, keys = []) => {
  if (!item || typeof item !== "object") return "";
  const raw = item.raw && typeof item.raw === "object" ? item.raw : null;
  for (const key of keys) {
    const direct = item[key];
    if (direct !== null && direct !== undefined && toCleanText(direct) !== "") {
      if (typeof direct === "object") {
        const nestedId = direct.id ?? direct._id;
        if (nestedId !== null && nestedId !== undefined && toCleanText(nestedId) !== "") {
          return toCleanText(nestedId);
        }
      } else {
        return toCleanText(direct);
      }
    }
    if (raw) {
      const fromRaw = raw[key];
      if (fromRaw !== null && fromRaw !== undefined && toCleanText(fromRaw) !== "") {
        if (typeof fromRaw === "object") {
          const nestedId = fromRaw.id ?? fromRaw._id;
          if (nestedId !== null && nestedId !== undefined && toCleanText(nestedId) !== "") {
            return toCleanText(nestedId);
          }
        } else {
          return toCleanText(fromRaw);
        }
      }
    }
  }
  return "";
};

const extractFieldName = (item, keys = [], objectKey = null) => {
  if (!item || typeof item !== "object") return "";
  const raw = item.raw && typeof item.raw === "object" ? item.raw : null;

  for (const key of keys) {
    const v = item[key] ?? raw?.[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }

  if (objectKey) {
    const nested = item[objectKey] ?? raw?.[objectKey];
    if (typeof nested === "string" && nested.trim() && !/^\d+$/.test(nested.trim())) {
      return nested.trim();
    }
    if (nested && typeof nested === "object") {
      const nestedName =
        nested.name ??
        nested.departmentName ??
        nested.department_name ??
        nested.subDepartmentName ??
        nested.sub_department_name ??
        nested.lineName ??
        nested.line_name ??
        nested.machineName ??
        nested.machine_name;
      if (typeof nestedName === "string" && nestedName.trim()) {
        return nestedName.trim();
      }
    }
  }

  return "";
};

/**
 * Extracts a record array from common backend response shapes:
 * [...], { data: [...] }, { items: [...] }, { results: [...] }, { plants: [...] },
 * or nested { data: { items / results / plants / ... } }.
 */
export const extractHierarchyArray = (data) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];

  const listKeys = [
    "items",
    "results",
    "plants",
    "departments",
    "subDepartments",
    "sub_departments",
    "lines",
    "machines",
    "data",
  ];

  for (const key of listKeys) {
    if (Array.isArray(data[key])) {
      return data[key];
    }
  }

  if (data.data && typeof data.data === "object") {
    for (const key of listKeys) {
      if (key !== "data" && Array.isArray(data.data[key])) {
        return data.data[key];
      }
    }
  }

  return [];
};

/**
 * Normalizes API responses (arrays or wrapped { data / items / results / plants }) into
 * { id, name, value, label, plantId, departmentId, subDepartmentId, lineId, raw }.
 */
export const normalizeHierarchyOptions = (data, nameKeys = ["name"]) => {
  const list = extractHierarchyArray(data);

  const seen = new Set();
  const result = [];

  for (const item of list) {
    if (!item) continue;
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = `str_${trimmed.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ id: trimmed, name: trimmed, value: trimmed, label: trimmed, raw: item });
      continue;
    }

    if (typeof item !== "object") continue;

    const id =
      item.id ??
      item.value ??
      item.plantId ??
      item.plant_id ??
      item.departmentId ??
      item.department_id ??
      item.subDepartmentId ??
      item.sub_department_id ??
      item.lineId ??
      item.line_id ??
      item.machineId ??
      item.machine_id ??
      item._id;

    let name = "";
    for (const k of [...nameKeys, "label", "title"]) {
      if (item[k] !== null && item[k] !== undefined && String(item[k]).trim()) {
        name = String(item[k]).trim();
        break;
      }
    }
    if (!name && id != null) name = `ID #${id}`;
    if (!name) continue;

    const resolvedId = id ?? name;
    const dedupeKey = `${String(resolvedId).toLowerCase()}::${name.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    result.push({
      id: resolvedId,
      name,
      value: resolvedId,
      label: name,
      plantId: item.plantId ?? item.plant_id ?? item.raw?.plantId ?? item.raw?.plant_id,
      departmentId:
        item.departmentId ?? item.department_id ?? item.raw?.departmentId ?? item.raw?.department_id,
      subDepartmentId:
        item.subDepartmentId ??
        item.sub_department_id ??
        item.raw?.subDepartmentId ??
        item.raw?.sub_department_id,
      lineId: item.lineId ?? item.line_id ?? item.raw?.lineId ?? item.raw?.line_id,
      raw: item.raw ?? item,
    });
  }

  return result;
};

/**
 * Merges primary options (e.g. from scoped endpoint) with fallback options, deduplicating by ID or Name.
 */
export const mergeUniqueHierarchyOptions = (primary = [], fallback = []) => {
  const seenIds = new Set();
  const seenNames = new Set();
  const merged = [];

  const addItem = (opt) => {
    if (!opt) return;
    const id = toCleanText(typeof opt === "string" ? opt : opt.id ?? opt.value ?? opt.name);
    const name = toCleanText(typeof opt === "string" ? opt : opt.name ?? opt.label ?? opt.id);
    if (!name) return;
    const lowerId = id.toLowerCase();
    const lowerName = name.toLowerCase();
    if ((lowerId && seenIds.has(lowerId)) || seenNames.has(lowerName)) return;
    if (lowerId) seenIds.add(lowerId);
    seenNames.add(lowerName);
    merged.push(typeof opt === "string" ? { id: name, name } : opt);
  };

  (Array.isArray(primary) ? primary : []).forEach(addItem);
  (Array.isArray(fallback) ? fallback : []).forEach(addItem);
  return merged;
};

/**
 * Finds a matching option in `options` by ID or Name (case-insensitive).
 */
export const findMatchingHierarchyOption = (idOrValue, nameValue, options = []) => {
  const candidates = [idOrValue, nameValue]
    .map((v) => toCleanText(v))
    .filter(Boolean);

  if (candidates.length === 0 || !Array.isArray(options) || options.length === 0) {
    return null;
  }

  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const matched = options.find((opt) => {
      if (!opt) return false;
      if (typeof opt === "string") {
        return opt.trim().toLowerCase() === lower;
      }
      const optId = toCleanText(opt.id ?? opt.value).toLowerCase();
      const optName = toCleanText(opt.name ?? opt.label).toLowerCase();
      return (optId && optId === lower) || (optName && optName === lower);
    });
    if (matched) {
      if (typeof matched === "string") {
        const clean = matched.trim();
        return { id: clean, name: clean, option: matched };
      }
      return {
        id: matched.id ?? matched.value ?? matched.name,
        name: toCleanText(matched.name ?? matched.label ?? matched.id),
        option: matched,
      };
    }
  }

  return null;
};

/**
 * Resolves a selected dropdown value (ID or Name) against an options list into { id, name }.
 */
export const resolveHierarchyParent = (selectedValue, parentOptions = []) => {
  if (!hasHierarchySelection(selectedValue)) {
    return { id: "", name: "" };
  }
  const cleanVal = String(selectedValue).trim();
  const matched = findMatchingHierarchyOption(cleanVal, cleanVal, parentOptions);

  if (!matched) {
    return {
      id: cleanVal,
      name: cleanVal,
    };
  }

  return {
    id: toCleanText(matched.id ?? cleanVal),
    name: toCleanText(matched.name ?? cleanVal),
  };
};

/**
 * Filters Department options strictly for the selected Plant.
 * Returns [] whenever no Plant is selected.
 */
export const filterDepartmentsForPlant = (
  departments = [],
  selectedPlant,
  plantOptions = [],
  { fromScopedEndpoint = false } = {}
) => {
  if (!hasHierarchySelection(selectedPlant) || !Array.isArray(departments)) {
    return [];
  }

  const parent = resolveHierarchyParent(selectedPlant, plantOptions);
  const targetId = parent.id.toLowerCase();
  const targetName = parent.name.toLowerCase();

  return departments.filter((dept) => {
    if (!dept || typeof dept === "string") {
      return fromScopedEndpoint && Boolean(dept);
    }
    const itemPlantId = extractFieldId(dept, [
      "plantId",
      "plant_id",
      "plantLocationId",
      "plant_location_id",
      "plant",
    ]).toLowerCase();
    const itemPlantName = extractFieldName(
      dept,
      ["plantName", "plant_name", "plantLocation", "plant_location"],
      "plant"
    ).toLowerCase();

    if (itemPlantId || itemPlantName) {
      return (
        (targetId && itemPlantId && itemPlantId === targetId) ||
        (targetName && itemPlantName && itemPlantName === targetName) ||
        (targetName && itemPlantId && itemPlantId === targetName)
      );
    }

    return fromScopedEndpoint;
  });
};

/**
 * Filters Sub-Department options strictly for the selected Department.
 * Returns [] whenever no Department is selected.
 */
export const filterSubDepartmentsForDepartment = (
  subDepartments = [],
  selectedDepartment,
  departmentOptions = [],
  { fromScopedEndpoint = false } = {}
) => {
  if (!hasHierarchySelection(selectedDepartment) || !Array.isArray(subDepartments)) {
    return [];
  }

  const parent = resolveHierarchyParent(selectedDepartment, departmentOptions);
  const targetId = parent.id.toLowerCase();
  const targetName = parent.name.toLowerCase();

  return subDepartments.filter((sd) => {
    if (!sd || typeof sd === "string") {
      return fromScopedEndpoint && Boolean(sd);
    }
    const itemDeptId = extractFieldId(sd, [
      "departmentId",
      "department_id",
      "deptId",
      "dept_id",
      "department",
    ]).toLowerCase();
    const itemDeptName = extractFieldName(
      sd,
      ["departmentName", "department_name", "deptName", "dept_name"],
      "department"
    ).toLowerCase();

    if (itemDeptId || itemDeptName) {
      return (
        (targetId && itemDeptId && itemDeptId === targetId) ||
        (targetName && itemDeptName && itemDeptName === targetName) ||
        (targetName && itemDeptId && itemDeptId === targetName)
      );
    }

    return fromScopedEndpoint;
  });
};

/**
 * Filters Line options strictly for the selected Sub-Department.
 * Returns [] whenever no Sub-Department is selected.
 */
export const filterLinesForSubDepartment = (
  lines = [],
  selectedSubDepartment,
  subDepartmentOptions = [],
  { fromScopedEndpoint = false } = {}
) => {
  if (!hasHierarchySelection(selectedSubDepartment) || !Array.isArray(lines)) {
    return [];
  }

  const parent = resolveHierarchyParent(selectedSubDepartment, subDepartmentOptions);
  const targetId = parent.id.toLowerCase();
  const targetName = parent.name.toLowerCase();

  return lines.filter((line) => {
    if (!line || typeof line === "string") {
      return fromScopedEndpoint && Boolean(line);
    }
    const itemSubId = extractFieldId(line, [
      "subDepartmentId",
      "sub_department_id",
      "sectionId",
      "section_id",
      "subDepartment",
    ]).toLowerCase();
    const itemSubName = extractFieldName(
      line,
      ["subDepartmentName", "sub_department_name", "sectionName", "section_name"],
      "subDepartment"
    ).toLowerCase();

    if (itemSubId || itemSubName) {
      return (
        (targetId && itemSubId && itemSubId === targetId) ||
        (targetName && itemSubName && itemSubName === targetName) ||
        (targetName && itemSubId && itemSubId === targetName)
      );
    }

    return fromScopedEndpoint;
  });
};

/**
 * Filters Machine options strictly for the selected Line.
 * Returns [] whenever no Line is selected.
 */
export const filterMachinesForLine = (
  machines = [],
  selectedLine,
  lineOptions = [],
  { fromScopedEndpoint = false } = {}
) => {
  if (!hasHierarchySelection(selectedLine) || !Array.isArray(machines)) {
    return [];
  }

  const parent = resolveHierarchyParent(selectedLine, lineOptions);
  const targetId = parent.id.toLowerCase();
  const targetName = parent.name.toLowerCase();

  return machines.filter((machine) => {
    if (!machine || typeof machine === "string") {
      return fromScopedEndpoint && Boolean(machine);
    }
    const itemLineId = extractFieldId(machine, [
      "lineId",
      "line_id",
      "line",
    ]).toLowerCase();
    const itemLineName = extractFieldName(
      machine,
      ["lineName", "line_name"],
      "line"
    ).toLowerCase();

    if (itemLineId || itemLineName) {
      return (
        (targetId && itemLineId && itemLineId === targetId) ||
        (targetName && itemLineName && itemLineName === targetName) ||
        (targetName && itemLineId && itemLineId === targetName)
      );
    }

    return fromScopedEndpoint;
  });
};

/**
 * Reconciles saved user/form hierarchy fields (IDs and/or Names) against available options
 * while preserving pre-populated sequential selections for Edit User / Edit Trainee modals.
 * If a parent level has no saved value at all, downstream child levels are cleared so strict
 * sequential dependency is always respected.
 */
export const reconcileUserHierarchyState = (
  record = {},
  {
    plants = [],
    departments = [],
    subDepartments = [],
    lines = [],
    machines = [],
    requirePlant = false,
  } = {}
) => {
  const rawPlantName = toCleanText(
    record.plantLocation ?? record.plantName ?? record.plant
  );
  const rawPlantId = hasHierarchySelection(record.plantId)
    ? record.plantId
    : hasHierarchySelection(record.plant)
      ? record.plant
      : null;

  const matchedPlant = findMatchingHierarchyOption(rawPlantId, rawPlantName, plants);
  const plantLocation = matchedPlant ? matchedPlant.name : rawPlantName;
  const plantId = matchedPlant
    ? matchedPlant.id
    : hasHierarchySelection(record.plantId)
      ? record.plantId
      : null;
  const plant =
    plantId !== null && plantId !== undefined && plantId !== ""
      ? String(plantId)
      : plantLocation;
  const hasPlant =
    !requirePlant ||
    hasHierarchySelection(plantLocation) ||
    hasHierarchySelection(plantId) ||
    hasHierarchySelection(plant);

  if (requirePlant && !hasPlant) {
    return {
      plant: "",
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
    };
  }

  const plantFields = requirePlant
    ? { plant, plantId, plantLocation }
    : {};

  const rawDeptName = toCleanText(record.department ?? record.departmentName);
  const rawDeptId = hasHierarchySelection(record.departmentId)
    ? record.departmentId
    : null;

  const matchedDept = findMatchingHierarchyOption(rawDeptId, rawDeptName, departments);
  const department = matchedDept ? matchedDept.name : rawDeptName;
  const departmentId = matchedDept ? matchedDept.id : rawDeptId;
  const hasDept =
    hasPlant &&
    (hasHierarchySelection(department) || hasHierarchySelection(departmentId));

  if (!hasDept) {
    return {
      ...plantFields,
      department: "",
      departmentId: null,
      subDepartment: "",
      subDepartmentId: null,
      line: "",
      lineId: null,
      machine: "",
      machineId: null,
    };
  }

  const rawSubDeptName = toCleanText(record.subDepartment ?? record.subDepartmentName);
  const rawSubDeptId = hasHierarchySelection(record.subDepartmentId)
    ? record.subDepartmentId
    : null;

  const matchedSubDept = findMatchingHierarchyOption(
    rawSubDeptId,
    rawSubDeptName,
    subDepartments
  );
  const subDepartment = matchedSubDept ? matchedSubDept.name : rawSubDeptName;
  const subDepartmentId = matchedSubDept ? matchedSubDept.id : rawSubDeptId;
  const hasSubDept =
    hasDept &&
    (hasHierarchySelection(subDepartment) || hasHierarchySelection(subDepartmentId));

  if (!hasSubDept) {
    return {
      ...plantFields,
      department,
      departmentId,
      subDepartment: "",
      subDepartmentId: null,
      line: "",
      lineId: null,
      machine: "",
      machineId: null,
    };
  }

  const rawLineName = toCleanText(record.line ?? record.lineName);
  const rawLineId = hasHierarchySelection(record.lineId) ? record.lineId : null;

  const matchedLine = findMatchingHierarchyOption(rawLineId, rawLineName, lines);
  const line = matchedLine ? matchedLine.name : rawLineName;
  const lineId = matchedLine ? matchedLine.id : rawLineId;
  const hasLine =
    hasSubDept && (hasHierarchySelection(line) || hasHierarchySelection(lineId));

  if (!hasLine) {
    return {
      ...plantFields,
      department,
      departmentId,
      subDepartment,
      subDepartmentId,
      line: "",
      lineId: null,
      machine: "",
      machineId: null,
    };
  }

  const rawMachineName = toCleanText(record.machine ?? record.machineName);
  const rawMachineId = hasHierarchySelection(record.machineId)
    ? record.machineId
    : null;

  const matchedMachine = findMatchingHierarchyOption(
    rawMachineId,
    rawMachineName,
    machines
  );
  const machine = matchedMachine ? matchedMachine.name : rawMachineName;
  const machineId = matchedMachine ? matchedMachine.id : rawMachineId;

  return {
    ...plantFields,
    department,
    departmentId,
    subDepartment,
    subDepartmentId,
    line,
    lineId,
    machine,
    machineId,
  };
};

/**
 * Matches a row's candidate values (e.g. [user.department, user.departmentName, user.departmentId])
 * against a filter value (ID or Name) and optional resolved label (case-insensitive).
 */
export const matchesHierarchyFilterValue = (
  candidateValues = [],
  filterValue = "",
  filterLabel = ""
) => {
  if (!hasHierarchySelection(filterValue) && !hasHierarchySelection(filterLabel)) {
    return true;
  }

  const targets = [filterValue, filterLabel]
    .map((v) => toCleanText(v).toLowerCase())
    .filter(Boolean);

  if (targets.length === 0) return true;

  return candidateValues.some((candidate) => {
    const clean = toCleanText(candidate).toLowerCase();
    return clean !== "" && targets.includes(clean);
  });
};

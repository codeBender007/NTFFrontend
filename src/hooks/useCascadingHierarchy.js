import { useEffect, useMemo, useRef, useState } from "react";
import PlantApi from "@/features/lms/services/PlantApi";
import DepartmentApi from "@/features/lms/services/DepartmentApi";
import SubDepartmentApi from "@/features/lms/services/SubDepartmentApi";
import LinesApi from "@/features/lms/services/LinesApi";
import MachinesApi from "@/features/lms/services/MachinesApi";
import {
  hasHierarchySelection,
  normalizeHierarchyOptions,
  mergeUniqueHierarchyOptions,
  findMatchingHierarchyOption,
  filterDepartmentsForPlant,
  filterSubDepartmentsForDepartment,
  filterLinesForSubDepartment,
  filterMachinesForLine,
} from "@/utils/hierarchyCascade";

const isCanceledError = (err, signal) =>
  Boolean(
    signal?.aborted ||
      err?.name === "CanceledError" ||
      err?.name === "AbortError" ||
      err?.code === "ERR_CANCELED"
  );

/**
 * Dynamically fetches and filters dependent options in strict sequence:
 * (Optional Plant ->) Department -> Sub-Department -> Line -> Machine
 *
 * When `requirePlant` is true, `departmentOptions` stays empty until a Plant is selected
 * and is dynamically fetched/filtered for that Plant.
 *
 * Supports both fresh selections (Add User / Filters) and pre-populated saved selections
 * (Edit User / Edit Trainee / Assign Department), invoking `onOptionsResolved` asynchronously
 * when options arrive so ID-only or case-variant pre-populated records align cleanly.
 */
export function useCascadingHierarchy({
  enabled = true,
  requirePlant = false,
  plant = "",
  plantId = null,
  plants = [],
  department = "",
  departmentId = null,
  subDepartment = "",
  subDepartmentId = null,
  line = "",
  lineId = null,
  departments = [],
  fallbackDepartments = [],
  fallbackSubDepartments = [],
  fallbackLines = [],
  fallbackMachines = [],
  onOptionsResolved = null,
} = {}) {
  const [fetchedDepartments, setFetchedDepartments] = useState([]);
  const [fetchedSubDepartments, setFetchedSubDepartments] = useState([]);
  const [fetchedLines, setFetchedLines] = useState([]);
  const [fetchedMachines, setFetchedMachines] = useState([]);

  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [loadingSubDepartments, setLoadingSubDepartments] = useState(false);
  const [loadingLines, setLoadingLines] = useState(false);
  const [loadingMachines, setLoadingMachines] = useState(false);

  const onResolvedRef = useRef(onOptionsResolved);
  useEffect(() => {
    onResolvedRef.current = onOptionsResolved;
  }, [onOptionsResolved]);

  const hasPlant =
    !requirePlant ||
    hasHierarchySelection(plant) ||
    hasHierarchySelection(plantId);
  const hasDept =
    hasPlant &&
    (hasHierarchySelection(department) || hasHierarchySelection(departmentId));
  const hasSubDept =
    hasDept &&
    (hasHierarchySelection(subDepartment) || hasHierarchySelection(subDepartmentId));
  const hasLine =
    hasSubDept && (hasHierarchySelection(line) || hasHierarchySelection(lineId));

  // Resolve active parent IDs for API queries
  const resolvedPlantMatch = useMemo(
    () => (requirePlant ? findMatchingHierarchyOption(plantId, plant, plants) : null),
    [requirePlant, plantId, plant, plants]
  );

  const resolvedPlantKey =
    requirePlant && hasPlant
      ? String(resolvedPlantMatch?.id ?? (plantId || plant)).trim()
      : "";

  const fallbackScopedDepartments = useMemo(() => {
    if (!requirePlant || !hasPlant) return [];
    const source = fallbackDepartments.length > 0 ? fallbackDepartments : departments;
    return filterDepartmentsForPlant(
      source,
      resolvedPlantMatch?.id ?? (plantId || plant),
      plants,
      { fromScopedEndpoint: false }
    );
  }, [
    requirePlant,
    hasPlant,
    fallbackDepartments,
    departments,
    resolvedPlantMatch,
    plantId,
    plant,
    plants,
  ]);

  const departmentOptions = useMemo(() => {
    if (!requirePlant) return departments;
    if (!hasPlant) return [];
    return mergeUniqueHierarchyOptions(
      fetchedDepartments,
      fallbackScopedDepartments
    );
  }, [
    requirePlant,
    departments,
    hasPlant,
    fetchedDepartments,
    fallbackScopedDepartments,
  ]);

  const resolvedDeptMatch = useMemo(
    () => findMatchingHierarchyOption(departmentId, department, departmentOptions),
    [departmentId, department, departmentOptions]
  );

  const resolvedDeptKey = hasDept
    ? String(resolvedDeptMatch?.id ?? (departmentId || department)).trim()
    : "";

  const fallbackScopedSubDepartments = useMemo(() => {
    if (!hasDept) return [];
    return filterSubDepartmentsForDepartment(
      fallbackSubDepartments,
      resolvedDeptMatch?.id ?? (departmentId || department),
      departmentOptions,
      { fromScopedEndpoint: false }
    );
  }, [
    hasDept,
    fallbackSubDepartments,
    resolvedDeptMatch,
    departmentId,
    department,
    departmentOptions,
  ]);

  const subDepartmentOptions = useMemo(() => {
    if (!hasDept) return [];
    return mergeUniqueHierarchyOptions(
      fetchedSubDepartments,
      fallbackScopedSubDepartments
    );
  }, [hasDept, fetchedSubDepartments, fallbackScopedSubDepartments]);

  const resolvedSubDeptMatch = useMemo(
    () =>
      findMatchingHierarchyOption(
        subDepartmentId,
        subDepartment,
        subDepartmentOptions
      ),
    [subDepartmentId, subDepartment, subDepartmentOptions]
  );

  const resolvedSubDeptKey = hasSubDept
    ? String(
        resolvedSubDeptMatch?.id ?? (subDepartmentId || subDepartment)
      ).trim()
    : "";

  const fallbackScopedLines = useMemo(() => {
    if (!hasSubDept) return [];
    return filterLinesForSubDepartment(
      fallbackLines,
      resolvedSubDeptMatch?.id ?? (subDepartmentId || subDepartment),
      subDepartmentOptions,
      { fromScopedEndpoint: false }
    );
  }, [
    hasSubDept,
    fallbackLines,
    resolvedSubDeptMatch,
    subDepartmentId,
    subDepartment,
    subDepartmentOptions,
  ]);

  const lineOptions = useMemo(() => {
    if (!hasSubDept) return [];
    return mergeUniqueHierarchyOptions(fetchedLines, fallbackScopedLines);
  }, [hasSubDept, fetchedLines, fallbackScopedLines]);

  const resolvedLineMatch = useMemo(
    () => findMatchingHierarchyOption(lineId, line, lineOptions),
    [lineId, line, lineOptions]
  );

  const resolvedLineKey = hasLine
    ? String(resolvedLineMatch?.id ?? (lineId || line)).trim()
    : "";

  const fallbackScopedMachines = useMemo(() => {
    if (!hasLine) return [];
    return filterMachinesForLine(
      fallbackMachines,
      resolvedLineMatch?.id ?? (lineId || line),
      lineOptions,
      { fromScopedEndpoint: false }
    );
  }, [hasLine, fallbackMachines, resolvedLineMatch, lineId, line, lineOptions]);

  const machineOptions = useMemo(() => {
    if (!hasLine) return [];
    return mergeUniqueHierarchyOptions(fetchedMachines, fallbackScopedMachines);
  }, [hasLine, fetchedMachines, fallbackScopedMachines]);

  // 0. Dynamically load Departments when Plant is selected/pre-populated (if requirePlant is enabled)
  useEffect(() => {
    if (!requirePlant || !enabled || !hasPlant || !resolvedPlantKey) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          setFetchedDepartments([]);
          setLoadingDepartments(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    let active = true;

    const loadDepartments = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingDepartments(true);

      try {
        let normalized = [];
        let scopedSuccess = false;
        const canQueryById =
          resolvedPlantMatch?.id != null || /^\d+$/.test(resolvedPlantKey);
        const queryId = resolvedPlantMatch?.id ?? resolvedPlantKey;

        if (canQueryById) {
          try {
            const res = await PlantApi.getDepartmentsByPlant(queryId, {
              signal: controller.signal,
            });
            if (!active) return;
            normalized = normalizeHierarchyOptions(res?.data ?? res, [
              "departmentName",
              "name",
              "department_name",
              "deptName",
            ]);
            scopedSuccess = true;
          } catch (innerErr) {
            if (isCanceledError(innerErr, controller.signal)) return;
          }
        }

        if (normalized.length === 0 && active && !controller.signal.aborted) {
          try {
            const fallbackRes = await DepartmentApi.getDepartments({
              signal: controller.signal,
            });
            if (!active) return;
            normalized = normalizeHierarchyOptions(
              fallbackRes?.data ?? fallbackRes,
              ["departmentName", "name", "department_name", "deptName"]
            );
            scopedSuccess = false;
          } catch (fallbackErr) {
            if (isCanceledError(fallbackErr, controller.signal)) return;
          }
        }

        if (!active) return;
        const scoped = filterDepartmentsForPlant(
          normalized,
          queryId,
          plants,
          { fromScopedEndpoint: scopedSuccess }
        );
        setFetchedDepartments(scoped);

        if (onResolvedRef.current) {
          onResolvedRef.current("department", scoped);
        }
      } catch (err) {
        if (isCanceledError(err, controller.signal) || !active) return;
        setFetchedDepartments([]);
      } finally {
        if (active) {
          setLoadingDepartments(false);
        }
      }
    };

    loadDepartments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [requirePlant, enabled, hasPlant, resolvedPlantKey, resolvedPlantMatch, plants]);

  // 1. Dynamically load Sub-Departments when Department is selected/pre-populated
  useEffect(() => {
    if (!enabled || !hasDept || !resolvedDeptKey) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          setFetchedSubDepartments([]);
          setLoadingSubDepartments(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    let active = true;

    const loadSubDepartments = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingSubDepartments(true);

      try {
        let normalized = [];
        const canQueryById =
          resolvedDeptMatch?.id != null || /^\d+$/.test(resolvedDeptKey);
        const queryId = resolvedDeptMatch?.id ?? resolvedDeptKey;

        if (canQueryById) {
          try {
            const res = await SubDepartmentApi.getSubDepartmentsByDepartment(
              queryId,
              { signal: controller.signal }
            );
            if (!active) return;
            normalized = normalizeHierarchyOptions(res?.data ?? res, [
              "subDepartmentName",
              "name",
              "sub_department_name",
            ]);
          } catch (innerErr) {
            if (isCanceledError(innerErr, controller.signal)) return;
            const fallbackRes = await SubDepartmentApi.getSubDepartments(
              { departmentId: queryId },
              { signal: controller.signal }
            );
            if (!active) return;
            normalized = normalizeHierarchyOptions(
              fallbackRes?.data ?? fallbackRes,
              ["subDepartmentName", "name", "sub_department_name"]
            );
          }
        }

        if (!active) return;
        const scoped = filterSubDepartmentsForDepartment(
          normalized,
          queryId,
          departments,
          { fromScopedEndpoint: canQueryById }
        );
        setFetchedSubDepartments(scoped);

        if (onResolvedRef.current) {
          onResolvedRef.current("subDepartment", scoped);
        }
      } catch (err) {
        if (isCanceledError(err, controller.signal) || !active) return;
        setFetchedSubDepartments([]);
      } finally {
        if (active) {
          setLoadingSubDepartments(false);
        }
      }
    };

    loadSubDepartments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, hasDept, resolvedDeptKey, resolvedDeptMatch, departments]);

  // 2. Dynamically load Lines when Sub-Department is selected/pre-populated
  useEffect(() => {
    if (!enabled || !hasSubDept || !resolvedSubDeptKey) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          setFetchedLines([]);
          setLoadingLines(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    let active = true;

    const loadLines = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingLines(true);

      try {
        let normalized = [];
        const canQueryById =
          resolvedSubDeptMatch?.id != null || /^\d+$/.test(resolvedSubDeptKey);
        const queryId = resolvedSubDeptMatch?.id ?? resolvedSubDeptKey;

        if (canQueryById) {
          try {
            const res = await LinesApi.getLinesBySubDepartment(queryId, {
              signal: controller.signal,
            });
            if (!active) return;
            normalized = normalizeHierarchyOptions(res?.data ?? res, [
              "lineName",
              "name",
              "line_name",
            ]);
          } catch (innerErr) {
            if (isCanceledError(innerErr, controller.signal)) return;
          }

          if (normalized.length === 0 && active && !controller.signal.aborted) {
            try {
              const altRes = await SubDepartmentApi.getLinesBySubDepartment(
                queryId,
                { signal: controller.signal }
              );
              if (!active) return;
              normalized = normalizeHierarchyOptions(altRes?.data ?? altRes, [
                "lineName",
                "name",
                "line_name",
              ]);
            } catch (altErr) {
              if (isCanceledError(altErr, controller.signal)) return;
            }
          }
        }

        if (!active) return;
        const scoped = filterLinesForSubDepartment(
          normalized,
          queryId,
          subDepartmentOptions,
          { fromScopedEndpoint: canQueryById }
        );
        setFetchedLines(scoped);

        if (onResolvedRef.current) {
          onResolvedRef.current("line", scoped);
        }
      } catch (err) {
        if (isCanceledError(err, controller.signal) || !active) return;
        setFetchedLines([]);
      } finally {
        if (active) {
          setLoadingLines(false);
        }
      }
    };

    loadLines();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    enabled,
    hasSubDept,
    resolvedSubDeptKey,
    resolvedSubDeptMatch,
    subDepartmentOptions,
  ]);

  // 3. Dynamically load Machines when Line is selected/pre-populated
  useEffect(() => {
    if (!enabled || !hasLine || !resolvedLineKey) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          setFetchedMachines([]);
          setLoadingMachines(false);
        }
      });
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    let active = true;

    const loadMachines = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingMachines(true);

      try {
        let normalized = [];
        const canQueryById =
          resolvedLineMatch?.id != null || /^\d+$/.test(resolvedLineKey);
        const queryId = resolvedLineMatch?.id ?? resolvedLineKey;

        if (canQueryById) {
          try {
            const res = await MachinesApi.getMachinesByLine(queryId, {
              signal: controller.signal,
            });
            if (!active) return;
            normalized = normalizeHierarchyOptions(res?.data ?? res, [
              "machineName",
              "name",
              "machine_name",
            ]);
          } catch (innerErr) {
            if (isCanceledError(innerErr, controller.signal)) return;
          }

          if (normalized.length === 0 && active && !controller.signal.aborted) {
            try {
              const altRes = await LinesApi.getMachinesByLine(queryId, {
                signal: controller.signal,
              });
              if (!active) return;
              normalized = normalizeHierarchyOptions(altRes?.data ?? altRes, [
                "machineName",
                "name",
                "machine_name",
              ]);
            } catch (altErr) {
              if (isCanceledError(altErr, controller.signal)) return;
            }
          }
        }

        if (!active) return;
        const scoped = filterMachinesForLine(
          normalized,
          queryId,
          lineOptions,
          { fromScopedEndpoint: canQueryById }
        );
        setFetchedMachines(scoped);

        if (onResolvedRef.current) {
          onResolvedRef.current("machine", scoped);
        }
      } catch (err) {
        if (isCanceledError(err, controller.signal) || !active) return;
        setFetchedMachines([]);
      } finally {
        if (active) {
          setLoadingMachines(false);
        }
      }
    };

    loadMachines();
    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, hasLine, resolvedLineKey, resolvedLineMatch, lineOptions]);

  return {
    hasPlant,
    hasDept,
    hasSubDept,
    hasLine,
    departmentOptions,
    subDepartmentOptions,
    lineOptions,
    machineOptions,
    loadingDepartments,
    loadingSubDepartments,
    loadingLines,
    loadingMachines,
  };
}

export default useCascadingHierarchy;

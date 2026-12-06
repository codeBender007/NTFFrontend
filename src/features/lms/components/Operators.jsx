import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, CirclePlus, Pencil, Search, Trash2, X } from "lucide-react";
import Filters from "../../../components/Filters";
import DepartmentApi from "../services/DepartmentApi";
import SubDepartmentApi from "../services/SubDepartmentApi";
import LinesApi from "../services/LinesApi";
import MachinesApi from "../services/MachinesApi";
import {
  findMatchingHierarchyOption,
  reconcileUserHierarchyState,
} from "@/utils/hierarchyCascade";
import { useCascadingHierarchy } from "@/hooks/useCascadingHierarchy";
import {
  OPERATORS_STORAGE_KEY,
  createId,
  filterOperators,
  getOperatorDepartmentOptions,
  EMPTY_USER_FORM,
  USER_FORM_FIELDS,
  USER_COLUMNS,
  USER_DATE_KEYS,
  loadOperators,
  formatDate,
} from "../utils/operatorUtils";

const inputClass =
  "h-11 w-full rounded-xl border border-[#e2edf2] px-3 text-sm outline-none transition focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:opacity-70";

const normalizeHierarchyItems = (data, nameKeys = ["name"]) => {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.items)
        ? data.items
        : [];
  return list
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      let name = "";
      for (const k of nameKeys) {
        if (item[k]) {
          name = String(item[k]).trim();
          break;
        }
      }
      if (!name) return null;
      return {
        id: item.id ?? name,
        name,
        departmentId: item.departmentId ?? item.department_id,
        subDepartmentId: item.subDepartmentId ?? item.sub_department_id,
        lineId: item.lineId ?? item.line_id,
        raw: item,
      };
    })
    .filter(Boolean);
};

const Operators = ({ operators: propOperators, setOperators: propSetOperators }) => {
  const navigate = useNavigate();

  const [localOperators, setLocalOperators] = useState(loadOperators);

  const operators = propOperators ?? localOperators;
  const setOperators = propSetOperators ?? setLocalOperators;

  const [filterValues, setFilterValues] = useState({});
  const [search, setSearch] = useState("");
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingOperator, setEditingOperator] = useState(null);
  const [form, setForm] = useState(EMPTY_USER_FORM);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [toast, setToast] = useState("");
  const [apiDepartments, setApiDepartments] = useState([]);
  const [apiSubDepartments, setApiSubDepartments] = useState([]);
  const [apiLines, setApiLines] = useState([]);
  const [apiMachines, setApiMachines] = useState([]);

  useEffect(() => {
    if (!formModalOpen) return;
    let cancelled = false;
    const loadLookups = async () => {
      const [dRes, sdRes, lRes, mRes] = await Promise.allSettled([
        DepartmentApi.getDepartments(),
        SubDepartmentApi.getSubDepartments(),
        LinesApi.getLines(),
        MachinesApi.getMachines(),
      ]);
      if (cancelled) return;
      if (dRes.status === "fulfilled") {
        setApiDepartments(
          normalizeHierarchyItems(dRes.value?.data, [
            "departmentName",
            "name",
            "department_name",
          ]),
        );
      }
      if (sdRes.status === "fulfilled") {
        setApiSubDepartments(
          normalizeHierarchyItems(sdRes.value?.data, [
            "subDepartmentName",
            "name",
            "sub_department_name",
          ]),
        );
      }
      if (lRes.status === "fulfilled") {
        setApiLines(
          normalizeHierarchyItems(lRes.value?.data, [
            "lineName",
            "name",
            "line_name",
          ]),
        );
      }
      if (mRes.status === "fulfilled") {
        setApiMachines(
          normalizeHierarchyItems(mRes.value?.data, [
            "machineName",
            "name",
            "machine_name",
          ]),
        );
      }
    };
    loadLookups();
    return () => {
      cancelled = true;
    };
  }, [formModalOpen]);

  const showToast = (message) => {
    setToast(message);

    setTimeout(() => {
      setToast("");
    }, 2500);
  };

  /* ===================== TABLE DATA ===================== */

  const departmentOptions = getOperatorDepartmentOptions(operators);

  const tableRows = filterOperators(operators, {
    search,
    ...filterValues,
  });

  /* ===================== FORM MODAL ===================== */

  const setFormField = (key) => (event) => {
    setForm((previous) => ({
      ...previous,
      [key]: event.target.value,
    }));
  };

  const openAddModal = () => {
    setEditingOperator(null);

    const formWithSno = {
      ...EMPTY_USER_FORM,
      sno: operators.length + 1,
      empName: "",
      email: "",
    };

    setForm(formWithSno);
    setFormModalOpen(true);
  };

  const effectiveDepartments = useMemo(() => {
    if (apiDepartments.length > 0) return apiDepartments;
    return departmentOptions.map((name) => ({ id: name, name }));
  }, [apiDepartments, departmentOptions]);

  const effectiveSubDepartments = useMemo(() => {
    if (apiSubDepartments.length > 0) return apiSubDepartments;
    const map = new Map();
    operators.forEach((op) => {
      if (op.department && op.subDepartment) {
        map.set(`${op.department}::${op.subDepartment}`, {
          id: op.subDepartment,
          name: op.subDepartment,
          departmentName: op.department,
        });
      }
    });
    return Array.from(map.values());
  }, [apiSubDepartments, operators]);

  const effectiveLines = useMemo(() => {
    if (apiLines.length > 0) return apiLines;
    const map = new Map();
    operators.forEach((op) => {
      if (op.subDepartment && op.line) {
        map.set(`${op.subDepartment}::${op.line}`, {
          id: op.line,
          name: op.line,
          subDepartmentName: op.subDepartment,
        });
      }
    });
    return Array.from(map.values());
  }, [apiLines, operators]);

  const effectiveMachines = useMemo(() => {
    if (apiMachines.length > 0) return apiMachines;
    const map = new Map();
    operators.forEach((op) => {
      if (op.line && op.machine) {
        map.set(`${op.line}::${op.machine}`, {
          id: op.machine,
          name: op.machine,
          lineName: op.line,
        });
      }
    });
    return Array.from(map.values());
  }, [apiMachines, operators]);

  const openEditModal = (operator) => {
    setEditingOperator(operator);
    const reconciled = reconcileUserHierarchyState(operator, {
      departments: effectiveDepartments,
      subDepartments: effectiveSubDepartments,
      lines: effectiveLines,
      machines: effectiveMachines,
    });
    setForm({
      ...EMPTY_USER_FORM,
      ...operator,
      ...reconciled,
    });
    setFormModalOpen(true);
  };

  const handleViewOperator = (operator) => {
    navigate(`/lms/operator/${operator.id}`);
  };

  const handleSubmit = () => {
    const empName = form.empName?.trim();
    const email = form.email?.trim();

    if (!empName) {
      showToast("Please enter employee name.");
      return;
    }

    if (editingOperator) {
      const next = operators.map((operator) =>
        operator.id === editingOperator.id
          ? { ...operator, ...form, empName, email }
          : operator,
      );

      setOperators(next);
      localStorage.setItem(OPERATORS_STORAGE_KEY, JSON.stringify(next));
      showToast("Operator updated successfully.");
    } else {
      const next = [
        ...operators,
        {
          id: createId("operator"),
          ...form,
          sno: operators.length + 1,
          empName,
          email,
        },
      ];

      setOperators(next);
      localStorage.setItem(OPERATORS_STORAGE_KEY, JSON.stringify(next));
      showToast("Operator added successfully.");
    }

    setFormModalOpen(false);
  };

  /* ===================== DELETE ===================== */

  const openDeleteModal = (operator) => {
    setDeleteTarget(operator);
    setDeleteModalOpen(true);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;

    const next = operators.filter((operator) => operator.id !== deleteTarget.id);

    setOperators(next);
    localStorage.setItem(OPERATORS_STORAGE_KEY, JSON.stringify(next));
    showToast("Operator deleted successfully.");

    setDeleteModalOpen(false);
    setDeleteTarget(null);
  };

  const {
    hasDept: modalHasDept,
    hasSubDept: modalHasSubDept,
    hasLine: modalHasLine,
    subDepartmentOptions: modalSubDepartmentOptions,
    lineOptions: modalLineOptions,
    machineOptions: modalMachineOptions,
  } = useCascadingHierarchy({
    enabled: formModalOpen,
    department: form.department,
    departmentId: form.departmentId,
    subDepartment: form.subDepartment,
    subDepartmentId: form.subDepartmentId,
    line: form.line,
    lineId: form.lineId,
    departments: effectiveDepartments,
    fallbackSubDepartments: effectiveSubDepartments,
    fallbackLines: effectiveLines,
    fallbackMachines: effectiveMachines,
  });

  const renderFormField = (field) => {
    const value = form[field.key] || "";

    if (field.key === "department") {
      const matchedDept = findMatchingHierarchyOption(
        form.departmentId,
        value,
        effectiveDepartments,
      );
      const activeValue = matchedDept ? matchedDept.name : value;
      const rawOptions = effectiveDepartments.map((d) => d.name);
      const options =
        activeValue &&
        !rawOptions.some(
          (opt) => opt.toLowerCase() === String(activeValue).toLowerCase(),
        )
          ? [activeValue, ...rawOptions]
          : rawOptions;
      return (
        <select
          value={activeValue}
          onChange={(event) => {
            const selectedName = event.target.value;
            const deptObj = findMatchingHierarchyOption(
              selectedName,
              selectedName,
              effectiveDepartments,
            );
            setForm((prev) => ({
              ...prev,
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
          className={inputClass}
        >
          <option value="">Select department</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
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
        <select
          value={activeValue}
          disabled={!modalHasDept}
          onChange={(event) => {
            const selectedName = event.target.value;
            const subObj = findMatchingHierarchyOption(
              selectedName,
              selectedName,
              modalSubDepartmentOptions,
            );
            setForm((prev) => ({
              ...prev,
              subDepartment: selectedName,
              subDepartmentId: subObj?.id ?? null,
              line: "",
              lineId: null,
              machine: "",
              machineId: null,
            }));
          }}
          className={inputClass}
        >
          <option value="">
            {!modalHasDept ? "Select department first" : "Select sub department"}
          </option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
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
            setForm((prev) => ({
              ...prev,
              line: selectedName,
              lineId: lineObj?.id ?? null,
              machine: "",
              machineId: null,
            }));
          }}
          className={inputClass}
        >
          <option value="">
            {!modalHasSubDept ? "Select sub department first" : "Select line"}
          </option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (field.key === "machine") {
      const matchedMachine = modalHasLine
        ? findMatchingHierarchyOption(form.machineId, value, modalMachineOptions)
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
            setForm((prev) => ({
              ...prev,
              machine: selectedName,
              machineId: machObj?.id ?? null,
            }));
          }}
          className={inputClass}
        >
          <option value="">
            {!modalHasLine ? "Select line first" : "Select machine"}
          </option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "select") {
      const rawOptions = field.options || [];
      const options =
        value && !rawOptions.includes(value)
          ? [value, ...rawOptions]
          : rawOptions;

      return (
        <select
          value={value}
          onChange={setFormField(field.key)}
          className={inputClass}
        >
          <option value="">Select {field.label.toLowerCase()}</option>

          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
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
    <div className="text-[#26364d]">
      <section className="py-4">
        <div className="overflow-hidden rounded-2xl md:rounded-3xl border border-[#e2edf2] bg-white/85 backdrop-blur-md shadow-[0_4px_24px_rgba(15,23,42,0.03)]">
          {/* PAGE HEADER */}

          <div className="flex flex-col gap-4 border-b border-[#e2edf2] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-[18px]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f7f5] border border-[#0d9488]/20 text-[#0d9488] shadow-xs">
                <Building2 size={20} className="text-[#0d9488]" />
              </div>

              <div className="min-w-0">
                <h1 className="text-[15px] font-bold text-[#0f172a]">Operators</h1>

                <p className="mt-0.5 text-xs text-[#64748b]">
                  Manage operators and their details
                </p>
              </div>
            </div>

            <button
              onClick={openAddModal}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0d9488] to-[#14b8a6] hover:from-[#0f766e] hover:to-[#0d9488] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#0d9488]/25 transition-all sm:w-auto"
            >
              <CirclePlus size={16} />
              Add Operator
            </button>
          </div>

          {/* FILTERS */}

          <div className="m-4 sm:m-5">
            <Filters
              values={filterValues}
              onChange={setFilterValues}
            />
          </div>

          {/* TABLE */}

          <div className="mx-4 mb-4 overflow-hidden rounded-[14px] border border-[#e3e6eb] sm:mx-5 sm:mb-5">
            {/* TABLE TOOLBAR */}

            <div className="flex flex-col gap-3 border-b border-[#edf0f3] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-[#26364d]">
                  Operators
                </h3>
              </div>

              <div className="relative w-full sm:w-auto sm:max-w-[300px]">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search..."
                  className="h-9 w-full rounded-xl border border-[#e2edf2] bg-white pl-9 pr-3 text-[13px] text-[#0f172a] outline-none transition focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/15"
                />
              </div>
            </div>

            {/* TABLE BODY */}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[3200px] border-collapse">
                <thead>
                  <tr className="bg-[#f5f6f8]">
                    {[
                      ...USER_COLUMNS.map((column) => column.label),
                      "Actions",
                    ].map((column) => (
                      <th
                        key={column}
                        className="border-r border-[#e1e4e8] px-3 py-3 text-left text-[12px] font-bold uppercase text-[#3b4b62] last:border-r-0 sm:px-4"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {tableRows.length === 0 ? (
                    <tr>
                      <td colSpan={USER_COLUMNS.length + 1} className="p-0">
                        <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                          <Building2 size={42} className="mb-3 opacity-40" />

                          <p className="mb-4 text-sm">No operators found.</p>

                          <button
                            onClick={openAddModal}
                            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0d9488] to-[#14b8a6] hover:from-[#0f766e] hover:to-[#0d9488] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0d9488]/25 transition-all"
                          >
                            <CirclePlus size={15} />
                            Add Operator
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    tableRows.map((operator, index) => (
                      <tr
                        key={operator.id}
                        className="group border-b border-[#edf0f2] last:border-0 hover:bg-[#F7F7F5]"
                      >
                        {USER_COLUMNS.map((column) => (
                          <td
                            key={column.key}
                            className="border-r border-[#edf0f2] px-3 py-3 text-[14px] text-[#44556c] last:border-r-0 sm:px-4"
                          >
                            {column.key === "sno" ? (
                              index + 1
                            ) : column.key === "empName" ? (
                              <button
                                type="button"
                                onClick={() => handleViewOperator(operator)}
                                className="font-semibold text-[#0f172a] transition hover:text-[#0d9488] hover:underline"
                              >
                                {operator[column.key]}
                              </button>
                            ) : USER_DATE_KEYS.includes(column.key) ? (
                              formatDate(operator[column.key])
                            ) : (
                              operator[column.key] || "-"
                            )}
                          </td>
                        ))}

                        <td className="border-r border-[#edf0f2] px-3 py-3 text-[14px] text-[#44556c] last:border-r-0 sm:px-4">
                          <div className="flex gap-2">
                            <button
                              title="Edit operator"
                              onClick={() => openEditModal(operator)}
                              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[#e2edf2] bg-[#f8fafc] text-[#0f172a] transition hover:bg-[#e6f7f5] hover:text-[#0d9488]"
                            >
                              <Pencil size={15} />
                            </button>

                            <button
                              title="Delete operator"
                              onClick={() => openDeleteModal(operator)}
                              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-[#fff0ee] text-[#e74c3c] transition hover:bg-[#ffe3df]"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ADD / EDIT MODAL */}

      {formModalOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-[#141928]/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setFormModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[720px] overflow-hidden rounded-[17px] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e3e6eb] px-5 py-[18px]">
              <h2 className="text-base font-bold">
                {editingOperator ? "Edit Operator" : "Add Operator"}
              </h2>

              <button
                onClick={() => setFormModalOpen(false)}
                className="text-gray-500 hover:text-gray-800"
              >
                <X size={21} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {USER_FORM_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="mb-2 block text-xs font-semibold">
                      {field.label}
                      {field.key === "empName" && (
                        <span className="ml-0.5 text-[#e74c3c]">*</span>
                      )}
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

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-[#e3e6eb] pt-4 sm:flex-row sm:justify-end">
                <button
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg bg-[#F7F7F5] border border-[#E5E5E5] px-4 py-2.5 text-xs font-semibold text-[#171717] hover:bg-[#F2F2EF]"
                >
                  Cancel
                </button>

                <button
                  onClick={handleSubmit}
                  className="rounded-xl bg-gradient-to-r from-[#0d9488] to-[#14b8a6] hover:from-[#0f766e] hover:to-[#0d9488] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#0d9488]/25 transition-all"
                >
                  {editingOperator ? "Save Changes" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-[#141928]/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDeleteModalOpen(false);
            }
          }}
        >
          <div className="max-h-full w-full max-w-[520px] overflow-hidden rounded-[17px] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e3e6eb] px-5 py-[18px]">
              <h2 className="text-base font-bold">Confirm Delete</h2>

              <button
                onClick={() => setDeleteModalOpen(false)}
                className="text-gray-500 hover:text-gray-800"
              >
                <X size={21} />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              <div className="text-sm leading-6 text-gray-600">
                Are you sure you want to delete{" "}
                <strong className="text-gray-900">
                  "{deleteTarget?.empName}"
                </strong>
                ?
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2 border-t border-[#e3e6eb] pt-4 sm:flex-row sm:justify-end">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="rounded-lg bg-gray-100 px-4 py-2.5 text-xs font-semibold text-gray-600"
                >
                  Cancel
                </button>

                <button
                  onClick={handleDelete}
                  className="rounded-lg bg-[#fff0ee] px-4 py-2.5 text-xs font-semibold text-[#e74c3c]"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}

      {toast && (
        <div className="fixed bottom-4 right-4 z-[1000] max-w-[calc(100vw-2rem)] rounded-xl border-l-4 border-[#0d9488] bg-[#0f172a] px-5 py-3 text-xs font-medium text-white shadow-xl sm:bottom-6 sm:right-6">
          {toast}
        </div>
      )}
    </div>
  );
};

export default Operators;
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, Loader2, ArrowRight, AlertCircle } from "lucide-react";
import AuthApi from "../services/AuthApi";
import UserApi from "@/features/lms/services/UserApi.js";
import {
  DOJO_TRAINEE_DESIGNATION,
  findStoredTraineeRecord,
  isDisabledTraineeRecord,
  isDojoTrainee,
  isExcludedEmployeeDesignation,
  isHodUser,
  isRegularEmployeeUser,
  mergeBackendUsersWithTrainees,
} from "@/features/lms/utils/traineeUtils.js";
import {
  applyRoleDesignationOverrides,
  applyUserLocalOverrides,
} from "@/features/lms/utils/userUtils.js";
import {
  saveSession,
  saveEmployeeSession,
  saveDojoTrainerSession,
  saveThreeDayTraineeSession,
  saveHodSession,
  clearAuthSession,
  getUser,
  getSupervisorDepartment,
  updateStoredUser,
  isAuthenticated,
  isEmployee,
  isSupervisor,
  isDojoTrainer,
  isHod,
} from "../utils/authStorage";
import ntfLogo from "@/assets/images/NTF_logo_black.png";
import loginBg from "@/assets/images/login-bg.png";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // If already authenticated, redirect straight to the corresponding portal
  useEffect(() => {
    if (isAuthenticated()) {
      const currentUser = getUser();
      if (isDojoTrainee(currentUser) && !currentUser?.isDepartmentAssigned) {
        navigate("/trainee", { replace: true });
      } else if (isDojoTrainer(currentUser)) {
        navigate("/dojo-trainer", { replace: true });
      } else if (isHod(currentUser)) {
        navigate("/hod", { replace: true });
      } else if (isSupervisor(currentUser)) {
        navigate("/supervisor", { replace: true });
      } else if (isEmployee(currentUser)) {
        navigate("/employee", { replace: true });
      } else {
        navigate("/home", { replace: true });
      }
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    const trimmedInput = email.trim();
    const trimmedPassword = String(password).trim();

    // 1. Client-side empty field validation
    if (!trimmedInput) {
      setErrorMessage("Please enter your username or email.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setIsLoading(true);
    clearAuthSession();

    try {
      const normalizedInput = trimmedInput.toLowerCase();

      // 2. Primary Backend Auth API login (Admin, Supervisor via name+paycode, & Operator)
      let authApiError = null;
      try {
        const res = await AuthApi.login({
          email: trimmedInput,
          password: password,
        });
        saveSession(res.data);

        // Hydrate any in-place Users Table / Dojo Trainer promotion updates into the active session
        const sessionUser = getUser();
        if (sessionUser) {
          const overridden = applyUserLocalOverrides([sessionUser])[0];
          const storedTrainee = isDojoTrainee(overridden || sessionUser)
            ? findStoredTraineeRecord(overridden || sessionUser)
            : null;
          const mergedUpdates = {
            ...(overridden || {}),
            ...(storedTrainee?.isDepartmentAssigned ? storedTrainee : {}),
          };
          if (Object.keys(mergedUpdates).length > 0) {
            updateStoredUser(mergedUpdates);
          }
        }

        const freshUser = getUser();
        if (isDojoTrainee(freshUser) && !freshUser?.isDepartmentAssigned) {
          navigate("/trainee", { replace: true });
        } else if (isDojoTrainer(freshUser)) {
          navigate("/dojo-trainer", { replace: true });
        } else if (isHod(freshUser)) {
          navigate("/hod", { replace: true });
        } else if (isSupervisor(freshUser)) {
          const currentSup = getUser();
          const deptInfo = getSupervisorDepartment(currentSup);
          if (deptInfo.departmentId === null || !deptInfo.departmentName) {
            try {
              const resolved = await UserApi.resolveSupervisorDepartment(currentSup);
              if (resolved.hasDepartment) {
                updateStoredUser({
                  ...(resolved.matchedUser?.id != null && currentSup?.id == null
                    ? { id: resolved.matchedUser.id }
                    : {}),
                  departmentId: resolved.departmentId,
                  department_id: resolved.departmentId,
                  departmentName: resolved.departmentName,
                  department_name: resolved.departmentName,
                  department:
                    resolved.departmentName ||
                    (resolved.departmentId !== null ? String(resolved.departmentId) : ""),
                });
              }
            } catch (deptErr) {
              console.warn(
                "[Login] Could not pre-hydrate supervisor department during login:",
                deptErr?.message
              );
            }
          }
          navigate("/supervisor", { replace: true });
        } else if (isEmployee(freshUser)) {
          navigate("/employee", { replace: true });
        } else {
          navigate("/home", { replace: true });
        }
        return;
      } catch (err) {
        authApiError = err;
      }

      // 4. Live Operator & Trainee Login via backend Users API + stored/seed Trainee employees
      // Matches Designation === "Operator" or "Trainee",
      // Username/Email === name/empName (case-insensitive, trimmed),
      // Password === paycode/payCode/traineeId (trimmed string comparison)
      let liveUsers = [];
      try {
        liveUsers = await UserApi.getAllUsers();
      } catch (usersErr) {
        console.warn("Live Users API check failed during login:", usersErr?.message);
      }

      const storedTrainees = mergeBackendUsersWithTrainees([]);
      const overriddenLiveUsers = applyUserLocalOverrides(
        Array.isArray(liveUsers) ? liveUsers : []
      );
      const loginCandidates = [...overriddenLiveUsers, ...storedTrainees];

      const matchedHod = overriddenLiveUsers.find((u) => {
        if (!isHodUser(u)) return false;
        const uStatus = String(u?.status || "").trim().toLowerCase();
        if (u?.active === false || u?.isActive === false || u?.is_active === false || uStatus === "inactive" || uStatus === "disabled") {
          return false;
        }
        const uPassword = String(u?.password ?? "").trim();
        const uPayCode = String(u?.payCode ?? u?.paycode ?? "").trim();
        const pwdMatches =
          (uPassword && uPassword === trimmedPassword) ||
          (!uPassword && uPayCode && uPayCode.toLowerCase() === trimmedPassword.toLowerCase());
        if (!pwdMatches) return false;

        const uEmpName = String(u?.empName ?? u?.emp_name ?? "").trim().toLowerCase();
        const uName = String(u?.name ?? "").trim().toLowerCase();
        const uUsername = String(u?.username ?? "").trim().toLowerCase();
        const uEmail = String(u?.email ?? "").trim().toLowerCase();
        return (
          (uEmpName && uEmpName === normalizedInput) ||
          (uName && uName === normalizedInput) ||
          (uUsername && uUsername === normalizedInput) ||
          (uEmail && uEmail === normalizedInput)
        );
      });

      if (matchedHod) {
        const resolvedName =
          matchedHod.empName ?? matchedHod.emp_name ?? matchedHod.name ?? trimmedInput;
        saveHodSession({
          id: matchedHod.id,
          name: resolvedName,
          empName: resolvedName,
          username: resolvedName,
          payCode: matchedHod.payCode ?? matchedHod.paycode ?? "",
          department: matchedHod.departmentName ?? matchedHod.department ?? "",
          departmentId: matchedHod.departmentId ?? matchedHod.department_id ?? null,
          departmentName: matchedHod.departmentName ?? matchedHod.department ?? "",
          designation: matchedHod.designation ?? "HOD",
          email: matchedHod.email ?? "",
          mobileNo: matchedHod.mobileNo ?? "",
        });
        navigate("/hod", { replace: true });
        return;
      }

      const matchedDojoTrainer = liveUsers.find((u) => {
        const designationNorm = String(u?.designation || "")
          .trim()
          .toLowerCase()
          .replace(/[_-]+/g, " ")
          .replace(/\s+/g, " ");
        if (designationNorm !== "dojo trainer") return false;

        const uPassword = String(u?.password ?? "").trim();
        const uPayCode = String(u?.payCode ?? u?.paycode ?? "").trim();
        const pwdMatches =
          (uPassword && uPassword === trimmedPassword) ||
          (uPayCode && uPayCode.toLowerCase() === trimmedPassword.toLowerCase());
        if (!pwdMatches) return false;

        const uEmpName = String(u?.empName ?? u?.emp_name ?? "").trim().toLowerCase();
        const uName = String(u?.name ?? "").trim().toLowerCase();
        const uUsername = String(u?.username ?? "").trim().toLowerCase();
        const uEmail = String(u?.email ?? "").trim().toLowerCase();

        return (
          (uEmpName && uEmpName === normalizedInput) ||
          (uName && uName === normalizedInput) ||
          (uUsername && uUsername === normalizedInput) ||
          (uEmail && uEmail === normalizedInput)
        );
      });

      if (matchedDojoTrainer) {
        const resolvedName =
          matchedDojoTrainer.empName ??
          matchedDojoTrainer.emp_name ??
          matchedDojoTrainer.name ??
          trimmedInput;

        saveDojoTrainerSession({
          id: matchedDojoTrainer.id,
          name: resolvedName,
          empName: resolvedName,
          emp_name: resolvedName,
          username: resolvedName,
          payCode: matchedDojoTrainer.payCode ?? matchedDojoTrainer.paycode ?? "",
          department:
            matchedDojoTrainer.departmentName ?? matchedDojoTrainer.department ?? "",
          departmentId:
            matchedDojoTrainer.departmentId ?? matchedDojoTrainer.department_id ?? null,
          departmentName:
            matchedDojoTrainer.departmentName ?? matchedDojoTrainer.department_name ?? "",
          designation: matchedDojoTrainer.designation ?? "Dojo Trainer",
          email: matchedDojoTrainer.email ?? "",
          mobileNo: matchedDojoTrainer.mobileNo ?? "",
          role: "DOJO_TRAINER",
          isDojoTrainer: true,
        });

        navigate("/dojo-trainer", { replace: true });
        return;
      }

      const normalizedLiveUsers = applyRoleDesignationOverrides(
        (Array.isArray(liveUsers) ? liveUsers : []).map((u) => {
          if (!u || typeof u !== "object") return u;
          const deptObj =
            u.department && typeof u.department === "object" ? u.department : null;
          return {
            ...u,
            id: u.id ?? u.user_id ?? u.userId ?? null,
            traineeId:
              u.traineeId ??
              u.trainee_id ??
              u.empId ??
              u.emp_id ??
              (u.id != null ? String(u.id) : ""),
            payCode: u.payCode ?? u.paycode ?? u.pay_code ?? "",
            empName: u.empName ?? u.emp_name ?? u.traineeName ?? u.trainee_name ?? u.name ?? "",
            name: u.name ?? u.empName ?? u.emp_name ?? u.traineeName ?? u.trainee_name ?? "",
            joiningDate: u.dateOfJoining ?? u.date_of_joining ?? u.joiningDate ?? "",
            dateOfJoining: u.dateOfJoining ?? u.date_of_joining ?? u.joiningDate ?? "",
            leavingDate: u.leavingDate ?? u.leaving_date ?? "",
            department:
              u.departmentName ??
              u.department_name ??
              deptObj?.departmentName ??
              deptObj?.name ??
              (typeof u.department === "string" ? u.department : ""),
            departmentId:
              u.departmentId ?? u.department_id ?? deptObj?.id ?? null,
            isDojo:
              u.isDojo === "Yes" || u.isDojo === true || u.is_dojo === true
                ? "Yes"
                : (u.isDojo ?? "No"),
            isTrainee: u.isTrainee ?? u.is_trainee ?? false,
            trainingDay: u.trainingDay ?? u.training_day ?? undefined,
            trainingStatus: u.trainingStatus ?? u.training_status ?? undefined,
          };
        })
      );

      const allDojoTrainees = mergeBackendUsersWithTrainees(normalizedLiveUsers, {
        includeDisabled: true,
      });
      const dojoTrainees = allDojoTrainees.filter(
        (t) => !isDisabledTraineeRecord(t)
      );
      const normalizeNameStr = (val) =>
        String(val ?? "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
      const normalizedInputName = normalizeNameStr(trimmedInput);

      const matchesTraineeCreds = (t) => {
        if (!isDojoTrainee(t) || t?.isDepartmentAssigned) return false;

        const candidateNames = [
          t?.empName,
          t?.emp_name,
          t?.traineeName,
          t?.trainee_name,
          t?.name,
          t?.username,
        ]
          .map(normalizeNameStr)
          .filter(Boolean);

        if (!candidateNames.includes(normalizedInputName)) return false;

        const uPassword = String(t?.password ?? "").trim();
        return Boolean(uPassword && uPassword === trimmedPassword);
      };

      const matchedDisabledTrainee = allDojoTrainees.find(
        (t) => isDisabledTraineeRecord(t) && matchesTraineeCreds(t)
      );
      if (matchedDisabledTrainee) {
        const reasonText =
          matchedDisabledTrainee.disabledReason === "Absent"
            ? "absence"
            : "evaluation failure";
        throw new Error(
          `Your DOJO Trainee account has been disabled due to ${reasonText}. Please contact your Dojo Trainer.`
        );
      }

      const matchedDojoTrainee = dojoTrainees.find(matchesTraineeCreds);

      if (matchedDojoTrainee) {
        const isUnderThreeDayTraining =
          !matchedDojoTrainee.isDepartmentAssigned &&
          matchedDojoTrainee.trainingStatus === "In Progress";

        if (!isUnderThreeDayTraining) {
          throw new Error(
            "This trainee is no longer in the active 3-day Dojo training period."
          );
        }

        const resolvedName =
          matchedDojoTrainee.empName ?? matchedDojoTrainee.name ?? trimmedInput;
        const resolvedTraineeId = String(
          matchedDojoTrainee.traineeId ??
          matchedDojoTrainee.payCode ??
          matchedDojoTrainee.id ??
          trimmedPassword
        ).trim();
        const resolvedJoiningDate =
          matchedDojoTrainee.joiningDate ?? matchedDojoTrainee.dateOfJoining ?? "";

        saveThreeDayTraineeSession({
          id: matchedDojoTrainee.id ?? matchedDojoTrainee.backendUserId ?? resolvedTraineeId,
          backendUserId: matchedDojoTrainee.backendUserId ?? null,
          traineeKey: matchedDojoTrainee.traineeKey ?? "",
          traineeId: resolvedTraineeId,
          payCode: matchedDojoTrainee.payCode ?? resolvedTraineeId,
          paycode: matchedDojoTrainee.payCode ?? resolvedTraineeId,
          cardNo: matchedDojoTrainee.cardNo ?? "",
          name: resolvedName,
          empName: resolvedName,
          username: resolvedName,
          joiningDate: resolvedJoiningDate,
          dateOfJoining: resolvedJoiningDate,
          trainingDay: matchedDojoTrainee.trainingDay || "Day 1",
          dayNumber: matchedDojoTrainee.dayNumber || 1,
          trainingStage: matchedDojoTrainee.trainingStage || "Day 1",
          trainingStatus: "Under 3 Days Training",
          shift: matchedDojoTrainee.shift ?? "",
          designation: matchedDojoTrainee.designation ?? DOJO_TRAINEE_DESIGNATION,
          email: matchedDojoTrainee.email ?? "",
          mobileNo: matchedDojoTrainee.number ?? matchedDojoTrainee.mobileNo ?? "",
          role: "dojo_trainee",
          isThreeDayTrainee: true,
        });

        navigate("/trainee", { replace: true });
        return;
      }

      const matchedOperator = loginCandidates.find((u) => {
        const isEligibleEmployee =
          isRegularEmployeeUser(u) ||
          (Boolean(u?.isDepartmentAssigned) &&
            !isExcludedEmployeeDesignation(u?.designation) &&
            !isDojoTrainee(u));
        if (!isEligibleEmployee) return false;

        const uPassword = String(u?.password ?? "").trim();
        const uPayCode = String(
          u?.payCode ?? u?.paycode ?? u?.traineeId ?? ""
        ).trim();
        const uTraineeId = String(u?.traineeId ?? "").trim();
        const pwdLower = trimmedPassword.toLowerCase();
        const pwdMatches =
          (uPassword && uPassword === trimmedPassword) ||
          (!uPassword &&
            ((uPayCode && uPayCode.toLowerCase() === pwdLower) ||
              (uTraineeId && uTraineeId.toLowerCase() === pwdLower)));
        if (!pwdMatches) {
          return false;
        }

        const uEmpName = String(u?.empName ?? "").trim().toLowerCase();
        const uName = String(u?.name ?? "").trim().toLowerCase();
        const uUsername = String(u?.username ?? "").trim().toLowerCase();
        const uEmail = String(u?.email ?? "").trim().toLowerCase();

        return (
          (uEmpName && uEmpName === normalizedInput) ||
          (uName && uName === normalizedInput) ||
          (uUsername && uUsername === normalizedInput) ||
          (uEmail && uEmail === normalizedInput)
        );
      });

      if (matchedOperator) {
        const resolvedName =
          matchedOperator.empName ?? matchedOperator.name ?? trimmedInput;
        const resolvedPayCode = String(
          matchedOperator.payCode ??
          matchedOperator.paycode ??
          matchedOperator.traineeId ??
          trimmedPassword
        ).trim();
        const resolvedJoiningDate =
          matchedOperator.dateOfJoining ?? matchedOperator.joiningDate ?? "";

        saveEmployeeSession({
          id: matchedOperator.id,
          traineeId: matchedOperator.traineeId ?? resolvedPayCode,
          name: resolvedName,
          empName: resolvedName,
          username: resolvedName,
          payCode: resolvedPayCode,
          paycode: resolvedPayCode,
          cardNo: matchedOperator.cardNo ?? matchedOperator.cardNumber ?? "",
          cardNumber: matchedOperator.cardNumber ?? matchedOperator.cardNo ?? "",
          skillLevel: matchedOperator.skillLevel || "Level 1",
          joiningDate: resolvedJoiningDate,
          dateOfJoining: resolvedJoiningDate,
          department:
            matchedOperator.departmentName ?? matchedOperator.department ?? "",
          departmentId: matchedOperator.departmentId ?? null,
          subDepartment:
            matchedOperator.subDepartmentName ??
            matchedOperator.subDepartment ??
            "",
          subDepartmentId: matchedOperator.subDepartmentId ?? null,
          line: matchedOperator.lineName ?? matchedOperator.line ?? "",
          lineId: matchedOperator.lineId ?? null,
          machine:
            matchedOperator.machineName ?? matchedOperator.machine ?? "",
          machineId: matchedOperator.machineId ?? null,
          shift: matchedOperator.shift ?? "",
          plant:
            matchedOperator.plantId != null
              ? String(matchedOperator.plantId)
              : (matchedOperator.plant ?? ""),
          plantLocation: matchedOperator.plantLocation ?? "",
          designation: matchedOperator.designation ?? "Operator",
          isDepartmentAssigned: Boolean(matchedOperator.isDepartmentAssigned),
          email: matchedOperator.email ?? "",
          mobileNo: matchedOperator.mobileNo ?? "",
          role: "OPERATOR",
          isEmployee: true,
        });

        navigate("/employee", { replace: true });
        return;
      }

      // 5. Neither Auth API nor live Operator/Trainee lookup matched -> surface error
      throw authApiError || new Error("Invalid username/email or password.");
    } catch (err) {
      const data = err?.response?.data;
      let backendError = null;

      if (typeof data?.detail === "string") {
        backendError = data.detail;
      } else if (Array.isArray(data?.errors)) {
        backendError = data.errors.map((item) => item.msg || item.detail).join("; ");
      } else if (Array.isArray(data?.detail)) {
        backendError = data.detail.map((item) => item.msg || item.detail).join("; ");
      } else if (data?.message) {
        backendError = data.message;
      } else if (err?.response?.status === 401) {
        backendError = "Invalid username/email or password. Please try again.";
      } else if (err?.response?.status === 422) {
        backendError = "Invalid credentials. Please verify your username/email and password.";
      } else if (!err?.response) {
        backendError = "Unable to connect to authentication server. Please try again.";
      } else {
        backendError = err?.message || "An unexpected error occurred. Please try again.";
      }

      setErrorMessage(
        typeof backendError === "string" ? backendError : JSON.stringify(backendError)
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col justify-center items-center px-4 py-8 font-sans select-none relative bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url(${loginBg})` }}
    >
      <div className="w-full max-w-[420px] flex flex-col items-center">
        {/* NTF Brand Logo Centered Above Card */}
        <div className="mb-2 sm:mb-2.5 flex justify-center">
          <img
            src={ntfLogo}
            alt="NTF Group Holding"
            className="h-24 sm:h-28 w-auto max-w-[280px] object-contain mix-blend-multiply"
          />
        </div>

        {/* Login Card Container */}
        <div className="w-full bg-white rounded-2xl shadow-[0_10px_35px_rgba(0,0,0,0.06)] border border-slate-100/90 p-7 sm:p-9">
          {/* Card Title & Subtitle */}
          <div className="text-center mb-6">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0f1f38] tracking-tight">
              Sign in to your account
            </h1>
            <p className="text-xs text-slate-500 mt-1.5 font-normal">
              NTF Operations & Learning Management Portal
            </p>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="mb-5 flex items-start space-x-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <div className="leading-relaxed font-medium">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username or Email Field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Username or Email
              </label>
              <div className="flex items-center bg-[#edf3fb] border border-[#d9e6f7] rounded-xl px-3.5 py-2.5 focus-within:border-[#0d254c] focus-within:ring-2 focus-within:ring-[#0d254c]/10 transition-all">
                <Mail className="w-4 h-4 text-slate-400 mr-2.5 shrink-0 stroke-[1.8]" />
                <input
                  id="email"
                  name="email"
                  type="text"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Username or Email"
                  disabled={isLoading}
                  className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none font-medium disabled:opacity-60"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="flex items-center bg-[#edf3fb] border border-[#d9e6f7] rounded-xl px-3.5 py-2.5 focus-within:border-[#0d254c] focus-within:ring-2 focus-within:ring-[#0d254c]/10 transition-all">
                <Lock className="w-4 h-4 text-slate-400 mr-2.5 shrink-0 stroke-[1.8]" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••••••"
                  disabled={isLoading}
                  className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none font-medium disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-slate-400 hover:text-slate-600 focus:outline-hidden cursor-pointer ml-2 shrink-0 transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 stroke-[1.8]" />
                  ) : (
                    <Eye className="w-4 h-4 stroke-[1.8]" />
                  )}
                </button>
              </div>
            </div>

            {/* Sign In Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 bg-[#0d254c] hover:bg-[#153466] active:scale-[0.99] text-white font-semibold text-sm rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white mr-1.5" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.2]" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer info below card */}
        <p className="text-center text-xs text-slate-400 mt-7">
          &copy; {new Date().getFullYear()} NTF Group. All rights reserved.
        </p>
      </div>
    </div>
  );
}

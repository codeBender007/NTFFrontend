import React, { Suspense, lazy } from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { isAuthenticated, isEmployee, isSupervisor, isDojoTrainer, isThreeDayTrainee, isHod } from '@/features/auth/utils/authStorage.js'
import RouteErrorBoundary from '@/components/RouteErrorBoundary.jsx'

// Auth Pages (Eagerly loaded for instant login performance)
import Login from '@/features/auth/pages/Login.jsx'

// Retries a lazy route import once after brief pause if Vite is finalizing optimizeDeps
const lazyWithRetry = (importer) =>
  lazy(async () => {
    try {
      return await importer()
    } catch (err) {
      await new Promise((resolve) => setTimeout(resolve, 350))
      return importer().catch(() => {
        throw err
      })
    }
  })

// Route-level loading spinner for on-demand lazy chunks
const PageLoader = () => (
  <div className="min-h-screen w-full flex items-center justify-center bg-slate-50">
    <div className="flex flex-col items-center space-y-3">
      <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
      <span className="text-xs font-semibold text-slate-500 tracking-tight">Loading page...</span>
    </div>
  </div>
)

// Code-split all post-login pages so the initial login bundle loads instantly
// Home Portal
const HomePage = lazy(() => import('@/pages/HomePage/index.jsx'))

// Supervisor Layout & Feature Pages
const SupervisorLayout = lazy(() => import('@/layouts/SupervisorLayout.jsx'))
const SupervisorPage = lazy(() => import('@/features/supervisor/pages/SupervisorPage.jsx'))

// Employee Layout & Feature Pages
const EmployeeLayout = lazy(() => import('@/layouts/EmployeeLayout.jsx'))
const PastQuestionPapers = lazy(() => import('@/features/employee/pages/PastQuestionPapers.jsx'))
const UpcomingQuestionPapers = lazy(() => import('@/features/employee/pages/UpcomingQuestionPapers.jsx'))
const EmployeeTrainingSchedulePage = lazy(() => import('@/features/employee/pages/EmployeeTrainingSchedulePage.jsx'))
const EmployeeTrainingFeedbackPage = lazy(() => import('@/features/employee/pages/EmployeeTrainingFeedbackPage.jsx'))

// Dojo Trainer Layout & Feature Pages
const DojoTrainerLayout = lazy(() => import('@/layouts/DojoTrainerLayout.jsx'))
const DojoTraineesPage = lazy(() => import('@/features/dojoTrainer/pages/DojoTraineesPage.jsx'))
const DojoManagementPage = lazy(() => import('@/features/dojoTrainer/pages/DojoManagementPage.jsx'))
const DojoQuestionPapersPage = lazy(() => import('@/features/dojoTrainer/pages/DojoQuestionPapersPage.jsx'))
const DojoSubmittedPapersPage = lazy(() => import('@/features/dojoTrainer/pages/DojoSubmittedPapersPage.jsx'))

// 3-Day Training Portal (Dojo Trainee) Layout & Feature Pages
const TraineeLayout = lazy(() => import('@/layouts/TraineeLayout.jsx'))
const TraineeDashboard = lazy(() => import('@/features/trainee/pages/TraineeDashboard.jsx'))

// HOD Portal Layout & Feature Pages
const HodLayout = lazy(() => import('@/layouts/HodLayout.jsx'))
const HodTrainingSchedulePage = lazy(() => import('@/features/hod/pages/HodTrainingSchedulePage.jsx'))

// Section 1: Dashboard Feature Pages
const Dashboard = lazyWithRetry(() => import('@/features/dashboard/pages/Dashboard.jsx'))
const Attendance = lazyWithRetry(() => import('@/features/dashboard/pages/Attendance.jsx'))
const Requirement = lazyWithRetry(() => import('@/features/dashboard/pages/Requirement.jsx'))

// Section 2: LMS Layout & Feature Pages
const LMSLayout = lazy(() => import('@/layouts/LMSLayout.jsx'))
const LMSDashboard = lazy(() => import('@/features/lms/pages/LMSDashboard.jsx'))
const LMS = lazy(() => import('@/features/lms/pages/LMS.jsx'))
const PlantPage = lazy(() => import('@/features/lms/pages/PlantPage.jsx'))
const DepartmentPage = lazy(() => import('@/features/lms/pages/Department.jsx'))
const SectionPage = lazy(() => import('@/features/lms/pages/SectionPage.jsx'))
const LinesPage = lazy(() => import('@/features/lms/pages/LinesPage.jsx'))
const MachinePage = lazy(() => import('@/features/lms/pages/MachinePage.jsx'))
const UsersPage = lazy(() => import('@/features/lms/pages/UsersPage.jsx'))
const TraineeEmployeesPage = lazy(() => import('@/features/lms/pages/TraineeEmployeesPage.jsx'))
const UserProfile = lazy(() => import('@/features/lms/pages/UserProfile.jsx'))
const Roles = lazy(() => import('@/features/lms/pages/Roles.jsx'))
const OperatorsPage = lazy(() => import('@/features/lms/pages/OperatorsPage.jsx'))
const OperatorProfile = lazy(() => import('@/features/lms/pages/OperatorProfile.jsx'))
const OperatorObservancePage = lazy(() => import('@/features/lms/pages/OperatorObservancePage.jsx'))
const TrainingEffectivenessPage = lazy(() => import('@/features/lms/pages/TrainingEffectivenessPage.jsx'))
const L0 = lazy(() => import('@/features/lms/pages/L0.jsx'))
const L0Editor = lazy(() => import('@/features/lms/pages/L0Editor.jsx'))
const L0Preview = lazy(() => import('@/features/lms/pages/L0Preview.jsx'))
const L1 = lazy(() => import('@/features/lms/pages/L1.jsx'))
const L1Editor = lazy(() => import('@/features/lms/pages/L1Editor.jsx'))
const L1Preview = lazy(() => import('@/features/lms/pages/L1Preview.jsx'))
const SavedPaperPreview = lazy(() => import('@/features/lms/pages/SavedPaperPreview.jsx'))
const EditQuestionPaper = lazy(() => import('@/features/lms/pages/EditQuestionPaper.jsx'))

// Section 3: CMS Layout & Feature Pages
const CMSLayout = lazy(() => import('@/layouts/CMSLayout.jsx'))
const ManRelatedDefects = lazy(() => import('@/features/cms/pages/ManRelatedDefects.jsx'))
const TotalDefects = lazy(() => import('@/features/cms/pages/TotalDefects.jsx'))

// Admin Route Guard: redirects unauthenticated users to /login, employees to /employee, supervisors to /supervisor, dojo trainers to /dojo-trainer, 3-day trainees to /trainee
function AdminProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (isThreeDayTrainee()) {
    return <Navigate to="/trainee" replace />
  }
  if (isDojoTrainer()) {
    return <Navigate to="/dojo-trainer" replace />
  }
  if (isHod()) {
    return <Navigate to="/hod" replace />
  }
  if (isSupervisor()) {
    return <Navigate to="/supervisor" replace />
  }
  if (isEmployee()) {
    return <Navigate to="/employee" replace />
  }
  return <Outlet />
}

// Employee Route Guard: redirects unauthenticated users to /login, supervisors to /supervisor, dojo trainers to /dojo-trainer, 3-day trainees to /trainee, non-employees to /home
function EmployeeProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (isThreeDayTrainee()) {
    return <Navigate to="/trainee" replace />
  }
  if (isDojoTrainer()) {
    return <Navigate to="/dojo-trainer" replace />
  }
  if (isHod()) {
    return <Navigate to="/hod" replace />
  }
  if (isSupervisor()) {
    return <Navigate to="/supervisor" replace />
  }
  if (!isEmployee()) {
    return <Navigate to="/home" replace />
  }
  return <Outlet />
}

// Supervisor Route Guard: redirects unauthenticated users to /login, employees to /employee, dojo trainers to /dojo-trainer, 3-day trainees to /trainee, admins to /home
function SupervisorProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (!isSupervisor()) {
    if (isThreeDayTrainee()) {
      return <Navigate to="/trainee" replace />
    }
    if (isDojoTrainer()) {
      return <Navigate to="/dojo-trainer" replace />
    }
    if (isHod()) {
      return <Navigate to="/hod" replace />
    }
    if (isEmployee()) {
      return <Navigate to="/employee" replace />
    }
    return <Navigate to="/home" replace />
  }
  return <Outlet />
}

// Dojo Trainer Route Guard: redirects unauthenticated users to /login and non-dojo-trainers to their respective portals
function DojoTrainerProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (!isDojoTrainer()) {
    if (isThreeDayTrainee()) {
      return <Navigate to="/trainee" replace />
    }
    if (isHod()) {
      return <Navigate to="/hod" replace />
    }
    if (isSupervisor()) {
      return <Navigate to="/supervisor" replace />
    }
    if (isEmployee()) {
      return <Navigate to="/employee" replace />
    }
    return <Navigate to="/home" replace />
  }
  return <Outlet />
}

// 3-Day Trainee Route Guard: redirects unauthenticated users to /login and non-3-day-trainees to their respective portals
function ThreeDayTraineeProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (!isThreeDayTrainee()) {
    if (isDojoTrainer()) {
      return <Navigate to="/dojo-trainer" replace />
    }
    if (isHod()) {
      return <Navigate to="/hod" replace />
    }
    if (isSupervisor()) {
      return <Navigate to="/supervisor" replace />
    }
    if (isEmployee()) {
      return <Navigate to="/employee" replace />
    }
    return <Navigate to="/home" replace />
  }
  return <Outlet />
}

// HOD Route Guard
function HodProtectedRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (!isHod()) {
    if (isThreeDayTrainee()) {
      return <Navigate to="/trainee" replace />
    }
    if (isDojoTrainer()) {
      return <Navigate to="/dojo-trainer" replace />
    }
    if (isSupervisor()) {
      return <Navigate to="/supervisor" replace />
    }
    if (isEmployee()) {
      return <Navigate to="/employee" replace />
    }
    return <Navigate to="/home" replace />
  }
  return <Outlet />
}

// Public-only route: redirects authenticated users to their corresponding page
function PublicRoute({ children }) {
  if (isAuthenticated()) {
    if (isThreeDayTrainee()) {
      return <Navigate to="/trainee" replace />
    }
    if (isDojoTrainer()) {
      return <Navigate to="/dojo-trainer" replace />
    }
    if (isHod()) {
      return <Navigate to="/hod" replace />
    }
    if (isSupervisor()) {
      return <Navigate to="/supervisor" replace />
    }
    if (isEmployee()) {
      return <Navigate to="/employee" replace />
    }
    return <Navigate to="/home" replace />
  }
  return children
}

// Root Route handler: routes authenticated users based on role
function RootRoute() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }
  if (isThreeDayTrainee()) {
    return <Navigate to="/trainee" replace />
  }
  if (isDojoTrainer()) {
    return <Navigate to="/dojo-trainer" replace />
  }
  if (isHod()) {
    return <Navigate to="/hod" replace />
  }
  if (isSupervisor()) {
    return <Navigate to="/supervisor" replace />
  }
  if (isEmployee()) {
    return <Navigate to="/employee" replace />
  }
  return <HomePage />
}

export default function AppRoutes() {
  return (
    <RouteErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        {/* Root Route */}
        <Route path="/" element={<RootRoute />} />

        {/* Public Route: Login */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        {/* Supervisor Protected Routes with persistent Sidebar + Navbar */}
        <Route element={<SupervisorProtectedRoute />}>
          <Route path="/supervisor" element={<SupervisorLayout />}>
            <Route index element={<Navigate to="/supervisor/create" replace />} />
            <Route path="create" element={<SupervisorPage mode="create" />} />
            <Route path="edit/:id" element={<SupervisorPage mode="edit" />} />
            <Route path="saved-papers" element={<SupervisorPage mode="list" />} />
            <Route path="preview/:id" element={<SupervisorPage mode="preview" />} />
            <Route path="assign-operators" element={<SupervisorPage mode="assign" />} />
            <Route path="submitted-papers" element={<SupervisorPage mode="submitted" />} />
            <Route path="day4-10-training" element={<SupervisorPage mode="day4-10" />} />
            <Route path="l2-training-management" element={<SupervisorPage mode="l2-management" />} />
            <Route path="training-schedule" element={<SupervisorPage mode="training-schedule" />} />
            <Route path="training-feedback" element={<SupervisorPage mode="training-feedback" />} />
            <Route path="*" element={<Navigate to="/supervisor/create" replace />} />
          </Route>
        </Route>

        {/* Employee Protected Routes with persistent Sidebar + Navbar */}
        <Route element={<EmployeeProtectedRoute />}>
          <Route path="/employee" element={<EmployeeLayout />}>
            <Route index element={<Navigate to="/employee/upcoming-papers" replace />} />
            <Route path="upcoming-papers" element={<UpcomingQuestionPapers />} />
            <Route path="past-papers" element={<PastQuestionPapers />} />
            <Route path="training-schedule" element={<EmployeeTrainingSchedulePage />} />
            <Route path="training-feedback" element={<EmployeeTrainingFeedbackPage />} />
            <Route path="*" element={<Navigate to="/employee/upcoming-papers" replace />} />
          </Route>
        </Route>

        {/* Dojo Trainer Protected Routes with persistent Sidebar + Navbar */}
        <Route element={<DojoTrainerProtectedRoute />}>
          <Route path="/dojo-trainer" element={<DojoTrainerLayout />}>
            <Route index element={<Navigate to="/dojo-trainer/dojo-management" replace />} />
            <Route path="trainees" element={<DojoTraineesPage />} />
            <Route path="trainees/:daySlug" element={<DojoTraineesPage />} />
            <Route path="dojo-management" element={<DojoManagementPage />} />
            <Route path="question-papers" element={<DojoQuestionPapersPage />} />
            <Route path="submitted-papers" element={<DojoSubmittedPapersPage />} />
            <Route path="*" element={<Navigate to="/dojo-trainer/dojo-management" replace />} />
          </Route>
        </Route>

        {/* 3-Day Training Portal Protected Routes with persistent Sidebar + Navbar */}
        <Route element={<ThreeDayTraineeProtectedRoute />}>
          <Route path="/trainee" element={<TraineeLayout />}>
            <Route index element={<TraineeDashboard activeView="exam" />} />
            <Route path="results" element={<TraineeDashboard activeView="results" />} />
            <Route path="*" element={<Navigate to="/trainee" replace />} />
          </Route>
        </Route>

        {/* HOD Portal Protected Routes */}
        <Route element={<HodProtectedRoute />}>
          <Route path="/hod" element={<HodLayout />}>
            <Route index element={<Navigate to="/hod/training-schedule" replace />} />
            <Route path="training-schedule" element={<HodTrainingSchedulePage />} />
            <Route path="*" element={<Navigate to="/hod/training-schedule" replace />} />
          </Route>
        </Route>

        {/* Protected Routes (Admin - Requires valid authentication) */}
        <Route element={<AdminProtectedRoute />}>
          {/* Home Portal */}
          <Route path="/home" element={<HomePage />} />

          {/* DOJO 2.0 Dashboard Feature Routes */}
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/requirement" element={<Requirement />} />

          {/* LMS Module Parent Route with LMSLayout */}
          <Route path="/lms" element={<LMSLayout />}>
            <Route index element={<Navigate to="/lms/dashboard" replace />} />
            <Route path="dashboard" element={<LMSDashboard />} />
            <Route path="dojo-hiring" element={<LMS />} />
            <Route path="plant" element={<PlantPage />} />
            <Route path="plant/:plantId/department" element={<DepartmentPage />} />
            <Route path="plant/:plantId/department/:deptId/subdepartment" element={<SectionPage />} />
            <Route path="plant/:plantId/department/:deptId/subdepartment/:subDeptId/line" element={<LinesPage />} />
            <Route path="plant/:plantId/department/:deptId/subdepartment/:subDeptId/line/:lineId/machine" element={<MachinePage />} />

            {/* Legacy Plant-less Hierarchy Routes */}
            <Route path="department" element={<DepartmentPage />} />
            <Route path="subdepartment/:deptId" element={<SectionPage />} />
            <Route path="line/:deptId/:subDeptId" element={<LinesPage />} />
            <Route path="machine/:deptId/:subDeptId/:lineId" element={<MachinePage />} />

            {/* Operator and Observance Routes */}
            <Route path="operators" element={<OperatorsPage />} />
            <Route path="operator/:id" element={<OperatorProfile />} />
            <Route path="operator-observance" element={<OperatorObservancePage />} />

            {/* User Management and Profiles */}
            <Route path="users" element={<UsersPage />} />
            <Route path="trainee-employees" element={<TraineeEmployeesPage />} />
            <Route path="trainee-employee" element={<TraineeEmployeesPage />} />
            <Route path="user/:id" element={<UserProfile />} />

            {/* Roles & Permissions */}
            <Route path="roles" element={<Roles />} />

            {/* Training Effectiveness */}
            <Route path="training" element={<TrainingEffectivenessPage />} />

            {/* Examination & Question Paper Routes */}
            <Route path="day-1" element={<L0 />} />
            <Route path="day-2" element={<L1 />} />
            <Route path="l0" element={<L0 />} />
            <Route path="l0/editor" element={<L0Editor />} />
            <Route path="l0/preview" element={<L0Preview />} />
            <Route path="l1" element={<L1 />} />
            <Route path="l1/editor" element={<L1Editor />} />
            <Route path="l1/preview" element={<L1Preview />} />
            <Route path="paper/preview/:id" element={<SavedPaperPreview />} />
            <Route path="paper/edit/:id" element={<EditQuestionPaper />} />

            {/* Catch-all for unmapped /lms/* paths */}
            <Route path="*" element={<Navigate to="/lms/dashboard" replace />} />
          </Route>

          {/* CMS Module Parent Route with CMSLayout */}
          <Route path="/cms" element={<CMSLayout />}>
            <Route index element={<Navigate to="/cms/man-related-defects" replace />} />
            <Route path="man-related-defects" element={<ManRelatedDefects />} />
            <Route path="total-defects" element={<TotalDefects />} />
            <Route path="*" element={<Navigate to="/cms/man-related-defects" replace />} />
          </Route>
        </Route>

        {/* Global Fallback Redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}

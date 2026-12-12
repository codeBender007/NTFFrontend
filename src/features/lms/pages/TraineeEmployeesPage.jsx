import { useState } from "react";
import {
  Users as UsersIcon,
  Clock,
  CheckCircle2,
  Building2,
  UserCheck,
} from "lucide-react";
import KPICards from "../../../components/KPICards.jsx";
import TraineeEmployees from "../components/TraineeEmployees.jsx";

const TraineeEmployeesPage = ({ enableTrainerControls = false }) => {
  const [trainees, setTrainees] = useState([]);

  const inProgressCount = trainees.filter(
    (t) => !t.isDepartmentAssigned && t.trainingStatus === "In Progress"
  ).length;
  const completedCount = trainees.filter(
    (t) => t.trainingStatus === "Completed"
  ).length;
  const pendingDeptCount = trainees.filter(
    (t) => !t.isDepartmentAssigned && t.trainingStatus === "Completed"
  ).length;
  const assignedDeptCount = trainees.filter(
    (t) => Boolean(t.isDepartmentAssigned)
  ).length;

  const kpiData = [
    {
      title: "Total DOJO Employees",
      value: trainees.length,
      color: "blue",
      icon: <UsersIcon size={22} />,
    },
    {
      title: "In Progress (3-Day)",
      value: inProgressCount,
      color: "orange",
      icon: <Clock size={22} />,
    },
    {
      title: "Training Completed",
      value: completedCount,
      color: "green",
      icon: <CheckCircle2 size={22} />,
    },
    {
      title: "Pending Dept Assign",
      value: pendingDeptCount,
      color: "purple",
      icon: <Building2 size={22} />,
    },
    {
      title: "Assigned to Dept",
      value: assignedDeptCount,
      color: "teal",
      icon: <UserCheck size={22} />,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="bg-[#0b295c] text-white rounded-lg px-4 py-2.5 sm:px-5 sm:py-3 shadow-xs mb-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 select-none">
        <div>
          <h2 className="text-base sm:text-xl font-bold font-serif tracking-tight text-white select-none">
            DOJO Management
          </h2>
        </div>
      </div>

      {/* KPI CARDS */}
      <KPICards
        gridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
        data={kpiData}
      />

      {/* TABLE */}
      <TraineeEmployees
        trainees={trainees}
        setTrainees={setTrainees}
        enableTrainerControls={enableTrainerControls}
      />
    </div>
  );
};

export default TraineeEmployeesPage;

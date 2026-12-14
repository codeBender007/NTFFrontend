import { FileText, CheckCircle2, CalendarCheck, MessageSquareText } from "lucide-react";

export const employeeMenus = [
  {
    id: "Current Question Paper",
    name: "Current Question Paper",
    label: "Current Question Paper",
    icon: FileText,
    path: "/employee/upcoming-papers",
    nestedPaths: ["/employee/upcoming-papers"],
  },
  {
    id: "Past Question Paper",
    name: "Past Question Paper",
    label: "Past Question Paper",
    icon: CheckCircle2,
    path: "/employee/past-papers",
    nestedPaths: ["/employee/past-papers"],
  },
  {
    id: "Training Schedule Sheet",
    name: "Training Schedule Sheet",
    label: "Training Schedule Sheet",
    icon: CalendarCheck,
    path: "/employee/training-schedule",
    nestedPaths: ["/employee/training-schedule"],
  },
  {
    id: "Training Feedback Sheet",
    name: "Training Feedback Sheet",
    label: "Training Feedback Sheet",
    icon: MessageSquareText,
    path: "/employee/training-feedback",
    nestedPaths: ["/employee/training-feedback"],
  },
];

export default employeeMenus;

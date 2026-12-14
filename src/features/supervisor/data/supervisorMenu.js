import { FilePlus, FileText, Send, ClipboardCheck, CalendarClock, Award, CalendarCheck, MessageSquareText } from "lucide-react";

export const supervisorMenus = [
  {
    id: "Create Question Paper",
    name: "Create Question Paper",
    label: "Create Question Paper",
    icon: FilePlus,
    path: "/supervisor/create",
    nestedPaths: ["/supervisor/create", "/supervisor/edit"],
  },
  {
    id: "Saved Test Papers",
    name: "Saved Test Papers",
    label: "Saved Test Papers",
    icon: FileText,
    path: "/supervisor/saved-papers",
    nestedPaths: ["/supervisor/saved-papers", "/supervisor/preview"],
  },
  {
    id: "Assign to Operators",
    name: "Assign to Operators",
    label: "Assign to Operators",
    icon: Send,
    path: "/supervisor/assign-operators",
    nestedPaths: ["/supervisor/assign-operators"],
  },
  {
    id: "Submitted Papers",
    name: "Submitted Papers",
    label: "Submitted Papers",
    icon: ClipboardCheck,
    path: "/supervisor/submitted-papers",
    nestedPaths: ["/supervisor/submitted-papers"],
  },
  {
    id: "Day 4-10 Training",
    name: "Day 4–10 Training",
    label: "Day 4–10 Training",
    icon: CalendarClock,
    path: "/supervisor/day4-10-training",
    nestedPaths: ["/supervisor/day4-10-training"],
  },
  {
    id: "L2 Training Management",
    name: "L2 Training Management",
    label: "L2 Training Management",
    icon: Award,
    path: "/supervisor/l2-training-management",
    nestedPaths: ["/supervisor/l2-training-management"],
  },
  {
    id: "Training Schedule Sheet",
    name: "Training Schedule Sheet",
    label: "Training Schedule Sheet",
    icon: CalendarCheck,
    path: "/supervisor/training-schedule",
    nestedPaths: ["/supervisor/training-schedule"],
  },
  {
    id: "Training Feedback Sheet",
    name: "Training Feedback Sheet",
    label: "Training Feedback Sheet",
    icon: MessageSquareText,
    path: "/supervisor/training-feedback",
    nestedPaths: ["/supervisor/training-feedback"],
  },
];

export default supervisorMenus;

import { GraduationCap, FileText, ClipboardCheck, Users } from "lucide-react";

export const dojoTrainerMenus = [
  {
    id: "Dojo Management",
    name: "Dojo Management",
    label: "Dojo Management",
    icon: Users,
    path: "/dojo-trainer/dojo-management",
    nestedPaths: ["/dojo-trainer/dojo-management"],
  },
  {
    id: "Assign Permissions",
    name: "Assign Permissions",
    label: "Assign Permissions",
    icon: GraduationCap,
    path: "/dojo-trainer/trainees",
    nestedPaths: ["/dojo-trainer/trainees"],
  },
  {
    id: "Edit Question Papers",
    name: "Edit Question Papers",
    label: "Edit Question Papers",
    icon: FileText,
    path: "/dojo-trainer/question-papers",
    nestedPaths: ["/dojo-trainer/question-papers"],
  },
  {
    id: "Submitted Papers",
    name: "Submitted Papers",
    label: "Submitted Papers",
    icon: ClipboardCheck,
    path: "/dojo-trainer/submitted-papers",
    nestedPaths: ["/dojo-trainer/submitted-papers"],
  },
];

export default dojoTrainerMenus;

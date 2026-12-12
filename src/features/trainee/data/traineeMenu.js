import { FileText, Award } from "lucide-react";

export const traineeMenus = [
  {
    id: "Question Paper",
    name: "Question Paper",
    label: "Question Paper",
    icon: FileText,
    path: "/trainee",
    nestedPaths: ["/trainee"],
  },
  {
    id: "Results",
    name: "Results",
    label: "Results",
    icon: Award,
    path: "/trainee/results",
    nestedPaths: ["/trainee/results"],
  },
];

export default traineeMenus;

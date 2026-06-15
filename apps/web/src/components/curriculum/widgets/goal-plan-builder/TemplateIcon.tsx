import { FileText, type LucideProps } from "lucide-react";
import { GOAL_PLAN_TEMPLATE_ICON_MAP } from "./constants";

export function TemplateIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = GOAL_PLAN_TEMPLATE_ICON_MAP[name] ?? FileText;
  return <Icon {...props} />;
}

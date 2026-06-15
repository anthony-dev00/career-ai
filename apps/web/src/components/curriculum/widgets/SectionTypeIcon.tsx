import { CheckSquare, List, MapPin, Type } from "lucide-react";
import type { GoalPlanSection } from "@thorneai/types/curriculum";

export function SectionTypeIcon({ type }: { type: GoalPlanSection["type"] }) {
  switch (type) {
    case "text":
      return <Type className="h-3.5 w-3.5 text-muted-foreground" />;
    case "list":
      return <List className="h-3.5 w-3.5 text-muted-foreground" />;
    case "timeline":
      return <MapPin className="h-3.5 w-3.5 text-muted-foreground" />;
    case "checklist":
      return <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />;
    default: {
      const _exhaustiveCheck: never = type;
      return null;
    }
  }
}

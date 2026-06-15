"use client";

import { Badge } from "@/components/ui/badge";
import type { CurriculumProgressStatus } from "@thorneai/types/curriculum";
import { JOURNAL_STATUS } from "../constants";

interface JournalStatusBadgeProps {
  status: CurriculumProgressStatus;
}

export function JournalStatusBadge({ status }: JournalStatusBadgeProps) {
  const config = JOURNAL_STATUS[status];
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
"use client";

import { CurriculumAllClient } from "./CurriculumAllClient";
import { useCurriculum } from "./CurriculumContext";

/**
 * Thin client wrapper around <CurriculumAllClient> that reads the
 * SSR-loaded templates from <CurriculumProvider> (mounted in the
 * /admin/curriculum layout) and forwards them. Lives in its own file so
 * the route's page.tsx stays a server component.
 */
export function CurriculumListClient() {
  const { templates } = useCurriculum();
  return <CurriculumAllClient templates={templates} />;
}

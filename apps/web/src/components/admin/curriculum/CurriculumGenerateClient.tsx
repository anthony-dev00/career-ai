"use client";

import { CurriculumSelector } from "./CurriculumSelector";
import { GenerateClient } from "./GenerateClient";

/** Thin client wrapper grouping the curriculum-version selector with
 *  the generate UI. Lives in its own file so the /admin/curriculum/generate
 *  route's page.tsx stays a server component. */
export function CurriculumGenerateClient() {
  return (
    <div className="space-y-4">
      <CurriculumSelector />
      <GenerateClient />
    </div>
  );
}

import { serve } from "inngest/next";

import { inngestClient } from "@/lib/inngest/client";
import { curriculumIntegrityCheck } from "@/lib/inngest/functions/curriculum-integrity-check";

export const { GET, POST, PUT } = serve({
  client: inngestClient,
  functions: [curriculumIntegrityCheck],
});

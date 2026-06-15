import { cvRegistry, normalizeCv } from "@thorneai/templates";
import type { CVData } from "@/types/cv";
import { STANDALONE_BUILDER_SAMPLE_TEMPLATE_ID } from "./builderSampleData.constants";

export function getStandaloneBuilderSampleData(): CVData {
  const sample = cvRegistry[STANDALONE_BUILDER_SAMPLE_TEMPLATE_ID]?.example;
  return normalizeCv(sample ?? {});
}

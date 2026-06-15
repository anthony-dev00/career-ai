import type { CvDocumentInput, NormalizedCvDocument, CvTemplateMeta } from "@thorneai/types/cv";
import type { ReactElement } from "react";
import type { z } from "zod";
import { cvRegistry } from "./cv/registry";
import { normalizeCv } from "./cv/normalizeCv";

export interface TemplateComponentProps {
  doc: NormalizedCvDocument;
}

export interface CVTemplateDefinition {
  id: string;
  schema: z.ZodType<CvDocumentInput>;
  example: CvDocumentInput;
  meta: CvTemplateMeta;
  Component: (props: TemplateComponentProps) => ReactElement;
}

export function getTemplate(docType: "cv", id: string): CVTemplateDefinition | null {
  if (docType !== "cv") {
    return null;
  }
  return cvRegistry[id] ?? null;
}

export { cvRegistry, normalizeCv };

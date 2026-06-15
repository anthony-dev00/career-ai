import { getTemplate, normalizeCv } from "@thorneai/templates";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { getDocFromCache } from "@/lib/docCache";
import { PreviewHeightReporter } from "@/components/PreviewHeightReporter";

interface PrintTemplatePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getFirstValue(input: string | string[] | undefined): string | null {
  if (typeof input === "string") return input;
  if (Array.isArray(input) && input.length > 0) return input[0] ?? null;
  return null;
}

function decodePayload(payload: string | null): unknown | null {
  if (!payload) return null;
  try {
    return JSON.parse(decodeURIComponent(payload));
  } catch {
    return null;
  }
}

export default async function PrintTemplatePage({
  params,
  searchParams,
}: PrintTemplatePageProps) {
  const { id } = await params;
  const query = await searchParams;
  const template = getTemplate("cv", id);

  if (!template) {
    notFound();
  }

  const docId = getFirstValue(query.docId);
  const inlinePayload = getFirstValue(query.payload);
  const isEmbedded = getFirstValue(query.embed) === "1";
  const cachedDoc = docId ? getDocFromCache(docId) : null;
  const payloadDoc = decodePayload(inlinePayload);
  const sourceDoc = cachedDoc ?? payloadDoc ?? template.example;

  const validated = template.schema.safeParse(sourceDoc);
  const normalized = normalizeCv(validated.success ? validated.data : template.example);
  const TemplateComponent = template.Component;

  const fontClass =
    template.meta.fontKey === "inter" ? "print-font-inter" : "print-font-classic";
  const sheetWidth = template.meta.pageSize === "A4" ? "210mm" : "8.5in";
  const rootClass = isEmbedded ? "print-root print-root--embed" : "print-root";
  const sheetClass = isEmbedded ? "print-sheet print-sheet--embed" : "print-sheet";

  return (
    <main className={`${rootClass} ${fontClass}`}>
      <div
        data-print-sheet="true"
        className={sheetClass}
        style={
          {
            "--sheet-width": sheetWidth,
            "--sheet-margin-top": template.meta.margins.top,
            "--sheet-margin-right": template.meta.margins.right,
            "--sheet-margin-bottom": template.meta.margins.bottom,
            "--sheet-margin-left": template.meta.margins.left,
          } as CSSProperties
        }
      >
        <TemplateComponent doc={normalized} />
        {isEmbedded ? (
          <PreviewHeightReporter pageSize={template.meta.pageSize} />
        ) : null}
      </div>
    </main>
  );
}

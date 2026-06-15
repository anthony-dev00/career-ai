import Link from "next/link";
import { cvRegistry } from "@thorneai/templates";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";

interface CVTemplatePreviewPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getFirstValue(input: string | string[] | undefined): string | null {
  if (typeof input === "string") return input;
  if (Array.isArray(input) && input.length > 0) return input[0] ?? null;
  return null;
}

export default async function CVTemplatePreviewPage({
  searchParams,
}: CVTemplatePreviewPageProps) {
  const query = await searchParams;
  const requestedTemplateId = getFirstValue(query.id);
  const templates = Object.values(cvRegistry);
  const fallbackTemplate = templates[0];
  const activeTemplate =
    (requestedTemplateId ? cvRegistry[requestedTemplateId] : null) ??
    fallbackTemplate;

  if (!activeTemplate) {
    return (
      <div className="p-6">
        <p className="text-sm text-slate-600">
          No templates are currently available.
        </p>
      </div>
    );
  }

  const printAppUrl =
    process.env.NEXT_PUBLIC_PRINT_APP_URL ||
    process.env.PRINT_APP_URL ||
    "http://localhost:3200";
  const previewUrl = `${printAppUrl}/cv/${activeTemplate.id}`;

  return (
    <div className="space-y-4 p-4 md:p-6" data-tour="cv-templates">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-slate-500">
            Template preview
          </p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">
            {activeTemplate.meta.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeTemplate.meta.description}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {templates.map((tpl) => (
            <Button
              key={tpl.id}
              asChild
              variant="outline"
              className={cn(
                "border-slate-300",
                activeTemplate.id === tpl.id && "border-blue-500 bg-blue-50 text-blue-700",
              )}
            >
              <Link href={`/cv/templates?id=${tpl.id}`}>{tpl.meta.name}</Link>
            </Button>
          ))}
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <iframe
          key={activeTemplate.id}
          src={previewUrl}
          title={`${activeTemplate.meta.name} preview`}
          className="h-[calc(100vh-180px)] md:h-[calc(100vh-220px)] w-full"
        />
      </div>
      <ModuleTourWrapper moduleId="cv" enabled={true} />
    </div>
  );
}

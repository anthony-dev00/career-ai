"use client";

import type { CVData, PartialCVAnalysisResponse } from "@/types/cv";
import { CVBuilderWorkspace } from "@/components/cv/builder/CVBuilderWorkspace";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";

interface ClientCVBuilderPageProps {
  sessionId: string;
  fileName: string;
  cvData: CVData | null | undefined;
  analysisData: PartialCVAnalysisResponse | null;
}

export default function ClientCVBuilderPage({
  sessionId,
  fileName,
  cvData,
  analysisData,
}: ClientCVBuilderPageProps) {
  return (
    <div className="space-y-4" data-tour="cv-builder">
      <ReturnToLesson className="gap-2" />
      <CVBuilderWorkspace
        sessionId={sessionId}
        initialCvData={cvData}
        analysisData={analysisData}
        fileName={fileName}
      />
      <ModuleTourWrapper moduleId="cv" enabled={true} />
    </div>
  );
}

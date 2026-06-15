"use client";

import React, { useMemo, useState, useEffect } from "react";
import { CVBuilderWorkspace } from "@/components/cv/builder/CVBuilderWorkspace";
import { saveBuilderHistory } from "@/lib/cv/builderHistory";
import {
  STANDALONE_BUILDER_SAMPLE_TEMPLATE_ID,
  STANDALONE_BUILDER_SAMPLE_TITLE,
} from "@/lib/cv/builderSampleData.constants";
import { getStandaloneBuilderSampleData } from "@/lib/cv/builderSampleData";
import { Loader2 } from "lucide-react";

export function ClientCVBuilderStandalone() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sampleCvData = useMemo(() => getStandaloneBuilderSampleData(), []);

  useEffect(() => {
    const id = crypto.randomUUID();
    setSessionId(id);
    // Save initial history entry per D-06 and D-09
    saveBuilderHistory({
      sessionId: id,
      createdAt: new Date().toISOString(),
      templateId: STANDALONE_BUILDER_SAMPLE_TEMPLATE_ID,
      sectionCompletion: {},
      title: STANDALONE_BUILDER_SAMPLE_TITLE,
    }).catch(() => {
      // IndexedDB write failure is non-blocking -- the builder still works
    });
  }, []);

  if (!sessionId) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  // Page owns its card frame so the shared shell can stay frame-less and
  // mirror the Career Simulation chrome (page-renders-its-own-card pattern).
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
      <CVBuilderWorkspace
        sessionId={sessionId}
        initialCvData={sampleCvData}
        analysisData={null}
        fileName={STANDALONE_BUILDER_SAMPLE_TITLE}
      />
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import { CVBuilderWorkspace } from "@/components/cv/builder/CVBuilderWorkspace";
import { loadBuilderHistory } from "@/lib/cv/builderHistory";
import { Loader2 } from "lucide-react";

interface ClientCVBuilderResumeProps {
  sessionId: string;
}

export function ClientCVBuilderResume({ sessionId }: ClientCVBuilderResumeProps) {
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState("My Resume");

  useEffect(() => {
    loadBuilderHistory(sessionId).then((entry) => {
      if (entry?.title) {
        setTitle(entry.title);
      }
      setLoaded(true);
    }).catch(() => {
      setLoaded(true);
    });
  }, [sessionId]);

  if (!loaded) {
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
        initialCvData={null}
        analysisData={null}
        fileName={title}
      />
    </div>
  );
}

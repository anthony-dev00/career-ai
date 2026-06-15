export function formatCVAnalysisHeroUploads(sessionCount: number): string {
  return `${sessionCount} ${sessionCount === 1 ? "resume" : "resumes"}`;
}

export function formatCVAnalysisHeroScore(score: number | null): string {
  if (score === null) {
    return "No score yet";
  }

  return `${Math.round(score)}%`;
}

export function formatCVAnalysisHeroFeedback(completedCount: number): string {
  return completedCount > 0 ? "Ready" : "After upload";
}

export function formatCVAnalysisHeroTarget(targetRole: string | null): string {
  return targetRole?.trim() || "Add target role";
}

export function formatCVBuilderHeroCount(count: number): string {
  return `${count} ${count === 1 ? "draft" : "drafts"}`;
}

export function formatCVBuilderHeroLatest(title: string | null): string {
  return title?.trim() || "Start draft";
}

export function formatCVBuilderHeroSections(sectionCount: number): string {
  return `${sectionCount} ${sectionCount === 1 ? "section" : "sections"}`;
}

export function formatCVBuilderHeroHistory(count: number): string {
  return `${count} saved`;
}

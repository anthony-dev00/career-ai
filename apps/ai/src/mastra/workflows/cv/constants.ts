export const CV_WORKFLOW_ID = "cvAnalysisWorkflow";

// Section names — must match what the Python service uses in SSE events
export const CV_SECTIONS = [
  "contact",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "achievements",
  "languages",
  "publications",
  "volunteer",
  "references",
] as const;

export type CvSectionName = (typeof CV_SECTIONS)[number];
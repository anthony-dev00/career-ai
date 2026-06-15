export type CreditFeature =
  | "cv_analysis"
  | "speech_session"
  | "work_simulation"
  | "ai_interview"
  | "cv_builder_suggestion"
  | "cv_builder_script_generation";

export type FractionalUnitsMap = Record<string, number>;

export interface CreditUsageSummary {
  feature: CreditFeature;
  used: number;
  remaining: number;
  limit: number | null;
}

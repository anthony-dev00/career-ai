import {
  Brain,
  Wrench,
  Layers,
  TrendingUp,
  Scissors,
  Target,
  Megaphone,
  ShieldCheck,
} from "lucide-react";

import type { ScoreField } from "@/lib/interview-metrics";

export const DIMENSION_ORDER: ScoreField[] = [
  "contentScore",
  "technicalDepthScore",
  "behavioralStructureScore",
  "seniorityScore",
  "concisenessScore",
  "relevanceScore",
  "communicationClarityScore",
  "confidenceScore",
];

export const DIMENSION_META: Record<
  ScoreField,
  {
    label: string;
    short: string;
    hint: string;
    Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  }
> = {
  contentScore: {
    label: "Content",
    short: "Content",
    hint: "Relevance & depth of answers.",
    Icon: Brain,
  },
  technicalDepthScore: {
    label: "Technical depth",
    short: "Technical",
    hint: "Accuracy of technical knowledge.",
    Icon: Wrench,
  },
  behavioralStructureScore: {
    label: "Behavioral structure",
    short: "Structure",
    hint: "STAR framing for behavioral answers.",
    Icon: Layers,
  },
  seniorityScore: {
    label: "Seniority signal",
    short: "Seniority",
    hint: "Communication style for target level.",
    Icon: TrendingUp,
  },
  concisenessScore: {
    label: "Conciseness",
    short: "Concise",
    hint: "Clear answers without rambling.",
    Icon: Scissors,
  },
  relevanceScore: {
    label: "Relevance",
    short: "Relevance",
    hint: "Fit to role & industry.",
    Icon: Target,
  },
  communicationClarityScore: {
    label: "Communication clarity",
    short: "Clarity",
    hint: "Articulation & logical flow.",
    Icon: Megaphone,
  },
  confidenceScore: {
    label: "Confidence & tone",
    short: "Confidence",
    hint: "Composure & decisiveness.",
    Icon: ShieldCheck,
  },
};

export const COMMENT_KEY: Record<ScoreField, string> = {
  contentScore: "contentComments",
  technicalDepthScore: "technicalDepthComments",
  behavioralStructureScore: "behavioralStructureComments",
  seniorityScore: "seniorityComments",
  concisenessScore: "concisenessComments",
  relevanceScore: "relevanceComments",
  communicationClarityScore: "communicationClarityComments",
  confidenceScore: "confidenceComments",
};

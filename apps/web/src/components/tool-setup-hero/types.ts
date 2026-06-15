export interface ToolSetupHeroMetric {
  label: string;
  value: string;
}

export interface ToolSetupHeroAssistant {
  label: string;
  name: string;
  subtitle: string;
  imageAlt: string;
  imageSrc: string;
}

export interface ToolSetupHeroProps {
  assistant: ToolSetupHeroAssistant;
  description: string;
  eyebrow: string;
  metrics: ToolSetupHeroMetric[];
  title: string;
}

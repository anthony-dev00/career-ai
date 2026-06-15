import {
  Briefcase,
  FileText,
  LayoutDashboard,
  Mic2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export type JourneyStep = {
  step: string;
  title: string;
  subtitle: string;
  description: string;
  icon: LucideIcon;
  href: string;
  score: number;
  statusText: string;
  statusColor: string;
  feedback: string[];
  visualLabel: string;
  visualMetrics: Array<{ label: string; value: string }>;
};

export const journeySteps: JourneyStep[] = [
  {
    step: "01",
    title: "Upload & Analyse Your Resume",
    subtitle: "Start with your story",
    description:
      "Upload your resume and let our AI instantly surface what's working and what's holding you back — structure, keywords, impact statements, and readability.",
    icon: FileText,
    href: "/features/cv-analysis",
    score: 62,
    statusText: "In Progress",
    statusColor: "bg-[#fff4cf] text-[#946200]",
    feedback: ["Add measurable achievements", "Improve summary section"],
    visualLabel: "Document parsed",
    visualMetrics: [
      { label: "Keywords", value: "12 found" },
      { label: "Impact", value: "Needs work" },
      { label: "ATS Ready", value: "78%" },
    ],
  },
  {
    step: "02",
    title: "Train Your Speech",
    subtitle: "Sound confident, be confident",
    description:
      "Record yourself answering prompts and get instant AI feedback on pacing, filler words, clarity, and vocal confidence. Practice until it feels natural.",
    icon: Mic2,
    href: "/features/speech-analysis",
    score: 79,
    statusText: "In Progress",
    statusColor: "bg-[#fff4cf] text-[#946200]",
    feedback: ["Reduce filler words by 40%", "Improve ending clarity"],
    visualLabel: "Audio analysed",
    visualMetrics: [
      { label: "Pace", value: "142 wpm" },
      { label: "Fillers", value: "3 detected" },
      { label: "Clarity", value: "Good" },
    ],
  },
  {
    step: "03",
    title: "Simulate Real Work",
    subtitle: "Practice before the real thing",
    description:
      "Step into guided workplace scenarios — team meetings, client calls, task prioritisation — and build the confidence to handle them for real.",
    icon: Briefcase,
    href: "/features/work-simulations",
    score: 86,
    statusText: "Completed",
    statusColor: "bg-[#d8f1de] text-[#2f8f4b]",
    feedback: ["Great scenario responses", "Add stronger closing summary"],
    visualLabel: "Scenario complete",
    visualMetrics: [
      { label: "Decisions", value: "8 / 10" },
      { label: "Tone", value: "Professional" },
      { label: "Speed", value: "On track" },
    ],
  },
  {
    step: "04",
    title: "Ace the Interview",
    subtitle: "Bring it all together",
    description:
      "Combine your CV insights, speech skills, and scenario practice into a full AI-powered mock interview with real-time coaching and a readiness score.",
    icon: Sparkles,
    href: "/features/ai-interview",
    score: 82,
    statusText: "Completed",
    statusColor: "bg-[#d8f1de] text-[#2f8f4b]",
    feedback: ["Answer in 1–2 min windows", "Slow down on technical answers"],
    visualLabel: "Interview scored",
    visualMetrics: [
      { label: "Confidence", value: "High" },
      { label: "Structure", value: "Strong" },
      { label: "Readiness", value: "82%" },
    ],
  },
  {
    step: "05",
    title: "Track Everything",
    subtitle: "Your personal dashboard",
    description:
      "See every module's progress, scores, and AI feedback in one place. Set goals, track streaks, and know exactly where to focus next.",
    icon: LayoutDashboard,
    href: "/dashboard",
    score: 80,
    statusText: "Active",
    statusColor: "bg-[var(--marketing-blue-100)] text-[#1d4ed8]",
    feedback: ["3 modules completed this week", "Speech needs more sessions"],
    visualLabel: "Dashboard synced",
    visualMetrics: [
      { label: "Modules", value: "4 active" },
      { label: "Sessions", value: "23 total" },
      { label: "Streak", value: "5 days" },
    ],
  },
];

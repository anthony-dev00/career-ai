import {
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  Hammer,
  FolderGit2,
  Award,
  Globe2,
  BookOpen,
  Heart,
  Users as UsersIcon,
  Activity,
  Trophy,
} from "lucide-react";

export type SectionKey =
  | "contact"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "achievements"
  | "languages"
  | "publications"
  | "volunteer"
  | "references";

export const SECTION_META: Record<
  SectionKey,
  { label: string; Icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }
> = {
  contact: { label: "Contact", Icon: Mail },
  summary: { label: "Summary", Icon: Activity },
  experience: { label: "Experience", Icon: Briefcase },
  education: { label: "Education", Icon: GraduationCap },
  skills: { label: "Skills", Icon: Hammer },
  projects: { label: "Projects", Icon: FolderGit2 },
  certifications: { label: "Certifications", Icon: Award },
  achievements: { label: "Achievements", Icon: Trophy },
  languages: { label: "Languages", Icon: Globe2 },
  publications: { label: "Publications", Icon: BookOpen },
  volunteer: { label: "Volunteer", Icon: Heart },
  references: { label: "References", Icon: UsersIcon },
};

export const SECTION_ORDER: SectionKey[] = [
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
];

// Re-export the lucide icons used by callers so they don't have to know
// where the dependency lives.
export {
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  Hammer,
  FolderGit2,
  Award,
  Globe2,
  BookOpen,
  Heart,
  UsersIcon,
  Activity,
  Trophy,
};

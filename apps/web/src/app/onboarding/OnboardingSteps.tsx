"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import type { Value } from "platejs";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  BookOpen,
  ClipboardList,
  Compass,
  Target,
  Wrench,
  Sparkles,
  GraduationCap,
  User,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CAREER_CLUSTERS } from "@/lib/career/types";
import { LikertField, MultipleChoiceField } from "@/components/curriculum/widgets/SelfAssessment";
import type {
  OnboardingInterests,
  OnboardingGradeLevel,
  OnboardingPriorExperience,
} from "@/lib/onboarding/types";

// Lazy-load Plate editor to avoid SSR issues
const JournalPlateEditor = dynamic(
  () => import("@/components/curriculum/widgets/JournalPlateEditor"),
  { ssr: false, loading: () => <div className="min-h-[200px] rounded-lg border border-dashed bg-muted/30 animate-pulse" /> },
);

// ─── Shared step layout ────────────────────────────────────────

interface StepShellProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

export function StepShell({ icon, title, description, children }: StepShellProps) {
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
        {description && (
          <p className="max-w-md text-base text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}

// ─── Step 1: Welcome ───────────────────────────────────────────

export function WelcomeStep() {
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <Image
        src="/images/mythorneai-logo.png"
        alt="MyThorneAI"
        height={56}
        width={200}
        className="h-14 w-auto"
      />
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Welcome to MyThorneAI
        </h2>
        <p className="max-w-md text-base text-muted-foreground">
          Before your first lesson, let&apos;s take a quick tour of the tools available to you.
          This will only take a minute.
        </p>
      </div>
      <div className="grid w-full max-w-lg grid-cols-2 gap-3 text-left sm:grid-cols-4">
        {[
          { label: "Journal", icon: "📓" },
          { label: "Assessments", icon: "📋" },
          { label: "Career Explorer", icon: "🧭" },
          { label: "Goal Builder", icon: "🎯" },
        ].map(({ label, icon }) => (
          <div
            key={label}
            className="flex flex-col items-center gap-2 rounded-xl border bg-muted/40 px-4 py-4 text-center"
          >
            <span className="text-3xl">{icon}</span>
            <span className="text-sm font-medium text-foreground/80">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Step 2: Name ──────────────────────────────────────────────

interface NameStepProps {
  value: string;
  onChange: (name: string) => void;
}

export function NameStep({ value, onChange }: NameStepProps) {
  return (
    <StepShell
      icon={<User className="h-8 w-8" />}
      title="What should we call you?"
      description="We'll use this to personalise your experience throughout the platform."
    >
      <div className="w-full max-w-sm">
        <Input
          type="text"
          placeholder="Your first name"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-12 text-center text-lg"
          autoFocus
          autoComplete="given-name"
        />
      </div>
    </StepShell>
  );
}

// ─── Step 3: Journal ───────────────────────────────────────────

const EMPTY_PLATE_VALUE: Value = [{ type: "p", children: [{ text: "" }] }];

export function JournalStep() {
  return (
    <StepShell
      icon={<BookOpen className="h-8 w-8" />}
      title="Your Journal"
      description="Each lesson includes a personal journal where you can reflect, take notes, and track your thoughts as you work through the curriculum."
    >
      <div className="w-full max-w-2xl rounded-xl border bg-background shadow-sm">
        <div className="border-b px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Example prompt
          </p>
          <p className="mt-0.5 text-sm text-foreground/80 italic">
            &ldquo;What career paths interest you most, and why?&rdquo;
          </p>
        </div>
        <div className="overflow-hidden rounded-b-xl">
          <JournalPlateEditor
            initialValue={EMPTY_PLATE_VALUE}
            onDocumentChange={() => {}}
            placeholder="Try typing something here…"
          />
        </div>
      </div>
      <Badge variant="secondary">Highlighted in blue on your lesson page</Badge>
    </StepShell>
  );
}

// ─── Step 4: Survey ────────────────────────────────────────────

interface SurveyStepProps {
  interests: OnboardingInterests;
  onChange: (interests: OnboardingInterests) => void;
  careerTitles: { title: string; cluster: string }[];
}

const GRADE_LEVELS: { value: OnboardingGradeLevel; label: string }[] = [
  { value: "9th", label: "9th Grade" },
  { value: "10th", label: "10th Grade" },
  { value: "11th", label: "11th Grade" },
  { value: "12th", label: "12th Grade" },
  { value: "post-secondary", label: "Post-Secondary" },
];

const EXPERIENCE_OPTIONS: { value: OnboardingPriorExperience; label: string; sub: string }[] = [
  { value: "none", label: "Just starting out", sub: "I haven't explored career planning before" },
  { value: "some", label: "Some experience", sub: "I've done a bit of career exploration" },
  { value: "significant", label: "Quite experienced", sub: "I have a strong sense of my career direction" },
];

function CareerInterestSearch({
  selected,
  onSelect,
  onRemove,
  careerTitles,
}: {
  selected: string[];
  onSelect: (item: string) => void;
  onRemove: (item: string) => void;
  careerTitles: { title: string; cluster: string }[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const allItems = useMemo(() => {
    const clusters = CAREER_CLUSTERS.map((c) => c as string);
    const titles = careerTitles.map((t) => t.title);
    return [...new Set([...clusters, ...titles])];
  }, [careerTitles]);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return allItems
      .filter((item) => item.toLowerCase().includes(q) && !selected.includes(item))
      .slice(0, 8);
  }, [query, allItems, selected]);

  useEffect(() => {
    setOpen(results.length > 0);
  }, [results]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="space-y-2" ref={containerRef}>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((item) => (
            <Badge
              key={item}
              variant="secondary"
              className="gap-1 pr-1.5 text-xs font-medium"
            >
              {item}
              <button
                type="button"
                onClick={() => onRemove(item)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Remove ${item}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <div className="relative">
        <Input
          placeholder="Search career areas or job titles…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          autoComplete="off"
        />
        {open && (
          <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-lg border bg-background shadow-md">
            {results.map((item) => (
              <button
                key={item}
                type="button"
                className="flex w-full items-center px-3 py-2 text-sm hover:bg-muted"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(item);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Search across {CAREER_CLUSTERS.length} career clusters and {careerTitles.length} job roles
      </p>
    </div>
  );
}

export function SurveyStep({ interests, onChange, careerTitles }: SurveyStepProps) {
  return (
    <div className="flex w-full max-w-xl flex-col gap-6 text-left">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <GraduationCap className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Tell us about yourself</h2>
        <p className="mt-1.5 text-base text-muted-foreground">
          This helps us personalise your career suggestions.
        </p>
      </div>

      {/* Grade level */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">What grade are you in?</Label>
        <Select
          value={interests.gradeLevel ?? ""}
          onValueChange={(val) =>
            onChange({ ...interests, gradeLevel: val as OnboardingGradeLevel })
          }
        >
          <SelectTrigger className="h-11">
            <SelectValue placeholder="Select grade level" />
          </SelectTrigger>
          <SelectContent>
            {GRADE_LEVELS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Prior experience */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">How much career planning experience do you have?</Label>
        <RadioGroup
          value={interests.priorExperience ?? ""}
          onValueChange={(val) =>
            onChange({ ...interests, priorExperience: val as OnboardingPriorExperience })
          }
          className="space-y-2"
        >
          {EXPERIENCE_OPTIONS.map(({ value, label, sub }) => (
            <label
              key={value}
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
            >
              <RadioGroupItem value={value} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium leading-none">{label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
              </div>
            </label>
          ))}
        </RadioGroup>
      </div>

      {/* Career interest fuzzy search */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Which careers interest you?{" "}
          <span className="font-normal text-muted-foreground">(pick any)</span>
        </Label>
        <CareerInterestSearch
          selected={interests.careerClusters}
          onSelect={(item) =>
            onChange({ ...interests, careerClusters: [...interests.careerClusters, item] })
          }
          onRemove={(item) =>
            onChange({
              ...interests,
              careerClusters: interests.careerClusters.filter((c) => c !== item),
            })
          }
          careerTitles={careerTitles}
        />
      </div>
    </div>
  );
}

// ─── Step 5: Assessment ────────────────────────────────────────

const DEMO_LIKERT = {
  id: "demo-likert",
  type: "likert" as const,
  label: "I enjoy solving complex problems",
  required: false,
};

const DEMO_MCQ = {
  id: "demo-mcq",
  type: "multiple_choice" as const,
  label: "What kind of work do you prefer?",
  required: false,
  options: ["Working with people", "Working with data", "Working with my hands", "Creating things"],
};

export function AssessmentStep() {
  const [likertValue, setLikertValue] = useState<number | null>(null);
  const [mcqValue, setMcqValue] = useState<string | null>(null);

  return (
    <StepShell
      icon={<ClipboardList className="h-8 w-8" />}
      title="Self-Assessments"
      description="Assessments help you understand your strengths, interests, and work style. Your answers are private and used to personalise your experience."
    >
      <div className="w-full max-w-lg space-y-6 text-left">
        <p className="text-center text-xs text-muted-foreground">
          Try it — your answers here are not saved
        </p>

        {/* Likert demo */}
        <div className="space-y-2 rounded-xl border bg-muted/30 p-4">
          <p className="text-sm font-medium text-foreground">{DEMO_LIKERT.label}</p>
          <LikertField
            question={DEMO_LIKERT}
            value={likertValue}
            onChange={setLikertValue}
            error={false}
          />
        </div>

        {/* MCQ demo */}
        <div className="space-y-2 rounded-xl border bg-muted/30 p-4">
          <p className="text-sm font-medium text-foreground">{DEMO_MCQ.label}</p>
          <MultipleChoiceField
            question={DEMO_MCQ}
            value={mcqValue}
            onChange={setMcqValue}
            error={false}
          />
        </div>
      </div>
      <Badge variant="secondary">Found in the Assessments tab of each lesson</Badge>
    </StepShell>
  );
}

// ─── Step 6: Career Explorer ───────────────────────────────────

interface CareerExplorerStepProps {
  careerCount: number;
  clusterCount: number;
}

export function CareerExplorerStep({ careerCount, clusterCount }: CareerExplorerStepProps) {
  return (
    <StepShell
      icon={<Compass className="h-8 w-8" />}
      title="Career Explorer"
      description="Search thousands of careers, compare salaries and growth outlooks, and save the ones that interest you — right from within any lesson."
    >
      <div className="grid w-full max-w-md grid-cols-3 gap-3">
        {[
          { label: "Careers", value: careerCount.toLocaleString() },
          { label: "Clusters", value: clusterCount.toString() },
          { label: "Data points", value: "Salary, growth, education" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl border bg-muted/30 p-4 text-center">
            <p className="text-sm font-semibold text-foreground">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <Badge variant="secondary">Highlighted in your lesson toolbar</Badge>
    </StepShell>
  );
}

// ─── Step 7: Goal Builder ──────────────────────────────────────

export function GoalBuilderStep() {
  return (
    <StepShell
      icon={<Target className="h-8 w-8" />}
      title="Goal & Plan Builder"
      description="Set career goals, build timelines, and track milestones. Your teacher can review and comment on your plan."
    >
      <div className="w-full max-w-md rounded-xl border bg-muted/30 p-5 text-left">
        <div className="space-y-3">
          {[
            { label: "Career Goal", done: true },
            { label: "Education Path", done: true },
            { label: "12-Month Milestones", done: false },
          ].map(({ label, done }) => (
            <div key={label} className="flex items-center gap-3">
              <div
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                  done
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground"
                }`}
              >
                {done ? "✓" : ""}
              </div>
              <span className="text-sm text-foreground/80">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </StepShell>
  );
}

// ─── Step 8: Tool Launchers ────────────────────────────────────

export function ToolLaunchersStep() {
  return (
    <StepShell
      icon={<Wrench className="h-8 w-8" />}
      title="Platform Tools"
      description="Some lessons unlock interactive tools — like AI Interview Practice, Resume Builder, and Work Simulations. A launch button appears when one is available."
    >
      <div className="w-full max-w-md space-y-3">
        {[
          { name: "AI Interview", emoji: "🎤", desc: "Practice answering interview questions" },
          { name: "Resume Builder", emoji: "📄", desc: "Build your resume step by step" },
          { name: "Work Simulation", emoji: "💼", desc: "Experience real workplace scenarios" },
        ].map(({ name, emoji, desc }) => (
          <div key={name} className="flex items-center gap-4 rounded-xl border bg-muted/30 px-4 py-3.5">
            <span className="text-2xl">{emoji}</span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{name}</p>
              <p className="truncate text-xs text-muted-foreground">{desc}</p>
            </div>
          </div>
        ))}
      </div>
    </StepShell>
  );
}

// ─── Step 9: Ready ─────────────────────────────────────────────

interface ReadyStepProps {
  name?: string;
}

export function ReadyStep({ name }: ReadyStepProps) {
  return (
    <StepShell
      icon={<Sparkles className="h-8 w-8" />}
      title={name ? `You're all set, ${name}!` : "You're all set!"}
      description="You now know how to use the platform. Your first lesson is ready — let's get started on your career journey."
    >
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {["Journal ✓", "Assessments ✓", "Career Explorer ✓", "Goal Builder ✓", "Tools ✓"].map(
          (item) => (
            <Badge key={item} variant="secondary" className="text-sm">
              {item}
            </Badge>
          ),
        )}
      </div>
    </StepShell>
  );
}

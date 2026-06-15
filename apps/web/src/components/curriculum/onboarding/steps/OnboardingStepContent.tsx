"use client";

import { BookOpen, ClipboardList, Compass, Target, Wrench, Sparkles, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import type {
  OnboardingInterests,
  OnboardingGradeLevel,
  OnboardingPriorExperience,
} from "@/lib/onboarding/types";

// ─── Shared step layout ───────────────────────────────────────

interface StepShellProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}

export function StepShell({ icon, title, description, children }: StepShellProps) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

// ─── Step 1: Welcome ──────────────────────────────────────────

export function WelcomeStep() {
  return (
    <StepShell
      icon={<Sparkles className="h-7 w-7" />}
      title="Welcome to ThorneAI"
      description="Before your first lesson, let's take a quick tour of the tools available to you. This will only take a minute."
    >
      <div className="mt-2 grid grid-cols-2 gap-2 text-left sm:grid-cols-4">
        {[
          { label: "Journal", icon: "📓" },
          { label: "Assessments", icon: "📋" },
          { label: "Career Explorer", icon: "🧭" },
          { label: "Goal Builder", icon: "🎯" },
        ].map(({ label, icon }) => (
          <div
            key={label}
            className="flex flex-col items-center gap-1.5 rounded-xl border bg-muted/40 px-3 py-3 text-center"
          >
            <span className="text-2xl">{icon}</span>
            <span className="text-xs font-medium text-foreground/80">{label}</span>
          </div>
        ))}
      </div>
    </StepShell>
  );
}

// ─── Step 2: Journal ──────────────────────────────────────────

export function JournalStep() {
  return (
    <StepShell
      icon={<BookOpen className="h-7 w-7" />}
      title="Your Journal"
      description="Each lesson includes a personal journal where you can reflect, take notes, and track your thoughts as you work through the curriculum."
    >
      <div className="mt-2 w-full rounded-xl border bg-muted/30 p-4 text-left">
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Example prompt
        </p>
        <p className="text-sm text-foreground/80 italic">
          &ldquo;What career paths interest you most, and why?&rdquo;
        </p>
        <div className="mt-3 h-16 w-full rounded-lg border border-dashed bg-background/60" />
      </div>
      <Badge variant="secondary" className="mt-1">
        Highlighted in blue on your lesson page
      </Badge>
    </StepShell>
  );
}

// ─── Step 3: Interest Survey ──────────────────────────────────

interface SurveyStepProps {
  interests: OnboardingInterests;
  onChange: (interests: OnboardingInterests) => void;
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

export function SurveyStep({ interests, onChange }: SurveyStepProps) {
  const toggleCluster = (cluster: string) => {
    const current = interests.careerClusters;
    const updated = current.includes(cluster)
      ? current.filter((c) => c !== cluster)
      : [...current, cluster];
    onChange({ ...interests, careerClusters: updated });
  };

  return (
    <div className="flex flex-col gap-5 text-left">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <GraduationCap className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">Tell us about yourself</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This helps us personalize your career suggestions.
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
          <SelectTrigger className="h-10">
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
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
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

      {/* Career clusters */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">
          Which career areas interest you?{" "}
          <span className="font-normal text-muted-foreground">(pick any)</span>
        </Label>
        <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1">
          {CAREER_CLUSTERS.map((cluster) => {
            const checked = interests.careerClusters.includes(cluster);
            return (
              <label
                key={cluster}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleCluster(cluster)}
                  className="h-3 w-3"
                />
                {cluster}
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Step 4: Assessment ───────────────────────────────────────

export function AssessmentStep() {
  return (
    <StepShell
      icon={<ClipboardList className="h-7 w-7" />}
      title="Self-Assessments"
      description="Assessments help you understand your strengths, interests, and work style. Your answers are private and used to personalize your experience."
    >
      <div className="mt-2 w-full space-y-2">
        {[
          { q: "I enjoy solving complex problems", type: "Likert scale" },
          { q: "I prefer working with people over data", type: "Multiple choice" },
        ].map(({ q, type }) => (
          <div key={q} className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3">
            <p className="text-sm text-foreground/80 text-left">{q}</p>
            <Badge variant="outline" className="ml-3 shrink-0 text-[10px]">
              {type}
            </Badge>
          </div>
        ))}
      </div>
      <Badge variant="secondary" className="mt-1">
        Found in the Assessments tab of each lesson
      </Badge>
    </StepShell>
  );
}

// ─── Step 5: Career Explorer ──────────────────────────────────

export function CareerExplorerStep() {
  return (
    <StepShell
      icon={<Compass className="h-7 w-7" />}
      title="Career Explorer"
      description="Search thousands of careers, compare salaries and growth outlooks, and save the ones that interest you — right from within any lesson."
    >
      <div className="mt-2 grid w-full grid-cols-3 gap-2">
        {[
          { label: "Careers", value: "10,000+" },
          { label: "Clusters", value: "16" },
          { label: "Data points", value: "Salary, growth, education" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl border bg-muted/30 p-3 text-center">
            <p className="text-xs font-semibold text-foreground">{value}</p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <Badge variant="secondary" className="mt-1">
        Highlighted in your lesson toolbar
      </Badge>
    </StepShell>
  );
}

// ─── Step 6: Goal Builder ─────────────────────────────────────

export function GoalBuilderStep() {
  return (
    <StepShell
      icon={<Target className="h-7 w-7" />}
      title="Goal & Plan Builder"
      description="Set career goals, build timelines, and track milestones. Your teacher can review and comment on your plan."
    >
      <div className="mt-2 w-full rounded-xl border bg-muted/30 p-4 text-left">
        <div className="space-y-2">
          {[
            { label: "Career Goal", done: true },
            { label: "Education Path", done: true },
            { label: "12-Month Milestones", done: false },
          ].map(({ label, done }) => (
            <div key={label} className="flex items-center gap-2.5">
              <div
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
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

// ─── Step 7: Tool Launchers ───────────────────────────────────

export function ToolLaunchersStep() {
  return (
    <StepShell
      icon={<Wrench className="h-7 w-7" />}
      title="Platform Tools"
      description="Some lessons unlock interactive tools — like AI Interview Practice, Resume Builder, and Work Simulations. A launch button appears when one is available."
    >
      <div className="mt-2 w-full space-y-2">
        {[
          { name: "AI Interview", emoji: "🎤", desc: "Practice answering interview questions" },
          { name: "Resume Builder", emoji: "📄", desc: "Build your resume step by step" },
          { name: "Work Simulation", emoji: "💼", desc: "Experience real workplace scenarios" },
        ].map(({ name, emoji, desc }) => (
          <div key={name} className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
            <span className="text-xl">{emoji}</span>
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

// ─── Step 8: Ready ────────────────────────────────────────────

export function ReadyStep() {
  return (
    <StepShell
      icon={<Sparkles className="h-7 w-7" />}
      title="You're all set!"
      description="You now know how to use the platform. Your first lesson is ready — let's get started on your career journey."
    >
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {["Journal ✓", "Assessments ✓", "Career Explorer ✓", "Goal Builder ✓", "Tools ✓"].map(
          (item) => (
            <Badge key={item} variant="secondary" className="text-xs">
              {item}
            </Badge>
          ),
        )}
      </div>
    </StepShell>
  );
}

"use client";

/**
 * Per-section diagnostic cards. Each renders every analysis field the schema
 * exposes for its section. Layouts are intentionally bespoke per section.
 */

import {
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Mail,
  Phone,
  MapPin,
  Link as LinkIcon,
  Calendar,
} from "lucide-react";
import { Pill } from "@instructure/ui";

import { cn } from "@/lib/utils";
import type {
  AchievementsAnalysis,
  CertificationsAnalysis,
  ContactAnalysis,
  EducationAnalysis,
  ExperienceAnalysis,
  LanguagesAnalysis,
  ProjectsAnalysis,
  PublicationsAnalysis,
  RecommendationItem,
  ReferencesAnalysis,
  SkillsAnalysis,
  SummaryAnalysis,
  VolunteerAnalysis,
} from "@/types/cv";

import {
  FieldLabel,
  ListBlock,
  MiniBar,
  RingDonut,
  TagChip,
  TrafficLight,
} from "./atoms";
import { categoryFromScore, fieldStr, toneHex } from "./helpers";
import { SECTION_META, type SectionKey } from "./types";

/* ════ Section card wrapper ════ */

export function SectionCardWrapper({
  sectionKey,
  score,
  recsCount,
  flagsCount,
  summary,
  isOpen,
  onToggle,
  children,
}: {
  sectionKey: SectionKey;
  score: number | null;
  recsCount: number;
  flagsCount: number;
  /** One-line plain-English summary shown in the collapsed header. */
  summary: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const { label, Icon } = SECTION_META[sectionKey];
  const cat = categoryFromScore(score);
  return (
    <section
      id={`scout-section-${sectionKey}`}
      className="scroll-mt-24 overflow-hidden rounded-lg border border-[#E8EAEC] bg-white"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-start gap-3 px-6 py-4 text-left transition-colors hover:bg-[#F8F9FA]"
        style={{
          borderBottom: isOpen ? "1px solid #E8EAEC" : "none",
          background: `linear-gradient(90deg, ${toneHex(cat)}15, transparent)`,
        }}
      >
        <Icon className="mt-1 size-5 shrink-0 text-[#2D3B45]" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-[20px] font-semibold leading-tight text-[#2D3B45]">
              {label}
            </h3>
            {score !== null ? (
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-[14px] font-semibold"
                style={{
                  color: toneHex(cat),
                  backgroundColor: `${toneHex(cat)}1A`,
                }}
              >
                {score}/100
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
            {summary}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {recsCount > 0 ? (
            <span className="rounded bg-[#EDEEF0] px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] tabular-nums text-[#6B7280]">
              {recsCount} edit{recsCount === 1 ? "" : "s"}
            </span>
          ) : null}
          {flagsCount > 0 ? (
            <span className="rounded bg-[#FCE4E5] px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] tabular-nums text-[#A8323F]">
              {flagsCount} snag{flagsCount === 1 ? "" : "s"}
            </span>
          ) : null}
          <ChevronDown
            className={cn(
              "size-4 text-[#6B7280] transition-transform",
              isOpen && "rotate-180",
            )}
            aria-hidden
          />
        </div>
      </button>
      {isOpen ? <div className="space-y-5 p-6">{children}</div> : null}
    </section>
  );
}

/* ════ Contact ════ */

export function ContactCard({ a }: { a: ContactAnalysis }) {
  const fields = a.items;
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MiniBar label="Completeness" value={a.completeness_score} max={1} />
        <MiniBar label="Formatting" value={a.formatting_score} max={1} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ContactRow
          icon={Mail}
          label="Email"
          value={fieldStr(fields?.email ?? null)}
          status={
            a.email_health.deliverability === "strong"
              ? "good"
              : a.email_health.deliverability === "risky"
                ? "bad"
                : "neutral"
          }
          detail={
            a.email_health.deliverability ??
            (a.email_health.issues.length > 0 ? a.email_health.issues[0] : null)
          }
        />
        <ContactRow
          icon={Phone}
          label="Phone"
          value={fieldStr(fields?.phone ?? null)}
          status={
            a.phone_health.status === "clean"
              ? "good"
              : a.phone_health.status === "missing"
                ? "bad"
                : "neutral"
          }
          detail={a.phone_health.region_guess ?? a.phone_health.status ?? null}
        />
        <ContactRow
          icon={MapPin}
          label="Location"
          value={
            [
              fieldStr(fields?.city ?? null),
              fieldStr(fields?.state ?? null),
              fieldStr(fields?.country ?? null),
            ]
              .filter(Boolean)
              .join(", ") || null
          }
          status={
            a.location_clarity.granularity === "clear"
              ? "good"
              : a.location_clarity.granularity === "missing"
                ? "bad"
                : "neutral"
          }
          detail={a.location_clarity.relocation_remote_clarity ?? null}
        />
        <ContactRow
          icon={LinkIcon}
          label="LinkedIn"
          value={fieldStr(fields?.linkedin_url ?? null)}
          status={fieldStr(fields?.linkedin_url ?? null) ? "good" : "neutral"}
        />
      </div>
      {(a.link_health.invalid_urls.length > 0 ||
        a.link_health.missing_scheme.length > 0) && (
        <div className="space-y-3">
          {a.link_health.invalid_urls.length > 0 ? (
            <ListBlock
              title="Broken URLs"
              items={a.link_health.invalid_urls}
              tone="danger"
            />
          ) : null}
          {a.link_health.missing_scheme.length > 0 ? (
            <ListBlock
              title="Missing http(s)"
              items={a.link_health.missing_scheme}
              tone="danger"
            />
          ) : null}
        </div>
      )}
      {a.link_presence.notes.length > 0 ? (
        <ListBlock title="Link notes" items={a.link_presence.notes} />
      ) : null}
      {a.location_clarity.issues.length > 0 ? (
        <ListBlock
          title="Location issues"
          items={a.location_clarity.issues}
          tone="danger"
        />
      ) : null}
    </>
  );
}

function ContactRow({
  icon: Icon,
  label,
  value,
  status,
  detail,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  value: string | null;
  status: "good" | "bad" | "neutral";
  detail?: string | null;
}) {
  const tone =
    status === "good" ? "#0B7B3E" : status === "bad" ? "#C7000A" : "#6B7280";
  return (
    <div className="flex items-start gap-3 rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4">
      <Icon className="mt-1 size-5 shrink-0" style={{ color: tone }} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          {label}
        </div>
        <div className="mt-0.5 truncate text-[15px] font-medium text-[#2D3B45]">
          {value ?? (
            <span className="italic font-normal text-[#9AA3AD]">missing</span>
          )}
        </div>
        {detail ? (
          <div className="mt-0.5 text-[13px] text-[#6B7280]">{detail}</div>
        ) : null}
      </div>
    </div>
  );
}

/* ════ Summary ════ */

export function SummaryCard({ a }: { a: SummaryAnalysis }) {
  const summaryText = fieldStr(a.items?.summary_text ?? null);
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MiniBar label="Clear writing" value={a.clarity_score} max={1} />
        <MiniBar label="Match to role" value={a.role_target_alignment} max={1} />
        <MiniBar
          label="Value statement"
          value={a.value_proposition_clarity}
          max={1}
        />
        <MiniBar label="Concrete details" value={a.specificity_score} max={1} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Pill
          color={
            a.focus_statement_present === true
              ? "success"
              : a.focus_statement_present === false
                ? "danger"
                : "primary"
          }
        >
          {a.focus_statement_present === true
            ? "Focus statement present"
            : a.focus_statement_present === false
              ? "No focus statement"
              : "Focus statement: ?"}
        </Pill>
        <Pill
          color={
            a.keyword_stuffing_risk === "high"
              ? "danger"
              : a.keyword_stuffing_risk === "medium"
                ? "warning"
                : a.keyword_stuffing_risk === "low"
                  ? "success"
                  : "primary"
          }
        >
          Stuffing risk: {a.keyword_stuffing_risk ?? "?"}
        </Pill>
        {typeof a.length_words === "number" ? (
          <Pill color="primary">{a.length_words} words</Pill>
        ) : null}
        {typeof a.keyword_alignment === "number" ? (
          <Pill color="primary">
            keyword alignment {Math.round(a.keyword_alignment * 100)}%
          </Pill>
        ) : null}
      </div>
      {summaryText ? (
        <blockquote className="border-l-[3px] border-[#9CC5E6] bg-[#EDF5FC] p-4 text-[16px] italic leading-relaxed text-[#2D3B45]">
          “{summaryText}”
        </blockquote>
      ) : (
        <p className="text-[14px] italic text-[#9AA3AD]">No summary captured.</p>
      )}
      {a.items?.key_highlights && a.items.key_highlights.length > 0 ? (
        <div className="space-y-2">
          <FieldLabel>Highlights</FieldLabel>
          <ul className="space-y-1.5">
            {a.items.key_highlights.map((h, i) => (
              <li key={i} className="text-[15px] leading-relaxed text-[#2D3B45]">
                · {fieldStr(h) ?? "—"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/* ════ Experience ════ */

export function ExperienceCard({ a }: { a: ExperienceAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      {items.length > 0 ? (
        <div className="space-y-3">
          <FieldLabel>Timeline</FieldLabel>
          <ol className="relative space-y-4 border-l-[3px] border-[#E8EAEC] pl-5">
            {items.map((job, i) => {
              const title = fieldStr(job.title);
              const company = fieldStr(job.company);
              const duration =
                fieldStr(job.duration) ??
                [fieldStr(job.start_date), fieldStr(job.end_date)]
                  .filter(Boolean)
                  .join(" — ");
              const techs = job.technologies
                .map((t) => fieldStr(t))
                .filter(Boolean) as string[];
              const responsibilities = job.responsibilities
                .map((r) => fieldStr(r))
                .filter(Boolean) as string[];
              return (
                <li key={i} className="relative">
                  <span
                    className="absolute -left-[9px] top-1.5 size-3 rounded-full bg-[#0056D2] ring-[3px] ring-white"
                    aria-hidden
                  />
                  <div className="text-[16px] font-semibold leading-snug text-[#2D3B45]">
                    {title ?? "(role)"}
                  </div>
                  <div className="text-[14px] text-[#6B7280]">
                    {company ?? "—"}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
                    <Calendar className="size-3.5" aria-hidden />
                    {duration || "—"}
                    {fieldStr(job.employment_type) ? (
                      <TagChip>{fieldStr(job.employment_type)}</TagChip>
                    ) : null}
                    {fieldStr(job.location) ? (
                      <TagChip>{fieldStr(job.location)}</TagChip>
                    ) : null}
                  </div>
                  {techs.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {techs.map((t, ti) => (
                        <TagChip key={ti}>{t}</TagChip>
                      ))}
                    </div>
                  ) : null}
                  {responsibilities.length > 0 ? (
                    <ul className="mt-2 space-y-1.5">
                      {responsibilities.slice(0, 4).map((r, ri) => (
                        <li
                          key={ri}
                          className="text-[14px] leading-relaxed text-[#2D3B45]"
                        >
                          · {r}
                        </li>
                      ))}
                      {responsibilities.length > 4 ? (
                        <li className="text-[12px] italic text-[#9AA3AD]">
                          +{responsibilities.length - 4} more
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MiniBar
          label="Bullets with numbers"
          value={a.metrics.quantified_bullets_ratio}
          max={1}
        />
        <MiniBar
          label="Different action verbs"
          value={a.metrics.action_verb_diversity}
          max={1}
        />
        <MiniBar
          label="Passive sentences"
          value={a.metrics.passive_voice_ratio}
          max={1}
          invert
        />
        <MiniBar
          label="Average bullet length"
          value={
            a.metrics.avg_bullet_length === null
              ? null
              : Math.min(1, a.metrics.avg_bullet_length / 30)
          }
          max={1}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TrafficLight label="Progression" level={a.signals.role_progression} />
        <TrafficLight label="Leadership" level={a.signals.leadership_evidence} />
        <TrafficLight label="Ownership" level={a.signals.ownership_evidence} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MiniBar
          label="Match to target role"
          value={a.alignment.target_role_alignment}
          max={1}
        />
        <MiniBar
          label="Specific tools named"
          value={a.quality.tool_specificity_score}
          max={1}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Pill
          color={
            a.quality.tense_consistency === "consistent"
              ? "success"
              : a.quality.tense_consistency === "mixed"
                ? "warning"
                : "primary"
          }
        >
          Tense: {a.quality.tense_consistency ?? "?"}
        </Pill>
        <Pill
          color={
            a.scope_signal.clarity === "high"
              ? "success"
              : a.scope_signal.clarity === "low"
                ? "danger"
                : "warning"
          }
        >
          Scope: {a.scope_signal.clarity ?? "?"}
        </Pill>
      </div>

      {a.alignment.missing_role_keywords.length > 0 ? (
        <ListBlock
          title="Missing role keywords"
          items={a.alignment.missing_role_keywords}
          tone="danger"
        />
      ) : null}
      {a.scope_signal.missing_scope_elements.length > 0 ? (
        <ListBlock
          title="Missing scope"
          items={a.scope_signal.missing_scope_elements}
          tone="danger"
        />
      ) : null}
      {a.quality.bullet_quality_flags.length > 0 ? (
        <ListBlock
          title="Bullet quality flags"
          items={a.quality.bullet_quality_flags}
          tone="danger"
        />
      ) : null}
      {a.chronology.gaps.length > 0 ? (
        <ListBlock title="Date gaps" items={a.chronology.gaps} tone="danger" />
      ) : null}
      {a.chronology.overlaps.length > 0 ? (
        <ListBlock
          title="Overlaps"
          items={a.chronology.overlaps}
          tone="danger"
        />
      ) : null}
      {a.chronology.date_inconsistencies.length > 0 ? (
        <ListBlock
          title="Date issues"
          items={a.chronology.date_inconsistencies}
          tone="danger"
        />
      ) : null}
      {a.scope_signal.evidence.length > 0 ? (
        <div className="space-y-2">
          <FieldLabel>Evidence</FieldLabel>
          <ul className="space-y-1.5">
            {a.scope_signal.evidence.map((e, i) => (
              <li
                key={i}
                className="rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-3 py-2 text-[13px] text-[#6B7280]"
              >
                {e}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/* ════ Education ════ */

export function EducationCard({ a }: { a: EducationAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      {items.length > 0 ? (
        <ul className="space-y-3">
          {items.map((ed, i) => {
            const inst = fieldStr(ed.institution);
            const degree = fieldStr(ed.degree);
            const field = fieldStr(ed.field_of_study);
            const dates = [fieldStr(ed.start_date), fieldStr(ed.end_date)]
              .filter(Boolean)
              .join(" — ");
            const gpa = fieldStr(ed.gpa);
            return (
              <li
                key={i}
                className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[16px] font-semibold text-[#2D3B45]">
                      {degree ?? "Degree"}
                      {field ? ` · ${field}` : ""}
                    </div>
                    <div className="text-[14px] text-[#6B7280]">
                      {inst ?? "—"}
                    </div>
                    {dates ? (
                      <div className="text-[13px] text-[#9AA3AD]">{dates}</div>
                    ) : null}
                  </div>
                  {gpa ? <TagChip>GPA {gpa}</TagChip> : null}
                </div>
                {ed.honors.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ed.honors.map((h, hi) => (
                      <TagChip key={hi}>{fieldStr(h)}</TagChip>
                    ))}
                  </div>
                ) : null}
                {ed.relevant_coursework.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ed.relevant_coursework.slice(0, 8).map((c, ci) => (
                      <TagChip key={ci}>{fieldStr(c)}</TagChip>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <TrafficLight label="Strength" level={a.signals.academic_strength} />
        <Pill
          color={
            a.gpa_recommendation === "include"
              ? "success"
              : a.gpa_recommendation === "omit"
                ? "danger"
                : a.gpa_recommendation === "optional"
                  ? "warning"
                  : "primary"
          }
        >
          GPA: {a.gpa_recommendation ?? "?"}
        </Pill>
        <Pill
          color={
            a.graduation_clarity === "clear"
              ? "success"
              : a.graduation_clarity === "missing"
                ? "danger"
                : "warning"
          }
        >
          Grad: {a.graduation_clarity ?? "?"}
        </Pill>
        <Pill
          color={
            a.coursework_relevance === "high"
              ? "success"
              : a.coursework_relevance === "low"
                ? "danger"
                : "warning"
          }
        >
          Coursework: {a.coursework_relevance ?? "?"}
        </Pill>
      </div>
      {a.degree_standardization_issues.length > 0 ? (
        <ListBlock
          title="Degree formatting"
          items={a.degree_standardization_issues}
          tone="danger"
        />
      ) : null}
      {a.chronology.missing_grad_dates.length > 0 ? (
        <ListBlock
          title="Missing grad dates"
          items={a.chronology.missing_grad_dates}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_gpa_when_strong ? (
        <div className="rounded-md border border-[#FBF4E5] bg-[#FFFBEF] p-3 text-[14px] text-[#7A5A18]">
          ⚠ Your GPA is strong — consider listing it.
        </div>
      ) : null}
      {a.coverage.missing_honors ? (
        <div className="rounded-md border border-[#FBF4E5] bg-[#FFFBEF] p-3 text-[14px] text-[#7A5A18]">
          ⚠ Honors are missing — list any awards or distinctions.
        </div>
      ) : null}
    </>
  );
}

/* ════ Skills ════ */

export function SkillsCard({ a }: { a: SkillsAnalysis }) {
  const tech = a.items?.technical_skills;
  const soft = a.items?.soft_skills;
  const techCount = a.distribution.technical_count ?? 0;
  const softCount = a.distribution.soft_count ?? 0;
  const total = techCount + softCount;
  const techPct = total > 0 ? Math.round((techCount / total) * 100) : 50;
  const allTech = tech
    ? [
        ...tech.programming_languages,
        ...tech.frameworks,
        ...tech.databases,
        ...tech.tools,
        ...tech.cloud_platforms,
        ...tech.operating_systems,
        ...tech.other_technical,
      ]
        .map((s) => fieldStr(s))
        .filter(Boolean)
    : [];
  const allSoft = soft
    ? [
        ...soft.leadership,
        ...soft.communication,
        ...soft.problem_solving,
        ...soft.teamwork,
        ...soft.other_soft_skills,
      ]
        .map((s) => fieldStr(s))
        .filter(Boolean)
    : [];
  return (
    <>
      <div className="space-y-2">
        <FieldLabel>Tech vs soft mix</FieldLabel>
        <div className="flex h-4 w-full overflow-hidden rounded-full border border-[#E8EAEC]">
          <div
            className="bg-[#0056D2]"
            style={{ width: `${techPct}%` }}
            title={`${techCount} technical`}
          />
          <div
            className="bg-[#0B7B3E]"
            style={{ width: `${100 - techPct}%` }}
            title={`${softCount} soft`}
          />
        </div>
        <div className="flex justify-between text-[13px] text-[#6B7280]">
          <span>{techCount} technical</span>
          <span>{softCount} soft</span>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TrafficLight label="Coherence" level={a.stack_coherence} />
        <TrafficLight label="Depth" level={a.depth_signal} />
        <TrafficLight label="Coverage" level={a.taxonomy_completeness} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Pill
          color={
            a.keyword_stuffing_risk === "high"
              ? "danger"
              : a.keyword_stuffing_risk === "medium"
                ? "warning"
                : a.keyword_stuffing_risk === "low"
                  ? "success"
                  : "primary"
          }
        >
          Stuffing risk: {a.keyword_stuffing_risk ?? "?"}
        </Pill>
      </div>
      {allTech.length > 0 ? (
        <div className="space-y-2">
          <FieldLabel>Technical ({allTech.length})</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {(allTech as string[]).map((s, i) => (
              <TagChip key={i}>{s}</TagChip>
            ))}
          </div>
        </div>
      ) : null}
      {allSoft.length > 0 ? (
        <div className="space-y-2">
          <FieldLabel>Soft ({allSoft.length})</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {(allSoft as string[]).map((s, i) => (
              <TagChip key={i}>{s}</TagChip>
            ))}
          </div>
        </div>
      ) : null}
      {a.missing_essentials.length > 0 ? (
        <ListBlock
          title="Missing essentials"
          items={a.missing_essentials}
          tone="danger"
        />
      ) : null}
      {a.redundancy.duplicate_skills.length > 0 ? (
        <ListBlock
          title="Duplicates"
          items={a.redundancy.duplicate_skills}
          tone="danger"
        />
      ) : null}
      {a.coverage.skills_used_not_listed.length > 0 ? (
        <ListBlock
          title="Used but not listed"
          items={a.coverage.skills_used_not_listed}
        />
      ) : null}
      {a.coverage.skills_listed_not_used.length > 0 ? (
        <ListBlock
          title="Listed but not used"
          items={a.coverage.skills_listed_not_used}
        />
      ) : null}
    </>
  );
}

/* ════ Projects ════ */

export function ProjectsCard({ a }: { a: ProjectsAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MiniBar
          label="Bullets with outcomes"
          value={a.metrics.outcome_ratio}
          max={1}
        />
        <MiniBar
          label="Bullets with numbers"
          value={a.metrics.quantified_bullets_ratio}
          max={1}
        />
        <MiniBar label="Clear purpose" value={a.purpose_clarity_score} max={1} />
        <MiniBar label="Technical depth" value={a.tech_depth_score} max={1} />
      </div>
      <MiniBar label="Match to role" value={a.relevance_to_target} max={1} />
      <TrafficLight label="Impact evidence" level={a.signals.impact_evidence} />
      {items.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((p, i) => {
            const name = fieldStr(p.name);
            const role = fieldStr(p.role);
            const techs = p.technologies
              .map((t) => fieldStr(t))
              .filter(Boolean) as string[];
            const metrics = p.quantified_metrics
              .map((m) => fieldStr(m))
              .filter(Boolean) as string[];
            const features = p.features
              .map((f) => fieldStr(f))
              .filter(Boolean) as string[];
            return (
              <article
                key={i}
                className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
              >
                <div className="text-[16px] font-semibold text-[#2D3B45]">
                  {name ?? "Project"}
                </div>
                {role ? (
                  <div className="text-[13px] text-[#6B7280]">{role}</div>
                ) : null}
                {techs.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {techs.map((t, ti) => (
                      <TagChip key={ti}>{t}</TagChip>
                    ))}
                  </div>
                ) : null}
                {metrics.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {metrics.map((m, mi) => (
                      <li key={mi} className="text-[13px] text-[#0B7B3E]">
                        ↑ {m}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {features.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {features.slice(0, 3).map((f, fi) => (
                      <li
                        key={fi}
                        className="text-[13px] leading-relaxed text-[#6B7280]"
                      >
                        · {f}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}
      <div className="space-y-2">
        <FieldLabel>Open-source polish</FieldLabel>
        <div className="grid grid-cols-3 gap-3">
          <PolishCell
            label="README"
            missing={a.open_source_polish.missing_readme}
          />
          <PolishCell label="Tests" missing={a.open_source_polish.missing_tests} />
          <PolishCell label="Demo" missing={a.open_source_polish.missing_demo} />
        </div>
      </div>
      {a.coverage.missing_links.length > 0 ? (
        <ListBlock
          title="Missing links"
          items={a.coverage.missing_links}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_technologies.length > 0 ? (
        <ListBlock
          title="Missing tech"
          items={a.coverage.missing_technologies}
          tone="danger"
        />
      ) : null}
    </>
  );
}

function PolishCell({ label, missing }: { label: string; missing: string[] }) {
  const ok = missing.length === 0;
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md border px-3 py-2 text-[14px] font-semibold",
        ok
          ? "border-[#A8DFB4] bg-[#E4F2E8] text-[#0B7B3E]"
          : "border-[#F4C4C7] bg-[#FCE4E5] text-[#A8323F]",
      )}
      title={ok ? "" : missing.join(", ")}
    >
      {ok ? (
        <CheckCircle2 className="size-4" aria-hidden />
      ) : (
        <AlertTriangle className="size-4" aria-hidden />
      )}
      {label}
    </div>
  );
}

/* ════ Certifications ════ */

export function CertificationsCard({ a }: { a: CertificationsAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <MiniBar label="Relevance" value={a.relevance_score} max={1} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Pill
          color={
            a.signals.currency_status === "current"
              ? "success"
              : a.signals.currency_status === "expired"
                ? "danger"
                : "warning"
          }
        >
          Status: {a.signals.currency_status ?? "?"}
        </Pill>
        <TrafficLight label="Credibility" level={a.signals.credibility_level} />
      </div>
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((c, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
            >
              <div className="text-[16px] font-semibold text-[#2D3B45]">
                {fieldStr(c.name) ?? "Cert"}
              </div>
              <div className="text-[13px] text-[#6B7280]">
                {fieldStr(c.issuer) ?? "—"}
                {fieldStr(c.issue_date)
                  ? ` · issued ${fieldStr(c.issue_date)}`
                  : ""}
                {fieldStr(c.expiry_date)
                  ? ` · expires ${fieldStr(c.expiry_date)}`
                  : ""}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {a.coverage.missing_dates.length > 0 ? (
        <ListBlock
          title="Missing dates"
          items={a.coverage.missing_dates}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_issuer.length > 0 ? (
        <ListBlock
          title="Missing issuer"
          items={a.coverage.missing_issuer}
          tone="danger"
        />
      ) : null}
    </>
  );
}

/* ════ Achievements ════ */

export function AchievementsCard({ a }: { a: AchievementsAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4">
          <RingDonut
            valuePct={
              a.metrics.quantified_ratio === null
                ? 0
                : a.metrics.quantified_ratio * 100
            }
            color={toneHex(
              categoryFromScore(
                a.metrics.quantified_ratio === null
                  ? null
                  : Math.round(a.metrics.quantified_ratio * 100),
              ),
            )}
            size={96}
            stroke={12}
            label={
              a.metrics.quantified_ratio === null
                ? "—"
                : `${Math.round(a.metrics.quantified_ratio * 100)}%`
            }
          />
          <div className="text-[14px] uppercase tracking-[0.08em] text-[#6B7280]">
            quantified
          </div>
        </div>
        <div className="space-y-2">
          <TrafficLight label="Leadership" level={a.leadership_signal} />
          <TrafficLight label="Community" level={a.community_impact} />
          <TrafficLight label="Credibility" level={a.credibility_signal} />
        </div>
      </div>
      {items.length > 0 ? (
        <ol className="space-y-2">
          {items.map((ach, i) => (
            <li
              key={i}
              className="flex items-start gap-3 rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0B7B3E] text-[13px] font-bold tabular-nums text-white">
                {i + 1}
              </span>
              <div>
                <div className="text-[16px] font-semibold text-[#2D3B45]">
                  {fieldStr(ach.title) ?? "Achievement"}
                </div>
                <div className="text-[13px] text-[#6B7280]">
                  {fieldStr(ach.issuer) ?? ""}
                  {fieldStr(ach.date) ? ` · ${fieldStr(ach.date)}` : ""}
                </div>
                {fieldStr(ach.description) ? (
                  <p className="mt-1 text-[14px] leading-relaxed text-[#6B7280]">
                    {fieldStr(ach.description)}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

/* ════ Languages ════ */

export function LanguagesCard({ a }: { a: LanguagesAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <MiniBar label="Relevance" value={a.relevance_score} max={1} />
      <TrafficLight label="Clarity" level={a.proficiency_clarity} />
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((lang, i) => {
            const name = fieldStr(lang.language);
            const prof = fieldStr(lang.proficiency);
            return (
              <li
                key={i}
                className="flex items-center justify-between rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
              >
                <span className="text-[16px] font-semibold text-[#2D3B45]">
                  {name ?? "—"}
                </span>
                <Pill color="primary">{prof ?? "—"}</Pill>
              </li>
            );
          })}
        </ul>
      ) : null}
      {a.redundancy_flags.length > 0 ? (
        <ListBlock
          title="Redundancies"
          items={a.redundancy_flags}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_proficiency.length > 0 ? (
        <ListBlock
          title="Missing proficiency"
          items={a.coverage.missing_proficiency}
          tone="danger"
        />
      ) : null}
    </>
  );
}

/* ════ Publications ════ */

export function PublicationsCard({ a }: { a: PublicationsAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <MiniBar label="Relevance" value={a.relevance_score} max={1} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TrafficLight label="Credibility" level={a.credibility_signal} />
        <TrafficLight label="Author clarity" level={a.author_role_clarity} />
      </div>
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((pub, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
            >
              <div className="text-[16px] font-semibold text-[#2D3B45]">
                {fieldStr(pub.title) ?? "Publication"}
              </div>
              <div className="text-[13px] text-[#6B7280]">
                {fieldStr(pub.publication) ?? "—"}
                {fieldStr(pub.date) ? ` · ${fieldStr(pub.date)}` : ""}
              </div>
              {fieldStr(pub.doi) ? (
                <div className="text-[12px] text-[#9AA3AD]">
                  DOI: {fieldStr(pub.doi)}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {a.coverage.missing_venue.length > 0 ? (
        <ListBlock
          title="Missing venue"
          items={a.coverage.missing_venue}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_date.length > 0 ? (
        <ListBlock
          title="Missing date"
          items={a.coverage.missing_date}
          tone="danger"
        />
      ) : null}
      {a.coverage.missing_url_or_doi.length > 0 ? (
        <ListBlock
          title="Missing URL/DOI"
          items={a.coverage.missing_url_or_doi}
          tone="danger"
        />
      ) : null}
    </>
  );
}

/* ════ Volunteer ════ */

export function VolunteerCard({ a }: { a: VolunteerAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <MiniBar label="Relevance" value={a.relevance_score} max={1} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TrafficLight label="Impact" level={a.impact_signal} />
        <TrafficLight label="Leadership" level={a.leadership_signal} />
      </div>
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((v, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
            >
              <div className="text-[16px] font-semibold text-[#2D3B45]">
                {fieldStr(v.role) ?? "Volunteer"}{" "}
                <span className="text-[#6B7280]">
                  @ {fieldStr(v.organization) ?? "—"}
                </span>
              </div>
              <div className="text-[13px] text-[#6B7280]">
                {[fieldStr(v.start_date), fieldStr(v.end_date)]
                  .filter(Boolean)
                  .join(" — ") || ""}
              </div>
              {v.description.length > 0 ? (
                <ul className="mt-1 space-y-0.5">
                  {v.description.map((d, di) => (
                    <li
                      key={di}
                      className="text-[14px] leading-relaxed text-[#6B7280]"
                    >
                      · {fieldStr(d)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {a.chronology.missing_dates.length > 0 ? (
        <ListBlock
          title="Missing dates"
          items={a.chronology.missing_dates}
          tone="danger"
        />
      ) : null}
      {a.chronology.date_inconsistencies.length > 0 ? (
        <ListBlock
          title="Date issues"
          items={a.chronology.date_inconsistencies}
          tone="danger"
        />
      ) : null}
    </>
  );
}

/* ════ References ════ */

export function ReferencesCard({ a }: { a: ReferencesAnalysis }) {
  const items = a.items ?? [];
  return (
    <>
      <MiniBar label="Completeness" value={a.completeness_score} max={1} />
      <Pill
        color={
          a.consent_risk === "low"
            ? "success"
            : a.consent_risk === "high"
              ? "danger"
              : a.consent_risk === "medium"
                ? "warning"
                : "primary"
        }
      >
        Consent risk: {a.consent_risk ?? "?"}
      </Pill>
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((r, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4"
            >
              <div className="text-[16px] font-semibold text-[#2D3B45]">
                {fieldStr(r.name) ?? "Reference"}
              </div>
              <div className="text-[13px] text-[#6B7280]">
                {fieldStr(r.title) ?? ""}
                {fieldStr(r.company) ? ` @ ${fieldStr(r.company)}` : ""}
              </div>
              <div className="text-[12px] text-[#9AA3AD]">
                {fieldStr(r.relationship) ?? ""}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {a.formatting_issues.length > 0 ? (
        <ListBlock
          title="Format issues"
          items={a.formatting_issues}
          tone="danger"
        />
      ) : null}
    </>
  );
}

/* ════ Generic fallback ════ */

export function GenericSectionCard({
  recs,
  flags,
}: {
  recs: RecommendationItem[];
  flags: string[];
}) {
  return (
    <>
      {recs.length > 0 ? (
        <ul className="space-y-2">
          {recs.map((r, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-4 text-[14px] leading-relaxed text-[#2D3B45]"
            >
              <span className="font-semibold">{r.title}</span> — {r.action}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] italic text-[#9AA3AD]">No analysis emitted.</p>
      )}
      {flags.length > 0 ? (
        <ListBlock title="ATS flags" items={flags} tone="danger" />
      ) : null}
    </>
  );
}

"use client";

/**
 * CV X-ray — renders the extracted `cv_data` using the scout-report design
 * system. Replaces the legacy CVResultsWorkbench/CVDataViewer chain.
 */

import {
  Mail,
  Phone,
  MapPin,
  Calendar,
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
  Github,
  Linkedin,
  Globe,
  Sparkles,
} from "lucide-react";
import { Pill } from "@instructure/ui";

import type { CVData } from "@/types/cv";

import { FieldLabel, Panel, TagChip } from "./atoms";

/* ─── Block wrapper ─── */

function XRayBlock({
  title,
  Icon,
  count,
  children,
}: {
  title: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-[#F8F9FA] p-5">
      <header className="mb-3 flex items-center gap-2">
        <Icon className="size-5 text-[#2D3B45]" aria-hidden />
        <h3 className="text-[18px] font-semibold text-[#2D3B45]">{title}</h3>
        {typeof count === "number" ? (
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[13px] font-semibold tabular-nums text-[#6B7280]">
            {count}
          </span>
        ) : null}
      </header>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/* ─── Sub-blocks ─── */

function XRayContact({ contact }: { contact: CVData["contact_information"] }) {
  if (!contact) {
    return (
      <XRayBlock title="Contact" Icon={Mail}>
        <p className="text-[14px] italic text-[#9AA3AD]">No contact data.</p>
      </XRayBlock>
    );
  }
  const lines: Array<{
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    value: string | null;
  }> = [
    { icon: UsersIcon, value: contact.full_name },
    { icon: Mail, value: contact.email },
    { icon: Phone, value: contact.phone },
    {
      icon: MapPin,
      value:
        [
          contact.address,
          contact.city,
          contact.state,
          contact.country,
          contact.postal_code,
        ]
          .filter(Boolean)
          .join(", ") || null,
    },
    { icon: Linkedin, value: contact.linkedin_url },
    { icon: Github, value: contact.github_url },
    { icon: Globe, value: contact.portfolio_url },
  ];
  return (
    <XRayBlock title="Contact" Icon={Mail}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {lines.map((l, i) =>
          l.value ? (
            <div
              key={i}
              className="flex items-center gap-3 rounded-md border border-[#E8EAEC] bg-white px-3 py-2.5"
            >
              <l.icon className="size-4 text-[#6B7280]" aria-hidden />
              <span className="text-[14px] text-[#2D3B45]">{l.value}</span>
            </div>
          ) : null,
        )}
      </div>
      {contact.other_urls.length > 0 ? (
        <div>
          <FieldLabel>Other URLs</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {contact.other_urls.map((u, i) => (
              <TagChip key={i}>{u}</TagChip>
            ))}
          </div>
        </div>
      ) : null}
    </XRayBlock>
  );
}

function XRaySummary({ summary }: { summary: CVData["professional_summary"] }) {
  if (
    !summary ||
    (!summary.summary_text && summary.key_highlights.length === 0)
  ) {
    return (
      <XRayBlock title="Summary" Icon={Activity}>
        <p className="text-[14px] italic text-[#9AA3AD]">No summary.</p>
      </XRayBlock>
    );
  }
  return (
    <XRayBlock title="Summary" Icon={Activity}>
      {summary.summary_text ? (
        <blockquote className="border-l-[3px] border-[#9CC5E6] bg-white p-4 text-[15px] italic leading-relaxed text-[#2D3B45]">
          “{summary.summary_text}”
        </blockquote>
      ) : null}
      {summary.key_highlights.length > 0 ? (
        <div>
          <FieldLabel>Highlights</FieldLabel>
          <ul className="mt-2 space-y-1.5">
            {summary.key_highlights.map((h, i) => (
              <li key={i} className="text-[14px] leading-relaxed text-[#2D3B45]">
                · {h}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </XRayBlock>
  );
}

function XRayExperience({
  items,
}: {
  items: NonNullable<CVData["work_experience"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Work experience" Icon={Briefcase} count={items.length}>
      <ol className="relative space-y-5 border-l-[3px] border-[#E8EAEC] pl-5">
        {items.map((job, i) => (
          <li key={i} className="relative">
            <span
              className="absolute -left-[9px] top-1.5 size-3 rounded-full bg-[#0056D2] ring-[3px] ring-white"
              aria-hidden
            />
            <div className="text-[16px] font-semibold text-[#2D3B45]">
              {job.title ?? "(role)"}
            </div>
            <div className="text-[14px] text-[#6B7280]">{job.company ?? "—"}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
              <Calendar className="size-3.5" aria-hidden />
              {job.duration ??
                [job.start_date, job.end_date].filter(Boolean).join(" — ") ??
                "—"}
              {job.employment_type ? (
                <TagChip>{job.employment_type}</TagChip>
              ) : null}
              {job.location ? <TagChip>{job.location}</TagChip> : null}
            </div>
            {job.technologies.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {job.technologies.map((t, ti) => (
                  <TagChip key={ti}>{t}</TagChip>
                ))}
              </div>
            ) : null}
            {job.responsibilities.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {job.responsibilities.map((r, ri) => (
                  <li
                    key={ri}
                    className="text-[14px] leading-relaxed text-[#2D3B45]"
                  >
                    · {r}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </XRayBlock>
  );
}

function XRayEducation({
  items,
}: {
  items: NonNullable<CVData["education"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Education" Icon={GraduationCap} count={items.length}>
      <ul className="space-y-3">
        {items.map((ed, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-4"
          >
            <div className="text-[16px] font-semibold text-[#2D3B45]">
              {ed.degree ?? "Degree"}
              {ed.field_of_study ? ` · ${ed.field_of_study}` : ""}
            </div>
            <div className="text-[14px] text-[#6B7280]">
              {ed.institution ?? "—"}
              {ed.location ? ` · ${ed.location}` : ""}
            </div>
            <div className="text-[13px] text-[#9AA3AD]">
              {[ed.start_date, ed.end_date].filter(Boolean).join(" — ")}
              {ed.gpa ? ` · GPA ${ed.gpa}` : ""}
            </div>
            {ed.honors.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ed.honors.map((h, hi) => (
                  <TagChip key={hi}>{h}</TagChip>
                ))}
              </div>
            ) : null}
            {ed.relevant_coursework.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ed.relevant_coursework.map((c, ci) => (
                  <TagChip key={ci}>{c}</TagChip>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRaySkills({
  technical,
  soft,
}: {
  technical: CVData["technical_skills"];
  soft: CVData["soft_skills"];
}) {
  if (!technical && !soft) return null;
  const techGroups: Array<{ label: string; items: string[] }> = technical
    ? [
        { label: "Languages", items: technical.programming_languages },
        { label: "Frameworks", items: technical.frameworks },
        { label: "Databases", items: technical.databases },
        { label: "Tools", items: technical.tools },
        { label: "Cloud", items: technical.cloud_platforms },
        { label: "OS", items: technical.operating_systems },
        { label: "Other", items: technical.other_technical },
      ].filter((g) => g.items.length > 0)
    : [];
  const softGroups: Array<{ label: string; items: string[] }> = soft
    ? [
        { label: "Leadership", items: soft.leadership },
        { label: "Communication", items: soft.communication },
        { label: "Problem-solving", items: soft.problem_solving },
        { label: "Teamwork", items: soft.teamwork },
        { label: "Other", items: soft.other_soft_skills },
      ].filter((g) => g.items.length > 0)
    : [];
  if (techGroups.length === 0 && softGroups.length === 0) return null;
  return (
    <XRayBlock title="Skills" Icon={Hammer}>
      {techGroups.length > 0 ? (
        <div className="space-y-3">
          {techGroups.map((g) => (
            <div key={g.label}>
              <FieldLabel>Technical · {g.label}</FieldLabel>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {g.items.map((s, i) => (
                  <TagChip key={i}>{s}</TagChip>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {softGroups.length > 0 ? (
        <div className="space-y-3">
          {softGroups.map((g) => (
            <div key={g.label}>
              <FieldLabel>Soft · {g.label}</FieldLabel>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {g.items.map((s, i) => (
                  <TagChip key={i}>{s}</TagChip>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </XRayBlock>
  );
}

function XRayProjects({
  items,
}: {
  items: NonNullable<CVData["projects"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Projects" Icon={FolderGit2} count={items.length}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((p, i) => (
          <article
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-4"
          >
            <div className="text-[16px] font-semibold text-[#2D3B45]">
              {p.name ?? "Project"}
            </div>
            {p.role ? (
              <div className="text-[13px] text-[#6B7280]">{p.role}</div>
            ) : null}
            {p.start_date || p.end_date ? (
              <div className="text-[13px] text-[#9AA3AD]">
                {[p.start_date, p.end_date].filter(Boolean).join(" — ")}
                {p.team_size ? ` · team of ${p.team_size}` : ""}
              </div>
            ) : null}
            {p.url ? (
              <div className="mt-1 break-all text-[13px] text-[#0056D2]">
                {p.url}
              </div>
            ) : null}
            {p.technologies.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.technologies.map((t, ti) => (
                  <TagChip key={ti}>{t}</TagChip>
                ))}
              </div>
            ) : null}
            {p.features.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {p.features.map((f, fi) => (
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
        ))}
      </div>
    </XRayBlock>
  );
}

function XRayCertifications({
  items,
}: {
  items: NonNullable<CVData["certifications"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Certifications" Icon={Award} count={items.length}>
      <ul className="space-y-2">
        {items.map((c, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="text-[15px] font-semibold text-[#2D3B45]">
              {c.name ?? "Cert"}
            </div>
            <div className="text-[13px] text-[#6B7280]">
              {c.issuer ?? "—"}
              {c.issue_date ? ` · issued ${c.issue_date}` : ""}
              {c.expiry_date ? ` · expires ${c.expiry_date}` : ""}
            </div>
            {c.credential_id ? (
              <div className="text-[12px] text-[#9AA3AD]">
                ID {c.credential_id}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRayAchievements({
  items,
}: {
  items: NonNullable<CVData["achievements"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Achievements" Icon={Trophy} count={items.length}>
      <ol className="space-y-2">
        {items.map((ach, i) => (
          <li
            key={i}
            className="flex items-start gap-3 rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0B7B3E] text-[13px] font-bold tabular-nums text-white">
              {i + 1}
            </span>
            <div>
              <div className="text-[15px] font-semibold text-[#2D3B45]">
                {ach.title ?? "Achievement"}
              </div>
              <div className="text-[13px] text-[#6B7280]">
                {ach.issuer ?? ""}
                {ach.date ? ` · ${ach.date}` : ""}
              </div>
              {ach.description ? (
                <p className="mt-0.5 text-[13px] leading-relaxed text-[#6B7280]">
                  {ach.description}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </XRayBlock>
  );
}

function XRayLanguages({
  items,
}: {
  items: NonNullable<CVData["languages"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Languages" Icon={Globe2} count={items.length}>
      <ul className="space-y-2">
        {items.map((l, i) => (
          <li
            key={i}
            className="flex items-center justify-between rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <span className="text-[15px] font-semibold text-[#2D3B45]">
              {l.language ?? "—"}
            </span>
            <div className="flex items-center gap-2">
              <Pill color="primary">{l.proficiency ?? "?"}</Pill>
              {l.certification ? <TagChip>{l.certification}</TagChip> : null}
            </div>
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRayPublications({
  items,
}: {
  items: NonNullable<CVData["publications"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Publications" Icon={BookOpen} count={items.length}>
      <ul className="space-y-2">
        {items.map((p, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="text-[15px] font-semibold text-[#2D3B45]">
              {p.title ?? "Publication"}
            </div>
            <div className="text-[13px] text-[#6B7280]">
              {p.publication ?? "—"}
              {p.date ? ` · ${p.date}` : ""}
            </div>
            {p.authors.length > 0 ? (
              <div className="text-[12px] text-[#9AA3AD]">
                Authors: {p.authors.join(", ")}
              </div>
            ) : null}
            {p.doi ? (
              <div className="text-[12px] text-[#9AA3AD]">DOI: {p.doi}</div>
            ) : null}
            {p.url ? (
              <div className="break-all text-[12px] text-[#0056D2]">{p.url}</div>
            ) : null}
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRayVolunteer({
  items,
}: {
  items: NonNullable<CVData["volunteer_experience"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Volunteer" Icon={Heart} count={items.length}>
      <ul className="space-y-2">
        {items.map((v, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="text-[15px] font-semibold text-[#2D3B45]">
              {v.role ?? "Volunteer"}
              <span className="text-[#6B7280]"> @ {v.organization ?? "—"}</span>
            </div>
            <div className="text-[13px] text-[#6B7280]">
              {[v.start_date, v.end_date].filter(Boolean).join(" — ")}
              {v.location ? ` · ${v.location}` : ""}
            </div>
            {v.description.length > 0 ? (
              <ul className="mt-1 space-y-0.5">
                {v.description.map((d, di) => (
                  <li
                    key={di}
                    className="text-[13px] leading-relaxed text-[#6B7280]"
                  >
                    · {d}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRayReferences({
  items,
}: {
  items: NonNullable<CVData["references"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="References" Icon={UsersIcon} count={items.length}>
      <ul className="space-y-2">
        {items.map((r, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="text-[15px] font-semibold text-[#2D3B45]">
              {r.name ?? "—"}
            </div>
            <div className="text-[13px] text-[#6B7280]">
              {r.title ?? ""}
              {r.company ? ` @ ${r.company}` : ""}
            </div>
            <div className="text-[12px] text-[#9AA3AD]">
              {r.relationship ?? ""}
            </div>
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

function XRayAdditional({
  items,
}: {
  items: NonNullable<CVData["additional_sections"]>;
}) {
  if (items.length === 0) return null;
  return (
    <XRayBlock title="Other sections" Icon={Sparkles} count={items.length}>
      <ul className="space-y-2">
        {items.map((s, i) => (
          <li
            key={i}
            className="rounded-md border border-[#E8EAEC] bg-white p-3"
          >
            <div className="text-[15px] font-semibold text-[#2D3B45]">
              {s.section_name ?? "Section"}
            </div>
            {s.content ? (
              <p className="mt-0.5 text-[13px] leading-relaxed text-[#6B7280]">
                {s.content}
              </p>
            ) : null}
            {s.structured_items.length > 0 ? (
              <ul className="mt-1.5 space-y-0.5">
                {s.structured_items.map((it, ii) => (
                  <li key={ii} className="text-[13px] text-[#6B7280]">
                    ·{" "}
                    <span className="font-semibold text-[#2D3B45]">
                      {it.name}
                    </span>{" "}
                    {it.summary ? `— ${it.summary}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </XRayBlock>
  );
}

/* ─── Public ─── */

export function CVXRay({ cv }: { cv: CVData | undefined }) {
  if (!cv) {
    return (
      <Panel title="CV X-ray" subtitle="Extracted text & fields">
        <p className="text-[15px] text-[#6B7280]">
          No extracted data yet — try re-running analysis.
        </p>
      </Panel>
    );
  }
  return (
    <Panel
      title="CV X-ray"
      subtitle="Every field we extracted from your file. Source of truth for the analysis above."
    >
      <div className="space-y-6">
        <XRayContact contact={cv.contact_information} />
        <XRaySummary summary={cv.professional_summary} />
        <XRayExperience items={cv.work_experience ?? []} />
        <XRayEducation items={cv.education ?? []} />
        <XRaySkills technical={cv.technical_skills} soft={cv.soft_skills} />
        <XRayProjects items={cv.projects ?? []} />
        <XRayCertifications items={cv.certifications ?? []} />
        <XRayAchievements items={cv.achievements ?? []} />
        <XRayLanguages items={cv.languages ?? []} />
        <XRayPublications items={cv.publications ?? []} />
        <XRayVolunteer items={cv.volunteer_experience ?? []} />
        <XRayReferences items={cv.references ?? []} />
        <XRayAdditional items={cv.additional_sections ?? []} />
      </div>
    </Panel>
  );
}

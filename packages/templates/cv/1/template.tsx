import type { NormalizedCvDocument } from "@thorneai/types/cv";

interface CVTemplateProps {
  doc: NormalizedCvDocument;
}

function hasText(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function formatDateRange(start?: string | null, end?: string | null) {
  const startText = start?.trim();
  const endText = end?.trim();
  if (startText && endText) return `${startText} - ${endText}`;
  if (startText) return `${startText} - Present`;
  return endText ?? "";
}

function Section({
  title,
  children,
}: {
  title: string;
  children: any;
}) {
  return (
    <section className="cv-block">
      <h2 className="cv-block__title">{title}</h2>
      <div className="cv-block__body">{children}</div>
    </section>
  );
}

export function TemplateOne({ doc }: CVTemplateProps) {
  return (
    <article className="cv-template cv-template--classic">
      <header className="cv-header">
        <h1 className="cv-name">{doc.contact_information.full_name ?? "Candidate Name"}</h1>
        <p className="cv-meta-line">
          {doc.contact_information.email ?? ""}
          {hasText(doc.contact_information.phone) ? ` | ${doc.contact_information.phone}` : ""}
          {hasText(doc.computed.location_line) ? ` | ${doc.computed.location_line}` : ""}
        </p>
        {doc.computed.contact_links.length ? (
          <p className="cv-meta-line">
            {doc.computed.contact_links.map((link, index) => (
              <span key={`${link.label}-${link.url}`}>
                {index > 0 ? " | " : ""}
                <a href={link.url}>{link.text}</a>
              </span>
            ))}
          </p>
        ) : null}
      </header>

      {(hasText(doc.professional_summary.summary_text) ||
        doc.professional_summary.key_highlights.length > 0) && (
        <Section title="Summary">
          {hasText(doc.professional_summary.summary_text) ? (
            <p>{doc.professional_summary.summary_text}</p>
          ) : null}
          {doc.professional_summary.key_highlights.length ? (
            <ul>
              {doc.professional_summary.key_highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </Section>
      )}

      {doc.work_experience.length ? (
        <Section title="Experience">
          {doc.work_experience.map((entry, index) => (
            <div key={`${entry.company ?? "company"}-${index}`} className="cv-entry">
              <div className="cv-entry__head">
                <p className="cv-entry__title">
                  {entry.title ?? "Role"}{entry.company ? `, ${entry.company}` : ""}
                </p>
                <p className="cv-entry__meta">{formatDateRange(entry.start_date, entry.end_date)}</p>
              </div>
              <p className="cv-entry__subhead">
                {[entry.location, entry.employment_type].filter(hasText).join(" · ")}
              </p>
              {entry.responsibilities.length ? (
                <ul>
                  {entry.responsibilities.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {doc.projects.length ? (
        <Section title="Projects">
          {doc.projects.map((project, index) => (
            <div key={`${project.name ?? "project"}-${index}`} className="cv-entry">
              <div className="cv-entry__head">
                <p className="cv-entry__title">{project.name ?? "Project"}</p>
                <p className="cv-entry__meta">{formatDateRange(project.start_date, project.end_date)}</p>
              </div>
              <p className="cv-entry__subhead">
                {[project.role, project.technologies.join(", ")].filter(hasText).join(" · ")}
              </p>
              {project.url ? (
                <p className="cv-entry__link">
                  <a href={project.url}>{project.url}</a>
                </p>
              ) : null}
              {project.features.length ? (
                <ul>
                  {project.features.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {doc.education.length ? (
        <Section title="Education">
          {doc.education.map((entry, index) => (
            <div key={`${entry.institution ?? "institution"}-${index}`} className="cv-entry">
              <div className="cv-entry__head">
                <p className="cv-entry__title">{entry.institution ?? "Institution"}</p>
                <p className="cv-entry__meta">{formatDateRange(entry.start_date, entry.end_date)}</p>
              </div>
              <p className="cv-entry__subhead">
                {[
                  [entry.degree, entry.field_of_study].filter(hasText).join(", "),
                  entry.location,
                  entry.gpa ? `GPA: ${entry.gpa}` : null,
                ]
                  .filter(hasText)
                  .join(" · ")}
              </p>
              {entry.relevant_coursework.length ? (
                <p className="cv-inline-list">
                  Coursework: {entry.relevant_coursework.join(", ")}
                </p>
              ) : null}
              {entry.honors.length ? (
                <p className="cv-inline-list">Honors: {entry.honors.join(", ")}</p>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {(doc.technical_skills.programming_languages.length > 0 ||
        doc.technical_skills.frameworks.length > 0 ||
        doc.technical_skills.databases.length > 0 ||
        doc.technical_skills.tools.length > 0 ||
        doc.soft_skills.leadership.length > 0 ||
        doc.soft_skills.communication.length > 0 ||
        doc.soft_skills.problem_solving.length > 0 ||
        doc.soft_skills.teamwork.length > 0) && (
        <Section title="Skills">
          {([
            ["Programming", doc.technical_skills.programming_languages],
            ["Frameworks", doc.technical_skills.frameworks],
            ["Databases", doc.technical_skills.databases],
            ["Tools", doc.technical_skills.tools],
            ["Cloud", doc.technical_skills.cloud_platforms],
            ["Other", doc.technical_skills.other_technical],
            ["Leadership", doc.soft_skills.leadership],
            ["Communication", doc.soft_skills.communication],
            ["Problem Solving", doc.soft_skills.problem_solving],
            ["Teamwork", doc.soft_skills.teamwork],
          ] as Array<[string, string[]]>)
            .filter(([, values]) => values.length > 0)
            .map(([label, values]) => (
              <p key={label} className="cv-inline-list">
                <strong>{label}:</strong> {values.join(", ")}
              </p>
            ))}
        </Section>
      )}

      {doc.certifications.length ? (
        <Section title="Certifications">
          <ul>
            {doc.certifications.map((item, index) => (
              <li key={`${item.name ?? "cert"}-${index}`}>
                {[
                  item.name,
                  item.issuer,
                  item.issue_date,
                  item.expiry_date ? `Expires ${item.expiry_date}` : null,
                ]
                  .filter(hasText)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {doc.achievements.length ? (
        <Section title="Achievements">
          <ul>
            {doc.achievements.map((item, index) => (
              <li key={`${item.title ?? "achievement"}-${index}`}>
                {[item.title, item.issuer, item.date, item.description].filter(hasText).join(" · ")}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {doc.publications.length ? (
        <Section title="Publications">
          <ul>
            {doc.publications.map((item, index) => (
              <li key={`${item.title ?? "publication"}-${index}`}>
                {[item.title, item.publication, item.date].filter(hasText).join(" · ")}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {doc.volunteer_experience.length ? (
        <Section title="Volunteer Experience">
          {doc.volunteer_experience.map((item, index) => (
            <div key={`${item.organization ?? "volunteer"}-${index}`} className="cv-entry">
              <div className="cv-entry__head">
                <p className="cv-entry__title">
                  {[item.organization, item.role].filter(hasText).join(", ")}
                </p>
                <p className="cv-entry__meta">{formatDateRange(item.start_date, item.end_date)}</p>
              </div>
              <p className="cv-entry__subhead">{item.location ?? ""}</p>
              {item.description.length ? (
                <ul>
                  {item.description.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {doc.languages.length ? (
        <Section title="Languages">
          <ul>
            {doc.languages.map((item, index) => (
              <li key={`${item.language ?? "language"}-${index}`}>
                {[item.language, item.proficiency, item.certification].filter(hasText).join(" · ")}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {doc.references.length ? (
        <Section title="References">
          <ul>
            {doc.references.map((item, index) => (
              <li key={`${item.name ?? "reference"}-${index}`}>
                {[item.name, item.title, item.company, item.relationship, item.email, item.phone]
                  .filter(hasText)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {doc.additional_sections.length
        ? doc.additional_sections.map((section, index) => (
            <Section
              key={`${section.section_name ?? "additional"}-${index}`}
              title={section.section_name ?? "Additional"}
            >
              {section.content ? <p>{section.content}</p> : null}
              {section.structured_items.length ? (
                <ul>
                  {section.structured_items.map((item, nestedIndex) => (
                    <li key={`${item.name ?? "item"}-${nestedIndex}`}>
                      {[item.name, item.summary].filter(hasText).join(": ")}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Section>
          ))
        : null}
    </article>
  );
}

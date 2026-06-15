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

function AsideGroup({
  title,
  children,
}: {
  title: string;
  children: any;
}) {
  return (
    <section className="cv-aside-group">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function TemplateTwo({ doc }: CVTemplateProps) {
  return (
    <article className="cv-template cv-template--modern">
      <header className="cv-modern-header">
        <div>
          <h1>{doc.contact_information.full_name ?? "Candidate Name"}</h1>
          <p>
            {[doc.contact_information.city, doc.contact_information.state, doc.contact_information.country]
              .filter(hasText)
              .join(", ")}
          </p>
        </div>
        <div className="cv-modern-header__links">
          {doc.contact_information.email ? (
            <a href={`mailto:${doc.contact_information.email}`}>{doc.contact_information.email}</a>
          ) : null}
          {doc.contact_information.phone ? <p>{doc.contact_information.phone}</p> : null}
          {doc.computed.contact_links.map((link) => (
            <a key={`${link.label}-${link.url}`} href={link.url}>
              {link.text}
            </a>
          ))}
        </div>
      </header>

      <div className="cv-modern-layout">
        <aside className="cv-modern-aside">
          {(hasText(doc.professional_summary.summary_text) ||
            doc.professional_summary.key_highlights.length > 0) && (
            <AsideGroup title="Summary">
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
            </AsideGroup>
          )}

          <AsideGroup title="Technical Skills">
            {([
              ["Languages", doc.technical_skills.programming_languages],
              ["Frameworks", doc.technical_skills.frameworks],
              ["Databases", doc.technical_skills.databases],
              ["Tools", doc.technical_skills.tools],
              ["Cloud", doc.technical_skills.cloud_platforms],
              ["Other", doc.technical_skills.other_technical],
            ] as Array<[string, string[]]>)
              .filter(([, values]) => values.length > 0)
              .map(([label, values]) => (
                <p key={label} className="cv-inline-list">
                  <strong>{label}:</strong> {values.join(", ")}
                </p>
              ))}
          </AsideGroup>

          {(doc.soft_skills.leadership.length > 0 ||
            doc.soft_skills.communication.length > 0 ||
            doc.soft_skills.problem_solving.length > 0 ||
            doc.soft_skills.teamwork.length > 0) && (
            <AsideGroup title="Core Strengths">
              {[
                ...doc.soft_skills.leadership,
                ...doc.soft_skills.communication,
                ...doc.soft_skills.problem_solving,
                ...doc.soft_skills.teamwork,
                ...doc.soft_skills.other_soft_skills,
              ].map((item) => (
                <span key={item} className="cv-pill">
                  {item}
                </span>
              ))}
            </AsideGroup>
          )}

          {doc.languages.length ? (
            <AsideGroup title="Languages">
              <ul>
                {doc.languages.map((item, index) => (
                  <li key={`${item.language ?? "language"}-${index}`}>
                    {[item.language, item.proficiency].filter(hasText).join(" · ")}
                  </li>
                ))}
              </ul>
            </AsideGroup>
          ) : null}

          {doc.certifications.length ? (
            <AsideGroup title="Certifications">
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
            </AsideGroup>
          ) : null}
        </aside>

        <main className="cv-modern-main">
          {doc.work_experience.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Experience</h2>
              <div className="cv-block__body">
                {doc.work_experience.map((entry, index) => (
                  <article key={`${entry.company ?? "company"}-${index}`} className="cv-entry">
                    <div className="cv-entry__head">
                      <h3 className="cv-entry__title">
                        {entry.title ?? "Role"}{entry.company ? `, ${entry.company}` : ""}
                      </h3>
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
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {doc.projects.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Projects</h2>
              <div className="cv-block__body">
                {doc.projects.map((project, index) => (
                  <article key={`${project.name ?? "project"}-${index}`} className="cv-entry">
                    <div className="cv-entry__head">
                      <h3 className="cv-entry__title">{project.name ?? "Project"}</h3>
                      <p className="cv-entry__meta">{formatDateRange(project.start_date, project.end_date)}</p>
                    </div>
                    <p className="cv-entry__subhead">
                      {[project.role, project.technologies.join(", ")]
                        .filter(hasText)
                        .join(" · ")}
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
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {doc.education.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Education</h2>
              <div className="cv-block__body">
                {doc.education.map((entry, index) => (
                  <article key={`${entry.institution ?? "school"}-${index}`} className="cv-entry">
                    <div className="cv-entry__head">
                      <h3 className="cv-entry__title">{entry.institution ?? "Institution"}</h3>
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
                      <p className="cv-inline-list">
                        Honors: {entry.honors.join(", ")}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {doc.publications.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Publications</h2>
              <div className="cv-block__body">
                <ul>
                  {doc.publications.map((item, index) => (
                    <li key={`${item.title ?? "publication"}-${index}`}>
                      {[item.title, item.publication, item.date].filter(hasText).join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {doc.achievements.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Achievements</h2>
              <div className="cv-block__body">
                <ul>
                  {doc.achievements.map((item, index) => (
                    <li key={`${item.title ?? "achievement"}-${index}`}>
                      {[item.title, item.issuer, item.date, item.description].filter(hasText).join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {doc.volunteer_experience.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">Volunteer Experience</h2>
              <div className="cv-block__body">
                {doc.volunteer_experience.map((item, index) => (
                  <article key={`${item.organization ?? "volunteer"}-${index}`} className="cv-entry">
                    <div className="cv-entry__head">
                      <h3 className="cv-entry__title">
                        {[item.organization, item.role].filter(hasText).join(", ")}
                      </h3>
                      <p className="cv-entry__meta">{formatDateRange(item.start_date, item.end_date)}</p>
                    </div>
                    {item.location ? <p className="cv-entry__subhead">{item.location}</p> : null}
                    {item.description.length ? (
                      <ul>
                        {item.description.map((detail) => (
                          <li key={detail}>{detail}</li>
                        ))}
                      </ul>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {doc.references.length ? (
            <section className="cv-block">
              <h2 className="cv-block__title">References</h2>
              <div className="cv-block__body">
                <ul>
                  {doc.references.map((item, index) => (
                    <li key={`${item.name ?? "reference"}-${index}`}>
                      {[item.name, item.title, item.company, item.relationship, item.email, item.phone]
                        .filter(hasText)
                        .join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {doc.additional_sections.length
            ? doc.additional_sections.map((section, index) => (
                <section
                  key={`${section.section_name ?? "additional"}-${index}`}
                  className="cv-block"
                >
                  <h2 className="cv-block__title">
                    {section.section_name ?? "Additional"}
                  </h2>
                  <div className="cv-block__body">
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
                  </div>
                </section>
              ))
            : null}
        </main>
      </div>
    </article>
  );
}

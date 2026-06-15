"use client";

import {
  Award,
  BookOpen,
  BriefcaseBusiness,
  FileText,
  Folder,
  Globe,
  GraduationCap,
  Heart,
  Plus,
  Trophy,
  Trash2,
  Users,
} from "lucide-react";
import type { NormalizedCvDocument } from "@thorneai/types/cv";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { BuilderSectionId } from "./CVBuilderSectionNav";

interface CVBuilderFormProps {
  doc: NormalizedCvDocument;
  activeSection: BuilderSectionId;
  onDocChange: (
    updater: (current: NormalizedCvDocument) => NormalizedCvDocument,
  ) => void;
}

type ContactFieldKey = keyof NormalizedCvDocument["contact_information"];
type ExperienceFieldKey = keyof NormalizedCvDocument["work_experience"][number];
type EducationFieldKey = keyof NormalizedCvDocument["education"][number];
type ProjectFieldKey = keyof NormalizedCvDocument["projects"][number];

interface StringListInputProps {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  addLabel?: string;
  placeholder?: string;
  requiredForCompletion?: boolean;
  requiredNote?: string;
}

function fromLineList(value: string) {
  return value
    .replace(/\r?\n+/g, ",")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toLineList(values: string[]) {
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .join(", ");
}

function estimateRows(value: string, minRows = 1, maxRows = 20) {
  const lines = value.split("\n");
  const estimated = lines.reduce((sum, line) => {
    const wrapped = Math.max(1, Math.ceil(line.length / 90));
    return sum + wrapped;
  }, 0);
  return Math.max(minRows, Math.min(maxRows, estimated));
}

function BuilderFieldLabel({
  label,
  requiredForCompletion = false,
  requiredNote,
}: {
  label: string;
  requiredForCompletion?: boolean;
  requiredNote?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label>{label}</Label>
      {requiredForCompletion ? (
        <span className="inline-flex rounded-full py-0.5 text-[15px] font-semibold text-amber-800">
          *
        </span>
      ) : null}
      {requiredNote ? (
        <span className="text-xs text-slate-500">{requiredNote}</span>
      ) : null}
    </div>
  );
}

function RichTextField({
  value,
  onChange,
  placeholder,
  minRows = 1,
  multiline = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minRows?: number;
  multiline?: boolean;
}) {
  if (multiline) {
    return (
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={estimateRows(value, minRows, 24)}
        className="min-h-11 w-full resize-y border-slate-300 leading-6"
        placeholder={placeholder}
      />
    );
  }
  return (
    <Input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full border-slate-300"
      placeholder={placeholder}
    />
  );
}

function StringListInput({
  label,
  values,
  onChange,
  addLabel = "Add line",
  placeholder = "Enter value",
  requiredForCompletion = false,
  requiredNote,
}: StringListInputProps) {
  const rows = values.length > 0 ? values : [""];

  const updateRow = (index: number, value: string) => {
    if (values.length === 0) {
      onChange([value]);
      return;
    }
    const next = [...values];
    next[index] = value;
    onChange(next);
  };

  const removeRow = (index: number) => {
    if (values.length === 0) {
      onChange([]);
      return;
    }
    onChange(values.filter((_, row) => row !== index));
  };

  return (
    <div className="space-y-1.5">
      <BuilderFieldLabel
        label={label}
        requiredForCompletion={requiredForCompletion}
        requiredNote={requiredNote}
      />
      <div className="space-y-2">
        {rows.map((value, index) => (
          <div
            key={`${label}-${index}`}
            className="flex w-full items-start gap-2"
          >
            <Textarea
              value={value}
              onChange={(event) => updateRow(index, event.target.value)}
              rows={estimateRows(value, 1, 20)}
              className="min-h-11 w-full flex-1 resize-y border-slate-300 leading-6"
              placeholder={placeholder}
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-11 w-11 shrink-0 border-slate-300 text-slate-600"
              onClick={() => removeRow(index)}
              title="Remove line"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        className="border-slate-300"
        onClick={() => onChange([...values, ""])}
      >
        <Plus className="mr-2 h-4 w-4" />
        {addLabel}
      </Button>
    </div>
  );
}

export function CVBuilderForm({
  doc,
  activeSection,
  onDocChange,
}: CVBuilderFormProps) {
  const updateContact = (
    key: keyof NormalizedCvDocument["contact_information"],
    value: string,
  ) => {
    onDocChange((current) => ({
      ...current,
      contact_information: {
        ...current.contact_information,
        [key]: value.trim() ? value : null,
      },
    }));
  };

  if (activeSection === "contact") {
    const contactFields: Array<{
      label: string;
      key: ContactFieldKey;
      required: boolean;
    }> = [
      { label: "Full name", key: "full_name", required: true },
      { label: "Email", key: "email", required: true },
      { label: "Phone", key: "phone", required: true },
      { label: "Address", key: "address", required: false },
      { label: "City", key: "city", required: true },
      { label: "State", key: "state", required: true },
      { label: "Country", key: "country", required: true },
      { label: "Postal code", key: "postal_code", required: false },
      { label: "LinkedIn URL", key: "linkedin_url", required: true },
      { label: "GitHub URL", key: "github_url", required: true },
      { label: "Portfolio URL", key: "portfolio_url", required: false },
    ];

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {contactFields.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <BuilderFieldLabel
                label={field.label}
                requiredForCompletion={field.required}
              />
              <RichTextField
                value={
                  (doc.contact_information[field.key] as string | null) ?? ""
                }
                onChange={(value) => updateContact(field.key, value)}
              />
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <BuilderFieldLabel
            label="Other URLs (separate with commas)"
            requiredForCompletion={false}
          />
          <RichTextField
            value={toLineList(doc.contact_information.other_urls)}
            onChange={(value) =>
              onDocChange((current) => ({
                ...current,
                contact_information: {
                  ...current.contact_information,
                  other_urls: fromLineList(value),
                },
              }))
            }
            placeholder="https://example.com, https://portfolio.example.com"
          />
        </div>
      </div>
    );
  }

  if (activeSection === "summary") {
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <BuilderFieldLabel label="Summary text" requiredForCompletion />
          <RichTextField
            value={doc.professional_summary.summary_text ?? ""}
            onChange={(value) =>
              onDocChange((current) => ({
                ...current,
                professional_summary: {
                  ...current.professional_summary,
                  summary_text: value.trim() ? value : null,
                },
              }))
            }
            multiline
            minRows={5}
          />
        </div>

        <StringListInput
          label="Key highlights (one bullet per line)"
          values={doc.professional_summary.key_highlights}
          onChange={(values) =>
            onDocChange((current) => ({
              ...current,
              professional_summary: {
                ...current.professional_summary,
                key_highlights: values,
              },
            }))
          }
          addLabel="Add highlight"
          placeholder="Impact-focused highlight"
          requiredForCompletion
          requiredNote="At least 2 bullets"
        />
      </div>
    );
  }

  if (activeSection === "experience") {
    const experienceFields: Array<{
      label: string;
      key: ExperienceFieldKey;
      required: boolean;
      requiredNote?: string;
    }> = [
      { label: "Title", key: "title", required: true },
      { label: "Company", key: "company", required: true },
      { label: "Location", key: "location", required: false },
      {
        label: "Start date",
        key: "start_date",
        required: true,
        requiredNote: "(or End date)",
      },
      {
        label: "End date",
        key: "end_date",
        required: true,
        requiredNote: "(or Start date)",
      },
      {
        label: "Employment type",
        key: "employment_type",
        required: false,
      },
    ];

    return (
      <div className="space-y-4">
        {doc.work_experience.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <BriefcaseBusiness className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No work experience added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first entry to get started.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="overflow-x-auto">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[240px]">Role</TableHead>
                      <TableHead className="min-w-[220px]">
                        Company
                      </TableHead>
                      <TableHead className="min-w-[220px]">Dates</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {doc.work_experience.map((entry, index) => (
                      <TableRow
                        key={`${entry.company ?? "company"}-${index}`}
                      >
                        <TableCell>{entry.title ?? "N/A"}</TableCell>
                        <TableCell>{entry.company ?? "N/A"}</TableCell>
                        <TableCell>
                          {[entry.start_date, entry.end_date]
                            .filter(Boolean)
                            .join(" - ") || "N/A"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            {doc.work_experience.map((entry, index) => (
              <Collapsible
                key={`experience-${index}`}
                defaultOpen
                className="rounded-xl border border-slate-200 bg-white"
              >
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-sm font-semibold text-slate-900">
                      {entry.title ?? `Experience ${index + 1}`}
                    </span>
                    <span className="text-xs text-slate-500">
                      {entry.company ?? "Company"}
                    </span>
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-3 border-t border-slate-200 px-4 py-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {experienceFields.map((field) => (
                      <div
                        key={`${field.key}-${index}`}
                        className="space-y-1.5"
                      >
                        <BuilderFieldLabel
                          label={field.label}
                          requiredForCompletion={field.required}
                          requiredNote={field.requiredNote}
                        />
                        <RichTextField
                          value={(entry[field.key] as string | null) ?? ""}
                          onChange={(value) =>
                            onDocChange((current) => {
                              const next = [...current.work_experience];
                              next[index] = {
                                ...next[index],
                                [field.key]: value.trim() ? value : null,
                              };
                              return { ...current, work_experience: next };
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <StringListInput
                    label="Responsibilities (one bullet per line)"
                    values={entry.responsibilities}
                    onChange={(values) =>
                      onDocChange((current) => {
                        const next = [...current.work_experience];
                        next[index] = {
                          ...next[index],
                          responsibilities: values,
                        };
                        return { ...current, work_experience: next };
                      })
                    }
                    addLabel="Add responsibility"
                    placeholder="Describe impact and outcome"
                    requiredForCompletion
                  />

                  <div className="space-y-1.5">
                    <BuilderFieldLabel
                      label="Technologies (separate with commas)"
                      requiredForCompletion
                    />
                    <RichTextField
                      value={toLineList(entry.technologies)}
                      onChange={(value) =>
                        onDocChange((current) => {
                          const next = [...current.work_experience];
                          next[index] = {
                            ...next[index],
                            technologies: fromLineList(value),
                          };
                          return { ...current, work_experience: next };
                        })
                      }
                      multiline
                      minRows={2}
                    />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="border-rose-200 text-rose-600 hover:bg-rose-50"
                    onClick={() =>
                      onDocChange((current) => ({
                        ...current,
                        work_experience: current.work_experience.filter(
                          (_, row) => row !== index,
                        ),
                      }))
                    }
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remove experience
                  </Button>
                </CollapsibleContent>
              </Collapsible>
            ))}
          </>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              work_experience: [
                ...current.work_experience,
                {
                  title: null,
                  company: null,
                  location: null,
                  start_date: null,
                  end_date: null,
                  duration: null,
                  employment_type: null,
                  responsibilities: [],
                  technologies: [],
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add experience
        </Button>
      </div>
    );
  }

  if (activeSection === "education") {
    const educationFields: Array<{
      label: string;
      key: EducationFieldKey;
      required: boolean;
      requiredNote?: string;
    }> = [
      { label: "Institution", key: "institution", required: true },
      { label: "Degree", key: "degree", required: true },
      { label: "Field of study", key: "field_of_study", required: false },
      { label: "Location", key: "location", required: false },
      {
        label: "Start date",
        key: "start_date",
        required: true,
        requiredNote: "(or End date)",
      },
      {
        label: "End date",
        key: "end_date",
        required: true,
        requiredNote: "(or Start date)",
      },
      { label: "GPA", key: "gpa", required: false },
    ];

    return (
      <div className="space-y-4">
        {doc.education.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <GraduationCap className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No education added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first entry to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.education.map((entry, index) => (
              <div
                key={`education-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {educationFields.map((field) => (
                    <div
                      key={`${field.key}-${index}`}
                      className="space-y-1.5"
                    >
                      <BuilderFieldLabel
                        label={field.label}
                        requiredForCompletion={field.required}
                        requiredNote={field.requiredNote}
                      />
                      <RichTextField
                        value={(entry[field.key] as string | null) ?? ""}
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.education];
                            next[index] = {
                              ...next[index],
                              [field.key]: value.trim() ? value : null,
                            };
                            return { ...current, education: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <BuilderFieldLabel
                    label="Honors (separate with commas)"
                    requiredForCompletion
                    requiredNote="At least one of honors/coursework"
                  />
                  <RichTextField
                    value={toLineList(entry.honors)}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.education];
                        next[index] = {
                          ...next[index],
                          honors: fromLineList(value),
                        };
                        return { ...current, education: next };
                      })
                    }
                    placeholder="Dean's List, Merit Scholarship"
                  />
                </div>

                <div className="space-y-1.5">
                  <BuilderFieldLabel
                    label="Relevant coursework (separate with commas)"
                    requiredForCompletion
                    requiredNote="At least one of honors/coursework"
                  />
                  <RichTextField
                    value={toLineList(entry.relevant_coursework)}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.education];
                        next[index] = {
                          ...next[index],
                          relevant_coursework: fromLineList(value),
                        };
                        return { ...current, education: next };
                      })
                    }
                    placeholder="Data Structures, Process Control"
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      education: current.education.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove education
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              education: [
                ...current.education,
                {
                  institution: null,
                  degree: null,
                  field_of_study: null,
                  location: null,
                  start_date: null,
                  end_date: null,
                  gpa: null,
                  honors: [],
                  relevant_coursework: [],
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add education
        </Button>
      </div>
    );
  }

  if (activeSection === "skills") {
    const skillRows: Array<
      [
        string,
        (
          | keyof NormalizedCvDocument["technical_skills"]
          | keyof NormalizedCvDocument["soft_skills"]
        ),
        "technical" | "soft",
        boolean,
      ]
    > = [
      [
        "Programming languages (separate with commas)",
        "programming_languages",
        "technical",
        true,
      ],
      [
        "Frameworks (separate with commas)",
        "frameworks",
        "technical",
        true,
      ],
      ["Databases (separate with commas)", "databases", "technical", true],
      ["Tools (separate with commas)", "tools", "technical", true],
      [
        "Cloud platforms (separate with commas)",
        "cloud_platforms",
        "technical",
        false,
      ],
      [
        "Operating systems (separate with commas)",
        "operating_systems",
        "technical",
        false,
      ],
      [
        "Other technical (separate with commas)",
        "other_technical",
        "technical",
        false,
      ],
      ["Leadership (separate with commas)", "leadership", "soft", false],
      [
        "Communication (separate with commas)",
        "communication",
        "soft",
        true,
      ],
      [
        "Problem solving (separate with commas)",
        "problem_solving",
        "soft",
        false,
      ],
      ["Teamwork (separate with commas)", "teamwork", "soft", true],
      [
        "Other soft skills (separate with commas)",
        "other_soft_skills",
        "soft",
        false,
      ],
    ];

    return (
      <div className="space-y-4">
        <div className="divide-y divide-slate-200">
          {skillRows.map(([label, key, group, required]) => {
            const value =
              group === "technical"
                ? doc.technical_skills[
                    key as keyof typeof doc.technical_skills
                  ]
                : doc.soft_skills[key as keyof typeof doc.soft_skills];

            return (
              <div
                key={key}
                className="space-y-1.5 py-4 first:pt-0 last:pb-0"
              >
                <BuilderFieldLabel
                  label={label}
                  requiredForCompletion={required}
                />
                <RichTextField
                  value={toLineList(value as string[])}
                  onChange={(nextValue) =>
                    onDocChange((current) => {
                      if (group === "technical") {
                        return {
                          ...current,
                          technical_skills: {
                            ...current.technical_skills,
                            [key]: fromLineList(nextValue),
                          },
                        };
                      }
                      return {
                        ...current,
                        soft_skills: {
                          ...current.soft_skills,
                          [key]: fromLineList(nextValue),
                        },
                      };
                    })
                  }
                  multiline
                  minRows={3}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeSection === "projects") {
    const projectFields: Array<{
      label: string;
      key: ProjectFieldKey;
      required: boolean;
    }> = [
      { label: "Project name", key: "name", required: true },
      { label: "Role", key: "role", required: true },
      { label: "URL", key: "url", required: true },
      { label: "Start date", key: "start_date", required: false },
      { label: "End date", key: "end_date", required: false },
      { label: "Team size", key: "team_size", required: false },
    ];

    return (
      <div className="space-y-4">
        {doc.projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Folder className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">No projects added yet.</p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first project to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.projects.map((project, index) => (
              <div
                key={`project-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {projectFields.map((field) => (
                    <div
                      key={`${field.key}-${index}`}
                      className="space-y-1.5"
                    >
                      <BuilderFieldLabel
                        label={field.label}
                        requiredForCompletion={field.required}
                      />
                      <RichTextField
                        value={(project[field.key] as string | null) ?? ""}
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.projects];
                            next[index] = {
                              ...next[index],
                              [field.key]: value.trim() ? value : null,
                            };
                            return { ...current, projects: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <BuilderFieldLabel
                    label="Technologies (separate with commas)"
                    requiredForCompletion
                  />
                  <RichTextField
                    value={toLineList(project.technologies)}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.projects];
                        next[index] = {
                          ...next[index],
                          technologies: fromLineList(value),
                        };
                        return { ...current, projects: next };
                      })
                    }
                    multiline
                    minRows={2}
                  />
                </div>

                <StringListInput
                  label="Features (one bullet per line)"
                  values={project.features}
                  onChange={(values) =>
                    onDocChange((current) => {
                      const next = [...current.projects];
                      next[index] = { ...next[index], features: values };
                      return { ...current, projects: next };
                    })
                  }
                  addLabel="Add feature"
                  placeholder="Delivered measurable outcome"
                  requiredForCompletion
                />

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      projects: current.projects.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove project
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              projects: [
                ...current.projects,
                {
                  name: null,
                  technologies: [],
                  url: null,
                  start_date: null,
                  end_date: null,
                  team_size: null,
                  role: null,
                  features: [],
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add project
        </Button>
      </div>
    );
  }

  if (activeSection === "certifications") {
    return (
      <div className="space-y-4">
        {doc.certifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Award className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No certifications added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first certification to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.certifications.map((certification, index) => (
              <div
                key={`certification-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Certification name", "name"],
                    ["Issuer", "issuer"],
                    ["Issue date", "issue_date"],
                    ["Expiry date", "expiry_date"],
                    ["Credential ID", "credential_id"],
                    ["Verification URL", "verification_url"],
                  ].map(([label, key]) => (
                    <div key={`${key}-${index}`} className="space-y-1.5">
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (certification[
                            key as keyof (typeof doc.certifications)[number]
                          ] as string | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.certifications];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, certifications: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      certifications: current.certifications.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove certification
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              certifications: [
                ...current.certifications,
                {
                  name: null,
                  issuer: null,
                  issue_date: null,
                  expiry_date: null,
                  credential_id: null,
                  verification_url: null,
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add certification
        </Button>
      </div>
    );
  }

  if (activeSection === "languages") {
    return (
      <div className="space-y-4">
        {doc.languages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Globe className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">No languages added yet.</p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first language to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.languages.map((language, index) => (
              <div
                key={`language-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Language", "language"],
                    ["Proficiency", "proficiency"],
                    ["Certification", "certification"],
                  ].map(([label, key]) => (
                    <div key={`${key}-${index}`} className="space-y-1.5">
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (language[key as keyof (typeof doc.languages)[number]] as
                            | string
                            | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.languages];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, languages: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      languages: current.languages.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove language
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              languages: [
                ...current.languages,
                {
                  language: null,
                  proficiency: null,
                  certification: null,
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add language
        </Button>
      </div>
    );
  }

  if (activeSection === "achievements") {
    return (
      <div className="space-y-4">
        {doc.achievements.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Trophy className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No achievements added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first achievement to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.achievements.map((achievement, index) => (
              <div
                key={`achievement-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Title", "title"],
                    ["Issuer", "issuer"],
                    ["Date", "date"],
                    ["Description", "description"],
                  ].map(([label, key]) => (
                    <div
                      key={`${key}-${index}`}
                      className={`space-y-1.5 ${key === "description" ? "md:col-span-2" : ""}`}
                    >
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (achievement[
                            key as keyof (typeof doc.achievements)[number]
                          ] as string | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.achievements];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, achievements: next };
                          })
                        }
                        multiline={key === "description"}
                        minRows={key === "description" ? 3 : 1}
                      />
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      achievements: current.achievements.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove achievement
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              achievements: [
                ...current.achievements,
                {
                  title: null,
                  issuer: null,
                  date: null,
                  description: null,
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add achievement
        </Button>
      </div>
    );
  }

  if (activeSection === "publications") {
    return (
      <div className="space-y-4">
        {doc.publications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <BookOpen className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No publications added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first publication to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.publications.map((publication, index) => (
              <div
                key={`publication-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Title", "title"],
                    ["Publication", "publication"],
                    ["Date", "date"],
                    ["URL", "url"],
                    ["DOI", "doi"],
                  ].map(([label, key]) => (
                    <div key={`${key}-${index}`} className="space-y-1.5">
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (publication[
                            key as keyof (typeof doc.publications)[number]
                          ] as string | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.publications];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, publications: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <BuilderFieldLabel label="Authors (separate with commas)" />
                  <RichTextField
                    value={toLineList(publication.authors)}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.publications];
                        next[index] = {
                          ...next[index],
                          authors: fromLineList(value),
                        };
                        return { ...current, publications: next };
                      })
                    }
                    placeholder="Author A, Author B"
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      publications: current.publications.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove publication
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              publications: [
                ...current.publications,
                {
                  title: null,
                  authors: [],
                  publication: null,
                  date: null,
                  url: null,
                  doi: null,
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add publication
        </Button>
      </div>
    );
  }

  if (activeSection === "volunteer") {
    return (
      <div className="space-y-4">
        {doc.volunteer_experience.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Heart className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No volunteer experience added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first entry to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.volunteer_experience.map((volunteer, index) => (
              <div
                key={`volunteer-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Organization", "organization"],
                    ["Role", "role"],
                    ["Location", "location"],
                    ["Start date", "start_date"],
                    ["End date", "end_date"],
                  ].map(([label, key]) => (
                    <div key={`${key}-${index}`} className="space-y-1.5">
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (volunteer[
                            key as keyof (typeof doc.volunteer_experience)[number]
                          ] as string | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.volunteer_experience];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, volunteer_experience: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <StringListInput
                  label="Description (one bullet per line)"
                  values={volunteer.description}
                  onChange={(values) =>
                    onDocChange((current) => {
                      const next = [...current.volunteer_experience];
                      next[index] = { ...next[index], description: values };
                      return { ...current, volunteer_experience: next };
                    })
                  }
                  addLabel="Add bullet"
                  placeholder="Describe your contribution"
                />

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      volunteer_experience: current.volunteer_experience.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove volunteer entry
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              volunteer_experience: [
                ...current.volunteer_experience,
                {
                  organization: null,
                  role: null,
                  location: null,
                  start_date: null,
                  end_date: null,
                  description: [],
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add volunteer entry
        </Button>
      </div>
    );
  }

  if (activeSection === "references") {
    return (
      <div className="space-y-4">
        {doc.references.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Users className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">No references added yet.</p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first reference to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.references.map((reference, index) => (
              <div
                key={`reference-${index}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ["Name", "name"],
                    ["Title", "title"],
                    ["Company", "company"],
                    ["Email", "email"],
                    ["Phone", "phone"],
                    ["Relationship", "relationship"],
                  ].map(([label, key]) => (
                    <div key={`${key}-${index}`} className="space-y-1.5">
                      <BuilderFieldLabel label={label} />
                      <RichTextField
                        value={
                          (reference[
                            key as keyof (typeof doc.references)[number]
                          ] as string | null) ?? ""
                        }
                        onChange={(value) =>
                          onDocChange((current) => {
                            const next = [...current.references];
                            next[index] = {
                              ...next[index],
                              [key]: value.trim() ? value : null,
                            };
                            return { ...current, references: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      references: current.references.filter(
                        (_, row) => row !== index,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove reference
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              references: [
                ...current.references,
                {
                  name: null,
                  title: null,
                  company: null,
                  email: null,
                  phone: null,
                  relationship: null,
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add reference
        </Button>
      </div>
    );
  }

  if (activeSection === "additional") {
    return (
      <div className="space-y-4">
        {doc.additional_sections.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FileText className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              No additional sections added yet.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Add your first section to get started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {doc.additional_sections.map((section, sectionIndex) => (
              <div
                key={`additional-${sectionIndex}`}
                className="space-y-3 py-4 first:pt-0 last:pb-0"
              >
                <div className="space-y-1.5">
                  <BuilderFieldLabel label="Section name" />
                  <RichTextField
                    value={section.section_name ?? ""}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.additional_sections];
                        next[sectionIndex] = {
                          ...next[sectionIndex],
                          section_name: value.trim() ? value : null,
                        };
                        return { ...current, additional_sections: next };
                      })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <BuilderFieldLabel label="Section content" />
                  <RichTextField
                    value={section.content ?? ""}
                    onChange={(value) =>
                      onDocChange((current) => {
                        const next = [...current.additional_sections];
                        next[sectionIndex] = {
                          ...next[sectionIndex],
                          content: value.trim() ? value : null,
                        };
                        return { ...current, additional_sections: next };
                      })
                    }
                    multiline
                    minRows={4}
                  />
                </div>

                <div className="space-y-2">
                  <BuilderFieldLabel label="Structured items" />
                  <div className="divide-y divide-slate-200">
                    {section.structured_items.map((item, itemIndex) => (
                      <div
                        key={`additional-item-${sectionIndex}-${itemIndex}`}
                        className="flex items-start gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="grid flex-1 grid-cols-1 gap-2">
                          <RichTextField
                            value={item.name ?? ""}
                            onChange={(value) =>
                              onDocChange((current) => {
                                const next = [...current.additional_sections];
                                const items = [
                                  ...next[sectionIndex].structured_items,
                                ];
                                items[itemIndex] = {
                                  ...items[itemIndex],
                                  name: value.trim() ? value : null,
                                };
                                next[sectionIndex] = {
                                  ...next[sectionIndex],
                                  structured_items: items,
                                };
                                return { ...current, additional_sections: next };
                              })
                            }
                            placeholder="Item name"
                          />
                          <RichTextField
                            value={item.summary ?? ""}
                            onChange={(value) =>
                              onDocChange((current) => {
                                const next = [...current.additional_sections];
                                const items = [
                                  ...next[sectionIndex].structured_items,
                                ];
                                items[itemIndex] = {
                                  ...items[itemIndex],
                                  summary: value.trim() ? value : null,
                                };
                                next[sectionIndex] = {
                                  ...next[sectionIndex],
                                  structured_items: items,
                                };
                                return { ...current, additional_sections: next };
                              })
                            }
                            placeholder="Item summary"
                            multiline
                            minRows={2}
                          />
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-11 w-11 shrink-0 border-rose-200 text-rose-600 hover:bg-rose-50"
                          onClick={() =>
                            onDocChange((current) => {
                              const next = [...current.additional_sections];
                              next[sectionIndex] = {
                                ...next[sectionIndex],
                                structured_items: next[
                                  sectionIndex
                                ].structured_items.filter(
                                  (_, row) => row !== itemIndex,
                                ),
                              };
                              return { ...current, additional_sections: next };
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-slate-300"
                    onClick={() =>
                      onDocChange((current) => {
                        const next = [...current.additional_sections];
                        next[sectionIndex] = {
                          ...next[sectionIndex],
                          structured_items: [
                            ...next[sectionIndex].structured_items,
                            {
                              name: null,
                              summary: null,
                            },
                          ],
                        };
                        return { ...current, additional_sections: next };
                      })
                    }
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add structured item
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={() =>
                    onDocChange((current) => ({
                      ...current,
                      additional_sections: current.additional_sections.filter(
                        (_, row) => row !== sectionIndex,
                      ),
                    }))
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove section
                </Button>
              </div>
            ))}
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="border-slate-300"
          onClick={() =>
            onDocChange((current) => ({
              ...current,
              additional_sections: [
                ...current.additional_sections,
                {
                  section_name: null,
                  content: null,
                  structured_items: [],
                },
              ],
            }))
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Add section
        </Button>
      </div>
    );
  }

  return null;
}

/**
 * Dev-only: seed rich sample Plate content into a specific class lesson doc
 * so the student lesson view has something realistic to render.
 *
 * Usage:
 *   pnpm --filter @thorneai/db exec tsx src/seed/seed-dev-lesson.ts
 */

import "dotenv/config";
import { appendPlateUpdate } from "../curriculum/doc-service.js";

const DOC_ID = "cmohy3p5q001g5c2rgjo6ealt"; // "Introduction to Career Development" dev lesson

const plate: unknown[] = [
  {
    type: "h2",
    children: [{ text: "1. Introduction" }],
  },
  {
    type: "curriculum_image",
    url: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=640&q=80",
    alt: [{ text: "Person reviewing a document at a desk" }],
    children: [{ text: "" }],
  },
  {
    type: "p",
    children: [
      { text: "Every time you apply for a job, an internship, a scholarship, or even a competitive program, you will almost certainly need to submit one document before anything else: a resume." },
    ],
  },
  {
    type: "p",
    children: [
      { text: "A resume is not a life story. It is not a list of everything you have ever done. It is a targeted professional document designed to answer one specific question for the reader: " },
      { bold: true, italic: true, text: "“Why should I consider this person for this opportunity?”" },
    ],
  },
  {
    type: "h2",
    children: [{ text: "2. Key Concept: A Resume Is a Marketing Document" }],
  },
  {
    type: "p",
    children: [
      { text: "Think of a resume the way a company thinks about an advertisement. A good ad does not tell you everything about a product — it highlights the most relevant features for a specific audience. A resume works the same way." },
    ],
  },
  {
    type: "activity-step",
    stepNumber: 1,
    duration: 5,
    title: "Think About It",
    widgetType: "multiple-choice",
    children: [
      {
        type: "p",
        children: [{ text: "Which resume is more likely to get an interview for a retail job?" }],
      },
      {
        type: "ul",
        children: [
          {
            type: "li",
            children: [{ type: "lic", children: [{ text: "Resume A" }] }],
          },
          {
            type: "li",
            children: [{ type: "lic", children: [{ text: "Resume B" }] }],
          },
        ],
      },
    ],
  },
  {
    type: "h2",
    children: [{ text: "3. Resume vs. CV — What Is the Difference?" }],
  },
  {
    type: "table",
    children: [
      {
        type: "tr",
        children: [
          { type: "th", children: [{ type: "p", children: [{ text: "Document" }] }] },
          { type: "th", children: [{ type: "p", children: [{ text: "Length" }] }] },
          { type: "th", children: [{ type: "p", children: [{ text: "Purpose" }] }] },
          { type: "th", children: [{ type: "p", children: [{ text: "Common Use" }] }] },
        ],
      },
      {
        type: "tr",
        children: [
          { type: "td", children: [{ type: "p", children: [{ text: "Resume" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "1–2 pages" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "Targeted summary for a specific job" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "Most U.S. job applications" }] }] },
        ],
      },
      {
        type: "tr",
        children: [
          { type: "td", children: [{ type: "p", children: [{ text: "CV (Curriculum Vitae)" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "2+ pages, often much longer" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "Comprehensive record of all academic and professional history" }] }] },
          { type: "td", children: [{ type: "p", children: [{ text: "Academic, research, medical, and international roles" }] }] },
        ],
      },
    ],
  },
  {
    type: "p",
    children: [
      { text: "In most U.S. workplaces — especially entry-level and mid-career positions — employers expect a " },
      { bold: true, text: "resume" },
      { text: ", not a CV. As you advance into academic research, graduate school, or certain professional fields, you may need a CV instead." },
    ],
  },
  {
    type: "h2",
    children: [{ text: "4. How Resumes Are Actually Read" }],
  },
  {
    type: "p",
    children: [
      { text: "Research shows that recruiters spend an average of " },
      { bold: true, text: "6–7 seconds" },
      { text: " on an initial resume scan. That means your resume has less time than it takes to read one sentence of this paragraph to make an impression." },
    ],
  },
  {
    type: "blockquote",
    children: [
      { bold: true, text: "Key insight: " },
      { text: "A resume is not read — it is scanned. Your job is to make the most important information impossible to miss." },
    ],
  },
  {
    type: "ul",
    children: [
      {
        type: "li",
        children: [{ type: "lic", children: [{ text: "Clear section headings help readers navigate instantly." }] }],
      },
      {
        type: "li",
        children: [{ type: "lic", children: [{ text: "Bullet points (not paragraphs) match how people skim." }] }],
      },
      {
        type: "li",
        children: [{ type: "lic", children: [{ text: "Keywords from the job posting help applicant tracking systems (ATS) find you." }] }],
      },
    ],
  },
  {
    type: "h2",
    children: [{ text: "5. Activities" }],
  },
  {
    type: "activity-step",
    stepNumber: 2,
    duration: 10,
    title: "Reflection",
    widgetType: "journal",
    children: [
      {
        type: "p",
        children: [{ text: "Write 3–5 sentences: What did you think a resume was before today, and what feels different now?" }],
      },
    ],
  },
  {
    type: "tool-launch",
    label: "Launch CV Builder",
    toolType: "CV_BUILDER",
    children: [
      {
        type: "p",
        children: [{ text: "Open the CV Builder and add your contact information and a draft objective statement. You will refine it in upcoming lessons." }],
      },
    ],
  },
  {
    type: "h2",
    children: [{ text: "6. Summary" }],
  },
  {
    type: "ul",
    children: [
      {
        type: "li",
        children: [{ type: "lic", children: [{ bold: true, text: "A resume is a targeted marketing document" }, { text: ", not a complete history." }] }],
      },
      {
        type: "li",
        children: [{ type: "lic", children: [{ bold: true, text: "Resume vs. CV:" }, { text: " resumes are short and job-specific; CVs are long and comprehensive." }] }],
      },
      {
        type: "li",
        children: [{ type: "lic", children: [{ text: "Recruiters skim fast — clear headings, bullets, and keywords make you stand out." }] }],
      },
    ],
  },
];

async function main() {
  console.log(`Seeding doc ${DOC_ID} with sample lesson content...`);
  const result = await appendPlateUpdate({
    docId: DOC_ID,
    plate,
    kind: "SYSTEM",
    summary: "dev seed: Introduction to Career Development sample content",
  });
  if (result.noop) {
    console.log("No-op: content hash unchanged (content already up to date).");
  } else {
    console.log(`Done. updateId=${result.updateId} hash=${result.contentHash}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

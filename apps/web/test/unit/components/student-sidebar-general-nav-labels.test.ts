import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const studentSidebarPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../src/components/student/StudentSidebar.tsx",
);

describe("StudentSidebar GeneralNav (second column)", () => {
  it('uses "Dashboard" instead of "Overview" for the /dashboard link in the white panel', () => {
    const src = readFileSync(studentSidebarPath, "utf8");
    const generalNavStart = src.indexOf('aria-label="Main navigation"');
    expect(generalNavStart).toBeGreaterThan(-1);
    const generalNavSlice = src.slice(generalNavStart, generalNavStart + 2500);
    expect(generalNavSlice).toContain('label="Dashboard"');
    expect(generalNavSlice).not.toMatch(/label="Overview"/);
    expect(generalNavSlice).toContain('label="Help"');
    expect(generalNavSlice).toContain('label="Learning Pathway"');
    expect(generalNavSlice).not.toContain('label="Curriculum"');
  });

  it("anchors the guided tour to the white navigation panel instead of the viewport-edge wrapper", () => {
    const src = readFileSync(studentSidebarPath, "utf8");
    const coursePanelStart = src.indexOf("function CoursePanel");
    const mainExportStart = src.indexOf("export function StudentSidebar", coursePanelStart);
    expect(coursePanelStart).toBeGreaterThan(-1);
    expect(mainExportStart).toBeGreaterThan(coursePanelStart);

    const coursePanelSlice = src.slice(coursePanelStart, mainExportStart);
    expect(coursePanelSlice).toContain('data-tour="sidebar"');

    const mainExportSlice = src.slice(mainExportStart);
    expect(mainExportSlice).not.toContain('data-tour="sidebar"');
  });
});

describe("StudentSidebar global rail (first column)", () => {
  // The global rail was reworked into a flat per-destination list (Dashboard,
  // Pathway, Interview, Speech, Simulations, Resume, Resume Builder, Help)
  // instead of the earlier three-bucket grouping. Lock in the new labels
  // so we don't drift back without an intentional change.
  it("uses flat per-destination labels", () => {
    const src = readFileSync(studentSidebarPath, "utf8");
    const navStart = src.indexOf("const NAV_ITEMS:");
    const navEnd = src.indexOf("function GlobalNav", navStart);
    expect(navStart).toBeGreaterThan(-1);
    expect(navEnd).toBeGreaterThan(navStart);
    const navSlice = src.slice(navStart, navEnd);
    expect(navSlice).toContain('label: "Dashboard"');
    expect(navSlice).toContain('label: "Pathway"');
    expect(navSlice).toContain('label: "Interview"');
    expect(navSlice).toContain('label: "Speech"');
    expect(navSlice).toContain('label: "Simulations"');
    expect(navSlice).toContain('label: "Resume Review"');
    expect(navSlice).toContain('label: "Resume Builder"');
    expect(navSlice).toContain('label: "Help"');
  });
});

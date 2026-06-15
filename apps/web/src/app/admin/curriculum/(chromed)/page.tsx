import type { Metadata } from "next";
import { CurriculumListClient } from "@/components/admin/curriculum/CurriculumListClient";

export const metadata: Metadata = {
  title: "Curriculum · All",
};

export default function CurriculumListPage() {
  return <CurriculumListClient />;
}

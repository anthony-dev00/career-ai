import type { Metadata } from "next";
import { CurriculumGenerateClient } from "@/components/admin/curriculum/CurriculumGenerateClient";

export const metadata: Metadata = {
  title: "Curriculum · Generate",
};

export default function CurriculumGeneratePage() {
  return <CurriculumGenerateClient />;
}

import { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import CVAnalysisDemo from "./CVAnalysisDemo";

export const metadata: Metadata = {
  title: "Resume Analysis - MyThorneAI",
  description:
    "Experience MyThorneAI's advanced resume analysis powered by AI. Upload your resume and get instant insights, ATS optimization, and improvement suggestions.",
  keywords: [
    "resume analysis",
    "resume optimization",
    "ATS optimization",
    "AI-powered resume review",
    "MyThorneAI",
  ],
};

export default function CVAnalysisPage() {
  return (
    <div className="min-h-screen white-hero-bg">
      <Navbar />
      <CVAnalysisDemo />
    </div>
  );
}

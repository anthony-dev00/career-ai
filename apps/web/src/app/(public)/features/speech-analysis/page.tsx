import { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import SpeechAnalysisDemo from "./SpeechAnalysisDemo";

export const metadata: Metadata = {
  title: "Speech Analysis - MyThorneAI",
  description:
    "Experience MyThorneAI's advanced speech analysis powered by AI. Start recording, get live transcripts, and receive detailed communication insights.",
  keywords: [
    "speech analysis",
    "communication coaching",
    "AI speech training",
    "transcript analysis",
    "MyThorneAI",
  ],
};

export default function SpeechAnalysisPage() {
  return (
    <div className="min-h-screen white-hero-bg pt-28">
      <Navbar />
      <SpeechAnalysisDemo />
    </div>
  );
}

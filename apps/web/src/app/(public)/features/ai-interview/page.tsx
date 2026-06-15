import { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import AIInterviewDemo from "./AIInterviewDemo";

export const metadata: Metadata = {
  title: "AI Interview Training - MyThorneAI",
  description:
    "Experience MyThorneAI's AI-powered interview training. Practice with realistic AI interviews, get personalized feedback, and build confidence.",
  keywords: [
    "AI interview training",
    "interview practice",
    "mock interviews",
    "AI interviewer",
    "MyThorneAI",
  ],
};

export default function AIInterviewPage() {
  return (
    <div className="min-h-screen white-hero-bg">
      <Navbar />
      <AIInterviewDemo />
    </div>
  );
}

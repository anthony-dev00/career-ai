import { Navbar } from "@/components/Navbar";
import { BookDemoPageClient } from "./BookDemoPageClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Book a Demo | MyThorneAI",
  description:
    "See MyThorneAI in action with a personalized walkthrough of our career readiness and AI coaching platform.",
};

export default function BookDemoPage() {
  return (
    <div className="relative">
      <Navbar />
      <BookDemoPageClient />
    </div>
  );
}

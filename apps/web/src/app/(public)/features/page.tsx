import { Navbar } from "@/components/Navbar";
import FeaturesPageClient from "./FeaturesPageClient";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Features - MyThorneAI",
  description:
    "Discover MyThorneAI's comprehensive career training features including AI interview practice, CV analysis, speech coaching, work simulations, and more.",
  keywords: [
    "MyThorneAI",
    "features",
    "career training",
    "AI coaching",
    "interview training",
    "CV analysis",
    "speech coach",
    "work simulation",
  ],
};

export default function FeaturesPage() {
  return (
    <div className="relative">
      <Navbar />
      <FeaturesPageClient />
    </div>
  );
}

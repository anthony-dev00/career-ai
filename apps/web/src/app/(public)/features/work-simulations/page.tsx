import { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import WorkSimulationsDemo from "./WorkSimulationsDemo";

export const metadata: Metadata = {
  title: "Work Simulations - MyThorneAI",
  description:
    "Experience MyThorneAI's immersive work environment simulations. Practice real-world scenarios, improve professional skills, and build confidence.",
  keywords: [
    "work simulations",
    "professional training",
    "workplace scenarios",
    "skill development",
    "MyThorneAI",
  ],
};

export default function WorkSimulationsPage() {
  return (
    <div className="min-h-screen white-hero-bg">
      <Navbar />
      <WorkSimulationsDemo />
    </div>
  );
}

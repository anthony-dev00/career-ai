export type PublicFaqItem = {
  question: string;
  answer: string;
};

export const sharedFaqItems = [
  {
    question: "What is MyThorneAI?",
    answer:
      "MyThorneAI is an AI-powered platform designed to support career readiness, transition services, and workforce development for students. It provides tools for interview practice, speech coaching, CV building, and real-world work simulations.",
  },
  {
    question: "What standards is it aligned to?",
    answer:
      "MyThorneAI is aligned with TEKS (Texas Essential Knowledge and Skills) and Common Core standards, ensuring the curriculum-linked content meets state and national education requirements.",
  },
  {
    question: "What tools are included?",
    answer:
      "The platform includes AI Interview Practice, CV Analysis/Builder, Speech Coach, Work Simulations, and Post-Secondary Counseling AI—all powered by adaptive AI technology.",
  },
  {
    question: "Who is it designed for?",
    answer:
      "MyThorneAI is designed for students in transition programs, special education, CTE pathways, and workforce development initiatives—as well as the educators and specialists who support them.",
  },
  {
    question: "How does it fit into school schedules?",
    answer:
      "MyThorneAI is flexible and self-paced, allowing students to complete modules during class time, study periods, or after school. Sessions are designed to be completed in 15–30 minute blocks.",
  },
  {
    question: "Do teachers need training?",
    answer:
      "Minimal training is required. The platform is intuitive and includes onboarding guides. We also provide implementation support and professional development resources.",
  },
  {
    question: "What outcomes do students gain?",
    answer:
      "Students gain measurable improvements in interview confidence, communication skills, workplace readiness, and career exploration outcomes.",
  },
  {
    question: "How is student progress measured?",
    answer:
      "Progress is tracked through AI-generated scores, session analytics, readiness indicators, and detailed feedback reports that educators can monitor through the dashboard.",
  },
  {
    question: "Can it be used remotely?",
    answer:
      "Yes. MyThorneAI is fully web-based and accessible from any device, making it ideal for remote, hybrid, and in-person learning environments.",
  },
] as const;

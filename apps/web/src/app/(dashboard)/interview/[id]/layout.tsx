import type { PropsWithChildren } from "react";
import { InterviewInstUIProvider } from "@/components/interview/InterviewInstUIProvider";

export default function InterviewSessionLayout({ children }: PropsWithChildren) {
  return <InterviewInstUIProvider>{children}</InterviewInstUIProvider>;
}

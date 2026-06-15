import type { CvDocumentInput } from "@thorneai/types/cv";
import { example as templateOneExample } from "../1/example";

export const example: CvDocumentInput = {
  ...templateOneExample,
  professional_summary: {
    summary_text:
      "Product-minded full-stack AI engineer focused on scalable web delivery, ATS-ready storytelling, and measurable business impact.",
    key_highlights: [
      "Shipped systems used by 500+ monthly active users across education and wellness domains.",
      "Reduced onboarding and admin workflows by 50-70% through platform automation.",
      "Integrated subscription and transaction flows using Stripe across multiple products.",
    ],
  },
};

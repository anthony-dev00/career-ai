import type { Metadata } from "next";
import { Building2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Employment Services",
  description: "Job search tools, employer connections, and career placement guidance.",
};

export default function EmploymentServicesPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-blue-600">
        <Building2 className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold text-[#2D3B45]">Employment Services</h1>
      <p className="text-sm text-[#6B7780] max-w-sm">
        Employment support resources are coming soon. Check back here for job
        search tools, employer connections, and career placement guidance.
      </p>
    </div>
  );
}

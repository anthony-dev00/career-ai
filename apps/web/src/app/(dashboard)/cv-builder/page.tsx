import { redirect } from "next/navigation";

// Default CV Builder route redirects to the new-session flow
export default function CVBuilderPage() {
  redirect("/cv-builder/new");
}

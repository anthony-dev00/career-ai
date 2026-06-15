import { redirect } from "next/navigation";

// Default CV route redirects to the new-session flow
export default function CVPage() {
  redirect("/cv/new");
}

import { Navbar } from "@/components/Navbar";
import { ContactPageClient } from "./ContactPageClient";

export default function ContactPage() {
  return (
    <div className="relative">
      <Navbar />
      <ContactPageClient />
    </div>
  );
}

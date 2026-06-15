import Link from "next/link";
import { cvRegistry } from "@thorneai/templates";

export default function PrintHomePage() {
  return (
    <main style={{ padding: "2rem", fontFamily: "var(--font-print-inter), sans-serif" }}>
      <h1 style={{ marginTop: 0 }}>CV Print App</h1>
      <p>Available templates:</p>
      <ul>
        {Object.values(cvRegistry).map((template) => (
          <li key={template.id}>
            <Link href={`/cv/${template.id}`}>{template.meta.name}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

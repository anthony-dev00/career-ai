import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { cvRegistry } from "@thorneai/templates";

async function main() {
  const defaultBase = process.env.PRINT_APP_URL || "http://localhost:3200";
  const repoRoot = path.resolve(process.cwd(), "..", "..");

  for (const template of Object.values(cvRegistry)) {
    const response = await fetch(`${defaultBase}/api/pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        templateId: template.id,
        doc: template.example,
        fileName: `template-${template.id}-example.pdf`,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(
        `Failed generating example PDF for template ${template.id}: ${response.status} ${detail}`,
      );
    }

    const pdf = Buffer.from(await response.arrayBuffer());
    const outputDir = path.join(repoRoot, "packages", "templates", "cv", template.id);
    const outputFile = path.join(outputDir, "example.pdf");
    await mkdir(outputDir, { recursive: true });
    await writeFile(outputFile, pdf);
    console.log(`Generated ${outputFile}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

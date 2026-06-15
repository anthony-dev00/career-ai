"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface StartVersionBranchButtonProps {
  docId: string;
  versionId: string;
}

export function StartVersionBranchButton({
  docId,
  versionId,
}: StartVersionBranchButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      try {
        const response = await fetch(
          `/api/admin/curriculum/docs/${docId}/branches`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ versionId }),
          },
        );

        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
          data?: { editorPath?: string };
        };

        if (!response.ok) {
          throw new Error(body.error ?? `HTTP ${response.status}`);
        }

        const editorPath = body.data?.editorPath;
        if (!editorPath) {
          throw new Error("missing_editor_path");
        }

        toast.success("Branch created from version");
        router.push(editorPath);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to create branch");
      }
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className="rounded-md border border-border bg-background px-2 py-1 text-xs hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Starting…" : "Edit from here"}
    </button>
  );
}

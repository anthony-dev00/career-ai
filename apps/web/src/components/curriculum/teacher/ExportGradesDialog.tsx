"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "react-hot-toast";
import { playNotification } from "@/lib/sound";

interface ExportGradesDialogProps {
  classId: string;
  trigger?: React.ReactNode;
  /** When the dialog opens, pre-fill the optional date range (YYYY-MM-DD), e.g. from Reports. */
  defaultDateFrom?: string;
  defaultDateTo?: string;
}

/**
 * Renders a dialog that lets the user export a class gradebook as CSV or PDF, optionally filtered by a date range.
 *
 * The dialog validates that both "from" and "to" dates are either provided or both empty, builds a query with the
 * selected format and optional ISO date range, requests the export from the class export API, and initiates a file
 * download using the response blob. Success and error states are surfaced via toast notifications and the dialog is
 * closed on successful download.
 *
 * @param classId - The class identifier used to build the export API endpoint (/api/curriculum/classes/{classId}/export/grades).
 * @param trigger - Optional custom trigger element for opening the dialog; if omitted a default "Export grades" button is rendered.
 * @returns The export dialog React element.
 */
export function ExportGradesDialog({
  classId,
  trigger,
  defaultDateFrom,
  defaultDateTo,
}: ExportGradesDialogProps) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"csv" | "pdf">("csv");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleDownload() {
    if ((from && !to) || (!from && to)) {
      toast.error("Enter both start and end dates, or leave both empty.");
      return;
    }

    const params = new URLSearchParams({ format });
    if (from && to) {
      params.set("from", new Date(from).toISOString());
      params.set("to", new Date(to).toISOString());
    }

    setBusy(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/export/grades?${params.toString()}`,
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error(typeof j.error === "string" ? j.error : "Export failed");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("Content-Disposition");
      const match = cd?.match(/filename="?([^";]+)"?/);
      a.download = match?.[1] ?? `grades.${format === "csv" ? "csv" : "pdf"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      playNotification();
      toast.success("Download started");
      setOpen(false);
    } catch {
      toast.error("Download failed");
    } finally {
      setBusy(false);
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (
      next &&
      defaultDateFrom?.trim() &&
      defaultDateTo?.trim()
    ) {
      setFrom(defaultDateFrom.trim());
      setTo(defaultDateTo.trim());
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="outline" size="sm">
            <Download className="mr-2 size-4" />
            Export grades
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export grades</DialogTitle>
          <DialogDescription>
            Download a CSV or PDF gradebook with per-unit lesson completion, quiz
            averages, and test scores. Optionally limit rows to activity in a date
            range.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Format</Label>
            <RadioGroup
              value={format}
              onValueChange={(v) => setFormat(v as "csv" | "pdf")}
              className="flex gap-4"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="csv" id="fmt-csv" />
                <Label htmlFor="fmt-csv" className="font-normal">
                  CSV
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="pdf" id="fmt-pdf" />
                <Label htmlFor="fmt-pdf" className="font-normal">
                  PDF
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ex-from" className="text-xs">
                From (optional)
              </Label>
              <Input
                id="ex-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-to" className="text-xs">
                To (optional)
              </Label>
              <Input
                id="ex-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" sound="swoosh" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleDownload()} disabled={busy}>
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            <span className="ml-2">Download</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

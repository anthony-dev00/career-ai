"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CheckCircle, AlertCircle, XCircle, Clock } from "lucide-react";
import { toast } from "sonner";

import type { OrgMemberOption, AddStudentsResponse } from "@/lib/curriculum/types";
import { parseEmails, isValidEmail } from "@/lib/curriculum/students-helpers";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RoleBadge } from "./role-badge";

interface AddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classId: string;
  enrolledIds: Set<string>;
  enrolledEmails: Set<string>;
  onSuccess: () => void;
}

/** Returns the selection key for a member. Active members use their userId;
 *  pending (INVITED) members use their email since they have no userId yet. */
function memberKey(m: OrgMemberOption): string {
  return m.status === "INVITED" ? m.email : (m.userId ?? m.email);
}

export function AddStudentsDialog({
  open,
  onOpenChange,
  classId,
  enrolledIds,
  enrolledEmails,
  onSuccess,
}: AddDialogProps) {
  const [tab, setTab] = useState<"select" | "paste">("select");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [pasteText, setPasteText] = useState("");
  const [emailErrors, setEmailErrors] = useState<string[]>([]);
  const [batchResult, setBatchResult] = useState<AddStudentsResponse | null>(null);

  const membersQuery = useQuery<OrgMemberOption[]>({
    queryKey: ["curriculum", "manage", "members"],
    queryFn: async () => {
      const res = await fetch("/api/curriculum/manage/members");
      if (!res.ok) throw new Error("Failed to load members");
      const json = await res.json();
      return json.data as OrgMemberOption[];
    },
    enabled: open,
    staleTime: 60_000,
  });

  const availableMembers = useMemo(
    () =>
      (membersQuery.data ?? []).filter((m) => {
        if (m.role !== "STUDENT") return false;
        if (m.status === "INVITED") {
          return !enrolledEmails.has(m.email.toLowerCase());
        }
        return (
          typeof m.userId === "string" &&
          m.userId.length > 0 &&
          !enrolledIds.has(m.userId)
        );
      }),
    [membersQuery.data, enrolledIds, enrolledEmails],
  );

  function toggleKey(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelectedKeys((prev) =>
      prev.size === availableMembers.length
        ? new Set()
        : new Set(availableMembers.map(memberKey)),
    );
  }

  const addMutation = useMutation({
    mutationFn: async (body: { studentIds?: string[]; emails?: string[] }) => {
      const res = await fetch(`/api/curriculum/classes/${classId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error((json as { error?: string }).error ?? "Failed to add students");
      }
      const json = await res.json();
      return json.data as AddStudentsResponse;
    },
  });

  function handleClose() {
    setSelectedKeys(new Set());
    setPasteText("");
    setEmailErrors([]);
    setBatchResult(null);
    setTab("select");
    onOpenChange(false);
  }

  function summarizeResult(result: AddStudentsResponse) {
    const parts: string[] = [];
    if (result.added.length > 0)
      parts.push(`Added ${result.added.length} student${result.added.length !== 1 ? "s" : ""}`);
    if (result.pendingInvited.length > 0)
      parts.push(`${result.pendingInvited.length} queued — will auto-enroll when they sign up`);
    if (result.alreadyEnrolled.length > 0)
      parts.push(`${result.alreadyEnrolled.length} already enrolled`);
    if (result.notFound.length > 0)
      parts.push(`${result.notFound.length} email${result.notFound.length !== 1 ? "s" : ""} not found`);
    if (result.notEligible.length > 0)
      parts.push(`${result.notEligible.length} not eligible (not a student account)`);
    if (parts.length > 0) {
      if (result.added.length > 0 || result.pendingInvited.length > 0) {
        toast.success(parts.join(". ") + ".");
      } else {
        toast.info(parts.join(". ") + ".");
      }
    } else {
      toast.info("No matching student accounts were found.");
    }
  }

  function handleAddSelected() {
    if (selectedKeys.size === 0) return;

    // Split selected members into active (by userId) and pending-invite (by email)
    const memberByKey = new Map<string, OrgMemberOption>(
      (membersQuery.data ?? []).map((m) => [memberKey(m), m]),
    );
    const studentIds: string[] = [];
    const emails: string[] = [];
    for (const key of selectedKeys) {
      const m = memberByKey.get(key);
      if (!m) continue;
      if (m.status === "INVITED") {
        emails.push(m.email);
      } else if (m.userId) {
        studentIds.push(m.userId);
      }
    }

    addMutation.mutate(
      {
        studentIds: studentIds.length ? studentIds : undefined,
        emails: emails.length ? emails : undefined,
      },
      {
        onSuccess: (result) => {
          setBatchResult(result);
          setSelectedKeys(new Set());
          onSuccess();
          summarizeResult(result);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Failed to add students");
        },
      },
    );
  }

  function handleAddBatch() {
    const emails = parseEmails(pasteText).map((e) => e.toLowerCase());
    const invalid = emails.filter((e) => !isValidEmail(e));
    if (invalid.length > 0) {
      setEmailErrors(invalid);
      return;
    }
    setEmailErrors([]);
    addMutation.mutate(
      { emails },
      {
        onSuccess: (result) => {
          setBatchResult(result);
          onSuccess();
          summarizeResult(result);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Failed to add students");
        },
      },
    );
  }

  const parsedEmails = parseEmails(pasteText);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) handleClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Students</DialogTitle>
        </DialogHeader>

        {batchResult ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Results:</p>
            <ul className="space-y-1.5 text-sm">
              {batchResult.added.map((email) => (
                <li key={email} className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle className="size-4 shrink-0" />
                  <span className="font-mono text-xs">{email}</span>
                  <span className="text-muted-foreground">added</span>
                </li>
              ))}
              {batchResult.pendingInvited.map((email) => (
                <li key={email} className="flex items-center gap-2 text-amber-700">
                  <Clock className="size-4 shrink-0" />
                  <span className="font-mono text-xs">{email}</span>
                  <span className="text-muted-foreground">queued — will auto-enroll on sign-up</span>
                </li>
              ))}
              {batchResult.alreadyEnrolled.map((email) => (
                <li key={email} className="flex items-center gap-2 text-amber-700">
                  <AlertCircle className="size-4 shrink-0" />
                  <span className="font-mono text-xs">{email}</span>
                  <span className="text-muted-foreground">already enrolled</span>
                </li>
              ))}
              {batchResult.notFound.map((email) => (
                <li key={email} className="flex items-center gap-2 text-red-700">
                  <XCircle className="size-4 shrink-0" />
                  <span className="font-mono text-xs">{email}</span>
                  <span className="text-muted-foreground">not found</span>
                </li>
              ))}
              {batchResult.notEligible.map((email) => (
                <li key={email} className="flex items-center gap-2 text-red-700">
                  <XCircle className="size-4 shrink-0" />
                  <span className="font-mono text-xs">{email}</span>
                  <span className="text-muted-foreground">not a student account</span>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={handleClose}>Close</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <Tabs value={tab} onValueChange={(v) => setTab(v as "select" | "paste")}>
              <TabsList className="w-full bg-muted/60 p-1">
                <TabsTrigger value="select" className="flex-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">Select Members</TabsTrigger>
                <TabsTrigger value="paste" className="flex-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm">Paste Emails</TabsTrigger>
              </TabsList>

              <TabsContent value="select" className="mt-4">
                {availableMembers.length > 0 && (
                  <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="font-medium text-primary hover:underline"
                    >
                      {selectedKeys.size === availableMembers.length ? "Clear all" : "Select all"}
                    </button>
                    <span>
                      {selectedKeys.size} of {availableMembers.length} selected
                    </span>
                  </div>
                )}
                <Command className="rounded-md border">
                  <CommandInput placeholder="Search by name or email..." />
                  <CommandList>
                    {membersQuery.isLoading ? (
                      <CommandEmpty>Loading members...</CommandEmpty>
                    ) : membersQuery.isError ? (
                      <CommandEmpty>
                        <div className="flex flex-col items-center gap-2 py-2">
                          <p className="flex items-center gap-1 text-sm text-red-600">
                            <AlertCircle className="size-4" />
                            Failed to load members. Please try again.
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void membersQuery.refetch()}
                          >
                            Retry
                          </Button>
                        </div>
                      </CommandEmpty>
                    ) : availableMembers.length === 0 ? (
                      <CommandEmpty>No members available to add.</CommandEmpty>
                    ) : (
                      <CommandGroup>
                        {availableMembers.map((m) => {
                          const key = memberKey(m);
                          const checked = selectedKeys.has(key);
                          return (
                            <CommandItem
                              key={key}
                              value={`${m.name ?? ""} ${m.email}`}
                              onSelect={() => toggleKey(key)}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleKey(key)}
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label={`Select ${m.email}`}
                                />
                                <div className="min-w-0">
                                  <p className="font-medium truncate">{m.name ?? m.email}</p>
                                  {m.name && (
                                    <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.status === "INVITED" && (
                                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-800">
                                    Pending
                                  </span>
                                )}
                                <RoleBadge role={m.role} />
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    )}
                  </CommandList>
                </Command>
              </TabsContent>

              <TabsContent value="paste" className="mt-4">
                <div className="space-y-2">
                  <Textarea
                    className="min-h-[140px] resize-y"
                    placeholder={"Enter email addresses, one per line\n\ne.g.\njane@school.edu\nbob@school.edu"}
                    value={pasteText}
                    onChange={(e) => {
                      setPasteText(e.target.value);
                      setEmailErrors([]);
                    }}
                  />
                  {emailErrors.length > 0 && (
                    <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 space-y-0.5">
                      <p className="font-medium">Invalid email format:</p>
                      {emailErrors.map((e) => (
                        <p key={e} className="font-mono">{e}</p>
                      ))}
                    </div>
                  )}
                  {parsedEmails.length > 0 && emailErrors.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {parsedEmails.length} email{parsedEmails.length !== 1 ? "s" : ""} parsed
                    </p>
                  )}
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter className="mt-4">
              <Button variant="outline" sound="swoosh" onClick={handleClose}>Cancel</Button>
              {tab === "select" ? (
                <Button
                  onClick={handleAddSelected}
                  disabled={selectedKeys.size === 0 || addMutation.isPending}
                >
                  {addMutation.isPending
                    ? "Adding..."
                    : selectedKeys.size > 0
                      ? `Add ${selectedKeys.size} student${selectedKeys.size !== 1 ? "s" : ""}`
                      : "Add"}
                </Button>
              ) : (
                <Button
                  onClick={handleAddBatch}
                  disabled={parsedEmails.length === 0 || addMutation.isPending}
                >
                  {addMutation.isPending ? "Adding..." : "Add Students"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

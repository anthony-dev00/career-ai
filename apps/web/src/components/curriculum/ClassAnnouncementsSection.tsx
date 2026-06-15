"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone, Pin, PinOff, Trash2, Pencil } from "lucide-react";
import { toast } from "react-hot-toast";
import { playError, playSuccess } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type AnnouncementDto = {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string | null; email: string };
};

type ClassAnnouncementsSectionProps = {
  classId: string;
  currentUserId: string;
  canCompose: boolean;
  /** When true, show author-only moderation controls expanded to org admins. */
  isOrgAdmin: boolean;
};

/**
 * Fetches and displays class announcements with optional compose UI for teachers/org admins.
 */
export function ClassAnnouncementsSection({
  classId,
  currentUserId,
  canCompose,
  isOrgAdmin,
}: ClassAnnouncementsSectionProps) {
  const [items, setItems] = useState<AnnouncementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [posting, setPosting] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<AnnouncementDto | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/announcements?page=1&pageSize=50`,
      );
      if (!res.ok) {
        setItems([]);
        return;
      }
      const json = (await res.json()) as { data: AnnouncementDto[] };
      setItems(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    void load();
  }, [load]);

  function canShowAuthorActions(row: AnnouncementDto): boolean {
    return row.author.id === currentUserId || isOrgAdmin;
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    const c = content.trim();
    if (!t || !c) {
      playError();
      toast.error("Title and message are required.");
      return;
    }
    setPosting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/announcements`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: t, content: c }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Could not post.");
        return;
      }
      setTitle("");
      setContent("");
      playSuccess();
      toast.success("Posted.");
      void load();
    } finally {
      setPosting(false);
    }
  }

  async function togglePin(row: AnnouncementDto) {
    const res = await fetch(
      `/api/curriculum/classes/${classId}/announcements/${row.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !row.isPinned }),
      },
    );
    if (!res.ok) {
      toast.error("Could not update pin.");
      return;
    }
    void load();
  }

  async function remove(row: AnnouncementDto) {
    if (!confirm("Delete this announcement?")) return;
    const res = await fetch(
      `/api/curriculum/classes/${classId}/announcements/${row.id}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      toast.error("Could not delete.");
      return;
    }
    playError();
    toast.success("Deleted.");
    void load();
  }

  function openEdit(row: AnnouncementDto) {
    setEditing(row);
    setEditTitle(row.title);
    setEditContent(row.content);
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    const t = editTitle.trim();
    const c = editContent.trim();
    if (!t || !c) {
      playError();
      toast.error("Title and message are required.");
      return;
    }
    const res = await fetch(
      `/api/curriculum/classes/${classId}/announcements/${editing.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: t, content: c }),
      },
    );
    if (!res.ok) {
      toast.error("Could not save.");
      return;
    }
    setEditOpen(false);
    setEditing(null);
    setSaving(false);
    playSuccess();
    toast.success("Saved.");
    void load();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-base">Announcements</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {canCompose ? (
          <form onSubmit={handlePost} className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
            <Input
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={posting}
            />
            <Textarea
              placeholder="Message to your class…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={4}
              disabled={posting}
            />
            <Button type="submit" size="sm" disabled={posting}>
              {posting ? "Posting…" : "Post"}
            </Button>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {canCompose
              ? "No announcements yet. Write one above."
              : "No announcements from your teacher yet."}
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((row) => (
              <li
                key={row.id}
                className={cn(
                  "rounded-lg border border-border bg-card p-4 shadow-sm",
                  row.isPinned && "ring-1 ring-primary/30",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        {row.title}
                      </h3>
                      {row.isPinned ? (
                        <Badge variant="secondary" className="text-xs">
                          Pinned
                        </Badge>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-foreground">
                      {row.content}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.author.name ?? row.author.email}
                      {" · "}
                      {new Date(row.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {canCompose && canShowAuthorActions(row) ? (
                    <div className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => togglePin(row)}
                        aria-label={row.isPinned ? "Unpin" : "Pin"}
                      >
                        {row.isPinned ? (
                          <PinOff className="h-4 w-4" />
                        ) : (
                          <Pin className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(row)}
                        aria-label="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => remove(row)}
                        aria-label="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit announcement</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Title"
                disabled={saving}
              />
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={5}
                placeholder="Content"
                disabled={saving}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" sound="swoosh" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => void saveEdit()} disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

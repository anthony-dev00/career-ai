"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Users, GraduationCap, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { normalizeJoinCode } from "@/lib/curriculum/join-code";
import type { JoinClassPreview } from "@/lib/curriculum/types";

interface JoinClassClientProps {
  initialCode: string;
}

export function JoinClassClient({ initialCode }: JoinClassClientProps) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [preview, setPreview] = useState<JoinClassPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup redirect timer on unmount
  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const lookupCode = useCallback(
    async (lookupValue: string) => {
      if (lookupValue.length !== 6) return;

      // Abort any in-flight lookup to prevent race conditions
      lookupAbortRef.current?.abort();
      const controller = new AbortController();
      lookupAbortRef.current = controller;

      setLoading(true);
      setError(null);
      setPreview(null);

      try {
        const res = await fetch(
          `/api/curriculum/join?code=${encodeURIComponent(lookupValue)}`,
          { signal: controller.signal },
        );
        const json = await res.json();

        if (!res.ok) {
          setError(json.error ?? "Invalid code");
          return;
        }

        setPreview(json.data);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Unable to look up code. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Auto-lookup if initialCode is provided (from share link)
  useEffect(() => {
    if (initialCode.length === 6) {
      lookupCode(initialCode.toUpperCase());
    }
  }, [initialCode, lookupCode]);

  const handleCodeChange = (value: string) => {
    const normalized = normalizeJoinCode(value);
    setCode(normalized);
    setError(null);
    setPreview(null);

    if (normalized.length === 6) {
      lookupCode(normalized);
    }
  };

  const handleJoin = async () => {
    if (!preview) return;

    setJoining(true);
    setError(null);

    try {
      const res = await fetch("/api/curriculum/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Failed to join class");
        return;
      }

      setSuccess(true);

      // Redirect after brief success message
      redirectTimerRef.current = setTimeout(() => {
        router.push(`/curriculum/classes/${json.data.classId}`);
      }, 1500);
    } catch {
      setError("Unable to join class. Please try again.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Join a Class</CardTitle>
          <CardDescription>
            Enter the 6-character code your teacher shared with you
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Code Input */}
          <div className="flex justify-center">
            <Input
              id="join-code"
              aria-label="Join code"
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              placeholder="ABC123"
              className="text-center text-2xl font-mono tracking-widest h-14 max-w-[200px]"
              maxLength={6}
              disabled={success}
              autoFocus
            />
          </div>

          {/* Loading */}
          {loading && (
            <div className="flex justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-center text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Success */}
          {success && (
            <div className="rounded-lg border border-green-500/50 bg-green-50 p-3 text-center text-sm text-green-700">
              Successfully joined! Redirecting...
            </div>
          )}

          {/* Preview */}
          {preview && !success && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4">
              <h3 className="font-semibold text-foreground">
                {preview.className}
              </h3>
              {preview.description && (
                <p className="text-sm text-muted-foreground">
                  {preview.description}
                </p>
              )}
              <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <GraduationCap className="size-3.5" />
                  {preview.teacherName}
                </span>
                <span className="flex items-center gap-1">
                  <Users className="size-3.5" />
                  {preview.studentCount} student
                  {preview.studentCount !== 1 ? "s" : ""}
                </span>
                {preview.curriculumName && (
                  <span className="flex items-center gap-1">
                    <BookOpen className="size-3.5" />
                    {preview.curriculumName}
                  </span>
                )}
              </div>
              <Button
                className="w-full"
                onClick={handleJoin}
                disabled={joining}
              >
                {joining ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Joining...
                  </>
                ) : (
                  "Join Class"
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  GraduationCap,
  BarChart3,
  FileCheck,
  CheckCircle,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ManageOverviewResponse = {
  data: {
    role: "ORG_ADMIN" | "TEACHER";
    totalMembers?: number;
    teacherCount?: number;
    studentCount?: number;
    myStudents?: number;
    avgCompletion: number;
    quizzesTaken?: number;
    testsPassed?: number;
  };
};

const formatPercentage = (value: number) => `${Math.round(value)}%`;

export default function CurriculumManageOverviewClient() {
  const [data, setData] = useState<ManageOverviewResponse["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/curriculum/manage/overview");
        if (!res.ok) {
          throw new Error("Unable to load manage overview");
        }
        const body: ManageOverviewResponse = await res.json();
        if (!isMounted) return;
        setData(body.data);
      } catch (err) {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!isMounted) return;
        setLoading(false);
      }
    }

    void fetchData();

    return () => {
      isMounted = false;
    };
  }, []);

  const cards = useMemo(() => {
    if (!data) return [];

    if (data.role === "ORG_ADMIN") {
      return [
        { title: "Total Members", value: data.totalMembers ?? 0, icon: Users },
        { title: "Teachers", value: data.teacherCount ?? 0, icon: GraduationCap },
        { title: "Students", value: data.studentCount ?? 0, icon: Users },
        { title: "Avg Completion", value: formatPercentage(data.avgCompletion), icon: BarChart3 },
      ];
    }

    return [
      { title: "My Students", value: data.myStudents ?? 0, icon: Users },
      { title: "Avg Completion", value: formatPercentage(data.avgCompletion), icon: BarChart3 },
      { title: "Quizzes Taken", value: data.quizzesTaken ?? 0, icon: FileCheck },
      { title: "Tests Passed", value: data.testsPassed ?? 0, icon: CheckCircle },
    ];
  }, [data]);

  const actionButtons = useMemo(() => {
    if (!data) return null;
    if (data.role === "ORG_ADMIN") {
      return (
        <div className="flex flex-wrap gap-2">
          <Link href="/curriculum/manage/members">
            <Button>
              <UserPlus className="mr-2 h-4 w-4" /> Invite people
            </Button>
          </Link>
          <Link href="/curriculum/manage/reports">
            <Button variant="outline">View reports</Button>
          </Link>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap gap-2">
        <Link href="/curriculum/manage/members">
          <Button>
            <UserPlus className="mr-2 h-4 w-4" /> Invite students
          </Button>
        </Link>
        <Link href="/curriculum/manage/classes">
          <Button variant="outline">Edit curriculum content</Button>
        </Link>
      </div>
    );
  }, [data]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-xl border border-border bg-muted"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-red-600">
        Failed to load manage dashboard: {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-muted-foreground">
        No data available.
      </div>
    );
  }

  const noStudents =
    (data.role === "ORG_ADMIN" && (data.studentCount ?? 0) === 0) ||
    (data.role === "TEACHER" && (data.myStudents ?? 0) === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Manage Overview</h1>
          <p className="text-sm text-muted-foreground">Bird&#39;s-eye view of curriculum activity.</p>
        </div>
        {actionButtons}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className="rounded-xl border border-border bg-white shadow-sm">
              <CardContent className="flex items-center gap-3">
                <Icon className="h-6 w-6 text-primary" />
                <div>
                  <p className="text-lg font-semibold text-foreground">{card.value}</p>
                  <p className="text-sm text-muted-foreground">{card.title}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {noStudents && (
        <Card className="rounded-xl border border-border bg-white shadow-sm">
          <CardContent>
            <h2 className="text-lg font-semibold">No students enrolled yet</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Invite students now to start tracking progress.
            </p>
            <div className="mt-4">
              <Link href="/curriculum/manage/members">
                <Button>
                  <UserPlus className="mr-2 h-4 w-4" /> Invite students
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

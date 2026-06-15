"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Users } from "lucide-react";
import { motion } from "framer-motion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { membersTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";
import { SingleInviteTab } from "./SingleInviteTab";
import { PasteEmailsTab } from "./PasteEmailsTab";
import { CsvUploadTab } from "./CsvUploadTab";
import { ExcelUploadTab } from "./ExcelUploadTab";
import type { InviteRole } from "@/lib/invites/template";

interface InvitePageClientProps {
  currentUserRole: "TEACHER" | "ORG_ADMIN";
  allowedRoles: InviteRole[];
}

const VALID_TABS = new Set(["single", "paste", "csv", "excel"]);

export function InvitePageClient({ currentUserRole }: InvitePageClientProps) {
  const isOrgAdmin = currentUserRole === "ORG_ADMIN";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawTab = searchParams.get("tab") ?? "single";
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : "single";

  function handleTabChange(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "single") params.delete("tab");
    else params.set("tab", value);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={membersTrail("Invite Members")}
        title="Invite Members"
        description="Send invites to add people to your organization."
        secondaryActions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`${STAFF_MANAGE_BASE}/members`}>
              <Users className="h-4 w-4 mr-2" />
              View All Members
            </Link>
          </Button>
        }
      />

      <div className="rounded-xl border border-border bg-white shadow-sm p-6">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="w-full bg-muted/60 p-1 mb-6">
            <TabsTrigger
              value="single"
              className="flex-1 relative data-[state=active]:text-primary-foreground"
            >
              {activeTab === "single" && (
                <motion.span
                  layoutId="invite-tab-pill"
                  className="absolute inset-0 rounded-sm bg-primary shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">Single</span>
            </TabsTrigger>
            <TabsTrigger
              value="paste"
              className="flex-1 relative data-[state=active]:text-primary-foreground"
            >
              {activeTab === "paste" && (
                <motion.span
                  layoutId="invite-tab-pill"
                  className="absolute inset-0 rounded-sm bg-primary shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">Paste Emails</span>
            </TabsTrigger>
            <TabsTrigger
              value="csv"
              className="flex-1 relative data-[state=active]:text-primary-foreground"
            >
              {activeTab === "csv" && (
                <motion.span
                  layoutId="invite-tab-pill"
                  className="absolute inset-0 rounded-sm bg-primary shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">CSV</span>
            </TabsTrigger>
            <TabsTrigger
              value="excel"
              className="flex-1 relative data-[state=active]:text-primary-foreground"
            >
              {activeTab === "excel" && (
                <motion.span
                  layoutId="invite-tab-pill"
                  className="absolute inset-0 rounded-sm bg-primary shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">Excel</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="single">
            <SingleInviteTab isOrgAdmin={isOrgAdmin} />
          </TabsContent>

          <TabsContent value="paste">
            <PasteEmailsTab isOrgAdmin={isOrgAdmin} />
          </TabsContent>

          <TabsContent value="csv">
            <CsvUploadTab isOrgAdmin={isOrgAdmin} />
          </TabsContent>

          <TabsContent value="excel">
            <ExcelUploadTab isOrgAdmin={isOrgAdmin} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

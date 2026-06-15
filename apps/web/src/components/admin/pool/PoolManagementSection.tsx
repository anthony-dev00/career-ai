"use client";

import { useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdjustDialog } from "./AdjustDialog";
import { PoolAnalyticsTab } from "./PoolAnalyticsTab";
import { PoolMembersTab } from "./PoolMembersTab";
import { PoolSettingsTab } from "./PoolSettingsTab";
import { PoolSummaryCard } from "./PoolSummaryCard";
import { TopUpDialog } from "./TopUpDialog";

interface PoolManagementSectionProps {
  orgId: string;
  organizationName?: string;
}

export function PoolManagementSection({ orgId, organizationName }: PoolManagementSectionProps) {
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  return (
    <div className="space-y-6">
      <PoolSummaryCard
        orgId={orgId}
        onTopUp={() => setTopUpOpen(true)}
        onAdjust={() => setAdjustOpen(true)}
      />

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <PoolMembersTab orgId={orgId} organizationName={organizationName} />
        </TabsContent>
        <TabsContent value="analytics">
          <PoolAnalyticsTab orgId={orgId} />
        </TabsContent>
        <TabsContent value="settings">
          <PoolSettingsTab orgId={orgId} />
        </TabsContent>
      </Tabs>

      <TopUpDialog orgId={orgId} open={topUpOpen} onOpenChange={setTopUpOpen} />
      <AdjustDialog orgId={orgId} open={adjustOpen} onOpenChange={setAdjustOpen} />
    </div>
  );
}

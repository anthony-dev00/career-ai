"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Pencil, Check, X, Building2, Calendar, CreditCard, Globe, Users, Coins } from "lucide-react";
import { toast } from "sonner";
import { playError, playSuccess } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { COMMON_TIMEZONES } from "@/lib/curriculum/constants";

interface OrgSettings {
  id: string;
  name: string;
  slug: string;
  billingModel: string;
  tokenStartDate: string;
  tokenEndDate: string | null;
  tokensMonthly: number;
  creditPool: { creditsTotal: number; creditsUsed: number; bonusCredits: number } | null;
  timezone: string;
  memberCount: number;
  pendingInviteCount: number;
  createdAt: string;
}

interface SettingsClientProps {
  settings: OrgSettings;
}

function formatDate(iso: string, timeZone = "UTC") {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone,
  });
}

export function SettingsClient({ settings: initial }: SettingsClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "organization";

  const [settings, setSettings] = React.useState(initial);
  const [editing, setEditing] = React.useState(false);
  const [nameValue, setNameValue] = React.useState(initial.name);
  const [saving, setSaving] = React.useState(false);
  const [editingTimezone, setEditingTimezone] = React.useState(false);
  const [timezoneValue, setTimezoneValue] = React.useState(initial.timezone);
  const [savingTimezone, setSavingTimezone] = React.useState(false);

  function handleTabChange(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "organization") {
      params.delete("tab");
    } else {
      params.set("tab", value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  async function handleSave() {
    if (saving) return;
    const trimmed = nameValue.trim();
    if (trimmed.length < 2) {
      playError();
      toast.error("Name must be at least 2 characters");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/curriculum/manage/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update name");
        return;
      }
      setSettings((prev) => ({ ...prev, name: data.data.name }));
      setEditing(false);
      playSuccess();
      toast.success("Organization name updated");
    } catch {
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setNameValue(settings.name);
    setEditing(false);
  }

  async function handleSaveTimezone() {
    if (savingTimezone) return;
    setSavingTimezone(true);
    try {
      const res = await fetch("/api/curriculum/manage/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: timezoneValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update timezone");
        return;
      }
      setSettings((prev) => ({ ...prev, timezone: data.data.timezone }));
      setEditingTimezone(false);
      playSuccess();
      toast.success("Timezone updated");
    } catch {
      toast.error("Something went wrong");
    } finally {
      setSavingTimezone(false);
    }
  }

  function handleCancelTimezone() {
    setTimezoneValue(settings.timezone);
    setEditingTimezone(false);
  }

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Settings")}
        title="Settings"
        description="Organization information and configuration."
      />

      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="organization">Organization</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
        </TabsList>

        <TabsContent value="organization" className="mt-4 space-y-4">
          {/* Org Info Card */}
          <div className="rounded-xl border border-border bg-white shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1">
                {editing ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={nameValue}
                      onChange={(e) => setNameValue(e.target.value)}
                      className="max-w-xs h-9"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSave();
                        if (e.key === "Escape") handleCancel();
                      }}
                    />
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleSave} disabled={saving} aria-label="Save name">
                      <Check className="h-4 w-4 text-emerald-600" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleCancel} disabled={saving} aria-label="Cancel editing">
                      <X className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{settings.name}</h2>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(true)} aria-label="Edit name">
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                )}
                <p className="text-sm text-muted-foreground">{settings.slug}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="flex items-center gap-3">
                <Globe className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">Timezone</p>
                  {editingTimezone ? (
                    <div className="flex items-center gap-2 mt-0.5">
                      <Select value={timezoneValue} onValueChange={setTimezoneValue}>
                        <SelectTrigger className="max-w-[220px] h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COMMON_TIMEZONES.map((tz) => (
                            <SelectItem key={tz} value={tz}>
                              {tz.replace(/_/g, " ")}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleSaveTimezone} disabled={savingTimezone} aria-label="Save timezone">
                        <Check className="h-4 w-4 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleCancelTimezone} disabled={savingTimezone} aria-label="Cancel timezone edit">
                        <X className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{settings.timezone}</p>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingTimezone(true)} aria-label="Edit timezone">
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Created</p>
                  <p className="text-sm font-medium">{formatDate(settings.createdAt)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Membership Summary Card */}
          <div className="rounded-xl border border-border bg-white shadow-sm p-6">
            <div className="flex items-center gap-3 mb-4">
              <Users className="h-5 w-5 text-muted-foreground" />
              <h3 className="font-semibold">Membership</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-2xl font-semibold">{settings.memberCount}</p>
                <p className="text-sm text-muted-foreground">Active members</p>
              </div>
              <div>
                <p className="text-2xl font-semibold">{settings.pendingInviteCount}</p>
                <p className="text-sm text-muted-foreground">Pending invites</p>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="billing" className="mt-4 space-y-4">
          <div className="rounded-xl border border-border bg-white shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-3 mb-2">
              <CreditCard className="h-5 w-5 text-muted-foreground" />
              <h3 className="font-semibold">Billing Details</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Billing Model</p>
                <Badge variant="secondary">{settings.billingModel}</Badge>
              </div>

              <div>
                {settings.billingModel === "POOLED" ? (
                  settings.creditPool ? (
                    <>
                      <p className="text-xs text-muted-foreground mb-1">Pool Usage</p>
                      <div className="flex items-center gap-2">
                        <Coins className="h-4 w-4 text-muted-foreground" />
                        <p className="text-sm font-medium">
                          {settings.creditPool.creditsUsed.toLocaleString()} /{" "}
                          {(settings.creditPool.creditsTotal + settings.creditPool.bonusCredits).toLocaleString()} Thorne Tokens
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground mb-1">Pool Usage</p>
                      <div className="flex items-center gap-2">
                        <Coins className="h-4 w-4 text-muted-foreground" />
                        <p className="text-sm font-medium text-muted-foreground">No pool configured</p>
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground mb-1">Monthly Token Allowance</p>
                    <div className="flex items-center gap-2">
                      <Coins className="h-4 w-4 text-muted-foreground" />
                      <p className="text-sm font-medium">{settings.tokensMonthly.toLocaleString()} tokens / month</p>
                    </div>
                  </>
                )}
              </div>

              <div>
                <p className="text-xs text-muted-foreground mb-1">Contract Start</p>
                <p className="text-sm font-medium">{formatDate(settings.tokenStartDate, settings.timezone)}</p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground mb-1">Contract End</p>
                <p className="text-sm font-medium">
                  {settings.tokenEndDate ? formatDate(settings.tokenEndDate, settings.timezone) : (
                    <span className="text-emerald-600">Ongoing</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

import * as React from "react";
import {
  Controller,
  type Control,
  useForm,
} from "react-hook-form";
import {
  AlertCircle,
  Bell,
  CreditCard,
  Loader2,
  Save,
  User,
} from "lucide-react";
import toast from "react-hot-toast";

import { LinkedIdentitiesCard } from "@/components/settings/linked-identities-card";
import { AccountMigrationCard } from "@/components/settings/account-migration-card";
import { useOrganizations } from "@/components/providers/organizations-provider";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  NotificationPreferences,
  Subscription,
  UpdateUserSettingsPayload,
  UserSettings,
} from "@/types/settings";
import { signOut } from "@/lib/auth/client";

type AccountFormValues = Pick<
  UserSettings,
  | "name"
  | "phone"
  | "location"
  | "timezone"
  | "currentRole"
  | "currentCompany"
  | "website"
  | "linkedinUrl"
  | "bio"
>;

type NotificationsFormValues = {
  emailSessionReminders: boolean;
  emailWeeklySummary: boolean;
  emailProductUpdates: boolean;
  pushSessionReminders: boolean;
  pushProgressUpdates: boolean;
};

const defaultNotificationPreferences: NotificationPreferences = {
  email: {
    sessionReminders: true,
    weeklySummary: true,
    productUpdates: false,
  },
  push: {
    sessionReminders: false,
    progressUpdates: true,
  },
};

const toNullableString = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
};

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value / 100);

interface SettingsSectionProps {
  subscription?: Subscription | undefined;
}

export function SettingsSection({ subscription }: SettingsSectionProps = {}) {
  const [settings, setSettings] = React.useState<UserSettings | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState({
    account: false,
    notifications: false,
  });

  const accountForm = useForm<AccountFormValues>({
    defaultValues: {
      name: "",
      phone: "",
      location: "",
      timezone: "",
      currentRole: "",
      currentCompany: "",
      website: "",
      linkedinUrl: "",
      bio: "",
    },
  });

  const notificationsForm = useForm<NotificationsFormValues>({
    defaultValues: {
      emailSessionReminders:
        defaultNotificationPreferences.email.sessionReminders,
      emailWeeklySummary:
        defaultNotificationPreferences.email.weeklySummary,
      emailProductUpdates:
        defaultNotificationPreferences.email.productUpdates,
      pushSessionReminders:
        defaultNotificationPreferences.push.sessionReminders,
      pushProgressUpdates:
        defaultNotificationPreferences.push.progressUpdates,
    },
  });

  const loadSettings = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/user/settings");
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "Unable to load settings");
      }
      const data = (await response.json()) as UserSettings;
      const notificationPreferences = {
        email: {
          ...defaultNotificationPreferences.email,
          ...(data.notificationPreferences?.email ?? {}),
        },
        push: {
          ...defaultNotificationPreferences.push,
          ...(data.notificationPreferences?.push ?? {}),
        },
      };
      setSettings({
        ...data,
        notificationPreferences,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading settings."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSignOut = React.useCallback(async () => {
    setSigningOut(true);
    try {
      await signOut({ callbackUrl: "/" });
    } catch {
      toast.error("Unable to sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }, []);

  React.useEffect(() => {
    if (!settings) {
      return;
    }

    accountForm.reset({
      name: settings.name,
      phone: settings.phone,
      location: settings.location,
      timezone: settings.timezone,
      currentRole: settings.currentRole,
      currentCompany: settings.currentCompany,
      website: settings.website,
      linkedinUrl: settings.linkedinUrl,
      bio: settings.bio,
    });

    notificationsForm.reset({
      emailSessionReminders:
        settings.notificationPreferences.email.sessionReminders,
      emailWeeklySummary:
        settings.notificationPreferences.email.weeklySummary,
      emailProductUpdates:
        settings.notificationPreferences.email.productUpdates,
      pushSessionReminders:
        settings.notificationPreferences.push.sessionReminders,
      pushProgressUpdates:
        settings.notificationPreferences.push.progressUpdates,
    });
  }, [settings, accountForm, notificationsForm]);

  const saveSettings = React.useCallback(
    async (
      payload: UpdateUserSettingsPayload,
      context: keyof typeof saving,
      successMessage: string
    ) => {
      setSaving((prev) => ({ ...prev, [context]: true }));
      try {
        const response = await fetch("/api/user/settings", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(data?.error ?? "Failed to save settings");
        }

        toast.success(successMessage);
        return true;
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Something went wrong while saving."
        );
        return false;
      } finally {
        setSaving((prev) => ({ ...prev, [context]: false }));
      }
    },
    []
  );

  const handleAccountSubmit = accountForm.handleSubmit(async (values) => {
    const sanitizedValues: AccountFormValues = {
      name: values.name.trim(),
      phone: values.phone.trim(),
      location: values.location.trim(),
      timezone: values.timezone.trim(),
      currentRole: values.currentRole.trim(),
      currentCompany: values.currentCompany.trim(),
      website: values.website.trim(),
      linkedinUrl: values.linkedinUrl.trim(),
      bio: values.bio.trim(),
    };

    const payload: UpdateUserSettingsPayload = {
      name: toNullableString(sanitizedValues.name),
      phone: toNullableString(sanitizedValues.phone),
      location: toNullableString(sanitizedValues.location),
      timezone: toNullableString(sanitizedValues.timezone),
      currentRole: toNullableString(sanitizedValues.currentRole),
      currentCompany: toNullableString(sanitizedValues.currentCompany),
      website: toNullableString(sanitizedValues.website),
      linkedinUrl: toNullableString(sanitizedValues.linkedinUrl),
      bio: toNullableString(sanitizedValues.bio),
    };

    const success = await saveSettings(
      payload,
      "account",
      "Account details updated"
    );
    if (success) {
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              ...sanitizedValues,
            }
          : prev
      );
    }
  });

  const handleNotificationsSubmit = notificationsForm.handleSubmit(
    async (values) => {
      const notificationPreferences: NotificationPreferences = {
        email: {
          sessionReminders: values.emailSessionReminders,
          weeklySummary: values.emailWeeklySummary,
          productUpdates: values.emailProductUpdates,
        },
        push: {
          sessionReminders: values.pushSessionReminders,
          progressUpdates: values.pushProgressUpdates,
        },
      };

      const success = await saveSettings(
        { notificationPreferences },
        "notifications",
        "Notification preferences updated"
      );

      if (success) {
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                notificationPreferences,
              }
            : prev
        );
      }
    }
  );

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading your settings...
        </div>
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Unable to load settings
            </CardTitle>
            <CardDescription>{error ?? "Please try again."}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-end">
            <Button onClick={() => loadSettings()}>Try again</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-6 p-4 md:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground">
            Manage your account details, notifications, and billing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3">
            <Avatar className="h-12 w-12">
              <AvatarImage
                src={settings.image ?? undefined}
                alt={settings.name || "Profile"}
              />
              <AvatarFallback>
                {settings.name ? settings.name.charAt(0).toUpperCase() : "U"}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium">{settings.name || "Your account"}</p>
              <p className="text-sm text-muted-foreground">{settings.email}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </div>

      {subscription ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Plan: {subscription.planName}</CardTitle>
                <CardDescription>
                  {subscription.cancelAtPeriodEnd
                    ? "Cancels at end of period"
                    : "Renews automatically"}
                </CardDescription>
              </div>
            </div>
            <div className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{formatPrice(subscription.price)}</span>
              <span className="ml-2 text-muted-foreground">
                · Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </span>
            </div>
          </CardHeader>
        </Card>
      ) : null}

      <Tabs defaultValue="account" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>

        <TabsContent value="account">
          <form onSubmit={handleAccountSubmit} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  Personal details
                </CardTitle>
                <CardDescription>
                  Keep your contact information and profile up to date.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full name</Label>
                    <Input id="name" {...accountForm.register("name")} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" value={settings.email} disabled />
                    <p className="text-xs text-muted-foreground">
                      Email is managed through Google sign-in.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      placeholder="+1 (555) 123-4567"
                      {...accountForm.register("phone")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="location">Location</Label>
                    <Input
                      id="location"
                      placeholder="City, Country"
                      {...accountForm.register("location")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="currentRole">Current role</Label>
                    <Input
                      id="currentRole"
                      placeholder="Product Manager"
                      {...accountForm.register("currentRole")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="currentCompany">Company</Label>
                    <Input
                      id="currentCompany"
                      placeholder="Company name"
                      {...accountForm.register("currentCompany")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="website">Personal website</Label>
                    <Input
                      id="website"
                      placeholder="https://example.com"
                      {...accountForm.register("website")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="linkedinUrl">LinkedIn</Label>
                    <Input
                      id="linkedinUrl"
                      placeholder="https://linkedin.com/in/username"
                      {...accountForm.register("linkedinUrl")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Input
                      id="timezone"
                      placeholder="e.g. America/New_York"
                      {...accountForm.register("timezone")}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="bio">Bio</Label>
                    <Textarea
                      id="bio"
                      rows={4}
                      className="border-2 border-gray"
                      placeholder="Tell us about your background, goals, or anything you'd like us to know."
                      {...accountForm.register("bio")}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" disabled={saving.account}>
                    {saving.account ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" />
                        Save changes
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="notifications">
          <form onSubmit={handleNotificationsSubmit} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-primary" />
                  Notification preferences
                </CardTitle>
                <CardDescription>
                  Choose how you’d like to stay informed about sessions,
                  analyses, and updates.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Email notifications
                  </h3>
                  <div className="space-y-3">
                    <NotificationToggle
                      label="Session reminders"
                      description="Get reminders for coaching sessions or scheduled simulations."
                      control={notificationsForm.control}
                      name="emailSessionReminders"
                    />
                    <NotificationToggle
                      label="Weekly progress summary"
                      description="Receive a weekly digest of progress, insights, and recommended next steps."
                      control={notificationsForm.control}
                      name="emailWeeklySummary"
                    />
                    <NotificationToggle
                      label="Product updates"
                      description="Be the first to know about new features, improvements, and announcements."
                      control={notificationsForm.control}
                      name="emailProductUpdates"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Push & in-app
                  </h3>
                  <div className="space-y-3">
                    <NotificationToggle
                      label="Session notifications"
                      description="Get notified when a simulation or coaching session is ready."
                      control={notificationsForm.control}
                      name="pushSessionReminders"
                    />
                    <NotificationToggle
                      label="Progress alerts"
                      description="Get quick updates when analyses finish processing."
                      control={notificationsForm.control}
                      name="pushProgressUpdates"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving.notifications}>
                    {saving.notifications ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" />
                        Save changes
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        <TabsContent value="security">
          <SecurityTabContent />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SecurityTabContent() {
  const { organizations } = useOrganizations();
  const orgName =
    organizations.length > 0 && organizations[0].name
      ? organizations[0].name
      : "your organization";

  return (
    <div className="space-y-6">
      <LinkedIdentitiesCard />
      <AccountMigrationCard orgName={orgName} />
    </div>
  );
}

function NotificationToggle({
  label,
  description,
  control,
  name,
}: {
  label: string;
  description: string;
  control: Control<NotificationsFormValues>;
  name: keyof NotificationsFormValues;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <div className="flex items-center justify-between rounded-lg border border-border p-4">
          <div>
            <p className="font-medium">{label}</p>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <Switch checked={field.value} onCheckedChange={field.onChange} />
        </div>
      )}
    />
  );
}

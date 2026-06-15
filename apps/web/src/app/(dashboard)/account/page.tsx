"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Avatar,
  Button,
  Checkbox,
  Heading,
  Spinner,
  Text,
  TextArea,
  TextInput,
  View,
} from "@instructure/ui";
import type {
  NotificationPreferences,
  UserSettings,
} from "@/types/settings";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSoundPrefs } from "@/hooks/useSoundPrefs";
import { playClick, playToggle, playSuccess } from "@/lib/sound";

/**
 * Canvas-style student account page.
 *
 * Everything the single `Save changes` button persists lives inside ONE card,
 * broken up by section headers + a thin divider so the form reads as a single
 * coherent surface (matches the reference Canvas profile page). The
 * `Onboarding tour` block stays in its own card because it has an independent
 * action button.
 *
 * Fields are scoped to what we actually persist (User.name, User.image,
 * UserProfile.* — see Prisma schema). The endpoints already exist at
 * /api/user/settings and /api/user/avatar.
 */
export default function AccountPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { muted, volume, setMuted, setVolume } = useSoundPrefs();

  // ── Load ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/user/settings", { cache: "no-store" });
        if (!res.ok) throw new Error("Could not load your account settings.");
        const data = (await res.json()) as UserSettings;
        if (!cancelled) setSettings(data);
      } catch (e) {
        if (!cancelled)
          setLoadError(e instanceof Error ? e.message : "Failed to load settings.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Save ─────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!settings) return;
    setSaving(true);
    const toastId = toast.loading("Saving your changes…");
    try {
      const res = await fetch("/api/user/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: settings.name || null,
          phone: settings.phone || null,
          location: settings.location || null,
          website: settings.website || null,
          linkedinUrl: settings.linkedinUrl || null,
          currentRole: settings.currentRole || null,
          currentCompany: settings.currentCompany || null,
          bio: settings.bio || null,
          timezone: settings.timezone || null,
          notificationPreferences: settings.notificationPreferences,
        }),
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(detail?.error ?? "Could not save your changes.");
      }
      playSuccess();
      toast.success("Saved.", { id: toastId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save.", {
        id: toastId,
      });
    } finally {
      setSaving(false);
    }
  }, [settings]);

  // ── Avatar ───────────────────────────────────────────────────────────────
  const handlePickFile = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleAvatarUpload = useCallback(async (file: File) => {
    setUploadingAvatar(true);
    const toastId = toast.loading("Uploading photo…");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/user/avatar", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(detail?.error ?? "Could not upload the image.");
      }
      const { image } = (await res.json()) as { image: string | null };
      setSettings((prev) =>
        prev
          ? { ...prev, image: image ? `${image}?t=${Date.now()}` : null }
          : prev,
      );
      playSuccess();
      toast.success("Photo updated.", { id: toastId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to upload.", {
        id: toastId,
      });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, []);

  const handleAvatarRemove = useCallback(async () => {
    setUploadingAvatar(true);
    const toastId = toast.loading("Removing photo…");
    try {
      const res = await fetch("/api/user/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remove: true }),
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(detail?.error ?? "Could not remove the photo.");
      }
      setSettings((prev) => (prev ? { ...prev, image: null } : prev));
      playSuccess();
      toast.success("Photo removed.", { id: toastId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove photo.", {
        id: toastId,
      });
    } finally {
      setUploadingAvatar(false);
    }
  }, []);

  // ── Restart tour ─────────────────────────────────────────────────────────
  const handleRestartTour = useCallback(async () => {
    setRestarting(true);
    try {
      const res = await fetch("/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      });
      if (res.ok) {
        router.push("/dashboard");
        return;
      }
      toast.error("Could not restart the tour. Please try again.");
    } catch {
      toast.error("Could not restart the tour. Please try again.");
    } finally {
      setRestarting(false);
    }
  }, [router]);

  // ── Field helpers ────────────────────────────────────────────────────────
  const setField = <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  };
  const setNotificationPref = (
    bucket: keyof NotificationPreferences,
    key: string,
    value: boolean,
  ) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notificationPreferences: {
          ...prev.notificationPreferences,
          [bucket]: {
            ...prev.notificationPreferences[bucket],
            [key]: value,
          },
        } as NotificationPreferences,
      };
    });
  };

  // ── Render ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View as="div" padding="x-large" textAlign="center">
        <Spinner renderTitle="Loading account" size="medium" />
      </View>
    );
  }

  if (!settings) {
    return (
      <View as="div" padding="large" maxWidth="48rem" margin="0 auto">
        <Heading level="h1">Account</Heading>
        <View as="div" margin="medium 0 0 0">
          <Text color="danger">
            {loadError ?? "Could not load your account."}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View
      as="div"
      padding="x-large large"
      style={{ maxWidth: "62rem", margin: "0 auto" }}
    >
      {/* Page header */}
      <Heading level="h1" as="h1" margin="0 0 xx-small 0">
        Account
      </Heading>
      <Text size="medium" color="secondary">
        Update how you appear across the platform. Saved everywhere that shows
        your name, contact details, or notification preferences.
      </Text>

      {/* One settings card — section headers + dividers + single save bar. */}
      <View
        as="section"
        display="block"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="large"
        shadow="resting"
        margin="medium 0 0 0"
        overflowX="hidden"
        overflowY="hidden"
      >
        {/* IDENTITY ───────────────────────────────────────────────────────── */}
        <FormSection
          eyebrow="Profile"
          title="Identity"
          description="How you show up to your teachers and classmates."
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              marginBottom: 20,
            }}
          >
            <Avatar
              name={settings.name || settings.email}
              src={settings.image ?? undefined}
              size="x-large"
            />
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}
              >
                <Button
                  color="secondary"
                  size="small"
                  onClick={handlePickFile}
                  interaction={uploadingAvatar ? "disabled" : "enabled"}
                >
                  {uploadingAvatar
                    ? "Uploading…"
                    : settings.image
                      ? "Change photo"
                      : "Upload photo"}
                </Button>
                {settings.image && (
                  <Button
                    color="danger"
                    size="small"
                    withBackground={false}
                    onClick={handleAvatarRemove}
                    interaction={uploadingAvatar ? "disabled" : "enabled"}
                  >
                    Remove
                  </Button>
                )}
                <Text size="x-small" color="secondary">
                  PNG, JPEG, WebP, or GIF · 5&nbsp;MB max
                </Text>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAvatarUpload(f);
                }}
              />
            </div>
          </div>
          <FieldRow>
            <TextInput
              renderLabel="Display name"
              value={settings.name}
              onChange={(_e, v) => setField("name", v)}
              placeholder="e.g. Alex Johnson"
            />
            <TextInput
              renderLabel="Email"
              value={settings.email}
              interaction="readonly"
              messages={[
                { type: "hint", text: "Managed by your sign-in account." },
              ]}
            />
          </FieldRow>
        </FormSection>

        <Divider />

        {/* ABOUT YOU ──────────────────────────────────────────────────────── */}
        <FormSection
          eyebrow="Profile"
          title="About you"
          description="Optional details that personalise your Resume Builder, simulations, and reports."
        >
          <FieldRow>
            <TextInput
              renderLabel="Phone"
              value={settings.phone}
              onChange={(_e, v) => setField("phone", v)}
              placeholder="e.g. +1 555 555 5555"
            />
            <TextInput
              renderLabel="Location"
              value={settings.location}
              onChange={(_e, v) => setField("location", v)}
              placeholder="e.g. Houston, TX"
            />
          </FieldRow>
          <FieldRow>
            <TimezoneSelect
              value={settings.timezone}
              onChange={(v) => setField("timezone", v)}
            />
            <TextInput
              renderLabel="Website"
              value={settings.website}
              onChange={(_e, v) => setField("website", v)}
              placeholder="https://"
            />
          </FieldRow>
          <FieldRow>
            <TextInput
              renderLabel="LinkedIn URL"
              value={settings.linkedinUrl}
              onChange={(_e, v) => setField("linkedinUrl", v)}
              placeholder="https://linkedin.com/in/…"
            />
            <TextInput
              renderLabel="Current role"
              value={settings.currentRole}
              onChange={(_e, v) => setField("currentRole", v)}
              placeholder="e.g. High school senior"
            />
          </FieldRow>
          <FieldRow>
            <TextInput
              renderLabel="Current company / school"
              value={settings.currentCompany}
              onChange={(_e, v) => setField("currentCompany", v)}
              placeholder="e.g. Lamar High School"
            />
            <span />
          </FieldRow>
          <TextArea
            label="Short bio"
            value={settings.bio}
            onChange={(e) => setField("bio", e.target.value)}
            placeholder="A sentence or two about you. Used as a default summary in your resume."
            height="120px"
            maxHeight="240px"
          />
        </FormSection>

        <Divider />

        {/* NOTIFICATIONS ──────────────────────────────────────────────────── */}
        <FormSection
          eyebrow="Communication"
          title="Notifications"
          description="Choose how the platform reaches out about your progress."
        >
          <NotificationGroup
            label="Email"
            items={[
              {
                key: "sessionReminders",
                label: "Session reminders",
                checked:
                  settings.notificationPreferences.email.sessionReminders,
              },
              {
                key: "weeklySummary",
                label: "Weekly progress summary",
                checked: settings.notificationPreferences.email.weeklySummary,
              },
              {
                key: "productUpdates",
                label: "Product updates",
                checked: settings.notificationPreferences.email.productUpdates,
              },
            ]}
            onToggle={(k, v) => setNotificationPref("email", k, v)}
          />
          <NotificationGroup
            label="Push"
            items={[
              {
                key: "sessionReminders",
                label: "Session reminders",
                checked: settings.notificationPreferences.push.sessionReminders,
              },
              {
                key: "progressUpdates",
                label: "Progress updates",
                checked: settings.notificationPreferences.push.progressUpdates,
              },
            ]}
            onToggle={(k, v) => setNotificationPref("push", k, v)}
          />
        </FormSection>

        <Divider />

        {/* SOUND ──────────────────────────────────────────────────────────── */}
        <FormSection
          eyebrow="Preferences"
          title="Sound"
          description="Interface sounds for button taps, recording cues, and score reveals. Saved automatically."
          last
        >
          <Checkbox
            label="Mute all sounds"
            checked={muted}
            onChange={(e) => setMuted(e.target.checked)}
          />
          {!muted && (
            <div style={{ marginTop: 16 }}>
              <label
                htmlFor="sound-volume"
                style={{
                  display: "block",
                  fontSize: 14,
                  fontWeight: 500,
                  marginBottom: 6,
                }}
              >
                Volume
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <input
                  id="sound-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(volume * 100)}
                  onChange={(e) => setVolume(Number(e.target.value) / 100)}
                  style={{
                    flex: 1,
                    accentColor: "var(--ic-brand-button--primary-bgd, #0770A3)",
                    cursor: "pointer",
                  }}
                />
                <span
                  style={{
                    fontSize: 13,
                    color: "#6B7280",
                    minWidth: 36,
                    textAlign: "right",
                  }}
                >
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>
          )}
        </FormSection>

        {/* Save bar inside the same card, with a soft top border + tinted bg. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 12,
            padding: "16px 28px",
            borderTop: "1px solid #E5E7EB",
            background: "#F8FAFC",
          }}
        >
          <Button
            color="primary"
            onClick={handleSave}
            interaction={saving ? "disabled" : "enabled"}
          >
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </View>

      {/* Onboarding tour — independent action, its own card. */}
      <View
        as="section"
        display="block"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="large"
        shadow="resting"
        padding="medium large"
        margin="medium 0 large 0"
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 24,
            flexWrap: "wrap",
          }}
        >
          <div style={{ minWidth: 0, flex: "1 1 auto" }}>
            <Heading level="h3" as="h2" margin="0 0 xx-small 0">
              Onboarding tour
            </Heading>
            <Text size="small" color="secondary">
              Replay the introductory tour that points out key features on your
              dashboard.
            </Text>
          </div>
          <Button
            color="secondary"
            onClick={handleRestartTour}
            interaction={restarting ? "disabled" : "enabled"}
          >
            {restarting ? "Restarting…" : "Restart tour"}
          </Button>
        </div>
      </View>
    </View>
  );
}

// ── Section block inside the unified settings card ──────────────────────────

function FormSection({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div style={{ padding: "28px" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          marginBottom: 20,
        }}
      >
        {eyebrow && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "#6B7280",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
            }}
          >
            {eyebrow}
          </span>
        )}
        <Heading
          level="h2"
          as="h2"
          margin="0"
          themeOverride={{ h2FontWeight: 700 }}
        >
          {title}
        </Heading>
        {description && (
          <Text size="small" color="secondary" lineHeight="default">
            {description}
          </Text>
        )}
      </div>
      {children}
    </div>
  );
}

function Divider() {
  return (
    <div
      aria-hidden="true"
      style={{ height: 1, background: "#E5E7EB", margin: "0 28px" }}
    />
  );
}

// Two-up form row — stacks on narrow viewports.
function FieldRow({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: 16,
        marginBottom: 16,
        alignItems: "start",
      }}
    >
      {children}
    </div>
  );
}

// Notification group — one label + a stack of checkboxes per bucket.
function NotificationGroup({
  label,
  items,
  onToggle,
}: {
  label: string;
  items: { key: string; label: string; checked: boolean }[];
  onToggle: (key: string, value: boolean) => void;
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: "#6B7280",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        }}
      >
        {label}
      </span>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          marginTop: 8,
        }}
      >
        {items.map((it) => (
          <Checkbox
            key={it.key}
            label={it.label}
            checked={it.checked}
            onChange={(e) => {
              playToggle(e.target.checked);
              onToggle(it.key, e.target.checked);
            }}
          />
        ))}
      </div>
    </div>
  );
}

const TIMEZONE_OPTIONS: { value: string; label: string }[] = (() => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] })
      .supportedValuesOf("timeZone")
      .map((tz) => ({ value: tz, label: tz.replace(/_/g, " ") }));
  } catch {
    return [];
  }
})();

function TimezoneSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const selected = TIMEZONE_OPTIONS.find((o) => o.value === value);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}>
      <label
        style={{
          fontSize: "1rem",
          fontWeight: 700,
          color: "#2d3b45",
          lineHeight: 1.125,
        }}
      >
        Timezone
      </label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              height: "2.375rem",
              padding: "0 0.75rem",
              border: "1px solid #c7cdd1",
              borderRadius: 3,
              fontSize: "1rem",
              color: selected ? "#2d3b45" : "#8b969e",
              background: "#fff",
              width: "100%",
              cursor: "pointer",
              outline: "none",
              fontFamily: "inherit",
              textAlign: "left",
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "#0770a3";
              e.currentTarget.style.boxShadow = "0 0 0 2px #0770a340";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "#c7cdd1";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {selected ? selected.label : "Select a timezone…"}
            </span>
            <ChevronsUpDown style={{ width: 14, height: 14, opacity: 0.45, flexShrink: 0 }} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="p-0"
          style={{ width: "var(--radix-popover-trigger-width)" }}
        >
          <Command>
            <CommandInput placeholder="Search timezones…" />
            <CommandList id={listId}>
              <CommandEmpty>No timezone found.</CommandEmpty>
              <CommandGroup>
                {TIMEZONE_OPTIONS.map((tz) => (
                  <CommandItem
                    key={tz.value}
                    value={tz.label}
                    onSelect={() => {
                      playClick();
                      onChange(tz.value);
                      setOpen(false);
                    }}
                  >
                    <Check
                      style={{
                        width: 14,
                        height: 14,
                        marginRight: 6,
                        opacity: tz.value === value ? 1 : 0,
                        flexShrink: 0,
                      }}
                    />
                    {tz.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

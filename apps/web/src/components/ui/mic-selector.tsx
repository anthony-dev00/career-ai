"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronsUpDown, Mic, MicOff } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { LiveWaveform } from "@/components/ui/live-waveform";

interface AudioDevice {
  deviceId: string;
  label: string;
  groupId: string;
}

interface MicSelectorProps {
  value?: string;
  onValueChange?: (deviceId: string) => void;
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  disabled?: boolean;
  className?: string;
}

interface AudioDevicesResult {
  devices: AudioDevice[];
  loading: boolean;
  error: string | null;
  hasPermission: boolean;
  loadDevices: () => Promise<void>;
}

const cleanDeviceLabel = (label: string) =>
  label
    .replace(/\s*\(Built-in\)\s*/gi, "")
    .replace(/\s*-\s*MacBook Pro Microphone/gi, " - MacBook Mic")
    .trim();

export function useAudioDevices(): AudioDevicesResult {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState(false);

  const loadDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setError("Media devices are not supported in this environment.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      await navigator.mediaDevices.getUserMedia({ audio: true });
      setHasPermission(true);

      const mediaDevices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = mediaDevices
        .filter((device) => device.kind === "audioinput")
        .map((device) => ({
          deviceId: device.deviceId,
          label: cleanDeviceLabel(
            device.label || `Microphone ${device.deviceId.slice(0, 6)}`,
          ),
          groupId: device.groupId,
        }));

      setDevices(audioInputs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load devices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();

    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      return;
    }

    const handleChange = () => {
      void loadDevices();
    };

    navigator.mediaDevices.addEventListener("devicechange", handleChange);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", handleChange);
    };
  }, [loadDevices]);

  return { devices, loading, error, hasPermission, loadDevices };
}

export function MicSelector({
  value,
  onValueChange,
  muted,
  onMutedChange,
  disabled,
  className,
}: MicSelectorProps) {
  const [internalValue, setInternalValue] = useState(value ?? "");
  const [internalMuted, setInternalMuted] = useState(muted ?? false);
  const [open, setOpen] = useState(false);

  const { devices, loading, error, hasPermission, loadDevices } = useAudioDevices();

  const selectedDevice = useMemo(() => {
    const selectedId = value ?? internalValue;
    return devices.find((device) => device.deviceId === selectedId) ?? null;
  }, [devices, internalValue, value]);

  const isMuted = muted ?? internalMuted;
  const previewActive =
    hasPermission && !isMuted && Boolean(selectedDevice?.deviceId) && !disabled;

  useEffect(() => {
    if (value !== undefined) {
      setInternalValue(value);
    }
  }, [value]);

  useEffect(() => {
    if (muted !== undefined) {
      setInternalMuted(muted);
    }
  }, [muted]);

  useEffect(() => {
    const selectedId = value ?? internalValue;
    if (selectedId || devices.length === 0) return;

    const fallback = devices[0]?.deviceId;
    if (!fallback) return;

    setInternalValue(fallback);
    onValueChange?.(fallback);
  }, [devices, internalValue, onValueChange, value]);

  const handleSelect = (deviceId: string) => {
    if (value === undefined) {
      setInternalValue(deviceId);
    }
    onValueChange?.(deviceId);
    setOpen(false);
  };

  const handleMutedToggle = () => {
    const next = !isMuted;
    if (muted === undefined) {
      setInternalMuted(next);
    }
    onMutedChange?.(next);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center gap-2">
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next && !hasPermission) {
              void loadDevices();
            }
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled || loading}
              className="h-12 w-full justify-between rounded-xl border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-50"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Mic className="h-4 w-4 text-[#335dd3]" />
                <span className="truncate">
                  {selectedDevice?.label ?? "Select microphone"}
                </span>
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[300px] border-slate-200 p-0">
            <Command>
              <CommandInput placeholder="Search microphone..." />
              <CommandList>
                <CommandEmpty>
                  {loading ? "Loading devices..." : "No microphone found"}
                </CommandEmpty>
                <CommandGroup>
                  {devices.map((device) => (
                    <CommandItem
                      key={device.deviceId}
                      value={device.label}
                      onSelect={() => handleSelect(device.deviceId)}
                    >
                      {device.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        <Button
          variant={isMuted ? "destructive" : "outline"}
          onClick={handleMutedToggle}
          disabled={disabled}
          className={cn(
            "h-12 shrink-0 rounded-xl border-slate-200 bg-white px-3 text-slate-700 shadow-sm",
            !isMuted && "hover:bg-slate-50",
          )}
          aria-label={isMuted ? "Unmute microphone preview" : "Mute microphone preview"}
        >
          {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
      </div>

      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="truncate pr-3">
            {selectedDevice
              ? `Preview · ${selectedDevice.label}`
              : "Waiting for microphone selection"}
          </span>
          {!hasPermission ? (
            <span className="font-medium text-rose-600">Permission needed</span>
          ) : isMuted ? (
            <span className="font-medium text-slate-500">Preview muted</span>
          ) : (
            <span className="font-medium text-emerald-600">Live</span>
          )}
        </div>
        <LiveWaveform
          active={previewActive}
          processing={false}
          mode="scrolling"
          deviceId={selectedDevice?.deviceId}
          barColor="#335dd3"
          height={40}
          className="w-full"
        />
      </div>

      {error ? <p className="text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}

"use client";

import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { Circle } from "lucide-react";

import { cn } from "@/lib/utils";
import { handleSoundPointerDown } from "@/components/ui/sound-handlers";

function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root className={cn("grid gap-2", className)} {...props} />;
}

function RadioGroupItem({
  className,
  disabled,
  onPointerDown,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "border-border/80 bg-background text-primary focus-visible:border-ring focus-visible:ring-ring/50 size-4 shrink-0 rounded-full border shadow-[var(--shadow-input)] outline-none focus-visible:ring-[3px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 dark:border-input/80 dark:bg-input/30",
        className,
      )}
      disabled={disabled}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        handleSoundPointerDown(e, { disabled: Boolean(disabled) });
      }}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="relative flex items-center justify-center">
        <Circle className="fill-primary text-primary size-2" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };

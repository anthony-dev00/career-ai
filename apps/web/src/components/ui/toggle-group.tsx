"use client";

import * as React from "react";
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group";

import { cn } from "@/lib/utils";
import { toggleVariants } from "@/components/ui/toggle";
import { handleSoundPointerDown } from "@/components/ui/sound-handlers";

function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return <ToggleGroupPrimitive.Root className={cn("flex items-center gap-2", className)} {...props} />;
}

function ToggleGroupItem({
  className,
  disabled,
  onPointerDown,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(toggleVariants(), className)}
      disabled={disabled}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        handleSoundPointerDown(e, { disabled: Boolean(disabled) });
      }}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };

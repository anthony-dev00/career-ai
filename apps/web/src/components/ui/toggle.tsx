"use client";

import * as React from "react";
import * as TogglePrimitive from "@radix-ui/react-toggle";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { playToggle } from "@/lib/sound";

const toggleVariants = cva(
  "inline-flex h-9 items-center justify-center rounded-md border text-sm font-medium transition-[background-color,border-color,color,box-shadow] hover:bg-muted/70 data-[state=on]:border-primary/70 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-none cursor-pointer disabled:pointer-events-none disabled:opacity-50 px-3",
  {
    variants: {
      variant: {
        default: "border-border/70 bg-background shadow-[var(--shadow-input)] dark:border-input/80 dark:bg-input/30",
        outline: "border-border/80 bg-background shadow-[var(--shadow-input)] dark:border-input/80 dark:bg-input/30",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Toggle({
  className,
  variant,
  disabled,
  onPressedChange,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      className={cn(toggleVariants({ variant }), className)}
      disabled={disabled}
      onPressedChange={(pressed) => {
        if (!disabled) playToggle(pressed);
        onPressedChange?.(pressed);
      }}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };

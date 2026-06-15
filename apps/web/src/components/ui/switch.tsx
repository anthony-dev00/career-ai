"use client"

import * as React from "react"
import * as SwitchPrimitive from "@radix-ui/react-switch"

import { cn } from "@/lib/utils"
import { handleSoundCheckedChange } from "@/components/ui/sound-handlers"

function Switch({
  className,
  disabled,
  onCheckedChange,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      disabled={disabled}
      onCheckedChange={(checked) => {
        handleSoundCheckedChange(checked, { disabled: Boolean(disabled) })
        onCheckedChange?.(checked)
      }}
      className={cn(
        "peer inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border transition-[background-color,border-color,box-shadow] duration-200 ease-in-out outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary/70 data-[state=checked]:bg-primary data-[state=checked]:shadow-sm data-[state=unchecked]:border-border/80 data-[state=unchecked]:bg-background data-[state=unchecked]:shadow-[var(--shadow-input)] dark:data-[state=unchecked]:border-input/80 dark:data-[state=unchecked]:bg-input/55",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block size-4 rounded-full bg-background shadow-sm ring-0 transition-all duration-200 ease-in-out data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0 data-[state=checked]:shadow-[0_0_0_2px_hsl(var(--primary)/0.15)] dark:data-[state=checked]:bg-primary-foreground"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }

import * as React from "react";

import { cn } from "@/lib/utils";

function InputGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex items-center gap-2", className)} {...props} />;
}

function InputGroupInput({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "border-border/80 focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm shadow-[var(--shadow-input)] outline-none focus-visible:ring-[3px] dark:border-input/80 dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

function InputGroupAddon({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex items-center", className)} {...props} />;
}

export { InputGroup, InputGroupAddon, InputGroupInput };

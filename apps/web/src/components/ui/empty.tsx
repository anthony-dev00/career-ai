import * as React from "react";

import { cn } from "@/lib/utils";

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-28 w-full items-center justify-center rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Empty };

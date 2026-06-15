import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav className={cn("flex items-center justify-between", className)} {...props} />;
}

function PaginationInfo({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-xs text-muted-foreground", className)} {...props} />;
}

function PaginationActions({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex items-center gap-2", className)} {...props} />;
}

function PaginationButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button size="sm" variant="outline" className={cn(className)} {...props} />;
}

export { Pagination, PaginationActions, PaginationButton, PaginationInfo };

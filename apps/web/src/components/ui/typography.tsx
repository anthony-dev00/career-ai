import { cn } from "@/lib/utils";

export function H1({ className, ...props }: React.ComponentProps<"h1">) {
  return <h1 className={cn("text-3xl font-semibold tracking-tight", className)} {...props} />;
}

export function H2({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 className={cn("text-2xl font-semibold tracking-tight", className)} {...props} />;
}

export function Text({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-sm leading-6", className)} {...props} />;
}

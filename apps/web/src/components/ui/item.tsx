import { cn } from "@/lib/utils";

export function Item({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-md border p-3", className)} {...props} />;
}

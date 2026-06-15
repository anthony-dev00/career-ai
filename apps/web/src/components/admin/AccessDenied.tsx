import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AccessDenied() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20">
      <ShieldX className="h-12 w-12 text-muted-foreground" />
      <h1 className="text-xl font-semibold">Access Denied</h1>
      <p className="text-muted-foreground">You don&apos;t have permission to access this page.</p>
      <Button asChild variant="outline">
        <Link href="/admin/dashboard">Back to Dashboard</Link>
      </Button>
    </div>
  );
}

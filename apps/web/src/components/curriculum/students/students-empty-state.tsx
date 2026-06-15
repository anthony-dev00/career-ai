import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StudentsEmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted mb-4">
        <UserPlus className="size-7 text-muted-foreground" />
      </div>
      <h3 className="text-base font-semibold text-foreground">No students yet</h3>
      <p className="mt-1 text-sm text-muted-foreground max-w-xs">
        Add students to this class so they can access the curriculum.
      </p>
      <Button className="mt-5" onClick={onAdd}>
        <UserPlus className="size-4 mr-2" />
        Add Students
      </Button>
    </div>
  );
}
"use client";

interface ReadOnlyListProps {
  value: { id: string; text: string }[];
}

export function ReadOnlyList({ value }: ReadOnlyListProps) {
  if (value.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">No items added.</p>
    );
  }
  return (
    <div className="space-y-1.5">
      {value.map((item, i) => (
        <div key={item.id} className="flex items-center gap-2">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground">
            {i + 1}
          </div>
          <span className="text-sm text-foreground">
            {item.text?.trim() || (
              <span className="italic text-muted-foreground">Empty item</span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
"use client";

interface ReadOnlyTextProps {
  value: string;
}

export function ReadOnlyText({ value }: ReadOnlyTextProps) {
  if (!value.trim()) {
    return (
      <p className="text-sm italic text-muted-foreground">No content yet.</p>
    );
  }
  return <p className="whitespace-pre-wrap text-sm text-foreground">{value}</p>;
}
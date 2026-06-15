type Props = {
  kicker: string;
  title: string;
  description: string;
};

export function StepHeader({ kicker, title, description }: Props) {
  return (
    <header className="space-y-1">
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        {kicker}
      </p>
      <h2 className="text-[20px] font-bold leading-tight tracking-[-0.4px] text-foreground">
        {title}
      </h2>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </header>
  );
}

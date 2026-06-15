import * as React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ConversationProps = React.HTMLAttributes<HTMLDivElement>;

export function Conversation({ className, ...props }: ConversationProps) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/60 bg-white shadow-sm",
        className,
      )}
      {...props}
    />
  );
}

type ConversationContentProps = React.HTMLAttributes<HTMLDivElement>;

export function ConversationContent({
  className,
  children,
  ...props
}: ConversationContentProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [children]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-slate-50/70 via-white to-slate-50 px-4 py-6",
        className,
      )}
      data-conversation-scrollable
      {...props}
    >
      {children}
      <div className="h-1 w-full" />
    </div>
  );
}

export function ConversationScrollButton({
  onClick,
}: {
  onClick?: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="pointer-events-auto rounded-full shadow-lg"
        onClick={onClick}
      >
        Scroll to latest
      </Button>
    </div>
  );
}

type MessageProps = React.HTMLAttributes<HTMLDivElement> & {
  from: "user" | "ai";
};

export function Message({ from, className, children, ...props }: MessageProps) {
  const alignment =
    from === "user"
      ? "ml-auto justify-end text-right"
      : "mr-auto justify-start text-left";

  return (
    <div
      className={cn("flex max-w-2xl items-start gap-3", alignment, className)}
      {...props}
    >
      {children}
    </div>
  );
}

type MessageContentProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: "contained" | "flat";
};

export function MessageContent({
  variant = "contained",
  className,
  children,
  ...props
}: MessageContentProps) {
  return (
    <div
      className={cn(
        "rounded-2xl px-4 py-3 text-sm shadow-sm ring-1 ring-slate-100",
        variant === "contained"
          ? "bg-white text-slate-900"
          : "bg-transparent text-slate-700",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type MessageAvatarProps = {
  src?: string;
  name: string;
  className?: string;
};

export function MessageAvatar({ src, name, className }: MessageAvatarProps) {
  return (
    <Avatar className={cn("h-8 w-8 border border-slate-200", className)}>
      <AvatarImage src={src} alt={name} />
      <AvatarFallback className="bg-slate-100 text-slate-600">
        {name.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface MarkdownContentProps {
  children: string;
  className?: string;
}

/**
 * Lightweight markdown renderer for short text fields like quiz questions,
 * option text, and explanations. Uses react-markdown with GFM support.
 *
 * Applies prose-like styling that blends with the surrounding UI —
 * inline bold/italic render seamlessly and block elements (lists, tables)
 * are kept compact.
 */
export function MarkdownContent({ children, className }: MarkdownContentProps) {
  if (!children) return null;

  return (
    <div className={cn("markdown-content", className)}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Keep everything inline-friendly by default
        p: ({ children: c }) => <span className="block">{c}</span>,
        strong: ({ children: c }) => (
          <strong className="font-semibold">{c}</strong>
        ),
        em: ({ children: c }) => <em className="italic">{c}</em>,
        del: ({ children: c }) => <del className="line-through">{c}</del>,
        pre: ({ children: c }) => (
          <pre className="my-2 overflow-x-auto rounded-lg border border-border bg-zinc-950 px-4 py-3 text-sm text-zinc-50">
            {c}
          </pre>
        ),
        code: ({ children: c, className: codeClass }) => {
          // Fenced code blocks are rendered inside <pre> with a language class
          if (codeClass) {
            return (
              <code className="font-mono whitespace-pre-wrap break-words">
                {c}
              </code>
            );
          }
          // Inline code
          return (
            <code className="rounded bg-muted px-1 py-0.5 text-[0.9em] font-mono">
              {c}
            </code>
          );
        },
        ul: ({ children: c }) => (
          <ul className="mt-1.5 list-disc pl-5 space-y-0.5">{c}</ul>
        ),
        ol: ({ children: c }) => (
          <ol className="mt-1.5 list-decimal pl-5 space-y-0.5">{c}</ol>
        ),
        li: ({ children: c }) => <li>{c}</li>,
        a: ({ href, children: c }) => (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2 hover:text-primary/80"
          >
            {c}
          </a>
        ),
        blockquote: ({ children: c }) => (
          <blockquote className="mt-1.5 border-l-2 border-muted-foreground/30 pl-3 italic text-muted-foreground">
            {c}
          </blockquote>
        ),
        // ─── Tables ────────────────────────────────────────────────
        table: ({ children: c }) => (
          <div className="my-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-sm">{c}</table>
          </div>
        ),
        thead: ({ children: c }) => (
          <thead className="bg-muted/50 border-b border-border">{c}</thead>
        ),
        tbody: ({ children: c }) => <tbody>{c}</tbody>,
        tr: ({ children: c }) => (
          <tr className="border-b border-border last:border-b-0">{c}</tr>
        ),
        th: ({ children: c }) => (
          <th className="border-r border-border last:border-r-0 px-3 py-2 text-left font-semibold text-foreground">
            {c}
          </th>
        ),
        td: ({ children: c }) => (
          <td className="border-r border-border last:border-r-0 px-3 py-2 text-left text-foreground">
            {c}
          </td>
        ),
        // ─── Headings inside questions ─────────────────────────────
        h1: ({ children: c }) => (
          <span className="block mt-3 mb-1 text-base font-bold text-foreground">{c}</span>
        ),
        h2: ({ children: c }) => (
          <span className="block mt-3 mb-1 text-base font-semibold text-foreground">{c}</span>
        ),
        h3: ({ children: c }) => (
          <span className="block mt-2 mb-1 text-sm font-semibold text-foreground">{c}</span>
        ),
        hr: () => <hr className="my-3 border-border" />,
      }}
    >
      {children}
    </ReactMarkdown>
    </div>
  );
}

import React from "react";
import { Loader2, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Avatar, Flex, Text, View } from "@instructure/ui";
import type { HintEvent } from "@/types/interactions";

import type { ConversationMessage } from "../types";

interface TranscriptListProps {
  personaName: string;
  messages: ConversationMessage[];
  awaitingAgent: boolean;
  agentReplying: boolean;
  title: string;
  hint: HintEvent | null;
  /** When true, render a subtle inline "Generating hints…" indicator in
   * the sticky header — no separate banner block above/below. */
  hintGenerating?: boolean;
  scrollViewportRef: React.RefObject<HTMLDivElement | null>;
  focusedMessageId?: string | null;
}

/**
 * Live transcript — chat-style bubbles. InstUI doesn't have a chat
 * primitive, so we keep the custom bubble palette (emerald for the
 * user, neutral for the persona) but the surrounding chrome (panel
 * card, sticky header, hint footer, Avatar) is InstUI-driven.
 */
export function TranscriptList({
  personaName,
  messages,
  awaitingAgent,
  agentReplying,
  title,
  hint,
  hintGenerating = false,
  scrollViewportRef,
  focusedMessageId,
}: TranscriptListProps) {
  const messageRefs = React.useRef(new Map<string, HTMLDivElement>());

  React.useEffect(() => {
    if (!focusedMessageId) {
      return;
    }
    const node = messageRefs.current.get(focusedMessageId);
    if (!node) {
      return;
    }
    requestAnimationFrame(() => {
      node.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    });
  }, [focusedMessageId]);

  const hintItems =
    hint?.items && hint.items.length
      ? hint.items
      : hint?.text
        ? [hint.text]
        : [];

  return (
    <View
      as="div"
      display="block"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      height="100%"
      width="100%"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <View
          as="header"
          display="block"
          background="secondary"
          borderWidth="0 0 small 0"
          borderColor="primary"
          padding="x-small medium"
        >
          <Flex alignItems="center" gap="x-small" justifyItems="space-between">
            <Flex.Item>
              <Text
                transform="uppercase"
                weight="bold"
                size="x-small"
                color="secondary"
              >
                Live transcript
              </Text>
            </Flex.Item>
            {/* Subtle inline "Generating hints…" — sits in the sticky
                header so it neither consumes scene space nor blocks the
                scroll viewport. Shows only while a hint is being
                drafted; disappears the instant it arrives. */}
            {hintGenerating ? (
              <Flex.Item>
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600"
                  role="status"
                  aria-live="polite"
                >
                  <Loader2
                    className="h-3 w-3 animate-spin"
                    aria-hidden
                  />
                  Generating hints…
                </span>
              </Flex.Item>
            ) : null}
          </Flex>
        </View>
        <div
          ref={scrollViewportRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
        >
          <div className="flex flex-col gap-3">
            {awaitingAgent ? (
              <div className="max-w-2xl rounded-3xl border border-dashed border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 shadow-sm">
                <p className="text-sm font-semibold">Please wait…</p>
                <p>
                  We&apos;re connecting to the {title} of the AI before opening
                  your mic.
                </p>
              </div>
            ) : null}
            {messages.map((message) => {
              const isUserMessage = message.speaker === "user";
              return (
                <div
                  key={message.id}
                  ref={(node) => {
                    if (node) {
                      messageRefs.current.set(message.id, node);
                    } else {
                      messageRefs.current.delete(message.id);
                    }
                  }}
                  className={`flex w-full items-end gap-2 ${
                    isUserMessage ? "justify-end text-right" : "text-left"
                  }`}
                >
                  {!isUserMessage ? (
                    <Avatar name={personaName} size="x-small" />
                  ) : null}
                  <div
                    className={`max-w-[88%] px-4 py-3.5 text-sm leading-relaxed text-left ${
                      isUserMessage
                        ? message.isLive
                          ? "rounded-[1.75rem] rounded-br-sm border border-emerald-200 bg-emerald-50 text-emerald-900 shadow-sm"
                          : "rounded-[1.75rem] rounded-br-sm bg-emerald-500 text-white shadow-md"
                        : "rounded-[1.75rem] rounded-bl-sm border border-slate-200/80 bg-white text-slate-800 shadow-sm"
                    } ${
                      focusedMessageId === message.id
                        ? "ring-2 ring-emerald-300/80 shadow-emerald-200/80 transition-all duration-300"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.15em] opacity-60 mb-1">
                      <span>{isUserMessage ? "You" : personaName}</span>
                      {message.isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-emerald-100">
                          Live
                        </span>
                      ) : null}
                    </div>

                    {isUserMessage ? (
                      <p className="wrap-break-word text-[15px] whitespace-pre-wrap">
                        {message.text}
                      </p>
                    ) : (
                      <div className="wrap-break-word text-[15px] prose prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-ol:my-1">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.text}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {agentReplying ? (
              <div className="flex items-end gap-2 text-left mt-2">
                <Avatar name={personaName} size="x-small" />
                <div className="flex h-[42px] items-center rounded-[1.75rem] rounded-bl-sm border border-slate-200 bg-white px-4 py-3.5 text-sm shadow-sm">
                  <span className="flex gap-1.5 items-center">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></span>
                  </span>
                </div>
              </div>
            ) : null}
            {hintItems.length ? (
              <div className="mt-4 flex items-start gap-2 rounded-[1.75rem] border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 shadow-sm">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <div className="flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600">
                    Hint
                  </p>
                  <ul className="mt-1 space-y-1">
                    {hintItems.map((item, index) => (
                      <li
                        key={`${hint?.turnSequence ?? "hint"}-${index}`}
                        className="flex items-start gap-1.5"
                      >
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            p: ({ children }) => (
                              <p className="m-0 leading-relaxed">{children}</p>
                            ),
                            code: ({ children }) => (
                              <code className="rounded bg-emerald-100 px-1 py-0.5 text-[11px] font-medium">
                                {children}
                              </code>
                            ),
                          }}
                        >
                          {item}
                        </ReactMarkdown>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </View>
  );
}

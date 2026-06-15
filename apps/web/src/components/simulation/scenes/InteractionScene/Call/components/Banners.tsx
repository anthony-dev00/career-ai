import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Alert, Flex, Text, View } from "@instructure/ui";
import type { HintEvent } from "@/types/interactions";

interface HintBannerProps {
  hint: HintEvent | null;
}

/**
 * Hints (multi-bullet markdown) render inside an InstUI `Alert` with a
 * "warning" tone so the canvas amber palette + screen-reader role come
 * for free. We keep the framer entry animation for the "fresh hint"
 * feel.
 */
export function HintBanner({ hint }: HintBannerProps) {
  return (
    <AnimatePresence initial={false}>
      {hint ? (
        <motion.div
          key={`hint-${hint.turnSequence}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
        >
          <Alert variant="warning" margin="0">
            <Text weight="bold" transform="uppercase" size="x-small">
              {hint.stage === "agent" ? "Before you answer" : "Next move"}
            </Text>
            <View as="ul" display="block" margin="x-small 0 0 0" padding="0">
              {(hint.items && hint.items.length ? hint.items : [hint.text]).map(
                (entry, index) => (
                  <li
                    key={`${hint.turnSequence}-${index}`}
                    className="mb-1 flex items-start gap-2 last:mb-0"
                  >
                    <span
                      aria-hidden
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                    />
                    <div className="flex-1">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          p: ({ children }) => (
                            <p className="m-0 leading-relaxed">{children}</p>
                          ),
                          code: ({ children }) => (
                            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs font-medium">
                              {children}
                            </code>
                          ),
                        }}
                      >
                        {entry}
                      </ReactMarkdown>
                    </div>
                  </li>
                ),
              )}
            </View>
          </Alert>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

interface HintGeneratingBannerProps {
  hintGenerating: boolean;
}

export function HintGeneratingBanner({
  hintGenerating,
}: HintGeneratingBannerProps) {
  return (
    <AnimatePresence initial={false}>
      {hintGenerating ? (
        <motion.div
          key="hint-loading"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
        >
          <Alert variant="warning" margin="0">
            <Flex alignItems="center" gap="small">
              <Flex.Item shouldShrink={false}>
                <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text as="div" weight="bold">
                  Generating hints…
                </Text>
                <Text size="small" color="secondary">
                  Hang tight while we craft suggestions for your next reply.
                </Text>
              </Flex.Item>
            </Flex>
          </Alert>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

interface BudgetBannerProps {
  remainingTurns: number;
}

export function BudgetBanner({ remainingTurns }: BudgetBannerProps) {
  return (
    <Alert variant="warning" margin="0">
      {remainingTurns} turns remaining — wrap up soon.
    </Alert>
  );
}

interface ErrorBannerProps {
  errorMessage: string | null;
}

export function ErrorBanner({ errorMessage }: ErrorBannerProps) {
  if (!errorMessage) return null;
  return (
    <Alert variant="error" margin="0">
      {errorMessage}
    </Alert>
  );
}

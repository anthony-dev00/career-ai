"use client";

import type { ReactNode } from "react";
import { Heading, Text, View } from "@instructure/ui";

import { AiModulesInstUIProvider } from "./AiModulesInstUIProvider";

/**
 * Shared client wrapper for AI-module setup layouts (the routes that live
 * under `/<module>/new`, `/<module>/overview`, `/<module>/history`). Brings
 * InstUI provider, the module title block, and slots a `tabs` element on top.
 *
 * Use this from a server `layout.tsx` so auth redirects stay server-side; the
 * client-side InstUI tree starts inside this wrapper.
 */
export function ModuleSetupShell({
  title,
  description,
  tabs,
  children,
}: {
  title: string;
  description: string;
  tabs: ReactNode;
  children: ReactNode;
}) {
  return (
    <AiModulesInstUIProvider>
      <div className="min-h-screen bg-white">
        <div className="mx-auto max-w-6xl px-6 pb-16 pt-8 md:px-8">
          {tabs}
          <View as="header" display="block" margin="large 0 medium 0">
            <Heading variant="titlePageDesktop" level="h1">
              {title}
            </Heading>
            <View as="div" margin="x-small 0 0 0">
              <Text size="small" color="secondary">
                {description}
              </Text>
            </View>
          </View>
          <div>{children}</div>
        </div>
      </div>
    </AiModulesInstUIProvider>
  );
}

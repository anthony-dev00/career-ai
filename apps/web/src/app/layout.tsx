import type { Metadata } from "next";
import "./globals.css";
import { PostHogProvider } from "@/components/PostHogProvider";
import { SentryUserProvider } from "@/components/SentryUserProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { PublicEnvScript } from "@/lib/env/PublicEnvScript";
import { Toaster } from "react-hot-toast";

export const metadata: Metadata = {
  title: "MyThorneAI",
  description: "MyThorneAI",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <html lang="en">
        <head>
          <PublicEnvScript />
        </head>
        <body className="font-system antialiased">
          <ThemeProvider defaultTheme="light" storageKey="thorne-ui-theme">
            <PostHogProvider />
            <SentryUserProvider />
            {children}
            <Toaster position="top-right" />
          </ThemeProvider>
        </body>
      </html>
    </>
  );
}

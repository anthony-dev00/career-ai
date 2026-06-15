import { collectPublicEnv } from "./public";

/**
 * Server Component that injects public env vars into the client.
 *
 * Place in root layout.tsx inside `<head>` or top of `<body>`.
 * Runs on every request (no caching), reads process.env at runtime.
 */
export function PublicEnvScript() {
  const env = collectPublicEnv();

  return (
    <script
      dangerouslySetInnerHTML={{
        // Replace </ sequences to prevent script tag injection (XSS).
        __html: `window.__PUBLIC_ENV__=${JSON.stringify(env).replace(/</g, "\\u003c")}`,
      }}
    />
  );
}

// Shape returned by /api/chatwoot/identity. Mirrors the route output
// — separate file so client code can import the type without dragging
// the server route module into the bundle.
export interface ChatwootIdentity {
  baseUrl: string;
  websiteToken: string;
  identifier: string;
  identifierHash: string;
  name: string;
  email: string;
}

// Minimal surface of the global Chatwoot SDK we touch. Avoids pulling
// the full @chatwoot/sdk type package just for two methods.
export interface ChatwootSDK {
  toggle: (state?: "open" | "close") => void;
  setUser: (
    identifier: string,
    attrs: {
      name?: string;
      email?: string;
      identifier_hash?: string;
      avatar_url?: string;
    },
  ) => void;
  setCustomAttributes?: (attrs: Record<string, unknown>) => void;
  reset?: () => void;
}

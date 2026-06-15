// Requires `resolveJsonModule: true` in tsconfig (already set in apps/ai/tsconfig.json).
import allowlistJson from "./allowlist.json";

interface AllowlistEntry {
  id: string;
  name: string;
}
interface AllowlistFile {
  version: number;
  lastUpdated: string;
  channels: AllowlistEntry[];
}

const data = allowlistJson as AllowlistFile;
const allowlistSet = new Set(data.channels.map((c) => c.id));

export function isAllowlistedChannel(channelId: string): boolean {
  return allowlistSet.has(channelId);
}

export function allowlistChannelCount(): number {
  return allowlistSet.size;
}

export function allowlistVersion(): number {
  return data.version;
}

type SsoConfigForAccountLink = {
  id: string;
  provider: string;
};

export function getSsoAccountProviderIds(
  configs: SsoConfigForAccountLink[],
): string[] {
  const providerIds = new Set<string>();

  for (const config of configs) {
    if (config.provider === "CLEVER") {
      providerIds.add("clever");
      continue;
    }
    if (config.provider === "CLASSLINK") {
      providerIds.add("classlink");
      continue;
    }
    providerIds.add(config.id);
  }

  return [...providerIds];
}

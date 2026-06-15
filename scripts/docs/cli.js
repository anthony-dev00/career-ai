/**
 * scripts/docs/cli.js
 * CLI parsing and runtime configuration for the docs uploader.
 */

const fs = require("node:fs");
const path = require("node:path");

/**
 * Print CLI usage text.
 */
function printUsage() {
  console.log(`Usage:
  node scripts/docs/index.js [options]

Options:
  --docs-api-key <value>   Outline API key
  --docs-app-url <value>   Outline app base URL
  --dry-run                Build plan without writing anything
  --verbose                Enable verbose request logging
  --help, -h               Show this help text`);
}

/**
 * Parse runtime arguments from process.argv-style input.
 *
 * @param {string[]} argv
 * @returns {import("./types").CliArgs}
 */
function parseArguments(argv) {
  const args = {
    dryRun: false,
    verbose: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === "--") {
      break;
    }

    if (token === "--dry-run") {
      args.dryRun = true;
      continue;
    }

    if (token === "--verbose") {
      args.verbose = true;
      continue;
    }

    if (token === "--help" || token === "-h") {
      args.help = true;
      continue;
    }

    if (token.startsWith("--docs-api-key=")) {
      args.docsApiKey = token.slice("--docs-api-key=".length);
      continue;
    }

    if (token.startsWith("--docs-app-url=")) {
      args.docsAppUrl = token.slice("--docs-app-url=".length);
      continue;
    }

    if (token === "--docs-api-key") {
      args.docsApiKey = argv[i + 1];
      i += 1;
      continue;
    }

    if (token === "--docs-app-url") {
      args.docsAppUrl = argv[i + 1];
      i += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  return args;
}

/**
 * Load KEY=value pairs from a .env style file.
 * Supports quoted values in single or double quotes.
 *
 * @param {string} filePath
 * @returns {Record<string, string>}
 */
function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const content = fs.readFileSync(filePath, "utf8");
  const entries = {};
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) {
      continue;
    }

    const key = match[1];
    let value = match[2].trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    entries[key] = value;
  }

  return entries;
}

/**
 * Resolve configuration from CLI args -> scripts/docs/.env -> process.env.
 * Exits with an error if either API key or app URL are unavailable.
 *
 * @param {import("./types").CliArgs} args
 * @returns {import("./types").RuntimeConfig}
 */
function resolveConfig(args) {
  const envFromFile = parseEnvFile(path.resolve(__dirname, ".env"));

  const apiKey =
    args.docsApiKey ||
    envFromFile.DOCS_API_KEY ||
    process.env.DOCS_API_KEY ||
    "";

  const appUrl =
    args.docsAppUrl ||
    envFromFile.DOCS_APP_URL ||
    process.env.DOCS_APP_URL ||
    "";

  if (!apiKey || !appUrl) {
    const missing = [];
    if (!apiKey) {
      missing.push("DOCS_API_KEY (or --docs-api-key)");
    }
    if (!appUrl) {
      missing.push("DOCS_APP_URL (or --docs-app-url)");
    }

    console.error(
      "Missing required configuration:\n" +
        "  " +
        missing.join("\n  ") +
        "\n\n" +
        "Configuration is read from, in order:\n" +
        "  1. CLI flags (--docs-api-key, --docs-app-url)\n" +
        "  2. scripts/docs/.env (DOCS_API_KEY, DOCS_APP_URL)\n" +
        "  3. Environment variables (DOCS_API_KEY, DOCS_APP_URL)"
    );

    printUsage();
    process.exit(1);
  }

  return {
    apiKey,
    appUrl: appUrl.replace(/\/$/, ""),
    dryRun: Boolean(args.dryRun),
    verbose: Boolean(args.verbose),
  };
}

module.exports = {
  printUsage,
  parseArguments,
  parseEnvFile,
  resolveConfig,
};

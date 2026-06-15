/**
 * Brings up Postgres (:5433) and Redis (:6380) via docker compose when missing.
 * Shared by Vitest integration globalSetup and web E2E pre-playwright hook.
 */
import net from "node:net";
import { execSync } from "node:child_process";
import path, { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_COMPOSE = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../docker-compose.yml",
);

function isPortOpen(host: string, port: number): Promise<boolean> {
  return new Promise((res) => {
    const socket = new net.Socket();
    socket.setTimeout(2_000);

    socket.once("connect", () => {
      socket.destroy();
      res(true);
    });

    socket.once("timeout", () => {
      socket.destroy();
      res(false);
    });

    socket.once("error", () => {
      socket.destroy();
      res(false);
    });

    socket.connect(port, host);
  });
}

function commandExists(command: string): boolean {
  try {
    execSync(command, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function assertDockerInstalled(): void {
  try {
    execSync("docker --version", { stdio: "pipe" });
  } catch {
    throw new Error(
      [
        "",
        "Docker is not installed or not on PATH.",
        "Install Docker before running integration or E2E tests.",
        "",
      ].join("\n"),
    );
  }
}

function assertDockerDaemonRunning(): void {
  try {
    execSync("docker info", { stdio: "pipe" });
  } catch {
    throw new Error(
      [
        "",
        "Docker is installed but the daemon is not running.",
        "Start Docker and retry.",
        "",
      ].join("\n"),
    );
  }
}

function getComposeCommand(): string | null {
  if (commandExists("docker compose version")) {
    return "docker compose";
  }

  if (commandExists("docker-compose --version")) {
    return "docker-compose";
  }

  return null;
}

export async function ensureTestServices(): Promise<void> {
  const [pgOk, redisOk] = await Promise.all([
    isPortOpen("127.0.0.1", 5433),
    isPortOpen("127.0.0.1", 6380),
  ]);

  if (pgOk && redisOk) {
    console.log("✅ Using existing test services (postgres:5433, redis:6380)");
    return;
  }

  const missing = [!pgOk && "postgres:5433", !redisOk && "redis:6380"]
    .filter(Boolean)
    .join(", ");

  const inCI = process.env.CI === "true" || process.env.GITHUB_ACTIONS === "true";

  assertDockerInstalled();
  assertDockerDaemonRunning();

  const composeCommand = getComposeCommand();

  if (!composeCommand) {
    if (inCI) {
      throw new Error(
        [
          "",
          `Test services are not reachable (${missing}).`,
          "This CI run expected Postgres/Redis to already be available, but they are not.",
          "Also, neither `docker compose` nor `docker-compose` is available as a fallback.",
          "",
          "Fix one of these:",
          "  1. Start postgres:5433 and redis:6380 in the CI job before tests run, or",
          "  2. Install Docker Compose on the runner.",
          "",
        ].join("\n"),
      );
    }

    throw new Error(
      [
        "",
        `Test services are not reachable (${missing}).`,
        "Docker Compose is not available, so test services cannot be started automatically.",
        "",
        "Install one of:",
        "  - docker compose plugin",
        "  - docker-compose",
        "",
      ].join("\n"),
    );
  }

  console.log(`\n⚙️  Starting test services (${missing})…`);

  const composeUpCommand =
    composeCommand === "docker compose"
      ? `docker compose -f "${ROOT_COMPOSE}" --profile test up -d --wait postgres-test redis-test`
      : `docker-compose -f "${ROOT_COMPOSE}" --profile test up -d postgres-test redis-test`;

  execSync(composeUpCommand, { stdio: "inherit" });

  const [pgReady, redisReady] = await Promise.all([
    isPortOpen("127.0.0.1", 5433),
    isPortOpen("127.0.0.1", 6380),
  ]);

  if (!pgReady || !redisReady) {
    throw new Error(
      [
        "",
        "Test services still are not reachable after startup attempt.",
        `postgres:5433 reachable = ${pgReady}`,
        `redis:6380 reachable = ${redisReady}`,
        "",
      ].join("\n"),
    );
  }

  console.log("✅  Test services ready.\n");
}

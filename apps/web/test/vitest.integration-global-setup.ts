import {
  setup as sharedSetup,
  teardown as sharedTeardown,
} from "../../../packages/test-utils/src/vitest-global-setup";
import { disconnectAll } from "../../../packages/test-utils/src/db/teardown";

export async function setup(): Promise<void> {
  await sharedSetup();
}

export async function teardown(): Promise<void> {
  await disconnectAll();
  await sharedTeardown();
  process.exit(process.exitCode ?? 0);
}

import "dotenv/config";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const directory = mkdtempSync(path.join(tmpdir(), "badminton-test-"));
try {
  const suites = readdirSync("backend/tests")
    .filter((name) => name.endsWith(".test.ts"))
    .sort();
  for (const [index, suite] of suites.entries()) {
    // Each suite gets its own database, including tests which reenact old migrations.
    const url = pathToFileURL(
      path.join(directory, String(index), "club-test.db"),
    ).href;
    const env = {
      ...process.env,
      DATABASE_URL: url,
      TEST_DATABASE_URL: url,
      NODE_ENV: "test",
    };
    for (const args of [
      ["backend/scripts/migrate.ts"],
      ["--test", "--test-concurrency=1", "backend/tests/" + suite],
    ]) {
      const result = spawnSync(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", ...args],
        { env, stdio: "inherit" },
      );
      if (result.status !== 0) {
        process.exitCode = result.status ?? 1;
        break;
      }
    }
    if (process.exitCode) break;
  }
} finally {
  rmSync(directory, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });
}

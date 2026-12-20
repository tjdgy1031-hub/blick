import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
process.env.STAGE_D1_ID = randomUUID();
delete process.env.STAGE_BUCKET;
process.env.STAGE_PG = "mock";
await import("./stage.mjs");
execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "deploy", "--dry-run", "--config", "dist/server/stage.json"], { stdio: "inherit" });
writeFileSync("dist/verified-stage", process.env.WORKERS_CI_COMMIT_SHA || "local");

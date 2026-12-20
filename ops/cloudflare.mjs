// Run as the production-branch deploy command of the *test* Worker, never on previews.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const name = "blick-stage";
const config = "dist/server/stage.json";
const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const wrangler = (args, json = false) => {
  const result = execFileSync(process.execPath, [cli, ...args, ...(json ? ["--json"] : [])], {
    stdio: ["ignore", json ? "pipe" : "inherit", "inherit"],
    encoding: "utf8",
    env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
  });
  if (json) return JSON.parse(result);
};
if (process.env.WORKERS_CI !== "1" || process.env.WORKERS_CI_BRANCH !== "main")
  throw Error("Cloudflare Workers Builds main 전용입니다. 다른 브랜치의 배포는 비활성화하세요.");
if (readFileSync("dist/verified-stage", "utf8") !== process.env.WORKERS_CI_COMMIT_SHA)
  throw Error("Build command에 npm run verify:stage를 지정해 주세요.");
const getStage = () => wrangler(["d1", "list"], true).find((db) => db.name === name);
let db, created = false;
try {
  db = getStage();
  if (!db && !process.env.STAGE_D1_ID) {
    wrangler(["d1", "create", name, "--location", "apac", "--no-update-config"]);
    created = true;
    db = getStage();
  }
} catch (e) {
  console.error("BLICK: D1 연결 실패. 인증 오류라면 My Profile → API Tokens에서 해당 Workers Builds 토큰의 Account → D1 → Edit 권한을 확인한 뒤 Retry build 하세요.");
  throw e;
}
if (!db?.uuid || (process.env.STAGE_D1_ID && process.env.STAGE_D1_ID !== db.uuid))
  throw Error("전용 테스트 DB를 확인하지 못했습니다. 다른 DB는 사용할 수 없습니다.");
process.env.STAGE_D1_ID = db.uuid;
process.env.STAGE_PG = "mock";
await import("./stage.mjs");
const query = (sql) => wrangler(["d1", "execute", "DB", "--remote", "--config", config, "--command", sql], true)[0].results;
if (!created) {
  const tables = query("select name from sqlite_master where type='table' and name not glob 'sqlite_*' and name not glob '_cf_*'");
  if (tables.length && (!tables.some(t => t.name === "d1_migrations") ||
      !query("select name from d1_migrations where name='0000_glamorous_hawkeye.sql'").length))
    throw Error("같은 이름의 기존 DB가 블릭 테스트 DB인지 확인할 수 없어 중단했습니다.");
}
wrangler(["d1", "migrations", "apply", "DB", "--remote", "--config", config]);
const temp = mkdtempSync(join(tmpdir(), "blick-stage-"));
try {
  const args = ["deploy", "--config", config];
  // Create the test address key only on first provisioning. Never rotate on rebuild.
  if (created) {
    const file = join(temp, "secrets.json");
    writeFileSync(file, JSON.stringify({ ADDRESS_KEY: randomBytes(32).toString("base64") }), { mode: 0o600 });
    args.push("--secrets-file", file);
  }
  wrangler(args);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

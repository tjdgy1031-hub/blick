import fs from "node:fs";
const id = process.env.STAGE_D1_ID,
  bucket = process.env.STAGE_BUCKET;
if (
  !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id || "") ||
  (bucket && !/^blick-stage-[a-z0-9-]+$/.test(bucket))
)
  throw Error("STAGE_D1_ID / STAGE_BUCKET 설정 확인");
const file = "dist/server/wrangler.json";
const base = JSON.parse(fs.readFileSync(file));
const config = {
  name: "blick-stage",
  main: "index.js",
  compatibility_date: base.compatibility_date,
  compatibility_flags: base.compatibility_flags,
  no_bundle: true,
  rules: base.rules,
  assets: base.assets,
  d1_databases: [
    {
      binding: "DB",
      database_name: "blick-stage",
      database_id: id,
      migrations_dir: "../../drizzle",
    },
  ],
  r2_buckets: bucket ? [{ binding: "BUCKET", bucket_name: bucket }] : [],
  preview_urls: false,
  vars: {
    PG_MODE: process.env.STAGE_PG === "toss-test" ? "toss-test" : "mock",
    STAGE_LOCK: "yes",
    STAGE_IMAGES: "yes",
    SEED_EXAMPLES: "yes",
  },
  triggers: { crons: ["*/10 * * * *"] },
  workers_dev: true,
  observability: { enabled: true },
};
fs.writeFileSync("dist/server/stage.json", JSON.stringify(config, null, 2));

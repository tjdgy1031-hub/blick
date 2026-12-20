import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Miniflare } from "miniflare";
import { readMedia, writeMedia, stageAccess } from "../server/stage.mjs";
test("테스트 암호 미설정과 취약한 길이는 잠금 상태 유지", async () => {
  for (const pass of [undefined, "", "short"]) {
    const result = await stageAccess(new Request("https://example.invalid/"), {
      STAGE_LOCK: "yes", STAGE_PASS: pass,
    });
    assert.equal(result.status, 503);
  }
});
test("테스트 DB 사진 분할 저장, 재조합과 감사 기록 실패 시 롤백", async () => {
  const mf = new Miniflare({ modules: true, script: "export default {}", d1Databases: ["DB"] });
  try {
    const DB = await mf.getD1Database("DB");
    const env = { DB, STAGE_IMAGES: "yes" };
    await DB.prepare("create table stage_images (id text,part integer,data blob not null,primary key(id,part))").run();
    await DB.prepare("create table log (id text primary key)").run();
    const data = new Uint8Array(randomBytes(1200000));
    const id = randomUUID(), other = randomUUID();
    const audit = () => DB.prepare("insert into log values(?)").bind(id);
    await writeMedia(env, id, data, audit());
    const image = await readMedia({ ...env, BUCKET: {get: async () => null} }, id);
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), data);
    await assert.rejects(writeMedia(env, other, data.slice(0, 40000), audit()), /UNIQUE/);
    assert.equal(await readMedia(env, other), null);
    await assert.rejects(writeMedia(env, other, new Uint8Array(1200001), audit()), {status: 413});
  } finally {
    await mf.dispose();
  }
});
test("다른 브랜치에서는 원격 DB 접근 전 배포 차단", () => {
  assert.throws(() => execFileSync(process.execPath, ["ops/cloudflare.mjs"], {
    env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "preview" }, stdio: "pipe",
  }), /main 전용/);
});

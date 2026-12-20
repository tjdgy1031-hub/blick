import { hash } from "./core.mjs";
import { check } from "./catalog.mjs";

// Only enabled on the independent Cloudflare staging deployment.
// Never grants a BLICK session or an administrator role.
export async function stageAccess(req, env) {
  if (env.STAGE_LOCK !== "yes") return null;
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  if (!/^[!-~]{16,128}$/.test(env.STAGE_PASS || "")) {
    return new Response("BLICK 테스트 서버 준비 중입니다. 운영자가 Cloudflare 설정에서 STAGE_PASS를 등록해야 합니다.", {
      status: 503, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const supplied = req.headers.get("Authorization") || "";
  const required = "Basic " + btoa("blick:" + env.STAGE_PASS);
  if ((await hash(supplied)) === (await hash(required))) return null;
  return new Response("BLICK staging", {
    status: 401,
    headers: { ...headers, "WWW-Authenticate": 'Basic realm="BLICK staging"' },
  });
}

export async function readMedia(env, id) {
  const obj = await env.BUCKET?.get(id);
  if (obj) return obj.body;
  if (env.STAGE_IMAGES !== "yes") return null;
  const { results } = await env.DB.prepare(
    "select data from stage_images where id=? order by part",
  ).bind(id).all();
  if (!results.length) return null;
  return new Blob(results.map(({data}) => new Uint8Array(data)));
}

export async function writeMedia(env, id, data, audit) {
  if (env.BUCKET) {
    await env.BUCKET.put(id, data, { httpMetadata: { contentType: "image/png" } });
    await audit.run();
    return;
  }
  check(env.STAGE_IMAGES === "yes", "사진 저장소를 설정해 주세요.", 503);
  check(data.length <= 1200000, "테스트 사진은 1.2MB 이하로 줄여 주세요.", 413);
  const size = 32768;
  // The first statement reserves the entire image inside the same transaction.
  // A full 48 MiB budget forces a NOT NULL error and rolls back the audit too.
  const batch = [
    env.DB.prepare(
      "insert into stage_images values(?,0,case when (select coalesce(sum(length(data)),0) from stage_images)+?<=50331648 then ? end)",
    ).bind(id, data.length, data.slice(0, size).buffer),
  ];
  for (let pos = size; pos < data.length; pos += size)
    batch.push(env.DB.prepare("insert into stage_images values(?,?,?)")
      .bind(id, pos / size, data.slice(pos, pos + size).buffer));
  try {
    await env.DB.batch([...batch, audit]);
  } catch (e) {
    if (e.message.includes("NOT NULL constraint failed: stage_images.data"))
      check(false, "테스트 사진 저장 한도에 도달했습니다.", 409);
    throw e;
  }
}

import { readMedia, writeMedia } from "./stage.mjs";
import { check, str, uuid, json } from "./catalog.mjs";
import {
  setup,
  database,
  atomic,
  config,
  hash,
  password,
  rate,
} from "./core.mjs";
import { home, privateRead, consentVersion } from "./read.mjs";
import { execute } from "./actions.mjs";
import { settle, reconcile } from "./payments.mjs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const reply = (data, more = {}) =>
  Response.json(data, { headers: { ...headers, ...more } });
const cookie = (v, age = 86400) => ({
  "Set-Cookie":
    "__Host-blick=" +
    v +
    "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
    age,
});
async function body(req, max) {
  check(
    Number(req.headers.get("content-length") || 0) <= max,
    "요청 용량 초과",
    413,
  );
  const reader = req.body?.getReader(),
    out = new Uint8Array(max);
  let size = 0;
  check(reader);
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    check(size + value.length <= max, "요청 용량 초과", 413);
    out.set(value, size);
    size += value.length;
  }
  return out.slice(0, size);
}
async function decode(req, max) {
  try {
    return JSON.parse(new TextDecoder().decode(await body(req, max)));
  } catch {
    check(false, "요청 형식이나 용량을 확인하세요.");
  }
}
async function authenticate(d, ip, b) {
  const login = str(b.login, 60).toLowerCase();
  check(
    /^[a-z0-9][a-z0-9_.@-]{3,59}$/.test(login),
    "아이디는 영문·숫자 등 4~60자로 입력하세요.",
  );
  check(
    typeof b.pass === "string" && b.pass.length >= 10 && b.pass.length <= 100,
    "비밀번호는 10~100자입니다.",
  );
  await rate(d, "auth:" + ip, 25, 300);
  await rate(d, "account:" + login, 12, 300);
  const old = await d.one("select id,digest from users where login=?", login);
  const id = old?.id || uuid(),
    digest = await password(b.pass, id);
  const token = uuid() + uuid(),
    now = Date.now(),
    batch = [];
  if (b.op === "register") {
    const { c } = await config(d),
      { terms, privacy, refund, validity, fee } = c.settings;
    check(!old, "이미 사용 중인 아이디입니다.", 409);
    check(
      b.consent === (await consentVersion(c.settings)),
      "현재 약관에 동의해 주세요.",
    );
    batch.push(
      d.sql(
        "insert into users values(?,?,?,?,null,?)",
        id,
        login,
        digest,
        json({ terms, privacy, refund, validity, fee, at: now }),
        now,
      ),
    );
  } else {
    let diff = 0;
    for (let i = 0; i < digest.length; i++)
      diff |= digest.charCodeAt(i) ^ (old?.digest || "").charCodeAt(i);
    check(old && diff === 0, "아이디 또는 비밀번호를 확인해 주세요.", 401);
  }
  batch.push(
    d.sql(
      "insert into sessions values(?,?,?)",
      await hash(token),
      id,
      now + 86400000,
    ),
  );
  await d.db.batch(batch);
  return reply({ ok: true }, cookie(token));
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function verifyPNG(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  check(
    data.length >= 45 &&
      view.getUint32(0) === 0x89504e47 &&
      view.getUint32(4) === 0x0d0a1a0a &&
      view.getUint32(8) === 13 &&
      view.getUint32(12) === 0x49484452,
    "PNG 파일을 확인하세요.",
  );
  for (const i of [16, 20])
    check(
      view.getUint32(i) > 0 && view.getUint32(i) <= 2048,
      "최대 2048px입니다.",
    );
  let pos = 8,
    content = false;
  while (pos + 12 <= data.length) {
    const length = view.getUint32(pos),
      type = view.getUint32(pos + 4);
    check(
      [
        0x49484452, 0x49444154, 0x49454e44, 0x70485973, 0x73524742, 0x67414d41,
        0x504c5445, 0x74524e53, 0x6348524d,
      ].includes(type),
      "이미지 형식을 확인하세요.",
    );
    check(
      pos + length + 12 <= data.length && (type !== 0x49484452 || pos === 8),
      "PNG 청크 오류",
    );
    let crc = 0xffffffff;
    for (let i = pos + 4; i < pos + 8 + length; i++)
      crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255];
    check(
      ~crc >>> 0 === view.getUint32(pos + 8 + length),
      "손상된 사진입니다.",
    );
    if (type === 0x49444154) content = true;
    pos += length + 12;
    if (type === 0x49454e44) {
      check(content && length === 0 && pos === data.length);
      return;
    }
  }
  check(false, "손상된 이미지입니다.");
}
async function route(req, env) {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    ip = req.headers.get("cf-connecting-ip") || "local";
  if (url.pathname.startsWith("/media/")) {
    const id = url.pathname.slice(7);
    check(/^[a-f0-9-]{36}$/.test(id) && req.method === "GET");
    const obj = await readMedia(env, id);
    check(obj, "사진이 없습니다.", 404);
    return new Response(obj, {
      headers: {
        ...headers,
        "Content-Type": "image/png",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": env.STAGE_LOCK === "yes" ? "private,no-store" : "public,max-age=86400",
      },
    });
  }
  const d = database(env.DB);
  await setup(d, env.SEED_EXAMPLES === "yes");
  if (path === "pg-hook" && req.method === "POST") {
    check(env.PG_MODE === "toss-test", "비활성화", 404);
    await rate(d, "hook:" + ip, 100);
    const event = await decode(req, 64000);
    // Never trust the callback amount, user, event id, or status.
    const res = await settle(
      d,
      env,
      "webhook",
      { op: "webhook", id: event?.data?.orderId },
      true,
    );
    check(!res.unconfirmed, "PG 재조회 필요", 503);
    return reply({ ok: true });
  }
  const sid = await hash(
    (req.headers.get("cookie") || "").match(
      /(?:^|;\s*)__Host-blick=([^;]+)/,
    )?.[1] || "",
  );
  const user = await d.one(
    "select u.id,u.login from sessions s join users u on u.id=s.uid where s.hash=? and expires>?",
    sid,
    Date.now(),
  );
  // The private trial is only published to its sole owner. Standalone Workers never trust Site headers.
  const trusted =
    env.PRIVATE_TRIAL === "owner" &&
    env.SITE_OWNER_MAIL &&
    req.headers.get("oai-authenticated-user-email")?.toLowerCase() ===
      env.SITE_OWNER_MAIL &&
    env.PG_MODE === "mock" &&
    url.hostname.endsWith(".chatgpt.site") &&
    req.headers.get("oai-authenticated-user-id");
  const owner = trusted ? "site-" + (await hash(trusted)).slice(0, 32) : null;
  let admin = !!(user && user.id === env.ADMIN_UID);
  if (owner && req.headers.get("x-blick-admin") === "1" && !user) {
    await d.run(
      "insert or ignore into settings values('privateOwner',0,?)",
      owner,
    );
    admin =
      (await d.one("select data from settings where id='privateOwner'"))
        .data === owner;
  }
  const uid = user?.id || (admin ? owner : null);
  if (req.method === "GET") {
    if (path === "home") return reply(await home(d, user, admin, env));
    check(uid, "로그인 후 이용해 주세요.", 401);
    return reply(await privateRead(d, uid, path, url.searchParams, env, admin));
  }
  check(
    req.method === "POST" &&
      req.headers.get("x-blick") === "1" &&
      (!req.headers.get("origin") || req.headers.get("origin") === url.origin),
    "다시 로그인해 주세요.",
    403,
  );
  await rate(d, "writes:" + ip, 160);
  if (path === "upload") {
    check(admin, "관리자 전용", 403);
    await rate(d, "image:" + uid, 30);
    const data = await body(req, 2000000);
    verifyPNG(data);
    const id = uuid();
    const audit = d.sql(
      "insert into audit values(?,?,'upload',?,'{}',?)",
      uuid(),
      uid,
      id,
      Date.now(),
    );
    await writeMedia(env, id, data, audit);
    return reply({ img: "/media/" + id });
  }
  check(path === "action", "잘못된 경로", 404);
  const b = await decode(req, admin ? 700000 : 65000);
  check(b && typeof b.op === "string");
  if (["login", "register"].includes(b.op)) return authenticate(d, ip, b);
  if (b.op === "logout") {
    await d.run("delete from sessions where hash=?", sid);
    return reply({ ok: true }, cookie("", 0));
  }
  check(uid, "로그인 후 이용해 주세요.", 401);
  await rate(d, "user:" + uid, 90);
  if (["approve", "sync"].includes(b.op))
    return reply(await settle(d, env, uid, b, admin));
  if (b.op === "reconcile") {
    check(admin, "권한 없음", 403);
    return reply({ count: await reconcile(d, env) });
  }
  check(
    user ||
      ["review", "save", "launch", "control", "tracking", "adjust"].includes(
        b.op,
      ),
    "고객 로그인이 필요합니다.",
    403,
  );

  const out = await atomic(d, uid, req.headers.get("idempotency-key"), b, (t) =>
    execute(t, b, env, admin),
  );
  return reply(out);
}
export async function api(req, env) {
  try {
    return await route(req, env);
  } catch (e) {
    const status = e.status || 500,
      trace = uuid();
    if (status >= 500) {
      console.error("BLICK_ERROR", trace, new URL(req.url).pathname, e.name);
      if (env.ALERT_URL?.startsWith("https://"))
        try {
          await fetch(env.ALERT_URL, {
            method: "POST",
            body: json({ text: "BLICK " + status + " " + trace }),
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(1800),
          });
        } catch {}
    }
    return Response.json(
      {
        error: e.status
          ? e.message
          : "서버 처리 확인이 필요합니다. 내역을 확인한 뒤 같은 요청을 재시도하세요.",
        trace,
      },
      { status, headers },
    );
  }
}

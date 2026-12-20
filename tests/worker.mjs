import { Miniflare } from "miniflare";
import fs from "node:fs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
const stage = process.argv.includes("--stage");
const pass = crypto.randomBytes(20).toString("hex");
const auth = stage ? { authorization: "Basic " + btoa("blick:" + pass) } : {};
const adminID = crypto.randomUUID();
const mf = new Miniflare({
  modules: [
    "index.js",
    ...fs
      .readdirSync("dist/server", { recursive: true })
      .filter((p) => p.endsWith(".js") && p !== "index.js"),
  ].map((path) => ({ type: "ESModule", path: "dist/server/" + path })),
  modulesRoot: "dist/server",
  compatibilityFlags: ["nodejs_compat"],
  compatibilityDate: "2026-05-15",
  d1Databases: ["DB"],
  r2Buckets: stage ? [] : ["BUCKET"],
  bindings: {
    ...(stage ? {
      STAGE_LOCK: "yes", STAGE_IMAGES: "yes", STAGE_PASS: pass, ADMIN_UID: adminID,
    } : { PRIVATE_TRIAL: "owner", SITE_OWNER_MAIL: "owner@example.invalid" }),
    SEED_EXAMPLES: "yes",
    PG_MODE: "mock",
    ADDRESS_KEY: crypto.randomBytes(32).toString("base64"),
  },
});
try {
  const db = await mf.getD1Database("DB");
  for (const name of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    await db.batch(
      fs
        .readFileSync("drizzle/" + name, "utf8")
        .split("--> statement-breakpoint")
        .map((x) => db.prepare(x.trim())),
    );
  const host = stage ? "https://blick-stage.example.workers.dev" : "https://trial.chatgpt.site";
  let adminCookie;
  if (stage) {
    for (const path of ["/", "/admin", "/api/home", "/api/upload", "/media/x"]) {
      assert.equal((await mf.dispatchFetch(host + path)).status, 401);
      assert.equal((await mf.dispatchFetch(host + path, { headers: { authorization: "Basic " + btoa("blick:wrong") }})).status, 401);
    }
    const token = crypto.randomUUID();
    await db.prepare("insert into users (id, login, digest, consent, created) values(?,?,?,'{}',?)")
      .bind(adminID, "admin-test", "disabled", Date.now()).run();
    await db.prepare("insert into sessions values(?,?,?)")
      .bind(crypto.createHash("sha256").update(token).digest("base64"), adminID, Date.now() + 60000).run();
    adminCookie = "__Host-blick=" + token;
    console.log("PASS: standalone staging access lock");
  }
  let cookie = "";
  async function request(path, b, admin = false, expect = 200) {
    const r = await mf.dispatchFetch(host + "/api/" + path, {
      method: b ? "POST" : "GET",
      headers: {
        origin: host,
        ...auth,
        cookie,
        "oai-authenticated-user-id": "owner-test",
        "oai-authenticated-user-email": "owner@example.invalid",
        "x-blick": "1",
        "x-blick-admin": admin ? "1" : "0",
        "idempotency-key": crypto.randomUUID(),
      },
      body: b && JSON.stringify(b),
    });
    if (r.headers.get("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const v = await r.json();
    assert.equal(r.status, expect, path + ": " + (v.error || ""));
    return v;
  }
  const post = (b) => request("action", b);
  const home = await request("home");
  assert.equal(home.rounds.length, 2);
  if (stage) {
    await request("manage", null, true, 401);
    cookie = adminCookie;
  }
  const { c, rev } = await request("manage", null, true);
  c.settings.shipping = 2500;
  await request("action", { op: "save", data: c, rev }, true);
  console.log("PASS: built Worker · D1 initialization and admin save");
  cookie = "";
  await post({
    op: "register",
    login: "worker-user",
    pass: crypto.randomBytes(16).toString("hex"),
    consent: home.consent,
  });
  await request("manage", null, true, 403);
  const pay = await post({ op: "charge", amount: 100000 });
  const v = await post({
    op: "approve",
    id: pay.id,
    amount: pay.amount,
    outcome: "approve",
  });
  assert.equal(v.status, "credited");
  const order = await post({
    op: "buy",
    id: "hp-01",
    price: 900,
    qty: 20,
    unit: "cash",
  });
  assert.equal(order.count, 20);
  const { rows } = await request("locker");
  assert.ok(rows.length >= 20);
  const a = rows[0],
    b = rows[1];
  await post({ op: "convert", ids: [a.id], amount: a.product.points });
  await post({
    op: "ship",
    ids: [b.id],
    fee: 2500,
    schedule: c.settings.schedule,
    consent: true,
    remember: true,
    address: {
      name: "test",
      zip: "12345",
      phone: "01000000000",
      street: "mock-street",
    },
  });
  assert.equal((await request("locker")).address.street, "mock-street");
  assert.equal((await request("home")).user.wallet.cash, 79500);
  assert.equal((await request("home")).user.wallet.P, a.product.points);
  assert.ok(
    !(
      await db.prepare("select address from shipments").first()
    ).address.includes("mock-street"),
  );
  console.log(
    "PASS: signup, cookie, role isolation, mock approval, draw, conversion, encrypted address and shipping fee",
  );
  await post({ op: "logout" });
  assert.ok(!(await request("home")).user);
  if (stage) cookie = adminCookie;
  const shipments = await request("adminList?tab=shipments", null, true);
  await request(
    "action",
    {
      op: "tracking",
      id: shipments[0].id,
      status: "sent",
      carrier: "test",
      tracking: "000",
    },
    true,
  );
  assert.equal(
    (await request("adminList?tab=shipments", null, true))[0].status,
    "sent",
  );
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const sendPNG = (data, session = cookie) => mf.dispatchFetch(host + "/api/upload", {
    method: "POST",
    headers: {
      ...auth, cookie: session,
      "x-blick": "1",
      "x-blick-admin": "1",
      "oai-authenticated-user-id": "owner-test",
      "oai-authenticated-user-email": "owner@example.invalid",
    },
    body: data,
  });
  if (stage) {
    assert.equal((await sendPNG(png, "")).status, 403);
    assert.equal((await sendPNG(png.slice(2))).status, 400);
    assert.equal((await sendPNG(new Uint8Array(2000001))).status, 413);
  }
  const upload = await sendPNG(png);
  assert.equal(upload.status, 200);
  const { img } = await upload.json();
  const image = await mf.dispatchFetch(host + img, { headers: auth });
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  assert.equal((await db.prepare("select count(*) as n from audit where operation='upload'").first()).n, 1);
  console.log("PASS: admin fulfillment, " + (stage ? "D1" : "R2") + " upload and read");
} finally {
  await mf.dispose();
}

import { Miniflare } from "miniflare";
import fs from "node:fs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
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
  r2Buckets: ["BUCKET"],
  bindings: {
    PRIVATE_TRIAL: "owner",
    SITE_OWNER_MAIL: "owner@example.invalid",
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
  const host = "https://trial.chatgpt.site";
  let cookie = "";
  async function request(path, b, admin = false, expect = 200) {
    const r = await mf.dispatchFetch(host + "/api/" + path, {
      method: b ? "POST" : "GET",
      headers: {
        origin: host,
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
  const { c, rev } = await request("manage", null, true);
  c.settings.shipping = 2500;
  await request("action", { op: "save", data: c, rev }, true);
  console.log("PASS: built Worker · D1 initialization and admin save");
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
  const upload = await mf.dispatchFetch(host + "/api/upload", {
    method: "POST",
    headers: {
      "x-blick": "1",
      "x-blick-admin": "1",
      "oai-authenticated-user-id": "owner-test",
      "oai-authenticated-user-email": "owner@example.invalid",
    },
    body: png,
  });
  assert.equal(upload.status, 200);
  const { img } = await upload.json();
  const image = await mf.dispatchFetch(host + img);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  console.log("PASS: admin fulfillment, R2 upload and read");
} finally {
  await mf.dispose();
}

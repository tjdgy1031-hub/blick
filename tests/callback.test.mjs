import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Miniflare } from "miniflare";
import { setup, database, wallet } from "../server/core.mjs";
import { api } from "../server/http.mjs";

test("테스트 PG 웹훅 재전송과 금액 위조 · 외부 조회는 모의 응답", async (t) => {
  const mf = new Miniflare({
    modules: true,
    script: 'export default {fetch(){return new Response("ok")}}',
    d1Databases: ["DB"],
  });
  try {
    const DB = await mf.getD1Database("DB");
    const d = database(DB);
    for (const file of fs
      .readdirSync("drizzle")
      .filter((x) => x.endsWith(".sql"))
      .sort())
      await DB.batch(
        fs
          .readFileSync("drizzle/" + file, "utf8")
          .split("--> statement-breakpoint")
          .map((x) => DB.prepare(x.trim())),
      );
    await setup(d, true);
    const orderId = crypto.randomUUID(),
      uid = crypto.randomUUID(),
      paymentKey = crypto.randomUUID();
    const env = {
      DB,
      PG_MODE: "toss-test",
      TOSS_SECRET: "test_sk_" + crypto.randomUUID(),
      TOSS_CLIENT: "test_ck_" + crypto.randomUUID(),
    };
    await d.run(
      "insert into payments values(?,?,10000,'toss-test','ready',null,?,?)",
      orderId,
      uid,
      Date.now(),
      Date.now(),
    );
    let totalAmount = 100,
      status = "DONE";
    const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
      assert.equal(
        url,
        "https://api.tosspayments.com/v1/payments/orders/" + orderId,
      );
      assert.equal(opts.method, "GET");
      return Response.json({
        orderId,
        paymentKey,
        status,
        totalAmount,
        balanceAmount: totalAmount,
        currency: "KRW",
      });
    });
    const hook = () =>
      api(
        new Request("https://trial.invalid/api/pg-hook", {
          method: "POST",
          body: JSON.stringify({
            data: { orderId, amount: 999999, status: "DONE" },
          }),
        }),
        env,
      );
    assert.equal((await hook()).status, 502);
    assert.equal((await wallet(d, uid)).cash, 0);
    totalAmount = 10000;
    const all = await Promise.all([hook(), hook(), hook()]);
    assert.ok(all.every((r) => r.ok));
    assert.equal((await wallet(d, uid)).cash, 10000);
    status = "CANCELED";
    await hook();
    assert.equal(
      (await d.one("select status from payments where id=?", orderId)).status,
      "investigate",
    );
    assert.equal(mock.mock.callCount(), 5);
  } finally {
    await mf.dispose();
  }
});

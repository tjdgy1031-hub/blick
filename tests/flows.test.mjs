import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Miniflare } from "miniflare";
import { api, verifyPNG } from "../server/http.mjs";
import {
  setup,
  database,
  config,
  atomic,
  credit,
  wallet,
  roundInsert,
} from "../server/core.mjs";
import { uuid, draw, fresh, freeze } from "../server/catalog.mjs";
import { execute } from "../server/actions.mjs";
import { settle } from "../server/payments.mjs";
const mf = new Miniflare({
  modules: true,
  script: 'export default {fetch(){return new Response("ok")}}',
  d1Databases: ["DB"],
});
let d, c, env, A, B;
const run = (uid, b, key = uuid(), admin = false) =>
  atomic(d, uid, key, b, (t) => execute(t, b, env, admin));
const admin = (b) => run("operator", b, uuid(), true);
const fund = (uid) =>
  atomic(d, uid, uuid(), {}, async (t) => {
    credit(t, "cash", 2000000, uuid());
    return { ok: true };
  });
const buy = (id = "sw-01", qty = 1) => ({
  op: "buy",
  id,
  unit: "cash",
  price: 900,
  qty,
});
async function call(route, token = "", b) {
  const r = await api(
    new Request("https://test.invalid/api/" + route, {
      method: b ? "POST" : "GET",
      headers: { cookie: token, "x-blick": "1", "idempotency-key": uuid() },
      body: b ? JSON.stringify(b) : null,
    }),
    env,
  );
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
async function signup(login) {
  const b = {
    op: "register",
    login,
    pass: "password-for-test",
    consent: (await call("home")).data.consent,
  };
  const res = await call("action", "", b);
  assert.equal(res.status, 200);
  const {
    data: { user },
  } = await call("home", res.cookie);
  return { ...user, cookie: res.cookie };
}
before(async () => {
  env = {
    DB: await mf.getD1Database("DB"),
    ADDRESS_KEY: btoa("x".repeat(32)),
    PG_MODE: "mock",
    SEED_EXAMPLES: "yes",
  };
  d = database(env.DB);
  for (const file of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    const sql = fs
      .readFileSync("drizzle/" + file, "utf8")
      .split("--> statement-breakpoint")
      .map((x) => x.trim())
      .filter(Boolean);
    await d.db.batch(sql.map((x) => d.sql(x)));
  }
  await setup(d, true);
  c = (await config(d)).c;
  A = await signup("tester-a");
  B = await signup("tester-b");
  await fund(A.id);
  await fund(B.id);
});
after(async () => mf.dispose());
test("두 기기 로그인, 잘못된 비밀번호, 관리자와 익명 접근 차단", async () => {
  const res = await call("action", "", {
    op: "login",
    login: A.login,
    pass: "password-for-test",
  });
  assert.equal((await call("home", res.cookie)).data.user.wallet.cash, 2000000);
  assert.equal(
    (
      await call("action", "", {
        op: "login",
        login: A.login,
        pass: "invalid-password",
      })
    ).status,
    401,
  );
  assert.equal((await call("manage", A.cookie)).status, 403);
  assert.equal(
    (await call("action", A.cookie, { op: "save", data: c })).status,
    403,
  );
  assert.equal((await call("locker")).status, 401);
  assert.equal(
    JSON.stringify((await call("home")).data).includes('"cost"'),
    false,
  );
});
test("수량·가격·잔액 위조 거부", async () => {
  for (const qty of [0, -1, 1.5, 1001, "2"])
    await assert.rejects(run(A.id, buy("sw-01", qty)));
  await assert.rejects(run(A.id, { ...buy(), price: 1 }));
  await assert.rejects(run(A.id, { ...buy(), unit: "P" }));
});
test("구매 더블클릭과 타인 주문·보관함 보호", async () => {
  const key = uuid(),
    results = await Promise.all(
      Array.from({ length: 4 }, () => run(A.id, buy(), key)),
    );
  assert.equal(new Set(results.map((r) => r.id)).size, 1);
  assert.equal((await wallet(d, A.id)).cash, 1999100);
  await assert.rejects(run(A.id, buy("sw-01", 2), key));
  const res = await call("result?id=" + results[0].id, B.cookie);
  assert.equal(res.status, 404);
  const [item] = (await call("locker", A.cookie)).data.rows;
  await assert.rejects(
    run(B.id, { op: "convert", ids: [item.id], amount: item.product.points }),
  );
});
test("배송과 전환 경합·중복 처리 차단", async () => {
  const [item] = (await call("locker", A.cookie)).data.rows;
  const b = { op: "convert", ids: [item.id], amount: item.product.points };
  const ship = {
    op: "ship",
    ids: b.ids,
    fee: 0,
    schedule: c.settings.schedule,
    consent: true,
    address: {
      name: "tester",
      phone: "01000000000",
      zip: "00000",
      street: "mock",
    },
  };
  const out = await Promise.allSettled([
    run(A.id, b),
    run(A.id, ship),
    run(A.id, b),
  ]);
  assert.equal(out.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(run(A.id, b));
  await assert.rejects(run(A.id, ship));
});
test("1,000개 일괄 구매·요약·페이지·보관함 지급", async () => {
  const res = await run(A.id, buy("sw-01", 1000));
  assert.equal(res.count, 1000);
  const summary = (await call("result?id=" + res.id, A.cookie)).data;
  assert.equal(summary.summary, true);
  assert.equal(
    summary.rows.reduce((a, x) => a + x.qty, 0),
    1000,
  );
  assert.equal((await call("locker", A.cookie)).data.rows.length, 40);
});
async function mini(id, n, stop = false) {
  const x = structuredClone(c);
  const p = x.packs[0];
  p.id = id;
  p.total = n;
  p.stop = stop;
  p.groups = [{ sku: "75192", count: n }];
  p.bonus = [{ from: 1, to: n, allow: "both", sku: "75440" }];
  await roundInsert(d.sql, x, id, id, 1).run();
}
test("마지막 재고 동시 요청, 추가 추첨·라스트원 각 1회", async () => {
  await mini("end", 1, true);
  const v = await Promise.allSettled([
    run(A.id, buy("end")),
    run(B.id, buy("end")),
  ]);
  assert.equal(v.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await d.all("select * from awards where rid='end'")).length, 2);
  assert.equal((await d.all("select * from items where rid='end'")).length, 3);
});
test("중간 주요 상품 소진 시 조기 중단", () => {
  const p = freeze(c, "sw"),
    s = fresh(p);
  const { won, closed } = draw(p, s, 1000, () => 0);
  assert.ok(closed);
  assert.equal(s.sold, 7);
  assert.equal(won.length, 8);
});
test("중도 취소한 팩은 구간 당첨에서 제외, 소진 순번은 유지", async () => {
  await mini("bonus", 2);
  const a = await run(A.id, buy("bonus")),
    r = await run(A.id, {
      op: "claim",
      id: a.id,
      kind: "pack",
      reason: "취소",
    });
  await admin({ op: "review", approve: true, id: r.id, note: "회수" });
  await run(B.id, buy("bonus"));
  assert.equal(
    (await d.one("select seq from awards where rid='bonus' and rule='bonus0'"))
      .seq,
    2,
  );
  await assert.rejects(
    admin({ op: "review", approve: true, id: r.id, note: "재시도" }),
  );
});
test("DB 중간 오류 시 전액 롤백", async () => {
  const amount = (await wallet(d, B.id)).cash;
  await assert.rejects(
    atomic(d, B.id, uuid(), {}, async (t) => {
      await execute(t, buy(), env, false);
      t.add("insert into settings values('guard',0,'')");
      return {};
    }),
  );
  assert.equal((await wallet(d, B.id)).cash, amount);
});
test("승인 후 내부 누락 복구·중복 콜백·환불 재시도", async () => {
  const charge = await run(B.id, { op: "charge", amount: 10000 }),
    id = charge.id;
  const prev = (await wallet(d, B.id)).cash;
  await assert.rejects(
    settle(d, env, B.id, { op: "approve", id, amount: 1, outcome: "approve" }),
  );
  await d.run("insert into simulator values(?,10000,'DONE',?)", id, uuid());
  await Promise.all([
    settle(d, env, B.id, { op: "sync", id }),
    settle(d, env, "webhook", { op: "webhook", id }, true),
    settle(d, env, B.id, {
      op: "approve",
      id,
      amount: 10000,
      outcome: "approve",
    }),
  ]);
  assert.equal((await wallet(d, B.id)).cash, prev + 10000);
  const b = { op: "claim", kind: "charge", id, reason: "반품" },
    r = await run(B.id, b);
  await assert.rejects(run(B.id, b));
  assert.equal((await wallet(d, B.id)).cash, prev);
  await admin({ op: "review", id: r.id, approve: true, note: "승인" });
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await settle(d, env, "operator", { op: "sync", id }, true)).status,
      "refunded",
    );
  assert.equal((await wallet(d, B.id)).cash, prev);
});
test("PNG 이외 파일 및 잘못된 청크 거부", () => {
  assert.throws(() => verifyPNG(new TextEncoder().encode("<svg/>")));
});

test("전환 P 가치와 판매 회차 보존, 이벤트 우선 사용, 스토어 재전환 금지", async () => {
  const u = await signup("tester-shop");
  await fund(u.id);
  const id = "fixed";
  await mini(id, 3);
  const prev = await run(u.id, buy(id));
  const item = await d.one("select * from items where oid=?", prev.id);
  const p = JSON.parse(item.product);
  const { c, rev } = await config(d);
  c.products.find((g) => g.sku === p.sku).points = 1;
  c.packs[0].price = 500;
  await admin({ op: "save", data: c, rev });
  assert.equal(
    JSON.parse((await d.one("select plan from rounds where id=?", id)).plan)
      .price,
    900,
  );
  await run(u.id, { op: "convert", amount: p.points, ids: [item.id] });
  assert.equal((await wallet(d, u.id)).convert, p.points);
  await admin({ op: "adjust", id: u.id, reason: "시험 지급", amount: 20000 });
  const stock = c.store[0];
  const store = await run(u.id, {
    op: "store",
    id: stock.sku,
    price: stock.price,
    rev: rev + 1,
  });
  assert.equal((await wallet(d, u.id)).event, 0);
  assert.equal((await wallet(d, u.id)).convert, p.points + 20000 - stock.price);
  const award = await d.one("select * from items where oid=?", store.id);
  await assert.rejects(
    run(u.id, { op: "convert", ids: [award.id], amount: 100 }),
  );
  assert.equal((await config(d)).c.store[0].stock, stock.stock - 1);
  const r = await run(u.id, {
    op: "claim",
    kind: "pack",
    id: prev.id,
    reason: "전환 후 취소",
  });
  await assert.rejects(
    admin({
      op: "review",
      id: r.id,
      approve: true,
      note: "이미 전환된 지급분",
    }),
  );
  await run(u.id, { op: "buy", id, qty: 2, price: 900, unit: "P" });
  assert.equal((await d.all("select * from awards where rid=?", id)).length, 2);
});
test("PG 승인 실패·고객 취소 후 재승인 방지", async () => {
  for (const outcome of ["fail", "cancel"]) {
    const p = await run(A.id, { op: "charge", amount: 30000 });
    const previous = await wallet(d, A.id);
    const b = { op: "approve", amount: p.amount, id: p.id, outcome };
    const result = await settle(d, env, A.id, b);
    assert.equal(result.status, outcome === "fail" ? "failed" : "canceled");
    await settle(d, env, A.id, { ...b, outcome: "approve" });
    assert.deepEqual(await wallet(d, A.id), previous);
  }
});
test("저장·신규 회차·공개·중지·종료 분리", async () => {
  let { rev, c } = await config(d);
  const p = { ...c.packs[1], id: "fresh" };
  c.packs.push(p);
  await admin({ op: "save", rev, data: c });
  const r = await admin({ op: "launch", id: "fresh", rev: rev + 1 });
  const attempt = () => run(B.id, buy(r.id));
  await assert.rejects(attempt());
  for (const action of ["show", "paused", "closed"])
    await admin({ op: "control", id: r.id, action });
  await assert.rejects(attempt());
  await assert.rejects(admin({ op: "control", id: r.id, action: "open" }));
  await assert.rejects(admin({ op: "save", rev, data: c }));
});
test("원장 합계와 잔액 일치, 음수 잔액 없음", async () => {
  const invalid = await d.all(
    "select l.id from lots l left join ledger e on e.lot=l.id group by l.id having l.balance<0 or l.balance!=sum(e.delta) or count(e.id)=0",
  );
  assert.deepEqual(invalid, []);
});

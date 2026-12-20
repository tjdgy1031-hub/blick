import { check, uuid, str } from "./catalog.mjs";
import { atomic, credit } from "./core.mjs";
function provider(d, env, p) {
  check(p.provider === env.PG_MODE, "결제 환경이 다릅니다.", 409);
  if (p.provider === "mock") {
    const get = () => d.one("select * from simulator where id=?", p.id);
    return {
      get,
      async confirm(b) {
        const status = { approve: "DONE", fail: "ABORTED", cancel: "CANCELED" }[
          b.outcome
        ];
        check(typeof status === "string");
        await d.run(
          "insert or ignore into simulator values(?,?,?,?)",
          p.id,
          p.amount,
          status,
          uuid(),
        );
        return get();
      },
      async cancel() {
        await d.run(
          "update simulator set status='CANCELED' where id=? and status='DONE'",
          p.id,
        );
        return get();
      },
    };
  }
  check(
    p.provider === "toss-test" &&
      env.TOSS_SECRET?.startsWith("test_sk_") &&
      env.TOSS_CLIENT?.startsWith("test_ck_"),
    "테스트 키를 확인하세요.",
    503,
  );
  async function request(path, body) {
    const res = await fetch(
      "https://api.tosspayments.com/v1/payments/" + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Basic " + btoa(env.TOSS_SECRET + ":"),
          "Content-Type": "application/json",
          ...(body
            ? {
                "Idempotency-Key":
                  (path === "confirm" ? "confirm-" : "refund-") + p.id,
              }
            : {}),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return null;
    const v = await res.json();
    check(
      v.currency === "KRW" &&
        v.orderId === p.id &&
        v.totalAmount === p.amount &&
        (!p.pkey || v.paymentKey === p.pkey),
      "PG 응답 검증 실패",
      502,
    );
    check(
      v.status !== "DONE" || v.balanceAmount === p.amount,
      "부분 취소 확인 필요",
      409,
    );
    return {
      status: v.status,
      id: v.orderId,
      amount: v.totalAmount,
      pkey: v.paymentKey,
    };
  }
  const get = () => request("orders/" + p.id);
  return {
    get,
    async confirm(b) {
      const paymentKey = str(b.paymentKey, 200);
      const confirmed =
        (await request("confirm", {
          paymentKey,
          orderId: p.id,
          amount: p.amount,
        })) || (await get());
      check(!confirmed || confirmed.pkey === paymentKey, "승인 키 불일치", 409);
      return confirmed;
    },
    async cancel() {
      return (
        (await request(encodeURIComponent(p.pkey) + "/cancel", {
          cancelReason: "미사용 충전 전액 취소",
        })) || (await get())
      );
    },
  };
}
// Processor I/O is outside the balance transaction. Reconciliation always reads processor state.
export async function settle(d, env, actor, b, admin = false) {
  const p = await d.one("select * from payments where id=?", str(b.id));
  check(p && (p.uid === actor || admin), "주문을 찾을 수 없습니다.", 404);
  const pg = provider(d, env, p);
  let v;
  if (b.op === "approve" && p.status === "ready") {
    check(p.uid === actor && b.amount === p.amount, "주문 금액을 확인하세요.");
    v = await pg.confirm(b);
  } else if (p.status === "canceling" && admin && b.op === "sync")
    v = await pg.cancel();
  else v = await pg.get();
  if (!v) return { status: p.status, unconfirmed: true };
  check(
    v.id === p.id &&
      v.amount === p.amount &&
      v.pkey &&
      (!p.pkey || p.pkey === v.pkey),
    "결제 금액 또는 주문번호 불일치",
    409,
  );
  return atomic(d, actor, uuid(), { id: p.id, status: v.status }, async (t) => {
    const current = await t.one("select * from payments where id=?", p.id);
    let status = current.status;
    if (status === "ready" && v.status === "DONE") {
      credit(t, "cash", p.amount, p.id, p.uid);
      status = "credited";
    } else if (
      status === "ready" &&
      ["ABORTED", "EXPIRED", "CANCELED"].includes(v.status)
    ) {
      status = v.status === "CANCELED" ? "canceled" : "failed";
    } else if (status === "canceling" && v.status === "CANCELED") {
      t.add(
        "update refunds set status='done',updated=? where ref=? and status='processing'",
        t.now,
        p.id,
      );
      status = "refunded";
    } else if (
      ["credited", "reserved"].includes(status) &&
      ["CANCELED", "PARTIAL_CANCELED"].includes(v.status)
    ) {
      status = "investigate";
    }
    if (status !== current.status) {
      t.add(
        "update payments set status=?,pkey=?,updated=? where id=?",
        status,
        v.pkey,
        t.now,
        p.id,
      );
      t.audit("PG", p.id, { before: current.status, status, amount: p.amount });
    }
    return { status };
  });
}
export async function reconcile(d, env) {
  const rows = await d.all(
    "select id from payments where status in ('ready','canceling') order by updated limit 8",
  );
  for (const r of rows) {
    try {
      await settle(d, env, "recovery", { op: "sync", id: r.id }, true);
    } catch {
      console.error("PG_RETRY", r.id);
    }
    await d.run("update payments set updated=? where id=?", Date.now(), r.id);
  }
  await d.run("delete from sessions where expires<?", Date.now());
  return rows.length;
}

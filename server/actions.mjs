import {
  check,
  int,
  str,
  uuid,
  draw,
  random,
  findProduct,
  validate,
  json,
} from "./catalog.mjs";
import {
  address,
  config,
  saveConfig,
  roundInsert,
  wallet,
  credit,
  spend,
  issue,
  order,
  changeLots,
} from "./core.mjs";
const list = (a) => {
  check(
    Array.isArray(a) &&
      a.length > 0 &&
      a.length <= 1000 &&
      a.every((v) => typeof v === "string") &&
      new Set(a).size === a.length,
    "선택한 상품을 확인해 주세요.",
  );
  return json(a);
};
async function buy(t, b, c) {
  const q = int(b.qty, 1, c.settings.limit),
    unit = b.unit,
    r = await t.one(
      "select * from rounds where id=? and visible=1 and status='open'",
      str(b.id),
    );
  check(r && !c.settings.paused, "현재 판매 중인 팩이 아닙니다.", 409);
  const p = JSON.parse(r.plan),
    s = JSON.parse(r.state),
    oid = uuid();
  check(t.now >= p.start && (!p.end || t.now < p.end), "판매 기간이 아닙니다.");
  check(
    b.price === p.price && q <= p.total - s.sold,
    "가격 또는 재고가 달라졌습니다. 새로고침해 주세요.",
    409,
  );
  check(
    ["cash", "P"].includes(unit) &&
      (await wallet(t, t.uid))[unit] >= q * p.price,
    "전체 신청 수량에 대한 잔액이 부족합니다.",
    409,
  );
  const start = s.sold + 1;
  const { won, closed } = draw(p, s, q),
    count = s.sold - start + 1;
  check(count > 0, "품절된 팩입니다.", 409);
  await spend(t, unit, count * p.price, oid);
  const items = won.map((x) => ({
    ...x,
    id: uuid(),
    uid: t.uid,
    oid,
    rid: r.id,
  }));
  function award(rule, item) {
    s.awards.push({ rule, seq: item?.seq || 0 });
    t.add(
      "insert into awards values(?,?,?,?,?)",
      r.id,
      rule,
      item?.seq || 0,
      item?.id || "",
      t.now,
    );
  }
  const last = items.find((x) => x.kind === "last");
  if (last) award("last", last);
  for (const [i, g] of p.bonus.entries()) {
    if (g.to < start || g.to > s.sold) continue;
    // Tickets are the immutable base draws. Only a completed cancellation voids a ticket.
    const prev = await t.all(
      `select i.uid,i.seq,i.oid from items i join orders o on i.oid=o.id where rid=? and i.kind='draw' and i.seq between ? and ? and i.status!='void' and (?='both' or o.unit=?)`,
      r.id,
      g.from,
      g.to,
      g.allow,
      g.allow,
    );
    const current = items.filter(
      (x) =>
        x.kind === "draw" &&
        x.seq >= g.from &&
        x.seq <= g.to &&
        (g.allow === "both" || g.allow === unit),
    );
    const pool = [...prev, ...current],
      rule = "bonus" + i;
    if (!pool.length) {
      award(rule, null);
      continue;
    }
    const { uid, seq, oid: parent } = pool[random(pool.length)];
    const gift = {
      id: uuid(),
      uid,
      seq,
      oid: parent,
      rid: r.id,
      g: g.product,
      kind: rule,
    };
    items.push(gift);
    award(rule, gift);
  }
  issue(t, items);
  order(t, oid, "pack", r.id, count * p.price, unit, count, {
    name: p.name,
    start,
    end: s.sold,
    requested: q,
    price: p.price,
  });
  t.add(
    "update rounds set state=?,status=? where id=?",
    json(s),
    closed ? "closed" : "open",
    r.id,
  );
  return { id: oid, count, amount: count * p.price, unit };
}
async function processItems(t, b, c, env) {
  const ids = list(b.ids),
    id = uuid();
  const items = await t.all(
    "select product from items where uid=? and id in (select value from json_each(?)) and status='held'",
    t.uid,
    ids,
  );
  check(
    items.length === b.ids.length,
    "이미 처리했거나 선택할 수 없는 상품입니다.",
    409,
  );
  if (b.op === "convert") {
    const products = items.map((x) => JSON.parse(x.product));
    check(
      products.every((p) => p.points > 0),
      "전환할 수 없는 상품이 있습니다.",
    );
    const amount = products.reduce((n, p) => n + p.points, 0);
    check(amount === b.amount, "전환 합계가 다릅니다.");
    credit(t, "convert", amount, id);
    order(t, id, "convert", "", amount, "P", items.length, {});
  } else {
    const { min, shipping, schedule } = c.settings;
    check(
      items.length >= min &&
        b.fee === shipping &&
        b.schedule === schedule &&
        b.consent === true,
      "배송 조건과 동의를 확인해 주세요.",
    );
    const a = b.address || {},
      data = {
        name: str(a.name, 50),
        phone: str(a.phone, 20),
        zip: str(a.zip, 5),
        street: str(a.street, 250),
      };
    check(
      /^\d{5}$/.test(data.zip) && /^[0-9 -]{9,20}$/.test(data.phone),
      "우편번호와 전화번호를 확인하세요.",
    );
    const cipher = await address(env, t.uid, data);
    await spend(t, "cash", shipping, id);
    order(t, id, "ship", "", shipping, "cash", items.length, {
      min,
      schedule,
      consent: t.now,
    });
    t.add(
      "insert into shipments values(?,?,?,'','','requested',?)",
      id,
      t.uid,
      cipher,
      t.now,
    );
    if (b.remember)
      t.add("update users set address=? where id=?", cipher, t.uid);
  }
  t.add(
    "update items set status=?,action=? where uid=? and id in (select value from json_each(?))",
    b.op === "convert" ? "converted" : "shipping",
    id,
    t.uid,
    ids,
  );
  return { id };
}
async function claim(t, b) {
  const reason = str(b.reason, 400),
    ref = str(b.id),
    id = uuid();
  check(
    !(await t.one(
      "select 1 from refunds where ref=? and status!='rejected'",
      ref,
    )),
    "이미 접수된 건입니다.",
    409,
  );
  const pay = b.kind === "charge";
  const row = await t.one(
    pay
      ? "select * from payments where id=? and uid=? and status='credited'"
      : "select * from orders where id=? and uid=? and kind='pack' and status='done'",
    ref,
    t.uid,
  );
  check(row, "대상 내역을 확인하세요.", 404);
  if (pay) {
    await spend(t, "cash", row.amount, id, ref);
    t.add("update payments set status='reserved' where id=?", ref);
  }
  t.add(
    "insert into refunds values(?,?,?,?,?,'requested',?,'',?,?)",
    id,
    t.uid,
    pay ? "charge" : "pack",
    ref,
    row.amount,
    reason,
    t.now,
    t.now,
  );
  t.audit("request", ref, { id, reason });
  return { id };
}
async function review(t, b) {
  const note = str(b.note, 400),
    r = await t.one(
      "select * from refunds where id=? and status='requested'",
      str(b.id),
    );
  check(r, "처리 가능한 요청이 없습니다.", 409);
  const user = { ...t, uid: r.uid },
    approve = b.approve === true;
  let status = approve ? "done" : "rejected";
  if (r.kind === "charge") {
    if (approve) status = "processing";
    else
      changeLots(user, r.id, [
        { id: r.ref, delta: r.amount, source: "cash", lid: uuid() },
      ]);
    t.add(
      "update payments set status=? where id=?",
      approve ? "canceling" : "credited",
      r.ref,
    );
  } else if (approve) {
    const items = await t.all(
      "select status,kind from items where oid=? and uid=?",
      r.ref,
      r.uid,
    );
    check(
      items.length &&
        items.every((x) => x.status === "held" && x.kind === "draw"),
      "배송·전환·보상 건이 있어 자동 회수할 수 없습니다. 연결 내역을 검토하세요.",
      409,
    );
    t.add("update items set status='void', action=? where oid=?", r.id, r.ref);
    t.add("update orders set status='canceled' where id=?", r.ref);
    const spent = await t.all(
      "select lot id,source,-delta delta from ledger where ref=? and uid=? and delta<0",
      r.ref,
      r.uid,
    );
    check(
      spent.reduce((n, x) => n + x.delta, 0) === r.amount,
      "원장 확인이 필요합니다.",
    );
    changeLots(
      user,
      r.id,
      spent.map((v) => ({ ...v, lid: uuid() })),
    );
  }
  t.add(
    "update refunds set status=?,note=?,updated=? where id=?",
    status,
    note,
    t.now,
    r.id,
  );
  t.audit("review", r.ref, { id: r.id, status, note });
  return { id: r.id, status, payment: status === "processing" ? r.ref : null };
}
export async function execute(t, b, env, admin) {
  const { rev, c } = await config(t),
    s = c.settings;
  if (["buy", "store", "ship", "convert"].includes(b.op)) {
    check(["mock", "toss-test"].includes(env.PG_MODE), "거래 중지", 503);
    check(
      !(await t.one(
        "select 1 from payments where uid=? and status='investigate'",
        t.uid,
      )),
      "결제 확인이 필요합니다.",
      409,
    );
  }
  if (b.op === "buy") return buy(t, b, c);
  if (b.op === "ship" || b.op === "convert") return processItems(t, b, c, env);
  if (b.op === "clearAddress") {
    t.add("update users set address=null where id=?", t.uid);
    return { ok: true };
  }
  if (b.op === "claim") return claim(t, b);
  if (b.op === "store") {
    const row = c.store.find((x) => x.sku === b.id && x.visible);
    check(
      !s.paused && row?.stock > 0 && row.price === b.price && b.rev === rev,
      "스토어 재고나 조건이 변경되었습니다.",
      409,
    );
    const g = findProduct(c, b.id),
      id = uuid();
    if (!row.convert) g.points = null;
    await spend(t, "P", row.price, id);
    row.stock--;
    saveConfig(t, c);
    issue(t, [
      { uid: t.uid, id: uuid(), oid: id, rid: id, seq: 1, kind: "store", g },
    ]);
    order(t, id, "store", row.sku, row.price, "P", 1, { name: g.name });
    return { id };
  }
  if (b.op === "charge") {
    check(
      !s.paused && s.charges.includes(int(b.amount)),
      "충전 금액을 확인하세요.",
    );
    const id = uuid(),
      provider = env.PG_MODE;
    check(
      ["mock", "toss-test"].includes(provider),
      "결제가 비활성화되었습니다.",
      503,
    );
    t.add(
      "insert into payments values(?,?,?,?,'ready',null,?,?)",
      id,
      t.uid,
      b.amount,
      provider,
      t.now,
      t.now,
    );
    t.audit("ready", id, { amount: b.amount, provider });
    return { id, amount: b.amount, provider };
  }
  check(admin, "관리자 권한이 필요합니다.", 403);
  if (b.op === "review") return review(t, b);
  if (b.op === "save") {
    check(
      b.rev === rev,
      "다른 변경이 있었습니다. 새로고침 후 다시 시도하세요.",
      409,
    );
    const next = validate(b.data);
    check(
      c.packs.every((p) => next.packs.some((x) => x.id === p.id)) &&
        c.products.every((p) => next.products.some((x) => x.sku === p.sku)),
      "삭제 대신 보관을 사용하세요.",
    );
    saveConfig(t, next);
    for (const k of Object.keys(next))
      if (json(c[k]) !== json(next[k]))
        t.audit("save", k, { before: c[k], after: next[k] });
    return { rev: rev + 1 };
  }
  if (b.op === "launch") {
    check(
      rev === b.rev &&
        !(await t.one(
          "select id from rounds where pack=? and status!='closed'",
          str(b.id),
        )),
      "기존 회차 종료 및 초안 저장 후 진행하세요.",
    );
    const id = uuid();
    t.batch.push(roundInsert(t.sql, c, b.id, id));
    t.audit("launch", id, { pack: b.id, rev });
    return { id };
  }
  if (b.op === "control") {
    const r = await t.one("select * from rounds where id=?", str(b.id));
    check(r, "회차 없음");
    const p = JSON.parse(r.plan);
    if (b.action === "copy") {
      p.description = str(b.description, 800);
      p.hero = str(b.hero);
      check(
        c.products.some((g) => g.img === p.hero) ||
          c.packs.some((x) => x.hero === p.hero),
      );
      t.add("update rounds set plan=? where id=?", json(p), r.id);
    } else if (["show", "hide"].includes(b.action))
      t.add(
        "update rounds set visible=? where id=?",
        +(b.action === "show"),
        r.id,
      );
    else {
      check(
        r.status !== "closed" &&
          ["paused", "closed", "open"].includes(b.action),
        "종료된 회차는 재개할 수 없습니다.",
      );
      t.add("update rounds set status=? where id=?", b.action, r.id);
    }
    t.audit("control", r.id, {
      action: b.action,
      previous: [
        r.status,
        r.visible,
        JSON.parse(r.plan).description,
        JSON.parse(r.plan).hero,
      ],
      current: [p.description, p.hero],
    });
    return { id: r.id };
  }
  if (b.op === "adjust") {
    const reason = str(b.reason, 300),
      amount = int(b.amount, -1000000, 1000000),
      id = uuid();
    check(
      amount && (await t.one("select id from users where id=?", str(b.id))),
    );
    if (amount > 0) credit(t, "event", amount, id, b.id);
    else {
      const rows = await t.all(
        "select * from lots where uid=? and source='event' and balance>0 order by created",
        b.id,
      );
      let left = -amount;
      const values = [];
      for (const x of rows) {
        const a = Math.min(x.balance, left);
        values.push({ id: x.id, lid: uuid(), source: x.source, delta: -a });
        left -= a;
        if (!left) break;
      }
      check(left === 0, "지급된 이벤트 P 잔액이 부족합니다.");
      changeLots({ ...t, uid: b.id }, id, values);
    }
    t.audit("event", b.id, { amount, reason, id });
    return { id };
  }
  if (b.op === "tracking") {
    const r = await t.one("select * from shipments where id=?", str(b.id));
    check(
      r &&
        {
          requested: ["packing", "sent"],
          packing: ["sent"],
          sent: ["sent", "delivered"],
        }[r.status]?.includes(b.status),
      "배송 상태를 확인하세요.",
    );
    const carrier = b.status === "packing" ? "" : str(b.carrier, 60),
      tracking = b.status === "packing" ? "" : str(b.tracking, 60);
    t.add(
      "update shipments set carrier=?, tracking=?, status=? where id=?",
      carrier,
      tracking,
      b.status,
      r.id,
    );
    t.add(
      "update items set status=? where action=?",
      b.status === "delivered" ? "delivered" : "shipping",
      r.id,
    );
    t.audit("tracking", r.id, { carrier, tracking, status: b.status });
    return { id: r.id };
  }
  check(false, "알 수 없는 요청입니다.", 404);
}

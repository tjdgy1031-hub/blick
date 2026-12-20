import {
  check,
  uuid,
  json,
  initial,
  freeze,
  fresh,
  int,
  publicProduct,
} from "./catalog.mjs";
const enc = new TextEncoder();
const b64 = (x) => btoa(String.fromCharCode(...new Uint8Array(x)));
const bytes = (x) => Uint8Array.from(atob(x), (v) => v.charCodeAt(0));
export const hash = async (s) =>
  b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));
export async function password(pass, salt) {
  let value = enc.encode(pass);
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey("raw", value, "PBKDF2", false, [
      "deriveBits",
    ]);
    value = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: enc.encode(salt + ":" + i),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    );
  }
  return b64(value);
}
export async function address(env, uid, v, read = false) {
  if (!v) return null;
  check(env.ADDRESS_KEY, "배송지 암호화 키가 설정되지 않았습니다.", 503);
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(env.ADDRESS_KEY),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const iv = read
      ? bytes(v.split(".")[0])
      : crypto.getRandomValues(new Uint8Array(12)),
    opts = { name: "AES-GCM", iv, additionalData: enc.encode(uid) };
  if (read)
    return JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(opts, key, bytes(v.split(".")[1])),
      ),
    );
  return (
    b64(iv) +
    "." +
    b64(await crypto.subtle.encrypt(opts, key, enc.encode(json(v))))
  );
}
export function database(db) {
  const sql = (q, ...a) => db.prepare(q).bind(...a);
  return {
    db,
    sql,
    one: (...a) => sql(...a).first(),
    all: async (...a) => (await sql(...a).all()).results,
    run: (...a) => sql(...a).run(),
  };
}
export function roundInsert(sql, c, id, rid = uuid(), visible = 0) {
  const p = freeze(c, id);
  return sql(
    "insert into rounds values(?,?,?,?,?,?,'open',?)",
    rid,
    p.id,
    p.name,
    json(p),
    json(fresh(p)),
    visible,
    Date.now(),
  );
}
export async function setup(d, trial) {
  if (await d.one("select id from settings where id='guard'")) return;
  const c = initial();
  const batch = [
    d.sql("insert into settings values('guard',0,'')"),
    d.sql("insert into settings values('catalog',0,?)", json(c)),
  ];
  if (trial)
    for (const p of c.packs)
      batch.push(roundInsert(d.sql, c, p.id, p.id + "-01", 1));
  try {
    await d.db.batch(batch);
  } catch (e) {
    if (!(await d.one("select id from settings where id='guard'"))) throw e;
  }
}
export async function config(d) {
  const { rev, data } = await d.one(
    "select * from settings where id='catalog'",
  );
  return { rev, c: JSON.parse(data) };
}
// Every business mutation commits only if no business commit intervened since the initial read.
// A stale revision violates NOT NULL and rolls back the whole D1 batch, including the receipt.
export async function atomic(d, uid, key, body, work) {
  check(
    typeof key === "string" && /^[a-zA-Z0-9_-]{12,100}$/.test(key),
    "작업 번호가 필요합니다.",
  );
  const fp = await hash(json(body));
  for (let i = 0; i < 8; i++) {
    const { rev } = await d.one("select rev from settings where id='guard'");
    const old = await d.one(
      "select * from requests where uid=? and key=?",
      uid,
      key,
    );
    if (old) {
      check(
        old.fingerprint === fp,
        "같은 작업 번호로 다른 요청을 보낼 수 없습니다.",
        409,
      );
      return JSON.parse(old.response);
    }
    const now = Date.now(),
      batch = [
        d.sql(
          "update settings set rev=case when rev=? then rev+1 else null end where id='guard'",
          rev,
        ),
      ];
    const add = (...a) => batch.push(d.sql(...a));
    const audit = (op, ref, data) =>
      add(
        "insert into audit values(?,?,?,?,?,?)",
        uuid(),
        uid,
        op,
        ref,
        json(data),
        now,
      );
    try {
      const result = await work({ ...d, uid, add, audit, batch, now });
      add(
        "insert into requests values(?,?,?,?,?)",
        uid,
        key,
        fp,
        json(result),
        now,
      );
      await d.db.batch(batch);
      return result;
    } catch (e) {
      if (
        (await d.one("select rev from settings where id='guard'")).rev === rev
      )
        throw e;
    }
  }
  check(false, "동시 요청이 많습니다. 같은 요청을 다시 시도하세요.", 503);
}
export async function wallet(d, uid) {
  const b = { cash: 0, event: 0, convert: 0 };
  for (const v of await d.all(
    "select source,sum(balance) amount from lots where uid=? group by source",
    uid,
  ))
    b[v.source] = v.amount;
  return { ...b, P: b.event + b.convert };
}
export function credit(t, source, amount, ref, uid = t.uid) {
  int(amount, 1, 1000000000000);
  t.add("insert into lots values(?,?,?,?,?)", ref, uid, source, amount, t.now);
  t.add(
    "insert into ledger values(?,?,?,?,?,?,?)",
    uuid(),
    uid,
    ref,
    ref,
    source,
    amount,
    t.now,
  );
}
export async function spend(t, unit, amount, ref, lot = null) {
  check(["cash", "P"].includes(unit));
  int(amount, 0, 1000000000000);
  if (!amount) return;
  let rows = await t.all(
    "select * from lots where uid=? and balance>0 and (source='cash')=? and (? is null or id=?) order by (source='event') desc,created,id",
    t.uid,
    +(unit === "cash"),
    lot,
    lot,
  );
  const values = [];
  for (const r of rows) {
    const v = Math.min(r.balance, amount);
    values.push({ id: r.id, delta: -v, source: r.source, lid: uuid() });
    amount -= v;
    if (!amount) break;
  }
  check(!amount, "잔액이 부족하거나 해당 결제 금액을 이미 사용했습니다.", 409);
  changeLots(t, ref, values);
}
export function changeLots(t, ref, values) {
  for (let i = 0; i < values.length; i += 500) {
    const data = json(values.slice(i, i + 500));
    t.add(
      "update lots set balance=balance+v.delta from (select value->>'id' lot,value->>'delta' delta from json_each(?)) v where lots.id=v.lot and uid=?",
      data,
      t.uid,
    );
    t.add(
      "insert into ledger select value->>'lid',?,?,value->>'id',value->>'source',value->>'delta',? from json_each(?)",
      t.uid,
      ref,
      t.now,
      data,
    );
  }
}
export function order(t, id, kind, ref, amount, unit, count, detail) {
  t.add(
    "insert into orders values(?,?,?,?,?,?,?,'done',?,?)",
    id,
    t.uid,
    kind,
    ref,
    amount,
    unit,
    count,
    json(detail),
    t.now,
  );
}
export function issue(t, items) {
  const all = items.map(({ uid, oid, rid, seq, kind, g, id }) => ({
    uid,
    oid,
    rid,
    seq,
    kind,
    id,
    g: publicProduct(g),
    cost: g.cost,
  }));
  for (let i = 0; i < all.length; i += 100) {
    t.add(
      `insert into items select value->>'id',value->>'uid',value->>'oid',value->>'rid',value->>'seq',value->>'kind',value->'g'->>'sku',value->'g'->>'grade',value->'g'->>'rank',value->'g',value->>'cost','held',null,? from json_each(?)`,
      t.now,
      json(all.slice(i, i + 100)),
    );
  }
}
export function saveConfig(t, c) {
  t.add("update settings set data=?,rev=rev+1 where id='catalog'", json(c));
}
export async function rate(d, name, max, period = 60) {
  const bucket = Math.floor(Date.now() / 1000 / period),
    id = await hash(name + ":" + bucket);
  const v = await d.one(
    "insert into limits values(?,1,?) on conflict(id) do update set hits=hits+1 returning hits",
    id,
    (bucket + 1) * period,
  );
  if (Math.random() < 0.01)
    await d.run(
      "delete from limits where expires<?",
      Math.floor(Date.now() / 1000),
    );
  check(v.hits <= max, "요청이 많습니다. 잠시 후 다시 시도해 주세요.", 429);
}

import {
  card,
  findProduct,
  publicProduct,
  check,
  str,
  int,
} from "./catalog.mjs";
import { address, config, wallet, hash } from "./core.mjs";
const offset = (u) => int(Number(u.get("page") || 0), 0, 99999) * 40;
const unpack = (x) => ({ ...x, product: JSON.parse(x.product) });
export const consentVersion = async (s) =>
  hash(JSON.stringify([s.terms, s.privacy, s.refund, s.fee, s.validity]));
export async function home(d, user, admin, env) {
  const { rev, c } = await config(d),
    s = c.settings;
  const { commission, conversion, ...settings } = s;
  const rounds = await d.all(
    "select * from rounds where visible=1 order by created desc, rowid asc limit 40",
  );
  const hits = await d.all(
    `select i.seq,i.product,i.kind,r.name,i.created from items i join rounds r on r.id=i.rid where r.visible=1 and i.status!='void' and (i.rank=0 or i.kind!='draw') order by i.created desc,i.rowid desc limit 10`,
  );
  const store = c.store
    .filter(
      (g) =>
        g.visible && c.products.some((p) => p.sku === g.sku && !p.archived),
    )
    .map((g) => ({ ...g, product: publicProduct(findProduct(c, g.sku)) }));
  return {
    rev,
    settings,
    consent: await consentVersion(s),
    grades: c.grades,
    rounds: rounds.map(card),
    hits: hits.map(unpack),
    store,
    admin,
    stage: env.STAGE_LOCK === "yes",
    mode: env.PG_MODE || "off",
    client: env.PG_MODE === "toss-test" ? env.TOSS_CLIENT : null,
    user: user
      ? { id: user.id, login: user.login, wallet: await wallet(d, user.id) }
      : null,
  };
}
export async function privateRead(d, uid, path, u, env, admin) {
  const off = offset(u),
    id = u.get("id");
  if (path === "locker") {
    const grade = u.get("grade") || "",
      status = u.get("status") || "";
    const sql =
        " from items where uid=? and (?='' or grade=?) and (?='' or status=?)",
      args = [uid, grade, grade, status, status];
    const rows = await d.all(
      "select id,rid,seq,oid,kind,product,status,action,created" +
        sql +
        " order by rank,created desc,seq limit 40 offset ?",
      ...args,
      off,
    );
    return {
      rows: rows.map(unpack),
      ...(await d.one("select count(*) total" + sql, ...args)),
      address: await address(
        env,
        uid,
        (await d.one("select address from users where id=?", uid)).address,
        true,
      ),
    };
  }
  if (path === "result") {
    const order = await d.one(
      "select * from orders where uid=? and id=?",
      uid,
      str(id),
    );
    check(order, "주문을 찾을 수 없습니다.", 404);
    const summary = order.count > 20;
    const rows = await d.all(
      `select kind,product,seq,status,${summary ? "count(*)" : "1"} qty from items where uid=? and ${["ship", "convert"].includes(order.kind) ? "action" : "oid"}=? ${summary ? "group by product,kind,status order by rank" : "order by seq"}`,
      uid,
      id,
    );
    return { order, summary, rows: rows.map(unpack) };
  }
  if (path === "history") {
    const q = u.get("tab"),
      tables = {
        orders: "*",
        ledger: "*",
        payments: "id,amount,status,created,provider",
        shipments: "id,carrier,tracking,status,created",
        refunds: "*",
      };
    check(Object.hasOwn(tables, q));
    return d.all(
      "select " +
        tables[q] +
        " from " +
        q +
        " where uid=? order by created desc,rowid desc limit 40 offset ?",
      uid,
      off,
    );
  }
  check(admin, "관리자 권한이 필요합니다.", 403);
  if (path === "manage") {
    const { c, rev } = await config(d);
    return {
      c,
      rev,
      rounds: (
        await d.all("select * from rounds order by created desc limit 100")
      ).map(card),
    };
  }
  if (path === "report") {
    return {
      ...(await d.one(
        `select coalesce(sum(case when unit='cash' and kind='pack' then amount end),0) sales,coalesce(sum(case when unit='P' and kind in ('pack','store') then amount end),0) points,coalesce(sum(case when kind='pack' then count end),0) packs from orders where status='done'`,
      )),
      ...(await d.one(
        "select coalesce(sum(amount),0) pg from payments where status in ('credited','reserved','canceling')",
      )),
      ...(await d.one(
        "select coalesce(sum(cost),0) cost,count(*)-count(cost) missing,count(*) issued from items where status not in ('void','converted')",
      )),
      ...(await d.one(
        "select count(*) pending from payments where status in ('investigate','canceling','ready')",
      )),
    };
  }
  if (path === "adminList") {
    const q = u.get("tab");
    const cols = {
      users:
        "id,login,created,(select coalesce(sum(balance),0) from lots where uid=users.id and source='cash') cash,(select coalesce(sum(balance),0) from lots where uid=users.id and source!='cash') points",
      payments: "id,uid,status,provider,amount,created,updated",
      shipments: "*",
      orders: "*",
      ledger: "*",
      refunds: "*",
      audit: "*",
      items:
        "id,uid,oid,rid,seq,kind,product->>'name' name,status,action,created",
    };
    check(Object.hasOwn(cols, q));
    const filters = {
      users: ["id", "login"],
      payments: ["id", "uid"],
      shipments: ["id", "uid"],
      orders: ["id", "uid", "ref"],
      ledger: ["id", "uid", "ref", "lot"],
      refunds: ["id", "uid", "ref"],
      audit: ["id", "actor", "ref"],
      items: ["id", "uid", "oid", "action", "rid"],
    }[q];
    const rows = await d.all(
      "select " +
        cols[q] +
        " from " +
        q +
        (id ? " where " + filters.map((k) => k + "=?").join(" or ") : "") +
        " order by created desc,rowid desc limit 40 offset ?",
      ...(id ? filters.map(() => id) : []),
      off,
    );
    if (q === "shipments")
      for (const r of rows)
        r.address = await address(env, r.uid, r.address, true);
    return rows;
  }
  check(false, "페이지가 없습니다.", 404);
}

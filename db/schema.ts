import {
  sqliteTable,
  blob,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
const id = () => text().primaryKey().notNull(),
  s = () => text().notNull(),
  n = () => integer().notNull();
export const users = sqliteTable("users", {
  id: id(),
  login: s().unique(),
  digest: s(),
  consent: s(),
  address: text(),
  created: n(),
});
export const sessions = sqliteTable("sessions", {
  hash: id(),
  uid: s(),
  expires: n(),
});
export const limits = sqliteTable("limits", {
  id: id(),
  hits: n(),
  expires: n(),
});
export const settings = sqliteTable("settings", {
  id: id(),
  rev: n(),
  data: s(),
});
export const rounds = sqliteTable("rounds", {
  id: id(),
  pack: s(),
  name: s(),
  plan: s(),
  state: s(),
  visible: n(),
  status: s(),
  created: n(),
});
export const orders = sqliteTable(
  "orders",
  {
    id: id(),
    uid: s(),
    kind: s(),
    ref: s(),
    amount: n(),
    unit: s(),
    count: n(),
    status: s(),
    detail: s(),
    created: n(),
  },
  (t) => [index("ix_orders").on(t.uid, t.created)],
);
export const items = sqliteTable(
  "items",
  {
    id: id(),
    uid: s(),
    oid: s(),
    rid: s(),
    seq: n(),
    kind: s(),
    sku: s(),
    grade: s(),
    rank: n(),
    product: s(),
    cost: integer(),
    status: s(),
    action: text(),
    created: n(),
  },
  (t) => [
    index("ix_items").on(t.uid, t.status, t.rank, t.created),
    index("ix_oid").on(t.oid),
    uniqueIndex("ix_draw").on(t.rid, t.seq, t.kind),
  ],
);
export const awards = sqliteTable(
  "awards",
  { rid: s(), rule: s(), seq: n(), item: s(), created: n() },
  (t) => [primaryKey({ columns: [t.rid, t.rule] })],
);
export const lots = sqliteTable(
  "lots",
  { id: id(), uid: s(), source: s(), balance: n(), created: n() },
  (t) => [index("ix_lots").on(t.uid, t.balance)],
);
export const ledger = sqliteTable(
  "ledger",
  {
    id: id(),
    uid: s(),
    ref: s(),
    lot: s(),
    source: s(),
    delta: n(),
    created: n(),
  },
  (t) => [index("ix_money").on(t.uid, t.created), index("ix_ref").on(t.ref)],
);
export const payments = sqliteTable("payments", {
  id: id(),
  uid: s(),
  amount: n(),
  provider: s(),
  status: s(),
  pkey: text().unique(),
  updated: n(),
  created: n(),
});
export const processor = sqliteTable("simulator", {
  id: id(),
  amount: n(),
  status: s(),
  pkey: s(),
});
export const refunds = sqliteTable(
  "refunds",
  {
    id: id(),
    uid: s(),
    kind: s(),
    ref: s(),
    amount: n(),
    status: s(),
    reason: s(),
    note: s(),
    created: n(),
    updated: n(),
  },
  (t) => [index("ix_claim").on(t.ref, t.status)],
);
export const shipments = sqliteTable("shipments", {
  id: id(),
  uid: s(),
  address: s(),
  carrier: s(),
  tracking: s(),
  status: s(),
  created: n(),
});
export const audit = sqliteTable("audit", {
  id: id(),
  actor: s(),
  operation: s(),
  ref: s(),
  detail: s(),
  created: n(),
});
export const requests = sqliteTable(
  "requests",
  { uid: s(), key: s(), fingerprint: s(), response: s(), created: n() },
  (t) => [primaryKey({ columns: [t.uid, t.key] })],
);

// Small chunks keep individual SQL statements within the D1 export/import limit.
export const stageImages = sqliteTable(
  "stage_images",
  { id: s(), part: n(), data: blob({ mode: "buffer" }).notNull() },
  (t) => [primaryKey({ columns: [t.id, t.part] })],
);

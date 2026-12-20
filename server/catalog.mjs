import seeds from "./seed.json" with { type: "json" };
import { z } from "zod";
export const uuid = () => crypto.randomUUID(),
  json = JSON.stringify;
export function check(
  ok,
  message = "요청 정보를 확인해 주세요.",
  status = 400,
) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const int = (v, min = 1, max = 1000000000) => {
  check(
    Number.isSafeInteger(v) && v >= min && v <= max,
    "허용 범위의 정수만 입력해 주세요.",
  );
  return v;
};
export const str = (v, len = 200) => {
  check(typeof v === "string" && v.trim() && v.length <= len);
  return v.trim();
};
const number = z.number().int().min(0).max(1000000000),
  positive = number.min(1);
const label = z.string().trim().min(1).max(90),
  key = z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/);
const photo = z
  .string()
  .regex(/^\/(assets\/[\w.-]+\.(png|svg)|media\/[a-f0-9-]{36})$/);
const product = z.object({
  sku: key,
  number: z.string().max(60).optional(),
  name: label,
  img: photo,
  grade: key,
  value: number,
  points: number.nullable(),
  cost: number.nullable(),
  description: z.string().max(800),
  archived: z.boolean(),
});
const pack = z.object({
  id: key,
  name: label,
  series: label,
  description: z.string().max(800),
  hero: photo,
  total: positive.max(100000),
  price: positive.max(1000000),
  start: number.or(z.number().int().positive()),
  end: z.number().int().nonnegative(),
  main: z.array(key),
  stop: z.boolean(),
  last: key.or(z.literal("")),
  groups: z.array(z.object({ sku: key, count: positive })).max(150),
  bonus: z
    .array(
      z.object({
        from: positive,
        to: positive,
        sku: key,
        allow: z.enum(["both", "cash", "P"]),
      }),
    )
    .max(20),
  archived: z.boolean(),
});
const schema = z.object({
  packs: z.array(pack).max(60),
  products: z.array(product).max(500),
  grades: z
    .array(
      z.object({
        id: key,
        name: label,
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
      }),
    )
    .min(1)
    .max(20),
  store: z
    .array(
      z.object({
        sku: key,
        stock: number,
        price: positive,
        convert: z.boolean(),
        visible: z.boolean(),
      }),
    )
    .max(100),
  settings: z.object({
    paused: z.boolean(),
    limit: positive.max(1000),
    charges: z.array(positive.max(2000000)).min(1).max(15),
    shipping: number,
    min: positive.max(1000),
    schedule: label,
    notice: z.string().max(600),
    title: label,
    subtitle: label,
    guide: z.string().max(2000),
    terms: z.string().max(3000),
    privacy: z.string().max(3000),
    refund: z.string().max(1500),
    validity: z.string().max(500),
    fee: z.string().max(500),
    conversion: number.max(100),
    rareRate: number.max(100).default(90),
    upperRate: number.max(100).default(50),
    commission: number.max(100),
  }),
});
export function validate(input) {
  const test = schema.safeParse(input);
  check(
    test.success,
    test.success
      ? ""
      : "설정 확인 · " +
          test.error.issues[0].path.join(".") +
          " 값이 잘못되었습니다.",
  );
  const data = test.data;
  check(
    new TextEncoder().encode(json(data)).length < 650000,
    "설정 용량을 초과했습니다.",
  );
  for (const list of [data.packs, data.grades, data.products, data.store])
    check(
      new Set(list.map((x) => x.id || x.sku)).size === list.length,
      "중복된 코드가 있습니다.",
    );
  for (const p of data.products)
    check(
      data.grades.some((g) => g.id === p.grade),
      "등록되지 않은 등급입니다.",
    );
  for (const row of data.store)
    check(
      data.products.some((p) => p.sku === row.sku),
      "스토어 상품을 확인해 주세요.",
    );
  return data;
}
export function initial() {
  const products = [],
    packs = [];
  for (const p of Object.values(seeds)) {
    function add(g) {
      const sku = g.productSku || g.sku;
      if (!products.some((x) => x.sku === sku))
        products.push({
          sku,
          number: sku,
          name: g.name,
          img: "/" + g.img,
          grade: g.grade === "lastone" ? "legendary" : g.grade,
          value: g.value,
          points: g.points,
          cost: null,
          description:
            g.description ||
            [g.pieces && g.pieces + "피스", g.age].filter(Boolean).join(" · "),
          archived: false,
        });
      return sku;
    }
    packs.push({
      ...p,
      hero: "/" + p.hero,
      groups: p.groups.map((g) => ({ sku: add(g), count: g.count })),
      start: 0,
      end: 0,
      stop: true,
      main: ["legendary"],
      last: add(p.lastGift),
      bonus: p.earlyGifts.map((g, i) => ({
        sku: add(g),
        from: 4000 * i + 1,
        to: 4000 * (i + 1),
        allow: "both",
      })),
      archived: false,
    });
  }
  return validate({
    products,
    packs,
    grades: ["legendary", "epic", "rare", "common"].map((id, i) => ({
      id,
      name: ["레전더리", "에픽", "레어", "커먼"][i],
      color: ["#ad6606", "#7c49bb", "#2267bc", "#526b63"][i],
    })),
    store: ["75400", "76459", "75440", "40975"].map((sku) => ({
      sku,
      stock: 5,
      price: products.find((g) => g.sku === sku).value,
      visible: true,
      convert: false,
    })),
    settings: {
      paused: false,
      limit: 1000,
      charges: [10000, 30000, 50000, 100000, 1000000],
      shipping: 0,
      min: 1,
      schedule: "테스트 전용 · 실제 발송 없음",
      notice: "",
      title: "나만의 은하계를",
      subtitle: "여는 순간",
      guide:
        "원하는 팩에서 수량과 결제 수단을 선택하세요. 뽑은 상품은 보관함에서 배송을 신청하거나 P로 전환할 수 있어요.",
      terms:
        "비공개 테스트에만 사용되며 실제 결제, 상품 지급과 배송은 없습니다.",
      privacy:
        "테스트 계정 식별자와 거래 내역을 서버에 저장합니다. 실제 개인정보는 입력하지 마세요.",
      refund: "테스트 충전 건은 전액 미사용 시 관리자 확인 후 모의 환불됩니다.",
      fee: "미확정",
      validity: "미확정",
      conversion: 90,
      commission: 3,
    },
  });
}
export function findProduct(c, sku) {
  const p = c.products.find((x) => x.sku === sku && !x.archived);
  check(p, "상품이 없거나 보관되었습니다. " + sku);
  return {
    ...p,
    rank: c.grades.findIndex((x) => x.id === p.grade),
    tier: c.grades.find((g) => g.id === p.grade),
  };
}
export function freeze(c, id) {
  const p = c.packs.find((x) => x.id === id && !x.archived);
  check(p, "팩이 없거나 보관되었습니다.");
  check(
    !p.end || p.end > Math.max(Date.now(), p.start),
    "판매 기간을 확인하세요.",
  );
  check(
    p.groups.reduce((t, g) => t + g.count, 0) === p.total,
    "상품 수량 합계가 전체 팩 수와 다릅니다.",
  );
  check(
    new Set(p.groups.map((g) => g.sku)).size === p.groups.length,
    "같은 상품은 수량을 합쳐 주세요.",
  );
  const groups = p.groups.map((g) => ({
    ...findProduct(c, g.sku),
    count: g.count,
  }));
  const main = groups.filter((g) => p.main.includes(g.grade));
  check(main.length || (!p.last && !p.stop), "주요 상품이 없습니다.");
  check(
    groups
      .filter((g) => p.main.includes(g.grade) || g.rank <= 1)
      .reduce((a, g) => a + g.count, 0) <= 2000,
    "개별 표시 상위 상품은 최대 2,000개입니다.",
  );
  const bonus = p.bonus.map((g) => {
    check(g.from <= g.to && g.to <= p.total, "추첨 구간을 확인하세요.");
    return { ...g, product: findProduct(c, g.sku) };
  });
  return {
    ...p,
    groups,
    bonus,
    last: p.last ? findProduct(c, p.last) : null,
    grades: c.grades,
    terms: {
      refund: c.settings.refund,
      validity: c.settings.validity,
      fee: c.settings.fee,
    },
  };
}
export function fresh(plan) {
  return {
    left: plan.groups.map((g) => g.count),
    hits: plan.groups.map(() => []),
    sold: 0,
    awards: [],
  };
}
export function random(n) {
  int(n);
  const buf = new Uint32Array(1),
    bound = Math.floor(4294967296 / n) * n;
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= bound);
  return buf[0] % n;
}
export function draw(p, s, q, rng = random) {
  const won = [];
  let main = p.groups.reduce(
    (a, g, i) => a + (p.main.includes(g.grade) ? s.left[i] : 0),
    0,
  );
  for (let k = 0; k < q && s.sold < p.total && (!p.stop || main > 0); k++) {
    let v = rng(p.total - s.sold),
      i = 0;
    while (v >= s.left[i]) v -= s.left[i++];
    const g = p.groups[i];
    s.left[i]--;
    s.sold++;
    if (p.main.includes(g.grade) || g.rank <= 1) s.hits[i].push(s.sold);
    won.push({ g, seq: s.sold, kind: "draw" });
    if (p.main.includes(g.grade) && --main === 0 && p.last)
      won.push({ g: p.last, seq: s.sold, kind: "last" });
  }
  return { won, closed: s.sold === p.total || (p.stop && main === 0) };
}
export const publicProduct = ({ cost, archived, ...p }) => p;
export function card(row) {
  const p = JSON.parse(row.plan),
    state = JSON.parse(row.state);
  return {
    ...p,
    id: row.id,
    pack: row.pack,
    visible: row.visible,
    status: row.status,
    state,
    groups: p.groups.map(publicProduct),
    bonus: p.bonus.map((b) => ({ ...b, product: publicProduct(b.product) })),
    last: p.last && publicProduct(p.last),
  };
}

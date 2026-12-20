"use client";
import { useEffect, useState, useRef } from "react";
import { api, num, date, nameOf, tabs, useData, Pager, Refresh } from "./ui";
import Projection from "./projection";
import { Auth } from "./account";
const fmt = (n) => (n ? new Date(n + 32400000).toISOString().slice(0, 16) : "");
const labels = {
  id: "번호",
  uid: "고객",
  name: "상품명",
  oid: "주문",
  rid: "회차",
  created: "생성 시각",
  updated: "변경 시각",
  ref: "관련 번호",
  reason: "사유",
  note: "처리 의견",
  source: "출처",
  amount: "금액",
  delta: "증감",
  count: "수량",
  unit: "단위",
  status: "상태",
  kind: "유형",
  actor: "처리자",
  operation: "작업",
  detail: "내용",
  address: "배송지",
  tracking: "송장",
  carrier: "택배사",
  login: "아이디",
  provider: "결제사",
  seq: "순번",
  action: "처리 번호",
  lot: "지급 번호",
  cash: "충전금",
  points: "P",
};
const ops = {
  report: "실적",
  rounds: "판매 회차",
  packs: "팩 편집",
  products: "상품",
  grades: "등급",
  store: "P 스토어",
  settings: "운영 설정",
  calc: "손익 계산기",
  users: "고객",
  ...tabs,
  items: "지급 상품",
  audit: "변경 이력",
};
function Photo({ obj, field, update, fail }) {
  const file = useRef();
  async function upload(f) {
    try {
      if (
        !f ||
        !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
        f.size > 8000000
      )
        throw Error("8MB 이하의 PNG·JPG·WebP 사진을 선택하세요.");
      const img = await createImageBitmap(f),
        c = document.createElement("canvas"),
        scale = Math.min(1, 1050 / Math.max(img.width, img.height));
      c.width = img.width * scale;
      c.height = img.height * scale;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      img.close();
      const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
      const r = await api("upload", blob);
      update(obj, field, r.img);
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <div
      className="upload row"
      tabIndex={0}
      onPaste={(e) => {
        const f = e.clipboardData.files[0];
        if (f) {
          e.preventDefault();
          upload(f);
        }
      }}
    >
      <img alt="미리보기" src={obj[field]} />
      <input
        hidden
        type="file"
        ref={file}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => upload(e.target.files[0])}
      />
      <button className="ghost" onClick={() => file.current.click()}>
        사진 선택
      </button>
      이 영역을 클릭한 뒤 붙여넣기
    </div>
  );
}
function Records({ tab, rev, run, fail, busy }) {
  const [id, search] = useState(""),
    [page, to] = useState(0);
  const [rows, loading] = useData(
    "adminList?tab=" + tab + "&id=" + encodeURIComponent(id) + "&page=" + page,
    rev,
  );
  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          to(0);
          search(new FormData(e.target).get("search"));
        }}
      >
        <input
          name="search"
          placeholder="고객·주문·관련 번호 또는 아이디 정확히 입력"
        />
        <button className="ghost">조회</button>
      </form>
      {rows
        ? rows.map((r) => (
            <div key={r.id} className="panel entry">
              <div className="facts">
                {Object.entries(r).map(([k, v]) => (
                  <div key={k}>
                    <small>{labels[k] || k}</small>
                    {k === "detail" ? (
                      <details>
                        <summary>상세 보기</summary>
                        <pre>{JSON.stringify(JSON.parse(v), null, 2)}</pre>
                      </details>
                    ) : typeof v === "object" ? (
                      Object.values(v || {}).join(" ")
                    ) : ["created", "updated"].includes(k) ? (
                      date(v)
                    ) : ["status", "kind", "source", "unit"].includes(k) ? (
                      nameOf(v)
                    ) : (
                      v
                    )}
                  </div>
                ))}
              </div>
              <div className="row wrap">
                {tab === "payments" && (
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() =>
                      run({ op: "sync", id: r.id }, (v) =>
                        fail(v.unconfirmed ? "PG 확인 대기" : nameOf(v.status)),
                      )
                    }
                  >
                    PG 재조회·복구
                  </button>
                )}
                {tab === "users" && (
                  <button
                    className="ghost"
                    onClick={() => {
                      const amount = Number(
                        prompt("이벤트 P 증감액 (회수 시 음수)"),
                      );
                      if (amount) {
                        const reason = prompt("사유 필수");
                        if (reason)
                          run({ op: "adjust", id: r.id, amount, reason });
                      }
                    }}
                  >
                    이벤트 P 조정
                  </button>
                )}
                {tab === "refunds" &&
                  r.status === "requested" &&
                  [false, true].map((approve) => (
                    <button
                      key={String(approve)}
                      className="ghost"
                      disabled={busy}
                      onClick={() => {
                        const note = prompt(
                          (approve ? "승인" : "반려") +
                            " 사유 · 지급 상품의 주문번호로 연결 내역을 확인하세요.",
                        );
                        if (note)
                          run(
                            { op: "review", id: r.id, note, approve },
                            async (v) => {
                              if (v.payment) {
                                const q = await api("action", {
                                  op: "sync",
                                  id: v.payment,
                                });
                                fail(
                                  nameOf(q.status) +
                                    " · 새로고침해 확인하세요.",
                                );
                              }
                            },
                          );
                      }}
                    >
                      {approve ? "승인" : "반려"}
                    </button>
                  ))}
                {tab === "shipments" &&
                  (
                    {
                      requested: ["packing", "sent"],
                      packing: ["sent"],
                      sent: ["sent", "delivered"],
                    }[r.status] || []
                  ).map((status) => (
                    <button
                      key={status}
                      className="ghost"
                      onClick={() => {
                        const carrier =
                            status === "packing"
                              ? ""
                              : prompt("택배사", r.carrier),
                          tracking =
                            status === "packing"
                              ? ""
                              : prompt("송장번호", r.tracking);
                        if (carrier !== null && tracking !== null)
                          run({
                            op: "tracking",
                            id: r.id,
                            status,
                            carrier,
                            tracking,
                          });
                      }}
                    >
                      {status === "sent" && r.status === "sent"
                        ? "송장 수정"
                        : nameOf(status)}
                    </button>
                  ))}
              </div>
            </div>
          ))
        : loading}
      <Pager page={page} set={to} next={rows?.length === 40} />
    </>
  );
}
function Report({ rev, run, fail }) {
  const [r, wait] = useData("report", rev);
  if (!r) return wait;
  return (
    <>
      <h3>테스트 DB 거래 집계</h3>
      <div className="stats">
        {Object.entries({
          "충전금 팩 판매액": num(r.sales) + "원",
          "PG 순승인액": num(r.pg) + "원",
          "사용 P": num(r.points) + " P",
          "팩 판매량": num(r.packs) + "개",
          "지급 원가": num(r.cost) + "원",
          "원가 미입력": num(r.missing) + "개",
          "판매 차익": r.missing ? "산출 보류" : num(r.sales - r.cost) + "원",
          "결제 확인 대상": r.pending + "건",
        }).map(([k, v]) => (
          <article key={k} className="panel">
            <small>{k}</small>
            <h3>{v}</h3>
          </article>
        ))}
      </div>
      <p>
        차익은 충전금으로 판매한 팩 금액에서 전환·회수분을 제외한 모든 지급
        상품의 입력 원가를 뺀 값입니다. 수수료·배송·세금은 제외됩니다. 모의
        승인액은 실제 매출이 아닙니다.
      </p>
      <button
        className="ghost"
        onClick={() =>
          run({ op: "reconcile" }, (v) => fail(v.count + "건 재조회"))
        }
      >
        승인·환불 대기 재조회
      </button>
    </>
  );
}
function Editor({ data, tab, run, fail, busy, refresh }) {
  const [c, replace] = useState(() => structuredClone(data.c)),
    [idx, pick] = useState(0),
    [dirty, mark] = useState(false);
  const s = c.settings,
    pack = c.packs[idx] || c.packs[0],
    product = c.products[idx],
    editing = [
      "products",
      "packs",
      "grades",
      "settings",
      "store",
      "calc",
    ].includes(tab);
  useEffect(() => {
    if (!dirty) return;
    const before = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const nav = (e) => {
      if (
        e.target.closest("[data-admin-switch]") &&
        !confirm("저장하지 않은 변경을 버릴까요?")
      )
        e.stopPropagation();
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", nav, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("click", nav, true);
    };
  }, [dirty]);
  function redraw() {
    replace({ ...c });
    mark(true);
  }
  function update(o, k, v) {
    o[k] = v;
    redraw();
  }
  function field(o, k, l, type = "text", options = null) {
    const shared = {
      value: type === "datetime-local" ? fmt(o[k]) : (o[k] ?? ""),
      onChange: (e) =>
        update(
          o,
          k,
          type === "number"
            ? e.target.value === "" && ["cost", "points"].includes(k)
              ? null
              : Number(e.target.value)
            : type === "datetime-local"
              ? e.target.value
                ? Date.parse(e.target.value + ":00+09:00")
                : 0
              : e.target.value,
        ),
    };
    return (
      <label key={k}>
        {l}
        {options ? (
          <select {...shared}>
            {options.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        ) : type === "area" ? (
          <textarea {...shared} />
        ) : (
          <input type={type} {...shared} />
        )}
      </label>
    );
  }
  const check = (o, k, l) => (
    <label className="row">
      <input
        type="checkbox"
        checked={o[k]}
        onChange={(e) => update(o, k, e.target.checked)}
      />
      {l}
    </label>
  );
  const products = c.products.map((g) => [
    g.sku,
    (g.archived ? "[보관] " : "") + g.sku + " · " + g.name,
  ]);
  const sel = (o, k, l, opts = products) => field(o, k, l, "text", opts);
  const add = (list, obj) => {
    list.push(obj);
    redraw();
  };
  const del = (list, i) => (
    <button
      className="ghost"
      onClick={() => {
        list.splice(i, 1);
        redraw();
      }}
    >
      제외
    </button>
  );
  const addProduct = () => {
    const sku = prompt("중복되지 않는 제품번호 (영문, 숫자, - 또는 _)");
    if (sku) {
      add(c.products, {
        sku,
        name: "새 상품",
        number: sku,
        grade: c.grades[0].id,
        img: "/assets/single-brick.svg",
        cost: null,
        points: null,
        value: 0,
        description: "",
        archived: false,
      });
      pick(c.products.length - 1);
    }
  };
  const addPack = () => {
    add(c.packs, {
      id: crypto.randomUUID(),
      name: "새 팩",
      series: "BLICK",
      hero: "/assets/single-brick.svg",
      description: "",
      total: 1,
      price: 900,
      start: 0,
      end: 0,
      main: [c.grades[0].id],
      stop: false,
      groups: [],
      bonus: [],
      last: "",
      archived: false,
    });
    pick(c.packs.length - 1);
  };
  const picker = (list) => (
    <select
      aria-label="편집 대상"
      value={idx}
      onChange={(e) => pick(Number(e.target.value))}
    >
      {list.map((x, i) => (
        <option key={i} value={i}>
          {x.archived ? "[보관] " : ""}
          {x.sku || x.series} · {x.name}
        </option>
      ))}
    </select>
  );
  const act = (r, action, extra = {}) =>
    run({ op: "control", id: r.id, action, ...extra });
  const rows = pack.groups.map((g) => ({
    ...c.products.find((x) => x.sku === g.sku),
    count: g.count,
  }));
  return (
    <>
      {editing && (
        <div className="row between sticky">
          <b>
            {dirty ? "저장하지 않은 변경" : "설정 편집"} · v{data.rev}
          </b>
          <button
            className="primary"
            disabled={busy || !dirty}
            onClick={() =>
              run({ op: "save", rev: data.rev, data: c }, () =>
                fail("저장 완료"),
              )
            }
          >
            설정 저장
          </button>
        </div>
      )}
      {tab === "rounds" && (
        <>
          <p>
            새 회차는 비공개로 시작됩니다. 공개 후 판매 기간에 맞춰 구매가
            가능합니다.
          </p>
          {c.packs
            .filter((p) => !p.archived)
            .map((p) => (
              <button
                key={p.id}
                className="ghost"
                onClick={() =>
                  confirm(p.name + " 구성과 조건을 확정할까요?") &&
                  run({ op: "launch", id: p.id, rev: data.rev })
                }
              >
                {p.name} · 새 회차 시작
              </button>
            ))}
          {data.rounds.map((r) => (
            <div className="panel entry" key={r.id}>
              <div>
                <b>
                  {r.name} · {nameOf(r.status)} ·{" "}
                  {r.visible ? "공개" : "비공개"}
                </b>
                <p>
                  {r.id} · 판매 {num(r.state.sold)} / {num(r.total)}팩
                </p>
                <details>
                  <summary>확정 조건 보기</summary>
                  <pre>{JSON.stringify(r, null, 2)}</pre>
                </details>
              </div>
              <div className="row wrap">
                <button
                  className="ghost"
                  onClick={() => act(r, r.visible ? "hide" : "show")}
                >
                  {r.visible ? "숨기기" : "공개"}
                </button>
                {r.status !== "closed" && (
                  <>
                    <button
                      className="ghost"
                      onClick={() =>
                        act(r, r.status === "paused" ? "open" : "paused")
                      }
                    >
                      {r.status === "paused" ? "재개" : "일시 중지"}
                    </button>
                    <button
                      className="ghost"
                      onClick={() => {
                        const p = c.packs.find((x) => x.id === r.pack);
                        if (
                          confirm(
                            "저장한 초안의 안내와 대표 사진만 반영할까요?",
                          )
                        )
                          act(r, "copy", {
                            description: p.description,
                            hero: p.hero,
                          });
                      }}
                    >
                      안내·사진 반영
                    </button>
                    <button
                      className="ghost"
                      onClick={() =>
                        confirm(
                          "회차를 종료하면 재개할 수 없습니다. 종료할까요?",
                        ) && act(r, "closed")
                      }
                    >
                      종료
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </>
      )}
      {tab === "products" && (
        <>
          <div className="row wrap">
            {picker(c.products)}
            <button className="ghost" onClick={addProduct}>
              상품 추가
            </button>
          </div>
          <div className="thumbs">
            {c.products.map((x, i) => (
              <button
                key={i}
                className={idx === i ? "chosen" : ""}
                onClick={() => pick(i)}
                title={x.name}
              >
                <img src={x.img} alt={x.name} />
                <small>{x.sku}</small>
              </button>
            ))}
          </div>
          <Photo obj={product} field="img" update={update} fail={fail} />
          <div className="fields">
            {field(product, "name", "상품명")}
            {field(product, "number", "표시 제품번호")}
            {sel(
              product,
              "grade",
              "등급",
              c.grades.map((x) => [x.id, x.name]),
            )}
            {field(product, "value", "기준 가격", "number")}
            {field(product, "cost", "원가 · 미입력 시 공란", "number")}
            {field(product, "points", "전환 P · 공란이면 전환 불가", "number")}
            {field(product, "description", "상세 설명", "area")}
          </div>
          <p>
            재고 코드 {product.sku} · 소속 팩{" "}
            {c.packs
              .filter((x) => x.groups.some((g) => g.sku === product.sku))
              .map((x) => x.name)
              .join(", ") || "없음"}{" "}
            · 수량과 소속은 팩 편집에서 변경합니다.
          </p>
          {check(product, "archived", "보관 처리 (해제 시 복구)")}
        </>
      )}
      {tab === "packs" && (
        <>
          <div className="row wrap">
            {picker(c.packs)}
            <button className="ghost" onClick={addPack}>
              새 팩 추가
            </button>
          </div>
          <Photo obj={pack} field="hero" update={update} fail={fail} />
          <div className="fields">
            {field(pack, "name", "팩 이름")}
            {field(pack, "series", "시리즈")}
            {field(pack, "description", "안내", "area")}
            {field(pack, "price", "1팩 가격", "number")}
            {field(pack, "total", "전체 수량", "number")}
            {field(pack, "start", "시작 (한국 시간)", "datetime-local")}
            {field(pack, "end", "종료 (한국 시간)", "datetime-local")}
          </div>
          {check(pack, "archived", "초안 보관 (해제 시 복구)")}
          <h3>주요 등급</h3>
          <div className="row wrap">
            {c.grades.map((x) => (
              <label className="row" key={x.id}>
                <input
                  type="checkbox"
                  checked={pack.main.includes(x.id)}
                  onChange={(e) =>
                    update(
                      pack,
                      "main",
                      e.target.checked
                        ? [...pack.main, x.id]
                        : pack.main.filter((k) => k !== x.id),
                    )
                  }
                />
                {x.name}
              </label>
            ))}
          </div>
          {check(pack, "stop", "주요 등급이 모두 소진되면 조기 종료")}
          {sel(pack, "last", "주요 등급 마지막 당첨자에게 지급", [
            ["", "라스트원 없음"],
            ...products,
          ])}
          <h3>
            수록 상품 · 합계 {num(rows.reduce((a, g) => a + g.count, 0))} /{" "}
            {num(pack.total)}
          </h3>
          {pack.groups.map((g, i) => (
            <div className="editRow" key={i}>
              <img src={rows[i].img} alt="" />
              {sel(g, "sku", "상품")}
              {field(g, "count", "수량", "number")}
              {del(pack.groups, i)}
            </div>
          ))}
          <button
            className="ghost"
            onClick={() =>
              add(pack.groups, { sku: c.products[0].sku, count: 1 })
            }
          >
            수록 상품 추가
          </button>
          <h3>추가 추첨 · 규칙당 1회</h3>
          {pack.bonus.map((x, i) => (
            <div className="editRow" key={i}>
              {sel(x, "sku", "보상")}
              {field(x, "from", "시작", "number")}
              {field(x, "to", "끝", "number")}
              {sel(x, "allow", "대상", [
                ["both", "충전금 + P"],
                ["cash", "충전금"],
                ["P", "P"],
              ])}
              {del(pack.bonus, i)}
            </div>
          ))}
          <button
            className="ghost"
            onClick={() =>
              add(pack.bonus, {
                sku: c.products[0].sku,
                from: 1,
                to: pack.total,
                allow: "both",
              })
            }
          >
            규칙 추가
          </button>
        </>
      )}
      {tab === "grades" && (
        <>
          {c.grades.map((g, i) => (
            <div className="editRow" key={g.id}>
              {i + 1}
              {field(g, "name", "명칭")}
              {field(g, "color", "색상", "color")}
              <button
                className="ghost"
                disabled={!i}
                onClick={() => {
                  c.grades.splice(i, 1);
                  c.grades.splice(i - 1, 0, g);
                  redraw();
                }}
              >
                위로
              </button>
            </div>
          ))}
          <button
            className="ghost"
            onClick={() =>
              add(c.grades, {
                id: crypto.randomUUID(),
                name: "새 등급",
                color: "#237960",
              })
            }
          >
            등급 추가
          </button>
        </>
      )}
      {tab === "store" && (
        <>
          <p>
            팩과 별도 재고입니다. 구매 시점의 가격과 전환 조건이 고정됩니다.
          </p>
          {c.store.map((g, i) => (
            <div className="editRow" key={i}>
              {sel(g, "sku", "상품")}
              {field(g, "price", "판매 P", "number")}
              {field(g, "stock", "재고", "number")}
              {check(g, "convert", "재전환")}
              {check(g, "visible", "공개")}
              {del(c.store, i)}
            </div>
          ))}
          <button
            className="ghost"
            onClick={() =>
              add(c.store, {
                sku: c.products[0].sku,
                price: 100,
                stock: 0,
                visible: false,
                convert: false,
              })
            }
          >
            상품 추가
          </button>
        </>
      )}
      {tab === "settings" && (
        <>
          {check(s, "paused", "전체 판매·충전 일시 중지")}
          <div className="fields">
            {field(s, "limit", "1회 구매 한도", "number")}
            {field(s, "shipping", "배송비 (충전금)", "number")}
            {field(s, "min", "최소 배송 개수", "number")}
            {field(s, "schedule", "발송 일정")}
            {field(s, "title", "스타워즈 배너 첫 줄")}
            {field(s, "subtitle", "배너 둘째 줄")}
            {Object.entries({
              notice: "공지",
              guide: "이용 안내",
              terms: "약관",
              privacy: "개인정보",
              refund: "환불 기준",
              fee: "수수료 안내",
              validity: "유효기간 안내",
            }).map(([k, v]) => field(s, k, v, "area"))}
          </div>
          <h3>충전 선택 금액</h3>
          {s.charges.map((x, i) => (
            <div className="row" key={i}>
              <input
                type="number"
                value={x}
                onChange={(e) => update(s.charges, i, Number(e.target.value))}
              />
              {del(s.charges, i)}
            </div>
          ))}
          <button className="ghost" onClick={() => add(s.charges, 5000)}>
            추가
          </button>
        </>
      )}
      {tab === "calc" && (
        <>
          {picker(c.packs)}
          <Projection pack={pack} c={c} s={s} rows={rows} field={field} />
          <div className="fields">
            {c.products
              .filter((x) => [...rows, ...bonus].some((g) => g.sku === x.sku))
              .map((g) => (
                <div key={g.sku}>{field(g, "cost", g.name, "number")}</div>
              ))}
          </div>
        </>
      )}
    </>
  );
}
export default function Admin(ctx) {
  const { d, rev, refresh } = ctx,
    [tab, choose] = useState("report");
  const [data, wait] = useData(d.admin ? "manage" : "home", rev);
  if (!d.admin)
    return (
      <>
        <h2>관리자 로그인</h2>
        {d.user ? (
          <p>
            현재 고객 계정에는 권한이 없습니다. 비공개 사이트 소유자는 고객 계정
            로그아웃 후 이 페이지를 다시 여세요.
          </p>
        ) : (
          <Auth {...ctx} inline />
        )}
      </>
    );
  return (
    <section className="admin">
      <div className="row between">
        <h2>블릭 운영 관리</h2>
        <Refresh go={refresh} />
      </div>
      <div className="row wrap">
        {Object.entries(ops).map(([k, v]) => (
          <button
            className={"pill " + (k === tab ? "active" : "")}
            data-admin-switch
            onClick={() => choose(k)}
            key={k}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === "report" ? (
        <Report {...ctx} />
      ) : Object.keys(ops).indexOf(tab) >= 8 ? (
        <Records key={tab} tab={tab} {...ctx} />
      ) : data ? (
        <Editor key={tab + "-" + rev} data={data} tab={tab} {...ctx} />
      ) : (
        wait
      )}
    </section>
  );
}

"use client";
import { useState } from "react";
import { PackageCheck, Truck, Wallet, Box } from "lucide-react";
import {
  num,
  api,
  Modal,
  nameOf,
  Product,
  Tier,
  Refresh,
  date,
  tabs,
  useData,
  Pager,
} from "./ui";
export function Auth({ d, run, busy, close, inline }) {
  const [reg, set] = useState(false),
    s = d.settings;
  const content = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        let f = new FormData(e.currentTarget);
        run(
          {
            op: reg ? "register" : "login",
            login: f.get("login"),
            pass: f.get("pass"),
            consent: reg ? d.consent : null,
          },
          close,
        );
      }}
    >
      <p>테스트 전용 아이디와 비밀번호를 사용하세요.</p>
      <label>
        아이디
        <input
          name="login"
          autoComplete="username"
          placeholder="영문과 숫자 등 4자 이상"
          minLength={4}
          required
        />
      </label>
      <label>
        비밀번호
        <input
          type="password"
          name="pass"
          minLength={10}
          autoComplete={reg ? "new-password" : "current-password"}
          placeholder="10자 이상"
          required
        />
      </label>
      {reg && (
        <>
          <div className="terms">
            {[
              s.terms,
              s.privacy,
              s.refund,
              "수수료 " + s.fee,
              "유효기간 " + s.validity,
            ].map((v, i) => (
              <p key={i}>{v}</p>
            ))}
          </div>
          <label className="row">
            <input type="checkbox" required />위 약관과 개인정보 수집·이용에
            동의합니다.
          </label>
        </>
      )}
      <button className="primary full" disabled={busy}>
        {reg ? "가입하기" : "로그인"}
      </button>
      <button type="button" className="ghost full" onClick={() => set(!reg)}>
        {reg ? "기존 계정으로 로그인" : "회원가입"}
      </button>
    </form>
  );
  return inline ? (
    <div className="panel narrow">{content}</div>
  ) : (
    <Modal title={reg ? "회원가입" : "로그인"} close={close}>
      {content}
    </Modal>
  );
}
export async function launchPG(d, v) {
  if (!d.client?.startsWith("test_ck_"))
    throw Error("PG 테스트 키를 확인해 주세요.");
  if (!window.TossPayments)
    await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.onload = ok;
      s.onerror = () => no(Error("결제창 로드 실패"));
      s.src = "https://js.tosspayments.com/v2/standard";
      document.head.appendChild(s);
    });
  await window
    .TossPayments(d.client)
    .payment({ customerKey: d.user.id })
    .requestPayment({
      method: "CARD",
      amount: { currency: "KRW", value: v.amount },
      orderId: v.id,
      orderName: "블릭 테스트 충전",
      successUrl: location.origin + "/?pg=success",
      failUrl: location.origin + "/?pg=fail",
    });
}
export function Charge({ d, run, close, busy, fail, go }) {
  const [p, set] = useState(),
    [n, pick] = useState(d.settings.charges[0]);
  return (
    <Modal title={p ? "모의 결제창" : "테스트 충전"} close={close}>
      <p>
        충전금 {num(d.user.wallet.cash)}원 · 상품 전환{" "}
        {num(d.user.wallet.convert)} P · 이벤트 {num(d.user.wallet.event)} P
      </p>
      {p ? (
        <>
          <p>주문번호 {p.id}</p>
          <h3>{num(p.amount)}원 · 실제 결제 없음</h3>
          {[
            ["approve", "모의 승인"],
            ["fail", "실패 재현"],
            ["cancel", "취소"],
          ].map(([outcome, t]) => (
            <button
              key={t}
              disabled={busy}
              className={
                (outcome === "approve" ? "primary" : "ghost") + " full"
              }
              onClick={() =>
                run(
                  { op: "approve", id: p.id, amount: p.amount, outcome },
                  (v) => {
                    close();
                    fail(
                      v.status === "credited"
                        ? "모의 충전 완료"
                        : nameOf(v.status),
                    );
                  },
                )
              }
            >
              {t}
            </button>
          ))}
        </>
      ) : (
        <>
          <div className="options">
            {d.settings.charges.map((x, i) => (
              <button
                className={x === n ? "chosen" : "ghost"}
                key={i}
                onClick={() => pick(x)}
              >
                {num(x)}원
              </button>
            ))}
          </div>
          <p>{d.settings.refund}</p>
          <button
            className="primary full"
            disabled={busy || d.settings.paused || d.mode === "off"}
            onClick={() =>
              run({ op: "charge", amount: n }, (v) =>
                v.provider === "mock" ? set(v) : launchPG(d, v),
              )
            }
          >
            {num(n)}원 {d.mode === "mock" ? "모의 결제" : "PG 테스트"}
          </button>
        </>
      )}
      <button className="ghost full" onClick={() => go("history")}>
        이용 내역 확인
      </button>
    </Modal>
  );
}
export function Result({ id, close, go }) {
  const [v, loading] = useData("result?id=" + encodeURIComponent(id));
  return (
    <Modal
      wide
      title={v?.summary ? "상품별 결과 요약" : "상품 내역"}
      close={close}
    >
      {v ? (
        <>
          <p>
            {nameOf(v.order.kind)} · {num(v.order.count)}개 ·{" "}
            {num(v.order.amount)}
            {v.order.unit === "cash" ? "원" : " P"} · {nameOf(v.order.status)}
          </p>
          {JSON.parse(v.order.detail).requested > v.order.count && (
            <p>주요 상품 소진으로 {v.order.count}팩만 결제되었습니다.</p>
          )}
          <div className="products">
            {v.rows.map(({ product: g, kind, seq, status, qty }, i) => (
              <article
                className={"product " + (!v.summary ? "reveal" : "")}
                style={{ animationDelay: i * 65 + "ms" }}
                key={i}
              >
                <Tier g={g} />
                <img alt="" src={g.img} />
                <b>{g.name}</b>
                <strong>
                  {nameOf(kind)} ·{" "}
                  {v.summary
                    ? num(qty) + "개"
                    : kind === "store"
                      ? "1개"
                      : num(seq) + "번째"}
                </strong>
                <small>{nameOf(status)}</small>
              </article>
            ))}
          </div>
          <button className="primary full" onClick={() => go("locker")}>
            보관함 보기
          </button>
        </>
      ) : (
        loading
      )}
    </Modal>
  );
}
export function Locker({ d, rev, run, busy, refresh, fail }) {
  const [grade, set] = useState(""),
    [status, filter] = useState("held"),
    [page, to] = useState(0),
    [selected, select] = useState({}),
    [item, view] = useState(),
    [ship, show] = useState(false);
  const [data, loading] = useData(
    "locker?grade=" +
      encodeURIComponent(grade) +
      "&status=" +
      status +
      "&page=" +
      page,
    rev,
  );
  const ids = Object.keys(selected),
    amount = Object.values(selected).reduce((a, v) => a + (v || 0), 0),
    s = d.settings;
  const done = () => {
    select({});
    show(false);
    to(0);
  };
  const toggle = (items, yes) => {
    const next = { ...selected };
    for (const i of items)
      if (i.status === "held") {
        if (yes) next[i.id] = i.product.points;
        else delete next[i.id];
      }
    if (Object.keys(next).length > 1000)
      return fail("한 번에 1,000개까지 가능합니다.");
    select(next);
  };
  return (
    <>
      <div className="row between">
        <h2>
          보관함 <em>{data?.total}</em>
        </h2>
        <Refresh
          go={() => {
            done();
            refresh();
          }}
        />
      </div>
      <div className="row wrap">
        <select
          value={grade}
          onChange={(e) => {
            set(e.target.value);
            to(0);
          }}
          aria-label="등급"
        >
          <option value="">전체 등급</option>
          {d.grades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            done();
          }}
          aria-label="처리 상태"
        >
          <option value="">모든 상태</option>
          {["held", "shipping", "converted", "delivered", "void"].map((x) => (
            <option key={x} value={x}>
              {nameOf(x)}
            </option>
          ))}
        </select>
        <button className="ghost" onClick={() => select({})}>
          선택 해제
        </button>
      </div>
      <div className="row wrap">
        {data &&
          [
            ...new Map(
              data.rows
                .filter((i) => i.status === "held")
                .map((x) => [x.product.grade, x.product.tier]),
            ).values(),
          ].map((g) => {
            const sub = data.rows.filter(
              (i) => i.product.grade === g.id && i.status === "held",
            );
            return (
              <label className="row" key={g.id}>
                <input
                  type="checkbox"
                  checked={sub.every((i) => i.id in selected)}
                  onChange={(e) => toggle(sub, e.target.checked)}
                />
                {g.name} · 이 페이지 {sub.length}개
              </label>
            );
          })}
      </div>
      {data ? (
        <>
          {!data.total && <p className="empty">해당 상품이 없습니다.</p>}
          <div className="products">
            {data.rows.map((x) => (
              <article
                key={x.id}
                className={"product " + (x.id in selected ? "selected" : "")}
              >
                <div className="row between">
                  <Tier g={x.product} />
                  {x.status === "held" && (
                    <input
                      type="checkbox"
                      aria-label={x.product.name}
                      checked={x.id in selected}
                      onChange={(e) => toggle([x], e.target.checked)}
                    />
                  )}
                </div>
                <button onClick={() => view(x)}>
                  <img src={x.product.img} alt="" />
                  <b>{x.product.name}</b>
                </button>
                <small>
                  {nameOf(x.kind)} · {nameOf(x.status)}
                </small>
                <small>
                  {x.kind !== "store" && num(x.seq) + "번째 · "}
                  {x.product.points
                    ? num(x.product.points) + " P"
                    : "전환 불가"}
                </small>
              </article>
            ))}
          </div>
          <Pager page={page} set={to} next={(page + 1) * 40 < data.total} />
        </>
      ) : (
        loading
      )}
      {data?.address && (
        <button className="ghost" onClick={() => run({ op: "clearAddress" })}>
          저장한 기본 배송지 삭제
        </button>
      )}
      <div className="selection panel row wrap">
        <b>
          선택 {ids.length}개 · 예상 {num(amount)} P
        </b>
        <button
          className="ghost"
          disabled={
            busy || !ids.length || Object.values(selected).some((x) => !x)
          }
          onClick={() =>
            confirm(ids.length + "개를 " + num(amount) + " P로 전환할까요?") &&
            run({ op: "convert", ids, amount }, () => {
              done();
              fail("P 전환 완료");
            })
          }
        >
          일괄 P 전환
        </button>
        <button
          className="primary"
          disabled={busy || !ids.length}
          onClick={() => show(true)}
        >
          <Truck size={17} />
          배송 신청
        </button>
      </div>
      {item && (
        <Product
          g={item.product}
          close={() => view(null)}
          extra={
            <p>
              {nameOf(item.kind)} · {item.seq}번째 · {date(item.created)}
              <br />
              주문 {item.oid}
            </p>
          }
        />
      )}
      {ship && (
        <Modal title="묶음 배송 신청" close={() => show(false)}>
          <p>
            {ids.length}개 · 최소 {s.min}개 · 배송비 {num(s.shipping)}원
            (충전금)
          </p>
          <p>{s.schedule} · 가상의 정보만 입력하세요.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(
                {
                  op: "ship",
                  ids,
                  fee: s.shipping,
                  schedule: s.schedule,
                  consent: true,
                  remember: !!f.get("remember"),
                  address: Object.fromEntries(
                    ["name", "phone", "zip", "street"].map((k) => [
                      k,
                      f.get(k),
                    ]),
                  ),
                },
                () => {
                  done();
                  fail("테스트 배송 신청 완료");
                },
              );
            }}
          >
            {Object.entries({
              name: "수령인",
              phone: "연락처",
              zip: "우편번호 5자리",
              street: "기본 주소와 상세 주소",
            }).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  name={k}
                  autoComplete="off"
                  required
                  defaultValue={data?.address?.[k]}
                />
              </label>
            ))}
            <label className="row">
              <input type="checkbox" name="remember" />
              기본 배송지 저장
            </label>
            <label className="row">
              <input type="checkbox" required />
              배송 처리를 위한 정보 이용 동의
            </label>
            <button
              className="primary full"
              disabled={busy || ids.length < s.min}
            >
              배송 신청 확정
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function HistoryPage({ d, rev, run, busy, open, refresh, fail }) {
  const [tab, set] = useState("orders"),
    [page, to] = useState(0);
  const [rows, loading] = useData("history?tab=" + tab + "&page=" + page, rev);
  return (
    <>
      <div className="row between">
        <h2>이용 내역</h2>
        <Refresh go={refresh} />
      </div>
      <p>
        {d.user.login} · 충전금 {num(d.user.wallet.cash)}원 · 이벤트{" "}
        {num(d.user.wallet.event)} P · 상품 전환 {num(d.user.wallet.convert)} P
      </p>
      {d.stage && (
        <details>
          <summary>테스트 회원번호 확인</summary>
          <p style={{ overflowWrap: "anywhere", userSelect: "all" }}>{d.user.id}</p>
        </details>
      )}
      <div className="row wrap">
        {Object.entries(tabs).map(([k, v]) => (
          <button
            className={"pill " + (tab === k ? "active" : "")}
            key={k}
            onClick={() => {
              set(k);
              to(0);
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {!rows ? (
        loading
      ) : !rows.length ? (
        <div className="empty">아직 내역이 없어요.</div>
      ) : (
        rows.map((x) => (
          <div key={x.id} className="entry panel">
            <div>
              <small>
                {date(x.created)} · {x.id}
              </small>
              <h3>
                {nameOf(x.kind || x.source) || tabs[tab]}{" "}
                {x.count ? num(x.count) + "개 " : ""}
                {x.amount != null || x.delta != null
                  ? num(x.amount ?? x.delta) +
                    (x.unit === "P" || (x.source && x.source !== "cash")
                      ? " P"
                      : "원")
                  : ""}{" "}
                · {nameOf(x.status) || x.ref}
              </h3>
              {x.name}
              {x.carrier} {x.tracking}
              {x.detail && JSON.parse(x.detail).name}
              {x.reason} {x.note}
              {x.lot && <small>출처 {x.lot}</small>}
              {x.ref && <small>관련 번호 {x.ref}</small>}
            </div>
            <div className="row wrap">
              {["orders", "shipments"].includes(tab) && (
                <button className="ghost" onClick={() => open("result", x.id)}>
                  상품 보기
                </button>
              )}
              {tab === "payments" && (
                <button
                  className="ghost"
                  disabled={busy}
                  onClick={() =>
                    run({ op: "sync", id: x.id }, (v) =>
                      fail(
                        v.unconfirmed
                          ? "승인된 거래를 찾지 못했습니다."
                          : nameOf(v.status),
                      ),
                    )
                  }
                >
                  상태 재조회
                </button>
              )}
              {tab === "payments" &&
                x.status === "ready" &&
                x.provider === "mock" && (
                  <button
                    className="ghost"
                    onClick={() =>
                      run({
                        op: "approve",
                        id: x.id,
                        amount: x.amount,
                        outcome: "cancel",
                      })
                    }
                  >
                    대기 취소
                  </button>
                )}
              {((tab === "payments" && x.status === "credited") ||
                (tab === "orders" &&
                  x.kind === "pack" &&
                  x.status === "done")) && (
                <button
                  className="ghost"
                  disabled={busy}
                  onClick={() => {
                    const reason = prompt(
                      "신청 사유를 입력하세요. 배송·전환·보상 상품은 별도 검토됩니다.",
                    );
                    if (reason)
                      run(
                        {
                          op: "claim",
                          id: x.id,
                          kind: tab === "payments" ? "charge" : "pack",
                          reason,
                        },
                        () => set("refunds"),
                      );
                  }}
                >
                  {tab === "payments"
                    ? "미사용 충전 환불"
                    : "팩 구매 취소 요청"}
                </button>
              )}
            </div>
          </div>
        ))
      )}
      <Pager page={page} set={to} next={rows?.length === 40} />
    </>
  );
}

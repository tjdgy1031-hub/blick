"use client";
import { useState, useEffect } from "react";
import { X, RefreshCw } from "lucide-react";
export const num = (n) => Number(n ?? 0).toLocaleString("ko-KR");
export const date = (n) =>
  new Date(n).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    hour12: false,
  });
export const status = {
  ready: "승인 대기",
  failed: "실패",
  canceled: "취소",
  credited: "충전 완료",
  reserved: "환불 보류",
  canceling: "취소 확인 중",
  refunded: "환불 완료",
  investigate: "대사 필요",
  done: "완료",
  requested: "접수",
  processing: "처리 중",
  rejected: "반려",
  held: "보관 중",
  converted: "전환 완료",
  shipping: "배송 신청",
  delivered: "배송 완료",
  packing: "포장 중",
  sent: "출고 완료",
  void: "회수",
  open: "판매 중",
  paused: "일시 중지",
  closed: "종료",
  charge: "충전",
  pack: "팩 구매",
  convert: "상품 전환",
  event: "이벤트",
  cash: "충전금",
  P: "P",
  store: "P 스토어",
  ship: "배송",
  draw: "팩 당첨",
  last: "라스트원",
};
export const nameOf = (x) =>
  status[x] || (x?.startsWith("bonus") ? "추가 추첨" : x);
export const tabs = {
  orders: "주문",
  payments: "결제",
  ledger: "잔액 변동",
  shipments: "배송",
  refunds: "환불",
};
export async function api(path, body, key) {
  const opts = {
    headers: {
      "x-blick": "1",
      "x-blick-admin": location.pathname.startsWith("/admin") ? "1" : "0",
    },
  };
  if (body) {
    opts.method = "POST";
    opts.headers["idempotency-key"] = key || crypto.randomUUID();
    opts.headers["Content-Type"] =
      body instanceof Blob ? "image/png" : "application/json";
    opts.body = body instanceof Blob ? body : JSON.stringify(body);
  }
  const r = await fetch("/api/" + path, opts);
  let v;
  try {
    v = await r.json();
  } catch {
    throw Error("서버 응답을 확인할 수 없습니다. 다시 시도하세요.");
  }
  if (!r.ok)
    throw Object.assign(Error(v.error || "요청 실패"), { status: r.status });
  return v;
}
export function useData(path, rev = 0) {
  const [val, set] = useState(null),
    [err, fail] = useState(""),
    [n, reload] = useState(0);
  useEffect(() => {
    let live = true;
    set(null);
    fail("");
    api(path)
      .then((v) => live && set(v))
      .catch((e) => live && fail(e.message));
    return () => {
      live = false;
    };
  }, [path, n, rev]);
  return [
    val,
    err ? (
      <p>
        {err} <button onClick={() => reload(n + 1)}>다시 시도</button>
      </p>
    ) : (
      <p className="muted">불러오는 중…</p>
    ),
  ];
}
export function Pager({ page, set, next }) {
  return (
    <div className="row center">
      <button className="ghost" disabled={!page} onClick={() => set(page - 1)}>
        이전
      </button>
      {page + 1} 쪽
      <button className="ghost" disabled={!next} onClick={() => set(page + 1)}>
        다음
      </button>
    </div>
  );
}
export function Modal({ title, close, children, wide }) {
  useEffect(() => {
    const fn = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [close]);
  return (
    <div
      className="shade"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <div className="row between">
          <h2>{title}</h2>
          <button onClick={close} aria-label="닫기">
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Tier({ g }) {
  return (
    <b
      className="tier"
      style={{ color: g.tier.color, background: g.tier.color + "12" }}
    >
      {g.tier.name}
    </b>
  );
}
export function Product({ g, close, extra }) {
  return (
    <Modal title={g.name} close={close}>
      <img src={g.img} alt={g.name} className="zoom" />
      <div className="row">
        <Tier g={g} />#{g.number || g.sku}
      </div>
      <p>{g.description}</p>
      <p>
        기준 가격 {num(g.value)}원 ·{" "}
        {g.points ? num(g.points) + " P 전환" : "전환 불가"}
      </p>
      {extra}
    </Modal>
  );
}
export function Refresh({ go }) {
  return (
    <button onClick={go} className="ghost">
      <RefreshCw size={15} />
      새로고침
    </button>
  );
}

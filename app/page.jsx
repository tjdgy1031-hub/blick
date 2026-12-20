"use client";
import { useState, useEffect, useRef } from "react";
import {
  Archive,
  Store,
  Wallet,
  UserRound,
  Boxes,
  PackageOpen,
  ChevronLeft,
  ChevronRight,
  Gift,
  Star,
  ShieldCheck,
  BookOpen,
  History,
  LogOut,
  Box,
  Sparkles,
  Menu,
  Plus,
  Layers,
  Ticket,
  Radio,
} from "lucide-react";
import { num, api, Modal, nameOf, Product, Tier, Refresh, date } from "./ui";
import { Locker, HistoryPage, Result, Charge, Auth, launchPG } from "./account";
import Admin from "./operator";
const nothing = { cash: 0, P: 0 };
const series = (r) => ({ sw: "스타워즈", hp: "해리포터" })[r.pack] || r.series;
function availability(r, d) {
  if (r.status === "closed" || (r.end && Date.now() >= r.end))
    return "판매 종료";
  if (d.settings.paused || r.status === "paused") return "일시 중지";
  if (Date.now() < r.start) return "판매 예정";
  return "판매 중";
}
const remaining = (r) => r.total - r.state.sold;
const pct = (n, total) => (total ? ((100 * n) / total).toFixed(4) + "%" : "—");
function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/favicon.svg" alt="" />
      BLICK<span>.</span>
    </a>
  );
}
function Showcase({ d, go, refresh }) {
  const [index, pick] = useState(0),
    [filter, change] = useState(false);
  const rounds = d.rounds,
    r = rounds[index] || rounds[0],
    hp = r?.pack === "hp",
    g = r?.groups.find((x) => x.img === r.hero);
  return (
    <>
      {r && (
        <section className={"hero " + (hp ? "magic" : "")}>
          <div aria-hidden="true" className="cosmos">
            <i />
            <i />
            <i />
            {Array.from({ length: 24 }, (_, j) => (
              <span
                key={j}
                style={{
                  left: ((j * 47) % 95) + "%",
                  top: ((j * 31) % 89) + 5 + "%",
                  fontSize: 10 + (j % 4) * 5,
                }}
              >
                {j % 3 ? "·" : "✦"}
              </span>
            ))}
          </div>
          <div className="heroText">
            <div className="eyebrow">
              <span className="dot" />
              {r.series} COLLECTION
            </div>
            <h1>
              {r.pack === "sw" ? d.settings.title : r.name}
              <br />
              <em>
                {r.pack === "sw" ? d.settings.subtitle : "컬렉션을 열어보세요"}
                <span>.</span>
              </em>
            </h1>
            <p>{r.description}</p>
            <button
              className="primary large"
              onClick={() => go("pack/" + r.id)}
            >
              <PackageOpen size={21} />
              {series(r)} 팩 보기
            </button>
            <div className="pages">
              {rounds.map((p, i) => (
                <button
                  key={p.id}
                  aria-label={p.name}
                  className={r.id === p.id ? "active" : ""}
                  onClick={() => pick(i)}
                />
              ))}
            </div>
          </div>
          <button
            className="heroArt"
            aria-label={r.name}
            onClick={() => go("pack/" + r.id)}
          >
            <img src={r.hero} alt={g?.name || r.name} />
          </button>
          {g && (
            <small className="caption">
              {g.name} <b>#{g.number || g.sku}</b>
            </small>
          )}
          {rounds.length > 1 && (
            <div className="slideControls">
              {[-1, 1].map((k) => (
                <button
                  key={k}
                  aria-label={k === 1 ? "다음 팩" : "이전 팩"}
                  onClick={() =>
                    pick((index + k + rounds.length) % rounds.length)
                  }
                >
                  {k === 1 ? <ChevronRight /> : <ChevronLeft />}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <section className="section" id="packs">
        <div className="row between">
          <h2>
            랜덤팩 둘러보기{" "}
            <em>
              {
                rounds.filter(
                  (x) => !filter || availability(x, d) === "판매 중",
                ).length
              }
            </em>
          </h2>
          <div className="row">
            <button
              className={"pill " + (!filter ? "active" : "")}
              onClick={() => change(false)}
            >
              전체
            </button>
            <button
              className={"pill " + (filter ? "active" : "")}
              onClick={() => change(true)}
            >
              판매 중
            </button>
          </div>
        </div>
        <div className="packgrid">
          {rounds
            .filter((x) => !filter || availability(x, d) === "판매 중")
            .map((x) => {
              const state = availability(x, d),
                art =
                  x.pack === "sw"
                    ? x.groups.find((g) => g.sku === "75367")?.img
                    : null;
              return (
                <button
                  key={x.id}
                  className="packCard"
                  onClick={() => go("pack/" + x.id)}
                >
                  <div className={"art " + (x.pack === "hp" ? "gold" : "")}>
                    <span className="sale">
                      <i className="dot" />
                      {state}
                    </span>
                    <img src={art || x.hero} alt={x.name} />
                  </div>
                  <div className="cardBody">
                    <div className="eyebrow">{x.series}</div>
                    <h3>{x.name}</h3>
                    <div className="price">
                      {num(x.price)}원 <small>/ 1팩</small>
                    </div>
                    <div className="row between stock">
                      <span>남은 팩</span>
                      <span>
                        <b>{num(remaining(x))}</b> / {num(x.total)}
                      </span>
                    </div>
                    <div className="bar">
                      <i
                        style={{ width: (remaining(x) / x.total) * 100 + "%" }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
        {!rounds.length && <p>공개된 팩이 없습니다.</p>}
      </section>
      <section className="section">
        <div className="row between">
          <h2>최근 당첨 내역</h2>
          <Refresh go={refresh} />
        </div>
        {!d.hits.length ? (
          <div className="empty">
            <Gift />
            아직 상위 상품 당첨 기록이 없어요.
          </div>
        ) : (
          <div className="strip">
            {d.hits.map((x, i) => (
              <div key={i} className="panel">
                <img src={x.product.img} alt="" />
                <b>{x.product.name}</b>
                <small>
                  {x.name} · {num(x.seq)}번째
                </small>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
function Pack({ r, d, open, go, run, busy, refresh }) {
  const [grade, set] = useState(""),
    [qty, input] = useState("1"),
    [unit, select] = useState("cash"),
    [item, show] = useState(null),
    [page, more] = useState(1);
  const w = d.user?.wallet || nothing,
    s = r.state,
    left = remaining(r),
    max = Math.min(Math.floor(w[unit] / r.price), left, d.settings.limit),
    q = Number(qty),
    state = availability(r, d);
  const eligible = Number.isInteger(q) && q > 0 && q <= max;
  const cards = r.groups
    .flatMap((g, i) => {
      if (grade && g.grade !== grade) return [];
      const indiv = r.main.includes(g.grade) || g.rank <= 1;
      return Array.from({ length: indiv ? g.count : 1 }, (_, j) => ({
        g,
        total: indiv ? 1 : g.count,
        n: indiv ? (s.hits[i][j] ? 0 : 1) : s.left[i],
        hit: s.hits[i][j],
        idx: indiv && g.count > 1 ? j + 1 : 0,
      }));
    })
    .sort((a, b) => a.g.rank - b.g.rank);
  const buy = () => {
    if (!d.user) return open("auth");
    if (
      !eligible ||
      !confirm(
        series(r) +
          " " +
          num(q) +
          "팩을 " +
          num(q * r.price) +
          (unit === "cash" ? "원" : " P") +
          "에 구매하시겠어요?" +
          (r.stop ? " 주요 상품이 소진되면 배정된 수량만 차감합니다." : ""),
      )
    )
      return;
    run({ op: "buy", id: r.id, qty: q, price: r.price, unit }, (v) => {
      input("1");
      open("result", v.id);
    });
  };
  return (
    <>
      <div className="row between">
        <button className="ghost" onClick={() => go("home")}>
          팩 목록
        </button>
        <Refresh go={refresh} />
      </div>
      <div className="layout">
        <section>
          <div className={"packIntro " + (r.pack === "hp" ? "gold" : "")}>
            <div>
              <div className="eyebrow">{r.series}</div>
              <h2>{r.name}</h2>
              <p>{r.description}</p>
              <b>
                {num(left)} / {num(r.total)}팩 남음
              </b>
            </div>
            <img src={r.hero} alt="" />
          </div>
          <div className="row between section">
            <h3>수록 상품과 확률</h3>
            <small>판매 {num(s.sold)}팩</small>
          </div>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>등급</th>
                  <th>최초 수량 · 확률</th>
                  <th>잔여 수량 · 현재 확률</th>
                </tr>
              </thead>
              <tbody>
                {r.grades.map((t) => {
                  const a = r.groups.reduce(
                    (v, g, i) =>
                      g.grade === t.id ? [v[0] + g.count, v[1] + s.left[i]] : v,
                    [0, 0],
                  );
                  return (
                    <tr key={t.id}>
                      <td style={{ color: t.color }}>{t.name}</td>
                      <td>
                        {num(a[0])} · {pct(a[0], r.total)}
                      </td>
                      <td>
                        {num(a[1])} · {pct(a[1], left)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h3>추가 추첨과 라스트원</h3>
          <div className="rewards">
            {[
              ...r.bonus,
              ...(r.last ? [{ product: r.last, last: true }] : []),
            ].map((b, i) => {
              const win = s.awards.find(
                (x) => x.rule === (b.last ? "last" : "bonus" + i),
              );
              return (
                <button
                  key={i}
                  className="reward"
                  onClick={() => show(b.product)}
                >
                  <img src={b.product.img} alt="" />
                  <div>
                    <em>
                      {b.last
                        ? "라스트원"
                        : num(b.from) +
                          "~" +
                          num(b.to) +
                          "번째 · " +
                          (b.allow === "both"
                            ? "충전금 및 P"
                            : nameOf(b.allow))}
                    </em>
                    <b>{b.product.name}</b>
                    <small>
                      {b.last
                        ? r.grades
                            .filter((t) => r.main.includes(t.id))
                            .map((t) => t.name)
                            .join("·") + " 마지막 상품 당첨자"
                        : "구간 완료 시 유효 팩당 1회 참여 · 무작위 1개 선정"}
                    </small>
                    <strong>
                      {win
                        ? win.seq
                          ? num(win.seq) + "번째 당첨"
                          : "대상 없음"
                        : state === "판매 종료"
                          ? "미진행"
                          : b.last
                            ? "대기 중"
                            : num(
                                Math.max(
                                  0,
                                  b.to - Math.max(s.sold, b.from - 1),
                                ),
                              ) + "팩 남음"}
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>
          <h3>상품별 남은 수량</h3>
          <div className="row wrap">
            {[{ id: "", name: "전체" }, ...r.grades].map((t) => (
              <button
                className={"pill " + (grade === t.id ? "active" : "")}
                key={t.id}
                onClick={() => {
                  set(t.id);
                  more(1);
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
          <div className="products">
            {cards.slice(0, 48 * page).map(({ g, n, total, idx, hit }, i) => (
              <button
                key={i}
                className={"product " + (!n ? "won" : "")}
                onClick={() => show(g)}
              >
                <Tier g={g} />
                <img loading="lazy" src={g.img} alt="" />
                <b>
                  {g.name} {idx ? "· " + idx : ""}
                </b>
                <small>{g.points ? num(g.points) + " P" : "실물 전용"}</small>
                <small>
                  최초 {num(total)}개 · {pct(total, r.total)}
                </small>
                <small>
                  잔여 {num(n)}개 · {pct(n, left)}
                </small>
                {!n && <strong>{hit ? num(hit) + "번째 당첨" : "소진"}</strong>}
              </button>
            ))}
          </div>
          {cards.length > page * 48 && (
            <button className="ghost" onClick={() => more(page + 1)}>
              더 보기
            </button>
          )}
          <p className="muted">
            회차 {r.id} · {r.start ? date(r.start) : "즉시 시작"} ~{" "}
            {r.end ? date(r.end) : "종료 시까지"}
            <br />
            {r.terms.refund} · 수수료 {r.terms.fee} · 유효기간{" "}
            {r.terms.validity}
          </p>
        </section>
        <aside className="purchase panel">
          <div className="row between">
            <h3>팩 구매</h3>
            <button
              className="link"
              onClick={() => open(d.user ? "charge" : "auth")}
            >
              <Plus size={15} />
              충전
            </button>
          </div>
          <div className="wallets">
            {["cash", "P"].map((k) => (
              <button
                key={k}
                className={unit === k ? "chosen" : ""}
                onClick={() => select(k)}
              >
                <small>{k === "cash" ? "충전금" : "보유 P"}</small>
                <b>
                  {num(w[k])}
                  {k === "cash" ? "원" : " P"}
                </b>
              </button>
            ))}
          </div>
          <div className="row between">
            <label htmlFor="qty">구매 수량</label>
            <small>최대 {num(max)}팩</small>
          </div>
          <div className="row">
            <input
              id="qty"
              type="number"
              inputMode="numeric"
              min={1}
              max={d.settings.limit}
              value={qty}
              onChange={(e) => input(e.target.value)}
            />
            <button
              className="ghost"
              disabled={!max}
              onClick={() => input(String(max))}
            >
              MAX
            </button>
          </div>
          <div className="row between">
            <small>
              1팩 {num(r.price)}
              {unit === "cash" ? "원" : " P"}
            </small>
            <b>
              총 {num(q * r.price)}
              {unit === "cash" ? "원" : " P"}
            </b>
          </div>
          {r.stop && (
            <small>주요 등급이 소진되면 배정된 팩만 결제됩니다.</small>
          )}
          <button
            className="primary full"
            disabled={busy || state !== "판매 중" || (!!d.user && !eligible)}
            onClick={buy}
          >
            {state !== "판매 중"
              ? state
              : !d.user
                ? "로그인 후 구매"
                : eligible
                  ? num(q) + "팩 구매하기"
                  : "수량과 잔액 확인"}
          </button>
        </aside>
      </div>
      {item && <Product g={item} close={() => show(null)} />}
    </>
  );
}
export default function Page() {
  const [d, set] = useState(),
    [path, route] = useState("home"),
    [modal, pop] = useState(null),
    [err, fail] = useState(""),
    [busy, lock] = useState(false),
    [rev, tick] = useState(0),
    [menu, expand] = useState(false);
  const pending = useRef(false),
    started = useRef(false);
  const refresh = async () => {
    try {
      const v = await api("home");
      set(v);
      tick((n) => n + 1);
      return v;
    } catch (e) {
      fail(e.message);
    }
  };
  const go = (to) => {
    if (location.pathname.startsWith("/admin")) {
      location.assign("/#" + to);
      return;
    }
    pop(null);
    expand(false);
    location.hash = to;
    route(to);
    window.scrollTo(0, 0);
  };
  const open = (type, id) => {
      expand(false);
      pop({ type, id });
    },
    close = () => pop(null);
  async function run(b, done) {
    if (pending.current) return;
    pending.current = true;
    lock(true);
    fail("");
    try {
      const fingerprint = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify([d?.user?.id, b])),
          ),
        ),
      ).join("-");
      const slot = "blick.pending." + fingerprint,
        save = !["login", "register"].includes(b.op);
      const key = (save && sessionStorage.getItem(slot)) || crypto.randomUUID();
      if (save) sessionStorage.setItem(slot, key);
      let v;
      try {
        v = await api("action", b, key);
      } catch (e) {
        if (e.status && e.status < 500) sessionStorage.removeItem(slot);
        throw e;
      }
      sessionStorage.removeItem(slot);
      await refresh();
      if (done) await done(v);
      return v;
    } catch (e) {
      fail(e.message);
      if (e.status === 401 && !["login", "register"].includes(b.op))
        open("auth");
    } finally {
      pending.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    const change = () => {
      route(location.hash.slice(1) || "home");
      pop(null);
      window.scrollTo(0, 0);
    };
    change();
    window.addEventListener("hashchange", change);
    if (!started.current) {
      started.current = true;
      refresh().then(() => {
        const q = new URLSearchParams(location.search);
        if (q.get("pg")) {
          history.replaceState(null, "", "/#history");
          route("history");
          if (q.get("pg") === "success")
            run(
              {
                op: "approve",
                id: q.get("orderId"),
                amount: Number(q.get("amount")),
                paymentKey: q.get("paymentKey"),
              },
              (v) =>
                fail(
                  v.status === "credited"
                    ? "테스트 충전 완료"
                    : "결제내역에서 승인 상태를 확인하세요.",
                ),
            );
          else fail("결제가 중단되었습니다. 결제 내역에서 확인하세요.");
        }
      });
    }
    const sync = () => {
      if (!document.hidden && !location.pathname.startsWith("/admin"))
        refresh();
    };
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("hashchange", change);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    if (!path.startsWith("pack/")) return;
    const timer = setInterval(
      () => !document.hidden && !pending.current && refresh(),
      30000,
    );
    return () => clearInterval(timer);
  }, [path]);
  if (!d)
    return (
      <main>
        <Brand />
        <p>{err || "상품을 불러오고 있어요…"}</p>
        {err && (
          <button className="primary" onClick={refresh}>
            다시 시도
          </button>
        )}
      </main>
    );
  const ctx = { d, go, run, busy, open, close, refresh, rev, fail },
    user = d.user,
    r = d.rounds.find((x) => path === "pack/" + x.id),
    admin = location.pathname.startsWith("/admin");
  const navigate = (k) =>
    user || !["history", "locker"].includes(k) ? go(k) : open("auth");
  const links = [
    ["home", "랜덤팩", Boxes],
    ["store", "P 스토어", Store],
    ["locker", "보관함", Archive],
    ["history", "이용 내역", History],
  ];
  return (
    <>
      <div className="test">
        <ShieldCheck size={15} />
        테스트 환경 · 실제 결제 및 배송은 진행되지 않습니다
      </div>
      <header>
        <nav>
          <Brand />
          <div className={"links " + (menu ? "expanded" : "")}>
            {links.map(([k, title, Icon]) => (
              <button
                key={k}
                onClick={() => navigate(k)}
                className={
                  !admin && (path === k || (r && k === "home")) ? "current" : ""
                }
              >
                <Icon size={18} />
                {title}
              </button>
            ))}
            <button onClick={() => open("guide")}>
              <BookOpen size={17} />
              이용 안내
            </button>
          </div>
          <div className="right row">
            {user ? (
              <>
                <button className="money" onClick={() => open("charge")}>
                  <Wallet size={19} />
                  {num(user.wallet.cash)}원 · {num(user.wallet.P)} P
                </button>
                <button
                  title="로그아웃"
                  onClick={() => run({ op: "logout" }, () => go("home"))}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
              <button className="primary login" onClick={() => open("auth")}>
                <UserRound size={17} />
                로그인
              </button>
            )}
            <button
              className="hamburger"
              aria-label="메뉴"
              onClick={() => expand(!menu)}
            >
              <Menu />
            </button>
          </div>
        </nav>
      </header>
      <main>
        {d.settings.notice && <div className="notice">{d.settings.notice}</div>}
        {admin ? (
          <Admin {...ctx} />
        ) : r ? (
          <Pack key={r.id} r={r} {...ctx} />
        ) : path === "store" ? (
          <Shop {...ctx} />
        ) : ["locker", "history"].includes(path) ? (
          user ? (
            path === "locker" ? (
              <Locker {...ctx} />
            ) : (
              <HistoryPage {...ctx} />
            )
          ) : (
            <Auth {...ctx} inline />
          )
        ) : (
          <Showcase {...ctx} />
        )}
      </main>
      <footer>
        <Brand />
        <button onClick={() => open("guide")}>이용 안내 및 약관</button>
        <a href={admin ? "/" : "/admin"}>{admin ? "고객 화면" : "관리자"}</a>
      </footer>
      {modal?.type === "auth" && <Auth {...ctx} />}
      {modal?.type === "charge" && <Charge {...ctx} />}
      {modal?.type === "result" && <Result {...ctx} id={modal.id} />}
      {modal?.type === "guide" && (
        <Modal title="이용 안내" close={close}>
          <p>{d.settings.guide}</p>
          <h3>충전금과 P</h3>
          <p>
            충전금은 먼저 충전한 순서로 사용됩니다. P는 이벤트 P부터, 그다음
            상품 전환 P부터 사용합니다. 같은 출처에서는 먼저 받은 P부터
            사용합니다.
          </p>
          <h3>배송</h3>
          <p>
            {d.settings.schedule} · {d.settings.min}개 이상 ·{" "}
            {num(d.settings.shipping)}원
          </p>
          <h3>취소와 환불</h3>
          <p>
            {d.settings.refund} 승인된 팩 취소는 미추첨 구간의 참여에서
            제외됩니다. 당첨이 확정된 뒤에는 재추첨하지 않습니다. 수수료{" "}
            {d.settings.fee} · 유효기간 {d.settings.validity}
          </p>
          <h3>약관 및 개인정보</h3>
          <p>{d.settings.terms}</p>
          <p>{d.settings.privacy}</p>
        </Modal>
      )}
      {err && (
        <button role="alert" className="toast" onClick={() => fail("")}>
          {err}　×
        </button>
      )}
      {busy && <div className="progress" />}
    </>
  );
}
function Shop({ d, run, open, busy }) {
  const [item, set] = useState();
  return (
    <>
      <h2>P 스토어</h2>
      <p>보유 {num(d.user?.wallet.P)} P · 팩과 별도로 관리하는 재고입니다.</p>
      <div className="products">
        {d.store.map((x) => (
          <article className="product" key={x.sku}>
            <button onClick={() => set(x)}>
              <img src={x.product.img} alt="" />
              <b>{x.product.name}</b>
            </button>
            <small>
              재고 {num(x.stock)}개 ·{" "}
              {x.convert && x.product.points
                ? num(x.product.points) + " P 재전환"
                : "재전환 불가"}
            </small>
            <button
              className="primary"
              disabled={!x.stock || busy || d.settings.paused}
              onClick={() =>
                !d.user
                  ? open("auth")
                  : confirm(
                      x.product.name +
                        "을 " +
                        num(x.price) +
                        " P로 구매할까요?",
                    ) &&
                    run(
                      { op: "store", id: x.sku, price: x.price, rev: d.rev },
                      (v) => open("result", v.id),
                    )
              }
            >
              {num(x.price)} P 구매
            </button>
          </article>
        ))}
      </div>
      {item && (
        <Product
          g={{
            ...item.product,
            points: item.convert ? item.product.points : null,
          }}
          close={() => set(null)}
        />
      )}
    </>
  );
}

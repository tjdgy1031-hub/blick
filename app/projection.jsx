"use client";
import { useState } from "react";
import { num } from "./ui";
export function closure(n, N, L) {
  if (n < L) return 0;
  if (n >= N) return 1;
  let v = 1;
  for (let i = 0; i < L; i++) v *= (n - i) / (N - i);
  return v;
}
export default function Projection({ pack, c, s, rows, field }) {
  const [target, set] = useState(0);
  const N = pack.total,
    main = (g) => pack.main.includes(g.grade),
    L = rows.reduce((a, g) => a + (main(g) ? g.count : 0), 0);
  const stop = pack.stop && L > 0;
  const k = stop ? Math.min(N, Math.max(L, target || Math.floor(N * 0.8))) : N;
  const q = stop ? L / (L + 1) : 1;
  const chance = (n) => (stop ? closure(n, N, L) : Number(n >= N));
  function scenario(n, other, award) {
    let physical = 0,
      points = 0,
      missing = false,
      gifts = 0;
    function consume(g, n) {
      if (!g || !n) return;
      const rate = !g.points
        ? 0
        : (g.grade === "common"
            ? s.conversion
            : g.grade === "rare"
              ? s.rareRate
              : s.upperRate) / 100;
      if (g.cost == null && rate < 1) missing = true;
      physical += n * (1 - rate) * g.cost;
      points += n * rate * g.points;
    }
    rows.forEach((g) => consume(g, g.count * (main(g) ? 1 : other)));
    if (pack.last)
      consume(
        c.products.find((g) => g.sku === pack.last),
        1,
      );
    for (const b of pack.bonus) {
      const weight = award(b.to);
      gifts += weight;
      consume(
        c.products.find((g) => g.sku === b.sku),
        weight,
      );
    }
    const gross = pack.price * n,
      adjusted = gross - points,
      margin = adjusted * (1 - s.commission / 100) - physical;
    return [
      num(Math.round(n)),
      gifts.toFixed(2),
      num(Math.round(gross)),
      num(Math.round(points)),
      num(Math.round(adjusted)),
      missing ? "원가 미입력" : num(Math.round(physical)),
      missing ? "산출 보류" : num(Math.round(margin)),
      missing || adjusted <= 0
        ? "—"
        : ((100 * margin) / adjusted).toFixed(1) + "%",
    ];
  }
  if (!N || L > N || rows.reduce((a, x) => a + x.count, 0) !== N)
    return <p>수량 합계를 확인하세요.</p>;
  const scenarios = [
    scenario(N, 1, () => 1),
    scenario(stop ? (L * (N + 1)) / (L + 1) : N, q, (n) => 1 - chance(n - 1)),
    scenario(k, N === L ? 1 : (k - L) / (N - L), (n) => Number(k >= n)),
  ];
  return (
    <>
      <div className="fields">
        {field(s, "conversion", "커먼 전환율 (%)", "number")}
        {field(s, "rareRate", "레어 전환율 (%)", "number")}
        {field(s, "upperRate", "기타 등급 전환율 (%)", "number")}
        {field(s, "commission", "결제 수수료 (%)", "number")}
      </div>
      <p>
        주요 상품 {num(L)}개 · {num(k)}팩 이내 종료 확률{" "}
        {(chance(k) * 100).toFixed(3)}%
      </p>
      <input
        aria-label="가정 판매량"
        type="range"
        min={stop ? L : N}
        max={N}
        value={k}
        onChange={(e) => set(Number(e.target.value))}
      />
      <div className="table">
        <table>
          <thead>
            <tr>
              <th>항목</th>
              <th>완판</th>
              <th>평균</th>
              <th>가정</th>
            </tr>
          </thead>
          <tbody>
            {[
              "판매 팩",
              "구간 보상 수",
              "판매 총액",
              "전환 P",
              "P 차감 후 매출",
              "예상 실물 원가",
              "예상 차익",
              "차익률",
            ].map((l, i) => (
              <tr key={l}>
                <td>{l}</td>
                {scenarios.map((col, j) => (
                  <td key={j}>{col[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        모든 전환 P를 1P당 1원으로 다시 사용하고 각 완료 구간에 유효한 참여자가
        있다고 가정합니다. 예상 차익은 P 차감 후 매출에서 결제 수수료와 실물
        원가를 뺀 금액입니다. 배송비와 세금은 제외합니다. 조기 종료 평균은 주요
        상품의 마지막 순번 기댓값을 사용합니다.
      </p>
    </>
  );
}

import type { Comparison, Entry, Property } from "./types";

/** 시·도, 시·군·구를 떼어 읍면동부터 표시 */
export function shortAddress(text: string) {
  return String(text || "")
    .replace(
      /^(?:대한민국\s+)?(?:서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)\s+/,
      ""
    )
    .replace(/^(?:\S+[시군구]\s+){1,2}(?=\S+[읍면동리가로]\d*\s)/, "");
}

/** 줄바꿈 단위로 나누고 앞의 글머리 기호 제거 */
export function lines(text: string) {
  return String(text || "")
    .split(/\n+/)
    .map((x) => x.replace(/^\s*[-•·]\s*/, "").trim())
    .filter(Boolean);
}

/** "없음" 같은 빈 내용은 제외 */
export function hasContent(item: Entry | undefined) {
  const text = String(item?.text || "").trim();
  return (
    !!text &&
    !/^(?:유효한 )?(?:등기사항|내용|특이사항|위반건축물 표시)\s*(?:없음|없습니다)[.。]?$/.test(text) &&
    !/^해당\s*없음$/.test(text)
  );
}

/** OCR 판독이 불명확한 표기 */
export function uncertain(v: string | undefined) {
  return /※검토※|판독\s*(불가|불명|곤란)|불명확|흐릿|식별\s*불가|[?？]/.test(v || "");
}

const byDate = (a: { date?: string }, b: { date?: string }) => (a.date || "9999").localeCompare(b.date || "9999");
export const sortByDate = <T extends { date?: string }>(items: T[]) => [...items].sort(byDate);

/** 표제부·갑구·을구를 접수일 기준 한 줄씩 묶음 */
export function timeline(p: Property) {
  const keys = ["heading", "ownership", "rights"] as const;
  const dates = [...new Set(keys.flatMap((k) => (p[k] || []).filter(hasContent).map((x) => x.date || "")))].sort((a, b) =>
    (a || "9999").localeCompare(b || "9999")
  );
  return dates.map((date) => ({
    date,
    cells: keys.map((k) => (p[k] || []).filter((x) => hasContent(x) && (x.date || "") === date)),
  }));
}

export type Verdict = { label: "일치" | "불일치" | "표기 차이" | "확인 필요"; reason: string; cls: "consistent" | "inconsistent" | "match-status" };

/** 등기·대장 값과 모델 판정을 함께 보고 최종 판정 */
export function decide(item: Comparison, a: string, b: string, identity: string): Verdict {
  const review = (why: string): Verdict => ({ label: "확인 필요", reason: why, cls: "match-status" });
  if ([a, b, identity, item.item, item.detail].some(uncertain)) return review("원본 판독 필요");
  if ([a, b].some((x) => !x || /확인\s*불가|자료 없음|미상|정보 없음|없음$|미첨부|미기재|명시 없음|해당 없음|^[-—]$/.test(x)))
    return review("비교값 부족");
  const squash = (x: string) => x.replace(/\s/g, "");
  if (item.literal)
    return squash(a) === squash(b)
      ? { label: "일치", reason: "원문 표기 동일", cls: "consistent" }
      : { label: "표기 차이", reason: "실제 동일 여부는 확인 불가", cls: "match-status" };
  if (!["一致", "不一致"].includes(item.result)) return review(item.detail || "비교 기준 확인 필요");

  let same = squash(a) === squash(b);
  let why = same ? "두 값 동일" : item.detail;
  if (/면적/.test(item.item)) {
    const parse = (x: string) => {
      const m = x.trim().match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(?:㎡|m²|m2|제곱미터)$/i);
      return m ? Number(m[1].replaceAll(",", "")) : NaN;
    };
    const diff = parse(b) - parse(a);
    if (!Number.isFinite(diff) && same && /\d/.test(a) && /㎡|m²/.test(a) && !/(미확인|추정|미상)/.test(a) && item.result === "一致")
      return { label: "일치", reason: "각 면적 표기 동일", cls: "consistent" };
    if (!Number.isFinite(diff)) return review("면적과 단위 확인 필요");
    const d = Math.round(diff * 1e6) / 1e6;
    same = d === 0;
    why = same ? "차이 0㎡" : `대장이 ${Math.abs(d).toLocaleString("ko-KR", { maximumFractionDigits: 6 })}㎡ ${d > 0 ? "큼" : "작음"}`;
  } else {
    if (same && item.result === "不一致") return review("표시값과 판정 상충");
    if (!same && item.result === "一致") return review("표기 차이 및 동일 여부 확인 필요");
    if (!same && !why) why = "두 값이 다름";
  }
  return same ? { label: "일치", reason: why, cls: "consistent" } : { label: "불일치", reason: why, cls: "inconsistent" };
}

export const KIND_ORDER = ["토지", "건물", "구분건물"];

/** 표시 순서(토지 → 건물 → 집합건물)와 라벨(토지1, 토지2 …) */
export function labelled(properties: Property[]) {
  const totals: Record<string, number> = {};
  const counts: Record<string, number> = {};
  for (const p of properties) totals[p.kind] = (totals[p.kind] || 0) + 1;
  return [...properties]
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
    .map((p) => {
      counts[p.kind] = (counts[p.kind] || 0) + 1;
      const label = (p.kind === "구분건물" ? "집합건물" : p.kind) + (totals[p.kind] > 1 ? counts[p.kind] : "");
      return { p, label };
    });
}

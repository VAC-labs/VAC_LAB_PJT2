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

export type Verdict = { label: "일치" | "불일치" | "확인 필요"; reason: string; cls: "consistent" | "inconsistent" | "match-status" };

/* ── 항목별 비교 규칙 ── */

/** 공간정보관리법 28개 지목 (정식 명칭) */
export const JIMOK = [
  "전", "답", "과수원", "목장용지", "임야", "광천지", "염전", "대", "공장용지", "학교용지",
  "주차장", "주유소용지", "창고용지", "도로", "철도용지", "제방", "하천", "구거", "유지", "양어장",
  "수도용지", "공원", "체육용지", "유원지", "종교용지", "사적지", "묘지", "잡종지",
];
/** 지적도 부호 → 지목 */
const JIMOK_CODE: Record<string, string> = {
  전: "전", 답: "답", 과: "과수원", 목: "목장용지", 임: "임야", 광: "광천지", 염: "염전", 대: "대", 장: "공장용지",
  학: "학교용지", 차: "주차장", 주: "주유소용지", 창: "창고용지", 도: "도로", 철: "철도용지", 제: "제방", 천: "하천",
  구: "구거", 유: "유지", 양: "양어장", 수: "수도용지", 공: "공원", 체: "체육용지", 원: "유원지", 종: "종교용지",
  사: "사적지", 묘: "묘지", 잡: "잡종지",
};
export function jimok(x: string) {
  const t = x.replace(/[\s()（）]/g, "").replace(/^지목[:：]?/, "").replace(/垈/g, "");
  if (t === "대지") return "대";
  // 긴 이름부터 찾아 "대"가 "대지"·"공장용지" 등에 먼저 걸리지 않게
  const full = [...JIMOK].sort((p, q) => q.length - p.length).find((j) => t === j || t.startsWith(j));
  return full || JIMOK_CODE[t] || null;
}

/** 소유자 이름만 (지분·주소·주민번호·괄호 제거) */
export function ownerNames(x: string) {
  return x
    .replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, " ")
    .split(/[,，、/·\n]|\s및\s|\s외\s/)
    .map((s) =>
      s
        .replace(/공유자|소유자|소유권자|지분|(^|\s)각(?=\s|$)|외\s*\d+\s*(인|명)/g, " ")
        .replace(/\d+\s*분의\s*\d+|\d+\s*\/\s*\d+|\d{6}-?[\d*]{7}|\d{6}-?\*+/g, " ")
        .replace(/[^\p{L}○●＊*]/gu, "")
        .trim()
    )
    .filter((s) => s.length >= 2 && !/^(주소|등록번호)$/.test(s));
}

/** 지번 주소만 (읍면동리가 + 산 + 본번-부번) */
export function jibuns(x: string) {
  const out = new Set<string>();
  const re = /([가-힣0-9]*[가-힣][가-힣0-9]*(?:동|리|가))\s*(산\s*)?(\d+(?:\s*-\s*\d+)?)(?:\s*번지)?/g;
  for (const m of x.matchAll(re)) out.add(`${m[1]} ${m[2] ? "산" : ""}${m[3].replace(/\s/g, "")}`);
  if (!out.size) for (const m of x.matchAll(/(산\s*)?(\d+(?:-\d+)?)(?![\d.\-동호층])(?:\s*번지)?/g)) out.add(`${m[1] ? "산" : ""}${m[2]}`);
  return [...out];
}

/** 첫 번째 면적 값(㎡) */
export function area(x: string) {
  const m = x.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(?:㎡|m²|m2|제곱미터)/i);
  return m ? Number(m[1]) : NaN;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** 등기·대장 값을 항목별 규칙으로 비교해 최종 판정 */
export function decide(item: Comparison, a: string, b: string, identity: string): Verdict {
  const ok = (why: string): Verdict => ({ label: "일치", reason: why, cls: "consistent" });
  const ng = (why: string): Verdict => ({ label: "불일치", reason: why, cls: "inconsistent" });
  const review = (why: string): Verdict => ({ label: "확인 필요", reason: why, cls: "match-status" });
  if ([a, b, identity, item.item].some(uncertain)) return review("원본 판독 필요");
  if ([a, b].some((x) => !x || /확인\s*불가|자료 없음|미상|정보 없음|없음$|미첨부|미기재|명시 없음|해당 없음|^[-—]$/.test(x)))
    return review("비교값 부족");
  const name = item.item;
  // 화면에는 원문(a, b)을 보여주고, 규칙 판정은 정리 값(있으면)으로
  const raw = [a, b];
  a = item.registryKey?.trim() || a;
  b = item.ledgerKey?.trim() || b;
  if ([a, b].some(uncertain)) return review("원본 판독 필요");

  if (/지목/.test(name)) {
    const [ja, jb] = [jimok(a), jimok(b)];
    if (!ja || !jb) return review("지목 명칭 확인 필요");
    return ja === jb ? ok(`지목 동일 (${ja})`) : ng(`지목 다름 (${ja} / ${jb})`);
  }
  if (/소유자|소유권자|공유자/.test(name)) {
    const [na, nb] = [ownerNames(a), ownerNames(b)];
    if (!na.length || !nb.length) return review("소유자 이름 확인 필요");
    return sameSet(na, nb) ? ok("소유자 이름 동일") : ng("소유자 이름 다름");
  }
  if (/소재|지번/.test(name)) {
    const [ja, jb] = [jibuns(a), jibuns(b)];
    if (!ja.length || !jb.length) return review("지번 주소 확인 필요");
    // 한쪽에 동명이 없으면 번지만 비교
    const key = (x: string) => x.replace(/^\S+\s/, "");
    const bothDong = ja.every((x) => x.includes(" ")) && jb.every((x) => x.includes(" "));
    const same = bothDong ? sameSet(ja, jb) : sameSet(ja.map(key), jb.map(key));
    return same ? ok("지번 주소 동일") : ng("지번 주소 다름");
  }
  if (/면적/.test(name)) {
    const [va, vb] = [area(a), area(b)];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return review("면적 확인 필요");
    const d = Math.round((vb - va) * 1e4) / 1e4;
    return d === 0 ? ok("면적 동일") : ng(`면적 ${Math.abs(d).toLocaleString("ko-KR")}㎡ 차이`);
  }

  // 그 밖의 항목: 표기 비교 + 모델 판정
  const squash = (x: string) => x.replace(/\s/g, "");
  const same = squash(raw[0]) === squash(raw[1]);
  if (same) return item.result === "不一致" ? review("표시값과 판정 상충") : ok("표기 동일");
  if (item.literal) return review("표기 차이");
  if (item.result === "一致") return ok("실질 동일");
  if (item.result === "不一致") return ng("값이 다름");
  return review("비교 기준 확인 필요");
}

/* ── 위반건축물: 해제된 표기에만 취소선 ──
 * 1) 해제 문구에 표기의 문서번호(주택과-46393) 또는 표기 일자(2016.12.27)가 있으면 그 표기를 해제
 * 2) 어느 표기도 가리키지 않는 해제는, 그보다 앞선 표기 중 아직 해제되지 않은 가장 최근 것을 해제 */
const isViolation = (t: string) => /위반\s*건축물|위반건축/.test(t);
const isRelease = (t: string) => /해제|해소|시정\s*완료/.test(t);
const docNos = (t: string) => [...t.matchAll(/[가-힣]+과\s*-\s*(\d+)/g)].map((m) => m[0].replace(/\s/g, ""));
const dateForms = (d: string) => {
  const m = d.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return [];
  const [, y, mo, da] = m;
  return [`${y}.${mo}.${da}`, `${y}-${mo}-${da}`, `${y}.${+mo}.${+da}`, `${y}. ${+mo}. ${+da}`, `${y}년 ${+mo}월 ${+da}일`];
};
export function struckViolations(entries: { date?: string; text: string }[]) {
  const marks = entries.map((e, i) => ({ i, e })).filter(({ e }) => isViolation(e.text) && !isRelease(e.text));
  const releases = entries.map((e, i) => ({ i, e })).filter(({ e }) => isViolation(e.text) && isRelease(e.text));
  const released = new Set<number>();
  const unreferenced: typeof releases = [];
  for (const r of releases) {
    const text = r.e.text.replace(/\s/g, "");
    const hits = marks.filter(({ e }) => {
      // 해제 문구에서 자기 자신의 번호(첫 번호)는 제외하고 비교
      const own = docNos(r.e.text)[0];
      const byNo = docNos(e.text).some((n) => n !== own && text.includes(n));
      const byDate = !!e.date && dateForms(e.date).some((f) => r.e.text.includes(f) || text.includes(f.replace(/\s/g, "")));
      return byNo || byDate;
    });
    if (hits.length) hits.forEach((h) => released.add(h.i));
    else unreferenced.push(r);
  }
  for (const r of unreferenced) {
    const prev = marks.filter((m) => !released.has(m.i) && (m.e.date || "") <= (r.e.date || "9999")).pop();
    if (prev) released.add(prev.i);
  }
  return entries.map((_, i) => released.has(i));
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

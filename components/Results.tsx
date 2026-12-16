"use client";

import { Fragment, useCallback, useState, type ReactNode } from "react";
import LawModal, { type LawRef } from "./LawModal";
import { decide, hasContent, labelled, lines, shortAddress, sortByDate, struckViolations, timeline, uncertain } from "@/lib/analysis";
import type { AnalysisResult, Entry, LandUse as LandUseItem, Property } from "@/lib/types";

const WARN_TITLE = "OCR 판독이 불명확합니다. 원본 확인이 필요합니다.";

/** 판독 불명확 표기(※검토※ 등)에 ! 아이콘을 붙여 표시 */
function T({ children }: { children: string | undefined }) {
  const text = String(children ?? "");
  if (!uncertain(text)) return <>{text}</>;
  const parts = text.split("※검토※");
  if (parts.length === 1) parts.push("");
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <span className="ocr-warning" role="img" tabIndex={0} title={WARN_TITLE} aria-label={WARN_TITLE}>
              !
            </span>
          )}
          {part}
        </Fragment>
      ))}
    </>
  );
}

function Bullets({ text, className = "", tail }: { text: string; className?: string; tail?: ReactNode }) {
  const ls = lines(text);
  if (!ls.length && tail) return <span className="bullets-tail">{tail}</span>;
  return (
    <ul className={`bullets ${className}`}>
      {ls.map((l, i) => (
        <li key={i}>
          <T>{l}</T>
          {i === ls.length - 1 && tail}
        </li>
      ))}
    </ul>
  );
}

function Entries({ items }: { items: Entry[] }) {
  return (
    <ul className="entries">
      {items.map((item, i) => (
        <li key={i}>
          <Bullets text={item.text} />
        </li>
      ))}
    </ul>
  );
}

function RowHead({ label, identity, rowSpan }: { label: string; identity: string; rowSpan?: number }) {
  return (
    <th scope="row" rowSpan={rowSpan} className="prop-head">
      <span className="prop-label">{label}</span>
      <small>
        <T>{shortAddress(identity)}</T>
      </small>
    </th>
  );
}

/* ── 등기사항 분석 ── */
function Registry({ list }: { list: { p: Property; label: string }[] }) {
  const rows: ReactNode[] = [];
  for (const { p, label } of list) {
    const tl = timeline(p);
    tl.forEach((line, i) => {
      rows.push(
        <tr key={`${label}-${i}`} className={i === 0 ? "property-start" : undefined}>
          {i === 0 && <RowHead label={label} identity={p.identity} rowSpan={tl.length} />}
          <td className="timeline-date">{line.date || "날짜 미상"}</td>
          {line.cells.map((items, k) => (
            <td key={k}>{items.length ? <Entries items={items} /> : <span className="no-event">—</span>}</td>
          ))}
        </tr>
      );
    });
  }
  if (!rows.length) return null;
  return (
    <section className="block">
      <div className="block-head">
        <h2>등기사항 분석</h2>
        <span className="rule">최신 유효사항 · 날짜순 정렬</span>
      </div>
      <div className="card table-card">
        <table className="grid registry">
          <colgroup>
            <col style={{ width: "11%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "26.333%" }} />
            <col style={{ width: "26.333%" }} />
            <col style={{ width: "26.333%" }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">구분</th>
              <th scope="col">접수일 / 등기일</th>
              <th scope="col">표제부</th>
              <th scope="col">갑구</th>
              <th scope="col">을구</th>
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
    </section>
  );
}

/* ── 등기-대장 일치분석 ── */
function VerifyTable({ p }: { p: Property }) {
  if (!p.pair?.length) return null;
  const land = p.kind === "토지";
  const rows = (p.comparison || [])
    .filter((item) => item.item)
    .map((item, i) => {
      const a = item.registry?.trim() || "확인 불가";
      const b = (land ? item.landLedger : item.buildingLedger)?.trim() || "확인 불가";
      const v = decide(item, a, b, p.identity);
      return (
        <tr key={i}>
          <th scope="row">
            <T>{item.item.replace(/\s*\(건축물대장\)$/, "")}</T>
          </th>
          <td className="val">
            <T>{a}</T>
          </td>
          <td className="val">
            <T>{b}</T>
          </td>
          <td className="verdict-cell">
            <span className={`verdict ${v.cls}`}>{v.label}</span>
          </td>
          <td className="basis">{v.reason}</td>
        </tr>
      );
    });
  if (!rows.length) return null;
  return (
    <table className="grid verify">
      <colgroup>
        <col style={{ width: "15%" }} />
        <col style={{ width: "24%" }} />
        <col style={{ width: "24%" }} />
        <col style={{ width: "11%" }} />
        <col style={{ width: "26%" }} />
      </colgroup>
      <thead>
        <tr>
          {["항목", ...p.pair, "판정", "판정 근거"].map((t) => (
            <th key={t} scope="col">
              {t}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
  );
}

function Comparison({ list }: { list: { p: Property; label: string }[] }) {
  const rows = list
    .map(({ p, label }) => {
      const verify = <VerifyTable p={p} />;
      const specials = sortByDate((p.special || []).filter(hasContent));
      const struck = struckViolations(specials);
      const hasVerify = (p.comparison || []).some((c) => c.item) && !!p.pair?.length;
      if (!hasVerify && !specials.length) return null;
      return (
        <tr key={label} className="property-start">
          <RowHead label={label} identity={p.identity} />
          <td className="verify-cell">
            {hasVerify && verify}
            {specials.length > 0 && (
              <div className="ledger-notes">
                <strong>대장 내 특이사항</strong>
                <ul className="bullets ledger-list">
                  {specials.map((s, i) => (
                    <li key={i} className={struck[i] ? "struck" : undefined} title={struck[i] ? "위반건축물 표기 해제됨" : undefined}>
                      {s.date && <b>({s.date}) </b>}
                      <T>{s.text.replace(/\n+/g, ", ")}</T>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </td>
        </tr>
      );
    })
    .filter(Boolean);
  if (!rows.length) return null;
  return (
    <section className="block">
      <div className="block-head">
        <h2>등기-대장 일치분석</h2>
        <span className="legend">
          <span className="verdict consistent">일치</span>
          <span className="verdict inconsistent">불일치</span>
          <span className="verdict match-status">확인 필요</span>
        </span>
      </div>
      <div className="card table-card">
        <table className="grid outer">
          <colgroup>
            <col style={{ width: "11%" }} />
            <col style={{ width: "89%" }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">구분</th>
              <th scope="col">분석내용</th>
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
    </section>
  );
}

/* ── 토지이용계획 분석 ── */
const GROUPS = [
  { name: "국토계획법", categories: ["용도지역", "용도지구", "용도구역"] },
  { name: "다른 법령", categories: ["다른 법령"] },
  { name: "기타 법령", categories: ["기타 법령"] },
];

function safeUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)law\.go\.kr$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** 근거 법령 목록: 모델이 준 조문 링크, 없으면 법령명으로 국가법령정보센터 주소를 만듦 */
function lawRefs(item: LandUseItem): LawRef[] {
  const refs = (item.legalSources || [])
    .map((s) => ({ title: (s.title || item.law || "근거 법령").trim(), href: safeUrl(s.url) }))
    .filter((s): s is LawRef => !!s.href);
  if (refs.length) return refs;
  const laws = String(item.law || "")
    .split(/\n|,|·|및(?=\s*[「『])/)
    .map((x) => x.replace(/[「」『』]/g, "").trim())
    .filter((x) => x.length > 2);
  return laws.map((name) => ({ title: name, href: `https://www.law.go.kr/법령/${encodeURIComponent(name.replace(/\s+/g, ""))}` }));
}

function LawIcon({ law, onOpen }: { law: LawRef; onOpen: (l: LawRef) => void }) {
  return (
    <button type="button" className="law-icon" data-tip={law.title} aria-label={`${law.title} 조문 보기`} onClick={() => onOpen(law)}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5V4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zm0 0A1.5 1.5 0 0 0 5.5 21H20" />
        <path d="M9 8h7M9 11.5h5" />
      </svg>
    </button>
  );
}

function LandUse({ list }: { list: { p: Property; label: string }[] }) {
  const [law, setLaw] = useState<LawRef | null>(null);
  const close = useCallback(() => setLaw(null), []);
  const rows: ReactNode[] = [];
  for (const { p, label } of list) {
    const items = (p.landUse || []).filter((x) => x.name && !/^(해당 없음|미지정|없음)$/.test(x.name));
    if (!items.length) continue;
    const groups = GROUPS.map((g) => ({ g, gi: g.categories.flatMap((c) => items.filter((x) => x.category === c)) })).filter(
      (x) => x.gi.length
    );
    const total = groups.reduce((n, x) => n + x.gi.length, 0);
    let first = true;
    for (const { g, gi } of groups) {
      gi.forEach((item, i) => {
        const refs = lawRefs(item);
        const tail = refs.length ? (
          <span className="law-icons">
            {refs.map((r, k) => (
              <LawIcon key={k} law={r} onOpen={setLaw} />
            ))}
          </span>
        ) : null;
        rows.push(
          <tr key={`${label}-${g.name}-${i}`} className={first ? "property-start" : i === 0 ? "group-start" : undefined}>
            {first && <RowHead label={label} identity={p.identity} rowSpan={total} />}
            {i === 0 && (
              <th scope="rowgroup" rowSpan={gi.length} className="law-group">
                {g.name}
              </th>
            )}
            <td>
              <T>{item.name.replace(/\n+/g, " ")}</T>
            </td>
            <td>
              <Bullets text={item.restrictions} tail={tail} />
            </td>
          </tr>
        );
        first = false;
      });
    }
  }
  if (!rows.length) return null;
  return (
    <section className="block">
      <div className="block-head">
        <h2>토지이용계획 분석</h2>
      </div>
      <div className="card table-card">
        <table className="grid land-use">
          <colgroup>
            <col style={{ width: "11%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "24%" }} />
            <col style={{ width: "54%" }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">구분</th>
              <th scope="col">법령 구분</th>
              <th scope="col">명칭</th>
              <th scope="col">주요 제한사항</th>
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
      <LawModal law={law} onClose={close} />
    </section>
  );
}

export default function Results({ data }: { data: AnalysisResult }) {
  const list = labelled(data.properties || []);
  return (
    <div className="results">
      {(data.notes || []).length > 0 && (
        <section className="notes">
          <h2>확인 필요사항</h2>
          <ul>
            {data.notes.map((n, i) => (
              <li key={i}>
                <T>{n}</T>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Comparison list={list} />
      <Registry list={list} />
      <LandUse list={list} />
    </div>
  );
}

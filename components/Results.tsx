import { Fragment, type ReactNode } from "react";
import { decide, hasContent, labelled, lines, shortAddress, sortByDate, timeline, uncertain } from "@/lib/analysis";
import type { AnalysisResult, Entry, Property } from "@/lib/types";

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

function Bullets({ text, className = "" }: { text: string; className?: string }) {
  return (
    <ul className={`bullets ${className}`}>
      {lines(text).map((l, i) => (
        <li key={i}>
          <T>{l}</T>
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
          {item.source && (
            <small className="src">
              <T>{item.source}</T>
            </small>
          )}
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
      const extra =
        item.detail &&
        item.detail !== v.reason &&
        (!/면적/.test(item.item) || v.label === "확인 필요" || /합산|층별|발급일|공용|지하실|지층/.test(item.detail));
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
          <td className={`verdict ${v.cls}`}>{v.label}</td>
          <td className="basis">
            <T>{v.reason}</T>
            {extra && (
              <small>
                <T>{item.detail}</T>
              </small>
            )}
            {item.source && (
              <small>
                <T>{item.source}</T>
              </small>
            )}
          </td>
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
                    <li key={i}>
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
          <i className="consistent">일치</i>
          <i className="inconsistent">불일치</i>
          <i className="match-status">확인 필요</i>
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
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function LandUse({ list }: { list: { p: Property; label: string }[] }) {
  const blocks = list
    .map(({ p, label }) => {
      const items = (p.landUse || []).filter((x) => x.name && !/^(해당 없음|미지정|없음)$/.test(x.name));
      if (!items.length) return null;
      const rows: ReactNode[] = [];
      for (const g of GROUPS) {
        const gi = g.categories.flatMap((c) => items.filter((x) => x.category === c));
        gi.forEach((item, i) => {
          rows.push(
            <tr key={`${g.name}-${i}`} className={i === 0 ? "group-start" : undefined}>
              {i === 0 && (
                <th scope="rowgroup" rowSpan={gi.length}>
                  {g.name}
                </th>
              )}
              <td>
                <T>{item.name.replace(/\n+/g, " ")}</T>
                <small className="cat">{item.category}</small>
              </td>
              <td>
                <T>{String(item.law || "").replace(/\n+/g, " ")}</T>
                {(item.legalSources || []).map((s, k) => {
                  const href = safeUrl(s.url);
                  return href ? (
                    <a key={k} className="legal-source" href={href} target="_blank" rel="noopener noreferrer">
                      {s.title || "근거 법령"} ↗
                    </a>
                  ) : null;
                })}
              </td>
              <td>
                <Bullets text={item.restrictions} />
              </td>
            </tr>
          );
        });
      }
      return (
        <div key={label} className="land-use-block">
          <h3 className="land-use-address">
            <span className="prop-label">{label}</span> <T>{shortAddress(p.identity)}</T>
          </h3>
          <div className="card table-card">
            <table className="grid land-use">
              <colgroup>
                <col style={{ width: "13%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "25%" }} />
                <col style={{ width: "40%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">법령 구분</th>
                  <th scope="col">명칭</th>
                  <th scope="col">근거 법령</th>
                  <th scope="col">주요 제한사항</th>
                </tr>
              </thead>
              <tbody>{rows}</tbody>
            </table>
          </div>
        </div>
      );
    })
    .filter(Boolean);
  if (!blocks.length) return null;
  return (
    <section className="block">
      <div className="block-head">
        <h2>토지이용계획 분석</h2>
      </div>
      {blocks}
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

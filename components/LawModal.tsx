"use client";

import { useEffect, useState } from "react";

export interface LawRef {
  title: string;
  href: string;
}

interface Article {
  law: string;
  efYd: string;
  paragraphs: { level: number; text: string }[];
  url: string;
}

/** https://www.law.go.kr/법령/{법령명}/제{N}조 → { name, jo } */
function parseHref(href: string) {
  try {
    const parts = decodeURIComponent(new URL(href).pathname).split("/").filter(Boolean);
    if (parts[0] !== "법령" || !parts[1]) return null;
    const jo = parts[2]?.match(/^제(\d+)조(?:의(\d+))?/);
    return { name: parts[1], jo: jo ? jo[1] + (jo[2] ? `의${jo[2]}` : "") : "" };
  } catch {
    return null;
  }
}

/** 항(①)·호(1.)·목(가.) 기준 들여쓰기 */
function level(text: string, fallback: number) {
  if (/^[①-⑳㉑-㉟]/.test(text)) return 0;
  if (/^\d+(의\d+)?\.\s/.test(text)) return 1;
  if (/^[가-하]\.\s/.test(text)) return 2;
  if (/^\d+\)\s/.test(text)) return 3;
  return fallback;
}

/** <개정 …> 같은 연혁 표시는 흐리게 */
function withNotes(text: string) {
  return text.split(/(<[^<>]*>|\[[^\[\]]*(?:개정|신설|시행일|본조)[^\[\]]*\])/).map((t, i) =>
    /^[<[]/.test(t) ? (
      <span key={i} className="law-note">
        {t}
      </span>
    ) : (
      t
    )
  );
}

const fmtDate = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}. ${+d.slice(4, 6)}. ${+d.slice(6)}.` : "");

/** 근거 법령 조문을 모달로 표시 (국가법령정보센터 본문에서 해당 조문만 가져옴, 실패하면 사이트를 그대로 띄움) */
export default function LawModal({ law, onClose }: { law: LawRef | null; onClose: () => void }) {
  const [article, setArticle] = useState<Article | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "frame">("loading");

  useEffect(() => {
    if (!law) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [law, onClose]);

  useEffect(() => {
    if (!law) return;
    setArticle(null);
    const ref = parseHref(law.href);
    if (!ref?.jo) {
      setState("frame");
      return;
    }
    setState("loading");
    let alive = true;
    fetch(`/api/law?name=${encodeURIComponent(ref.name)}&jo=${encodeURIComponent(ref.jo)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((a: Article) => {
        if (!alive) return;
        setArticle(a);
        setState("ok");
      })
      .catch(() => alive && setState("frame"));
    return () => {
      alive = false;
    };
  }, [law]);

  if (!law) return null;
  return (
    <div className="law-modal-root" role="dialog" aria-modal="true" aria-label={law.title}>
      <div className="law-modal-backdrop" onClick={onClose} />
      <div className={`law-modal ${state === "frame" ? "wide" : ""}`}>
        <div className="law-modal-head">
          <div className="law-modal-title">
            <span className="law-modal-badge">국가법령정보센터</span>
            <strong>{law.title}</strong>
          </div>
          <a className="law-modal-open" href={law.href} target="_blank" rel="noopener noreferrer">
            새 창에서 열기 ↗
          </a>
          <button className="drawer-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>
        {state === "loading" && <div className="law-modal-loading">조문을 불러오는 중…</div>}
        {state === "ok" && article && (
          <div className="law-article">
            <div className="law-article-law">
              {article.law}
              {fmtDate(article.efYd) && <span> · 시행 {fmtDate(article.efYd)}</span>}
            </div>
            {article.paragraphs.map((p, i) => {
              const m = i === 0 ? p.text.match(/^(제\d+조(?:의\d+)?\([^)]*\))\s*(.*)$/) : null;
              return (
                <p key={i} className={`law-p lv${i === 0 ? 0 : level(p.text, p.level)}`}>
                  {m ? (
                    <>
                      <strong>{m[1]}</strong> {withNotes(m[2])}
                    </>
                  ) : (
                    withNotes(p.text)
                  )}
                </p>
              );
            })}
          </div>
        )}
        {state === "frame" && <iframe className="law-modal-frame" src={law.href} title={law.title} />}
      </div>
    </div>
  );
}

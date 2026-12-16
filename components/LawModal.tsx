"use client";

import { useEffect } from "react";

export interface LawRef {
  title: string;
  href: string;
}

/** 국가법령정보센터 조문을 모달 안에 띄움 */
export default function LawModal({ law, onClose }: { law: LawRef | null; onClose: () => void }) {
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

  if (!law) return null;
  return (
    <div className="law-modal-root" role="dialog" aria-modal="true" aria-label={law.title}>
      <div className="law-modal-backdrop" onClick={onClose} />
      <div className="law-modal">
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
        <iframe className="law-modal-frame" src={law.href} title={law.title} />
      </div>
    </div>
  );
}

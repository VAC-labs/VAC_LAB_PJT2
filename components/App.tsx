"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import MenuDrawer from "./MenuDrawer";
import Results from "./Results";
import Donut from "./Donut";
import { HEADER_NOTE } from "@/lib/menu";
import { analyze, countPages, uploadPdf, type Uploaded } from "@/lib/upload";
import type { AnalysisResult } from "@/lib/types";

const MAX_FILES = 10;
const MAX_TOTAL = 20 * 1024 * 1024;
const mb = (n: number) => (n / 1024 / 1024).toFixed(2) + " MB";

/* ── 진행률 추정 ── 업로드 0~15%, 분석 15~95%(예상 시간 기준), 이후 99%까지 천천히 */
const UPLOAD_SHARE = 15;
const RATE_KEY = "vaas-rights-sec-per-page";
const BASE_SEC = 20;
function secPerPage() {
  try {
    const v = Number(localStorage.getItem(RATE_KEY));
    return v > 0.5 && v < 60 ? v : 4;
  } catch {
    return 4;
  }
}
/** 실제 걸린 시간으로 쪽당 시간을 보정해 다음 추정에 반영 */
function learnRate(seconds: number, pages: number) {
  try {
    const actual = Math.max(0.5, (seconds - BASE_SEC) / Math.max(pages, 1));
    localStorage.setItem(RATE_KEY, String(secPerPage() * 0.5 + actual * 0.5));
  } catch {
    /* 저장 불가 */
  }
}
function fmtRemain(sec: number) {
  if (sec <= 0) return "마무리 중…";
  if (sec < 60) return `남은 시간 약 ${Math.ceil(sec / 5) * 5}초`;
  const m = Math.floor(sec / 60);
  const s = Math.round((sec % 60) / 10) * 10;
  return `남은 시간 약 ${m}분${s && s < 60 ? ` ${s}초` : ""}`;
}

type Phase = { kind: "upload"; sent: number; total: number } | { kind: "analyze"; start: number; est: number };

const PdfIcon = ({ label = true }: { label?: boolean }) => (
  <svg width="16" height="18" viewBox="0 0 18 20" aria-hidden="true">
    <path d="M3 1h8l5 5v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z" fill="#fff" stroke="#c0392b" strokeWidth="1.4" />
    <rect x="0.5" y="10" width="12" height="6" rx="1" fill="#e03131" />
    {label && (
      <text x="6.5" y="14.8" fontSize="4.6" fontWeight="700" fill="#fff" textAnchor="middle">
        PDF
      </text>
    )}
  </svg>
);

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [estTotal, setEstTotal] = useState(0);
  const [uploadStart, setUploadStart] = useState(0);
  const [now, setNow] = useState(0);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [data, setData] = useState<AnalysisResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (busy || !incoming.length) return;
      const next = [...files];
      for (const f of incoming) {
        if (!f.name.toLowerCase().endsWith(".pdf") || !f.size) {
          setStatus({ text: "내용이 있는 PDF 파일만 첨부해 주세요.", error: true });
          return;
        }
        if (!next.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)) next.push(f);
      }
      if (next.length > MAX_FILES || next.reduce((s, f) => s + f.size, 0) > MAX_TOTAL) {
        setStatus({ text: `최대 ${MAX_FILES}개, 총 20MB까지 첨부할 수 있습니다.`, error: true });
        return;
      }
      setFiles(next);
      setData(null);
      setStatus({ text: "" });
    },
    [busy, files]
  );

  // 화면 어디에 놓아도 첨부
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      if (!busy) setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      setDragging(false);
      addFiles([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [addFiles, busy]);

  // 분석 중 진행률 갱신
  useEffect(() => {
    if (!busy) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [busy]);

  const remove = (i: number) => {
    setFiles(files.filter((_, k) => k !== i));
    setData(null);
    setStatus({ text: "" });
  };

  const run = async () => {
    if (busy || !files.length) return;
    setBusy(true);
    setData(null);
    setStatus({ text: "" });
    setEstTotal(0);
    const total = files.reduce((s, f) => s + f.size, 0);
    setPhase({ kind: "upload", sent: 0, total });
    setUploadStart(Date.now());
    try {
      const pages = (await Promise.all(files.map(countPages))).reduce((a, b) => a + b, 0);
      const est = BASE_SEC + secPerPage() * pages;
      setEstTotal(est);

      let done = 0;
      const uploaded: Uploaded[] = [];
      for (const f of files) {
        uploaded.push(...(await uploadPdf(f, (sent) => setPhase({ kind: "upload", sent: done + sent, total }))));
        done += f.size;
      }
      const start = Date.now();
      setPhase({ kind: "analyze", start, est });
      const result = await analyze(uploaded);
      learnRate((Date.now() - start) / 1000, pages);
      setData(result);
      setStatus({ text: `${result.properties.length}개 물건 분석 완료` });
    } catch (e) {
      setStatus({ text: (e as Error).message || "분석에 실패했습니다. 다시 요청해 주세요.", error: true });
    } finally {
      setBusy(false);
      setPhase(null);
    }
  };

  // 진행률·남은 시간
  let percent = 0;
  let stage = "";
  let remain = "";
  if (phase?.kind === "upload") {
    const ratio = phase.total ? phase.sent / phase.total : 0;
    percent = ratio * UPLOAD_SHARE;
    stage = "PDF 업로드 중";
    const elapsed = Math.max(0, (now - uploadStart) / 1000);
    const upRemain = ratio > 0.05 ? (elapsed / ratio) * (1 - ratio) : 5;
    remain = estTotal ? fmtRemain(upRemain + estTotal) : "남은 시간 계산 중…";
  } else if (phase?.kind === "analyze") {
    const elapsed = Math.max(0, (now - phase.start) / 1000);
    const r = elapsed / phase.est;
    percent = r < 1 ? UPLOAD_SHARE + (95 - UPLOAD_SHARE) * r : 95 + 4 * (1 - Math.exp(-(r - 1) * 2));
    stage = "부동산 공부를 분석하고 있습니다";
    remain = fmtRemain(phase.est - elapsed);
  }

  return (
    <div className="app">
      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

      <header className="topbar">
        <button className="logo-btn" onClick={() => setMenuOpen(true)} aria-label="사이트 메뉴 열기">
          <Logo />
        </button>
        <div className="divider" />
        <h1>부동산 권리분석</h1>
        <div className="company">{HEADER_NOTE}</div>
      </header>

      <div className="layout">
        <aside className="side">
          <div className="side-docs">
            <div className="source-title">첨부 서류</div>
            <ul>
              <li>등기사항전부증명서 (토지·건물·집합건물)</li>
              <li>토지대장 / 건축물대장</li>
              <li>토지이용계획확인서</li>
            </ul>
          </div>
          <button
            type="button"
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2.5h8.5l4 4v15H6z" />
              <path d="M14.5 2.5v4h4" />
              <path d="M12.25 17.5v-7M9.25 13.5l3-3 3 3" strokeLinecap="round" />
            </svg>
            <strong>PDF 파일 첨부</strong>
            <span>끌어다 놓거나 클릭하세요</span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            hidden
            onChange={(e) => {
              addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />

          {files.length > 0 && (
            <ul className="file-list" aria-label="첨부 파일">
              {files.map((f, i) => (
                <li key={`${f.name}-${f.size}-${f.lastModified}`} title={f.name}>
                  <PdfIcon label={false} />
                  <span className="file-name">
                    {f.name}
                    <small>{mb(f.size)}</small>
                  </span>
                  <button type="button" onClick={() => remove(i)} disabled={busy} aria-label={`${f.name} 삭제`}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button className="btn-primary block" onClick={run} disabled={busy || !files.length}>
            {busy ? "분석 중…" : "분석 요청"}
          </button>

          {(status.text || data?.demo) && (
            <div className="status-row">
              {data?.demo && <span className="demo">데모 데이터</span>}
              {status.text && (
                <p className={`status ${status.error ? "error" : ""}`} role="status" aria-live="polite">
                  {status.text}
                </p>
              )}
            </div>
          )}

          <div className="side-guide">
            <div className="source-title">분석 기준</div>
            <ul>
              <li>등기사항: 말소되지 않은 최신 유효사항, 접수일 순</li>
              <li>등기-대장 일치: 원문 표기 그대로 비교</li>
              <li>
                <span className="ocr-warning" aria-hidden="true">!</span>판독 불명확 — 원문 페이지와 대조
              </li>
            </ul>
            <p className="limit">최대 {MAX_FILES}개 · 총 20MB</p>
          </div>
        </aside>

        <main className="workspace">
          {busy && <Donut percent={percent} stage={stage} remain={remain} />}

          {!busy && !data && (
            <div className="empty">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 2.5h8.5l4 4v15H6z" />
                <path d="M14.5 2.5v4h4M9 11h6M9 14.5h6M9 18h3.5" strokeLinecap="round" />
              </svg>
              <strong>왼쪽에서 공부 PDF를 첨부하고 분석을 요청하세요</strong>
              <span>확인 필요사항 · 등기-대장 일치분석 · 등기사항 · 토지이용계획 순으로 표시됩니다</span>
            </div>
          )}

          {!busy && data && (
            <>
              <Results data={data} />
              <div className="export-actions">
                <button className="btn-pdf" onClick={() => window.print()}>
                  <PdfIcon />
                  PDF 내보내기
                </button>
              </div>
            </>
          )}
        </main>
      </div>

      {dragging && <div className="drag-overlay">여기에 PDF를 놓으세요</div>}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import MenuDrawer from "./MenuDrawer";
import Results from "./Results";
import { HEADER_NOTE } from "@/lib/menu";
import { analyze, uploadPdf } from "@/lib/upload";
import type { AnalysisResult } from "@/lib/types";

const MAX_FILES = 10;
const MAX_TOTAL = 20 * 1024 * 1024;
const mb = (n: number) => (n / 1024 / 1024).toFixed(2) + " MB";

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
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
    setProgress(0);
    try {
      const total = files.reduce((s, f) => s + f.size, 0);
      let done = 0;
      const uploaded: { fileId: string; name: string }[] = [];
      for (const [i, f] of files.entries()) {
        setStage(`PDF 업로드 중 (${i + 1}/${files.length})`);
        const fileId = await uploadPdf(f, (sent) => setProgress(Math.round(((done + sent) / total) * 100)));
        done += f.size;
        uploaded.push({ fileId, name: f.name });
      }
      setStage("부동산 공부를 분석하고 있습니다.");
      const result = await analyze(uploaded);
      setData(result);
      setStatus({ text: `${result.properties.length}개 물건 분석 완료` });
    } catch (e) {
      setStatus({ text: (e as Error).message || "분석에 실패했습니다. 다시 요청해 주세요.", error: true });
    } finally {
      setBusy(false);
      setStage("");
    }
  };

  const exportPdf = () => window.print();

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

      <div className="toolbar">
        <div className="tool-main">
          <button className="btn-attach" onClick={() => input.current?.click()} disabled={busy}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" />
            </svg>
            PDF 파일 첨부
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
          <ul className="chips" aria-label="첨부 파일">
            {files.length === 0 && <li className="chips-empty">등기사항전부증명서 · 토지대장 · 건축물대장 · 토지이용계획확인서</li>}
            {files.map((f, i) => (
              <li key={`${f.name}-${f.size}-${f.lastModified}`} className="chip" title={f.name}>
                <span className="chip-name">{f.name}</span>
                <small>{mb(f.size)}</small>
                <button type="button" onClick={() => remove(i)} disabled={busy} aria-label={`${f.name} 삭제`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button className="btn-primary" onClick={run} disabled={busy || !files.length}>
            {busy ? "분석 중…" : "분석 요청"}
          </button>
        </div>
        <div className="tool-side">
          <button className="btn-pdf" onClick={exportPdf} disabled={!data}>
            <svg width="16" height="18" viewBox="0 0 18 20" aria-hidden="true">
              <path d="M3 1h8l5 5v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z" fill="#fff" stroke="#c0392b" strokeWidth="1.4" />
              <rect x="0.5" y="10" width="12" height="6" rx="1" fill="#e03131" />
              <text x="6.5" y="14.8" fontSize="4.6" fontWeight="700" fill="#fff" textAnchor="middle">
                PDF
              </text>
            </svg>
            PDF 내보내기
          </button>
        </div>
      </div>

      <main className="body">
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

        {busy && (
          <div className="loading" role="status" aria-live="polite">
            <p>{stage}</p>
            <div className="loading-track" role="progressbar" aria-label="PDF 분석 중">
              <span />
            </div>
            {stage.startsWith("PDF 업로드") && <small>{progress}%</small>}
            {!stage.startsWith("PDF 업로드") && <small>문서 분량에 따라 1~3분 걸릴 수 있습니다.</small>}
          </div>
        )}

        {!busy && !data && (
          <button type="button" className={`dropzone ${dragging ? "dragging" : ""}`} onClick={() => input.current?.click()}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2.5h8.5l4 4v15H6z" />
              <path d="M14.5 2.5v4h4" />
              <path d="M12.25 17.5v-7M9.25 13.5l3-3 3 3" strokeLinecap="round" />
            </svg>
            <strong>공부 PDF를 끌어다 놓거나 클릭해 첨부하세요</strong>
            <span>등기사항전부증명서(토지·건물·집합건물), 토지대장, 건축물대장, 토지이용계획확인서</span>
            <span className="limit">최대 {MAX_FILES}개 · 총 20MB</span>
          </button>
        )}

        {!busy && data && <Results data={data} />}

        <footer className="source">
          <div className="source-title">분석 기준</div>
          <ul>
            <li>등기사항: 말소되지 않은 최신 유효사항만 표시, 접수일 순 정렬</li>
            <li>등기-대장 일치: 소재지번·지목·면적·구조·용도·소유자 등을 원문 표기 그대로 비교</li>
            <li>
              <span className="ocr-warning" aria-hidden="true">!</span> 표시는 판독이 불명확한 부분입니다. 지번·구조·면적은 원문 페이지와 대조하세요.
            </li>
          </ul>
        </footer>
      </main>

      {dragging && <div className="drag-overlay">여기에 PDF를 놓으세요</div>}
    </div>
  );
}

/**
 * Vercel 함수 요청 본문은 4.5MB까지라서, 4MB가 넘는 PDF는 브라우저에서 페이지 단위로 나눠
 * 서버를 거쳐 Claude Files API에 올린 뒤 파일 ID만 분석 요청에 넘깁니다.
 */
import type { AnalysisResult } from "./types";

const LIMIT = 4 * 1024 * 1024;

export interface Uploaded {
  fileId: string;
  name: string;
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* 본문 없음 */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error;
    if (res.status === 413) throw new Error("파일 조각이 너무 큽니다. PDF를 나눠 첨부해 주세요.");
    throw new Error(msg || `요청에 실패했습니다. (HTTP ${res.status})`);
  }
  return data as T;
}

async function send(name: string, data: Blob) {
  const { fileId } = await call<{ fileId: string }>(`/api/upload?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: data,
  });
  return fileId;
}

/** 4MB 이하 조각으로 페이지를 나눔 */
async function split(file: File): Promise<{ label: string; blob: Blob }[]> {
  const { PDFDocument } = await import("pdf-lib");
  const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const total = src.getPageCount();
  const parts: { label: string; blob: Blob }[] = [];
  let start = 0;
  let size = Math.max(1, Math.floor((total * LIMIT * 0.9) / file.size));
  while (start < total) {
    const end = Math.min(start + size, total);
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, Array.from({ length: end - start }, (_, i) => start + i));
    pages.forEach((p) => doc.addPage(p));
    const bytes = await doc.save();
    if (bytes.length > LIMIT && end - start > 1) {
      size = Math.max(1, Math.floor((end - start) / 2));
      continue;
    }
    if (bytes.length > LIMIT) throw new Error(`${file.name} ${start + 1}쪽이 4MB를 넘어 올릴 수 없습니다.`);
    parts.push({ label: `p.${start + 1}–${end}`, blob: new Blob([bytes as BlobPart], { type: "application/pdf" }) });
    start = end;
  }
  return parts;
}

export async function uploadPdf(file: File, onProgress?: (sent: number) => void): Promise<Uploaded[]> {
  if (file.size <= LIMIT) {
    const fileId = await send(file.name, file);
    onProgress?.(file.size);
    return [{ fileId, name: file.name }];
  }
  let parts;
  try {
    parts = await split(file);
  } catch (e) {
    throw new Error((e as Error).message?.includes("쪽이") ? (e as Error).message : `${file.name}을(를) 나누지 못했습니다. 4MB 이하로 나눠 첨부해 주세요.`);
  }
  const out: Uploaded[] = [];
  let sent = 0;
  for (const part of parts) {
    const name = `${file.name.replace(/\.pdf$/i, "")} (${part.label}).pdf`;
    out.push({ fileId: await send(name, part.blob), name });
    sent += part.blob.size;
    onProgress?.(Math.min(file.size, (sent / parts.reduce((s, p) => s + p.blob.size, 0)) * file.size));
  }
  return out;
}

export function analyze(files: Uploaded[]) {
  return call<AnalysisResult>("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ files }),
  });
}

/** 남은 시간 추정용 쪽수 (읽지 못하면 용량으로 추정) */
export async function countPages(file: File) {
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return Math.max(1, Math.round(file.size / 150_000));
  }
}

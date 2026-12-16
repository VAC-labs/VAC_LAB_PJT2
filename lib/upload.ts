/**
 * Vercel 함수 요청 본문은 4.5MB까지라서, PDF를 4MB 조각으로 나눠 서버를 거쳐
 * OpenAI 업로드(Uploads API)에 올린 뒤 파일 ID만 분석 요청에 넘깁니다.
 */
import type { AnalysisResult } from "./types";

const CHUNK = 4 * 1024 * 1024;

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
    throw new Error(msg || `요청에 실패했습니다. (HTTP ${res.status})`);
  }
  return data as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export async function uploadPdf(file: File, onProgress?: (sent: number) => void): Promise<string> {
  const { uploadId } = await call<{ uploadId: string }>("/api/upload/start", json({ filename: file.name, bytes: file.size }));
  const partIds: string[] = [];
  for (let offset = 0; offset < file.size; offset += CHUNK) {
    const chunk = file.slice(offset, Math.min(offset + CHUNK, file.size));
    const { partId } = await call<{ partId: string }>(`/api/upload/part?uploadId=${encodeURIComponent(uploadId)}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: chunk,
    });
    partIds.push(partId);
    onProgress?.(offset + chunk.size);
  }
  const { fileId } = await call<{ fileId: string }>("/api/upload/complete", json({ uploadId, partIds }));
  return fileId;
}

export function analyze(files: { fileId: string; name: string }[]) {
  return call<AnalysisResult>("/api/analyze", json({ files }));
}

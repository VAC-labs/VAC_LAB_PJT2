import { RESULT_SCHEMA } from "./schema";
import { SYSTEM_PROMPT, userPrompt } from "./prompt";
import type { AnalysisResult, Property } from "@/lib/types";

const BASE = "https://api.anthropic.com/v1";
const VERSION = "2023-06-01";

export const hasKey = () => !!process.env.ANTHROPIC_API_KEY;

export class ApiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

async function anthropic<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY || "",
      "anthropic-version": VERSION,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* 텍스트 응답 */
  }
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } } | null)?.error?.message || text.slice(0, 300);
    console.error("Anthropic", path, res.status, msg);
    if (res.status === 401) throw new ApiError("Claude API 키가 올바르지 않습니다. 환경변수 ANTHROPIC_API_KEY를 확인하세요.", 500);
    if (res.status === 429) throw new ApiError("Claude API 사용 한도를 초과했습니다. 잠시 후 다시 시도하세요.", 429);
    if (res.status === 529) throw new ApiError("Claude API가 일시적으로 혼잡합니다. 잠시 후 다시 시도하세요.", 503);
    throw new ApiError(`Claude API 요청 실패: ${msg}`, 502);
  }
  return body as T;
}

/* ── 업로드 (Files API) ── */
export async function uploadFile(name: string, data: Blob) {
  const form = new FormData();
  form.append("file", new Blob([data], { type: "application/pdf" }), name);
  const file = await anthropic<{ id: string }>("/files", { method: "POST", body: form });
  return file.id;
}

export async function deleteFile(fileId: string) {
  try {
    await anthropic(`/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
  } catch {
    /* 정리 실패는 무시 */
  }
}

/* ── 분석 (Messages API + JSON 구조화 출력) ── */
interface MessageResponse {
  stop_reason?: string;
  content?: { type: string; text?: string }[];
}

/** 구조화 출력이 거절되면 프롬프트로 JSON을 받아 파싱 */
function extractJson(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  return JSON.parse(body.slice(start, end + 1));
}

export async function analyzeFiles(files: { fileId: string; name: string }[]): Promise<AnalysisResult> {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const content = [
    ...files.map((f) => ({ type: "document", title: f.name, source: { type: "file", file_id: f.fileId } })),
    { type: "text", text: userPrompt(files.map((f) => f.name)) },
  ];

  const request = (structured: boolean) =>
    anthropic<MessageResponse>("/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "anthropic-version": "2026-10-21" },
      body: JSON.stringify({
        model,
        max_tokens: 32000,
        system: structured
          ? SYSTEM_PROMPT
          : `${SYSTEM_PROMPT}\n\n[출력]\n아래 JSON Schema에 맞는 JSON 객체 하나만 출력합니다. 설명 문장이나 코드블록 없이 JSON만.\n${JSON.stringify(RESULT_SCHEMA)}`,
        messages: [{ role: "user", content }],
        ...(structured ? { output_config: { format: { type: "json_schema", schema: RESULT_SCHEMA } } } : {}),
      }),
    });

  let res: MessageResponse;
  let structured = true;
  try {
    res = await request(true);
  } catch (e) {
    // 모델이 구조화 출력을 지원하지 않거나 스키마를 거절하면 일반 응답으로 한 번 더
    if (!(e instanceof ApiError) || e.status !== 502 || !/output_config|schema|format/i.test(e.message)) throw e;
    structured = false;
    res = await request(false);
  }

  if (res.stop_reason === "max_tokens")
    throw new ApiError("문서 분량이 많아 결과가 잘렸습니다. 파일을 나눠 분석해 주세요.", 502);
  if (res.stop_reason === "refusal") throw new ApiError("모델이 분석을 거절했습니다. 문서를 확인해 주세요.", 502);
  const text = (res.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("");
  if (!text) throw new ApiError("분석 결과가 비어 있습니다. 다시 요청해 주세요.", 502);
  try {
    return normalize(structured ? JSON.parse(text) : extractJson(text));
  } catch {
    throw new ApiError("분석 결과를 해석하지 못했습니다. 다시 요청해 주세요.", 502);
  }
}

/** 빈 필드 보정, 비교표 열 제목은 물건 종류로 고정 */
export function normalize(data: AnalysisResult): AnalysisResult {
  const arr = <T,>(x: T[] | undefined) => (Array.isArray(x) ? x : []);
  const properties: Property[] = arr(data.properties).map((p) => ({
    kind: p.kind,
    identity: p.identity || "",
    heading: arr(p.heading),
    ownership: arr(p.ownership),
    rights: arr(p.rights),
    comparison: arr(p.comparison),
    special: arr(p.special),
    landUse: arr(p.landUse).map((l) => ({ ...l, legalSources: arr(l.legalSources) })),
    pair: p.kind === "토지" ? ["등기사항", "토지대장"] : ["등기사항", "건축물대장"],
  }));
  return { properties, notes: arr(data.notes) };
}

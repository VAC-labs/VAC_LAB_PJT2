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

/* ── 분석 (Messages API + 도구 강제 호출로 JSON 형식 고정) ── */
interface MessageResponse {
  stop_reason?: string;
  content?: { type: string; name?: string; input?: unknown; text?: string }[];
}

const TOOL = "report_rights_analysis";

export async function analyzeFiles(files: { fileId: string; name: string }[]): Promise<AnalysisResult> {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

  const res = await anthropic<MessageResponse>("/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: 32000,
      system: SYSTEM_PROMPT,
      tools: [
        {
          name: TOOL,
          description: "첨부 공부를 분석한 결과를 정해진 형식으로 보고합니다.",
          input_schema: RESULT_SCHEMA,
        },
      ],
      tool_choice: { type: "tool", name: TOOL },
      messages: [
        {
          role: "user",
          content: [
            ...files.map((f) => ({ type: "document", title: f.name, source: { type: "file", file_id: f.fileId } })),
            { type: "text", text: userPrompt(files.map((f) => f.name)) },
          ],
        },
      ],
    }),
  });

  if (res.stop_reason === "max_tokens")
    throw new ApiError("문서 분량이 많아 결과가 잘렸습니다. 파일을 나눠 분석해 주세요.", 502);
  const call = (res.content || []).find((c) => c.type === "tool_use" && c.name === TOOL);
  if (!call?.input) throw new ApiError("분석 결과가 비어 있습니다. 다시 요청해 주세요.", 502);
  return normalize(call.input as AnalysisResult);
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

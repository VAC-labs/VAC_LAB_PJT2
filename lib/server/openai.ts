import { RESULT_SCHEMA } from "./schema";
import { SYSTEM_PROMPT, userPrompt } from "./prompt";
import type { AnalysisResult, Property } from "@/lib/types";

const BASE = "https://api.openai.com/v1";

export const hasKey = () => !!process.env.OPENAI_API_KEY;

export class ApiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

async function openai<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...(init.headers || {}) },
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
    console.error("OpenAI", path, res.status, msg);
    if (res.status === 401) throw new ApiError("OpenAI API 키가 올바르지 않습니다. 환경변수 OPENAI_API_KEY를 확인하세요.", 500);
    if (res.status === 429) throw new ApiError("OpenAI 사용 한도를 초과했습니다. 잠시 후 다시 시도하세요.", 429);
    throw new ApiError(`OpenAI 요청 실패: ${msg}`, 502);
  }
  return body as T;
}

const jsonInit = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/* ── 업로드 (Uploads API: 4MB 조각 → 하나의 파일) ── */
export async function startUpload(filename: string, bytes: number) {
  const up = await openai<{ id: string }>(
    "/uploads",
    jsonInit({ filename, bytes, purpose: "user_data", mime_type: "application/pdf" })
  );
  return up.id;
}

export async function addPart(uploadId: string, chunk: Blob) {
  const form = new FormData();
  form.append("data", chunk, "part");
  const part = await openai<{ id: string }>(`/uploads/${encodeURIComponent(uploadId)}/parts`, { method: "POST", body: form });
  return part.id;
}

export async function completeUpload(uploadId: string, partIds: string[]) {
  const up = await openai<{ file?: { id: string } }>(
    `/uploads/${encodeURIComponent(uploadId)}/complete`,
    jsonInit({ part_ids: partIds })
  );
  if (!up.file?.id) throw new ApiError("파일 업로드를 완료하지 못했습니다.", 502);
  return up.file.id;
}

export async function deleteFile(fileId: string) {
  try {
    await openai(`/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
  } catch {
    /* 정리 실패는 무시 */
  }
}

/* ── 분석 (Responses API + Structured Outputs) ── */
interface ResponsesOutput {
  status?: string;
  incomplete_details?: { reason?: string };
  output?: { type: string; content?: { type: string; text?: string; refusal?: string }[] }[];
}

export async function analyzeFiles(files: { fileId: string; name: string }[]): Promise<AnalysisResult> {
  const model = process.env.OPENAI_MODEL || "gpt-5";
  const reasoningModel = /^(gpt-5|o\d)/.test(model) && !/chat/.test(model);
  const effort = process.env.OPENAI_REASONING_EFFORT || "low";

  const res = await openai<ResponsesOutput>(
    "/responses",
    jsonInit({
      model,
      instructions: SYSTEM_PROMPT,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: userPrompt(files.map((f) => f.name)) },
            ...files.map((f) => ({ type: "input_file", file_id: f.fileId })),
          ],
        },
      ],
      text: { format: { type: "json_schema", name: "rights_analysis", strict: true, schema: RESULT_SCHEMA } },
      ...(reasoningModel ? { reasoning: { effort } } : { temperature: 0 }),
      max_output_tokens: 32000,
      store: false,
    })
  );

  if (res.status === "incomplete") {
    throw new ApiError(
      res.incomplete_details?.reason === "max_output_tokens"
        ? "문서 분량이 많아 결과가 잘렸습니다. 파일을 나눠 분석해 주세요."
        : "분석이 중간에 멈췄습니다. 다시 요청해 주세요.",
      502
    );
  }
  const content = (res.output || []).flatMap((o) => (o.type === "message" ? o.content || [] : []));
  const refusal = content.find((c) => c.type === "refusal");
  if (refusal) throw new ApiError("모델이 분석을 거절했습니다: " + (refusal.refusal || ""), 502);
  const text = content.find((c) => c.type === "output_text")?.text;
  if (!text) throw new ApiError("분석 결과가 비어 있습니다.", 502);

  let parsed: AnalysisResult;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError("분석 결과를 해석하지 못했습니다. 다시 요청해 주세요.", 502);
  }
  return normalize(parsed);
}

/** 비교표 열 제목은 물건 종류로 고정 */
export function normalize(data: AnalysisResult): AnalysisResult {
  const properties: Property[] = (data.properties || []).map((p) => ({
    ...p,
    pair: p.kind === "토지" ? ["등기사항", "토지대장"] : ["등기사항", "건축물대장"],
  }));
  return { properties, notes: data.notes || [] };
}

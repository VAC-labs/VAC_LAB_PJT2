import { NextResponse } from "next/server";
import { ApiError, analyzeFiles, deleteFile, hasKey } from "@/lib/server/openai";
import { MOCK_RESULT } from "@/lib/server/mock";

export const runtime = "nodejs";
/** 여러 PDF 분석은 1~3분 걸릴 수 있음 (Vercel 최대 300초) */
export const maxDuration = 300;

export async function POST(req: Request) {
  let files: { fileId: string; name: string }[] = [];
  try {
    const body = (await req.json()) as { files?: { fileId?: string; name?: string }[] };
    files = (body.files || [])
      .filter((f) => typeof f.fileId === "string" && /^[\w-]+$/.test(f.fileId))
      .slice(0, 10)
      .map((f) => ({ fileId: f.fileId!, name: String(f.name || "문서.pdf").slice(0, 200) }));
    if (!files.length) return NextResponse.json({ error: "분석할 PDF가 없습니다." }, { status: 400 });

    if (!hasKey()) {
      await new Promise((r) => setTimeout(r, 1200));
      return NextResponse.json(MOCK_RESULT);
    }
    return NextResponse.json(await analyzeFiles(files));
  } catch (e) {
    console.error(e);
    const err = e instanceof ApiError ? e : new ApiError("분석에 실패했습니다. 다시 요청해 주세요.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  } finally {
    // 업로드한 원본은 분석 후 바로 삭제
    if (hasKey()) await Promise.all(files.map((f) => deleteFile(f.fileId)));
  }
}

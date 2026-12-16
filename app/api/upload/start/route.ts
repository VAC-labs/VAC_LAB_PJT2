import { NextResponse } from "next/server";
import { ApiError, hasKey, startUpload } from "@/lib/server/openai";

export const runtime = "nodejs";

const MAX_BYTES = 20 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const { filename, bytes } = (await req.json()) as { filename?: string; bytes?: number };
    if (!filename || !/\.pdf$/i.test(filename) || !bytes || bytes > MAX_BYTES)
      return NextResponse.json({ error: "PDF 파일(최대 20MB)만 올릴 수 있습니다." }, { status: 400 });
    if (!hasKey()) return NextResponse.json({ uploadId: `demo_${Date.now()}` });
    return NextResponse.json({ uploadId: await startUpload(filename.slice(0, 200), bytes) });
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError("업로드를 시작하지 못했습니다.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}

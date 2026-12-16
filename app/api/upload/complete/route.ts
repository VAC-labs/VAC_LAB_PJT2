import { NextResponse } from "next/server";
import { ApiError, completeUpload, hasKey } from "@/lib/server/openai";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { uploadId, partIds } = (await req.json()) as { uploadId?: string; partIds?: string[] };
    if (!uploadId || !Array.isArray(partIds) || !partIds.length)
      return NextResponse.json({ error: "업로드 정보가 올바르지 않습니다." }, { status: 400 });
    if (!hasKey()) return NextResponse.json({ fileId: `demo_file_${uploadId}` });
    return NextResponse.json({ fileId: await completeUpload(uploadId, partIds) });
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError("업로드를 완료하지 못했습니다.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}

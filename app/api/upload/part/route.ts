import { NextResponse } from "next/server";
import { ApiError, addPart, hasKey } from "@/lib/server/openai";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const uploadId = new URL(req.url).searchParams.get("uploadId");
    if (!uploadId) return NextResponse.json({ error: "uploadId가 없습니다." }, { status: 400 });
    const chunk = await req.blob();
    if (!chunk.size || chunk.size > 4.4 * 1024 * 1024)
      return NextResponse.json({ error: "조각 크기가 올바르지 않습니다." }, { status: 400 });
    if (!hasKey()) return NextResponse.json({ partId: `demo_part_${chunk.size}` });
    return NextResponse.json({ partId: await addPart(uploadId, chunk) });
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError("파일 조각을 올리지 못했습니다.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}

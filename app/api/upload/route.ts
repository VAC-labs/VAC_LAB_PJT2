import { NextResponse } from "next/server";
import { ApiError, hasKey, uploadFile } from "@/lib/server/claude";

export const runtime = "nodejs";

/** PDF 한 개(또는 4MB 이하로 나눈 조각)를 Claude Files API에 올림 */
export async function POST(req: Request) {
  try {
    const name = (new URL(req.url).searchParams.get("name") || "문서.pdf").slice(0, 200);
    const data = await req.blob();
    if (!data.size || data.size > 4.4 * 1024 * 1024)
      return NextResponse.json({ error: "조각 크기가 올바르지 않습니다." }, { status: 400 });
    const head = new Uint8Array(await data.slice(0, 1024).arrayBuffer());
    if (!new TextDecoder().decode(head).includes("%PDF"))
      return NextResponse.json({ error: "PDF 파일만 올릴 수 있습니다." }, { status: 400 });
    if (!hasKey()) return NextResponse.json({ fileId: `demo_${Date.now()}` });
    return NextResponse.json({ fileId: await uploadFile(name, data) });
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError("파일을 올리지 못했습니다.");
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
}

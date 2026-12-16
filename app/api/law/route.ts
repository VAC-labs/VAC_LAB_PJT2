import { NextResponse } from "next/server";
import { parse } from "node-html-parser";

export const runtime = "nodejs";

const BASE = "https://www.law.go.kr";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** 조문 한 개만 국가법령정보센터에서 가져와 문단 목록으로 돌려줌
 *  GET /api/law?name=국토의계획및이용에관한법률&jo=77  (jo: "77", "77의2") */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const name = (q.get("name") || "").replace(/\s+/g, "").slice(0, 100);
  const jo = (q.get("jo") || "").replace(/\s+/g, "").replace(/^제|조$/g, "");
  if (!name || !/^\d+(의\d+)?$/.test(jo)) return NextResponse.json({ error: "법령명과 조문 번호가 필요합니다." }, { status: 400 });

  try {
    // 1) 법령 페이지에서 법령 일련번호·시행일
    const lawUrl = `${BASE}/${encodeURIComponent("법령")}/${encodeURIComponent(name)}`;
    const page = await fetch(lawUrl, { headers: { "user-agent": UA }, cache: "no-store" });
    const html = await page.text();
    const cookie = (page.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    const lsiSeq = html.match(/id="frm_lsiSeq"[^>]*value="(\d+)"/)?.[1];
    const efYd = html.match(/id="frm_efYd"[^>]*value="(\d*)"/)?.[1] || "";
    if (!lsiSeq) return NextResponse.json({ error: "법령을 찾지 못했습니다." }, { status: 404 });

    // 2) 본문
    const body = new URLSearchParams({ lsiSeq, efYd, chrClsCd: "010202", ancYnChk: "0", nwJoYnInfo: "Y", efGubun: "Y" });
    const res = await fetch(`${BASE}/LSW/lsInfoR.do`, {
      method: "POST",
      headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded; charset=UTF-8", referer: lawUrl, ...(cookie ? { cookie } : {}) },
      body,
      cache: "no-store",
    });
    const root = parse(await res.text());
    const [num, sub] = jo.split("의");
    const head = new RegExp(`^제${num}조${sub ? `의${sub}` : ""}\\(`);
    const group = root.querySelectorAll("div.pgroup").find((g) => g.querySelectorAll("p").some((p) => head.test(p.text.trim())));
    if (!group) return NextResponse.json({ error: "조문을 찾지 못했습니다." }, { status: 404 });

    const clean = (s: string) => s.replace(/\s+/g, " ").replace(/&nbsp;/g, " ").trim();
    const paragraphs = group
      .querySelectorAll("p")
      .map((p) => ({ level: /de4/.test(p.classNames) ? 3 : /de3/.test(p.classNames) ? 2 : /de2/.test(p.classNames) ? 1 : 0, text: clean(p.text) }))
      .filter((p) => p.text);
    const lawTitle = clean(root.querySelector("#conTop h2, h2")?.text || name).replace(/\(\s*약칭:[^)]*\)/, "").trim();

    return NextResponse.json(
      { law: lawTitle, efYd, paragraphs, url: `${BASE}/법령/${encodeURIComponent(name)}/제${jo}조` },
      { headers: { "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800" } }
    );
  } catch (e) {
    console.error("law", e);
    const err = e as Error & { cause?: { code?: string; message?: string } };
    return NextResponse.json(
      { error: "국가법령정보센터에 연결하지 못했습니다.", detail: `${err.message} ${err.cause?.code || ""} ${err.cause?.message || ""}`.trim() },
      { status: 502 }
    );
  }
}

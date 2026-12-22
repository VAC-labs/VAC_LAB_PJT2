import type { Metadata } from "next";
import "./globals.css";
import Script from "next/script";

export const metadata: Metadata = {
  title: "부동산 권리분석 | 밸류맵감정평가법인",
  description: "등기사항전부증명서·대장·토지이용계획확인서 PDF로 등기사항, 등기-대장 일치 여부, 토지이용계획을 분석",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        {children}
        {/* 공용 김비서 (수정 요청 → 회사메일) — 가치형성요인 비교 사이트에서 불러옴 */}
        <Script src="https://vac-lab-pjt-1.vercel.app/assistant.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}

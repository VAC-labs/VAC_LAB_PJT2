# 부동산 권리분석 (VAC_LAB_PJT2)

등기사항전부증명서·토지대장·건축물대장·토지이용계획확인서 PDF를 올리면
등기사항(표제부·갑구·을구), 등기-대장 일치 여부, 토지이용계획, 확인 필요사항을 정리하는 Next.js 웹앱입니다.
화면 스타일·상단 바·메뉴 드로워는 [가치형성요인 비교](https://vac-lab-pjt-1.vercel.app)와 같습니다.

## 처리 흐름

1. 브라우저가 PDF를 `/api/upload`로 보냄 → 서버가 Claude Files API에 올림.
   4MB가 넘는 PDF는 브라우저에서 페이지 단위로 나눠 보냄(Vercel 함수 요청 본문 4.5MB 제한 때문)
2. `/api/analyze`가 파일 ID로 Claude Messages API를 호출. 결과 형식은 구조화 출력(`output_config.format` JSON Schema)으로 고정
3. 분석이 끝나면 Claude에 올린 원본 파일은 바로 삭제
4. 화면에서 등기·대장 값을 다시 비교해 일치 / 불일치 / 표기 차이 / 확인 필요로 판정 (`lib/analysis.ts`)

판독이 불명확한 값에는 모델이 `※검토※`를 붙이고, 화면에서 ! 아이콘으로 표시됩니다.

## 환경변수 (Vercel → Settings → Environment Variables)

| 이름 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 (console.anthropic.com). 비워 두면 데모 데이터로 화면만 확인 |
| `ANTHROPIC_MODEL` | 선택. 기본 `claude-sonnet-5-5` (더 정밀하게: `claude-opus-5-5`) |

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # 키 입력
npm run dev
```

## 공통 메뉴

로고를 누르면 열리는 메뉴는 `https://vac-lab-pjt-1.vercel.app/menu.json`을 불러옵니다.
이 사이트가 "현재"로 표시되려면 VAC-labs/VAC_LAB_PJT1 저장소 `public/menu.json`의 "권리분석" `href`에 이 사이트 주소를 넣으세요.

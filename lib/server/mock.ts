import type { AnalysisResult } from "@/lib/types";

/** ANTHROPIC_API_KEY 가 없을 때 화면 확인용 데모 결과 */
export const MOCK_RESULT: AnalysisResult = {
  demo: true,
  properties: [
    {
      kind: "토지",
      identity: "서울특별시 서초구 방배동 908-28",
      pair: ["등기사항", "토지대장"],
      heading: [
        { date: "1998-03-14", text: "지목: 대\n면적: 231.4㎡", source: "등기사항전부증명서(토지) p.1 표제부 표시번호 2" },
      ],
      ownership: [
        { date: "2019-05-02", text: "소유권이전\n원인: 2019-04-10 매매\n소유자: 김○○ (지분 1/2)\n거래가액: 금 1,850,000,000원", source: "등기사항전부증명서(토지) p.1 갑구 순위 4" },
        { date: "2019-05-02", text: "소유권이전\n원인: 2019-04-10 매매\n소유자: 이○○ (지분 1/2)", source: "등기사항전부증명서(토지) p.1 갑구 순위 4" },
        { date: "2024-08-21", text: "가압류\n청구금액: 금 120,000,000원\n채권자: 주식회사 ○○캐피탈", source: "등기사항전부증명서(토지) p.2 갑구 순위 6" },
      ],
      rights: [
        { date: "2019-05-02", text: "근저당권설정\n채권최고액: 금 1,200,000,000원\n채무자: 김○○\n근저당권자: 주식회사 ○○은행", source: "등기사항전부증명서(토지) p.2 을구 순위 3" },
      ],
      comparison: [
        { item: "소재지번", registry: "방배동 908-28", landLedger: "방배동 908-28", buildingLedger: "", result: "一致", detail: "", literal: true, source: "토지대장 p.1" },
        { item: "지목", registry: "대", landLedger: "대(垈)", buildingLedger: "", result: "一致", detail: "", literal: false, source: "토지대장 p.1" },
        { item: "면적", registry: "231.4㎡", landLedger: "231.5㎡", buildingLedger: "", result: "不一致", detail: "2003년 지적재조사로 면적 정정 이력", literal: false, source: "토지대장 p.1 토지표시 연혁" },
        { item: "소유자", registry: "공유자 지분 2분의 1 김○○ 650101-******* 서울특별시 서초구 방배로 1\n지분 2분의 1 이○○ 680202-******* 서울특별시 서초구 방배로 1", landLedger: "김○○ 외 1인", buildingLedger: "", registryKey: "김○○, 이○○", ledgerKey: "김○○, 이○○", result: "一致", detail: "", literal: true, source: "토지대장 p.2" },
        { item: "소유지분", registry: "각 1/2", landLedger: "각 2분의 1", buildingLedger: "", result: "一致", detail: "표기 방식만 다름", literal: false, source: "토지대장 p.2" },
      ],
      special: [{ date: "2003-11-05", text: "면적 정정 (231.4㎡ → 231.5㎡)\n지적재조사", source: "토지대장 p.1" }],
      landUse: [
        { category: "용도지역", name: "제2종일반주거지역", law: "국토의 계획 및 이용에 관한 법률", restrictions: "건폐율 60% 이하\n용적률 200% 이하 (서울시 도시계획 조례)\n4층 이하 공동주택 등 일부 제한", legalSources: [{ title: "국토의 계획 및 이용에 관한 법률 제77조(용도지역의 건폐율)", url: "https://www.law.go.kr/법령/국토의계획및이용에관한법률/제77조" }, { title: "국토의 계획 및 이용에 관한 법률 제78조(용도지역에서의 용적률)", url: "https://www.law.go.kr/법령/국토의계획및이용에관한법률/제78조" }] },
        { category: "용도지구", name: "최고고도지구", law: "국토의 계획 및 이용에 관한 법률", restrictions: "건축물 높이 최고한도 제한 (도시관리계획으로 정함)", legalSources: [] },
        { category: "다른 법령", name: "가축사육제한구역", law: "가축분뇨의 관리 및 이용에 관한 법률", restrictions: "전부 제한구역", legalSources: [{ title: "가축분뇨법", url: "https://www.law.go.kr/법령/가축분뇨의관리및이용에관한법률" }] },
        { category: "기타 법령", name: "상대보호구역", law: "교육환경 보호에 관한 법률", restrictions: "학교 경계로부터 200m 이내\n유해시설 설치 제한", legalSources: [] },
      ],
    },
    {
      kind: "구분건물",
      identity: "서울특별시 송파구 신천동 7-18 파크리오 101동 1203호",
      pair: ["등기사항", "건축물대장"],
      heading: [
        { date: "2008-08-29", text: "1동 건물: 철근콘크리트구조 (철근)콘크리트지붕 35층 아파트\n전유부분: 12층 1203호 철근콘크리트구조 84.97㎡\n대지권: 소유권대지권 37.581※검토※/339,500", source: "등기사항전부증명서(집합건물) p.1 표제부" },
      ],
      ownership: [
        { date: "2015-02-11", text: "소유권이전\n원인: 2015-01-05 매매\n소유자: 박○○", source: "등기사항전부증명서(집합건물) p.2 갑구 순위 3" },
      ],
      rights: [],
      comparison: [
        { item: "소재지번", registry: "신천동 7-18", landLedger: "", buildingLedger: "서울특별시 송파구 신천동 7-18", result: "一致", detail: "", literal: true, source: "" },
        { item: "동호", registry: "101동 1203호", landLedger: "", buildingLedger: "101동 1203호", result: "一致", detail: "", literal: true, source: "건축물대장 전유부 p.1" },
        { item: "전유면적", registry: "84.97㎡", landLedger: "", buildingLedger: "84.97㎡", result: "一致", detail: "", literal: false, source: "건축물대장 전유부 p.1" },
        { item: "용도", registry: "아파트", landLedger: "", buildingLedger: "공동주택(아파트)", result: "一致", detail: "대장은 대분류 함께 표기", literal: false, source: "건축물대장 전유부 p.1" },
        { item: "대지권 비율", registry: "37.581※검토※/339,500", landLedger: "", buildingLedger: "미첨부", result: "판단불가", detail: "대지권등록부 미첨부", literal: false, source: "" },
      ],
      special: [
        { date: "2016-12-27", text: "위반건축물 표기 (주택과-46393호, 발코니 무단 확장 6.2㎡)", source: "" },
        { date: "2018-11-27", text: "위반건축물 표기 해제 (주택과-50469호, 주택과-46393(2016.12.27)호건 관련 시정완료)", source: "" },
        { date: "2020-08-24", text: "위반건축물 표기 (주택과-41323호, 조립식패널조 35㎡)", source: "" },
      ],
      landUse: [],
    },
  ],
  notes: [
    "집합건물 대지권 비율 — 분자 일부 흐림",
  ],
};

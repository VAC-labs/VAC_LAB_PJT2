/** 분석 결과 JSON Schema (Claude 구조화 출력 output_config.format) — lib/types.ts 와 같은 모양 */
const str = { type: "string" };

const entry = {
  type: "object",
  additionalProperties: false,
  required: ["date", "text", "source"],
  properties: {
    date: { type: "string", description: "YYYY-MM-DD. 접수일(표제부는 등기일/접수일, 대장은 변동일). 모르면 빈 문자열" },
    text: { type: "string", description: "핵심 내용. 항목마다 줄바꿈(\\n)으로 구분" },
    source: { type: "string", description: "근거: 문서명 · 페이지 · 순위번호/표시번호" },
  },
};

const comparison = {
  type: "object",
  additionalProperties: false,
  required: ["item", "registry", "landLedger", "buildingLedger", "registryKey", "ledgerKey", "result", "detail", "literal", "source"],
  properties: {
    item: str,
    registry: { type: "string", description: "등기사항전부증명서에 적힌 그대로(변형 없이). 서류가 없으면 '미첨부'" },
    landLedger: { type: "string", description: "토지대장에 적힌 그대로(변형 없이). 토지가 아니면 빈 문자열, 서류가 없으면 '미첨부'" },
    buildingLedger: { type: "string", description: "건축물대장에 적힌 그대로(변형 없이). 건물·구분건물이 아니면 빈 문자열, 서류가 없으면 '미첨부'" },
    registryKey: { type: "string", description: "판정용으로 정리한 등기 값 (지번 주소·지목 명칭·이름·㎡ 숫자). 해당 없으면 빈 문자열" },
    ledgerKey: { type: "string", description: "판정용으로 정리한 대장 값. 해당 없으면 빈 문자열" },
    result: { type: "string", enum: ["一致", "不一致", "판단불가"] },
    detail: { type: "string", description: "판정 근거를 짧게" },
    literal: { type: "boolean", description: "지번·성명처럼 원문 표기만 비교하는 항목이면 true" },
    source: { type: "string", description: "근거 문서·페이지" },
  },
};

const landUse = {
  type: "object",
  additionalProperties: false,
  required: ["category", "name", "law", "restrictions", "legalSources"],
  properties: {
    category: { type: "string", enum: ["용도지역", "용도지구", "용도구역", "다른 법령", "기타 법령"] },
    name: { type: "string", description: "지역·지구등 명칭 (예: 제2종일반주거지역)" },
    law: { type: "string", description: "근거 법령명 (예: 국토의 계획 및 이용에 관한 법률)" },
    restrictions: { type: "string", description: "주요 행위제한(건폐율·용적률·건축 제한 등). 줄바꿈으로 구분" },
    legalSources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "url"],
        properties: {
          title: { type: "string", description: "법령명 제N조(조문제목)" },
          url: { type: "string", description: "https://www.law.go.kr/법령/{법령명}/제N조 형식만" },
        },
      },
    },
  },
};

const entries = { type: "array", items: entry };

export const RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["properties", "notes"],
  properties: {
    properties: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "identity", "heading", "ownership", "rights", "comparison", "special", "landUse"],
        properties: {
          kind: { type: "string", enum: ["토지", "건물", "구분건물"] },
          identity: { type: "string", description: "소재지번 전체(시도부터). 구분건물은 건물명·동·호 포함" },
          heading: { ...entries, description: "등기 표제부 중 현재 유효한 표시" },
          ownership: { ...entries, description: "갑구(소유권) 중 말소되지 않은 사항" },
          rights: { ...entries, description: "을구(소유권 외 권리) 중 말소되지 않은 사항" },
          comparison: { type: "array", items: comparison },
          special: { ...entries, description: "대장 내 특이사항(위반건축물, 변동사항 등)" },
          landUse: { type: "array", items: landUse },
        },
      },
    },
    notes: { type: "array", items: str, description: "확인 필요사항" },
  },
};

export type PropertyKind = "토지" | "건물" | "구분건물";

/** 등기 표제부·갑구·을구, 대장 특이사항의 한 줄 */
export interface Entry {
  /** YYYY-MM-DD (접수일·등기일·변동일). 모르면 "" */
  date: string;
  /** 내용. 여러 줄은 줄바꿈으로 구분 */
  text: string;
  /** 근거 (문서·페이지·순위번호) */
  source: string;
}

/** 등기-대장 비교 항목 */
export interface Comparison {
  item: string;
  registry: string;
  landLedger: string;
  buildingLedger: string;
  /** 판정용 정리 값 (화면에는 표시하지 않음) */
  registryKey?: string;
  ledgerKey?: string;
  /** 一致 | 不一致 | 판단불가 */
  result: string;
  detail: string;
  /** 표기만 비교하는 항목(지번·성명 등) */
  literal: boolean;
  source: string;
}

export interface LegalSource {
  title: string;
  url: string;
}

export interface LandUse {
  /** 용도지역 | 용도지구 | 용도구역 | 다른 법령 | 기타 법령 */
  category: string;
  name: string;
  law: string;
  restrictions: string;
  legalSources: LegalSource[];
}

export interface Property {
  kind: PropertyKind;
  /** 소재지번 (구분건물은 동·호 포함) */
  identity: string;
  /** 비교표 열 제목 [등기, 대장] */
  pair: string[];
  heading: Entry[];
  ownership: Entry[];
  rights: Entry[];
  comparison: Comparison[];
  special: Entry[];
  landUse: LandUse[];
}

export interface AnalysisResult {
  properties: Property[];
  notes: string[];
  demo?: boolean;
}

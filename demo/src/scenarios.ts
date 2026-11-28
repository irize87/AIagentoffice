import doc from "../scenarios/doc.json";
import fallback from "../scenarios/fallback.json";
import law from "../scenarios/law.json";
import sheet from "../scenarios/sheet.json";
import stats from "../scenarios/stats.json";

export type DemoScenario = {
  id: string;
  title: string;
  keywords: string[];
  delayMs: number;
  lead: string;
  text: string;
  file: { filename: string; sample: string } | null;
};

export const SCENARIOS: DemoScenario[] = [law, doc, sheet, stats];
export const FALLBACK: DemoScenario = fallback;

export const QUICK_PROMPTS: { id: string; label: string; text: string }[] = [
  { id: "law", label: "법령 찾기", text: "법령에서 개인정보 보유 기간 조항을 찾아 주세요." },
  { id: "doc", label: "공문 초안", text: "민원 안내 공문 초안을 작성해 주세요." },
  { id: "sheet", label: "표로 정리", text: "부서별 요청 건수를 엑셀 표로 정리해 주세요." },
  { id: "stats", label: "통계 보기", text: "인구 통계 예시를 보여 주세요." },
];

export function matchScenario(content: string): DemoScenario {
  const text = content.replace(/\s+/g, "");
  for (const scenario of SCENARIOS) {
    if (scenario.keywords.some((word) => text.includes(word))) return scenario;
  }
  return FALLBACK;
}

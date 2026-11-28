import { isValidElement, type ReactNode } from "react";

/** react-markdown 자식 노드에서 순수 텍스트 추출 */
export function extractNodeText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join("");
  }
  if (isValidElement(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

/**
 * Vite `base` 배포 시 정적 경로 앞에 접두사를 붙입니다.
 * `blob:`, `http(s):` 는 그대로 둡니다.
 */
export function publicAssetUrl(absPath: string): string {
  if (
    !absPath ||
    absPath.startsWith("blob:") ||
    absPath.startsWith("http://") ||
    absPath.startsWith("https://")
  ) {
    return absPath;
  }
  if (!absPath.startsWith("/")) {
    return absPath;
  }
  const base = import.meta.env.BASE_URL;
  if (!base || base === "/") {
    return absPath;
  }
  const b = base.endsWith("/") ? base.slice(0, -1) : base;
  return `${b}${absPath}`;
}

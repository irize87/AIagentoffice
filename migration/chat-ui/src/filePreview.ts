export type PreviewKind = "markdown" | "html" | "image";

const MD_EXT = new Set([".md", ".markdown", ".mdown", ".mkd"]);
const HTML_EXT = new Set([".html", ".htm"]);
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);

export function isImageFile(filename: string): boolean {
  const lower = filename.toLowerCase().trim();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return false;
  return IMAGE_EXT.has(lower.slice(dot));
}

export function getPreviewKind(filename: string): PreviewKind | null {
  const lower = filename.toLowerCase().trim();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) {
    return null;
  }
  const ext = lower.slice(dot);
  if (MD_EXT.has(ext)) {
    return "markdown";
  }
  if (HTML_EXT.has(ext)) {
    return "html";
  }
  if (IMAGE_EXT.has(ext)) {
    return "image";
  }
  return null;
}

export function isPreviewableFile(filename: string): boolean {
  return getPreviewKind(filename) != null;
}

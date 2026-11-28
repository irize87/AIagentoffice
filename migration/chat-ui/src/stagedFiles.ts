import { isImageFile } from "./filePreview";

/** Gateway `max_upload_bytes`와 동일하게 유지 */
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export type StagedLocalFile = {
  localId: string;
  file: File;
  filename: string;
  size: number;
  previewUrl: string | null;
};

export function isImageUpload(file: File): boolean {
  if (file.type.startsWith("image/")) {
    return true;
  }
  return isImageFile(file.name);
}

export function createStagedLocalFile(file: File): StagedLocalFile {
  const previewUrl = isImageUpload(file) ? URL.createObjectURL(file) : null;
  return {
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    file,
    filename: file.name,
    size: file.size,
    previewUrl,
  };
}

export function revokeStagedPreview(item: StagedLocalFile): void {
  if (item.previewUrl) {
    URL.revokeObjectURL(item.previewUrl);
  }
}

export function revokeAllStagedPreviews(items: StagedLocalFile[]): void {
  items.forEach(revokeStagedPreview);
}

export function formatStagedSize(size: number): string {
  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(size / 1024).toFixed(size >= 10240 ? 0 : 1)} KB`;
}

import type { ChatMessage } from "./api";

export type ParsedFileAttachment = {
  fileId: string;
  filename: string;
  size?: number;
};

const AI_FILE_RE =
  /📎\s*AI\s*파일:\s*(.+?)\s*(?:\n|\r\n?)\s*\/?api\/files\/([0-9a-f-]{36})/i;

/** Gateway JSON 본문 또는 레거시 텍스트에서 파일 메타 추출 */
export function resolveFileAttachment(
  message: ChatMessage
): ParsedFileAttachment | null {
  if (message.kind === "file" && message.file_id && message.filename) {
    return {
      fileId: message.file_id,
      filename: message.filename,
      size: message.size,
    };
  }

  try {
    const data = JSON.parse(message.content) as {
      kind?: string;
      file_id?: string;
      filename?: string;
      size?: number;
    };
    if (data.kind === "file" && data.file_id && data.filename) {
      return {
        fileId: data.file_id,
        filename: data.filename,
        size: data.size,
      };
    }
  } catch {
    /* plain text */
  }

  const ai = message.content.match(AI_FILE_RE);
  if (ai) {
    return { fileId: ai[2], filename: ai[1].trim() };
  }

  return null;
}

export function isFileMessage(message: ChatMessage): boolean {
  return resolveFileAttachment(message) !== null;
}

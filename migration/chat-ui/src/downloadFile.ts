/** 인증 포함 파일 다운로드 */
export async function downloadFileById(
  fileId: string,
  filename: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const token = localStorage.getItem("token");
  if (!token) {
    return { ok: false, message: "로그인이 필요합니다." };
  }
  try {
    const res = await fetch(`/api/files/${fileId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const detail = (err as { detail?: string }).detail;
      return {
        ok: false,
        message: detail || `다운로드 실패 (${res.status})`,
      };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch {
    return { ok: false, message: "다운로드 중 오류가 발생했습니다." };
  }
}

/** 미리보기/다운로드용 blob 로드 */
export async function fetchFileBlob(fileId: string): Promise<Blob> {
  const token = localStorage.getItem("token");
  if (!token) {
    throw new Error("인증 필요");
  }
  const res = await fetch(`/api/files/${fileId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("파일 로드 실패");
  }
  return res.blob();
}

/** 미리보기용 텍스트 로드 */
export async function fetchFileText(fileId: string): Promise<string> {
  const token = localStorage.getItem("token");
  if (!token) {
    throw new Error("인증 필요");
  }
  const res = await fetch(`/api/files/${fileId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("파일 로드 실패");
  }
  return res.text();
}

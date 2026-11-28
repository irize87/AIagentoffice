import { useState } from "react";
import { copyTextToClipboard } from "../../copyToClipboard";
import { saveBlob, type TempCredential } from "../adminApi";

type Props = {
  credentials: TempCredential[];
  filename?: string;
};

function csvCell(value: string): string {
  // 엑셀 수식 실행 방지(=,+,-,@ 시작) 후 따옴표 이스케이프
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** 임시 비밀번호는 이 화면에서만 볼 수 있다 — 복사·CSV 저장 후 전달 */
export function TempPasswordPanel({ credentials, filename = "temp_passwords.csv" }: Props) {
  const [copied, setCopied] = useState("");

  if (credentials.length === 0) return null;

  const downloadCsv = () => {
    const lines = [
      "user_id,user_name,temp_password",
      ...credentials.map((c) =>
        [c.user_id, c.user_name ?? "", c.temp_password].map(csvCell).join(",")
      ),
    ];
    saveBlob(
      new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
      filename
    );
  };

  return (
    <div className="admin-v2-temp-pw">
      <p className="admin-v2-temp-pw-warn">
        ⚠ 임시 비밀번호는 지금만 확인할 수 있습니다. 본인에게 안전하게 전달하세요. 첫 로그인 때
        새 비밀번호로 바꿔야 합니다.
      </p>
      <div className="admin-v2-table-wrap admin-v2-temp-pw-table">
        <table className="admin-table admin-v2-table">
          <thead>
            <tr>
              <th>아이디</th>
              <th>이름</th>
              <th>임시 비밀번호</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {credentials.map((c) => (
              <tr key={c.user_id}>
                <td>{c.user_id}</td>
                <td>{c.user_name || "-"}</td>
                <td>
                  <code className="admin-v2-temp-pw-code">{c.temp_password}</code>
                </td>
                <td>
                  <button
                    type="button"
                    className="btn-secondary admin-v2-btn-sm"
                    onClick={() =>
                      void copyTextToClipboard(c.temp_password).then((ok) =>
                        setCopied(ok ? c.user_id : "")
                      )
                    }
                  >
                    {copied === c.user_id ? "복사됨" : "복사"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {credentials.length > 1 && (
        <button type="button" className="btn-secondary" onClick={downloadCsv}>
          CSV로 저장
        </button>
      )}
    </div>
  );
}

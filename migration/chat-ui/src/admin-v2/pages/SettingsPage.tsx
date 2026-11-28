import { useCallback, useEffect, useState } from "react";
import {
  fetchCharacterModels,
  patchCharacterModels,
  type CharacterModelItem,
  type ProviderOption,
} from "../adminApi";

type Props = { refreshKey: number };

const COLOR_CLASS: Record<number, string> = {
  1: "admin-v2-char--sage",
  2: "admin-v2-char--spark",
  3: "admin-v2-char--prism",
  4: "admin-v2-char--luna",
};

export function SettingsPage({ refreshKey }: Props) {
  const [characters, setCharacters] = useState<CharacterModelItem[]>([]);
  const [options, setOptions] = useState<ProviderOption[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchCharacterModels();
      setCharacters(res.characters);
      setOptions(res.provider_options);
      const next: Record<string, string> = {};
      for (const c of res.characters) {
        next[c.agent_id] = c.default_model;
      }
      setDraft(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "설정 로드 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const dirty = characters.some((c) => draft[c.agent_id] !== c.default_model);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const models = characters.map((c) => ({
        agent_id: c.agent_id,
        default_model: draft[c.agent_id] ?? c.default_model,
      }));
      const res = await patchCharacterModels(models);
      setCharacters(res.characters);
      const next: Record<string, string> = {};
      for (const c of res.characters) {
        next[c.agent_id] = c.default_model;
      }
      setDraft(next);
      setSuccess("저장되었습니다. 새로 시작하는 채팅 세션에 적용됩니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-v2-page">
      {error && <p className="error-text">{error}</p>}
      {success && <p className="admin-v2-success-text">{success}</p>}

      <div className="admin-v2-panel admin-v2-settings-panel">
        <h4>캐릭터별 기본 모델</h4>
        <p className="admin-v2-settings-desc">
          사용자가 새 채팅 세션을 시작할 때 각 캐릭터에 적용되는 Provider입니다.
          변경 사항은 기존 대화가 아닌 <strong>새 세션</strong>부터 반영됩니다.
        </p>

        {loading ? (
          <p className="admin-v2-muted">불러오는 중…</p>
        ) : (
          <div className="admin-v2-settings-grid">
            {characters.map((c) => (
              <label
                key={c.agent_id}
                className={`admin-v2-settings-row ${COLOR_CLASS[c.sort_order] ?? ""}`}
              >
                <span className="admin-v2-settings-char">
                  <strong>{c.character_name}</strong>
                  <span className="admin-v2-muted">{c.agent_name}</span>
                </span>
                <select
                  className="admin-v2-settings-select"
                  value={draft[c.agent_id] ?? c.default_model}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, [c.agent_id]: e.target.value }))
                  }
                  disabled={saving}
                >
                  {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}

        <div className="admin-v2-settings-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!dirty || saving || loading}
            onClick={() => void handleSave()}
          >
            {saving ? "저장 중…" : "저장"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={!dirty || saving || loading}
            onClick={() => {
              const next: Record<string, string> = {};
              for (const c of characters) {
                next[c.agent_id] = c.default_model;
              }
              setDraft(next);
            }}
          >
            되돌리기
          </button>
        </div>
      </div>
    </div>
  );
}

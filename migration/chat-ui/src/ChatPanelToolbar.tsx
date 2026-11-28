import { useEffect, useRef, useState } from "react";
import type { Agent, ChatRoom, RoomModelState } from "./api";
import { displayAgentNameNode } from "./agentDisplay";
import {
  IconBot,
  IconChevronDown,
  IconClose,
  IconMaximize,
  IconMessageSquareText,
  IconMinimize,
} from "./ChatIcons";

type ChatPanelToolbarProps = {
  roomId: string | null;
  roomTitle: string;
  agents: Agent[];
  selectedAgent: Agent | null;
  rooms: ChatRoom[];
  chatFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSaveTitle: (title: string) => Promise<void>;
  onSelectAgent: (agent: Agent) => void;
  onSelectRoom: (room: ChatRoom) => void;
  onDeleteRoom: (roomId: string) => void;
  onCreateSession: () => void;
  roomModel: RoomModelState | null;
  modelBusy: boolean;
  onSelectModel: (modelId: string) => void;
};

function useDropdownDismiss(
  open: boolean,
  setOpen: (v: boolean) => void,
  ref: React.RefObject<HTMLDivElement | null>
) {
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, setOpen, ref]);
}

export function ChatPanelToolbar({
  roomId,
  roomTitle,
  agents,
  selectedAgent,
  rooms,
  chatFullscreen,
  onToggleFullscreen,
  onSaveTitle,
  onSelectAgent,
  onSelectRoom,
  onDeleteRoom,
  onCreateSession,
  roomModel,
  modelBusy,
  onSelectModel,
}: ChatPanelToolbarProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(roomTitle);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [llmOpen, setLlmOpen] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);
  const sessionRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const llmRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useDropdownDismiss(sessionOpen, setSessionOpen, sessionRef);
  useDropdownDismiss(modelOpen, setModelOpen, modelRef);
  useDropdownDismiss(llmOpen, setLlmOpen, llmRef);

  useEffect(() => {
    if (!editingTitle) setDraftTitle(roomTitle);
  }, [roomTitle, editingTitle]);

  useEffect(() => {
    setLlmOpen(false);
  }, [roomId]);

  useEffect(() => {
    if (editingTitle) titleInputRef.current?.focus();
  }, [editingTitle]);

  const commitTitle = async () => {
    if (!roomId) return;
    const next = draftTitle.trim() || "새 대화";
    setEditingTitle(false);
    if (next === roomTitle) return;
    setSavingTitle(true);
    try {
      await onSaveTitle(next);
    } catch {
      setDraftTitle(roomTitle);
    } finally {
      setSavingTitle(false);
    }
  };

  const titleLabel = roomId ? roomTitle || "새 대화" : "새 대화";
  const agentOffline = selectedAgent?.status !== "online";
  const modelLocked = !roomModel || roomModel.locked || roomModel.options.length === 0;
  const modelTitle = agentOffline
    ? "에이전트가 오프라인입니다"
    : roomModel?.lock_reason
      || (modelBusy ? "응답 생성 중에는 모델을 바꿀 수 없습니다" : "모델 선택");

  return (
    <div className="chat-panel-toolbar">
      <div className="chat-column chat-panel-toolbar-row">
      <div className="chat-panel-toolbar-main">
        {roomId && editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            className="chat-session-title-input"
            value={draftTitle}
            maxLength={200}
            disabled={savingTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitTitle();
              }
              if (e.key === "Escape") {
                setDraftTitle(roomTitle);
                setEditingTitle(false);
              }
            }}
          />
        ) : roomId ? (
          <button
            type="button"
            className="chat-session-title-btn"
            title="클릭하여 세션 이름 수정"
            onClick={() => {
              setDraftTitle(roomTitle);
              setEditingTitle(true);
            }}
          >
            {titleLabel}
          </button>
        ) : (
          <span className="chat-session-title-static">{titleLabel}</span>
        )}
      </div>

      <div className="chat-panel-toolbar-actions">
        <div className="chat-session-dropdown-wrap" ref={modelRef}>
          <button
            type="button"
            className="chat-session-dropdown-trigger"
            aria-expanded={modelOpen}
            onClick={() => {
              setModelOpen((v) => !v);
              setSessionOpen(false);
              setLlmOpen(false);
            }}
          >
            <span className="chat-dropdown-label">
              <IconBot size={15} className="chat-dropdown-icon" />
              <span>
                {selectedAgent
                  ? displayAgentNameNode(selectedAgent.name)
                  : "모델"}
              </span>
            </span>
            <IconChevronDown size={16} />
          </button>
          {modelOpen && (
            <div className="chat-session-dropdown" role="listbox">
              {agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  className={`chat-session-dropdown-select chat-model-option${selectedAgent?.id === agent.id ? " active" : ""}`}
                  role="option"
                  aria-selected={selectedAgent?.id === agent.id}
                  onClick={() => {
                    setModelOpen(false);
                    onSelectAgent(agent);
                  }}
                >
                  <span className="chat-dropdown-label">
                    <IconBot size={15} className="chat-dropdown-icon" />
                    <span>{displayAgentNameNode(agent.name)}</span>
                  </span>
                  <span
                    className={
                      agent.status === "online"
                        ? "status-online"
                        : "status-offline"
                    }
                  >
                    {agent.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {roomId && (
          <div className="chat-session-dropdown-wrap" ref={llmRef}>
            <button
              type="button"
              className={`chat-session-dropdown-trigger chat-model-chip-trigger${modelLocked ? " is-locked" : ""}`}
              aria-expanded={!modelLocked && llmOpen}
              aria-haspopup={modelLocked ? undefined : "listbox"}
              aria-label={modelTitle}
              title={modelTitle}
              disabled={modelBusy || modelLocked || agentOffline}
              onClick={() => {
                setLlmOpen((v) => !v);
                setModelOpen(false);
                setSessionOpen(false);
              }}
            >
              <span className="chat-model-chip-kicker">모델</span>
              <span className="chat-model-chip-label">
                {roomModel?.label || "…"}
              </span>
              {!modelLocked && <IconChevronDown size={16} />}
            </button>
            {!modelLocked && llmOpen && roomModel && (
              <div className="chat-session-dropdown chat-model-menu" role="listbox">
                {roomModel.provider_mismatch && roomModel.mismatch_notice && (
                  <p className="chat-model-mismatch">{roomModel.mismatch_notice}</p>
                )}
                {roomModel.catalog_pending && (
                  <p className="chat-model-mismatch">
                    세부 모델 목록을 아직 받지 못했습니다. Worker가 다시 연결되면 표시됩니다.
                  </p>
                )}
                {roomModel.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chat-session-dropdown-select chat-model-option${roomModel.session_model === opt.id ? " active" : ""}`}
                    role="option"
                    aria-selected={roomModel.session_model === opt.id}
                    onClick={() => {
                      setLlmOpen(false);
                      if (opt.id !== roomModel.session_model) onSelectModel(opt.id);
                    }}
                  >
                    <span>{opt.label}</span>
                    {roomModel.session_model === opt.id && (
                      <span className="chat-model-current">현재</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="chat-session-dropdown-wrap" ref={sessionRef}>
          <button
            type="button"
            className="chat-session-dropdown-trigger"
            aria-expanded={sessionOpen}
            onClick={() => {
              setSessionOpen((v) => !v);
              setModelOpen(false);
              setLlmOpen(false);
            }}
          >
            <span className="chat-dropdown-label">
              <IconMessageSquareText size={15} className="chat-dropdown-icon" />
              <span>세션</span>
            </span>
            <IconChevronDown size={16} />
          </button>
          {sessionOpen && (
            <div className="chat-session-dropdown chat-session-dropdown--wide" role="listbox">
              {rooms.length === 0 && (
                <p className="chat-session-dropdown-empty muted">세션 없음</p>
              )}
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className={`chat-session-dropdown-item${room.id === roomId ? " active" : ""}`}
                  role="option"
                  aria-selected={room.id === roomId}
                >
                  <button
                    type="button"
                    className="chat-session-dropdown-select chat-session-dropdown-select--stacked"
                    onClick={() => {
                      setSessionOpen(false);
                      if (room.id !== roomId) onSelectRoom(room);
                    }}
                  >
                    <span className="chat-session-dropdown-line">
                      <IconMessageSquareText
                        size={15}
                        className="chat-dropdown-icon"
                      />
                      <span className="chat-session-dropdown-title">
                        {room.title}
                      </span>
                    </span>
                    <span className="chat-session-dropdown-meta muted">
                      {displayAgentNameNode(room.agent_name)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="chat-session-dropdown-delete"
                    title="세션 삭제"
                    aria-label={`${room.title} 삭제`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSessionOpen(false);
                      onDeleteRoom(room.id);
                    }}
                  >
                    <IconClose size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="chat-session-dropdown-new"
                onClick={() => {
                  setSessionOpen(false);
                  onCreateSession();
                }}
              >
                새 세션 만들기
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="chat-fullscreen-toggle"
          title={chatFullscreen ? "패널 모드" : "전체화면"}
          aria-label={chatFullscreen ? "패널 모드" : "전체화면"}
          aria-pressed={chatFullscreen}
          onClick={onToggleFullscreen}
        >
          {chatFullscreen ? (
            <IconMinimize size={18} />
          ) : (
            <IconMaximize size={18} />
          )}
        </button>
      </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import type { ChatMessage } from "./api";
import { deleteFeedback, postFeedback } from "./api";
import { AgentWorkingBubble } from "./AgentWorkingBubble";
import {
  IconClose,
  IconCopy,
  IconThumbDown,
  IconThumbUp,
} from "./ChatIcons";
import { FileAttachment } from "./FileAttachment";
import { GeneratedImageAttachment } from "./GeneratedImageAttachment";
import { copyTextToClipboard } from "./copyToClipboard";
import { isImageFile } from "./filePreview";
import { MessageContent } from "./MessageContent";
import {
  formatMessageForDisplay,
  isAgentProcessingMessage,
  isSystemNoticeMessage,
} from "./messageDisplay";
import { assistantAnswerForDisplay } from "./assistantContent";
import { isFileMessage, resolveFileAttachment } from "./messageFiles";
import { formatMessageTime } from "./messageTime";

type MessageRowProps = {
  message: ChatMessage;
  roomId: string;
  /** 직전 사용자 프롬프트 — 응답 선두 에코 제거(표시·복사 공통) */
  userPromptEcho?: string;
  onCopy: (text: string) => void;
  onFeedbackChange?: (
    message: ChatMessage,
    feedback: "like" | "dislike" | null,
    comment?: string
  ) => void;
};

export function MessageRow({
  message,
  roomId,
  userPromptEcho,
  onCopy,
  onFeedbackChange,
}: MessageRowProps) {
  const assistantDisplayOpts =
    userPromptEcho != null ? { userPrompt: userPromptEcho } : undefined;
  const [showDislikeForm, setShowDislikeForm] = useState(false);
  const [dislikeComment, setDislikeComment] = useState("");
  const [activeFeedback, setActiveFeedback] = useState<"like" | "dislike" | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fb = message.feedback;
    if (fb === "like" || fb === "dislike") {
      setActiveFeedback(fb);
      if (message.feedback_comment) {
        setDislikeComment(message.feedback_comment);
      }
    } else {
      setActiveFeedback(null);
    }
  }, [message.id, message.feedback, message.feedback_comment]);

  if (message.role === "system") {
    const text = (message.content || "").trim();
    if (!text) return null;
    return (
      <div className="msg-wrap notice">
        <div className="msg-bubble notice">{text}</div>
      </div>
    );
  }

  const fileAttachment = resolveFileAttachment(message);
  const isFileOnly = isFileMessage(message);
  const isUser = message.role === "user";
  const displayText = formatMessageForDisplay(message.content);
  const bubbleText =
    !isUser && !isFileOnly
      ? assistantAnswerForDisplay(displayText, assistantDisplayOpts)
      : displayText;
  const isSystem = isSystemNoticeMessage(message.content);
  const timeLabel = formatMessageTime(message.created_at);
  const isAgentProcessing =
    !isUser && isAgentProcessingMessage(message.content);

  /* 셸 명령 스트리밍 중 — 빈 말풍선 대신 스피너 */
  if (isAgentProcessing) {
    return <AgentWorkingBubble />;
  }

  if (!isUser && !isFileOnly && !bubbleText.trim()) {
    return null;
  }

  const rawText =
    isFileOnly && fileAttachment
      ? fileAttachment.filename
      : !isUser && !isFileOnly
        ? assistantAnswerForDisplay(message.content, assistantDisplayOpts)
        : message.content;

  const feedbackRef = () =>
    isUser
      ? { role: "user" as const, prompt_id: message.id }
      : {
          role: "assistant" as const,
          chat_message_id: message.id > 0 ? message.id : undefined,
          cokacdir_message_id:
            message.id <= 0 ? message.cokacdir_message_id : undefined,
        };

  const saveFeedback = async (
    feedback: "like" | "dislike",
    comment = ""
  ) => {
    if (saving) return;
    setSaving(true);
    try {
      await postFeedback(roomId, {
        ...feedbackRef(),
        feedback,
        comment,
      });
      setActiveFeedback(feedback);
      onFeedbackChange?.(message, feedback, comment);
      if (feedback === "dislike") {
        /* 코멘트 없이 누른 경우 한 줄 평가 입력 폼 유지 */
        setShowDislikeForm(!comment);
      } else {
        setShowDislikeForm(false);
        setDislikeComment("");
      }
    } catch {
      /* 이용자 고지 없음 */
    } finally {
      setSaving(false);
    }
  };

  const clearFeedback = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await deleteFeedback(roomId, feedbackRef());
      setActiveFeedback(null);
      onFeedbackChange?.(message, null, "");
      setShowDislikeForm(false);
      setDislikeComment("");
    } catch (err) {
      console.warn("피드백 해제 실패", err);
    } finally {
      setSaving(false);
    }
  };

  const handleLike = () => {
    if (activeFeedback === "like") {
      void clearFeedback();
      return;
    }
    void saveFeedback("like");
  };

  const handleDislikeClick = () => {
    if (activeFeedback === "dislike") {
      if (showDislikeForm) {
        setShowDislikeForm(false);
        return;
      }
      void clearFeedback();
      return;
    }
    /* 좋아요와 동일: 클릭 즉시 싫어요 저장 → 아이콘 활성(채움) */
    void saveFeedback("dislike", "");
  };

  const submitDislike = () => {
    void saveFeedback("dislike", dislikeComment.trim());
  };

  /** 한 줄 평가 입력만 닫기 (이미 저장된 싫어요·코멘트는 DB 유지) */
  const closeDislikeForm = () => {
    setShowDislikeForm(false);
    setDislikeComment("");
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(rawText);
    onCopy(ok ? "복사되었습니다." : "복사에 실패했습니다.");
  };

  const bubbleBody = isFileOnly && fileAttachment ? (
    !isUser && isImageFile(fileAttachment.filename) ? (
      <GeneratedImageAttachment file={fileAttachment} />
    ) : (
      <FileAttachment file={fileAttachment} />
    )
  ) : (
    <MessageContent
      content={bubbleText}
      mode={isSystem ? "plain" : isUser ? "plain" : "markdown"}
      onCopy={isUser || isSystem ? undefined : onCopy}
    />
  );

  const timeEl = timeLabel ? (
    <span className={`msg-time${isUser ? " user" : " assistant"}`}>
      {timeLabel}
    </span>
  ) : null;

  if (isUser) {
    return (
      <div className="msg-wrap user">
        <div className="msg-row user">
          <div className="msg-hover-zone msg-hover-zone--user">
            <div className="msg-actions msg-actions-user">
              <button
                type="button"
                className="msg-icon-btn msg-icon-btn--copy"
                title="복사"
                aria-label="복사"
                onClick={() => void handleCopy()}
              >
                <IconCopy />
              </button>
            </div>
            <div className={`msg-bubble user${isSystem ? " system" : ""}${isFileOnly ? " file" : ""}`}>
              {bubbleBody}
            </div>
          </div>
        </div>
        {timeEl}
      </div>
    );
  }

  const blockClass =
    "msg-block assistant-block" +
    (showDislikeForm || activeFeedback ? " show-actions" : "");

  return (
    <div className={blockClass}>
      <div className="msg-wrap assistant">
        <div className="msg-row assistant">
          <div className="msg-hover-zone msg-hover-zone--assistant">
            <div className={`msg-bubble assistant${isSystem ? " system" : ""}${isFileOnly ? " file" : ""}`}>
              {bubbleBody}
            </div>
            {!isFileOnly && (
              <div className="msg-actions msg-actions-assistant">
                <button
                  type="button"
                  className={`msg-icon-btn msg-icon-btn--like${activeFeedback === "like" ? " active" : ""}`}
                  title="좋아요"
                  aria-label="좋아요"
                  onClick={handleLike}
                  disabled={saving}
                >
                  <IconThumbUp filled={activeFeedback === "like"} />
                </button>
                <button
                  type="button"
                  className={`msg-icon-btn msg-icon-btn--dislike${activeFeedback === "dislike" ? " active" : ""}`}
                  title="싫어요"
                  aria-label="싫어요"
                  onClick={handleDislikeClick}
                  disabled={saving}
                >
                  <IconThumbDown filled={activeFeedback === "dislike"} />
                </button>
                <button
                  type="button"
                  className="msg-icon-btn msg-icon-btn--copy"
                  title="복사"
                  aria-label="복사"
                  onClick={() => void handleCopy()}
                >
                  <IconCopy />
                </button>
              </div>
            )}
          </div>
        </div>
        {timeEl}
      </div>
      {showDislikeForm && (
        <div className="dislike-form">
          <input
            type="text"
            className="dislike-input"
            placeholder="한 줄 평가 (선택)"
            value={dislikeComment}
            onChange={(e) => setDislikeComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitDislike();
              }
            }}
            maxLength={500}
          />
          <button
            type="button"
            className="btn-secondary dislike-submit"
            onClick={submitDislike}
            disabled={saving}
          >
            저장
          </button>
          <button
            type="button"
            className="dislike-dismiss"
            title="한 줄 평가 닫기"
            aria-label="한 줄 평가 닫기"
            onClick={closeDislikeForm}
            disabled={saving}
          >
            <IconClose size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

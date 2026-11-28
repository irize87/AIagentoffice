import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Agent,
  ChatMessage,
  ChatRoom,
  connectChatWs,
  createRoom,
  bootstrapRoomSession,
  deleteRoom,
  fetchAgents,
  fetchMe,
  fetchMessages,
  fetchRoomModel,
  fetchRooms,
  isAuthError,
  isPasswordChangeRequired,
  login,
  logoutSession,
  type MeResponse,
  RoomModelState,
  sendMessage,
  setRoomModel,
  submitPlatformConsent,
  updateRoomTitle,
  uploadFile,
} from "./api";
import { pickFirstAgent } from "./agentDisplay";
import { BrandMark } from "./BrandMark";
import { publicAssetUrl } from "./publicAssetUrl";
import { useBranding } from "./branding";
import { APP_VERSION, ChangelogModal } from "./ChangelogModal";
import { ChatComposer, type ChatComposerHandle } from "./ChatComposer";
import { ChatEmptyState } from "./ChatEmptyState";
import { IconBookmark, IconUsers } from "./ChatIcons";
import { ChatPanelResizer } from "./ChatPanelResizer";
import { ChatPanelToolbar } from "./ChatPanelToolbar";
import { ConfirmDialog } from "./ConfirmDialog";
import { ConsentPage } from "./ConsentPage";
import { copyTextToClipboard } from "./copyToClipboard";
import { AgentWorkingBubble } from "./AgentWorkingBubble";
import { GuidePanel } from "./GuidePanel";
import { MessageRow } from "./MessageRow";
import { OfficeDashboard } from "./OfficeDashboard";
import { PasswordChangePage } from "./PasswordChangePage";
import { ProfileModal } from "./ProfileModal";
import { SignupPage } from "./SignupPage";
import { Toast } from "./Toast";
import {
  resolveUserPromptForAssistant,
  sortChatMessages,
  upsertAssistantMessage,
  upsertUserMessage,
} from "./messageOrder";
import {
  filterMessagesForDisplay,
  isAgentProcessingMessage,
  shouldClearAiBusyState,
  shouldHideMessage,
  stripAiofficeMeta,
} from "./messageDisplay";
import { AdminLayout } from "./admin-v2/AdminLayout";

type View = "login" | "signup" | "loading" | "password" | "consent" | "home" | "admin";

/** 채팅 패널 최소 가로폭(px). index.css 의 --chat-panel-width 기본값과 동일하게 유지. */
const CHAT_PANEL_MIN_WIDTH = 550;
/** 좌측 대시보드 영역에 최소한 남겨둘 가로폭(px). 더 작아지지 않도록 클램프. */
const DASHBOARD_MIN_RESERVED = 360;
/** 사용자가 조정한 채팅 패널 너비를 영속화하는 localStorage 키. */
const CHAT_PANEL_WIDTH_KEY = "aioffice.chatPanelWidth";

/** 현재 viewport 기준 채팅 패널 허용 최대 너비 계산.
 *  - 대시보드 최소 영역을 보장하기 위해 viewport - DASHBOARD_MIN_RESERVED.
 *  - SSR 안전성을 위해 window 미정의 시 보수적인 기본값 반환. */
function computeChatPanelMaxWidth(): number {
  if (typeof window === "undefined") return CHAT_PANEL_MIN_WIDTH;
  const max = window.innerWidth - DASHBOARD_MIN_RESERVED;
  return Math.max(CHAT_PANEL_MIN_WIDTH, max);
}

function agentFromRoom(room: ChatRoom): Agent {
  return {
    id: room.agent_id,
    name: room.agent_name,
    description: "",
    provider: "agy",
    default_model: room.agent_model ?? "Gemini 3.5 Flash (Medium)",
    status: room.agent_status,
  };
}

export default function App() {
  const [view, setView] = useState<View>(
    localStorage.getItem("token") ? "loading" : "login"
  );
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [userName, setUserName] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [parentDeptName, setParentDeptName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  /** 로그인 화면 안내 (가입 신청 접수 등) */
  const [loginNotice, setLoginNotice] = useState("");
  const branding = useBranding();
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  /** 사용자가 막 프롬프트를 보낸 agent — 캐릭터가 working 애니메이션으로 즉시 전환되도록 사용. */
  const [localWorkingAgentIds, setLocalWorkingAgentIds] = useState<Set<string>>(
    () => new Set<string>(),
  );
  /** mark 시점 기록 — 빠른 응답에서도 working이 잠깐 보이도록 최소 dwell 계산에 사용. */
  const workingMarkedAtRef = useRef<Map<string, number>>(new Map());
  /** TTL / idle-grace 타이머 — 재진입 시 이전 타이머 정리. */
  const workingTtlTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  /** 완료 신호 후 추가 청크가 없으면 캐릭터 working 해제까지의 유예(ms). */
  const CHARACTER_IDLE_GRACE_MS = 4000;
  /** 빠른 응답에서도 working 애니메이션 최소 노출(ms). */
  const WORKING_MIN_DWELL_MS = 1500;
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomTitle, setRoomTitle] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  /** Gateway/Worker가 응답을 처리하는 동안 (HTTP 전송 완료 후에도 유지) */
  const [agentWorking, setAgentWorking] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [roomModel, setRoomModelState] = useState<RoomModelState | null>(null);
  const [modelSaving, setModelSaving] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const [stopArmed, setStopArmed] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [chatFullscreen, setChatFullscreen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  /** 채팅 패널 가로 크기(px). 최소값(기본값)은 CHAT_PANEL_MIN_WIDTH, 최대값은
   *  viewport 폭에서 대시보드 최소 영역을 뺀 값으로 동적 산출. */
  const [chatPanelWidth, setChatPanelWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem(CHAT_PANEL_WIDTH_KEY));
    return Number.isFinite(saved) && saved >= CHAT_PANEL_MIN_WIDTH
      ? saved
      : CHAT_PANEL_MIN_WIDTH;
  });
  /** 현재 viewport 기준 최대 너비. 윈도우 리사이즈 시 갱신. */
  const [chatPanelMaxWidth, setChatPanelMaxWidth] = useState<number>(() =>
    computeChatPanelMaxWidth(),
  );
  /** 게이트웨이 /me 의 client_ip (대시보드 배치 편집 허용 IP 판별) */
  const [clientIp, setClientIp] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const viewRef = useRef(view);
  const roomIdRef = useRef(roomId);
  const skipRoomClosedClearRef = useRef(false);
  const wsIntentionalCloseRef = useRef(false);
  const enterHomeInFlightRef = useRef(false);
  const streamIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatAttachRef = useRef<ChatComposerHandle | null>(null);

  viewRef.current = view;
  roomIdRef.current = roomId;
  const activeAgentIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (view !== "home") {
      wsIntentionalCloseRef.current = true;
      wsRef.current?.close();
      wsRef.current = null;
    }
  }, [view]);

  /** 윈도우 리사이즈 시 최대 너비 갱신 + 현재 너비 초과분 클램프. */
  useEffect(() => {
    const onResize = () => {
      const nextMax = computeChatPanelMaxWidth();
      setChatPanelMaxWidth(nextMax);
      setChatPanelWidth((prev) =>
        Math.min(nextMax, Math.max(CHAT_PANEL_MIN_WIDTH, prev)),
      );
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const onCommitChatPanelWidth = useCallback((next: number) => {
    try {
      localStorage.setItem(CHAT_PANEL_WIDTH_KEY, String(Math.round(next)));
    } catch {
      /* localStorage 차단 환경 무시 */
    }
  }, []);

  const insertGuidePrompt = useCallback(
    (text: string) => {
      const prompt = text.trim();
      if (!prompt) return;
      if (chatAttachRef.current) {
        chatAttachRef.current.insertText(prompt);
        setToast("입력창에 넣었습니다.");
        return;
      }
      void copyTextToClipboard(prompt).then((ok) => {
        setToast(
          ok
            ? "복사했습니다. 새 대화를 시작한 뒤 입력창에 붙여 넣으세요."
            : "입력창이 없습니다. 새 대화를 먼저 시작해 주세요."
        );
      });
    },
    []
  );

  /** 현재 활성 채팅방의 agent_id (캐릭터 working 토글에 사용). */
  const activeAgentId = useMemo<string | null>(() => {
    const rid = roomId;
    if (!rid) return selectedAgent?.id ?? null;
    return (
      rooms.find((r) => r.id === rid)?.agent_id ?? selectedAgent?.id ?? null
    );
  }, [roomId, rooms, selectedAgent]);
  activeAgentIdRef.current = activeAgentId;

  const clearAgentWorking = useCallback((agentId: string | null) => {
    if (!agentId) return;
    // 활성 TTL/idle-grace 타이머가 있다면 정리
    const t = workingTtlTimersRef.current.get(agentId);
    if (t) {
      clearTimeout(t);
      workingTtlTimersRef.current.delete(agentId);
    }
    workingMarkedAtRef.current.delete(agentId);
    setLocalWorkingAgentIds((prev) => {
      if (!prev.has(agentId)) return prev;
      const next = new Set(prev);
      next.delete(agentId);
      return next;
    });
  }, []);

  /**
   * 완료 신호(assistant_done/agent_idle) 후 유예 기간이 지나야 캐릭터 working 해제.
   * 유예 중 추가 청크/agent_working이 오면 markAgentWorking이 타이머를 취소한다.
   */
  const scheduleCharacterIdle = useCallback(
    (agentId: string | null) => {
      if (!agentId) return;
      const markedAt = workingMarkedAtRef.current.get(agentId);
      const elapsed = markedAt
        ? Date.now() - markedAt
        : Number.POSITIVE_INFINITY;
      const minDwellWait = Math.max(0, WORKING_MIN_DWELL_MS - elapsed);
      const wait = Math.max(CHARACTER_IDLE_GRACE_MS, minDwellWait);
      const prev = workingTtlTimersRef.current.get(agentId);
      if (prev) clearTimeout(prev);
      const t = setTimeout(() => {
        workingTtlTimersRef.current.delete(agentId);
        clearAgentWorking(agentId);
      }, wait);
      workingTtlTimersRef.current.set(agentId, t);
    },
    [clearAgentWorking],
  );

  const markAgentWorking = useCallback(
    (agentId: string | null) => {
      if (!agentId) return;
      // 이전 TTL/idle-grace 타이머 정리 — 재진입 시 조기 해제 방지
      const prevTimer = workingTtlTimersRef.current.get(agentId);
      if (prevTimer) {
        clearTimeout(prevTimer);
        workingTtlTimersRef.current.delete(agentId);
      }
      workingMarkedAtRef.current.set(agentId, Date.now());
      setLocalWorkingAgentIds((prev) => {
        if (prev.has(agentId)) return prev;
        const next = new Set(prev);
        next.add(agentId);
        return next;
      });
      // 안전망: 5분 후 강제 해제. (긴 작업은 그 사이 서버 폴링이 working 으로 유지)
      const t = setTimeout(() => {
        workingTtlTimersRef.current.delete(agentId);
        clearAgentWorking(agentId);
      }, 300_000);
      workingTtlTimersRef.current.set(agentId, t);
    },
    [clearAgentWorking],
  );

  /** 채팅 전송 버튼/스피너만 복구 — 캐릭터 working은 유지. */
  const clearChatBusyState = useCallback(() => {
    if (streamIdleTimerRef.current) {
      clearTimeout(streamIdleTimerRef.current);
      streamIdleTimerRef.current = null;
    }
    setAgentWorking(false);
    setStreamingId(null);
    setStopArmed(false);
    setSending(false);
  }, []);

  /** 채팅 busy + 캐릭터 working 모두 즉시 해제 (/stop, 타임아웃, 룸 이탈 등). */
  const clearAiBusyState = useCallback(() => {
    clearChatBusyState();
    clearAgentWorking(activeAgentId);
  }, [activeAgentId, clearAgentWorking, clearChatBusyState]);

  const clearActiveRoom = useCallback(() => {
    wsIntentionalCloseRef.current = true;
    wsRef.current?.close();
    wsRef.current = null;
    setRoomId(null);
    setRoomTitle("");
    setMessages([]);
    setRoomModelState(null);
    clearAiBusyState();
  }, [clearAiBusyState]);

  useEffect(() => {
    if (!roomId) return;
    let cancel = false;
    void fetchRoomModel(roomId)
      .then((state) => {
        if (!cancel) setRoomModelState(state);
      })
      .catch((e: unknown) => {
        if (!cancel) {
          setRoomModelState(null);
          setError(e instanceof Error ? e.message : "모델 정보 조회 실패");
        }
      });
    return () => {
      cancel = true;
    };
  }, [roomId]);

  /** Worker/Gateway가 assistant_done을 늦게 보낼 때 전송 버튼 복구 (캐릭터는 유지). */
  const bumpStreamIdleTimer = useCallback(() => {
    if (streamIdleTimerRef.current) {
      clearTimeout(streamIdleTimerRef.current);
    }
    streamIdleTimerRef.current = setTimeout(() => {
      clearChatBusyState();
    }, 1500);
  }, [clearChatBusyState]);

  /** Worker 무응답 시 전송 버튼·로더 복구 (hwpx·MCP 장시간 작업 대비 10분) */
  useEffect(() => {
    if (!agentWorking) return;
    const t = setTimeout(() => {
      clearAiBusyState();
      setToast("응답 대기 시간이 초과되었습니다. /stop 후 다시 시도해 주세요.");
    }, 600_000);
    return () => clearTimeout(t);
  }, [agentWorking, clearAiBusyState]);

  const refreshChatRooms = useCallback(async () => {
    try {
      setRooms(await fetchRooms());
    } catch {
      /* 목록 갱신 실패는 조용히 무시 */
    }
  }, []);

  const openChat = useCallback(
    async (id: string, title: string, agent: Agent | null) => {
      setError("");
      setAgentWorking(false);
      setStreamingId(null);
      setStopArmed(false);
      setSending(false);
      setRoomId(id);
      setRoomTitle(title);
      if (agent) setSelectedAgent(agent);
      const loaded = sortChatMessages(await fetchMessages(id));
      setMessages(loaded);
      setView("home");
      void refreshChatRooms();

      wsIntentionalCloseRef.current = true;
      wsRef.current?.close();

      const bindWs = (roomWs: WebSocket) => {
        roomWs.onclose = (closeEvent) => {
          if (wsIntentionalCloseRef.current || roomIdRef.current !== id) return;
          // 4001: 세션·계정 무효, 4003: 동의·비밀번호 변경 필요 → 재연결 대신 상태 재확인
          if (closeEvent.code === 4001 || closeEvent.code === 4003) {
            setView(localStorage.getItem("token") ? "loading" : "login");
            return;
          }
          window.setTimeout(() => {
            if (roomIdRef.current !== id || wsIntentionalCloseRef.current) return;
            const next = connectChatWs(id, onWsEvent);
            wsRef.current = next;
            bindWs(next);
          }, 2000);
        };
      };

      const onWsEvent = (ev: Record<string, unknown>) => {
        if (ev.type === "room_title") {
          const title = String(ev.title || "").trim();
          const rid = String(ev.room_id || id);
          if (!title) return;
          if (rid === id) setRoomTitle(title);
          setRooms((prev) =>
            prev.map((room) => (room.id === rid ? { ...room, title } : room))
          );
          return;
        }
        if (ev.type === "room_closed") {
          wsIntentionalCloseRef.current = true;
          wsRef.current?.close();
          wsRef.current = null;
          const closedId = ev.room_id as string | undefined;
          if (skipRoomClosedClearRef.current) return;
          if (closedId && roomIdRef.current && closedId !== roomIdRef.current) {
            return;
          }
          if (viewRef.current !== "home") return;
          clearActiveRoom();
          void refreshChatRooms();
          return;
        }
        if (ev.type === "user_message_ack") {
          const content = stripAiofficeMeta(ev.content as string);
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          setAgentWorking(true);
          markAgentWorking(activeAgentIdRef.current);
          setMessages((prev) =>
            upsertUserMessage(prev, {
              id: ev.prompt_id as number,
              role: "user",
              content,
              created_at: createdAt,
            })
          );
        }
        if (ev.type === "agent_working") {
          setAgentWorking(true);
          markAgentWorking(activeAgentIdRef.current);
        }
        if (ev.type === "agent_idle") {
          setAgentWorking(false);
          // 조기 idle 후에도 후속 청크가 오면 markAgentWorking이 grace를 취소한다
          scheduleCharacterIdle(activeAgentIdRef.current);
          const rid = roomIdRef.current;
          if (rid) {
            void fetchMessages(rid).then((loaded) =>
              setMessages(sortChatMessages(loaded))
            );
          }
        }
        if (ev.type === "system_notice") {
          const id = ev.id as number;
          const text = (ev.text as string) || "";
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          setMessages((prev) => {
            const idx = prev.findIndex(
              (m) => m.role === "system" && m.id === id
            );
            const msg: ChatMessage = {
              id,
              role: "system",
              content: text,
              created_at: createdAt,
            };
            if (idx >= 0) {
              const next = prev.slice();
              next[idx] = { ...next[idx], ...msg };
              return next;
            }
            return sortChatMessages([...prev, msg]);
          });
        }
        if (ev.type === "assistant_message") {
          const mid = ev.message_id as number;
          const text = ev.text as string;
          if (shouldClearAiBusyState(text)) {
            clearAiBusyState();
          } else {
            setAgentWorking(true);
            setStreamingId(mid);
            // 오탐 finalize 이후 청크가 이어지면 캐릭터 working 유지
            markAgentWorking(activeAgentIdRef.current);
            bumpStreamIdleTimer();
          }
          const dbId = ev.id as number | undefined;
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          const replyTo = ev.reply_to_prompt_id as number | undefined;
          setMessages((prev) =>
            upsertAssistantMessage(prev, {
              id: dbId && dbId > 0 ? dbId : -(mid || Date.now()),
              role: "assistant",
              content: text,
              created_at: createdAt,
              cokacdir_message_id: mid,
              reply_to_prompt_id: replyTo ?? null,
            })
          );
        }
        if (ev.type === "assistant_edit") {
          const mid = ev.message_id as number;
          const text = ev.text as string;
          if (shouldClearAiBusyState(text)) {
            clearAiBusyState();
          } else {
            setAgentWorking(true);
            markAgentWorking(activeAgentIdRef.current);
            bumpStreamIdleTimer();
          }
          const dbId = ev.id as number | undefined;
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          const replyTo = ev.reply_to_prompt_id as number | undefined;
          setMessages((prev) =>
            upsertAssistantMessage(prev, {
              id: dbId && dbId > 0 ? dbId : -(mid || Date.now()),
              role: "assistant",
              content: text,
              created_at: createdAt,
              cokacdir_message_id: mid,
              reply_to_prompt_id: replyTo ?? null,
            })
          );
        }
        if (ev.type === "assistant_done") {
          // 채팅 busy만 즉시 해제. 캐릭터는 grace 후 idle (후속 청크 시 유지)
          clearChatBusyState();
          scheduleCharacterIdle(activeAgentIdRef.current);
        }
        if (ev.type === "message_deleted") {
          const mid = ev.message_id as number;
          setMessages((prev) =>
            prev.filter(
              (m) =>
                !(
                  m.role === "assistant" &&
                  m.cokacdir_message_id === mid
                )
            )
          );
        }
        if (ev.type === "user_file_ack") {
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          setMessages((prev) =>
            upsertUserMessage(prev, {
              id: (ev.prompt_id as number) || Date.now(),
              role: "user",
              content: "",
              created_at: createdAt,
              kind: "file",
              file_id: ev.file_id as string,
              filename: ev.filename as string,
              size: ev.size as number | undefined,
            })
          );
        }
        if (ev.type === "file") {
          const createdAt =
            (ev.created_at as string) || new Date().toISOString();
          const dbId = ev.id as number | undefined;
          const mid = ev.message_id as number;
          const replyTo = ev.reply_to_prompt_id as number | undefined;
          setMessages((prev) =>
            upsertAssistantMessage(prev, {
              id: dbId && dbId > 0 ? dbId : -(mid || Date.now()),
              role: "assistant",
              content: "",
              created_at: createdAt,
              cokacdir_message_id: mid,
              reply_to_prompt_id: replyTo ?? null,
              kind: "file",
              file_id: ev.file_id as string,
              filename: ev.filename as string,
              size: ev.size as number | undefined,
            })
          );
        }
      };

      wsIntentionalCloseRef.current = false;
      const ws = connectChatWs(id, onWsEvent);
      wsRef.current = ws;
      bindWs(ws);
    },
    [
      clearAiBusyState,
      clearChatBusyState,
      bumpStreamIdleTimer,
      markAgentWorking,
      scheduleCharacterIdle,
      refreshChatRooms,
      clearActiveRoom,
    ]
  );

  const refreshAgents = useCallback(async () => {
    try {
      const agentList = await fetchAgents();
      setAgents(agentList);
      setSelectedAgent((prev) => {
        if (!prev) return pickFirstAgent(agentList);
        return agentList.find((a) => a.id === prev.id) ?? pickFirstAgent(agentList);
      });
    } catch (e) {
      // 계정 정지·세션 만료·비밀번호 변경 필요는 화면 전환, 그 외 일시 오류는 무시
      if (isAuthError(e)) {
        setError(e.message);
        setView("login");
      } else if (isPasswordChangeRequired(e)) {
        setView("loading");
      }
    }
  }, []);

  useEffect(() => {
    if (view !== "home") return;
    void refreshChatRooms();
    void refreshAgents();
    const t = window.setInterval(() => void refreshAgents(), 5000);
    return () => clearInterval(t);
  }, [view, refreshChatRooms, refreshAgents]);

  const applyMe = useCallback((info: MeResponse) => {
    setMe(info);
    setUserName(info.user_name);
    setLoginUserId(info.user_id);
    setParentDeptName(info.parent_dept_name || "");
    setIsAdmin(!!info.is_admin);
    setClientIp(info.client_ip ?? "");
  }, []);

  /** 로그인 후: 비밀번호 변경 필요 → 동의 확인 → 대시보드(홈) */
  const enterHome = useCallback(async () => {
    if (enterHomeInFlightRef.current) return;
    enterHomeInFlightRef.current = true;
    setView("loading");
    setError("");
    try {
      const info = await fetchMe();
      applyMe(info);

      if (info.must_change_password) {
        setView("password");
        return;
      }
      if (!info.consent_agreed) {
        setView("consent");
        return;
      }

      const [agentList, allRooms] = await Promise.all([
        fetchAgents(),
        fetchRooms(),
      ]);
      setAgents(agentList);
      setRooms(allRooms);
      setSelectedAgent(pickFirstAgent(agentList));
      clearActiveRoom();
      setView("home");
    } catch (e) {
      if (isPasswordChangeRequired(e)) {
        setView("password");
        return;
      }
      if (isAuthError(e)) {
        setView("login");
        setError(e.message);
        return;
      }
      setError(e instanceof Error ? e.message : "초기화 실패");
      setView("login");
    } finally {
      enterHomeInFlightRef.current = false;
    }
  }, [applyMe, clearActiveRoom]);

  const resetSession = () => {
    void logoutSession();
    localStorage.removeItem("token");
    setMe(null);
    setUserName("");
    setLoginUserId("");
    setParentDeptName("");
    setIsAdmin(false);
    setProfileOpen(false);
  };

  const handleConsentBack = () => {
    resetSession();
    setView("login");
    setError("");
  };

  const handleConsentAgree = async () => {
    await submitPlatformConsent();
    setError("");
    setView("loading");
    try {
      const info = await fetchMe();
      applyMe(info);
      const [agentList, allRooms] = await Promise.all([
        fetchAgents(),
        fetchRooms(),
      ]);
      setAgents(agentList);
      setRooms(allRooms);
      setSelectedAgent(pickFirstAgent(agentList));
      clearActiveRoom();
      setView("home");
    } catch (e) {
      if (isAuthError(e)) {
        setView("login");
        setError(e.message);
        return;
      }
      setView("consent");
      setError(e instanceof Error ? e.message : "초기화 실패");
    }
  };

  const openAdmin = () => {
    setError("");
    setView("admin");
  };

  useEffect(() => {
    if (view === "loading" && localStorage.getItem("token")) {
      void enterHome();
    }
  }, [view, enterHome]);

  const handleLogin = async () => {
    setError("");
    setLoginNotice("");
    try {
      const data = await login(userId, password);
      localStorage.setItem("token", data.access_token);
      setPassword("");
      setUserName(data.user_name);
      setLoginUserId(data.user_id);
      setParentDeptName(data.parent_dept_name || "");
      setView("loading");
    } catch (e) {
      setError(e instanceof Error ? e.message : "로그인 실패");
    }
  };

  const executeDeleteSession = async (id: string) => {
    setError("");
    skipRoomClosedClearRef.current = true;
    wsRef.current?.close();
    wsRef.current = null;
    try {
      await deleteRoom(id);
      const wasCurrent = roomId === id;
      if (wasCurrent) {
        clearActiveRoom();
      }
      await refreshChatRooms();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      skipRoomClosedClearRef.current = false;
    }
  };

  const handleSaveRoomTitle = async (title: string) => {
    if (!roomId) return;
    const res = await updateRoomTitle(roomId, title);
    setRoomTitle(res.title);
    setRooms((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, title: res.title } : r))
    );
  };

  const handleSelectChatRoom = async (room: ChatRoom) => {
    await openChat(
      room.id,
      room.title,
      agents.find((a) => a.id === room.agent_id) ?? agentFromRoom(room)
    );
  };

  const handleSelectAgent = (agent: Agent) => {
    setSelectedAgent(agent);
    // 이미 같은 agent의 채팅방이 열려 있다면 그대로 유지
    if (roomId) {
      const current = rooms.find((r) => r.id === roomId);
      if (current && current.agent_id === agent.id) return;
    }
    // 해당 agent의 기존 세션 중 가장 최근 것 — backend가 created_at DESC 정렬해서 반환
    const existing = rooms.find((r) => r.agent_id === agent.id);
    if (existing) {
      void handleSelectChatRoom(existing);
      return;
    }
    // 세션이 없거나 모두 삭제됨 → 채팅방을 닫아 ChatEmptyState("새 대화 시작하기")로 전환
    if (roomId) clearActiveRoom();
  };

  const initNewRoom = async (agent: Agent, title: string) => {
    const room = await createRoom(agent.id, title);
    await bootstrapRoomSession(room.room_id);
    await openChat(room.room_id, room.title, agent);
  };

  const handleStartNewChat = async () => {
    setError("");
    try {
      const agentList = await fetchAgents();
      setAgents(agentList);
      const agent = selectedAgent ?? pickFirstAgent(agentList);
      if (!agent) {
        setError("사용 가능한 AI 에이전트가 없습니다.");
        return;
      }
      if (agent.status !== "online") {
        setError("선택한 AI 에이전트가 오프라인입니다. 잠시 후 다시 시도하세요.");
        return;
      }
      setSelectedAgent(agent);
      await initNewRoom(agent, "새 대화");
    } catch (e) {
      setError(e instanceof Error ? e.message : "세션 생성 실패");
    }
  };

  const handleCreateSessionFromChat = async () => {
    setError("");
    try {
      const agentList = await fetchAgents();
      setAgents(agentList);
      const agent = selectedAgent ?? pickFirstAgent(agentList);
      if (!agent) {
        setError("모델이 선택되지 않았습니다.");
        return;
      }
      if (agent.status !== "online") {
        setError("선택한 AI 에이전트가 오프라인입니다.");
        return;
      }
      await initNewRoom(agent, "새 대화");
    } catch (e) {
      setError(e instanceof Error ? e.message : "세션 생성 실패");
    }
  };

  const handleChatSend = async (text: string, files: File[]) => {
    if (!roomId || sending) return;
    const messageText =
      text.trim() || (files.length > 0 ? "첨부 파일을 확인해 주세요." : "");
    if (!messageText) return;

    const modelCommand =
      /^\/model\b/i.test(messageText) && files.length === 0;
    if (modelCommand) {
      setSending(true);
      setError("");
      try {
        await sendMessage(roomId, messageText);
        const state = await fetchRoomModel(roomId);
        setRoomModelState(state);
      } catch (e) {
        setError(e instanceof Error ? e.message : "모델 변경 실패");
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    setAgentWorking(true);
    markAgentWorking(activeAgentIdRef.current);
    setError("");
    setStopArmed(false);
    try {
      const fileIds: string[] = [];
      for (const f of files) {
        const res = (await uploadFile(roomId, f, { defer: true })) as {
          file_id: string;
        };
        fileIds.push(res.file_id);
      }
      await sendMessage(roomId, messageText, fileIds);
    } catch (e) {
      setAgentWorking(false);
      clearAgentWorking(activeAgentIdRef.current);
      setError(e instanceof Error ? e.message : "전송 실패");
    } finally {
      setSending(false);
    }
  };

  const sendCommand = async (cmd: string) => {
    if (!roomId) return;
    const isStop = cmd.startsWith("/stop");
    if (sending && !isStop) return;
    if (!isStop) setSending(true);
    setError("");
    try {
      await sendMessage(roomId, cmd);
      if (isStop) {
        setAgentWorking(false);
        clearAgentWorking(activeAgentIdRef.current);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "명령 전송 실패");
    } finally {
      if (!isStop) setSending(false);
    }
  };

  const isAiBusy =
    sending || agentWorking || streamingId !== null;

  const handleSelectRoomModel = async (modelId: string) => {
    if (!roomId || isAiBusy || modelSaving) return;
    setModelSaving(true);
    setError("");
    try {
      const state = await setRoomModel(roomId, modelId);
      setRoomModelState(state);
      if (state.notice && state.notice_id) {
        const noticeId = state.notice_id;
        const notice = state.notice;
        setMessages((prev) => {
          if (prev.some((m) => m.role === "system" && m.id === noticeId)) {
            return prev;
          }
          return sortChatMessages([
            ...prev,
            {
              id: noticeId,
              role: "system",
              content: notice,
              created_at: new Date().toISOString(),
            },
          ]);
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "모델 변경 실패");
    } finally {
      setModelSaving(false);
    }
  };

  const displayMessages = useMemo(
    () => filterMessagesForDisplay(messages),
    [messages]
  );

  /**
   * 별 스피너 말풍선은 응답이 완료될 때까지 응답 메시지 아래에 유지된다.
   * 단, 셸 명령 진행 중 메시지는 MessageRow가 이미 별 스피너로 교체 렌더링하므로
   * 마지막 어시스턴트 메시지가 Processing 패턴이면 전역 스피너 중복을 피한다.
   */
  const lastAssistantMsg = (() => {
    for (let i = displayMessages.length - 1; i >= 0; i -= 1) {
      const m = displayMessages[i];
      if (m.role === "assistant" && !shouldHideMessage(m.content)) return m;
    }
    return null;
  })();
  const lastAssistantIsProcessing =
    !!lastAssistantMsg &&
    isAgentProcessingMessage(lastAssistantMsg.content);
  const showAgentWorkingBubble =
    agentWorking && !lastAssistantIsProcessing;

  const onDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer.types.includes("Files")) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes("Files")) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      chatAttachRef.current?.addStagedFiles(e.dataTransfer.files);
    }
  };

  const activeRoomAgent =
    roomId != null
      ? agents.find((a) => a.id === rooms.find((r) => r.id === roomId)?.agent_id) ??
        selectedAgent
      : selectedAgent;

  const logout = () => {
    wsRef.current?.close();
    resetSession();
    setStopArmed(false);
    setView("login");
  };

  const deleteConfirmModal = (
    <ConfirmDialog
      open={deleteConfirmId !== null}
      title="세션 삭제"
      message={
        <>
          이 대화 세션을 삭제할까요?
          <br />
          삭제 후에는 복구할 수 없습니다.
        </>
      }
      confirmLabel="확인"
      cancelLabel="취소"
      danger
      onCancel={() => setDeleteConfirmId(null)}
      onConfirm={() => {
        const id = deleteConfirmId;
        setDeleteConfirmId(null);
        if (id) void executeDeleteSession(id);
      }}
    />
  );

  const headerUserSuffix = parentDeptName
    ? `(${parentDeptName})`
    : loginUserId
      ? `(${loginUserId})`
      : "";

  if (view === "login") {
    return (
      <>
        <div className="login-page">
          <div className="login-card">
            <BrandMark />
            {/* <form> 으로 감싸 Edge/Chrome 비밀번호 관리자 자동완성이 React state 와
                동기화되도록 보장 (자동완성 후 Enter 무반응 방지). */}
            <form
              className="login-form"
              method="post"
              action="#"
              onSubmit={(e) => {
                e.preventDefault();
                void handleLogin();
              }}
            >
              <div className="field">
                <label htmlFor="user-id">아이디</label>
                <input
                  id="user-id"
                  name="username"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  autoComplete="username"
                />
              </div>
              <div className="field">
                <label htmlFor="password">비밀번호</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <div className="login-actions">
                <div className="login-btn-wrap">
                  <button type="submit" className="btn-login">
                    로그인
                  </button>
                </div>
                {loginNotice && <p className="login-notice">{loginNotice}</p>}
                {error && <p className="error-text">{error}</p>}
              </div>
            </form>
            <div className="login-links">
              {branding.signup_mode !== "disabled" && (
                <button
                  type="button"
                  className="btn-secondary login-signup-btn"
                  onClick={() => {
                    setError("");
                    setLoginNotice("");
                    setView("signup");
                  }}
                >
                  회원가입
                </button>
              )}
              <p className="login-help">
                비밀번호를 잊었거나 계정이 잠겼다면 관리자에게 초기화를 요청하세요.
                {branding.support_contact ? ` (${branding.support_contact})` : ""}
              </p>
            </div>
          </div>
        </div>
        {deleteConfirmModal}
      </>
    );
  }

  if (view === "signup") {
    return (
      <SignupPage
        onDone={(notice) => {
          setLoginNotice(notice ?? "");
          setError("");
          setView("login");
        }}
      />
    );
  }

  if (view === "password") {
    return (
      <PasswordChangePage
        userId={loginUserId}
        userName={userName}
        policy={me?.password_policy ?? null}
        onChanged={() => void enterHome()}
        onLogout={logout}
      />
    );
  }

  if (view === "consent") {
    return (
      <>
        <ConsentPage
          userName={userName}
          serverError={error}
          onBack={handleConsentBack}
          onAgree={handleConsentAgree}
        />
        {deleteConfirmModal}
      </>
    );
  }

  if (view === "loading") {
    return (
      <>
      <div className="login-page">
        <div className="login-card login-card--loading">
          <BrandMark />
          <p className="muted" style={{ textAlign: "center", margin: 0 }}>
            {userName ? `${userName}님, ` : ""}
            대시보드 준비 중…
          </p>
          {error && <p className="error-text">{error}</p>}
        </div>
      </div>
      {deleteConfirmModal}
      </>
    );
  }

  if (view === "admin") {
    return (
      <>
        <div className="page admin-page admin-v2-root">
          <AdminLayout onBack={() => void enterHome()} />
        </div>
        {deleteConfirmModal}
      </>
    );
  }

  return (
    <>
    <div
      className={`app-shell${isDragging ? " drag-active" : ""}${chatFullscreen ? " chat-mode-fullscreen" : ""}`}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={(e) => void onDrop(e)}
    >
      {isDragging && (
        <div className="drag-overlay" aria-hidden>
          <span>파일을 놓으면 전송 대기 목록에 추가됩니다</span>
        </div>
      )}
      <header className="app-header">
        <h1 className="app-header-brand">
          <img
            src={publicAssetUrl("/logo.svg")}
            alt={branding.org_name || branding.service_name}
            className="app-header-logo brand-mark-header"
          />
          <div className="login-brand-text app-header-brand-text">
            <span className="login-brand-agent">AI AGENT</span>
            <span className="login-brand-office">OFFICE</span>
          </div>
          <button
            type="button"
            className="app-header-version"
            aria-label={`버전 ${APP_VERSION} — 업데이트 히스토리 보기`}
            title="업데이트 히스토리"
            onClick={() => setChangelogOpen(true)}
          >
            {APP_VERSION}
          </button>
        </h1>
        <div className="app-header-right">
          <span className="app-header-user">
            <IconUsers size={18} className="app-header-user-icon" />
            {userName ? (
              <span className="app-header-user-text">
                <span className="app-header-user-name">{userName}</span>
                <span className="app-header-user-honorific">님</span>
                {headerUserSuffix}
              </span>
            ) : loginUserId ? (
              <span className="app-header-user-text">
                <span className="app-header-user-name">{loginUserId}</span>
                <span className="app-header-user-honorific">님</span>
              </span>
            ) : (
              <span>직원</span>
            )}
          </span>
          <div className="top-bar-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setProfileOpen(true)}
            >
              내 정보
            </button>
            {isAdmin && (
              <button type="button" className="btn-secondary" onClick={openAdmin}>
                관리
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={logout}>
              로그아웃
            </button>
          </div>
        </div>
      </header>

      <div className="app-workspace">
        {!chatFullscreen && (
          <div className={`office-pane${guideOpen ? " is-guide-open" : ""}`}>
            <button
              type="button"
              className={`guide-bookmark${guideOpen ? " is-open" : ""}`}
              aria-pressed={guideOpen}
              aria-label={guideOpen ? "가이드 닫기" : "사용 가이드 열기"}
              title={guideOpen ? "캐릭터 오피스로 돌아가기" : "사용 가이드"}
              onClick={() => setGuideOpen((v) => !v)}
            >
              <IconBookmark size={16} filled={guideOpen} />
              <span>가이드</span>
            </button>
            {guideOpen ? (
              <GuidePanel
                onClose={() => setGuideOpen(false)}
                onInsertPrompt={insertGuidePrompt}
                onToast={setToast}
              />
            ) : (
              <OfficeDashboard
                layoutAdmin={isAdmin}
                agents={agents}
                localWorkingAgentIds={localWorkingAgentIds}
                charactersEnabled={view === "home"}
                onSelectAgent={(agentId) => {
                  const a = agents.find((x) => x.id === agentId);
                  if (a) handleSelectAgent(a);
                }}
              />
            )}
          </div>
        )}

        <section
          className={`chat-panel${chatFullscreen ? " is-fullscreen" : ""}`}
          aria-label="채팅"
          style={
            chatFullscreen
              ? undefined
              : { width: `${chatPanelWidth}px`, flexBasis: `${chatPanelWidth}px` }
          }
        >
          {!chatFullscreen && (
            <ChatPanelResizer
              width={chatPanelWidth}
              minWidth={CHAT_PANEL_MIN_WIDTH}
              maxWidth={chatPanelMaxWidth}
              onChange={setChatPanelWidth}
              onCommit={onCommitChatPanelWidth}
            />
          )}
          <ChatPanelToolbar
            roomId={roomId}
            roomTitle={roomTitle}
            agents={agents}
            selectedAgent={selectedAgent}
            rooms={rooms}
            chatFullscreen={chatFullscreen}
            onToggleFullscreen={() => setChatFullscreen((v) => !v)}
            onSaveTitle={handleSaveRoomTitle}
            onSelectAgent={handleSelectAgent}
            onSelectRoom={(room) => void handleSelectChatRoom(room)}
            onDeleteRoom={(id) => setDeleteConfirmId(id)}
            onCreateSession={() => void handleCreateSessionFromChat()}
            roomModel={roomModel}
            modelBusy={isAiBusy || modelSaving}
            onSelectModel={(modelId) => void handleSelectRoomModel(modelId)}
          />

          <div className="chat-panel-body">
      {!roomId ? (
        <>
          {error && (
            <p
              className="error-text"
              style={{ textAlign: "center", margin: "12px 16px 0" }}
            >
              {error}
            </p>
          )}
          <ChatEmptyState
            onStart={() => void handleStartNewChat()}
            disabled={
              (selectedAgent ?? pickFirstAgent(agents))?.status !== "online"
            }
          />
        </>
      ) : (
      <main className="chat-main">
        <div className="chat-thread">
        {displayMessages.map((m) => (
            <MessageRow
              key={`${m.role}-${m.id}-${m.cokacdir_message_id ?? 0}-${m.created_at}`}
              message={m}
              roomId={roomId}
              userPromptEcho={
                m.role === "assistant"
                  ? resolveUserPromptForAssistant(displayMessages, m)
                  : undefined
              }
              onCopy={(msg) => setToast(msg)}
              onFeedbackChange={(target, feedback, comment = "") => {
                setMessages((prev) =>
                  prev.map((row) =>
                    row.id === target.id &&
                    row.role === target.role &&
                    (row.cokacdir_message_id ?? 0) ===
                      (target.cokacdir_message_id ?? 0)
                      ? { ...row, feedback, feedback_comment: comment }
                      : row
                  )
                );
              }}
            />
          ))}
        {showAgentWorkingBubble && <AgentWorkingBubble />}
        </div>
      </main>
      )}
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
      {roomId && (
          <>
            {error && (
              <p
                className="error-text"
                style={{ textAlign: "left", margin: "0 16px 10px" }}
              >
                {error}
              </p>
            )}
            <ChatComposer
              disabled={activeRoomAgent?.status !== "online"}
              sending={sending}
              isAiBusy={isAiBusy}
              stopArmed={stopArmed}
              onSend={handleChatSend}
              onStopOnce={async () => {
                setStopArmed(true);
                await sendCommand("/stop");
              }}
              onStopAll={async () => {
                setStopArmed(false);
                await sendCommand("/stopall");
              }}
              onToast={setToast}
              attachFilesRef={chatAttachRef}
            />
          </>
      )}
          </div>
        </section>
      </div>
    </div>
    {deleteConfirmModal}
    <ChangelogModal
      open={changelogOpen}
      onClose={() => setChangelogOpen(false)}
    />
    <ProfileModal
      open={profileOpen}
      me={me}
      onClose={() => setProfileOpen(false)}
      onSaved={() => {
        void fetchMe()
          .then(applyMe)
          .catch(() => {
            /* 다음 갱신에서 반영 */
          });
      }}
      onToast={setToast}
    />
    </>
  );
}

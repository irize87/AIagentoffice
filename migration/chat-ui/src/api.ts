const API = "";

export type Agent = {
  id: string;
  name: string;
  description: string;
  provider: string;
  default_model: string;
  status: string;
  host_server?: string;
};

export type ChatRoom = {
  id: string;
  title: string;
  cokacdir_chat_id: number;
  created_at: string;
  agent_id: string;
  agent_name: string;
  agent_status: string;
  agent_model?: string;
};

export type ChatMessage = {
  id: number;
  role: string;
  content: string;
  created_at: string;
  cokacdir_message_id?: number;
  reply_to_prompt_id?: number | null;
  kind?: "text" | "file";
  file_id?: string;
  filename?: string;
  size?: number;
  feedback?: "like" | "dislike" | null;
  feedback_comment?: string;
};

export type MessageFeedbackRef = {
  role: "user" | "assistant";
  prompt_id?: number;
  chat_message_id?: number;
  cokacdir_message_id?: number;
};

export type MessageFeedbackPayload = MessageFeedbackRef & {
  feedback: "like" | "dislike";
  comment?: string;
};

/** JWT 만료·무효 시 — localStorage 토큰 제거 후 로그인 화면으로 */
export class AuthError extends Error {
  constructor(message = "로그인이 만료되었습니다. 다시 로그인해 주세요.") {
    super(message);
    this.name = "AuthError";
  }
}

export function isAuthError(e: unknown): e is AuthError {
  return e instanceof AuthError;
}

/** 임시·만료 비밀번호 — 서비스 API 대신 비밀번호 변경 화면으로 보낸다 */
export class PasswordChangeRequiredError extends Error {
  constructor(message = "비밀번호를 변경해야 계속 이용할 수 있습니다.") {
    super(message);
    this.name = "PasswordChangeRequiredError";
  }
}

export function isPasswordChangeRequired(e: unknown): e is PasswordChangeRequiredError {
  return e instanceof PasswordChangeRequiredError;
}

const PASSWORD_CHANGE_REQUIRED = "password_change_required";

function clearAuthToken(): void {
  localStorage.removeItem("token");
}

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("token");
  return token
    ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
    : { "Content-Type": "application/json" };
}

function errorDetail(err: unknown): string {
  const detail = (err as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string };
    if (typeof first?.msg === "string") return first.msg;
  }
  return "";
}

async function parseApiError(res: Response, fallback: string): Promise<never> {
  const err = await res.json().catch(() => ({}));
  const detail = errorDetail(err);
  if (res.status === 401) {
    clearAuthToken();
    throw new AuthError(detail || undefined);
  }
  if (res.status === 403 && detail === PASSWORD_CHANGE_REQUIRED) {
    throw new PasswordChangeRequiredError();
  }
  throw new Error(detail || fallback);
}

async function publicJson<T>(
  path: string,
  init: RequestInit | undefined,
  fallback: string
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(errorDetail(err) || fallback);
  }
  return res.json() as Promise<T>;
}

async function apiJson<T>(
  path: string,
  init: RequestInit | undefined,
  fallback: string
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers ?? {}) },
  });
  if (!res.ok) await parseApiError(res, fallback);
  return res.json() as Promise<T>;
}

export type PublicConfig = {
  service_name: string;
  org_name: string;
  support_contact: string;
  signup_mode: "approval" | "auto" | "disabled";
  consent_version: string;
};

export type PasswordPolicy = {
  min_length: number;
  max_length: number;
  required_classes: string[];
  disallow_user_id: boolean;
  history_count: number;
  max_age_days: number;
  /** 화면 안내 문구 (예: "8자 이상") */
  rules: string[];
};

export type SignupDepartment = {
  dept_id: string;
  dept_name: string;
  /** 상위 > 하위 경로 */
  path: string;
};

export type SignupOptions = {
  signup_mode: PublicConfig["signup_mode"];
  email_required: boolean;
  user_id_rule: string;
  password_policy: PasswordPolicy;
  departments: SignupDepartment[];
};

export type LoginResult = {
  access_token: string;
  user_id: string;
  user_name: string;
  dept_name: string;
  parent_dept_name?: string;
  role: "user" | "admin";
  must_change_password: boolean;
};

export type MeResponse = {
  user_id: string;
  user_name: string;
  email: string;
  dept_id: string;
  dept_name: string;
  parent_dept_name: string;
  role: "user" | "admin";
  is_admin: boolean;
  must_change_password: boolean;
  password_changed_at?: string | null;
  password_policy: PasswordPolicy;
  /** Gateway가 요청 헤더·소켓에서 판별한 클라이언트 IP */
  client_ip?: string;
  consent_agreed: boolean;
  consent_agreed_at?: string | null;
  consent_version?: string | null;
  consent_required_version: string;
};

export async function fetchPublicConfig(): Promise<PublicConfig> {
  return publicJson("/api/public/config", { method: "GET" }, "설정 조회 실패");
}

export async function fetchSignupOptions(): Promise<SignupOptions> {
  return publicJson("/api/auth/signup-options", { method: "GET" }, "가입 설정 조회 실패");
}

export async function signup(body: {
  user_id: string;
  password: string;
  user_name: string;
  email?: string;
  dept_id?: string;
}): Promise<{ user_id: string; status: "pending" | "active"; message: string }> {
  return publicJson(
    "/api/auth/signup",
    { method: "POST", body: JSON.stringify(body) },
    "회원가입 실패"
  );
}

export async function login(userId: string, password: string): Promise<LoginResult> {
  return publicJson(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ user_id: userId, password }) },
    "로그인 실패"
  );
}

/** 서버 세션 종료 — 실패해도 화면 로그아웃은 진행한다 */
export async function logoutSession(): Promise<void> {
  try {
    await fetch(`${API}/api/auth/logout`, { method: "POST", headers: authHeaders() });
  } catch {
    /* 네트워크 오류는 무시 */
  }
}

export async function fetchMe(): Promise<MeResponse> {
  return apiJson("/api/auth/me", { method: "GET" }, "사용자 정보 조회 실패");
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean }> {
  return apiJson(
    "/api/auth/password",
    {
      method: "POST",
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    },
    "비밀번호 변경 실패"
  );
}

export async function fetchDepartmentOptions(): Promise<SignupDepartment[]> {
  const res = await apiJson<{ items: SignupDepartment[] }>(
    "/api/auth/departments",
    { method: "GET" },
    "부서 목록 조회 실패"
  );
  return res.items;
}

export async function updateMyProfile(patch: {
  user_name?: string;
  email?: string;
  dept_id?: string;
}): Promise<Record<string, unknown>> {
  return apiJson(
    "/api/auth/me",
    { method: "PATCH", body: JSON.stringify(patch) },
    "내 정보 저장 실패"
  );
}

export async function submitPlatformConsent(): Promise<{
  ok: boolean;
  user_id: string;
  consent_version: string;
  agreed_at: string;
}> {
  return apiJson(
    "/api/auth/consent",
    { method: "POST" },
    "이용 동의 처리 실패"
  );
}

export type AdminSettings = {
  default_agy_model: string;
  cmd_model_enabled: boolean;
};

export async function fetchAdminSettings(): Promise<AdminSettings> {
  return apiJson("/api/admin/settings", { method: "GET" }, "설정 조회 실패");
}

export async function patchAdminSettings(
  patch: Partial<Pick<AdminSettings, "default_agy_model" | "cmd_model_enabled">>
): Promise<AdminSettings> {
  return apiJson(
    "/api/admin/settings",
    { method: "PATCH", body: JSON.stringify(patch) },
    "설정 저장 실패"
  );
}

export async function fetchAgents(): Promise<Agent[]> {
  return apiJson("/api/agents", { method: "GET" }, "모델 목록 조회 실패");
}

export async function fetchRooms(agentId?: string): Promise<ChatRoom[]> {
  const q = agentId ? `?agent_id=${agentId}` : "";
  return apiJson(`/api/rooms${q}`, { method: "GET" }, "세션 목록 조회 실패");
}

/** 가장 최근 세션 (목록 첫 항목, created_at DESC) */
export async function fetchLatestRoom(): Promise<ChatRoom | null> {
  const rooms = await fetchRooms();
  return rooms.length > 0 ? rooms[0] : null;
}

export async function createRoom(agentId: string, title: string) {
  return apiJson<{
    room_id: string;
    cokacdir_chat_id: number;
    title: string;
  }>(
    "/api/rooms",
    { method: "POST", body: JSON.stringify({ agent_id: agentId, title }) },
    "세션 생성 실패"
  );
}

/** 새 세션 Worker 초기화: /start + /model (UI 히스토리 미표시) */
export async function bootstrapRoomSession(roomId: string) {
  return apiJson<{ ok: boolean; model: string }>(
    `/api/rooms/${roomId}/bootstrap`,
    { method: "POST", body: "{}" },
    "세션 초기화 실패"
  );
}

export type RoomModelOption = {
  id: string;
  label: string;
};

export type RoomModelState = {
  session_model: string;
  label: string;
  provider: string;
  admin_provider: string;
  locked: boolean;
  lock_reason: string;
  provider_mismatch: boolean;
  mismatch_notice: string;
  catalog_pending: boolean;
  options: RoomModelOption[];
  changed?: boolean;
  notice?: string | null;
  notice_id?: number | null;
};

export async function fetchRoomModel(roomId: string): Promise<RoomModelState> {
  return apiJson(
    `/api/rooms/${roomId}/model`,
    { method: "GET" },
    "모델 정보 조회 실패"
  );
}

export async function setRoomModel(
  roomId: string,
  model: string
): Promise<RoomModelState> {
  return apiJson(
    `/api/rooms/${roomId}/model`,
    { method: "POST", body: JSON.stringify({ model }) },
    "모델 변경 실패"
  );
}

export async function deleteRoom(roomId: string) {
  return apiJson(`/api/rooms/${roomId}`, { method: "DELETE" }, "세션 삭제 실패");
}

export async function updateRoomTitle(roomId: string, title: string) {
  return apiJson<{ ok: boolean; title: string }>(
    `/api/rooms/${roomId}`,
    { method: "PATCH", body: JSON.stringify({ title }) },
    "세션 이름 변경 실패"
  );
}

export async function fetchMessages(roomId: string) {
  const data = await apiJson<{ messages: ChatMessage[] }>(
    `/api/rooms/${roomId}/messages`,
    { method: "GET" },
    "메시지 조회 실패"
  );
  return data.messages;
}

export async function postFeedback(
  roomId: string,
  body: MessageFeedbackPayload
): Promise<void> {
  await apiJson(
    `/api/rooms/${roomId}/feedback`,
    { method: "POST", body: JSON.stringify(body) },
    "피드백 저장 실패"
  );
}

export async function deleteFeedback(
  roomId: string,
  body: MessageFeedbackRef
): Promise<void> {
  await apiJson(
    `/api/rooms/${roomId}/feedback`,
    { method: "DELETE", body: JSON.stringify(body) },
    "피드백 해제 실패"
  );
}

export async function sendMessage(
  roomId: string,
  content: string,
  fileIds?: string[]
) {
  return apiJson(
    `/api/rooms/${roomId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        file_ids: fileIds ?? [],
      }),
    },
    "전송 실패"
  );
}

export async function uploadFile(
  roomId: string,
  file: File,
  options?: { defer?: boolean }
) {
  const token = localStorage.getItem("token");
  const form = new FormData();
  form.append("file", file);
  const deferQs = options?.defer ? "?defer=1" : "";
  const res = await fetch(`${API}/api/rooms/${roomId}/files${deferQs}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) await parseApiError(res, "업로드 실패");
  return res.json();
}

export function connectChatWs(
  roomId: string,
  onEvent: (data: Record<string, unknown>) => void
): WebSocket {
  const token = localStorage.getItem("token") || "";
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const host = location.host;
  const ws = new WebSocket(
    `${proto}//${host}/ws/chat?room_id=${roomId}&token=${encodeURIComponent(token)}`
  );
  ws.onmessage = (ev) => {
    try {
      onEvent(JSON.parse(ev.data));
    } catch {
      /* ignore */
    }
  };
  return ws;
}

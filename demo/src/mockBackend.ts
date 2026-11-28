import { emitToRoom } from "./demoSocket";
import { matchScenario, type DemoScenario } from "./scenarios";

type Role = "user" | "admin";

type SessionUser = {
  user_id: string;
  user_name: string;
  role: Role;
  dept_id: string;
  dept_name: string;
  parent_dept_name: string;
  email: string;
};

type Room = {
  id: string;
  title: string;
  cokacdir_chat_id: number;
  created_at: string;
  agent_id: string;
  agent_name: string;
  agent_status: string;
  agent_model: string;
  session_model: string;
};

type StoredMessage = {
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

type AdminUser = {
  user_id: string;
  user_name: string;
  email: string;
  dept_id: string;
  dept_name: string;
  parent_dept_name: string;
  role: Role;
  status: "pending" | "active" | "suspended" | "rejected";
  locked: boolean;
  locked_until: string | null;
  failed_login_count: number;
  must_change_password: boolean;
  last_login_at: string | null;
  status_reason: string;
  status_changed_by: string;
  status_changed_at: string | null;
  created_via: string;
  created_at: string;
  consent_version: string;
  consent_agreed_at: string | null;
};

type Department = {
  dept_id: string;
  dept_name: string;
  parent_id: string;
  parent_name: string;
  sort_order: number;
  is_active: boolean;
  member_count: number;
  depth: number;
  path: string;
};

const ACCOUNTS: Record<string, { password: string; user: SessionUser }> = {
  demo: {
    password: "demo",
    user: {
      user_id: "demo",
      user_name: "김데모",
      role: "user",
      dept_id: "plan",
      dept_name: "기획팀",
      parent_dept_name: "기획조정실",
      email: "demo@example.go.kr",
    },
  },
  admin: {
    password: "admin",
    user: {
      user_id: "admin",
      user_name: "관리자",
      role: "admin",
      dept_id: "info",
      dept_name: "정보팀",
      parent_dept_name: "기획조정실",
      email: "admin@example.go.kr",
    },
  },
};

const AGENTS = [
  { id: "agent-1", name: "AI AGENT 1", description: "자료조사", provider: "codex", default_model: "demo-sage", status: "online" },
  { id: "agent-2", name: "AI AGENT 2", description: "문서", provider: "agy", default_model: "demo-spark", status: "online" },
  { id: "agent-3", name: "AI AGENT 3", description: "표", provider: "opencode", default_model: "demo-prism", status: "online" },
  { id: "agent-4", name: "AI AGENT 4", description: "통계", provider: "claude", default_model: "demo-luna", status: "online" },
];

const POLICY = {
  min_length: 8,
  max_length: 128,
  required_classes: [] as string[],
  disallow_user_id: false,
  history_count: 0,
  max_age_days: 0,
  rules: ["8자 이상", "데모에서는 비밀번호를 바꾸지 않아도 됩니다"],
};

const STORE_KEY = "aioffice-demo-chat";
const nowIso = () => new Date().toISOString();

let seq = 100;
let rooms: Room[] = [];
let messages = new Map<string, StoredMessage[]>();
const jobs = new Map<string, number>();
const uploads = new Map<string, { filename: string; size: number }>();
let users = seedUsers();
let departments = seedDepartments();
let incidents = seedIncidents();

function seedUsers(): AdminUser[] {
  const stamp = "2026-11-01T01:00:00.000Z";
  return [
    userRow("demo", "김데모", "plan", "기획팀", "user", "active", stamp),
    userRow("admin", "관리자", "info", "정보팀", "admin", "active", stamp),
    userRow("pending01", "이대기", "civil", "민원팀", "user", "pending", stamp),
  ];
}

function userRow(
  id: string,
  name: string,
  deptId: string,
  deptName: string,
  role: Role,
  status: AdminUser["status"],
  created: string
): AdminUser {
  return {
    user_id: id,
    user_name: name,
    email: `${id}@example.go.kr`,
    dept_id: deptId,
    dept_name: deptName,
    parent_dept_name: "기획조정실",
    role,
    status,
    locked: false,
    locked_until: null,
    failed_login_count: 0,
    must_change_password: false,
    last_login_at: status === "active" ? created : null,
    status_reason: "",
    status_changed_by: "admin",
    status_changed_at: created,
    created_via: "demo",
    created_at: created,
    consent_version: "2026-demo",
    consent_agreed_at: status === "active" ? created : null,
  };
}

function seedDepartments(): Department[] {
  return [
    { dept_id: "office", dept_name: "기획조정실", parent_id: "", parent_name: "", sort_order: 1, is_active: true, member_count: 3, depth: 0, path: "기획조정실" },
    { dept_id: "plan", dept_name: "기획팀", parent_id: "office", parent_name: "기획조정실", sort_order: 1, is_active: true, member_count: 1, depth: 1, path: "기획조정실 > 기획팀" },
    { dept_id: "info", dept_name: "정보팀", parent_id: "office", parent_name: "기획조정실", sort_order: 2, is_active: true, member_count: 1, depth: 1, path: "기획조정실 > 정보팀" },
    { dept_id: "civil", dept_name: "민원팀", parent_id: "office", parent_name: "기획조정실", sort_order: 3, is_active: true, member_count: 1, depth: 1, path: "기획조정실 > 민원팀" },
  ];
}

function seedIncidents() {
  return [
    {
      incidentId: "inc-1",
      severity: "warning",
      status: "open",
      title: "샘플 알림 — 실제 장애가 아닙니다",
      targetType: "worker",
      targetId: "agent-3",
      lastOccurredAt: nowIso(),
    },
  ];
}

function loadChat(): void {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as { rooms: Room[]; messages: Record<string, StoredMessage[]> };
    rooms = data.rooms ?? [];
    messages = new Map(Object.entries(data.messages ?? {}));
    const ids = rooms.map((room) => room.cokacdir_chat_id);
    for (const list of messages.values()) {
      for (const message of list) ids.push(message.id, message.cokacdir_message_id ?? 0);
    }
    seq = Math.max(seq, ...ids, 100);
  } catch {
    rooms = [];
    messages = new Map();
  }
}

function saveChat(): void {
  const payload = { rooms, messages: Object.fromEntries(messages) };
  localStorage.setItem(STORE_KEY, JSON.stringify(payload));
}

function nextId(): number {
  seq += 1;
  return seq;
}

function consentKey(userId: string): string {
  return `aioffice-demo-consent:${userId}`;
}

function currentUser(headers: Headers): SessionUser | null {
  const token = (headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const account = ACCOUNTS[token];
  return account?.user ?? null;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function mePayload(user: SessionUser) {
  const agreed = localStorage.getItem(consentKey(user.user_id)) === "1";
  return {
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    dept_id: user.dept_id,
    dept_name: user.dept_name,
    parent_dept_name: user.parent_dept_name,
    role: user.role,
    is_admin: user.role === "admin",
    must_change_password: false,
    password_changed_at: "2026-11-01T00:00:00.000Z",
    password_policy: POLICY,
    client_ip: "127.0.0.1",
    consent_agreed: agreed,
    consent_agreed_at: agreed ? nowIso() : null,
    consent_version: agreed ? "2026-demo" : null,
    consent_required_version: "2026-demo",
  };
}

function modelState(room: Room) {
  return {
    session_model: room.session_model,
    label: "데모 모델",
    provider: "demo",
    admin_provider: "demo",
    locked: true,
    lock_reason: "데모에서는 모델을 바꾸지 않습니다",
    provider_mismatch: false,
    mismatch_notice: "",
    catalog_pending: false,
    options: [{ id: room.session_model, label: "데모 모델" }],
    changed: false,
    notice: null,
    notice_id: null,
  };
}

function requireUser(headers: Headers): SessionUser | Response {
  const user = currentUser(headers);
  if (!user) return json({ detail: "인증 필요" }, 401);
  return user;
}

function requireAdmin(headers: Headers): SessionUser | Response {
  const user = requireUser(headers);
  if (user instanceof Response) return user;
  if (user.role !== "admin") return json({ detail: "관리자 권한이 필요합니다" }, 403);
  return user;
}

function pushMessage(roomId: string, message: StoredMessage): void {
  const list = messages.get(roomId) ?? [];
  const idx = list.findIndex(
    (item) =>
      message.cokacdir_message_id != null &&
      item.cokacdir_message_id === message.cokacdir_message_id &&
      item.role === message.role
  );
  if (idx >= 0) list[idx] = { ...list[idx], ...message };
  else list.push(message);
  messages.set(roomId, list);
  saveChat();
}

function cumulativeChunks(text: string, size: number): string[] {
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += size) parts.push(text.slice(0, i + size));
  return parts.length > 0 ? parts : [text];
}

async function playScenario(room: Room, promptId: number, scenario: DemoScenario): Promise<void> {
  const token = nextId();
  jobs.set(room.id, token);
  const alive = () => jobs.get(room.id) === token;
  const messageId = nextId();
  const created = nowIso();
  emitToRoom(room.id, { type: "agent_working" });
  const pieces = scenario.lead
    ? [scenario.lead, ...cumulativeChunks(scenario.text, 28)]
    : cumulativeChunks(scenario.text, 36);
  for (const text of pieces) {
    if (!alive()) return;
    await wait(scenario.delayMs);
    if (!alive()) return;
    const row: StoredMessage = {
      id: messageId,
      role: "assistant",
      content: text,
      created_at: created,
      cokacdir_message_id: messageId,
      reply_to_prompt_id: promptId,
    };
    pushMessage(room.id, row);
    emitToRoom(room.id, {
      type: "assistant_message",
      message_id: messageId,
      id: messageId,
      text,
      created_at: created,
      reply_to_prompt_id: promptId,
    });
  }
  if (scenario.file && alive()) {
    await wait(scenario.delayMs);
    const fileId = `sample:${scenario.file.sample}`;
    const fileMsg: StoredMessage = {
      id: nextId(),
      role: "assistant",
      content: "",
      created_at: nowIso(),
      cokacdir_message_id: nextId(),
      reply_to_prompt_id: promptId,
      kind: "file",
      file_id: fileId,
      filename: scenario.file.filename,
      size: scenario.file.filename.length * 48,
    };
    pushMessage(room.id, fileMsg);
    emitToRoom(room.id, {
      type: "file",
      message_id: fileMsg.cokacdir_message_id,
      id: fileMsg.id,
      file_id: fileId,
      filename: scenario.file.filename,
      size: fileMsg.size,
      created_at: fileMsg.created_at,
      reply_to_prompt_id: promptId,
    });
  }
  if (!alive()) return;
  emitToRoom(room.id, { type: "assistant_done", message_id: messageId });
  emitToRoom(room.id, { type: "agent_idle" });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function dayPoints(count: number) {
  const points = [];
  const start = new Date();
  start.setDate(start.getDate() - (count - 1));
  for (let i = 0; i < count; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const label = date.toISOString().slice(0, 10);
    points.push({
      time: date.toISOString(),
      date: label,
      total: 20 + (i % 5) * 3,
      success: 18 + (i % 4),
      failed: i % 3,
      p95Ms: 800 + i * 15,
      prompts: 20 + (i % 5) * 3,
      successRatePct: 92,
      dau: 6 + (i % 3),
      penetrationPct: 40,
      logins: 8,
      roomsCreated: 2,
      positiveRatePct: 88,
      p95LatencyMs: 900,
    });
  }
  return points;
}

async function readJson(init: RequestInit | undefined): Promise<Record<string, unknown>> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function statusSummary() {
  return {
    status: "up",
    system: "up",
    db: { postgres: { status: "up" } },
    agents_status: "up",
    mcps_status: "up",
    agents: AGENTS.map((agent) => ({
      agent_id: agent.id,
      name: agent.name,
      provider: agent.provider,
      character_state: "idle",
      ws_connected: true,
      queue_depth: 0,
      active_streams: 0,
      active_users: 1,
      active_user_ws: 1,
      today_prompts: 4,
    })),
    model_scores: {},
  };
}

async function route(url: URL, init: RequestInit | undefined, headers: Headers): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = (init?.method ?? "GET").toUpperCase();
  const body = await readJson(init);

  if (path === "/api/public/config" && method === "GET") {
    return json({
      service_name: "AI Agent Office",
      org_name: "시연용",
      support_contact: "데모 담당",
      signup_mode: "approval",
      consent_version: "2026-demo",
    });
  }
  if (path === "/api/auth/signup-options" && method === "GET") {
    return json({
      signup_mode: "approval",
      email_required: false,
      user_id_rule: "영문 소문자로 시작, 3~32자",
      password_policy: POLICY,
      departments: departments.map((d) => ({ dept_id: d.dept_id, dept_name: d.dept_name, path: d.path })),
    });
  }
  if (path === "/api/auth/signup" && method === "POST") {
    const userId = String(body.user_id ?? "");
    if (!userId || users.some((u) => u.user_id === userId)) {
      return json({ detail: "이미 있는 아이디이거나 형식이 맞지 않습니다" }, 400);
    }
    users.push(userRow(userId, String(body.user_name ?? userId), String(body.dept_id ?? "plan"), "기획팀", "user", "pending", nowIso()));
    return json({ user_id: userId, status: "pending", message: "가입 신청을 접수했습니다. 데모에서는 새로고침하면 처음 명단으로 돌아갑니다." });
  }
  if (path === "/api/auth/login" && method === "POST") {
    const userId = String(body.user_id ?? "").trim();
    const account = ACCOUNTS[userId];
    if (!account || account.password !== String(body.password ?? "")) {
      return json({ detail: "아이디 또는 비밀번호가 올바르지 않습니다. 데모 계정은 demo/demo, admin/admin 입니다." }, 401);
    }
    return json({
      access_token: userId,
      user_id: account.user.user_id,
      user_name: account.user.user_name,
      dept_name: account.user.dept_name,
      parent_dept_name: account.user.parent_dept_name,
      role: account.user.role,
      must_change_password: false,
    });
  }
  if (path === "/api/auth/logout" && method === "POST") return json({ ok: true });

  const user = requireUser(headers);
  if (user instanceof Response) return user;

  if (path === "/api/auth/me" && method === "GET") return json(mePayload(user));
  if (path === "/api/auth/me" && method === "PATCH") {
    if (typeof body.user_name === "string") user.user_name = body.user_name;
    if (typeof body.email === "string") user.email = body.email;
    return json(mePayload(user));
  }
  if (path === "/api/auth/password" && method === "POST") return json({ ok: true });
  if (path === "/api/auth/consent" && method === "POST") {
    localStorage.setItem(consentKey(user.user_id), "1");
    return json({ ok: true, user_id: user.user_id, consent_version: "2026-demo", agreed_at: nowIso() });
  }
  if (path === "/api/auth/departments" && method === "GET") {
    return json({ items: departments.map((d) => ({ dept_id: d.dept_id, dept_name: d.dept_name, path: d.path })) });
  }
  if (path === "/api/status/summary" && method === "GET") return json(statusSummary());
  if (path === "/api/agents" && method === "GET") return json(AGENTS);
  if (path === "/api/rooms" && method === "GET") {
    const agentId = url.searchParams.get("agent_id");
    const list = rooms
      .filter((room) => !agentId || room.agent_id === agentId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return json(list);
  }
  if (path === "/api/rooms" && method === "POST") {
    const agent = AGENTS.find((item) => item.id === String(body.agent_id ?? "")) ?? AGENTS[0];
    const room: Room = {
      id: `room-${nextId()}`,
      title: String(body.title ?? "새 대화"),
      cokacdir_chat_id: nextId(),
      created_at: nowIso(),
      agent_id: agent.id,
      agent_name: agent.name,
      agent_status: "online",
      agent_model: agent.default_model,
      session_model: agent.default_model,
    };
    rooms.push(room);
    messages.set(room.id, []);
    saveChat();
    return json({ room_id: room.id, cokacdir_chat_id: room.cokacdir_chat_id, title: room.title });
  }

  const roomMatch = path.match(/^\/api\/rooms\/([^/]+)(?:\/(.+))?$/);
  if (roomMatch) {
    const room = rooms.find((item) => item.id === decodeURIComponent(roomMatch[1]));
    if (!room) return json({ detail: "세션 없음" }, 404);
    const action = roomMatch[2] ?? "";
    if (!action && method === "DELETE") {
      rooms = rooms.filter((item) => item.id !== room.id);
      messages.delete(room.id);
      saveChat();
      return json({ ok: true });
    }
    if (!action && method === "PATCH") {
      room.title = String(body.title ?? room.title);
      saveChat();
      return json({ ok: true, title: room.title });
    }
    if (action === "bootstrap" && method === "POST") return json({ ok: true, model: room.session_model });
    if (action === "model" && method === "GET") return json(modelState(room));
    if (action === "model" && method === "POST") {
      return json({ ...modelState(room), notice: "데모에서는 모델이 고정되어 있습니다.", notice_id: nextId() });
    }
    if (action === "messages" && method === "GET") return json({ messages: messages.get(room.id) ?? [] });
    if (action === "messages" && method === "POST") {
      const content = String(body.content ?? "");
      if (content.startsWith("/stop")) {
        jobs.set(room.id, nextId());
        emitToRoom(room.id, { type: "assistant_done" });
        emitToRoom(room.id, { type: "agent_idle" });
        return json({ ok: true });
      }
      const promptId = nextId();
      const userMsg: StoredMessage = {
        id: promptId,
        role: "user",
        content,
        created_at: nowIso(),
      };
      pushMessage(room.id, userMsg);
      emitToRoom(room.id, {
        type: "user_message_ack",
        prompt_id: promptId,
        content,
        created_at: userMsg.created_at,
      });
      const fileIds = Array.isArray(body.file_ids) ? body.file_ids.map(String) : [];
      for (const fileId of fileIds) {
        const meta = uploads.get(fileId);
        const fileMsgId = nextId();
        const createdAt = nowIso();
        pushMessage(room.id, {
          id: fileMsgId,
          role: "user",
          content: "",
          created_at: createdAt,
          kind: "file",
          file_id: fileId,
          filename: meta?.filename ?? "첨부파일",
          size: meta?.size ?? 0,
        });
        emitToRoom(room.id, {
          type: "user_file_ack",
          prompt_id: fileMsgId,
          file_id: fileId,
          filename: meta?.filename ?? "첨부파일",
          size: meta?.size ?? 0,
          created_at: createdAt,
        });
      }
      if (!content.startsWith("/model")) {
        const scenario = matchScenario(content);
        void playScenario(room, promptId, scenario);
      }
      return json({ ok: true, prompt_id: promptId });
    }
    if (action === "feedback" && method === "POST") return json({ ok: true });
    if (action === "feedback" && method === "DELETE") return json({ ok: true });
    if (action === "files" && method === "POST") {
      let filename = "첨부파일";
      let size = 0;
      if (init?.body instanceof FormData) {
        const file = init.body.get("file");
        if (file instanceof File) {
          filename = file.name || filename;
          size = file.size;
        }
      }
      const fileId = `upload-${nextId()}`;
      uploads.set(fileId, { filename, size });
      return json({ file_id: fileId, filename, size });
    }
  }

  const fileMatch = path.match(/^\/api\/files\/([^/]+)$/);
  if (fileMatch && method === "GET") {
    const fileId = decodeURIComponent(fileMatch[1]);
    if (fileId.startsWith("sample:")) {
      const name = fileId.slice("sample:".length);
      const base = import.meta.env.BASE_URL || "/";
      const prefix = base.endsWith("/") ? base : `${base}/`;
      const res = await nativeFetch(`${prefix}samples/${encodeURIComponent(name)}`);
      if (!res.ok) return json({ detail: "샘플 파일 없음" }, 404);
      const blob = await res.blob();
      return new Response(blob, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    return new Response("데모에서 올린 첨부입니다. 내용은 저장하지 않았습니다.\n", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const admin = requireAdmin(headers);
  if (admin instanceof Response) return admin;
  return adminRoute(path, method, url, body);
}

function adminRoute(path: string, method: string, url: URL, body: Record<string, unknown>): Response {
  if (path === "/api/admin/overview/realtime") {
    return json({
      overallStatus: "healthy",
      activeIncidents: incidents.filter((item) => item.status !== "resolved").length,
      successRate5m: 98.4,
      queueDepth: 0,
      p95TotalLatencyMs: 860,
      updatedAt: nowIso(),
    });
  }
  if (path === "/api/admin/overview/trends") return json({ points: dayPoints(7) });
  if (path === "/api/admin/overview/service-map") {
    return json({
      nodes: [
        { id: "ui", label: "화면", status: "healthy" },
        { id: "gateway", label: "데모 로직", status: "healthy" },
        { id: "worker", label: "에이전트", status: "healthy" },
        { id: "mcp", label: "업무 도구", status: "healthy" },
      ],
    });
  }
  if (path === "/api/admin/incidents" && method === "GET") return json({ items: incidents });
  const incidentAction = path.match(/^\/api\/admin\/incidents\/([^/]+)\/(acknowledge|resolve|dismiss)$/);
  if (incidentAction && method === "POST") {
    const item = incidents.find((row) => row.incidentId === incidentAction[1]);
    if (item && incidentAction[2] === "acknowledge") item.status = "acknowledged";
    if (item && incidentAction[2] === "resolve") item.status = "resolved";
    if (item && incidentAction[2] === "dismiss") incidents = incidents.filter((row) => row !== item);
    return json({ ok: true });
  }
  if (path === "/api/admin/workers" && method === "GET") {
    return json({
      summary: { registered: 4, connected: 4, activeJobs: 0, queueDepth: 0 },
      workers: AGENTS.map((agent) => ({
        workerId: agent.id,
        name: agent.name,
        provider: agent.provider,
        connectionStatus: "connected",
        status: "idle",
        activeJobs: 0,
        queueDepth: 0,
        todayRequests: 3,
      })),
    });
  }
  if (/^\/api\/admin\/workers\/[^/]+\/probe$/.test(path)) return json({ ok: true, status: "connected" });
  if (path === "/api/admin/mcp" && method === "GET") {
    const names = ["법령", "한글 문서", "공공데이터", "통계", "엑셀"];
    return json({
      status: "up",
      summary: { active_count: names.length, connected_agents: 4, total_agents: 4 },
      mcps: names.map((name) => ({
        name,
        display_name: name,
        description: "데모에서는 호출하지 않습니다",
        scope: "all",
        enabled: true,
        status: "up",
        calls_30m: 2,
        success_rate_30m: 1,
        avg_latency_ms: 120,
        last_call_at: nowIso(),
        agents_configured: 4,
        agents_connected: 4,
      })),
    });
  }
  if (path === "/api/admin/mcp/probe-all") return json({ status: "up", results: [] });
  if (/^\/api\/admin\/mcp\/[^/]+\/probe$/.test(path)) {
    return json({ status: "up", agents_ok: [{ name: "세이지" }], agents_fail: [], agents_total: 4 });
  }
  if (/^\/api\/admin\/mcp\/[^/]+$/.test(path)) return json({ status: "up", description: "데모 항목" });
  if (path === "/api/admin/feedback/summary") {
    return json({
      total: 12,
      positiveRate: 83,
      likes: 10,
      dislikes: 2,
      withComment: 3,
      byAgent: [
        { agentName: "세이지", likes: 4, dislikes: 0 },
        { agentName: "스파크", likes: 3, dislikes: 1 },
      ],
    });
  }
  if (path === "/api/admin/feedback") {
    return json({
      items: [
        { id: "fb-1", createdAt: nowIso(), feedback: "like", userName: "김데모", agentName: "세이지", comment: "예시가 분명했습니다" },
      ],
    });
  }
  if (path === "/api/admin/audit-logs") {
    return json({
      items: [
        { id: "aud-1", createdAt: nowIso(), actorId: "admin", action: "demo.view", ip: "127.0.0.1", detail: { note: "데모 감사 로그" } },
      ],
    });
  }
  if (path === "/api/admin/usage-cost") {
    return json({
      status: "healthy",
      fetched_at: nowIso(),
      stored_at: nowIso(),
      usd_krw_rate: 1380,
      summary: { today_usd: 0, month_usd: 12.4, prev_month_usd: 10.1 },
      providers: [
        { id: "codex", label: "Codex", character_name: "세이지", month_usd: 4.2, prev_month_usd: 3.1, month_tokens: 120000, top_models: ["demo"] },
      ],
      daily: dayPoints(7).map((point) => ({ date: point.date, total_usd: 0.4, total_tokens: 8000, agents: ["세이지"] })),
    });
  }
  if (path === "/api/admin/analytics/summary") {
    return json({ dau: 8, penetrationPct: 42, eligibleUsers: 19, wau7d: 14, mau30d: 18, promptsTotal: 126, successRatePct: 96, positiveFeedbackPct: 83, promptDeltaPct: 6 });
  }
  if (path.includes("/analytics/adoption/trends") || path.includes("/analytics/volume/trends") || path.includes("/analytics/quality/trends")) {
    return json({ points: dayPoints(14) });
  }
  if (path === "/api/admin/analytics/departments") {
    return json({
      items: [
        { parentDeptId: "office", parentDeptName: "기획조정실", activeUsers: 3, prompts: 40, sessions: 12, positiveRatePct: 90 },
      ],
    });
  }
  if (path === "/api/admin/analytics/heatmap") {
    const cells = [{ dow: 1, hour: 10, prompts: 6 }, { dow: 2, hour: 14, prompts: 4 }];
    return json({ cells, maxPrompts: 6 });
  }
  if (path === "/api/admin/analytics/recompute") return json({ ok: true });
  if (path === "/api/admin/model-performance") {
    return json({
      updated_at: nowIso(),
      status: "done",
      judge_provider: "demo",
      judge_detail: "고정된 예시 점수",
      error: null,
      models: AGENTS.map((agent, index) => ({
        id: agent.default_model,
        label: agent.name,
        provider: agent.provider,
        scores: { speed: 70 + index, research: 80, reasoning: 75, coding: 68, cost: 60, security: 72 },
      })),
    });
  }
  if (path === "/api/admin/usage-quota" && method === "GET") {
    return json({
      period: "month",
      token_limit_total: 2000000,
      token_limit_claude: 500000,
      token_limit_codex: 500000,
      token_limit_agy: 500000,
      cost_limit_krw: 1000000,
      prices: { "demo-sage": { input: 1, output: 2, cache_write: 0, cache_read: 0 } },
    });
  }
  if (path === "/api/admin/usage-quota" && method === "PUT") return json(body);
  if (path === "/api/admin/character-models" && method === "GET") {
    return json({
      provider_options: [
        { value: "codex", label: "Codex" },
        { value: "agy", label: "Antigravity" },
        { value: "opencode", label: "OpenCode" },
        { value: "claude", label: "Claude" },
      ],
      characters: AGENTS.map((agent, index) => ({
        agent_id: agent.id,
        sort_order: index + 1,
        character_name: ["세이지", "스파크", "프리즘", "루나"][index],
        agent_name: agent.name,
        default_model: agent.default_model,
        provider: agent.provider,
        status: "online",
      })),
    });
  }
  if (path === "/api/admin/character-models" && method === "PATCH") {
    return adminRoute("/api/admin/character-models", "GET", url, body);
  }
  if (path === "/api/admin/settings") return json({ default_agy_model: "demo", cmd_model_enabled: false });
  if (path === "/api/admin/users" && method === "GET") {
    const status = url.searchParams.get("status");
    const role = url.searchParams.get("role");
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const items = users.filter((item) => {
      if (status && item.status !== status) return false;
      if (role && item.role !== role) return false;
      if (q && !`${item.user_id} ${item.user_name} ${item.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const counts = { pending: 0, active: 0, suspended: 0, rejected: 0 };
    for (const item of users) counts[item.status] += 1;
    return json({ items, total: items.length, page: 1, page_size: 50, status_counts: counts, consent_required_version: "2026-demo" });
  }
  if (path === "/api/admin/users" && method === "POST") {
    const created = userRow(String(body.user_id ?? `user${nextId()}`), String(body.user_name ?? "신규"), String(body.dept_id ?? "plan"), "기획팀", (body.role as Role) || "user", "active", nowIso());
    users.push(created);
    return json({ user: created, temp_password: "Demo-temp-1234" });
  }
  if (path.includes("/users/import")) {
    return json({ dry_run: url.searchParams.get("dry_run") === "true", total_rows: 0, valid: 0, created: 0, skipped: [], errors: [], credentials: [] });
  }
  const userAction = path.match(/^\/api\/admin\/users\/([^/]+)(?:\/(status|unlock|reset-password))?$/);
  if (userAction) {
    const target = users.find((item) => item.user_id === decodeURIComponent(userAction[1]));
    if (!target) return json({ detail: "회원 없음" }, 404);
    if (method === "DELETE") {
      users = users.filter((item) => item !== target);
      return json({ ok: true });
    }
    if (userAction[2] === "status" && typeof body.status === "string") target.status = body.status as AdminUser["status"];
    if (userAction[2] === "unlock") target.locked = false;
    if (userAction[2] === "reset-password") return json({ user_id: target.user_id, user_name: target.user_name, temp_password: "Demo-temp-1234" });
    if (method === "PATCH") {
      if (typeof body.user_name === "string") target.user_name = body.user_name;
      if (typeof body.role === "string") target.role = body.role as Role;
    }
    return json(target);
  }
  if (path === "/api/admin/departments" && method === "GET") return json({ items: departments });
  if (path === "/api/admin/departments" && method === "POST") {
    const created: Department = {
      dept_id: String(body.dept_id ?? `d${nextId()}`),
      dept_name: String(body.dept_name ?? "새 부서"),
      parent_id: String(body.parent_id ?? ""),
      parent_name: "",
      sort_order: Number(body.sort_order ?? 9),
      is_active: true,
      member_count: 0,
      depth: body.parent_id ? 1 : 0,
      path: String(body.dept_name ?? "새 부서"),
    };
    departments.push(created);
    return json(created);
  }
  const deptAction = path.match(/^\/api\/admin\/departments\/([^/]+)$/);
  if (deptAction && method === "PATCH") {
    const target = departments.find((item) => item.dept_id === decodeURIComponent(deptAction[1]));
    if (!target) return json({ detail: "부서 없음" }, 404);
    if (typeof body.dept_name === "string") target.dept_name = body.dept_name;
    return json(target);
  }
  if (deptAction && method === "DELETE") {
    departments = departments.filter((item) => item.dept_id !== decodeURIComponent(deptAction[1]));
    return json({ ok: true });
  }
  if (path.includes("/departments/import")) {
    return json({ dry_run: true, total_rows: 0, created: 0, updated: 0, to_create: 0, to_update: 0, errors: [] });
  }
  if (path.includes("import-template")) {
    return new Response("user_id,user_name\n", { headers: { "Content-Type": "text/csv; charset=utf-8" } });
  }
  if (path === "/api/admin/storage") {
    return json({
      status: "healthy",
      fetched_at: nowIso(),
      stored_at: nowIso(),
      disk: { path: "demo", total_bytes: 100 * 1024 ** 3, free_bytes: 70 * 1024 ** 3, used_bytes: 30 * 1024 ** 3, free_ratio: 0.7 },
      database: { total_bytes: 50 * 1024 ** 2 },
      categories: [{ id: "upload", label: "업로드", kind: "file", bytes: 12 * 1024 ** 2, files: 4, path_hint: "demo" }],
      cleanup_categories: [{ id: "upload", label: "업로드" }],
    });
  }
  if (path.includes("/storage/cleanup")) return json({ ok: true, bytes: 0, files: 0 });
  return json({ ok: true, items: [], points: [], message: "데모에는 이 조작의 상세 화면이 없습니다" });
}

let nativeFetch: typeof window.fetch = window.fetch.bind(window);

export function installDemoFetch(): void {
  loadChat();
  nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
      return nativeFetch(input, init);
    }
    if (init?.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const headers = new Headers(init?.headers);
    if (input instanceof Request) {
      input.headers.forEach((value, key) => {
        if (!headers.has(key)) headers.set(key, value);
      });
    }
    return route(url, init, headers);
  };
}

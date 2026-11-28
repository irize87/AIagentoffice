const API = "";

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

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = errorDetail(err) || `요청 실패 (${res.status})`;
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchOverviewRealtime() {
  return apiJson<Record<string, unknown>>("/api/admin/overview/realtime");
}

export async function fetchOverviewTrends(days = 7) {
  return apiJson<{ points: Array<Record<string, unknown>> }>(
    `/api/admin/overview/trends?days=${days}`
  );
}

export async function fetchServiceMap() {
  return apiJson<{ nodes: Array<{ id: string; label: string; status: string }> }>(
    "/api/admin/overview/service-map"
  );
}

export async function fetchIncidents(page = 1) {
  return apiJson<{
    items: Array<Record<string, unknown>>;
    total: number;
  }>(`/api/admin/incidents?page=${page}`);
}

export async function acknowledgeIncident(id: string) {
  return apiJson(`/api/admin/incidents/${id}/acknowledge`, { method: "POST" });
}

export async function resolveIncident(id: string, resolution_note: string) {
  return apiJson(`/api/admin/incidents/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify({ resolution_note }),
  });
}

export async function dismissIncident(id: string) {
  return apiJson(`/api/admin/incidents/${id}/dismiss`, { method: "POST" });
}

export async function fetchWorkers() {
  return apiJson<{
    workers: Array<Record<string, unknown>>;
    summary: Record<string, number>;
  }>("/api/admin/workers");
}

export async function probeWorker(workerId: string) {
  return apiJson(`/api/admin/workers/${workerId}/probe`, { method: "POST" });
}

export async function fetchMcps() {
  return apiJson<{
    status: string;
    mcps: Array<Record<string, unknown>>;
    summary?: {
      active_count: number;
      connected_agents: number;
      total_agents: number;
    };
  }>("/api/admin/mcp");
}

export async function probeMcp(mcpId: string) {
  return apiJson<{
    status: string;
    mcp?: string;
    agents_ok?: Array<Record<string, unknown>>;
    agents_fail?: Array<Record<string, unknown>>;
    agents_total?: number;
  }>(`/api/admin/mcp/${mcpId}/probe`, { method: "POST" });
}

export async function probeAllMcps() {
  return apiJson<{
    status: string;
    results: Array<Record<string, unknown>>;
  }>("/api/admin/mcp/probe-all", { method: "POST" });
}

export async function fetchMcpDetail(mcpId: string) {
  return apiJson<Record<string, unknown>>(`/api/admin/mcp/${mcpId}`);
}

export async function fetchFeedbackSummary(days = 30) {
  return apiJson<Record<string, unknown>>(`/api/admin/feedback/summary?days=${days}`);
}

export async function fetchFeedbackList(params?: {
  days?: number;
  feedback?: "like" | "dislike";
  page?: number;
}) {
  const q = new URLSearchParams();
  if (params?.days) q.set("days", String(params.days));
  if (params?.feedback) q.set("feedback", params.feedback);
  if (params?.page) q.set("page", String(params.page));
  return apiJson<{
    items: Array<Record<string, unknown>>;
    total: number;
  }>(`/api/admin/feedback?${q}`);
}

export async function fetchAuditLogs(page = 1) {
  return apiJson<{
    items: Array<Record<string, unknown>>;
    total: number;
  }>(`/api/admin/audit-logs?page=${page}`);
}

export async function fetchUsageCost() {
  return apiJson<Record<string, unknown>>("/api/admin/usage-cost");
}

export async function refreshUsageCost() {
  return apiJson<Record<string, unknown>>("/api/admin/usage-cost/refresh", {
    method: "POST",
  });
}

export async function fetchAnalyticsSummary(days = 7) {
  return apiJson<Record<string, unknown>>(`/api/admin/analytics/summary?days=${days}`);
}

export async function fetchAnalyticsAdoption(days = 30) {
  return apiJson<{ points: Array<Record<string, unknown>>; eligibleUsers: number }>(
    `/api/admin/analytics/adoption/trends?days=${days}`
  );
}

export async function fetchAnalyticsVolume(days = 30) {
  return apiJson<{ points: Array<Record<string, unknown>> }>(
    `/api/admin/analytics/volume/trends?days=${days}`
  );
}

export async function fetchAnalyticsQuality(days = 30) {
  return apiJson<{ points: Array<Record<string, unknown>> }>(
    `/api/admin/analytics/quality/trends?days=${days}`
  );
}

export async function fetchAnalyticsDepartments(days = 30) {
  return apiJson<{ items: Array<Record<string, unknown>> }>(
    `/api/admin/analytics/departments?days=${days}`
  );
}

export async function fetchAnalyticsHeatmap() {
  return apiJson<{
    cells: Array<{ dow: number; hour: number; prompts: number }>;
    maxPrompts: number;
  }>("/api/admin/analytics/heatmap");
}

export async function recomputeAnalytics(days = 7) {
  return apiJson<Record<string, unknown>>("/api/admin/analytics/recompute", {
    method: "POST",
    body: JSON.stringify({ days }),
  });
}

export function formatKst(iso: string | null | undefined): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  } catch {
    return iso;
  }
}

export type ProviderOption = { value: string; label: string };

export type CharacterModelItem = {
  agent_id: string;
  sort_order: number;
  character_name: string;
  agent_name: string;
  default_model: string;
  provider: string;
  status: string;
};

export type CharacterModelsResponse = {
  characters: CharacterModelItem[];
  provider_options: ProviderOption[];
};

export type ModelAbilityScores = {
  speed: number;
  research: number;
  reasoning: number;
  coding: number;
  cost: number;
  security: number;
};

export type ModelPerformanceRow = {
  id: string;
  label: string;
  provider: string;
  scores: ModelAbilityScores;
  tags?: string[];
};

export type ModelPerformanceResponse = {
  updated_at: string | null;
  status: "idle" | "running" | "done" | "error" | string;
  judge_provider: string | null;
  judge_detail: string | null;
  error: string | null;
  models: ModelPerformanceRow[];
};

export async function fetchModelPerformance() {
  return apiJson<ModelPerformanceResponse>("/api/admin/model-performance");
}

export async function calculateModelPerformance() {
  return apiJson<ModelPerformanceResponse>("/api/admin/model-performance/calculate", {
    method: "POST",
    body: "{}",
  });
}

export type ModelPrice = {
  input: number;
  output: number;
  cache_write: number;
  cache_read: number;
};

export type UsageQuota = {
  period: "day" | "week" | "month" | "year" | string;
  token_limit_total: number;
  token_limit_claude: number;
  token_limit_codex: number;
  token_limit_agy: number;
  cost_limit_krw: number;
  prices: Record<string, ModelPrice>;
};

export async function fetchUsageQuota() {
  return apiJson<UsageQuota>("/api/admin/usage-quota");
}

export async function saveUsageQuota(body: UsageQuota) {
  return apiJson<UsageQuota>("/api/admin/usage-quota", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function fetchCharacterModels() {
  return apiJson<CharacterModelsResponse>("/api/admin/character-models");
}

export async function patchCharacterModels(
  models: Array<{ agent_id: string; default_model: string }>
) {
  return apiJson<CharacterModelsResponse>("/api/admin/character-models", {
    method: "PATCH",
    body: JSON.stringify({ models }),
  });
}

// --- 회원 관리 ---------------------------------------------------------------

export type UserStatus = "pending" | "active" | "suspended" | "rejected";
export type UserRole = "user" | "admin";

export type AdminUser = {
  user_id: string;
  user_name: string;
  email: string;
  dept_id: string;
  dept_name: string;
  parent_dept_name: string;
  role: UserRole;
  status: UserStatus;
  locked: boolean;
  locked_until: string | null;
  failed_login_count: number;
  must_change_password: boolean;
  last_login_at: string | null;
  status_reason: string;
  status_changed_by: string;
  status_changed_at: string | null;
  created_via: string;
  created_at: string | null;
  consent_version: string;
  consent_agreed_at: string | null;
};

export type AdminUserList = {
  items: AdminUser[];
  total: number;
  page: number;
  page_size: number;
  status_counts: Record<UserStatus, number>;
  consent_required_version: string;
};

export type TempCredential = { user_id: string; user_name?: string; temp_password: string };

export type ImportIssue = { line: number; user_id?: string; dept_id?: string; message: string };

export type UserImportResult = {
  dry_run: boolean;
  total_rows: number;
  valid: number;
  created: number;
  skipped: ImportIssue[];
  errors: ImportIssue[];
  credentials: TempCredential[];
};

export type DeptImportResult = {
  dry_run: boolean;
  total_rows: number;
  created: number;
  updated: number;
  to_create: number;
  to_update: number;
  errors: ImportIssue[];
};

async function apiUpload<T>(path: string, file: File): Promise<T> {
  const token = localStorage.getItem("token");
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(errorDetail(err) || `업로드 실패 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

/** 인증이 필요한 파일(CSV 양식 등) 내려받기 */
export async function downloadAdminFile(path: string, filename: string): Promise<void> {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(errorDetail(err) || "다운로드 실패");
  }
  saveBlob(await res.blob(), filename);
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function fetchAdminUsers(params: {
  status?: UserStatus | "";
  role?: UserRole | "";
  dept_id?: string;
  q?: string;
  page?: number;
}) {
  const q = new URLSearchParams();
  if (params.status) q.set("status", params.status);
  if (params.role) q.set("role", params.role);
  if (params.dept_id) q.set("dept_id", params.dept_id);
  if (params.q) q.set("q", params.q);
  if (params.page) q.set("page", String(params.page));
  const qs = q.toString();
  return apiJson<AdminUserList>(`/api/admin/users${qs ? `?${qs}` : ""}`);
}

export async function createAdminUser(body: {
  user_id: string;
  user_name: string;
  email?: string;
  dept_id?: string;
  role: UserRole;
}) {
  return apiJson<{ user: AdminUser; temp_password: string }>("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateAdminUser(
  userId: string,
  patch: { user_name?: string; email?: string; dept_id?: string; role?: UserRole }
) {
  return apiJson<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function changeAdminUserStatus(
  userId: string,
  action: "approve" | "reject" | "suspend" | "activate",
  reason?: string
) {
  return apiJson<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
    method: "POST",
    body: JSON.stringify({ action, reason: reason || null }),
  });
}

export async function unlockAdminUser(userId: string) {
  return apiJson<AdminUser>(`/api/admin/users/${encodeURIComponent(userId)}/unlock`, {
    method: "POST",
  });
}

export async function resetAdminUserPassword(userId: string) {
  return apiJson<TempCredential>(
    `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
    { method: "POST" }
  );
}

export async function deleteAdminUser(userId: string) {
  return apiJson<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function importAdminUsers(file: File, dryRun: boolean) {
  return apiUpload<UserImportResult>(`/api/admin/users/import?dry_run=${dryRun}`, file);
}

// --- 부서 관리 ---------------------------------------------------------------

export type AdminDepartment = {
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

export async function fetchAdminDepartments(includeInactive = true) {
  const res = await apiJson<{ items: AdminDepartment[] }>(
    `/api/admin/departments?include_inactive=${includeInactive}`
  );
  return res.items;
}

export async function createAdminDepartment(body: {
  dept_id?: string;
  dept_name: string;
  parent_id?: string;
  sort_order?: number;
}) {
  return apiJson<AdminDepartment>("/api/admin/departments", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateAdminDepartment(
  deptId: string,
  patch: { dept_name?: string; parent_id?: string | null; sort_order?: number; is_active?: boolean }
) {
  return apiJson<AdminDepartment>(`/api/admin/departments/${encodeURIComponent(deptId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteAdminDepartment(deptId: string) {
  return apiJson<{ ok: boolean }>(`/api/admin/departments/${encodeURIComponent(deptId)}`, {
    method: "DELETE",
  });
}

export async function importAdminDepartments(file: File, dryRun: boolean) {
  return apiUpload<DeptImportResult>(`/api/admin/departments/import?dry_run=${dryRun}`, file);
}

export async function fetchStorage() {
  return apiJson<Record<string, unknown>>("/api/admin/storage");
}

export async function refreshStorage() {
  return apiJson<Record<string, unknown>>("/api/admin/storage/refresh", {
    method: "POST",
  });
}

export async function previewStorageCleanup(days: 7 | 30, categories: string[]) {
  return apiJson<Record<string, unknown>>("/api/admin/storage/cleanup/preview", {
    method: "POST",
    body: JSON.stringify({ days, categories }),
  });
}

export async function runStorageCleanup(days: 7 | 30, categories: string[]) {
  return apiJson<Record<string, unknown>>("/api/admin/storage/cleanup", {
    method: "POST",
    body: JSON.stringify({ days, categories }),
  });
}

import { useEffect, useState, type ComponentType } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Building2,
  ClipboardList,
  GaugeCircle,
  HardDrive,
  Radar,
  Plug,
  Settings as SettingsIcon,
  SlidersHorizontal,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useBranding } from "../branding";
import { AuditPage } from "./pages/AuditPage";
import { DepartmentsPage } from "./pages/DepartmentsPage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { IncidentsPage } from "./pages/IncidentsPage";
import { McpPage } from "./pages/McpPage";
import { ModelPerformancePage } from "./pages/ModelPerformancePage";
import { OverviewPage } from "./pages/OverviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StoragePage } from "./pages/StoragePage";
import { UsageCostPage } from "./pages/UsageCostPage";
import { UsageQuotaPage } from "./pages/UsageQuotaPage";
import { UsageAnalyticsPage } from "./pages/UsageAnalyticsPage";
import { UsersPage } from "./pages/UsersPage";
import { WorkersPage } from "./pages/WorkersPage";

export type AdminTab =
  | "overview"
  | "usage"
  | "cost"
  | "storage"
  | "incidents"
  | "workers"
  | "mcp"
  | "settings"
  | "usage-quota"
  | "model-performance"
  | "feedback"
  | "audit"
  | "users"
  | "departments";

type IconType = ComponentType<{ size?: number | string; className?: string }>;

type TabDef = { id: AdminTab; label: string; icon: IconType };

const NAV_GROUPS: { title: string; tabs: TabDef[] }[] = [
  {
    title: "운영",
    tabs: [
      { id: "overview", label: "운영 현황", icon: GaugeCircle },
      { id: "incidents", label: "알림·장애", icon: AlertTriangle },
      { id: "workers", label: "에이전트·워커", icon: Bot },
      { id: "mcp", label: "MCP 연동", icon: Plug },
    ],
  },
  {
    title: "관리",
    tabs: [
      { id: "usage", label: "이용성과", icon: BarChart3 },
      { id: "feedback", label: "품질 피드백", icon: ClipboardList },
      { id: "cost", label: "이용금액", icon: Wallet },
      { id: "usage-quota", label: "사용량 한도", icon: SlidersHorizontal },
      { id: "storage", label: "저장공간", icon: HardDrive },
      { id: "settings", label: "설정", icon: SettingsIcon },
      { id: "model-performance", label: "모델 성능", icon: Radar },
    ],
  },
  {
    title: "회원·보안",
    tabs: [
      { id: "users", label: "회원 관리", icon: Users },
      { id: "departments", label: "부서 관리", icon: Building2 },
      { id: "audit", label: "감사 로그", icon: ShieldCheck },
    ],
  },
];

const TABS: TabDef[] = NAV_GROUPS.flatMap((g) => g.tabs);

type Props = {
  onBack: () => void;
};

export function AdminLayout({ onBack }: Props) {
  const { service_name: serviceName, org_name: orgName } = useBranding();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [refreshKey, setRefreshKey] = useState(0);
  const [autoSec, setAutoSec] = useState(30);

  useEffect(() => {
    if (autoSec <= 0) return;
    const t = window.setInterval(() => setRefreshKey((k) => k + 1), autoSec * 1000);
    return () => window.clearInterval(t);
  }, [autoSec]);

  const selectTab = (next: AdminTab) => {
    setTab(next);
  };

  const activeTab = TABS.find((t) => t.id === tab);
  const activeGroup = NAV_GROUPS.find((g) => g.tabs.some((t) => t.id === tab));

  return (
    <div className="admin-layout admin-v2-layout">
      <aside className="admin-sidebar admin-v2-sidebar">
        <div className="admin-v2-brand">
          <span className="admin-v2-brand-logo" aria-hidden>
            <Bot size={20} />
          </span>
          <span className="admin-v2-brand-text">
            <strong>AI Agent 운영센터</strong>
            <span className="admin-v2-brand-sub">
              {orgName ? `${orgName} · ${serviceName}` : serviceName}
            </span>
          </span>
        </div>
        <nav className="admin-v2-nav">
          {NAV_GROUPS.map((group) => (
            <section key={group.title} className="admin-v2-nav-section">
              <div className="admin-v2-nav-group">{group.title}</div>
              {group.tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`admin-tab admin-v2-tab${tab === t.id ? " is-active" : ""}`}
                    onClick={() => selectTab(t.id)}
                  >
                    <Icon size={16} className="admin-v2-tab-icon" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </section>
          ))}
        </nav>
        <button type="button" className="btn-secondary admin-v2-back" onClick={onBack}>
          ← 사용자 화면
        </button>
      </aside>
      <main className="admin-content admin-v2-content">
        <div className="admin-v2-topbar">
          <div className="admin-v2-topbar-heading">
            {activeGroup && (
              <span className="admin-v2-breadcrumb">{activeGroup.title}</span>
            )}
            <h2 className="admin-v2-page-title">
              {activeTab && (
                <activeTab.icon size={20} className="admin-v2-page-title-icon" />
              )}
              {activeTab?.label}
            </h2>
          </div>
          <div className="admin-v2-topbar-actions">
            <label className="admin-v2-refresh">
              자동 갱신
              <select
                value={autoSec}
                onChange={(e) => setAutoSec(Number(e.target.value))}
              >
                <option value={10}>10초</option>
                <option value={30}>30초</option>
                <option value={60}>1분</option>
                <option value={0}>수동</option>
              </select>
            </label>
            <button
              type="button"
              className="btn-primary admin-v2-refresh-btn"
              onClick={() => setRefreshKey((k) => k + 1)}
            >
              지금 갱신
            </button>
          </div>
        </div>
        {tab === "overview" && <OverviewPage refreshKey={refreshKey} />}
        {tab === "usage" && <UsageAnalyticsPage refreshKey={refreshKey} />}
        {tab === "cost" && <UsageCostPage refreshKey={refreshKey} />}
        {tab === "usage-quota" && <UsageQuotaPage refreshKey={refreshKey} />}
        {tab === "storage" && <StoragePage refreshKey={refreshKey} />}
        {tab === "incidents" && <IncidentsPage refreshKey={refreshKey} />}
        {tab === "workers" && <WorkersPage refreshKey={refreshKey} />}
        {tab === "mcp" && <McpPage refreshKey={refreshKey} />}
        {tab === "settings" && <SettingsPage refreshKey={refreshKey} />}
        {tab === "model-performance" && (
          <ModelPerformancePage refreshKey={refreshKey} />
        )}
        {tab === "feedback" && <FeedbackPage refreshKey={refreshKey} />}
        {tab === "users" && <UsersPage refreshKey={refreshKey} />}
        {tab === "departments" && <DepartmentsPage refreshKey={refreshKey} />}
        {tab === "audit" && <AuditPage refreshKey={refreshKey} />}
      </main>
    </div>
  );
}

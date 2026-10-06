"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock3,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings2,
  UsersRound,
  X,
} from "lucide-react";
import { ApiClientError, clearTokens, getAccessToken, getCurrentUser, login, refreshAccessToken, storeLoginEmail } from "@/lib/api/client";
import { ProjectWorkspace } from "@/components/project-workspace";
import { PeopleWorkspace } from "@/components/people-workspace";
import { WorkWorkspace } from "@/components/work-workspace";
import { AutomationWorkspace } from "@/components/automation-workspace";
import { CommunicationsWorkspace } from "@/components/communications-workspace";
import type { User } from "@/types/api";

const scheduleRows = [
  { title: "Morning pulse · Support", detail: "WhatsApp · Every weekday at 09:00", status: "Active", next: "Today, 09:00", tone: "green" },
  { title: "Project Apollo check-in", detail: "WhatsApp · Every 2 hours", status: "Active", next: "Today, 11:30", tone: "green" },
  { title: "Friday closeout", detail: "WhatsApp · Friday at 16:30", status: "Paused", next: "Oct 02, 16:30", tone: "amber" },
];

const activityRows = [
  { label: "Message delivered", detail: "Morning pulse · Support", time: "8 min ago", icon: CheckCircle2, tone: "green" },
  { label: "Schedule paused", detail: "Friday closeout", time: "42 min ago", icon: CircleDashed, tone: "amber" },
  { label: "Worker opted in", detail: "Ada Lovelace", time: "1 hr ago", icon: UsersRound, tone: "blue" },
];

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<"overview" | "projects" | "people" | "work" | "schedules" | "messages" | "activity" | "settings">("overview");

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      if (!getAccessToken()) {
        if (active) setCheckingSession(false);
        return;
      }
      try {
        const currentUser = await getCurrentUser();
        if (active) setUser(currentUser);
      } catch {
        const refreshed = await refreshAccessToken();
        if (refreshed && active) {
          try {
            setUser(await getCurrentUser());
          } catch {
            clearTokens();
          }
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    restoreSession();
    return () => { active = false; };
  }, []);

  if (checkingSession) return <div className="session-loading"><div className="loading-mark">W</div><span>Restoring workspace</span></div>;
  if (!user) return <LoginScreen onAuthenticated={setUser} />;

  return (
    <div className="app-frame">
      <aside className={`sidebar ${sidebarOpen ? "" : "sidebar-collapsed"} ${mobileNavOpen ? "mobile-visible" : ""}`}>
        <div className="brand-row"><div className="brand-mark">W</div>{sidebarOpen && <span className="brand-name">workpulse<span>.</span></span>}<button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}><X size={18} /></button></div>
        {sidebarOpen && <div className="workspace-selector"><span className="workspace-selector-label">WORKSPACE</span><button type="button" className="workspace-switcher" aria-label="Workspace options for Northstar Studio" aria-haspopup="menu" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen((open) => !open)}><span className="workspace-dot" /><span className="workspace-name">Northstar Studio</span><ChevronDown size={15} /></button>{workspaceMenuOpen && <div className="workspace-menu" role="menu" aria-label="Workspace options"><span className="workspace-menu-label">ACTIVE WORKSPACE</span><strong>Northstar Studio</strong><button type="button" role="menuitem" onClick={() => { setActiveSection("projects"); setWorkspaceMenuOpen(false); }}>Manage projects <FolderKanban size={14} /></button></div>}</div>}
        <nav className="main-nav" aria-label="Primary navigation">
          <NavItem active={activeSection === "overview"} icon={LayoutDashboard} label="Overview" expanded={sidebarOpen} onClick={() => { setActiveSection("overview"); setMobileNavOpen(false); }} />
          <NavItem active={activeSection === "projects"} icon={FolderKanban} label="Projects" expanded={sidebarOpen} onClick={() => { setActiveSection("projects"); setMobileNavOpen(false); }} />
          <NavItem active={activeSection === "schedules"} icon={CalendarClock} label="Schedules" expanded={sidebarOpen} onClick={() => { setActiveSection("schedules"); setMobileNavOpen(false); }} />
          <NavItem active={activeSection === "messages"} icon={MessageSquareText} label="Messages" expanded={sidebarOpen} onClick={() => { setActiveSection("messages"); setMobileNavOpen(false); }} />
          <NavItem active={activeSection === "work"} icon={ListTodo} label="Work" expanded={sidebarOpen} onClick={() => { setActiveSection("work"); setMobileNavOpen(false); }} />
          <NavItem active={activeSection === "people"} icon={UsersRound} label="Workers" expanded={sidebarOpen} onClick={() => { setActiveSection("people"); setMobileNavOpen(false); }} />
        </nav>
        <div className="nav-divider" />
        <nav className="main-nav" aria-label="Secondary navigation"><NavItem active={activeSection === "activity"} icon={Activity} label="Activity" expanded={sidebarOpen} onClick={() => { setActiveSection("activity"); setMobileNavOpen(false); }} /><NavItem active={activeSection === "settings"} icon={Settings2} label="Settings" expanded={sidebarOpen} onClick={() => { setActiveSection("settings"); setMobileNavOpen(false); }} /></nav>
        <div className="sidebar-footer">{sidebarOpen && <><div className="footer-label">WORKSPACE HEALTH</div><div className="health-line"><span className="health-dot" />All systems operational</div></>}</div>
      </aside>
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <main className={`main-content ${sidebarOpen ? "" : "main-expanded"}`}>
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button><button className="icon-button desktop-collapse" aria-label="Toggle navigation" onClick={() => setSidebarOpen(!sidebarOpen)}>{sidebarOpen ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}</button><div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{sectionLabel(activeSection)}</strong></div><div className="topbar-actions"><button className="icon-button" aria-label="Search" onClick={() => setActiveSection("messages")}><Search size={18} /></button><div className="user-menu"><div className="avatar">{user.email.slice(0, 2).toUpperCase()}</div><div className="user-copy"><strong>{user.email.split("@")[0]}</strong><span>Administrator</span></div><button className="icon-button" aria-label="Sign out" onClick={() => { clearTokens(); setUser(null); }}><LogOut size={17} /></button></div></div></header>
        {activeSection === "projects" ? <ProjectWorkspace user={user} /> : activeSection === "people" ? <PeopleWorkspace user={user} /> : activeSection === "work" ? <WorkWorkspace user={user} /> : activeSection === "schedules" ? <AutomationWorkspace user={user} /> : activeSection === "messages" ? <CommunicationsWorkspace user={user} /> : activeSection === "activity" ? <ActivityWorkspace onOpenMessages={() => setActiveSection("messages")} /> : activeSection === "settings" ? <SettingsWorkspace user={user} onSignOut={() => { clearTokens(); setUser(null); }} /> : <div className="content-wrap"><div className="page-heading"><div><p className="eyebrow">THURSDAY · OCTOBER 1, 2026</p><h1>Good morning, {user.email.split("@")[0]}.</h1><p className="heading-subtitle">Here&apos;s the pulse of your communication workspace.</p></div><button className="primary-button" onClick={() => setActiveSection("schedules")}><Plus size={17} />New schedule</button></div>
          <section className="metric-grid" aria-label="Workspace summary"><Metric label="Messages sent" value="1,284" delta="18.4%" note="vs. last 30 days" icon={MessageSquareText} tone="coral" /><Metric label="Delivery rate" value="96.8%" delta="2.1%" note="vs. last 30 days" icon={CheckCircle2} tone="green" /><Metric label="Active workers" value="84" delta="6" note="new this month" icon={UsersRound} tone="blue" /><Metric label="Next scheduled" value="09:00" delta="Today" note="Morning pulse · Support" icon={Clock3} tone="amber" /></section>
          <section className="dashboard-grid"><div className="panel schedule-panel"><div className="panel-heading"><div><p className="panel-kicker">AUTOMATION</p><h2>Upcoming schedules</h2></div><button className="text-button" onClick={() => setActiveSection("schedules")}>View all <ArrowUpRight size={15} /></button></div><div className="schedule-list">{scheduleRows.map((row) => <div className="schedule-row" key={row.title}><div className={`status-icon ${row.tone}`}><CalendarClock size={17} /></div><div className="schedule-copy"><strong>{row.title}</strong><span>{row.detail}</span></div><span className={`status-pill ${row.tone}`}>{row.status}</span><div className="next-run"><span>NEXT RUN</span><strong>{row.next}</strong></div><button className="row-more" aria-label={`Open ${row.title}`} onClick={() => setActiveSection("schedules")}><ArrowUpRight size={16} /></button></div>)}</div></div><div className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">LIVE FEED</p><h2>Recent activity</h2></div><button className="icon-button" aria-label="Open activity" onClick={() => setActiveSection("activity")}><ArrowUpRight size={17} /></button></div><div className="activity-list">{activityRows.map((item) => { const Icon = item.icon; return <div className="activity-row" key={item.label}><div className={`activity-icon ${item.tone}`}><Icon size={16} /></div><div><strong>{item.label}</strong><span>{item.detail}</span></div><time>{item.time}</time></div>; })}</div><div className="activity-footer"><span className="live-indicator" />Live updates enabled</div></div></section>
          <section className="insight-strip"><div className="insight-icon"><AlertCircle size={19} /></div><div><strong>Delivery is trending up.</strong><span>Your 96.8% delivery rate is 2.1% higher than the previous 30 days.</span></div><button className="text-button" onClick={() => setActiveSection("messages")}>View report <ArrowUpRight size={15} /></button></section>
        </div>}
      </main>
    </div>
  );
}

function sectionLabel(section: "overview" | "projects" | "people" | "work" | "schedules" | "messages" | "activity" | "settings") { return { overview: "Overview", projects: "Projects", people: "Workers", work: "Work", schedules: "Schedules", messages: "Messages", activity: "Activity", settings: "Settings" }[section]; }
function NavItem({ active, icon: Icon, label, expanded, onClick }: { active?: boolean; icon: typeof LayoutDashboard; label: string; expanded: boolean; onClick?: () => void }) { return <button className={`nav-item ${active ? "nav-active" : ""}`} aria-current={active ? "page" : undefined} onClick={onClick}><Icon size={19} /><span className={expanded ? "" : "sr-only"}>{label}</span>{active && expanded && <span className="nav-active-mark" />}</button>; }
function Metric({ label, value, delta, note, icon: Icon, tone }: { label: string; value: string; delta: string; note: string; icon: typeof MessageSquareText; tone: string }) { return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={18} /></div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><div className="metric-meta"><span className={`metric-delta ${tone}`}>{delta}</span><span>{note}</span></div></div>; }

function ActivityWorkspace({ onOpenMessages }: { onOpenMessages: () => void }) {
  return <div className="content-wrap"><div className="page-heading"><div><p className="eyebrow">WORKSPACE ACTIVITY</p><h1>Activity</h1><p className="heading-subtitle">Review the latest changes across your communication workspace.</p></div><button className="secondary-button" onClick={onOpenMessages}><MessageSquareText size={16} />Open messages</button></div><section className="panel activity-panel"><div className="panel-heading"><div><p className="panel-kicker">RECENT EVENTS</p><h2>Workspace feed</h2></div><span className="live-indicator" /></div><div className="activity-list">{activityRows.map((item) => { const Icon = item.icon; return <div className="activity-row" key={item.label}><div className={`activity-icon ${item.tone}`}><Icon size={16} /></div><div><strong>{item.label}</strong><span>{item.detail}</span></div><time>{item.time}</time></div>; })}</div></section></div>;
}

function SettingsWorkspace({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  return <div className="content-wrap settings-page"><div className="page-heading"><div><p className="eyebrow">WORKSPACE SETTINGS</p><h1>Settings</h1><p className="heading-subtitle">Review your account and workspace access.</p></div></div><section className="panel"><div className="panel-heading"><div><p className="panel-kicker">ACCOUNT</p><h2>{user.email}</h2></div><span className="status-pill green">Administrator</span></div><div className="settings-summary"><div><span>Organization</span><strong>{user.organizationId}</strong></div><div><span>Account status</span><strong>{user.status}</strong></div><div><span>Access role</span><strong>{user.role}</strong></div></div><div className="panel-heading"><div><p className="panel-kicker">SESSION</p><h2>Secure access</h2></div><button className="secondary-button" onClick={onSignOut}><LogOut size={15} />Sign out</button></div></section></div>;
}

function LoginScreen({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); setLoading(true); setError(""); try { await login(email, password); storeLoginEmail(email); onAuthenticated(await getCurrentUser()); } catch (caught) { setError(caught instanceof ApiClientError ? caught.message : "Sign in failed. Check your connection and credentials."); } finally { setLoading(false); } }
  return <main className="auth-page"><div className="auth-rail"><div className="brand-row"><div className="brand-mark">W</div><span className="brand-name">workpulse<span>.</span></span></div><div className="auth-rail-copy"><p className="eyebrow">OPERATIONS WORKSPACE</p><h1>Keep every pulse moving.</h1><p>One focused place for schedules, workers, and the messages that connect them.</p></div><div className="auth-rail-note"><span className="health-dot" />Secure workspace access</div></div><div className="auth-card-wrap"><form className="auth-card" onSubmit={handleSubmit}><div className="mobile-auth-brand"><div className="brand-mark">W</div><span className="brand-name">workpulse<span>.</span></span></div><p className="eyebrow">WELCOME BACK</p><h2>Sign in to WorkPulse</h2><p className="auth-subtitle">Use your administrator account to continue.</p><label>Email address<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" required placeholder="you@company.com" /></label><label>Password<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" required placeholder="Enter your password" /></label>{error && <div className="form-error"><AlertCircle size={16} />{error}</div>}<button className="primary-button auth-submit" disabled={loading}>{loading ? "Signing in…" : "Continue"}<ArrowUpRight size={17} /></button><p className="auth-footnote">Access is managed by your WorkPulse organization administrator.</p></form></div></main>;
}

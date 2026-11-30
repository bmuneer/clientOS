"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { Badge, Button, Icon, Modal } from "./ui";
import dynamic from "next/dynamic";
const WorkspacePages = dynamic(() => import("./workspace-pages"), {
  loading: () => (
    <div className="skeleton" role="status" aria-label="Loading workspace" />
  ),
});
const Sections = dynamic(() => import("./sections"), {
  loading: () => (
    <div className="skeleton" role="status" aria-label="Loading section" />
  ),
});
const MissionControl = dynamic(() => import("./mission-control"), {
  loading: () => (
    <div className="skeleton" role="status" aria-label="Loading mission control" />
  ),
});
const sectionNames = new Set([
  "settings",
  "integrations",
  "approvals",
  "knowledge",
  "analytics",
  "meetings",
  "calendar",
  "tasks",
  "proposals",
]);
const canRenderSection = (section: string) => sectionNames.has(section);
export const navigation = [
  {
    label: "CORE",
    items: [
      ["", "Overview", "overview-home"],
      ["discovery", "Discover", "search-discover"],
      ["leads", "Leads", "users-leads"],
      ["opportunities", "Opportunities", "opportunities-binoculars"],
      ["pipeline", "Pipeline", "analytics-bars"],
    ],
  },
  {
    label: "AUTOMATION",
    items: [
      ["agents", "AI Agents", "ai-sparkles"],
      ["mission-control", "Mission Control", "workflow-nodes"],
      ["workflows", "Workflows", "layers"],
      ["campaigns", "Campaigns", "send-outreach"],
      ["inbox", "Inbox", "inbox-tray"],
      ["approvals", "Approvals", "approval-check-circle"],
    ],
  },
  {
    label: "RESOURCES",
    items: [
      ["proposals", "Proposals", "proposal-document"],
      ["catalog", "Catalog", "catalog-box"],
      ["knowledge", "Knowledge", "knowledge-book"],
      ["meetings", "Calendar", "calendar"],
    ],
  },
  {
    label: "PLATFORM",
    items: [
      ["analytics", "Analytics", "analytics-bars"],
      ["integrations", "Integrations", "integrations-plug"],
      ["settings/workspace", "Settings", "settings-gear"],
    ],
  },
];
export default function AppShell({ segments }: { segments: string[] }) {
  const router = useRouter();
  const section = segments[0] || "";
  const [user, setUser] = useState<any>(null),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false),
    [search, setSearch] = useState(false),
    [query, setQuery] = useState(""),
    [workspace, setWorkspace] = useState(false),
    [loggingOut, setLoggingOut] = useState(false),
    [badges, setBadges] = useState<Record<string, number>>({});
  useEffect(() => {
    api("/auth/me")
      .then((d) => setUser(d.user))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace("/sign-in");
        else setError(e.message);
      });
  }, [router]);
  useEffect(() => {
    const refresh = () => {
      api("/auth/me")
        .then((d) => setUser(d.user))
        .catch(() => {});
    };
    window.addEventListener("clientos:settings-updated", refresh);
    return () =>
      window.removeEventListener("clientos:settings-updated", refresh);
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    api<{ statuses?: Record<string, Record<string, number>> }>("/dashboard")
      .then((d) => {
        if (!active) return;
        setBadges({
          inbox: d.statuses?.inbox?.Unread ?? 0,
          approvals: d.statuses?.approvals?.Pending ?? 0,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, segments.join("/")]);
  useEffect(() => {
    setMenu(false);
  }, [segments.join("/")]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, []);
  if (error)
    return (
      <main className="route-error">
        <h1>We couldn’t reach your workspace.</h1>
        <p>{error}</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
        <Link href="/">Back to home</Link>
      </main>
    );
  if (!user)
    return (
      <main className="route-error" role="status">
        <span className="spinner" />
        <p>Opening your workspace…</p>
      </main>
    );
  const name = user.name || "Your profile";
  const initials = name
    .split(" ")
    .map((s: string) => s[0])
    .slice(0, 2)
    .join("");
  const demo = Boolean(
    user.demo || user.email?.endsWith("@demo.clientos.invalid"),
  );
  const ssiDemo = demo && user.email?.startsWith("ssi-");
  const workspaceName =
    user.workspace_name || user.workspace?.name || "My workspace";
  const navItems = navigation.flatMap((g) => g.items);
  const label =
    navItems.find(
      (i) => i[0] === section || i[0].startsWith(section + "/"),
    )?.[1] ||
    section.replaceAll("-", " ") ||
    "Overview";
  const logout = async () => {
    setLoggingOut(true);
    try {
      await api("/auth/logout", { method: "POST" });
      router.replace("/sign-in");
    } catch (e) {
      setError((e as Error).message);
      setLoggingOut(false);
    }
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <Link href="/app" className="brand">
          <span className="brand-mark" />
          ClientOS
        </Link>
        <button
          aria-label="Close navigation"
          className="icon-button mobile-close"
          onClick={() => setMenu(false)}
        >
          <Icon name="close" />
        </button>
        <button className="workspace-select" onClick={() => setWorkspace(true)}>
          <Icon name="layers" />
          {workspaceName}
          <Icon name="chevron-down" size={15} />
        </button>
        <nav aria-label="Workspace navigation" className="nav-groups">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="section-label">{group.label}</div>
              {group.items.map(([path, title, icon]) => (
                <Link
                  key={path}
                  href={`/app${path ? "/" + path : ""}`}
                  className={`nav-link ${section === path || (path === "settings/workspace" && section === "settings") ? "active" : ""}`}
                  aria-current={section === path ? "page" : undefined}
                >
                  <Icon name={icon} />
                  <span>{title}</span>
                  {badges[path] > 0 && (
                    <span
                      className="nav-count"
                      aria-label={`${badges[path]} ${path === "inbox" ? "unread" : "pending"}`}
                    >
                      {badges[path]}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <Link className="profile-link" href="/app/settings/profile">
            <span className="avatar big">{initials}</span>
            <strong>{name.split(" ")[0]}</strong>
            <Icon name="chevron-down" size={14} />
          </Link>
          <small>
            {demo
              ? "Demo workspace · Sample data"
              : `${user.role || "Member"} · Workspace access`}
          </small>
          {!ssiDemo && <div className="usage-track">
            <span style={{ width: demo ? "65%" : "0%" }} />
          </div>}
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenu(true)}
          >
            <Icon name="more-menu" />
          </button>
          <div className="breadcrumbs">
            {section === "mission-control" ? (
              <>
                <Link href="/app" aria-label={`${workspaceName} home`}>
                  <Icon name="overview-home" size={15} />
                </Link>
                <Icon name="chevron-right" size={13} />
                <Link href="/app/agents">AI Agents</Link>
              </>
            ) : (
              <Link href="/app">{workspaceName}</Link>
            )}
            <Icon name="chevron-right" size={13} />
            <strong>{label}</strong>
            {segments.length > 1 && (
              <>
                <Icon name="chevron-right" size={13} />
                <span>
                  {section === "settings"
                    ? segments[1].replaceAll("-", " ")
                    : "Details"}
                </span>
              </>
            )}
          </div>
          <button className="global-search" onClick={() => setSearch(true)}>
            <Icon name="search-discover" size={18} />
            <span>Search anything</span>
            <kbd>⌘ K</kbd>
          </button>
          {demo && <Badge>Demo workspace</Badge>}
          <Link
            href="/app/notifications"
            className="icon-button notification"
            aria-label="Notifications"
          >
            <Icon name="notification-bell" size={23} />
          </Link>
          <Link
            href="/app/settings/profile"
            className="avatar"
            aria-label="Your profile"
          >
            {initials}
          </Link>
        </header>
        <main className="app-content" id="main-content">
          {ssiDemo && section === "leads" && !segments[1] && (
            <Link className="btn btn-primary" href="/app/workflows">Open SSI prospecting workflow →</Link>
          )}
          <div>
            {section === "mission-control" && !ssiDemo ? (
              <MissionControl />
            ) : canRenderSection(section) ? (
              <Sections
                key={segments.join("/")}
                section={section}
                segments={segments}
              />
            ) : (
              <WorkspacePages
                key={segments.join("/")}
                section={section}
                segments={segments}
                user={user}
              />
            )}
          </div>
          <footer className="app-footer">
            <span>
              <Icon name="shield-security" size={15} />
              Human oversight. Every step of the way.
            </span>
            <span>
              {demo
                ? "Demo workspace · Sample data"
                : "ClientOS · Your workspace"}
            </span>
          </footer>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {[
          ["", "Home", "overview-home"],
          ["leads", "Leads", "users-leads"],
          ["inbox", "Inbox", "email-envelope"],
          ["approvals", "Approvals", "approval-check-circle"],
        ].map(([p, n, i]) => (
          <Link
            key={p}
            href={"/app" + (p ? "/" + p : "")}
            className={section === p ? "active" : ""}
          >
            <Icon name={i} size={23} />
            {n}
          </Link>
        ))}
        <button onClick={() => setMenu(true)}>
          <Icon name="more-menu" size={23} />
          More
        </button>
      </nav>
      {search && (
        <Modal title="Find your next step" onClose={() => setSearch(false)}>
          <div className="search-field">
            <Icon name="search-discover" />
            <input
              aria-label="Search pages"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspace pages…"
            />
          </div>
          <div className="search-results">
            {navItems
              .filter((i) => i[1].toLowerCase().includes(query.toLowerCase()))
              .map(([path, title, icon]) => (
                <Link
                  key={path}
                  onClick={() => setSearch(false)}
                  href={"/app" + (path ? "/" + path : "")}
                >
                  <Icon name={icon} />
                  {title}
                  <Icon name="arrow-right" size={16} />
                </Link>
              ))}
            {query && (
              <Link
                href={`/app/leads?q=${encodeURIComponent(query)}`}
                onClick={() => setSearch(false)}
              >
                <Icon name="users-leads" />
                Search leads for “{query}”<Icon name="arrow-right" size={16} />
              </Link>
            )}
          </div>
        </Modal>
      )}
      {workspace && (
        <Modal title="Your workspace" onClose={() => setWorkspace(false)}>
          <div className="notice">
            <Icon name="layers" />
            <span>
              <strong>{workspaceName}</strong>
              <br />
              {user.role} access{demo ? " · Isolated demo workspace" : ""}
            </span>
          </div>
          <p>
            You are signed in as {name}. Workspace data is isolated from other
            accounts.
          </p>
          <div className="form-actions">
            <Link
              className="btn btn-secondary"
              href="/app/settings/workspace"
              onClick={() => setWorkspace(false)}
            >
              Workspace settings
            </Link>
            <Button variant="secondary" onClick={logout} disabled={loggingOut}>
              {loggingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

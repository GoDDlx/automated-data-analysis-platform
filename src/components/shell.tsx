"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Badge, Button, Icon, Modal, ToastProvider, cn } from "./ui";
import { api } from "@/lib/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  organisation: string | null;
}

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "gauge" as const },
  { href: "/datasets", label: "Datasets", icon: "layers" as const },
  { href: "/datasets/upload", label: "Upload data", icon: "upload" as const },
  { href: "/reports", label: "Reports", icon: "doc" as const },
];

export function AppShell({ user, children, breadcrumb }: { user: SessionUser; children: ReactNode; breadcrumb?: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [logoutPrompt, setLogoutPrompt] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => setOpen(false), [pathname]);

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const links = user.role === "admin" ? [...NAV, { href: "/admin", label: "Admin", icon: "shield" as const }, { href: "/profile", label: "Profile", icon: "user" as const }] : [...NAV, { href: "/profile", label: "Profile", icon: "user" as const }];

  function requestLogout() {
    setLogoutError("");
    setLogoutPrompt(true);
  }

  async function logout() {
    setBusy(true);
    setLogoutError("");
    try {
      await api("/api/auth/logout", { method: "POST" });
      window.location.replace("/login");
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Unable to sign out. Please try again.");
      setBusy(false);
    }
  }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-ink-900">
        <div className="pointer-events-none fixed inset-0 grid-backdrop opacity-[0.35]" aria-hidden="true" />
        <div className="pointer-events-none fixed -left-40 top-[-12rem] h-[26rem] w-[26rem] rounded-full bg-signal/8 blur-[110px]" aria-hidden="true" />
        <div className="pointer-events-none fixed right-[-10rem] top-[20%] h-[22rem] w-[22rem] rounded-full bg-sky/8 blur-[120px]" aria-hidden="true" />

        <div className="relative flex min-h-screen">
          {/* Sidebar (desktop) */}
          <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line-soft bg-ink-950/70 backdrop-blur lg:flex">
            <Brand />
            <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label="Primary">
              {links.map((link) => {
                const active = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(link.href));
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors",
                      active ? "bg-signal/12 text-signal" : "text-mist-400 hover:bg-white/5 hover:text-mist-100",
                    )}
                  >
                    <Icon name={link.icon} className="h-4 w-4 shrink-0" />
                    <span className="font-medium">{link.label}</span>
                    {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-signal" /> : null}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-line-soft p-3">
              <div className="surface-flat flex items-center gap-2.5 px-2.5 py-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-signal/80 to-sky/70 text-[11px] font-bold text-ink-950">{initials}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-mist-100">{user.name}</p>
                  <p className="truncate text-[10px] text-mist-500">{user.email}</p>
                </div>
                <button onClick={requestLogout} disabled={busy} className="rounded-md p-1.5 text-mist-500 transition-colors hover:bg-white/6 hover:text-rose" aria-label="Sign out" title="Sign out">
                  <Icon name="logout" className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between px-1">
                <Badge tone={user.role === "admin" ? "violet" : "neutral"}>{user.role === "admin" ? "Administrator" : "Analyst"}</Badge>
                <span className="text-[10px] text-mist-600">v1.0</span>
              </div>
            </div>
          </aside>

          {/* Mobile drawer */}
          {open ? (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={() => setOpen(false)} />
              <aside className="animate-rise absolute left-0 top-0 flex h-full w-[264px] flex-col border-r border-line bg-ink-950">
                <Brand />
                <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
                  {links.map((link) => {
                    const active = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(link.href));
                    return (
                      <Link key={link.href} href={link.href} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm", active ? "bg-signal/12 text-signal" : "text-mist-300 hover:bg-white/5")}>
                        <Icon name={link.icon} className="h-4 w-4" />
                        {link.label}
                      </Link>
                    );
                  })}
                </nav>
                <div className="border-t border-line p-3">
                  <Button variant="danger" size="sm" className="w-full" icon="logout" onClick={requestLogout} loading={busy}>
                    Sign out
                  </Button>
                </div>
              </aside>
            </div>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line-soft bg-ink-900/85 px-4 py-3 backdrop-blur lg:px-7">
              <button className="rounded-md p-1.5 text-mist-300 hover:bg-white/6 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
                <Icon name="grid" className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">{breadcrumb}</div>
              <Link href="/datasets/upload" className="hidden sm:block">
                <Button size="sm" icon="upload">New upload</Button>
              </Link>
            </header>
            <main className="flex-1 px-4 py-6 lg:px-7 lg:py-8">
              <div className="mx-auto w-full max-w-[1400px]">{children}</div>
            </main>
            <footer className="border-t border-line-soft px-4 py-5 text-[11px] text-mist-600 lg:px-7">
              <div className="mx-auto flex max-w-[1400px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span>InsightForge — Final Year Computer Science Project · Automated data analysis platform</span>
                <span className="num">Next.js · PostgreSQL · Drizzle · hand-written analytics engine</span>
              </div>
            </footer>
          </div>
        </div>
      </div>
      <Modal
        open={logoutPrompt}
        onClose={() => {
          if (!busy) setLogoutPrompt(false);
        }}
        title="Sign out?"
        footer={
          <>
            <Button variant="outline" onClick={() => setLogoutPrompt(false)} disabled={busy}>Cancel</Button>
            <Button variant="danger" icon="logout" onClick={logout} loading={busy}>Sign out</Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-mist-300">
          You will be signed out of this device and need to sign in again to access your account.
        </p>
        {logoutError ? <p className="mt-3 text-sm text-rose" role="alert">{logoutError}</p> : null}
      </Modal>
    </ToastProvider>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 border-b border-line-soft px-4 py-4">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950">
        <Icon name="spark" className="h-4.5 w-4.5" strokeWidth={2.1} />
      </span>
      <span className="min-w-0">
        <span className="heading block truncate text-[15px] font-bold leading-tight text-mist-50">InsightForge</span>
        <span className="block truncate text-[10px] uppercase tracking-[0.18em] text-mist-500">analysis platform</span>
      </span>
    </Link>
  );
}

export function PageHeading({ title, description, actions, badge }: { title: string; description?: string; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="heading text-xl font-bold text-mist-50 sm:text-2xl">{title}</h1>
          {badge}
        </div>
        {description ? <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-mist-400">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

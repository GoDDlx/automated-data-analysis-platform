"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, formatDateTime, timeAgo } from "@/lib/client";
import { AppShell, PageHeading, type SessionUser } from "@/components/shell";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Icon, Input, Modal, ProgressBar, Stat, Textarea, Toggle, cn, useToast } from "@/components/ui";
import { shortNumber } from "@/lib/client";

/* --------------------------------------------------------------- reports */

interface ReportListItem {
  id: string;
  title: string;
  summary: string | null;
  createdAt: string;
  datasetId: string;
  datasetName: string;
}

export function ReportsView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ReportListItem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const result = await api<{ reports: ReportListItem[] }>("/api/reports");
      setReports(result.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function remove() {
    if (!pending) return;
    setBusy(true);
    try {
      await api(`/api/reports/${pending.id}`, { method: "DELETE" });
      toast.push("Report deleted.", "signal");
      setPending(null);
      await load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Delete failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell user={user} breadcrumb={<Crumb title="Reports" subtitle={`${reports.length} saved`} />}>
      <PageHeading title="Report library" description="Every generated report is stored with its sections, charts and metrics. Open one to read it on screen or print/save it as a PDF." actions={<Button variant="outline" size="sm" icon="refresh" onClick={() => void load()}>Refresh</Button>} />

      {error ? <Alert tone="rose">{error}</Alert> : null}

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="surface-flat h-40 animate-pulse-soft" />)}</div>
      ) : reports.length === 0 ? (
        <Card>
          <EmptyState
            icon="doc"
            title="No reports generated yet"
            description="Open any analysed dataset and use the Report tab. The document assembles metadata, quality audit, statistics, correlations, charts, algorithm results, findings and the performance evaluation."
            action={<Link href="/datasets"><Button size="sm" icon="layers">Go to datasets</Button></Link>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {reports.map((report) => (
            <Card key={report.id} className="flex flex-col transition-colors hover:border-signal/40">
              <div className="flex-1 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="heading truncate text-[13.5px] font-semibold text-mist-50">{report.title}</h3>
                    <p className="num mt-0.5 text-[10.5px] text-mist-500">{report.datasetName} · {formatDateTime(report.createdAt)}</p>
                  </div>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-ink-850 text-signal"><Icon name="doc" className="h-4 w-4" /></span>
                </div>
                <p className="mt-2.5 line-clamp-3 text-[11.5px] leading-relaxed text-mist-400">{report.summary}</p>
              </div>
              <div className="flex items-center gap-2 border-t border-line-soft px-4 py-3">
                <Link href={`/reports/${report.id}`} className="flex-1"><Button size="sm" className="w-full" icon="arrow">Open report</Button></Link>
                <Link href={`/datasets/${report.datasetId}`}><Button size="sm" variant="outline" icon="table">Dataset</Button></Link>
                <Button size="sm" variant="ghost" icon="trash" className="hover:text-rose" aria-label="Delete report" onClick={() => setPending(report)} />
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={Boolean(pending)} onClose={() => setPending(null)} title="Delete report" footer={<><Button variant="ghost" size="sm" onClick={() => setPending(null)}>Cancel</Button><Button variant="danger" size="sm" icon="trash" loading={busy} onClick={() => void remove()}>Delete</Button></>}>
        <p className="text-[13px] leading-relaxed text-mist-300">“{pending?.title}” will be permanently removed. The underlying dataset is untouched.</p>
      </Modal>
    </AppShell>
  );
}

/* --------------------------------------------------------------- profile */

interface MeResponse {
  user: SessionUser & { bio: string | null; createdAt: string; lastLoginAt: string | null };
  activity: { id: string; action: string; entity: string | null; createdAt: string }[];
}

export function ProfileView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const [data, setData] = useState<MeResponse | null>(null);
  const [name, setName] = useState(user.name);
  const [organisation, setOrganisation] = useState(user.organisation ?? "");
  const [bio, setBio] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<MeResponse>("/api/auth/me")
      .then((result) => {
        setData(result);
        setBio(result.user.bio ?? "");
        setOrganisation(result.user.organisation ?? "");
      })
      .catch(() => undefined);
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "PATCH", body: JSON.stringify({ name, organisation, bio }) });
      toast.push("Profile updated.", "signal");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Update failed.", "rose");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "PATCH", body: JSON.stringify({ currentPassword, newPassword }) });
      toast.push("Password changed.", "signal");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not change the password.", "rose");
    } finally {
      setBusy(false);
    }
  }

  const initials = user.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  return (
    <AppShell user={user} breadcrumb={<Crumb title="Profile" subtitle="Account & security" />}>
      <PageHeading title="Your profile" description="Account details, security settings and a log of everything you have done on this instance." badge={<Badge tone={user.role === "admin" ? "violet" : "signal"}>{user.role === "admin" ? "Administrator" : "Analyst"}</Badge>} />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            <CardHeader icon="user" title="Account details" subtitle="Shown on generated reports and to administrators." />
            <form onSubmit={save} className="space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" required><Input value={name} onChange={(event) => setName(event.target.value)} minLength={2} /></Field>
                <Field label="Email address" hint="Contact an administrator to change the sign-in email."><Input value={user.email} disabled /></Field>
              </div>
              <Field label="Organisation" hint="University, department or company."><Input value={organisation} onChange={(event) => setOrganisation(event.target.value)} placeholder="Dept. of Computer Science" /></Field>
              <Field label="About you" hint="Up to 400 characters — printed in the report cover block."><Textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={400} /></Field>
              <Button type="submit" icon="check" loading={busy}>Save changes</Button>
            </form>
          </Card>

          <Card>
            <CardHeader icon="shield" title="Security" subtitle="Passwords are hashed with scrypt (N=16384, r=8, p=1) and a per-user random salt." />
            <form onSubmit={changePassword} className="space-y-4 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Current password" required><Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required /></Field>
                <Field label="New password" required hint="At least 8 characters."><Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required minLength={8} /></Field>
              </div>
              <Button type="submit" variant="outline" icon="shield" loading={busy} disabled={!currentPassword || newPassword.length < 8}>Change password</Button>
            </form>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="flex flex-col items-center gap-3 p-6">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-signal to-sky/80 text-lg font-bold text-ink-950">{initials}</span>
              <div className="text-center">
                <p className="heading text-[15px] font-bold text-mist-50">{data?.user.name ?? user.name}</p>
                <p className="num mt-0.5 text-[11px] text-mist-500">{user.email}</p>
              </div>
              <Badge tone={user.role === "admin" ? "violet" : "signal"}>{user.role === "admin" ? "Administrator" : "Analyst"}</Badge>
              {data?.user.bio ? <p className="mt-1 text-center text-[11.5px] leading-relaxed text-mist-400">{data.user.bio}</p> : null}
              <div className="mt-2 w-full space-y-1.5 border-t border-line-soft pt-3 text-[11px] text-mist-400">
                <p className="flex justify-between"><span>Member since</span><span className="num text-mist-200">{formatDateTime(data?.user.createdAt ?? user.email ? data?.user.createdAt : null)}</span></p>
                <p className="flex justify-between"><span>Last sign-in</span><span className="num text-mist-200">{data?.user.lastLoginAt ? timeAgo(data.user.lastLoginAt) : "—"}</span></p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader icon="clock" title="Activity log" subtitle="Your most recent platform actions." />
            {!data || data.activity.length === 0 ? (
              <p className="px-5 py-6 text-center text-[11.5px] text-mist-500">Nothing recorded yet.</p>
            ) : (
              <ul className="max-h-80 divide-y divide-line-soft overflow-y-auto">
                {data.activity.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-signal/70" />
                    <span className="min-w-0 flex-1">
                      <span className="num block truncate text-[11.5px] text-mist-200">{entry.action.replace(/\./g, " · ")}</span>
                      <span className="block text-[10px] text-mist-500">{timeAgo(entry.createdAt)}{entry.entity ? ` · ${entry.entity.slice(0, 8)}` : ""}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

/* ----------------------------------------------------------------- admin */

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  organisation: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  datasetCount: number;
  activityCount: number;
}

export function AdminView({ user }: { user: SessionUser }) {
  const toast = useToast();
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const result = await api<{ users: AdminUser[] }>("/api/admin/users");
      setRows(result.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Administrator access required.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function patch(target: AdminUser, changes: { role?: "analyst" | "admin"; isActive?: boolean }) {
    setBusyId(target.id);
    try {
      await api("/api/admin/users", { method: "PATCH", body: JSON.stringify({ userId: target.id, ...changes }) });
      toast.push(`${target.name} updated.`, "signal");
      await load();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Update failed.", "rose");
    } finally {
      setBusyId(null);
    }
  }

  const admins = rows.filter((row) => row.role === "admin").length;
  const active = rows.filter((row) => row.isActive).length;
  const datasetsTotal = rows.reduce((acc, row) => acc + row.datasetCount, 0);

  return (
    <AppShell user={user} breadcrumb={<Crumb title="Administration" subtitle="Role-based access control" />}>
      <PageHeading title="User administration" description="Role-based access control: analysts see only their own datasets and reports, administrators see the whole instance and can promote, demote or deactivate accounts." actions={<Button variant="outline" size="sm" icon="refresh" onClick={() => void load()}>Refresh</Button>} />

      {error ? <Alert tone="rose" title="Restricted area">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Accounts" value={shortNumber(rows.length)} hint={`${active} active`} icon="user" tone="signal" />
        <Stat label="Administrators" value={shortNumber(admins)} hint="Full instance visibility" icon="shield" tone="violet" />
        <Stat label="Datasets" value={shortNumber(datasetsTotal)} hint="Across all accounts" icon="layers" tone="sky" />
        <Stat label="Logged actions" value={shortNumber(rows.reduce((acc, row) => acc + row.activityCount, 0))} hint="Audit trail entries" icon="clock" tone="lime" />
      </div>

      <Card className="mt-6">
        <CardHeader icon="user" title="Accounts" subtitle="Toggle the active switch to lock an account out immediately; sessions expire within seven days." />
        {loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="surface-flat h-14 animate-pulse-soft" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon="user" title="No accounts" description="Register an account to get started." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[12px]">
              <thead>
                <tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-[0.12em] text-mist-500">
                  <th className="px-4 py-2.5 font-medium">Account</th>
                  <th className="px-3 py-2.5 font-medium">Organisation</th>
                  <th className="px-3 py-2.5 font-medium">Datasets</th>
                  <th className="px-3 py-2.5 font-medium">Last sign-in</th>
                  <th className="px-3 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Active</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line-soft/60 hover:bg-white/3">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-mist-100">{row.name}{row.id === user.id ? <span className="ml-2 text-[10px] text-signal">(you)</span> : null}</p>
                      <p className="num text-[10.5px] text-mist-500">{row.email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-mist-400">{row.organisation ?? "—"}</td>
                    <td className="num px-3 py-2.5 text-mist-300">{row.datasetCount}</td>
                    <td className="px-3 py-2.5 text-mist-400">{row.lastLoginAt ? timeAgo(row.lastLoginAt) : "never"}</td>
                    <td className="px-3 py-2.5">
                      <button
                        disabled={busyId === row.id || row.id === user.id}
                        onClick={() => void patch(row, { role: row.role === "admin" ? "analyst" : "admin" })}
                        className={cn("rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50", row.role === "admin" ? "border-violet/40 bg-violet/12 text-violet hover:bg-violet/20" : "border-white/12 bg-white/6 text-mist-300 hover:text-mist-50")}
                        title={row.id === user.id ? "You cannot change your own role" : `Make ${row.name} ${row.role === "admin" ? "an analyst" : "an administrator"}`}
                      >
                        {row.role}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <Toggle checked={row.isActive} onChange={(value) => void patch(row, { isActive: value })} label={`Activate ${row.name}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-5">
        <CardHeader icon="shield" title="Role matrix" subtitle="What each role is permitted to do." />
        <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[520px] text-[11.5px]">
            <thead><tr className="text-left text-[10px] uppercase tracking-[0.12em] text-mist-500"><th className="py-2 font-medium">Capability</th><th className="py-2 font-medium">Analyst</th><th className="py-2 font-medium">Administrator</th></tr></thead>
            <tbody>
              {[
                ["Upload, clean, analyse and report on own datasets", true, true],
                ["View and delete own datasets and reports", true, true],
                ["View datasets and reports belonging to other users", false, true],
                ["Promote / demote accounts and deactivate access", false, true],
                ["Platform-wide statistics on the dashboard", false, true],
              ].map(([capability, analyst, admin]) => (
                <tr key={String(capability)} className="border-t border-line-soft/60">
                  <td className="py-2 pr-3 text-mist-300">{capability as string}</td>
                  <td className="py-2"><Permission allowed={analyst as boolean} /></td>
                  <td className="py-2"><Permission allowed={admin as boolean} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}

function Permission({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="inline-flex items-center gap-1 text-signal"><Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} /> allowed</span>
  ) : (
    <span className="inline-flex items-center gap-1 text-mist-500"><Icon name="close" className="h-3.5 w-3.5" /> denied</span>
  );
}

export function Crumb({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <p className="text-[10.5px] uppercase tracking-[0.16em] text-mist-500">{subtitle ?? "InsightForge"}</p>
      <p className="heading truncate text-sm font-semibold text-mist-100">{title}</p>
    </div>
  );
}

export { ProgressBar };

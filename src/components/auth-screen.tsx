"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Alert, Button, Field, Icon, Input, ToastProvider, useToast } from "./ui";

type Mode = "login" | "register";

export function AuthScreen({ mode }: { mode: Mode }) {
  return (
    <ToastProvider>
      <AuthForm mode={mode} />
    </ToastProvider>
  );
}

function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const strength = scorePassword(password);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "register") {
        await api("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, organisation }) });
        toast.push("Account created — welcome to InsightForge.", "signal");
      } else {
        await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
        toast.push("Signed in successfully.", "signal");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setError(message);
      toast.push(message, "rose");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-screen bg-ink-900 lg:grid-cols-[1fr_1.05fr]">
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-30" aria-hidden="true" />

      {/* Narrative panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-line-soft bg-ink-950/60 p-10 lg:flex">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-signal/10 blur-[110px]" aria-hidden="true" />
        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950">
            <Icon name="spark" className="h-4.5 w-4.5" strokeWidth={2.1} />
          </span>
          <span>
            <span className="heading block text-[15px] font-bold text-mist-50">InsightForge</span>
            <span className="block text-[10px] uppercase tracking-[0.18em] text-mist-500">data analyst platform</span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="heading text-3xl font-bold leading-tight text-mist-50">
            Statistics, models and plain-language findings — from a single upload.
          </h2>
          <p className="mt-4 text-[13.5px] leading-relaxed text-mist-400">
            Every number on this platform is produced by code written inside the project: an RFC-4180 CSV state machine, a dependency-free XLSX ZIP/XML reader, OLS regression, k-means++, PCA, Naive Bayes, Mann–Kendall trend testing and an 18-rule insight engine.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              ["Profile in seconds", "Type detection, descriptive statistics and a composite data-quality score."],
              ["Clean with provenance", "Each cleaning run creates a versioned child dataset — the original is never touched."],
              ["Explain, don't just chart", "Findings are written for people who have never taken a statistics course."],
            ].map(([title, body]) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-signal/30 bg-signal/10 text-signal">
                  <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} />
                </span>
                <span>
                  <span className="block text-[13px] font-semibold text-mist-100">{title}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-relaxed text-mist-400">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative num text-[10.5px] text-mist-600">Next.js 16 · PostgreSQL · Drizzle ORM · custom analytics engine</p>
      </div>

      {/* Form panel */}
      <div className="relative flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-signal to-sky/80 text-ink-950">
              <Icon name="spark" className="h-4.5 w-4.5" strokeWidth={2.1} />
            </span>
            <span className="heading text-[15px] font-bold text-mist-50">InsightForge</span>
          </Link>

          <h1 className="heading text-2xl font-bold text-mist-50">{mode === "login" ? "Welcome back" : "Create your analyst account"}</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mist-400">
            {mode === "login" ? "Sign in to reach your datasets, models and saved reports." : "The first account created on an instance becomes the administrator."}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
            {mode === "register" ? (
              <Field label="Full name" required>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" required minLength={2} />
              </Field>
            ) : null}

            <Field label="Email address" required>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" autoComplete="email" required />
            </Field>

            <Field
              label="Password"
              required
              hint={mode === "register" ? "Minimum 8 characters, including at least one letter and one number." : undefined}
            >
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  className="pr-10"
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-mist-500 hover:text-mist-200" aria-label={showPassword ? "Hide password" : "Show password"}>
                  <Icon name={showPassword ? "close" : "search"} className="h-4 w-4" />
                </button>
              </div>
            </Field>

            {mode === "register" ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="flex h-1.5 flex-1 gap-1">
                    {[0, 1, 2, 3, 4].map((index) => (
                      <span key={index} className="flex-1 rounded-full transition-colors" style={{ backgroundColor: index < strength.score ? strength.color : "rgba(255,255,255,0.09)" }} />
                    ))}
                  </div>
                  <span className="num text-[10.5px]" style={{ color: strength.color }}>{strength.label}</span>
                </div>
                <Field label="Organisation (optional)" hint="University, department or company — shown on generated reports.">
                  <Input value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="Dept. of Computer Science" autoComplete="organization" />
                </Field>
              </>
            ) : null}

            {error ? <Alert tone="rose" title="Could not continue">{error}</Alert> : null}

            <Button type="submit" size="lg" className="w-full" loading={busy} icon={mode === "login" ? "arrow" : "plus"}>
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-[12.5px] text-mist-400">
            {mode === "login" ? (
              <>
                No account yet?{" "}
                <Link href="/register" className="font-semibold text-signal hover:underline">Create one free</Link>
              </>
            ) : (
              <>
                Already registered?{" "}
                <Link href="/login" className="font-semibold text-signal hover:underline">Sign in instead</Link>
              </>
            )}
          </p>

          {mode === "login" ? (
            <div className="surface-flat mt-8 px-4 py-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-mist-500">
                <Icon name="spark" className="h-3.5 w-3.5 text-signal" /> Reviewing this project?
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-400">
                Create any account, then open <span className="text-mist-200">Datasets → Upload</span> and press <span className="text-signal">Load a sample dataset</span>. Three seeded datasets cover forecasting, classification and multiple regression out of the box.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function scorePassword(password: string): { score: number; label: string; color: string } {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong", "Excellent"];
  const colors = ["#ff6b7a", "#ff6b7a", "#f5a524", "#a3e635", "#2fe0c0", "#2fe0c0"];
  return { score, label: labels[score] ?? "Too short", color: colors[score] ?? "#ff6b7a" };
}

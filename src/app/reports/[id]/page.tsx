import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ReportDocument, type ReportSections } from "@/components/report-document";
import { ToastProvider, Button } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analysis report" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  const rows = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
  const report = rows[0];
  if (!report) notFound();
  if (report.userId !== user.id && user.role !== "admin") notFound();

  return (
    <ToastProvider>
      <ReportDocument
        authorName={user.name}
        report={{
          id: report.id,
          title: report.title,
          summary: report.summary,
          createdAt: report.createdAt.toISOString(),
          sections: report.sections as unknown as ReportSections,
        }}
      />
    </ToastProvider>
  );
}

export function ReportNotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-ink-900 px-6 text-center">
      <div>
        <p className="num text-5xl font-bold text-signal">404</p>
        <h1 className="heading mt-3 text-xl font-bold text-mist-50">Report not found</h1>
        <p className="mt-2 text-[13px] text-mist-400">It may have been deleted, or it belongs to another analyst.</p>
        <Link href="/reports" className="mt-5 inline-block"><Button icon="doc">Back to report library</Button></Link>
      </div>
    </div>
  );
}

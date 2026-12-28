import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ReportDocument, type ReportSections } from "@/components/report-document";
import { ToastProvider } from "@/components/ui";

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

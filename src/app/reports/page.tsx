import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReportsView } from "@/components/views/account";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <ReportsView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

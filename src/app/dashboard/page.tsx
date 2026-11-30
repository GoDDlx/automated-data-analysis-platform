import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardView } from "@/components/views/dashboard";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <DashboardView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

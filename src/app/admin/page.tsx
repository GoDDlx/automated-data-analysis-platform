import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminView } from "@/components/views/account";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administration" };

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") notFound();
  return <AdminView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

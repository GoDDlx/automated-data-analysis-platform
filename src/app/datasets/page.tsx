import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DatasetsView } from "@/components/views/datasets";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Datasets" };

export default async function DatasetsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <DatasetsView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

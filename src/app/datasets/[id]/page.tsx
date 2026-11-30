import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Workspace } from "@/components/views/workspace";
import { getCurrentUser } from "@/lib/auth";
import { assertDatasetAccess } from "@/lib/dataset-service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dataset workspace" };

export default async function DatasetWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  try {
    await assertDatasetAccess(id, user);
  } catch {
    notFound();
  }
  return <Workspace user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} datasetId={id} />;
}

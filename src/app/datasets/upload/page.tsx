import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UploadView } from "@/components/views/datasets";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Upload dataset" };

export default async function UploadPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <UploadView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

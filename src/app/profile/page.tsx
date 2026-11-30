import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileView } from "@/components/views/account";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <ProfileView user={{ id: user.id, name: user.name, email: user.email, role: user.role, organisation: user.organisation }} />;
}

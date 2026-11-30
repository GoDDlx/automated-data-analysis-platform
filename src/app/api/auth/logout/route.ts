import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { handle, logActivity, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = handle(async () => {
  const user = await getCurrentUser();
  await clearSessionCookie();
  if (user) await logActivity(user.id, "logout", "user");
  return ok({ success: true });
});

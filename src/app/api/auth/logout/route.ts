import { clearSessionCookie, getSession, revokeSession } from "@/lib/auth";
import { handle, logActivity, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = handle(async () => {
  const session = await getSession();
  try {
    if (session) await revokeSession(session);
  } finally {
    await clearSessionCookie();
  }
  if (session) await logActivity(session.sub, "logout", "user");
  return ok({ success: true });
});

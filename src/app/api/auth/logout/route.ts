import { clearSessionCookie, getSession, revokeSession } from "@/lib/auth";
import { ApiError, handle, logActivity, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = handle(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    throw new ApiError("Logout requests must originate from this site.", 403);
  }

  const session = await getSession();
  try {
    if (session) await revokeSession(session);
  } finally {
    await clearSessionCookie();
  }
  if (session) await logActivity(session.sub, "logout", "user");
  return ok(
    { success: true },
    { headers: { "Cache-Control": "no-store", Pragma: "no-cache" } },
  );
});
